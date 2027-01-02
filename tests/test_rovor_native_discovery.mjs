import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,verify} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {mintGithubReadToken} from '../integrations/hud-cloud/github-app.mjs';
import {repoCatchupStatus} from '../integrations/hud-cloud/repo-catchup.mjs';
import {nativeDiscoveryTick,nativeDiscoveryStatus,expiredDiscoveryWindow,stalePullPage} from '../integrations/hud-cloud/native-github-discovery.mjs';
import {handle} from '../integrations/hud-cloud/worker.mjs';
const NOW=Date.now(),R='r'.repeat(40),W='w'.repeat(40);
const pair=generateKeyPairSync('rsa',{modulusLength:2048});
const pem=pair.privateKey.export({type:'pkcs1',format:'pem'});
function setup(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(sql){const bound=(...a)=>({
 first:async()=>sqlite.prepare(sql).get(...a)??null,all:async()=>({results:sqlite.prepare(sql).all(...a)}),
 run:async()=>({meta:{changes:sqlite.prepare(sql).run(...a).changes}})
 });return {...bound(),bind:bound};}};
 return {sqlite,env:{DB,HUD_READER_TOKEN:R,HUD_WRITER_TOKEN:W,
  ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',ROVOR_GITHUB_APP_PRIVATE_KEY:pem,
  ROVOR_NATIVE_DISCOVERY_ENABLED:'true'}};
}
function arm(sqlite){sqlite.exec("UPDATE hud_cloud_workforce_control SET enabled=1");sqlite.prepare("UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?").run('a'.repeat(40),NOW-1000,NOW+86400000);}
function upstream(calls,extra={}){
 return async(url,init)=>{
 calls.push({url,method:init.method});assert.equal(init.redirect,'manual');
 if(url==='https://api.github.com/app/installations/456/access_tokens'){
  const [h,p,s]=init.headers.Authorization.slice(7).split('.');
  assert(verify('RSA-SHA256',Buffer.from(h+'.'+p),pair.publicKey,Buffer.from(s,'base64url')));
  assert.equal(JSON.parse(Buffer.from(p,'base64url')).iss,'123');
  assert.deepEqual(JSON.parse(init.body),{repositories:['rovor-video-engine'],permissions:{contents:'read',issues:'read',pull_requests:'read',actions:'read'}});
  return Response.json({token:'mock-installation-token-123456',expires_at:new Date(NOW+3600000).toISOString(),permissions:{contents:'read',issues:'read',pull_requests:'read',actions:'read',metadata:'read'},...extra},{status:201});
 }
 assert.equal(init.headers.Authorization,'Bearer mock-installation-token-123456');
 assert.equal(init.method,'GET');assert(url.startsWith('https://api.github.com/repos/TeamRovor/rovor-video-engine/'));
 if(url.endsWith('/actions/runs/123456'))return Response.json({id:123456,workflow_id:77,status:'completed',head_branch:'main',conclusion:'failure',event:'push',created_at:new Date(NOW-5000).toISOString(),name:'CI'});
 if(url.includes('/actions/workflows/77/'))return Response.json({workflow_runs:[]});
 if(url.includes('/actions/runs'))return Response.json({workflow_runs:[{id:123456,workflow_id:77,head_branch:'main',conclusion:'failure',event:'push',created_at:new Date(NOW-5000).toISOString(),name:'CI'}]});
 if(url.endsWith('/commits?sha=main&per_page=4'))return Response.json([{sha:'a'.repeat(40)},{sha:'b'.repeat(40)}]);
 if(url.endsWith('/commits/'+'a'.repeat(40)+'?per_page=30'))return Response.json({sha:'a'.repeat(40),files:[{filename:'architecture/ROVOR-AUTONOMOUS-DISCOVERY.md'},{filename:'integrations/hud-cloud/worker.mjs'}]});
 if(url.endsWith('/commits/'+'b'.repeat(40)+'?per_page=30'))return Response.json({sha:'b'.repeat(40),files:[{filename:'design/pipeline.md'},{filename:'integrations/hud-cloud/worker.mjs'}]});
 if(url.includes('/issues'))return Response.json([]);
 if(url.includes('/pulls'))return Response.json([]);
 throw Error('unexpected_url');
 };
}
test('native clock discovers one real evidence key with scoped GitHub App token and D1 lease',async()=>{
 const {env,sqlite}=setup();let calls=[];const send=upstream(calls);
 assert.equal((await nativeDiscoveryTick(env,NOW,send)).state,'stopped');assert.equal(calls.length,0);
 arm(sqlite);
 const results=await Promise.all([nativeDiscoveryTick(env,NOW,send),nativeDiscoveryTick(env,NOW,send)]);
 assert.equal(results.filter(x=>x.state==='owner_review_draft_queued').length,1);
 assert.equal(calls.length,10);
 assert.equal(sqlite.prepare('SELECT discovery_key FROM hud_auto_discovery_inbox').get().discovery_key,'run-123456');
 assert.equal((await nativeDiscoveryStatus(env)).last_check.result_state,'owner_review_draft_queued');
 assert.equal((await nativeDiscoveryTick(env,NOW+1000,send)).state,'interval_not_due');
 assert.equal(calls.length,10);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});
test('one transient authenticated metadata interruption recovers the genuine discovery without another token mint',async()=>{
 for(const fault of ['timeout','network','503']){
  const {env,sqlite}=setup();arm(sqlite);let attempts=0;const calls=[],base=upstream(calls);
  const send=async(url,init)=>{
   if(url.includes('/issues?')&&++attempts===1){assert.equal(init.method,'GET');assert.equal(init.headers.Authorization,'Bearer mock-installation-token-123456');
    if(fault==='timeout')throw new DOMException('fixture','TimeoutError');if(fault==='network')throw new TypeError('fixture');return new Response(null,{status:503});}
   return base(url,init);
  };
  const result=await nativeDiscoveryTick(env,NOW,send);assert.equal(result.state,'owner_review_draft_queued');assert.equal(attempts,2);
  assert.equal(calls.filter(x=>x.method==='POST').length,1);assert.equal(sqlite.prepare('SELECT count(*) n FROM hud_auto_discovery_inbox').get().n,1);
 }
});
test('discovery refuses auth, rate metadata, redirects and repeated transient failure without spending or retrying token mint',async()=>{
 for(const [status,headers,count] of [[401,{},1],[403,{},1],[429,{},1],[503,{'Retry-After':'30'},1],[503,{'X-RateLimit-Remaining':'0'},1],[302,{Location:'https://evil.test/'},1],[503,{},2]]){
  const {env,sqlite}=setup();arm(sqlite);let attempts=0;const calls=[],base=upstream(calls);
  const send=async(url,init)=>{if(url.includes('/issues?')){attempts++;assert.equal(init.method,'GET');assert.equal(init.headers.Authorization,'Bearer mock-installation-token-123456');return new Response(null,{status,headers});}return base(url,init);};
  assert.equal((await nativeDiscoveryTick(env,NOW,send)).state,'github_read_unavailable');assert.equal(attempts,count);
  assert.equal(calls.filter(x=>x.method==='POST').length,1);assert.equal(sqlite.prepare('SELECT count(*) n FROM hud_auto_discovery_inbox').get().n,0);
 }
 const {env,sqlite}=setup();arm(sqlite);let attempts=0;
 assert.equal((await nativeDiscoveryTick(env,NOW,async()=>{attempts++;throw new DOMException('fixture','TimeoutError');})).state,'github_read_unavailable');assert.equal(attempts,1);
});
test('credential scope escalation and redirect fail closed without repository access',async()=>{
 const {env,sqlite}=setup();arm(sqlite);
 const calls=[];const result=await nativeDiscoveryTick(env,NOW,upstream(calls,{permissions:{contents:'write',issues:'read',pull_requests:'read',actions:'read'}}));
 assert.equal(result.state,'github_read_unavailable');assert.equal(calls.length,1);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM hud_auto_discovery_inbox').get().n,0);
 await assert.rejects(()=>mintGithubReadToken(env,NOW,async()=>new Response(null,{status:302,headers:{Location:'https://evil.test/'}})));
});
test('private readback never exposes app key or installation token; absent setup makes no calls',async()=>{
 const {env}=setup();
 const route='https://hud.test/api/hud/workforce/native-discovery';
 assert.equal((await handle(new Request(route),env)).status,401);
 const reply=await handle(new Request(route,{headers:{Authorization:'Bearer '+R}}),env);
 assert.equal(reply.status,200);const raw=await reply.text();assert(!raw.includes('PRIVATE KEY'));assert(!raw.includes('mock-installation-token'));
 const result=await nativeDiscoveryTick({...env,ROVOR_NATIVE_DISCOVERY_ENABLED:'false'},NOW,async()=>{throw Error('no request');});
 assert.equal(result.state,'not_configured');
});

