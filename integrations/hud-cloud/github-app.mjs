import {titlePriority} from './discovery-candidates.mjs';
// Independent ROVOR GitHub App. Fixed repository, fixed HTTPS origin,
// least-privilege installation token; never send credentials to a model.
const REPO='TeamRovor/rovor-video-engine';
const API='https://api.github.com';
const numeric=v=>typeof v==='string'&&/^[1-9][0-9]{0,17}$/.test(v);
const enc=new TextEncoder();
const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const jwtPart=v=>b64url(enc.encode(JSON.stringify(v)));
// Diagnose only the credential category, never its value or exact length.
export function githubAppCredentialIssue(env){
 const id=env?.ROVOR_GITHUB_APP_ID,installation=env?.ROVOR_GITHUB_INSTALLATION_ID,
  key=env?.ROVOR_GITHUB_APP_PRIVATE_KEY;
 if(typeof id!=='string'||!id.trim())return 'github_app_id_missing';
 if(!numeric(id.trim()))return 'github_app_id_must_be_numeric_not_client_id';
 if(typeof installation!=='string'||!installation.trim())return 'github_installation_id_missing';
 if(!numeric(installation.trim()))return 'github_installation_id_must_be_numeric';
 if(typeof key!=='string'||!key.trim())return 'github_private_key_missing';
 const pem=key.trim();
 if(/^SHA256:/i.test(pem)||/^([a-f0-9]{2}:){15,}[a-f0-9]{2}$/i.test(pem))return 'github_private_key_is_fingerprint_not_pem';
 if(pem.length<500||pem.length>10000||
    !/^-----BEGIN (RSA PRIVATE KEY|PRIVATE KEY)-----\s+[A-Za-z0-9+/=\r\n]+\s+-----END \1-----$/.test(pem))
  return 'github_private_key_requires_complete_pem';
 return null;
}
export function githubAppConfigured(env){return githubAppCredentialIssue(env)===null;}
function derLength(n){
 if(n<128)return [n];
 const out=[];while(n){out.unshift(n&255);n>>>=8;}
 return [128|out.length,...out];
}
function pkcs8(pem){
 // GitHub downloads PKCS#1 RSA PEM. WebCrypto accepts PKCS#8; wrap the
 // existing DER key without writing it to disk or requiring Node crypto.
 const m=/^-----BEGIN (RSA PRIVATE KEY|PRIVATE KEY)-----\s+([A-Za-z0-9+/=\r\n]+)\s+-----END \1-----$/.exec(pem.trim());
 if(!m)throw Error('github_app_key_invalid');
 const raw=Uint8Array.from(atob(m[2].replace(/\s/g,'')),c=>c.charCodeAt(0));
 if(raw.length<256||raw.length>7000)throw Error('github_app_key_invalid');
 if(m[1]==='PRIVATE KEY')return raw;
 const body=[2,1,0,48,13,6,9,42,134,72,134,247,13,1,1,1,5,0,4,...derLength(raw.length),...raw];
 return Uint8Array.from([48,...derLength(body.length),...body]);
}
async function appJwt(env,now){
 if(!githubAppConfigured(env))throw Error('github_app_not_configured');
 const key=await crypto.subtle.importKey('pkcs8',pkcs8(env.ROVOR_GITHUB_APP_PRIVATE_KEY),
  {name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 const iat=Math.floor(now/1000)-30;
 const payload=jwtPart({alg:'RS256',typ:'JWT'})+'.'+jwtPart({iat,exp:iat+540,iss:env.ROVOR_GITHUB_APP_ID.trim()});
 return payload+'.'+b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,enc.encode(payload)));
}
async function boundedJson(response,max=400000){
 if(!response.body)throw Error('github_response_unavailable');
 const reader=response.body.getReader();let n=0;const chunks=[];
 try{for(;;){const r=await reader.read();if(r.done)break;n+=r.value.byteLength;
  if(n>max)throw Error('github_response_too_large');chunks.push(r.value);}}
 finally{await reader.cancel().catch(()=>{});}
 const all=new Uint8Array(n);let at=0;for(const c of chunks){all.set(c,at);at+=c.length;}
 return JSON.parse(new TextDecoder().decode(all));
}
function headers(token){
 return {Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
  'X-GitHub-Api-Version':'2022-11-28','User-Agent':'ROVOR-Cloud-Executor'};
}
async function mintInstallationToken(env,permissions,now,send,timeoutMs=10000){
 const jwt=await appJwt(env,now);
 const res=await send(API+'/app/installations/'+env.ROVOR_GITHUB_INSTALLATION_ID.trim()+'/access_tokens',{
  method:'POST',redirect:'manual',headers:{...headers(jwt),'Content-Type':'application/json'},
  body:JSON.stringify({repositories:['rovor-video-engine'],permissions}),
  signal:AbortSignal.timeout(timeoutMs)});
 if(res.status!==201){
  const failure=Error('github_installation_token_denied');
  // A fixed, nonsecret category lets the source scanner distinguish network
  // interruptions from credential denial or rate limiting. Never retry here.
  failure.githubStatus=res.status===401||res.status===403?'authorization':
   res.status===429?'rate_limited':[502,503,504].includes(res.status)&&!res.headers.has('Retry-After')?'service_unavailable':'denied';
  await res.body?.cancel();throw failure;
 }
 const data=await boundedJson(res,30000);
 if(typeof data.token!=='string'||data.token.length<20||data.token.length>1024||
    !Number.isFinite(Date.parse(data.expires_at))||Date.parse(data.expires_at)<=now||
    Date.parse(data.expires_at)>now+3700000||
    !data.permissions||Object.entries(permissions).some(([k,v])=>data.permissions[k]!==v)||
    Object.entries(data.permissions).some(([k,v])=>k==='metadata'?v!=='read':permissions[k]!==v)||
    (data.repositories!==undefined&&(!Array.isArray(data.repositories)||data.repositories.length!==1||data.repositories[0]?.full_name!==REPO)))
  throw Error('github_installation_token_scope_invalid');
 return {token:data.token,expires_at:Date.parse(data.expires_at)};
}
const readPermissions={contents:'read',issues:'read',pull_requests:'read',actions:'read'};
// The existing single VPS process shares identical read-only authorization
// across overlapping scheduler lanes. Never share any write token. No secret
// persistence, no token-mint retries, no reuse across changed credentials,
// environments, senders or a short two-minute freshness window.
const readTokens=new WeakMap();
export async function mintGithubReadToken(env,now=Date.now(),send=fetch){
 if(env?.ROVOR_VPS_PACKET_CAPACITY!==true)return (await mintInstallationToken(env,readPermissions,now,send)).token;
 const prior=readTokens.get(env),same=prior&&prior.send===send&&prior.id===env.ROVOR_GITHUB_APP_ID&&
  prior.installation===env.ROVOR_GITHUB_INSTALLATION_ID&&prior.key===env.ROVOR_GITHUB_APP_PRIVATE_KEY;
 if(same&&now>=prior.at&&now-prior.at<120000&&(prior.expires===null||prior.expires>now+30000))return (await prior.promise).token;
 const entry={send,id:env.ROVOR_GITHUB_APP_ID,installation:env.ROVOR_GITHUB_INSTALLATION_ID,key:env.ROVOR_GITHUB_APP_PRIVATE_KEY,at:now,expires:null,promise:null};
 // On the single-CPU VPS, scheduled SQLite and network lanes can delay the
 // initial authorization exchange even when direct GitHub connectivity is
 // healthy. Permit one bounded read-only exchange more time; never replay
 // the POST, extend write deadlines, or change the token's permissions.
 entry.promise=mintInstallationToken(env,readPermissions,now,send,25000).then(value=>{entry.expires=value.expires_at;return value;},error=>{if(readTokens.get(env)===entry)readTokens.delete(env);throw error;});
 readTokens.set(env,entry);
 return (await entry.promise).token;
}
export const mintGithubPatchToken=async(env,now=Date.now(),send=fetch)=>(await mintInstallationToken(env,
 {contents:'write',pull_requests:'write'},now,send)).token;
