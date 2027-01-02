// Existing native Cloudflare clock -> private D1 inbox. No Actions runner,
// ChatGPT task, local Mac, model call, or new cron is needed for discovery.
import {githubAppConfigured,mintGithubReadToken,readGithubDiscovery,readGithubStalePullWindow,readGithubReviewEvidence} from './github-app.mjs';
import {currentDiscoveryCandidates} from './discovery-candidates.mjs';
import {recordRepoCatchup} from './repo-catchup.mjs';
import {submitDiscovery,discoveryStatus,canRevalidateDiscovery,recordDiscoveryRevalidation,DAILY_AUTOMATED_LIMIT,HOSTED_PENDING_DISCOVERY_LIMIT} from './discovery-inbox.mjs';
import {bootstrapMode} from './hosted-bootstrap.mjs';
import {freshDiscovery,refillDiscovery,HOSTED_BACKGROUND_DAILY,HOSTED_PROVIDER_LIMITED} from './approved-workforce.mjs';
const HOUR=3600000,IDLE_SCAN=5*60000,PRODUCTIVE_SCAN=2*60000,DAY=86400000;
// The existing atomic discovery clock now durably owns the last verified
// stale-PR window. A cold or incomplete cursor falls back to UTC rotation;
// an actual verified page advances across process/DB-wrapper replacement.
// Page and count are independent: a shrinking search can verify an empty
// requested page beyond its new count, and the next read wraps safely.
const validStalePage=n=>Number.isSafeInteger(n)&&n>=1&&n<=125;
export function stalePullPage(now,pages=8){
 if(!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(pages)||pages<1||pages>125)return 1;
 return Math.floor(now/IDLE_SCAN)%pages+1;
}
// The rotation start must not depend on the number of current findings.
// A stride coprime to the fixed eligible-key count visits every start
// within one full cycle, even when the remaining scan capacity varies.
// Prefer a stride near the six-finding cap to avoid excessive overlapping
// reads when there is a full window. The returned window may wrap once.
export function expiredDiscoveryWindow(keys,now,available){
 if(!Array.isArray(keys)||!keys.length||!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(available)||available<1||available>6)return [];
 const count=keys.length;
 const gcd=(a,b)=>{while(b){[a,b]=[b,a%b];}return a;};
 let stride=Math.min(6,count);while(gcd(stride,count)!==1)stride--;
 const start=(Math.floor(now/IDLE_SCAN)%count*stride)%count;
 return Array.from({length:Math.min(available,count)},(_,i)=>keys[(start+i)%count]);
}
// A connected, genuinely empty hosted queue should not wait an hour to find
// a new approved task. Polling is read-only; discovery and attempt caps remain.
async function idleHostedSeries(db,now,bufferOnly=false){
 if(!await bootstrapMode(db))return null;
 return db.prepare(`SELECT s.active,s.source_commit,s.approved_at,s.expires_at FROM hud_cloud_workforce_series s
   JOIN hud_cloud_workforce_control g ON g.id=1 AND g.enabled=1
   JOIN hud_hosted_worker_contact c ON c.id=1 AND c.observed_at BETWEEN ? AND ?
   WHERE s.id=1 AND s.active=1 AND s.approved_at<=? AND s.expires_at>?
   AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN (${bufferOnly?"'uncertain'":"'queued','running','uncertain'"}))
   AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting' AND series_approved_at=s.approved_at AND expires_at>?)
   AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting' AND series_approved_at=s.approved_at AND expires_at>?)
   AND ((SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE started_at>=?)+(SELECT COUNT(*) FROM (SELECT rejected_at FROM hud_hosted_workforce_rejections WHERE rerouted=1 UNION ALL SELECT rejected_at FROM hud_hosted_retry_history) WHERE rejected_at>=?))<?`).bind(now-120000,now,now,now,now,now,now-DAY,now-DAY,HOSTED_BACKGROUND_DAILY).first();
}
async function promoteHostedDiscovery(db,now){
 const series=await idleHostedSeries(db,now);
 if(!series||!await freshDiscovery(db,now))return false;
 return (await refillDiscovery(db,series,now,HOSTED_BACKGROUND_DAILY)).queued;
}
const stopped=async(db,now)=>!(await db.prepare(`SELECT 1 AS ready FROM hud_cloud_workforce_control c
 JOIN hud_cloud_workforce_series s ON s.id=1 WHERE c.id=1 AND c.enabled=1 AND s.active=1 AND s.expires_at>?`).bind(now).first());