test('full shared draft budget still records independent read-only proof without intake or inference',async()=>{
 const {env,sqlite}=setup();arm(sqlite);
 const insert=sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')");
 for(let i=0;i<6;i++)insert.run(crypto.randomUUID(),'issue-'+(i+1),Math.floor(NOW/86400000),NOW,'test draft',50);
 const calls=[];const result=await nativeDiscoveryTick(env,NOW,upstream(calls));
 assert.equal(result.state,'daily_draft_budget_reached');assert.equal(calls.length,8);
 const status=await nativeDiscoveryStatus(env);assert.equal(status.standing_ready,true);
 assert.equal(status.last_check.result_state,'daily_draft_budget_reached');assert.equal(status.last_check.discovery_key,null);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM hud_auto_discovery_inbox').get().n,6);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM hud_cloud_workforce_jobs').get().n,0);
 assert.equal((await nativeDiscoveryTick(env,NOW+1000,upstream(calls))).state,'interval_not_due');assert.equal(calls.length,8);
 sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
 assert.equal((await nativeDiscoveryStatus(env)).standing_ready,false);
 assert.equal((await nativeDiscoveryTick(env,NOW+3600000,upstream(calls))).state,'stopped');assert.equal(calls.length,8);
});


test('native read-only catch-up records bounded GitHub metadata, not source or messages',async()=>{
 const {env,sqlite}=setup();arm(sqlite);const calls=[];
 assert.equal((await nativeDiscoveryTick(env,NOW,upstream(calls))).state,'owner_review_draft_queued');
 const out=await repoCatchupStatus(env);
 assert.equal(out.state,'ready');assert.equal(out.observed_at,NOW);
 assert.equal(out.snapshot.head_sha,'a'.repeat(40));
 assert.deepEqual(out.snapshot.recent_commit_shas,['a'.repeat(40),'b'.repeat(40)]);
 assert.deepEqual(out.snapshot.changed_paths,['architecture/ROVOR-AUTONOMOUS-DISCOVERY.md','integrations/hud-cloud/worker.mjs','design/pipeline.md']);
 assert.equal(out.snapshot.scanned_commit_count,2);
 assert.equal(out.snapshot.commit_file_counts.length,2);
 assert.equal(out.snapshot_freshness,'fresh');
 assert.deepEqual(out.snapshot.failed_run_ids,[123456]);
 assert.equal(out.model_called,false);assert.equal(out.repository_written,false);
 assert(!JSON.stringify(out).includes('mock-installation-token'));
 const url='https://hud.test/api/hud/workforce/repo-catchup';
 assert.equal((await handle(new Request(url),env)).status,401);
 const reader=await handle(new Request(url,{headers:{Authorization:'Bearer '+R}}),env);
 assert.equal(reader.status,200);
 assert.equal((await reader.json()).snapshot.head_sha,'a'.repeat(40));
 assert(calls.every(x=>x.method==='GET'||x.url.endsWith('/access_tokens')));
});
test('catch-up GitHub failure does not block evidence discovery or erase last successful snapshot',async()=>{
 const {env,sqlite}=setup();arm(sqlite);
 await nativeDiscoveryTick(env,NOW,upstream([]));
 const send=async(url,init)=>{
  if(url.includes('/commits?'))return new Response('denied',{status:403});
  const response=await upstream([])(url,init);
  if(url.endsWith('/access_tokens')){
   const token=await response.json();
   return Response.json({...token,expires_at:new Date(NOW+7200000).toISOString()},{status:201});
  }
  return response;
 };
 const later=await nativeDiscoveryTick(env,NOW+3600001,send);
 assert(['no_new_evidence_backed_work','owner_review_draft_queued'].includes(later.state));
 const out=await repoCatchupStatus(env);
 assert.equal(out.state,'read_unavailable');assert.equal(out.observed_at,NOW);
 assert.equal(out.snapshot.head_sha,'a'.repeat(40));assert.equal(out.checked_at,NOW+3600001);
 assert.equal(out.snapshot_freshness,'fresh');
 assert.equal((await repoCatchupStatus(env,NOW+3*3600000)).snapshot_freshness,'stale');
});


test('writer-only catch-up refresh makes a real bounded GitHub metadata read without submitting jobs',async()=>{
 const {env,sqlite}=setup();arm(sqlite);const calls=[];const url='https://hud.test/api/hud/workforce/repo-catchup/refresh';
 assert.equal((await handle(new Request(url,{method:'POST'}),env,NOW,upstream(calls))).status,401);
 assert.equal((await handle(new Request(url,{method:'POST',headers:{Authorization:'Bearer '+R}}),env,NOW,upstream(calls))).status,401);
 assert.equal(calls.length,0);
 const real=await handle(new Request(url,{method:'POST',headers:{Authorization:'Bearer '+W}}),env,NOW,upstream(calls));
 assert.equal(real.status,200);assert.equal((await real.json()).state,'ready');
 assert.equal(calls.length,8);
 assert.equal((await repoCatchupStatus(env)).snapshot.head_sha,'a'.repeat(40));
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,0);
 const next=await handle(new Request(url,{method:'POST',headers:{Authorization:'Bearer '+W}}),env,NOW,upstream(calls));
 assert.equal(next.status,200);assert.equal((await next.json()).state,'interval_not_due');
 assert.equal(calls.length,8);
});
test('catch-up refresh honors STOP and never touches GitHub when disarmed',async()=>{
 const {env,sqlite}=setup();const calls=[];const url='https://hud.test/api/hud/workforce/repo-catchup/refresh';
 const blocked=await handle(new Request(url,{method:'POST',headers:{Authorization:'Bearer '+W}}),env,NOW,upstream(calls));
 assert.equal(blocked.status,409);assert.equal((await blocked.json()).state,'stopped');
 assert.equal(calls.length,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_native_repo_catchup').get().n,0);
});


test('writer catch-up refresh accepts truly empty POST streams but rejects payload data',async()=>{
 const {env,sqlite}=setup();arm(sqlite);const url='https://hud.test/api/hud/workforce/repo-catchup/refresh';
 const calls=[];const empty=new Request(url,{method:'POST',headers:{Authorization:'Bearer '+W},body:''});
 assert(empty.body!==null); // Fetch may expose an empty stream.
 const result=await handle(empty,env,NOW,upstream(calls));
 assert.equal(result.status,200);assert.equal((await result.json()).state,'ready');
 assert.equal(calls.length,8);
 const bad=new Request(url,{method:'POST',headers:{Authorization:'Bearer '+W},body:'not-empty'});
 const denied=await handle(bad,env,NOW+1,upstream(calls));
 assert.equal(denied.status,400);
 assert.equal((await denied.json()).error,'body_not_allowed');
 assert.equal(calls.length,8);
});

test('native intake skips a resolved push before it can consume any D1 draft capacity',async()=>{
 const {env,sqlite}=setup();arm(sqlite);
 const base=upstream([]);
 const send=(url,init)=>url.includes('/actions/workflows/77/')?Response.json({workflow_runs:[
  {id:123457,workflow_id:77,status:'completed',head_branch:'main',event:'push',conclusion:'success',created_at:new Date(NOW-1000).toISOString()}
 ]}):base(url,init);
 const result=await nativeDiscoveryTick(env,NOW,send);
 assert.equal(result.state,'no_new_evidence_backed_work');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,0);
});