// A repository_dispatch needs only Contents write; it is not an Actions write grant.
export const mintGithubPublicTerminalToken=async(env,now=Date.now(),send=fetch)=>(await mintInstallationToken(env,
 {contents:'write'},now,send)).token;
export const mintGithubTerminalReadToken=async(env,now=Date.now(),send=fetch)=>(await mintInstallationToken(env,
 {actions:'read'},now,send)).token;
// Only fixed repository metadata GETs may retry one transient transport
// failure. Keep the existing scoped read token, redirect denial and body
// bounds; never retry an auth/rate refusal or any installation-token POST.
async function readMetadataJSON(token,path,send,timeout,errorCode,max=400000,exactSearch=false){
 for(let attempt=0;attempt<2;attempt++){
  let res;
  try{
   const url=path===DISCOVERY_ISSUE_SEARCH||exactSearch===true?API+path:API+'/repos/'+REPO+path;
   res=await send(url,{method:'GET',redirect:'manual',headers:headers(token),signal:AbortSignal.timeout(timeout)});
   if(res.status===200)return await boundedJson(res,max);
  }catch(e){
   if(attempt===0&&(e?.name==='TypeError'||e?.name==='TimeoutError')&&!res?.headers?.has('Retry-After')&&res?.headers?.get('X-RateLimit-Remaining')!=='0')continue;
   throw e;
  }
  const transient=[502,503,504].includes(res.status)&&!res.headers.has('Retry-After')&&res.headers.get('X-RateLimit-Remaining')!=='0';
  await res.body?.cancel().catch(()=>{});
  if(attempt===0&&transient)continue;
  const failure=Error(errorCode);
  failure.githubStatus=res.status===401||res.status===403?'authorization':res.status===429||res.headers.has('Retry-After')||res.headers.get('X-RateLimit-Remaining')==='0'?'rate_limited':transient?'service_unavailable':'denied';
  throw failure;
 }
 throw Error(errorCode);
}
const DISCOVERY_PAGE=8;
const DISCOVERY_ISSUE_SEARCH='/search/issues?q='+encodeURIComponent('repo:'+REPO+' is:issue is:open no:assignee')+'&sort=updated&order=desc&per_page='+DISCOVERY_PAGE;
const routes=Object.freeze({runs:'/actions/runs?branch=main&status=failure&per_page=8',successes:'/actions/runs?branch=main&event=push&status=success&per_page=8',issues:'/issues?state=open&per_page=8',pulls:'/pulls?state=open&per_page=8'});
// The issues collection includes pull requests. When its bounded page is
// crowded, one exact issue-only query prevents a busy PR stream from hiding
// genuine owner-prioritized issues. Never discard the primary evidence on
// a refused, incomplete or malformed optional read; review-only intake is
// still subject to the existing freshness, deduplication and STOP gates.
async function restoreIssueDiscovery(token,issues,send){
 if(issues.length!==DISCOVERY_PAGE||!issues.some(row=>row?.pull_request))return issues;
 try{
  const result=await readMetadataJSON(token,DISCOVERY_ISSUE_SEARCH,send,12000,'github_discovery_issue_search_unavailable');
  if(result?.incomplete_results!==false||!Array.isArray(result.items)||result.items.length>DISCOVERY_PAGE)return issues;
  const exactRepo=API+'/repos/'+REPO;
  const unassigned=row=>Number.isSafeInteger(row?.number)&&row.number>0&&row.state==='open'&&!row.pull_request&&Array.isArray(row.assignees)&&row.assignees.length===0;
  const matching=result.items.filter(row=>unassigned(row)&&row.repository_url===exactRepo);
  if(!matching.length)return issues;
  const combined=new Map(matching.map(row=>[row.number,row]));
  for(const row of issues)if(unassigned(row)&&!combined.has(row.number))combined.set(row.number,row);
  return [...combined.values()].sort((a,b)=>(Date.parse(b.updated_at)||0)-(Date.parse(a.updated_at)||0)||b.number-a.number).slice(0,DISCOVERY_PAGE);
 }catch{return issues;}
}
export async function readGithubDiscovery(token,send=fetch){
 if(typeof token!=='string'||token.length<20)throw Error('github_installation_token_denied');
 const result=await Promise.all(Object.entries(routes).map(async ([key,path])=>{
  const data=await readMetadataJSON(token,path,send,12000,'github_discovery_read_denied');
  const rows=key==='runs'||key==='successes'?data?.workflow_runs:data;
  if(!Array.isArray(rows)||rows.length>8)throw Error('github_discovery_response_invalid');
  return [key,rows];
 }));
 const discovery=Object.fromEntries(result);
 discovery.issues=await restoreIssueDiscovery(token,discovery.issues,send);
 return discovery;
}