export async function nativeDiscoveryStatus(env){
 const configured=githubAppConfigured(env);
 const enabled=env.ROVOR_NATIVE_DISCOVERY_ENABLED==='true';
 try{
  const row=await env.DB.prepare('SELECT started_at,finished_at,result_state,discovery_key FROM hud_native_discovery_clock WHERE id=1').bind().first();
  const standing_ready=!(await stopped(env.DB,Date.now()));
  return {source:'rovor_native_github_discovery',configured,enabled,standing_ready,last_check:row??null,
    mac_required:false,chatgpt_required:false,github_actions_required:false};
 }catch{return {source:'rovor_native_github_discovery',configured,enabled,last_check:null,storage_unavailable:true,
    mac_required:false,chatgpt_required:false,github_actions_required:false};}
}
export async function nativeDiscoveryTick(env,now=Date.now(),send=fetch){
 if(env?.ROVOR_NATIVE_DISCOVERY_ENABLED!=='true'||!githubAppConfigured(env))return {state:'not_configured'};
 const db=env.DB;
 if(await stopped(db,now))return {state:'stopped'};
 const record=await discoveryStatus(db,now);
 if(record.status!==200)throw Error('discovery_store_unavailable');
 // Hosted provider-governed work replenishes a bounded unattempted queue
 // instead of retiring discovery after six historical drafts that day.
 const hostedPending=HOSTED_PROVIDER_LIMITED&&await bootstrapMode(db);
 const draftBudgetReached=hostedPending?record.body.fresh_unattempted>=HOSTED_PENDING_DISCOVERY_LIMIT:record.body.submitted_today>=DAILY_AUTOMATED_LIMIT;
 const full=hostedPending?'pending_draft_queue_full':'daily_draft_budget_reached';
 // The existing immutable inbox can feed the actual queue immediately, even
 // if the GitHub metadata clock is not due. This never authorizes inference.
 if(await promoteHostedDiscovery(db,now))return {state:'hosted_assignment_queued',discovery_key:null,assignment_queued:true};
 const idle= !draftBudgetReached&&!!await idleHostedSeries(db,now);
 // Keep a small evidence buffer while productive work is active, without
 // admitting another job or relaxing the existing STOP/standing/budget gates.
 const lowBuffer=!idle&&!draftBudgetReached&&hostedPending&&record.body.fresh_unattempted<2&&!!await idleHostedSeries(db,now,true);
 // A proven productive scan may drain its buffer faster than five minutes.
 // Only shorten the existing atomic clock when the hosted reserve is truly
 // low, the prior scan finished and admitted distinct evidence, and the
 // original hosted/standing/contact/uncertainty gates already passed. An
 // empty, unavailable or unfinished scan retains the ordinary backoff.
 const productiveLowWater=hostedPending&&(idle||lowBuffer)&&record.body.fresh_unattempted<2;
 const lease=await db.prepare(`INSERT INTO hud_native_discovery_clock(id,started_at,result_state)
  VALUES(1,?,'checking') ON CONFLICT(id) DO UPDATE SET started_at=excluded.started_at,
  finished_at=NULL,result_state='checking',discovery_key=NULL
  WHERE hud_native_discovery_clock.started_at<=? OR (?=1
   AND hud_native_discovery_clock.result_state='owner_review_draft_queued'
   AND hud_native_discovery_clock.discovery_key IS NOT NULL
   AND hud_native_discovery_clock.finished_at>=hud_native_discovery_clock.started_at
   AND hud_native_discovery_clock.finished_at<=?) RETURNING id,last_stale_page,stale_page_count`)
  .bind(now,now-((idle||lowBuffer)?IDLE_SCAN:HOUR),productiveLowWater?1:0,now-PRODUCTIVE_SCAN).first();
 if(!lease)return {state:'interval_not_due'};
 let state='github_read_unavailable',key=null,assignmentQueued=false,stage='read_token';
 let lastStalePage=null,stalePageCount=null;
 try{
  const token=await mintGithubReadToken(env,now,send);
  if(await stopped(db,Math.max(now,Date.now())))state='stopped';
  else{
   stage='discovery_lists';
   const data=await readGithubDiscovery(token,send);
   // The read-only catch-up is metadata-only and never blocks discovery.
   if(!await stopped(db,Math.max(now,Date.now())))await recordRepoCatchup(db,token,data,now,send);
   stage='candidate_evidence';
   const seen=new Set(record.body.recent_keys);
   // Never retry attempted work. Only expired, unattempted keys may be
   // considered again, and even those require a new exact GitHub read.
   if(hostedPending)for(const key of record.body.expired_unattempted_keys)seen.delete(key);
   const picks=draftBudgetReached?[]:(await currentDiscoveryCandidates(data,now,seen,async key=>{
    if(await stopped(db,Math.max(now,Date.now())))return null;
    return readGithubReviewEvidence(token,key,send,now);
   })).slice(0,6);
   // The recent PR page is intentionally small and may contain only new
   // activity. When that scan has no usable new evidence and the actual
   // hosted buffer is below the existing low-water mark, inspect one bounded older page.
   // Check each exact source before intake; the shared six-slot probe budget
   // and immutable attempt ledger are unchanged.
   let rejectedBacklogProbes=0,backlogUnavailable=false;
   const verifiedBacklog=new Map(),examinedBacklog=new Set();
   if(hostedPending&&!draftBudgetReached&&(idle||lowBuffer)&&record.body.fresh_unattempted<2&&picks.length===0&&!await stopped(db,Math.max(now,Date.now()))){
    const page=validStalePage(lease.last_stale_page)&&validStalePage(lease.stale_page_count)?
     lease.last_stale_page%lease.stale_page_count+1:stalePullPage(now);
    let window;
    try{window=await readGithubStalePullWindow(token,now,page,send);}catch{backlogUnavailable=true;}
    if(window&&validStalePage(window.pages)&&Array.isArray(window.pulls)){
     lastStalePage=page;stalePageCount=window.pages;
     const extra=await currentDiscoveryCandidates({runs:[],successes:[],issues:[],pulls:window.pulls},now,seen,async()=>null);
     for(const pick of extra.slice(0,6)){
      if(await stopped(db,Math.max(now,Date.now()))){lastStalePage=null;stalePageCount=null;break;}
      examinedBacklog.add(pick.key);
      let evidence;try{evidence=await readGithubReviewEvidence(token,pick.key,send,now,true);}catch{}
      if(evidence?.state!=='pull_open'){rejectedBacklogProbes++;continue;}
      verifiedBacklog.set(pick.key,evidence);
      picks.push(pick);
     }
    }else backlogUnavailable=true;
   }
   // An old finding can fall off the bounded GitHub list even while its
   // exact PR/check remains actionable. Revisit a rotating window under the
   // existing clock, using the unused slots of this same six-finding scan.
   // Never invent a candidate body or create a new inbox row for these keys.
   if(hostedPending&&!draftBudgetReached&&picks.length+rejectedBacklogProbes<6){
    const selected=new Set(picks.map(p=>p.key));
    const expired=record.body.expired_unattempted_keys.filter(k=>!selected.has(k)&&!examinedBacklog.has(k));
    // The available slots bound this scan but do not change its rotation.
    for(const key of expiredDiscoveryWindow(expired,now,6-picks.length-rejectedBacklogProbes))picks.push({key,revalidateOnly:true});
   }
   state=await stopped(db,Math.max(now,Date.now()))?'stopped':draftBudgetReached?full:backlogUnavailable?'github_read_unavailable':'no_new_evidence_backed_work';
   stage='discovery_intake';
   for(const pick of picks){
    if(await stopped(db,Math.max(now,Date.now()))){state='stopped';break;}
    let result=pick.revalidateOnly?null:await submitDiscovery(db,pick,now,undefined,hostedPending);
    if((pick.revalidateOnly||result?.status===409)&&hostedPending&&await canRevalidateDiscovery(db,pick.key,now)){
     let evidence=verifiedBacklog.get(pick.key);if(!evidence)try{evidence=await readGithubReviewEvidence(token,pick.key,send,now);}catch{continue;}
     if(await stopped(db,Math.max(now,Date.now()))){state='stopped';break;}
     const expected=pick.key.startsWith('issue-')?'issue_open':pick.key.startsWith('pr-')?'pull_open':'check_failed';
     if(evidence?.state!==expected)continue;
     // Use the same conservative scan timestamp as new proposals for capacity;
     // the standing gate is independently checked against the actual clock.
     result=await recordDiscoveryRevalidation(db,pick.key,expected,now,Math.max(now,Date.now()));
    }
    if(!result||result.status===409)continue;
    // The atomic inbox capacity is authoritative even if another writer
    // admitted work while GitHub evidence was being read.
    if(result.status===429){if(key===null)state=full;break;}
    if(result.status!==202){state='discovery_store_unavailable';break;}
    if(key===null){
     key=pick.key;state='owner_review_draft_queued';
     // Promote exactly one real assignment through the existing claim gate.
     // Keep admitting distinct verified evidence to buffer subsequent jobs.
     assignmentQueued=await promoteHostedDiscovery(db,Math.max(now,Date.now()));
    }
    // Legacy writers retain the original one-per-scan daily budget.
    if(!hostedPending)break;
   }
  }
 }catch(e){
  state='github_read_unavailable';
  // Log only fixed categories, never upstream response bodies, URLs,
  // installation tokens, app credentials, or exception messages.
  const category=['authorization','rate_limited','service_unavailable','denied'].includes(e?.githubStatus)?e.githubStatus:
   e?.name==='TimeoutError'?'timeout':e?.name==='TypeError'?'transport':e?.name==='SyntaxError'?'invalid_json':'unconfirmed';
  console.warn('native_discovery_unavailable:'+stage+':'+category);
 }
 const receipt=await db.prepare(`UPDATE hud_native_discovery_clock
  SET finished_at=?,result_state=?,discovery_key=?,
   last_stale_page=COALESCE(?,last_stale_page),stale_page_count=COALESCE(?,stale_page_count)
  WHERE id=1 AND started_at=?`)
  .bind(Math.max(now,Date.now()),state,key,state==='stopped'?null:lastStalePage,state==='stopped'?null:stalePageCount,now).run();
 if(receipt.meta?.changes!==1)throw Error('native_discovery_receipt_unconfirmed');
 return {state,discovery_key:key,...(assignmentQueued?{assignment_queued:true}:{})};
}