function enableHostedIdle(sqlite,at=NOW){
 sqlite.prepare("INSERT INTO hud_hosted_bootstrap_route(id,connection_id,marker,verified_at,activated_at) VALUES(1,?,?,?,?)").run('fixture-route','c'.repeat(64),at,at);
 sqlite.prepare("INSERT INTO hud_hosted_worker_contact(id,observed_at) VALUES(1,?)").run(at);
}
test('idle hosted discovery records verified metadata without a queued model report',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 const calls=[];const result=await nativeDiscoveryTick(env,NOW,upstream(calls));
 assert.equal(result.state,'owner_review_draft_queued');
 assert.notEqual(result.assignment_queued,true);
 assert.equal(sqlite.prepare('SELECT discovery_key FROM hud_auto_discovery_inbox').get().discovery_key,'run-123456');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
 assert.equal((await nativeDiscoveryTick(env,NOW+1000,upstream(calls))).state,'interval_not_due');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});
test('one hosted discovery scan buffers six verified findings but never promotes plan-only work',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 const calls=[],base=upstream(calls);
 const issues=Array.from({length:8},(_,i)=>({number:940+i,state:'open',title:'P0: verified repair '+i,updated_at:new Date(NOW).toISOString(),assignees:[]}));
 const send=async(url,init)=>url.includes('/issues?')?Response.json(issues):url.includes('/actions/runs?')?Response.json({workflow_runs:[]}):base(url,init);
 const result=await nativeDiscoveryTick(env,NOW,send);
 assert.equal(result.state,'owner_review_draft_queued');
 assert.notEqual(result.assignment_queued,true);
 assert.equal(result.discovery_key,'issue-940');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,6);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,0);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_auto_discovery_inbox d WHERE NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.task_id='cloud-discovery-'||d.discovery_key)").get().n,6);
 assert.equal((await nativeDiscoveryTick(env,NOW+1000,send)).state,'interval_not_due');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,6);
 sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(NOW+2000);
 const next=await nativeDiscoveryTick(env,NOW+2000,async()=>{throw Error('metadata only must not cause inference');});
 assert.equal(next.state,'interval_not_due');
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,0);
});
test('legacy discovery still admits only one candidate per scan',async()=>{
 const {env,sqlite}=setup();arm(sqlite);
 const base=upstream([]);
 const issues=Array.from({length:8},(_,i)=>({number:950+i,state:'open',title:'P0: verified repair '+i,updated_at:new Date(NOW).toISOString(),assignees:[]}));
 const send=async(url,init)=>url.includes('/issues?')?Response.json(issues):url.includes('/actions/runs?')?Response.json({workflow_runs:[]}):base(url,init);
 const result=await nativeDiscoveryTick(env,NOW,send);
 assert.equal(result.state,'owner_review_draft_queued');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});
test('existing fresh metadata never refills idle hosted model queue and respects STOP',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state) VALUES(1,?,?,'no_new_evidence_backed_work')").run(NOW,NOW);
 sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),'issue-939',Math.floor(NOW/86400000),NOW,'[ROVOR-DISCOVERY:issue-939] Real public issue',90);
 sqlite.exec("UPDATE hud_cloud_workforce_control SET enabled=0");
 let calls=0;const send=async()=>{calls++;throw Error('no network required');};
 assert.equal((await nativeDiscoveryTick(env,NOW+1,send)).state,'stopped');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
 sqlite.exec("UPDATE hud_cloud_workforce_control SET enabled=1");
 assert.equal((await nativeDiscoveryTick(env,NOW+2,send)).state,'interval_not_due');
 assert.equal(calls,0);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,0);
 assert.equal((await nativeDiscoveryTick(env,NOW+3,send)).state,'interval_not_due');assert.equal(calls,0);
});
test('only a connected idle queue with unused budget scans before the normal hour',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state) VALUES(1,?,?,'no_new_evidence_backed_work')").run(NOW,NOW);
 const calls=[];assert.equal((await nativeDiscoveryTick(env,NOW+4*60000,upstream(calls))).state,'interval_not_due');
 sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(NOW+5*60000);
 const send=async(url,init)=>url.includes('/issues?')?Response.json([{number:939,state:'open',title:'P0: actual workforce repair',updated_at:new Date(NOW+5*60000).toISOString(),assignees:[]}]) : url.includes('/actions/runs?')?Response.json({workflow_runs:[]}):upstream(calls)(url,init);
 const result=await nativeDiscoveryTick(env,NOW+5*60000,send);
 assert.notEqual(result.assignment_queued,true);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,0);
 assert.equal(sqlite.prepare('SELECT discovery_key FROM hud_auto_discovery_inbox').get().discovery_key,'issue-939');
});
test('idle replenishment cannot jump ahead of a saved explicit request',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state) VALUES(1,?,?,'no_new_evidence_backed_work')").run(NOW,NOW);
 sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),'issue-939',Math.floor(NOW/86400000),NOW,'[ROVOR-DISCOVERY:issue-939] Real public issue',90);
 sqlite.prepare("INSERT INTO hud_pending_typed_work(id,job_id,session_sha256,request_text,employee,kind,series_approved_at,source_commit,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,?,?,?,'waiting')").run('d'.repeat(64),'gc-chat-task-'+ 'a'.repeat(40),'e'.repeat(64),'Real owner assignment','Mike','code_review',NOW-1000,'a'.repeat(40),NOW,NOW+60000);
 const calls=[];assert.equal((await nativeDiscoveryTick(env,NOW+1,upstream(calls))).state,'interval_not_due');assert.equal(calls.length,0);
 const {refillDiscovery,HOSTED_BACKGROUND_DAILY}=await import('../integrations/hud-cloud/approved-workforce.mjs');
 const series=sqlite.prepare('SELECT active,source_commit,approved_at,expires_at FROM hud_cloud_workforce_series WHERE id=1').get();
 assert.equal((await refillDiscovery(env.DB,series,NOW+2,HOSTED_BACKGROUND_DAILY)).queued,false);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
 sqlite.exec("UPDATE hud_pending_typed_work SET state='expired'");
 assert.equal((await nativeDiscoveryTick(env,NOW+3,upstream(calls))).state,'interval_not_due');
});

test('hosted discovery continues after six already attempted drafts on the same UTC day',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 const insert=sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')");
 for(let i=1;i<=6;i++){
  const key='issue-'+i;insert.run(crypto.randomUUID(),key,Math.floor(NOW/86400000),NOW-1000,'Prior verified discovery',50);
  sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,'Mike','code_review','Previous investigation','Already attempted',?,'v2',?,'failed','not_recorded')").run('prior-'+i,'cloud-discovery-'+key,'a'.repeat(40),NOW-1000);
 }
 const result=await nativeDiscoveryTick(env,NOW,upstream([]));assert.equal(result.state,'owner_review_draft_queued');assert.notEqual(result.assignment_queued,true);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM hud_auto_discovery_inbox').get().n,7);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,0);
});