// Only the existing native discovery lane requests this optional fallback.
// Fixed repository, no arbitrary search terms, bounded one-page metadata read.
// The exact individual PR endpoint is independently checked before intake.
const STALE_PULL_MAX_PAGE=125,STALE_PULL_DAY=86400000;
export async function readGithubStalePullWindow(token,now,page=1,send=fetch){
 if(typeof token!=='string'||token.length<20||!Number.isSafeInteger(now)||now<180*STALE_PULL_DAY||
   !Number.isSafeInteger(page)||page<1||page>STALE_PULL_MAX_PAGE)return null;
 const date=at=>new Date(at).toISOString().slice(0,10);
 try{
  const range=date(now-180*STALE_PULL_DAY)+'..'+date(now-5*STALE_PULL_DAY);
  const query='repo:'+REPO+' is:pr is:open no:assignee draft:false updated:'+range;
  const path='/search/issues?q='+encodeURIComponent(query)+'&sort=updated&order=desc&per_page='+DISCOVERY_PAGE+'&page='+page;
  const data=await readMetadataJSON(token,path,send,12000,'github_discovery_stale_pull_search_unavailable',400000,true);
  if(data?.incomplete_results!==false||!Number.isSafeInteger(data.total_count)||data.total_count<0||
    !Array.isArray(data.items)||data.items.length>DISCOVERY_PAGE||data.items.length>data.total_count)return null;
  const pages=Math.max(1,Math.min(STALE_PULL_MAX_PAGE,Math.ceil(data.total_count/DISCOVERY_PAGE)));
  if(page>pages&&data.items.length)return null;
  const exactRepo=API+'/repos/'+REPO,pulls=new Map();
  for(const row of data.items){
   const at=Date.parse(row?.updated_at||'');
   if(!Number.isSafeInteger(row?.number)||row.number<1||row.number>999999999999||row.repository_url!==exactRepo||
     row.pull_request?.url!==exactRepo+'/pulls/'+row.number||row.state!=='open'||row.draft===true||
     !Array.isArray(row.assignees)||row.assignees.length!==0||!Number.isFinite(at)||
     at>now-5*STALE_PULL_DAY||at<now-180*STALE_PULL_DAY)continue;
   pulls.set(row.number,{number:row.number,state:'open',draft:false,assignees:[],updated_at:new Date(at).toISOString()});
  }
  return {pulls:[...pulls.values()],pages};
 }catch{return null;}
}