test('explicit keep-working request reports actual queue rather than numeric findings',async()=>{
 const {requestBusinessWork}=await import('../integrations/hud-cloud/business-autonomy.mjs');
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state) VALUES(1,?,?,'no_new_evidence_backed_work')").run(NOW,NOW);
 sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),'issue-942',Math.floor(NOW/86400000),NOW,'[ROVOR-DISCOVERY:issue-942] Real open public issue',90);
 const body={confirm:'continue_public_business_work_v1'};
 const first=await requestBusinessWork(env,body,NOW+1);
 assert.equal(first.status,200,JSON.stringify(first.body));assert.notEqual(first.body.native_discovery_state,'hosted_assignment_queued');assert.equal(first.body.inference_started,false);
 assert.equal(first.body.active_jobs,sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain')").get().n);
 assert.equal(first.body.work_counts.queued,sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE task_id='cloud-discovery-issue-942'").get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
 const again=await requestBusinessWork(env,body,NOW+2);assert.equal(again.status,200);
 assert.equal(again.body.active_jobs,sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain')").get().n);
});

test('native discovery revalidates expired never-attempted evidence exactly once without replay',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 const old=NOW-37*3600000,key='issue-981',id=crypto.randomUUID();
 sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(id,key,Math.floor(old/86400000),old,'[ROVOR-DISCOVERY:'+key+'] Original immutable report',90);
 const candidate={number:981,state:'open',title:'P0: actual reproducible repair',updated_at:new Date(NOW).toISOString(),assignees:[],labels:[]};
 const calls=[],base=upstream(calls);let proofReads=0;
 const send=async(url,init)=>{
  if(url.includes('/issues?'))return Response.json([candidate]);
  if(url.endsWith('/issues/981')){proofReads++;return Response.json(candidate);}
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  return base(url,init);
 };
 const result=await nativeDiscoveryTick(env,NOW,send);
 assert.notEqual(result.assignment_queued,true);assert.equal(result.discovery_key,key);assert.equal(proofReads,1);
 assert.equal(sqlite.prepare('SELECT created_at FROM hud_auto_discovery_inbox WHERE id=?').get(id).created_at,old);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,1);
 const proof=sqlite.prepare('SELECT * FROM hud_auto_discovery_revalidations').get();
 assert.equal(proof.discovery_key,key);assert.equal(proof.evidence_state,'issue_open');assert(proof.observed_at>=NOW);
 assert.throws(()=>sqlite.exec("UPDATE hud_auto_discovery_revalidations SET observed_at=observed_at+1"),/discovery_revalidation_immutable/);
 assert.throws(()=>sqlite.exec("DELETE FROM hud_auto_discovery_revalidations"),/discovery_revalidation_immutable/);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE task_id=?").get('cloud-discovery-'+key).n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
 sqlite.exec("UPDATE hud_cloud_workforce_jobs SET state='failed' WHERE state='queued'");
 sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(NOW+38*3600000);
 await nativeDiscoveryTick(env,NOW+38*3600000,send);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE task_id=?").get('cloud-discovery-'+key).n,0);
});

test('expired discovery revalidation fails closed on changed evidence, STOP, or prior attempt',async()=>{
 for(const scenario of ['closed','assigned','unavailable','stopped','attempted','legacy']){
  const {env,sqlite}=setup();arm(sqlite);if(scenario!=='legacy')enableHostedIdle(sqlite);
  const old=NOW-37*3600000,key='issue-982';
  sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),key,Math.floor(old/86400000),old,'Original immutable report',90);
  if(scenario==='attempted')sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES(?,?,'Mike','code_review','Old','Old',?,'v2',?,'failed','not_recorded')").run('prior-attempt','cloud-discovery-'+key,'a'.repeat(40),old);
  const candidate={number:982,state:'open',title:'P0: actual defect',updated_at:new Date(NOW).toISOString(),assignees:[],labels:[]};
  const base=upstream([]);let reads=0;
  const send=async(url,init)=>{
   if(url.includes('/issues?'))return Response.json([candidate]);
   if(url.endsWith('/issues/982')){
    reads++;
    if(scenario==='unavailable')return new Response(null,{status:503});
    if(scenario==='stopped')sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
    return Response.json({...candidate,...(scenario==='closed'?{state:'closed'}:scenario==='assigned'?{assignees:[{login:'active-owner'}]}:{})});
   }
   if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
   return base(url,init);
  };
  await nativeDiscoveryTick(env,NOW,send);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_revalidations').get().n,0,scenario);
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,0,scenario);
  assert.equal(sqlite.prepare('SELECT created_at FROM hud_auto_discovery_inbox WHERE discovery_key=?').get(key).created_at,old,scenario);
  if(scenario==='attempted'||scenario==='legacy')assert.equal(reads,0,scenario);
 }
});

test('revalidated evidence consumes the same atomic hosted pending capacity, without rewriting originals',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 const {recordDiscoveryRevalidation,discoveryStatus}=await import('../integrations/hud-cloud/discovery-inbox.mjs');
 const old=NOW-37*3600000,insert=sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')");
 for(let i=0;i<12;i++)insert.run(crypto.randomUUID(),'issue-'+(1000+i),Math.floor((i<5?NOW:old)/86400000),i<5?NOW:old,'Original',90);
 const attempts=await Promise.all(Array.from({length:7},(_,i)=>recordDiscoveryRevalidation(env.DB,'issue-'+(1005+i),'issue_open',NOW)));
 assert.equal(attempts.filter(x=>x.status===202).length,1);
 assert.equal((await discoveryStatus(env.DB,NOW)).body.fresh_unattempted,6);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_revalidations').get().n,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox WHERE created_at=?').get(old).n,7);
});

test('expired never-attempted PR outside current GitHub listings is independently revalidated',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 const old=NOW-40*86400000,key='pr-515';
 sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),key,Math.floor(old/86400000),old,'Original stale PR review',42);
 const base=upstream([]);let direct=0;
 const send=async(url,init)=>{
  if(url.includes('/issues?')||url.includes('/pulls?'))return Response.json([]);
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  if(url.endsWith('/pulls/515')){direct++;return Response.json({number:515,state:'open',draft:false,merged:false,assignees:[],title:'Existing unresolved pull',updated_at:new Date(old).toISOString()});}
  return base(url,init);
 };
 const result=await nativeDiscoveryTick(env,NOW,send);
 assert.equal(direct,1);assert.notEqual(result.assignment_queued,true);
 assert.equal(result.discovery_key,key);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_revalidations').get().n,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,1);
});

test('targeted expired window is bounded and rotates past stale findings',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 const old=NOW-40*86400000,ins=sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')");
 for(let i=0;i<12;i++)ins.run(crypto.randomUUID(),'pr-'+(700+i),Math.floor(old/86400000),old-i,'Original stale PR',42);
 const checked=[],base=upstream([]);
 const send=async(url,init)=>{
  if(url.includes('/issues?')||url.includes('/pulls?'))return Response.json([]);
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  const match=url.match(/\/pulls\/(\d+)$/);
  if(match){checked.push(Number(match[1]));return Response.json({number:Number(match[1]),state:'closed',merged:true,title:'Superseded',updated_at:new Date(old).toISOString()});}
  return base(url,init);
 };
 await nativeDiscoveryTick(env,NOW,send);
 assert.equal(checked.length,6);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_revalidations').get().n,0);
 sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(NOW+5*60000);
 await nativeDiscoveryTick(env,NOW+5*60000,send);
 assert.equal(checked.length,12);
 // The independent coprime stride deliberately overlaps at most part of
 // a full window to guarantee coverage even when the next capacity changes.
 sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(NOW+10*60000);
 await nativeDiscoveryTick(env,NOW+10*60000,send);
 assert.equal(checked.length,18);assert.equal(new Set(checked).size,12);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});

test('mixed current candidates cannot permanently skip expired discovery keys',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 const old=NOW-37*3600000,insert=sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')");
 // The five current list entries are already expired proposals. Their
 // independent exact reads say closed; they consume scan slots but cannot
 // refresh evidence. Twelve other expired PRs are outside the live listing.
 const current=Array.from({length:5},(_,i)=>({number:900+i,state:'open',title:'P0: stale list entry',updated_at:new Date(NOW).toISOString(),assignees:[],labels:[]}));
 for(const issue of current)insert.run(crypto.randomUUID(),'issue-'+issue.number,Math.floor(old/86400000),old,'Original immutable issue proposal',90);
 for(let i=0;i<12;i++)insert.run(crypto.randomUUID(),'pr-'+(700+i),Math.floor(old/86400000),old-i,'Original immutable PR proposal',42);
 const expiredReads=[],base=upstream([]);let currentReads=0;
 const send=async(url,init)=>{
  if(url.includes('/issues?'))return Response.json(current);
  if(url.includes('/pulls?'))return Response.json([]);
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  const issue=url.match(/\/issues\/(\d+)$/);
  if(issue){currentReads++;return Response.json({...current.find(x=>x.number===Number(issue[1])),state:'closed'});}
  const pr=url.match(/\/pulls\/(\d+)$/);
  if(pr){expiredReads.push(Number(pr[1]));return Response.json({number:Number(pr[1]),state:'closed',merged:true,title:'Superseded',updated_at:new Date(old).toISOString()});}
  return base(url,init);
 };
 for(let step=0;step<12;step++){
  const at=NOW+step*5*60000;
  sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(at);
  const before=expiredReads.length,previousCurrent=currentReads;
  await nativeDiscoveryTick(env,at,send);
  assert.equal(currentReads-previousCurrent,5);
  assert.equal(expiredReads.length-before,1,'use only the one remaining slot in this six-finding scan');
 }
 assert.equal(new Set(expiredReads).size,12,'every expired key must get a fresh exact eligibility check');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_revalidations').get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,17);
});


test('expired-window rotation is independent of variable available slots',()=>{
 const tickMs=5*60000;
 for(let count=1;count<=50;count++){
  const keys=Array.from({length:count},(_,i)=>'pr-'+(700+i)),seen=new Set();
  for(let tick=0;tick<count;tick++){
   const available=tick%2===0?1:6;
   const window=expiredDiscoveryWindow(keys,tick*tickMs,available);
   assert.equal(window.length,Math.min(available,count));
   assert.equal(new Set(window).size,window.length,'one scan never duplicates a key');
   for(const key of window){assert(keys.includes(key));seen.add(key);}
  }
  assert.equal(seen.size,count,'variable capacity must not permanently skip a fixed eligible key');
 }
 assert.deepEqual(expiredDiscoveryWindow([],NOW,1),[]);
 assert.deepEqual(expiredDiscoveryWindow(['pr-1'],NOW,0),[]);
});

test('low hosted evidence buffer replenishes while a real assignment is running without admitting a second job',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state) VALUES(1,?,?,'no_new_evidence_backed_work')").run(NOW,NOW);
 sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,state,human_review) VALUES(?,?,'Mike','code_review','Distinct running investigation','Public work',?,'v2',?,?,'running','not_recorded')").run('running-job','existing-work','a'.repeat(40),NOW-1000,NOW);
 const at=NOW+5*60000;
 sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(at);
 const calls=[],base=upstream(calls);
 const send=async(url,init)=>url.includes('/issues?')?Response.json([{number:979,state:'open',title:'P0: genuine fresh defect',updated_at:new Date(at).toISOString(),assignees:[]}]) : url.includes('/actions/runs?')?Response.json({workflow_runs:[]}):base(url,init);
 const result=await nativeDiscoveryTick(env,at,send);
 assert.equal(result.state,'owner_review_draft_queued','existing idle-period clock should also fill a depleted evidence buffer while work is active');
 assert.notEqual(result.assignment_queued,true,'buffering evidence does not admit a second assignment');
 assert.equal(sqlite.prepare('SELECT discovery_key FROM hud_auto_discovery_inbox').get().discovery_key,'issue-979');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
 assert.equal(sqlite.prepare('SELECT state FROM hud_cloud_workforce_jobs WHERE id=?').get('running-job').state,'running');
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
 assert.equal(calls.filter(c=>c.method==='POST').length,1,'only scoped GitHub installation-token mint; no model request');
});

test('active buffering keeps STOP, uncertain isolation, fresh contact and low-water guard',async()=>{
 const at=NOW+5*60000;
 for(const reason of ['stop','uncertain','stale','healthy-buffer','owner-waiting']){
  const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
  sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state) VALUES(1,?,?,'no_new_evidence_backed_work')").run(NOW,NOW);
  sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,state,human_review) VALUES(?,?,'Mike','code_review','Existing investigation','Public work',?,'v2',?,?,?,'not_recorded')").run('active-job','existing-work','a'.repeat(40),NOW-1000,NOW,reason==='uncertain'?'uncertain':'running');
  if(reason!=='stale')sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(at);
  if(reason==='stop')sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
  if(reason==='healthy-buffer')for(let i=0;i<2;i++)sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),'issue-'+(990+i),Math.floor(NOW/86400000),NOW,'Verified prior proposal',90);
  if(reason==='owner-waiting')sqlite.prepare("INSERT INTO hud_pending_typed_work(id,job_id,session_sha256,request_text,employee,kind,series_approved_at,source_commit,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,?,?,?,'waiting')").run('d'.repeat(64),'gc-chat-task-'+'a'.repeat(40),'e'.repeat(64),'Real owner assignment','Mike','code_review',NOW-1000,'a'.repeat(40),NOW,at+60000);
  let calls=0;const result=await nativeDiscoveryTick(env,at,async()=>{calls++;throw Error('no expected network');});
  assert.equal(result.state,reason==='stop'?'stopped':'interval_not_due',reason);assert.equal(calls,0,reason);
 }
});

test('idle discovery sees genuinely stale unassigned PR evidence hidden behind eight new PRs, with current exact rechecks',async()=>{
 const {env,sqlite}=setup();arm(sqlite);const at=NOW+((8-(Math.floor(NOW/(5*60000))%8))%8)*5*60000;enableHostedIdle(sqlite,at);
 const old=new Date(NOW-8*86400000).toISOString(),recent=new Date(NOW-1000).toISOString(),repo='https://api.github.com/repos/TeamRovor/rovor-video-engine';
 const newest=Array.from({length:8},(_,i)=>({number:1000+i,state:'open',draft:false,assignees:[],updated_at:recent}));
 const candidates=[777,778,779,780,781,782].map(number=>({number,state:'open',assignees:[],updated_at:old,pull_request:{url:repo+'/pulls/'+number},repository_url:repo}));
 // Real immutable prior attempt must not be re-admitted or re-read.
 sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),'pr-781',Math.floor(NOW/86400000),NOW-1000,'Previously attempted exact evidence',42);
 sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state) VALUES(?,?,'Mike','code_review','Prior public investigation','Public evidence',?,'v2',?,'failed')").run('prior-job','cloud-discovery-pr-781','a'.repeat(40),NOW-1000);
 const pages=[],exact=[],calls=[],base=upstream(calls);
 const send=async(url,init)=>{
  if(url.includes('/search/issues?')){
   const p=new URL(url).searchParams;assert.match(p.get('q'),/repo:TeamRovor\/rovor-video-engine is:pr is:open no:assignee draft:false updated:/);assert.equal(p.get('per_page'),'8');assert.equal(init.method,'GET');assert.equal(init.redirect,'manual');
   pages.push(Number(p.get('page')));return Response.json({total_count:52,incomplete_results:false,items:candidates.map(x=>x.number===782?{...x,repository_url:'https://api.github.com/repos/other/repo'}:x)});
  }
  if(url.includes('/pulls?'))return Response.json(newest);
  if(url.includes('/issues?')||url.includes('/actions/runs?'))return Response.json(url.includes('/actions/')?{workflow_runs:[]}:[]);
  const m=url.match(/\/pulls\/(\d+)$/);
  if(m){const n=Number(m[1]);exact.push(n);return Response.json({number:n,title:'Actual public PR',state:n===778?'closed':'open',draft:n===779,assignees:[],updated_at:n===780?recent:old});}
  return base(url,init);
 };
 const result=await nativeDiscoveryTick(env,at,send);
 assert.notEqual(result.assignment_queued,true);assert.equal(result.discovery_key,'pr-777');
 assert.deepEqual(pages,[1]);assert.deepEqual(exact,[777,778,779,780]);
 assert.deepEqual(sqlite.prepare("SELECT discovery_key FROM hud_auto_discovery_inbox ORDER BY discovery_key").all().map(x=>x.discovery_key),['pr-777','pr-781']);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
});