// Bounded current-main catch-up: never return commit messages, issue bodies,
// private source, patch contents, credentials or arbitrary repository URLs.
export async function readGithubCommitCatchup(token,send=fetch){
 if(typeof token!=='string'||token.length<20)throw Error('github_catchup_token_invalid');
 const read=route=>readMetadataJSON(token,route,send,12000,'github_catchup_read_unavailable',200000);
 const commits=await read('/commits?sha=main&per_page=4');
 const validSha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
 if(!Array.isArray(commits)||commits.length<1||commits.length>4||
    commits.some(c=>!validSha(c?.sha)))throw Error('github_catchup_invalid');
 const shas=commits.map(c=>c.sha);
 if(new Set(shas).size!==shas.length)throw Error('github_catchup_invalid');
 // Inspect every recent commit, not just HEAD; fixed routes and bounded reads.
 const details=await Promise.all(shas.map(sha=>read('/commits/'+sha+'?per_page=30')));
 const allPaths=new Set(),counts=[];
 let truncated=false;
 for(let i=0;i<details.length;i++){
  const detail=details[i],sha=shas[i];
  if(detail?.sha!==sha||!Array.isArray(detail.files)||detail.files.length>30)
   throw Error('github_catchup_invalid');
  const paths=detail.files.map(f=>f?.filename);
  if(paths.some(p=>typeof p!=='string'||p.length<1||p.length>200||
    /[\r\n\u0000-\u001f]/.test(p)))throw Error('github_catchup_invalid');
  for(const p of paths)allPaths.add(p);
  if(paths.length===30)truncated=true;
  counts.push({sha,files_observed:paths.length,paths_truncated:paths.length===30});
 }
 const changed=[...allPaths];
 return {head_sha:shas[0],recent_commit_shas:shas,
  scanned_commit_count:shas.length,commit_file_counts:counts,
  changed_paths:changed.slice(0,24),
  changed_paths_truncated:truncated||changed.length>24};
}

// Fixed, read-only current metadata for an already recorded review job.
const validEvidenceId=n=>Number.isSafeInteger(n)&&n>0;
const evidenceKey=/^(run|issue|pr)-([1-9][0-9]{0,11})$/;
const titleOf=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,140):'';
const issueLabels=new Set(['security','bug','regression','accessibility','hud','reliability']);
const hasDefectLabel=row=>Array.isArray(row?.labels)&&row.labels.some(l=>
 issueLabels.has(String(typeof l==='string'?l:l?.name||'').toLowerCase()));
// Live GitHub source verification shares the exact same priority rule as
// automated discovery. An unlabeled P0/P1 can yield a review-only draft,
// never a permission to bypass STOP, free quotas or owner approval.
const hasDiscoveryIssueEvidence=row=>hasDefectLabel(row)||titlePriority(row?.title)!==null;

async function getEvidenceJSON(token,route,send){
 return readMetadataJSON(token,route,send,10000,'github_evidence_unavailable');
}
// The fixed recurring production observation is review evidence, never an
// automatic source repair. Pin ID AND maintained workflow path; a same-name
// foreign workflow or an upstream-gated skipped success is not comparable.
const HANK_WORKFLOW_ID=394770180,HANK_WORKFLOW_PATH='.github/workflows/hank-cloud-watchdog.yml';
const HANK_OBSERVE_STEP='Read fixed authenticated production routes, without inference, writes or deployment';
const recurringEvents=new Set(['workflow_run','schedule']);
const trustedAutoEvents=new Set(['push',...recurringEvents]);
const trustedRunAge=36*3600000,verifiedRunPage=8,verifiedJobPage=8;
const validSha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const stableKey=x=>typeof x==='string'&&/^[a-z0-9-]{1,80}$/.test(x);
const workflowPath=x=>typeof x==='string'&&/^\.github\/workflows\/[a-zA-Z0-9._-]{1,150}\.ya?ml$/.test(x);
const jobLabel=x=>typeof x==='string'&&x.length>0&&x.length<=160&&x===x.trim()&&!/[\u0000-\u001f\u007f]/.test(x);
const invalidEvidence=()=>Error('github_evidence_invalid');
const timed=(x,now)=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&Date.parse(x)<=now;
const trustedRun=(r,target,now)=>r&&validEvidenceId(r.id)&&validEvidenceId(r.run_attempt)&&
 r.workflow_id===target.workflow_id&&r.path===target.workflow_path&&r.event===target.event&&
 r.head_branch==='main'&&r.repository?.full_name===REPO&&r.head_repository?.full_name===REPO&&
 validSha(r.head_sha)&&Number.isSafeInteger(now)&&now>=0&&timed(r.created_at,now)&&timed(r.updated_at,now)&&
 Date.parse(r.created_at)<=Date.parse(r.updated_at);
const recentTrustedRun=(r,target,now)=>trustedRun(r,target,now)&&now-Date.parse(r.created_at)<=trustedRunAge;
const knownRecurringTarget=event=>({workflow_id:HANK_WORKFLOW_ID,workflow_path:HANK_WORKFLOW_PATH,
 event,job_name:'observe',step_name:HANK_OBSERVE_STEP});
const completedRun=r=>r.status==='completed'&&typeof r.conclusion==='string';
const sameAttempt=(a,b)=>a.id===b.id&&a.run_attempt===b.run_attempt&&a.head_sha===b.head_sha&&
 a.created_at===b.created_at&&a.status===b.status&&a.conclusion===b.conclusion;