test('depleted discovery rotates one bounded stale PR window across all known pages without fake admissions',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 const pages=[],repo='https://api.github.com/repos/TeamRovor/rovor-video-engine',old=new Date(NOW-12*86400000).toISOString(),base=upstream([]);
 const send=async(url,init)=>{
  if(url.includes('/search/issues?')){
   const page=Number(new URL(url).searchParams.get('page'));pages.push(page);
   return Response.json({total_count:52,incomplete_results:false,items:page>7?[]:[{number:900+page,state:'open',assignees:[],updated_at:old,pull_request:{url:repo+'/pulls/'+(900+page)},repository_url:repo}]});
  }
  if(url.includes('/pulls?')||url.includes('/issues?'))return Response.json([]);
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  const m=url.match(/\/pulls\/(\d+)$/);if(m)return Response.json({number:Number(m[1]),title:'Superseded real PR',state:'closed',merged:true,updated_at:old});
  return base(url,init);
 };
 for(let step=0;step<8;step++){
  const at=NOW+step*5*60000;sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(at);
  assert.equal((await nativeDiscoveryTick(env,at,send)).state,'no_new_evidence_backed_work');
 }
 assert.equal(pages[0],stalePullPage(NOW));
 assert.deepEqual([...new Set(pages.slice(1))].sort((a,b)=>a-b),[1,2,3,4,5,6,7]);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});

test('optional stale backlog search fails closed, preserves independently verified old evidence, and never writes after STOP',async()=>{
 const repo='https://api.github.com/repos/TeamRovor/rovor-video-engine',old=new Date(NOW-8*86400000).toISOString();
 for(const reason of ['denied','incomplete','stop','expired-proof']){
  const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
  if(reason==='expired-proof')sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),'pr-850',Math.floor((NOW-37*3600000)/86400000),NOW-37*3600000,'[ROVOR-DISCOVERY:pr-850] Existing immutable report',42);
  let exact=0,posts=0,searches=0;const base=upstream([]);
  const send=async(url,init)=>{
   if(url.includes('/search/issues?')){
    searches++;
    if(reason==='denied'||reason==='expired-proof')return new Response('',{status:403});
    if(reason==='stop')sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
    return Response.json({total_count:1,incomplete_results:reason==='incomplete',items:[{number:849,state:'open',assignees:[],updated_at:old,pull_request:{url:repo+'/pulls/849'},repository_url:repo}]});
   }
   if(url.includes('/pulls?')||url.includes('/issues?'))return Response.json([]);
   if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
   const m=url.match(/\/pulls\/(\d+)$/);if(m){exact++;return Response.json({number:Number(m[1]),state:'open',title:'Existing stale public PR',draft:false,assignees:[],updated_at:old});}
   if(init.method==='POST')posts++;
   return base(url,init);
  };
  const result=await nativeDiscoveryTick(env,NOW,send);
  assert.equal(searches,1,reason);assert.equal(posts,1,reason);
  if(reason==='expired-proof'){
   assert.notEqual(result.assignment_queued,true);assert.equal(exact,1);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_auto_discovery_revalidations WHERE discovery_key='pr-850'").get().n,1);
  }else{
   assert.equal(result.state,reason==='stop'?'stopped':'github_read_unavailable',reason);
   assert.equal(exact,0,reason);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,0,reason);
   assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0,reason);
  }
 }
});


test('older PR page selection does not restart at page one during repeated VPS cold starts',()=>{
 const tick=5*60000;
 for(let pages=1;pages<=125;pages++){
  const seen=new Set(Array.from({length:pages},(_,i)=>stalePullPage(NOW+i*tick,pages)));
  assert.equal(seen.size,pages);
 }
 const coldStarts=new Set(Array.from({length:8},(_,i)=>stalePullPage(NOW+i*tick)));
 assert.deepEqual([...coldStarts].sort((a,b)=>a-b),[1,2,3,4,5,6,7,8]);
 assert.equal(stalePullPage(-1),1);assert.equal(stalePullPage(NOW,126),1);
});

test('stale backlog replenishes below low-water while an authorized assignment is still running, without second admission',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,state,human_review) VALUES(?,?,'Mike','code_review','Existing real investigation','Public evidence',?,'v2',?,?,'running','not_recorded')").run('running-work','actual-work','a'.repeat(40),NOW-1000,NOW);
 sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),'issue-832',Math.floor(NOW/86400000),NOW,'Existing verified independent evidence',90);
 const repo='https://api.github.com/repos/TeamRovor/rovor-video-engine',old=new Date(NOW-6*86400000).toISOString(),base=upstream([]);
 let search=0,exact=0;
 const send=async(url,init)=>{
  if(url.includes('/search/issues?')){search++;return Response.json({total_count:64,incomplete_results:false,items:[{number:833,state:'open',assignees:[],updated_at:old,pull_request:{url:repo+'/pulls/833'},repository_url:repo}]});}
  if(url.includes('/pulls?')||url.includes('/issues?'))return Response.json([]);
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  if(url.endsWith('/pulls/833')){exact++;return Response.json({number:833,state:'open',title:'Genuine stale independent PR',draft:false,assignees:[],updated_at:old});}
  return base(url,init);
 };
 const result=await nativeDiscoveryTick(env,NOW,send);
 assert.equal(result.state,'owner_review_draft_queued');assert.notEqual(result.assignment_queued,true);
 assert.equal(search,1);assert.equal(exact,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,2);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='running'").get().n,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
 const at=NOW+5*60000;sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(at);
 assert.equal((await nativeDiscoveryTick(env,at,send)).state,'interval_not_due','healthy buffer does not cause extra scan');
 assert.equal(search,1);
});

test('stale search evidence cannot admit a PR whose exact response omits current eligibility or has aged out, including expired ledger overlap',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 const repo='https://api.github.com/repos/TeamRovor/rovor-video-engine',old=new Date(NOW-8*86400000).toISOString(),tooOld=new Date(NOW-181*86400000).toISOString(),base=upstream([]);
 const keys=[860,861,862,863,864,865];
 sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),'pr-860',Math.floor((NOW-37*86400000)/86400000),NOW-37*86400000,'[ROVOR-DISCOVERY:pr-860] Old unattempted record',42);
 let exact=[];
 const send=async(url,init)=>{
  if(url.includes('/search/issues?'))return Response.json({total_count:64,incomplete_results:false,items:keys.map(number=>({number,state:'open',assignees:[],updated_at:old,pull_request:{url:repo+'/pulls/'+number},repository_url:repo}))});
  if(url.includes('/pulls?')||url.includes('/issues?'))return Response.json([]);
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  const m=url.match(/\/pulls\/(\d+)$/);if(m){
   const n=Number(m[1]);exact.push(n);
   const row={number:n,title:'PR current source',state:'open',draft:false,assignees:[],updated_at:old};
   if(n===860)delete row.draft;
   if(n===861)delete row.assignees;
   if(n===862)row.updated_at=tooOld;
   if(n===863)row.draft=true;
   if(n===864)row.assignees=[{id:1}];
   if(n===865)row.updated_at=new Date(NOW-1000).toISOString();
   return Response.json(row);
  }
  return base(url,init);
 };
 const result=await nativeDiscoveryTick(env,NOW,send);
 assert.equal(result.state,'no_new_evidence_backed_work');
 assert.deepEqual(exact,keys);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_revalidations').get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
});