const runOrder=(a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||b.id-a.id;
function exactPage(data,field,max){
 if(!Array.isArray(data?.[field])||!Number.isSafeInteger(data.total_count)||data.total_count<0||
   data[field].length!==Math.min(data.total_count,max))throw invalidEvidence();
 return data[field];
}
// Do not infer step execution from the parent workflow conclusion. Read jobs
// for the exact run attempt; absent/truncated/malformed evidence is not trust.
// Some documented job responses omit redundant run_attempt; the fixed
// attempt-specific endpoint binds it, and an explicit mismatch is rejected.
async function executedObservation(token,run,target,send,now){
 const page=await getEvidenceJSON(token,'/actions/runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page='+verifiedJobPage,send);
 const jobs=exactPage(page,'jobs',verifiedJobPage);
 if(page.total_count>verifiedJobPage||new Set(jobs.map(j=>j?.id)).size!==jobs.length||
    jobs.some(j=>!validEvidenceId(j?.id)||j.run_id!==run.id||j.head_sha!==run.head_sha||
      (j.run_attempt!==undefined&&j.run_attempt!==run.run_attempt)||
      (j.run_url!==undefined&&j.run_url!==API+'/repos/'+REPO+'/actions/runs/'+run.id)||
      (j.head_branch!==undefined&&j.head_branch!=='main')))throw invalidEvidence();
 const matching=jobs.filter(j=>j.name===target.job_name);
 if(matching.length!==1||matching[0].status!=='completed')throw invalidEvidence();
 const job=matching[0];
 if(['skipped','cancelled'].includes(job.conclusion)||['skipped','cancelled'].includes(run.conclusion))return null;
 if(!Array.isArray(job.steps)||job.steps.length>64||job.steps.length<1)throw invalidEvidence();
 const steps=job.steps.filter(s=>s?.name===target.step_name);
 if(steps.length!==1||!validEvidenceId(steps[0].number)||steps[0].status!=='completed')throw invalidEvidence();
 const step=steps[0];
 if(['skipped','cancelled'].includes(step.conclusion))return null;
 if(!['success','failure'].includes(step.conclusion)||step.conclusion!==job.conclusion||
   (step.conclusion==='failure'&&run.conclusion!=='failure')||
   !timed(job.started_at,now)||!timed(job.completed_at,now)||!timed(step.started_at,now)||!timed(step.completed_at,now)||
   Date.parse(run.created_at)>Date.parse(job.started_at)||Date.parse(job.started_at)>Date.parse(step.started_at)||
   Date.parse(step.started_at)>Date.parse(step.completed_at)||Date.parse(step.completed_at)>Date.parse(job.completed_at)||
   Date.parse(job.completed_at)>Date.parse(run.updated_at))throw invalidEvidence();
 const prefix=API+'/repos/'+REPO+'/check-runs/';
 const check=typeof job.check_run_url==='string'&&job.check_run_url.startsWith(prefix)?Number(job.check_run_url.slice(prefix.length)):null;
 if(!validEvidenceId(check)||job.check_run_url!==prefix+check)throw invalidEvidence();
 return {outcome:step.conclusion,job_id:job.id,check_run_id:check,completed_at:Date.parse(step.completed_at)};
}
async function latestExecutedObservation(token,run,target,send,now,knownOriginal=undefined,requireCompleteHead=false){
 // Review-only history is deliberately bounded. Executable proof is stronger:
 // an older-created rerun may complete later yet lie beyond the first page.
 // Scope to the exact candidate head, reject any overflow or foreign head,
 // and recheck current main after the completed comparison.
 const route='/actions/workflows/'+run.workflow_id+'/runs?branch=main&event='+run.event+'&status=completed&per_page='+verifiedRunPage+
  (requireCompleteHead?'&head_sha='+run.head_sha:'');
 const page=await getEvidenceJSON(token,route,send);
 const rows=exactPage(page,'workflow_runs',verifiedRunPage);
 if(requireCompleteHead&&(page.total_count>verifiedRunPage||rows.some(r=>r?.head_sha!==run.head_sha)))throw invalidEvidence();
 if(new Set(rows.map(r=>r?.id)).size!==rows.length||rows.some(r=>!trustedRun(r,target,now)||!completedRun(r))||
   rows.some((r,i)=>i>0&&runOrder(rows[i-1],r)>0))throw invalidEvidence();
 const latestIndex=rows.findIndex(r=>sameAttempt(r,run));
 // This original exact attempt must be present in the bounded current list;
 // an absent or replaced attempt cannot attest that no newer result exists.
 if(latestIndex<0)throw invalidEvidence();
 const original=knownOriginal===undefined?await executedObservation(token,run,target,send,now):knownOriginal;
 if(!original)return {run,observation:null};
 let latest={run,observation:original};
 // A rerun retains the original creation time. Order comparable executed
 // observations by completed step time, not workflow creation order.
 // Run updated_at is only an upper bound for pruning, never a success proof.
 const contenders=rows.filter(r=>r.id!==run.id&&Date.parse(r.updated_at)>=original.completed_at)
  .sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at)||b.id-a.id);
 for(const candidate of contenders){
  if(Date.parse(candidate.updated_at)<latest.observation.completed_at)break;
  const observation=await executedObservation(token,candidate,target,send,now);
  if(!observation)continue;
  if(observation.completed_at===latest.observation.completed_at)throw invalidEvidence();
  if(observation.completed_at>latest.observation.completed_at)latest={run:candidate,observation};
 }
 return latest;
}
async function reviewRecurringFailure(token,run,send,now){
 const target=knownRecurringTarget(run.event),title=titleOf(run.name);
 if(!recentTrustedRun(run,target,now))throw invalidEvidence();
 if(run.status!=='completed')return {state:'check_in_progress',title,related_id:null};
 if(!completedRun(run))throw invalidEvidence();
 // Check the original actual observation too. A skipped original cannot be
 // reclassified by an unrelated subsequent success/failure.
 const original=await executedObservation(token,run,target,send,now);
 if(!original)return {state:'check_other_outcome',title,related_id:null};
 if(original.outcome==='success')return {state:'check_passed_now',title,related_id:null};
 const latest=await latestExecutedObservation(token,run,target,send,now,original);
 if(!latest.observation)throw invalidEvidence();
 if(latest.run.id!==run.id)return {state:latest.observation.outcome==='success'?'newer_check_passed':'newer_check_failed',title,related_id:latest.run.id};
 if(latest.observation.outcome!=='failure')throw invalidEvidence();
 return {state:'check_failed',title,related_id:null};
}
// Internal gateway input must be a fixed protected maintainer registration,
// never owner/model/issue/log text or a run-supplied filename. Generic Hank
// live readback is deliberately excluded from executable source proof.
function sourceRegistration(r){
 return r?.kind==='verified_main_check_registration_v1'&&r.repository===REPO&&
  validEvidenceId(r.workflow_id)&&workflowPath(r.workflow_path)&&trustedAutoEvents.has(r.event)&&
  jobLabel(r.job_name)&&jobLabel(r.step_name)&&stableKey(r.job_key)&&stableKey(r.check_key)&&stableKey(r.failure_key)&&
  stableKey(r.rule_check)&&typeof r.rule_session_sha256==='string'&&/^[a-f0-9]{64}$/.test(r.rule_session_sha256)&&
  !((r.workflow_id===HANK_WORKFLOW_ID||r.workflow_path===HANK_WORKFLOW_PATH)&&
    (r.job_name==='observe'||r.step_name===HANK_OBSERVE_STEP));
}
// Read-only typed proof for the separately authorized existing mapper/gateway.
// Manual dispatches may have distinct inputs; never equate them here.
export async function readTrustedMainCheckFailure(token,key,registration,send=fetch,now=Date.now()){
 const parsed=evidenceKey.exec(key||'');
 if(!parsed||parsed[1]!=='run'||!sourceRegistration(registration)||typeof token!=='string'||token.length<20)return null;
 try{
  const run=await getEvidenceJSON(token,'/actions/runs/'+parsed[2],send);
  if(run?.id!==Number(parsed[2])||!recentTrustedRun(run,registration,now)||!completedRun(run)||run.conclusion!=='failure')return null;
  const latest=await latestExecutedObservation(token,run,registration,send,now,undefined,true);
  if(latest.run.id!==run.id||latest.run.run_attempt!==run.run_attempt||latest.observation?.outcome!=='failure')return null;
  const ref=await getEvidenceJSON(token,'/git/ref/heads/main',send);
  if(ref?.ref!=='refs/heads/main'||ref.object?.type!=='commit'||ref.object.sha!==run.head_sha)return null;
  const actual=latest.observation;
  return {kind:'verified_main_check_failure_v1',repository:REPO,branch:'main',head_repository:REPO,
   workflow_id:run.workflow_id,workflow_path:run.path,event:run.event,run_id:run.id,run_attempt:run.run_attempt,
   job_id:actual.job_id,check_run_id:actual.check_run_id,job_key:registration.job_key,check_key:registration.check_key,
   failure_key:registration.failure_key,head_sha:run.head_sha,current_main_sha:ref.object.sha,status:'completed',
   conclusion:'failure',check_conclusion:'failure',latest_comparable_run_id:latest.run.id,
   latest_comparable_run_attempt:latest.run.run_attempt,latest_comparable_status:'completed',
   latest_comparable_conclusion:'failure',observed_at:now,completed_at:actual.completed_at};
 }catch{return null;}
}
export async function readGithubReviewEvidence(token,key,send=fetch,now=Date.now(),strictStalePull=false){
 const parsed=evidenceKey.exec(key||'');
 if(!parsed||typeof token!=='string'||token.length<20)throw Error('github_evidence_invalid');
 const [,kind,num]=parsed,id=Number(num);
 if(kind==='run'){
  const run=await getEvidenceJSON(token,'/actions/runs/'+num,send);
  if(run?.id!==id||run.head_branch!=='main')throw invalidEvidence();
  if(recurringEvents.has(run.event))return reviewRecurringFailure(token,run,send,now);
  if(!['push','workflow_dispatch'].includes(run.event))throw invalidEvidence();
  const title=titleOf(run.name);
  if(run.conclusion==='success')return {state:'check_passed_now',title,related_id:null};
  if(run.status!=='completed')return {state:'check_in_progress',title,related_id:null};
  if(run.conclusion!=='failure')return {state:'check_other_outcome',title,related_id:null};
  // Manual dispatches may have different inputs; only compare auto pushes.
  if(run.event==='push'&&validEvidenceId(run.workflow_id)&&Number.isFinite(Date.parse(run.created_at))){
   const list=await getEvidenceJSON(token,'/actions/workflows/'+run.workflow_id+'/runs?branch=main&event=push&status=completed&per_page=8',send);
   if(!Array.isArray(list?.workflow_runs)||list.workflow_runs.length>8)throw Error('github_evidence_invalid');
   const next=list.workflow_runs.filter(x=>validEvidenceId(x.id)&&x.id!==id&&x.workflow_id===run.workflow_id&&
    x.head_branch==='main'&&x.event==='push'&&x.status==='completed'&&
    Number.isFinite(Date.parse(x.created_at))&&Date.parse(x.created_at)>Date.parse(run.created_at))
    .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||b.id-a.id)[0];
   if(next?.conclusion==='success')return {state:'newer_check_passed',title,related_id:next.id};
   if(next?.conclusion==='failure')return {state:'newer_check_failed',title,related_id:next.id};
  }
  return {state:'check_failed',title,related_id:null};
 }
 const row=await getEvidenceJSON(token,(kind==='issue'?'/issues/':'/pulls/')+num,send);
 if(row?.number!==id||!['open','closed'].includes(row.state)||(kind==='issue'&&row.pull_request))
  throw Error('github_evidence_invalid');
 const title=titleOf(row.title);
 if(kind==='issue')return {state:row.state==='closed'?'issue_closed':
  Array.isArray(row.assignees)&&row.assignees.length?'issue_assigned':
  !hasDiscoveryIssueEvidence(row)?'issue_no_longer_labeled':'issue_open',title,related_id:null};
 const updated=Date.parse(row.updated_at||'');
 // A stale search result can lag the exact PR endpoint. On the new
 // backlog path require explicit current unassigned/non-draft fields and
 // age bounds; legacy discovery classifications remain unchanged.
 if(strictStalePull&&(row.draft!==false||!Array.isArray(row.assignees)||row.assignees.length!==0||
   !Number.isFinite(updated)||updated>now-5*STALE_PULL_DAY||updated<now-180*STALE_PULL_DAY))
  return {state:'pull_freshness_unverified',title,related_id:null};
 const fresh=Number.isFinite(updated)&&updated<=now&&now-updated<5*86400000;
 return {state:row.merged===true?'pull_merged':row.state==='closed'?'pull_closed':
   row.draft===true?'pull_now_draft':
   Array.isArray(row.assignees)&&row.assignees.length?'pull_assigned':
   !Number.isFinite(updated)||updated>now?'pull_freshness_unverified':
   fresh?'pull_recently_active':'pull_open',title,related_id:null};
}