test('productive hosted low-water reopens its existing lease after two minutes and advances a distinct stale page while active',async()=>{
 const {env,sqlite}=setup();arm(sqlite);
 const tick=5*60000,early=2*60000,at=Math.ceil(NOW/(8*tick))*8*tick;
 enableHostedIdle(sqlite,at);
 const repo='https://api.github.com/repos/TeamRovor/rovor-video-engine',old=new Date(NOW-8*86400000).toISOString();
 const pages=[],calls=[],base=upstream(calls);
 const send=async(url,init)=>{
  if(url.includes('/search/issues?')){const page=Number(new URL(url).searchParams.get('page'));pages.push(page);const number=1700+page;
   return Response.json({total_count:64,incomplete_results:false,items:[{number,state:'open',assignees:[],updated_at:old,pull_request:{url:repo+'/pulls/'+number},repository_url:repo}]});}
  if(url.includes('/pulls?')||url.includes('/issues?'))return Response.json([]);
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  const m=url.match(/\/pulls\/(\d+)$/);if(m)return Response.json({number:Number(m[1]),title:'Current real PR',state:'open',draft:false,assignees:[],updated_at:old});
  return base(url,init);
 };
 const first=await nativeDiscoveryTick(env,at,send);
 assert.notEqual(first.assignment_queued,true);assert.equal(first.discovery_key,'pr-1701');
 const settled=sqlite.prepare('SELECT finished_at FROM hud_native_discovery_clock').get().finished_at;
 sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,state,human_review) VALUES(?,?,'Jane','research','Real authorized assignment','Public deliverable',?,'v2',?,?,'running','not_recorded')").run('active-real-job','real-owner-assignment','a'.repeat(40),at,at+1);
 const before=settled+early-1;sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(before);
 assert.equal((await nativeDiscoveryTick(env,before,send)).state,'interval_not_due');assert.deepEqual(pages,[1]);
 const due=settled+early;sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(due);
 const results=await Promise.all([nativeDiscoveryTick(env,due,send),nativeDiscoveryTick(env,due,send)]);
 assert.equal(results.filter(x=>x.state==='owner_review_draft_queued').length,1);
 assert.equal(results.filter(x=>x.state==='interval_not_due').length,1);
 assert.equal(results.some(x=>x.assignment_queued===true),false,'the adaptive read must not claim or admit another running job');
 assert.deepEqual(pages,[1,2],'advance a distinct page even inside the same five-minute UTC bucket');
 assert.deepEqual(sqlite.prepare('SELECT discovery_key FROM hud_auto_discovery_inbox ORDER BY discovery_key').all().map(x=>x.discovery_key),['pr-1701','pr-1702']);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
 assert.equal(calls.filter(c=>c.method==='POST').length,2,'one scoped read-token mint per admitted evidence scan, no model call');
 sqlite.exec("UPDATE hud_cloud_workforce_jobs SET state='failed' WHERE state='running'");
 sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(due+1);
 assert.equal((await nativeDiscoveryTick(env,due+1,async()=>{throw Error('metadata must not cause model promotion');})).state,'interval_not_due');
});

test('an early productive attempt that finds no work restores the existing five-minute backoff',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite);
 sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state,discovery_key) VALUES(1,?,?,'owner_review_draft_queued','pr-123')").run(NOW,NOW);
 const pages=[],calls=[],base=upstream(calls);
 const send=async(url,init)=>{
  if(url.includes('/search/issues?')){pages.push(Number(new URL(url).searchParams.get('page')));return Response.json({total_count:0,incomplete_results:false,items:[]});}
  if(url.includes('/pulls?')||url.includes('/issues?'))return Response.json([]);
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  return base(url,init);
 };
 const early=NOW+2*60000;sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(early);
 assert.equal((await nativeDiscoveryTick(env,early,send)).state,'no_new_evidence_backed_work');assert.equal(pages.length,1);
 const before=early+5*60000-1;sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(before);
 assert.equal((await nativeDiscoveryTick(env,before,send)).state,'interval_not_due');assert.equal(pages.length,1);
 const due=early+5*60000;sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(due);
 assert.equal((await nativeDiscoveryTick(env,due,send)).state,'no_new_evidence_backed_work');assert.equal(pages.length,2);
});

test('adaptive cooldown never accelerates unconfirmed, unproductive, blocked or non-low-water scans',async()=>{
 const at=NOW+2*60000;
 for(const reason of ['unavailable','empty','checking','missing-key','stop','uncertain','stale','healthy-buffer','owner-waiting','legacy']){
  const {env,sqlite}=setup();arm(sqlite);if(reason!=='legacy')enableHostedIdle(sqlite,reason==='stale'?NOW-1:at);
  const state=reason==='unavailable'?'github_read_unavailable':reason==='empty'?'no_new_evidence_backed_work':reason==='checking'?'checking':'owner_review_draft_queued';
  sqlite.prepare('INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state,discovery_key) VALUES(1,?,?,?,?)').run(NOW,reason==='checking'?null:NOW,state,reason==='missing-key'?null:'pr-123');
  if(reason==='stop')sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
  if(['uncertain','healthy-buffer','owner-waiting'].includes(reason))sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,state,human_review) VALUES(?,?,'Mike','code_review','Real prior assignment','Public work',?,'v2',?,?,?,'not_recorded')").run('active-job','existing-work','a'.repeat(40),NOW-1000,NOW,reason==='uncertain'?'uncertain':'running');
  if(reason==='healthy-buffer')for(let i=0;i<2;i++)sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),'issue-'+(1900+i),Math.floor(NOW/86400000),NOW,'Verified prior proposal',90);
  if(reason==='owner-waiting')sqlite.prepare("INSERT INTO hud_pending_typed_work(id,job_id,session_sha256,request_text,employee,kind,series_approved_at,source_commit,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,?,?,?,'waiting')").run('d'.repeat(64),'gc-chat-task-'+'a'.repeat(40),'e'.repeat(64),'Real owner assignment','Mike','code_review',NOW-1000,'a'.repeat(40),NOW,at+60000);
  let calls=0;const result=await nativeDiscoveryTick(env,at,async()=>{calls++;throw Error('no expected network');});
  assert.equal(result.state,reason==='stop'?'stopped':'interval_not_due',reason);assert.equal(calls,0,reason);
 }
});

test('durable stale PR cursor advances after a new DB wrapper in the same productive clock bucket',async()=>{
 const {env,sqlite}=setup();arm(sqlite);
 const tick=5*60000,early=2*60000,at=Math.ceil(NOW/(8*tick))*8*tick;
 enableHostedIdle(sqlite,at);
 const repo='https://api.github.com/repos/TeamRovor/rovor-video-engine',old=new Date(NOW-8*86400000).toISOString();
 const pages=[],calls=[],base=upstream(calls);
 const send=async(url,init)=>{
  if(url.includes('/search/issues?')){const page=Number(new URL(url).searchParams.get('page'));pages.push(page);const number=1800+page;
   return Response.json({total_count:64,incomplete_results:false,items:[{number,state:'open',assignees:[],updated_at:old,pull_request:{url:repo+'/pulls/'+number},repository_url:repo}]});}
  if(url.includes('/pulls?')||url.includes('/issues?'))return Response.json([]);
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  const m=url.match(/\/pulls\/(\d+)$/);if(m)return Response.json({number:Number(m[1]),title:'Current real PR',state:'open',draft:false,assignees:[],updated_at:old});
  return base(url,init);
 };
 const cursor=()=>({...sqlite.prepare('SELECT last_stale_page,stale_page_count FROM hud_native_discovery_clock').get()});
 const first=await nativeDiscoveryTick(env,at,send);
 assert.notEqual(first.assignment_queued,true);
 assert.equal(first.discovery_key,'pr-1801');
 const settled=sqlite.prepare('SELECT finished_at FROM hud_native_discovery_clock').get().finished_at;
 sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,state,human_review) VALUES(?,?,'Jane','research','Real authorized assignment','Public deliverable',?,'v2',?,?,'running','not_recorded')").run('active-real-job','real-owner-assignment','a'.repeat(40),at,at+1);
 const due=settled+early;sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(due);
 // A VPS restart/fresh D1 binding shares SQLite state but not object identity.
 const second=await nativeDiscoveryTick({...env,DB:{...env.DB}},due,send);
 assert.equal(second.state,'owner_review_draft_queued');
 assert.equal(second.discovery_key,'pr-1802');
 assert.deepEqual(pages,[1,2]);
 assert.deepEqual(cursor(),{last_stale_page:2,stale_page_count:8});
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
});

test('durable stale PR cursor handles a shrinking page count and preserves actual prior window on read failure or STOP',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite,NOW);
 sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state,last_stale_page,stale_page_count) VALUES(1,?,?,'no_new_evidence_backed_work',7,8)").run(NOW-300000,NOW-300000);
 const pages=[],calls=[],base=upstream(calls);
 const send=async(url,init)=>{
  if(url.includes('/search/issues?')){const page=Number(new URL(url).searchParams.get('page'));pages.push(page);
   if(pages.length===2)return new Response(null,{status:503,headers:{'Retry-After':'1'}});
   return Response.json({total_count:32,incomplete_results:false,items:[]});}
  if(url.includes('/pulls?')||url.includes('/issues?'))return Response.json([]);
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  return base(url,init);
 };
 const cursor=()=>({...sqlite.prepare('SELECT last_stale_page,stale_page_count FROM hud_native_discovery_clock').get()});
 assert.equal((await nativeDiscoveryTick({...env,DB:{...env.DB}},NOW,send)).state,'no_new_evidence_backed_work');
 assert.deepEqual(pages,[8]);assert.deepEqual(cursor(),{last_stale_page:8,stale_page_count:4});
 const due=NOW+300000;sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(due);
 assert.equal((await nativeDiscoveryTick({...env,DB:{...env.DB}},due,send)).state,'github_read_unavailable');
 assert.deepEqual(pages,[8,1]);assert.deepEqual(cursor(),{last_stale_page:8,stale_page_count:4});
 sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(due+300000);
 assert.equal((await nativeDiscoveryTick({...env,DB:{...env.DB}},due+300000,send)).state,'no_new_evidence_backed_work');
 assert.deepEqual(pages,[8,1,1]);assert.deepEqual(cursor(),{last_stale_page:1,stale_page_count:4});
 sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
 assert.equal((await nativeDiscoveryTick({...env,DB:{...env.DB}},due+600000,send)).state,'stopped');
 assert.deepEqual(cursor(),{last_stale_page:1,stale_page_count:4});
});

test('durable stale PR cursor cannot overwrite a newer clock fence',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite,NOW);
 const calls=[],base=upstream(calls);
 const send=async(url,init)=>{
  if(url.includes('/search/issues?')){
   // Model a newer legitimate lease winning while this old read is in flight.
   sqlite.prepare("UPDATE hud_native_discovery_clock SET started_at=?,finished_at=?,result_state='no_new_evidence_backed_work',last_stale_page=3,stale_page_count=4 WHERE id=1").run(NOW+1,NOW+1);
   return Response.json({total_count:32,incomplete_results:false,items:[]});
  }
  if(url.includes('/pulls?')||url.includes('/issues?'))return Response.json([]);
  if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
  return base(url,init);
 };
 await assert.rejects(nativeDiscoveryTick(env,NOW,send),/native_discovery_receipt_unconfirmed/);
 assert.deepEqual({...sqlite.prepare('SELECT started_at,last_stale_page,stale_page_count FROM hud_native_discovery_clock').get()},
  {started_at:NOW+1,last_stale_page:3,stale_page_count:4});
});

test('durable stale PR cursor uses UTC fallback for either missing independent field',async()=>{
 for(const [page,count] of [[null,4],[7,null]]){
  const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite,NOW);
  sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state,last_stale_page,stale_page_count) VALUES(1,?,?,'no_new_evidence_backed_work',?,?)").run(NOW-300000,NOW-300000,page,count);
  const pages=[],calls=[],base=upstream(calls);
  const send=async(url,init)=>{
   if(url.includes('/search/issues?')){pages.push(Number(new URL(url).searchParams.get('page')));return Response.json({total_count:64,incomplete_results:false,items:[]});}
   if(url.includes('/pulls?')||url.includes('/issues?'))return Response.json([]);
   if(url.includes('/actions/runs?'))return Response.json({workflow_runs:[]});
   return base(url,init);
  };
  assert.equal((await nativeDiscoveryTick(env,NOW,send)).state,'no_new_evidence_backed_work');
  assert.deepEqual(pages,[stalePullPage(NOW)]);
  assert.deepEqual({...sqlite.prepare('SELECT last_stale_page,stale_page_count FROM hud_native_discovery_clock').get()},
   {last_stale_page:stalePullPage(NOW),stale_page_count:8});
 }
});

test('durable stale PR cursor preserves the prior examined page if STOP interrupts a search or precedes it',async()=>{
 const {env,sqlite}=setup();arm(sqlite);enableHostedIdle(sqlite,NOW);
 sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state,last_stale_page,stale_page_count) VALUES(1,?,?,'no_new_evidence_backed_work',2,8)").run(NOW-300000,NOW-300000);
 const pages=[],calls=[],base=upstream(calls);
 let stopAt='search';
 const send=async(url,init)=>{
  if(url.includes('/search/issues?')){
   pages.push(Number(new URL(url).searchParams.get('page')));
   if(stopAt==='search')sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
   return Response.json({total_count:64,incomplete_results:false,items:[]});
  }
  if(url.includes('/pulls?')||url.includes('/issues?'))return Response.json([]);
  if(url.includes('/actions/runs?')){
   if(stopAt==='list')sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
   return Response.json({workflow_runs:[]});
  }
  return base(url,init);
 };
 const cursor=()=>({...sqlite.prepare('SELECT last_stale_page,stale_page_count FROM hud_native_discovery_clock').get()});
 assert.equal((await nativeDiscoveryTick(env,NOW,send)).state,'stopped');
 assert.deepEqual(pages,[3]);assert.deepEqual(cursor(),{last_stale_page:2,stale_page_count:8});
 stopAt=null;sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(NOW+300000);
 assert.equal((await nativeDiscoveryTick({...env,DB:{...env.DB}},NOW+300000,send)).state,'no_new_evidence_backed_work');
 assert.deepEqual(pages,[3,3]);assert.deepEqual(cursor(),{last_stale_page:3,stale_page_count:8});
 stopAt='list';sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(NOW+600000);
 assert.equal((await nativeDiscoveryTick(env,NOW+600000,send)).state,'stopped');
 assert.deepEqual(pages,[3,3]);assert.deepEqual(cursor(),{last_stale_page:3,stale_page_count:8});
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
});
