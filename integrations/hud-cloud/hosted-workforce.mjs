import {normalizeHostedRateLimit} from './hosted-rate-limit.mjs';
// Same private D1 workforce ledger; a separate transport, not a second queue.
import {control,selectPreflightJob,activeDiscoverySeries,freshDiscovery} from './approved-workforce.mjs';
import {prepareWalterReview,walterAcceptedSql} from './github-patch-gateway.mjs';
import {verifyDiscoveryJobFreshness} from './discovery-preflight.mjs';
const ID=/^[a-z0-9][a-z0-9-]{0,149}$/;
const MODEL=/^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/;
const CONNECTION=/^[a-zA-Z0-9_-]{1,128}$/;
const TOKEN=/^[a-f0-9]{64}$/;
const LEASE=60000;
// Permanent hard-free account policy, not a quota API. A catalog or 429
// alone cannot attest a free account or production terms.
const PROVIDERS=new Set(['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova']);
const COOLDOWN_MS=120000;
const value=(status,body)=>({status,body});
const n=x=>Number.isSafeInteger(x)&&x>=0;
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('');
export function routePolicies(env){
 if(env.ROVOR_HOSTED_WORKFORCE!=='1')return [];
 let rows;try{rows=JSON.parse(env.ROVOR_HOSTED_ROUTE_POLICY||'[]');}catch{return [];}
 if(!Array.isArray(rows)||rows.length>100)return [];
 const out=[],seen=new Set(),connections=new Map();
 for(const r of rows){
  if(!r||!MODEL.test(r.route||'')||typeof r.provider!=='string'||!r.route.startsWith(r.provider+'/')||
    /(?:^|\/)auto(?:\/|$)/i.test(r.route)||!/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(r.actual_model||'')||!CONNECTION.test(r.connection_id||'')||!TOKEN.test(r.connection_key_marker_sha256||'')||
    !PROVIDERS.has(r.provider)||r.route!==r.provider+'/'+r.actual_model||(r.provider==='openrouter'&&(!r.route.endsWith(':free')||!/^[a-z0-9-]+(?:\/[a-z0-9-]+){0,3}$/.test(r.openrouter_upstream_tag||'')))||
    r.hard_zero_cost!==true||(r.production_terms_verified!==true&&!['nvidia','mistral','sambanova','cohere'].includes(r.provider))||
    (r.provider==='gemini'&&(!['gemini-2.5-flash','gemini-2.5-flash-lite'].includes(r.actual_model)||r.unbilled_project!==true))||
    (r.provider==='cloudflare-ai'&&(r.free_plan!==true||r.neuron_hard_cap!==10000))||
    (r.provider==='groq'&&r.free_plan!==true)||
    (['nvidia','mistral','sambanova','cohere'].includes(r.provider)&&r.internal_trial_verified!==true)||r.restricted_connection!==true||r.no_fallback!==true||seen.has(r.route))return [];
  // Native credential retry may drop a forced account pin. Do not admit
  // multiple accounts for the same provider under one restricted worker key.
  if(connections.has(r.provider)&&connections.get(r.provider)!==r.connection_id)return [];
  connections.set(r.provider,r.connection_id);
  seen.add(r.route);out.push({route:r.route,provider:r.provider,actual_model:r.actual_model,
   connection_id:r.connection_id,connection_key_marker_sha256:r.connection_key_marker_sha256,
   free_plan:r.free_plan===true,internal_trial_verified:r.internal_trial_verified===true,
   private_chat_verified:r.private_chat_verified===true,openrouter_upstream_tag:r.provider==='openrouter'?r.openrouter_upstream_tag:undefined,
   unbilled_project:r.unbilled_project===true,neuron_hard_cap:r.provider==='cloudflare-ai'?10000:undefined});
 }
 return out;
}
function proofRoute(p,proof,now){
 return p&&proof&&proof.route===p.route&&proof.connection_id===p.connection_id&&proof.connection_key_marker_sha256===p.connection_key_marker_sha256&&
  n(proof.observed_at)&&proof.observed_at<=now+5000&&now-proof.observed_at<=90000;
}
export function verifiedRoutes(env,proofs,now,rules=routePolicies(env)){
 if(!Array.isArray(proofs)||proofs.length>100)return [];
 return proofs.flatMap(p=>{const r=rules.find(r=>r.route===p?.route);return proofRoute(r,p,now)?[r]:[];});
}
function effectivePolicies(env){return routePolicies(env);}
const lane=p=>['nvidia','mistral','sambanova','cohere'].includes(p.provider)?'rnd':'prod';
function routesForJob(routes,plan){
 return routes.filter(r=>lane(r)===(plan?.lane||'prod')&&(r.provider!=='gemini'||plan?.non_confidential===1));
}
async function availableRoutes(db,env,proofs,now,jobId=null){
 const eligible=verifiedRoutes(env,proofs,now,await effectivePolicies(env,now));
 const rows=(await db.prepare('SELECT connection_id,route,job_id,provider FROM hud_hosted_workforce_rejections WHERE cooldown_until>? OR job_id=?').bind(now,jobId||'').all()).results||[];
 return eligible.filter(p=>!rows.some(r=>r.connection_id===p.connection_id||r.route===p.route||(r.job_id===jobId&&r.provider===p.provider)));
}
// This hint is a read-only optimization, never proof of admission. Check the
// canonical queue and the exact scoped retry/discovery selectors on each poll.
// A lease cleanup must run even when every route is unavailable. The idle
// decision never depends on provider pricing, key freshness or the catalog.
export async function hostedDemand(db,now){
 try{
  const plan=await db.prepare('SELECT active,source_commit,approved_at,expires_at FROM hud_cloud_workforce_series WHERE id=1').first();
  if(plan?.active===1&&plan.expires_at<=now)return 'reconcile';
  const expired=await db.prepare(`SELECT 1 AS found FROM hud_hosted_workforce_claims c
    JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id WHERE j.state='running' AND c.expires_at<=? LIMIT 1`).bind(now).first();
  if(expired)return 'reconcile';
  const blocked=await db.prepare("SELECT 1 AS found FROM hud_cloud_workforce_jobs WHERE state IN ('running','uncertain') LIMIT 1").first();
  if(blocked)return 'idle';
  if(await db.prepare("SELECT 1 AS found FROM hud_cloud_workforce_jobs WHERE state='queued' LIMIT 1").first())return 'pending';
  if(plan?.active===1&&plan.expires_at>now){
   if(await findDueScopedRejection(db,now,plan.approved_at))return 'pending';
   if(activeDiscoverySeries(plan,now)&&await freshDiscovery(db,now))return 'pending';
  }
  return 'idle';
 }catch{return null;}
}
export async function policyResponse(env,now=Date.now()){
 const routes=await effectivePolicies(env,now);
 const blocked=routes.length?(await env.DB.prepare('SELECT DISTINCT connection_id FROM hud_hosted_workforce_rejections WHERE cooldown_until>?').bind(now).all()).results||[]:[];
 const enabled=env.ROVOR_HOSTED_WORKFORCE==='1',open=await gate(env.DB);
 return value(200,{enabled,routes,stop_open:open,blocked_connections:blocked.map(r=>r.connection_id),
  ...(enabled&&open?{work_demand:await hostedDemand(env.DB,now)}:{})});
}
async function gate(db){return (await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first())?.enabled===1;}
export async function claimHosted(env,body,now=Date.now(),send=fetch){
 const db=env.DB;
 try{
  if((env.ROVOR_HOSTED_WORKFORCE!=='1')||!await gate(db))return value(200,{job:null,state:'stopped_or_disabled'});
  const plan=await db.prepare('SELECT active,source_commit,approved_at,expires_at FROM hud_cloud_workforce_series WHERE id=1').first();
  if(plan?.active===1&&plan.expires_at<=now){await control(db,false,null,now);return value(200,{job:null,state:'standing_approval_expired'});}
  // Resume only fully committed steps, fencing the old process by digest.
  const resume=await db.prepare(`SELECT c.*,j.prompt,j.employee,p.steps_json FROM hud_hosted_workforce_claims c
   JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id JOIN hud_job_plans p ON p.job_id=j.id
   WHERE j.state='running' AND c.expires_at<=? AND c.authorized_at IS NOT NULL
   AND EXISTS(SELECT 1 FROM hud_job_steps WHERE job_id=j.id AND step_index=0 AND checkpoint_json IS NOT NULL)
   AND NOT EXISTS(SELECT 1 FROM hud_job_steps WHERE job_id=j.id AND checkpoint_json IS NULL)`).bind(now).first();
  if(resume){
   const lease=token(),expires=now+LEASE;
   const changed=await db.prepare(`UPDATE hud_hosted_workforce_claims SET lease_digest=?,expires_at=?
     WHERE job_id=? AND lease_digest=? AND expires_at<=?
     AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
     AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=? AND state='running')`)
     .bind(await hash(lease),expires,resume.job_id,resume.lease_digest,now,resume.job_id).run();
   if(!changed.meta.changes)return value(200,{job:null,state:'lease_changed'});
   const saved=await db.prepare('SELECT checkpoint_json FROM hud_job_steps WHERE job_id=? ORDER BY step_index').bind(resume.job_id).all();
   return value(200,{state:'resumed',job:{id:resume.job_id,lease_token:lease,expires_at:expires,
    steps:JSON.parse(resume.steps_json),completed:saved.results.length-1,answer:JSON.parse(saved.results[0].checkpoint_json)}});
  }
  // Never replay a lost claim. If the durable lease was never authorized,
  // there was no possible provider call; consume only that job and let the
  // queue progress. An authorized expired lease remains uncertain and blocks.
  await db.batch([
   db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='hosted_claim_expired_before_authorization'
    WHERE state='running' AND id IN (SELECT job_id FROM hud_hosted_workforce_claims WHERE expires_at<=? AND authorized_at IS NULL)`).bind(now,now),
   db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='uncertain',finished_at=?,error_code='hosted_claim_expired'
    WHERE state='running' AND id IN (SELECT job_id FROM hud_hosted_workforce_claims WHERE expires_at<=? AND authorized_at IS NOT NULL)`).bind(now,now)
  ]);
  const eligible=await availableRoutes(db,env,body?.proofs,now);
  if(!eligible.length)return value(200,{job:null,state:'no_verified_free_route'});

  await db.prepare(`UPDATE hud_cloud_workforce_jobs AS w SET state='failed',finished_at=?,error_code='owner_review_recorded'
    WHERE state='queued' AND id LIKE 'wr-%' AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j
    WHERE j.id=w.task_id AND j.human_review!='not_recorded')`).bind(now).run();
  if(plan?.active===1)await retryScopedRejection(db,now,plan.approved_at);
  const picked=await selectPreflightJob(db,plan,now,taskId=>verifyDiscoveryJobFreshness(env,taskId,now,send),null);
  if(picked.blocked)return value(200,{job:null,state:picked.blocked.state});
  const id=picked.next.id,leaseToken=token(),digest=await hash(leaseToken),expires=now+LEASE;
  const spec=await db.prepare('SELECT * FROM hud_job_plans WHERE job_id=?').bind(id).first();
  const p=routesForJob(eligible,spec)[0];
  if(!p)return value(200,{job:null,state:'no_verified_lane'});
  const a=db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='running',started_at=?
    WHERE id=? AND state='queued'
     AND (id NOT LIKE 'gc-patch-src-%' OR EXISTS(SELECT 1 FROM hud_github_patch_task_sources s WHERE s.job_id=hud_cloud_workforce_jobs.id))
     AND (id NOT LIKE 'gc-rec-%' OR EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at>?))
     AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
     AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('running','uncertain'))
     AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims WHERE job_id=?)`).bind(now,id,now,id);
  const b=db.prepare(`INSERT INTO hud_hosted_workforce_claims(job_id,lease_digest,expires_at,route,provider,actual_model,connection_id)
   SELECT id,?,?,?,?,?,? FROM hud_cloud_workforce_jobs
   WHERE id=? AND state='running' AND started_at=? AND changes()=1 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims WHERE job_id=?)`)
   .bind(digest,expires,p.route,p.provider,p.actual_model,p.connection_id,id,now,id);
  const results=await db.batch([a,b]);
  if(results[0].meta?.changes!==1||results[1].meta?.changes!==1)return value(200,{job:null,state:'idle_or_safety_limited'});
  const claimed=await db.prepare('SELECT prompt,employee FROM hud_cloud_workforce_jobs WHERE id=? AND state=\'running\'').bind(id).first();
  if(!claimed)return value(503,{error:'claim_unconfirmed'});
  return value(200,{job:{id,employee:claimed.employee,prompt:claimed.prompt,lease_token:leaseToken,route:p,expires_at:expires,steps:JSON.parse(spec?.steps_json||"[]")},state:'claimed'});
 }catch{return value(503,{error:'hosted_claim_unconfirmed'});}
}
async function findLease(db,body,now){
 if(!ID.test(body?.job_id||'')||!TOKEN.test(body?.lease_token||''))return null;
 return db.prepare(`SELECT c.*,j.state FROM hud_hosted_workforce_claims c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
   WHERE c.job_id=? AND c.lease_digest=? AND c.expires_at>? AND j.state='running'`).bind(body.job_id,await hash(body.lease_token),now).first();
}
export async function authorizeHosted(env,body,now=Date.now()){
 try{
  const db=env.DB,c=await findLease(db,body,now);
  if(!c||c.authorized_at!==null)return value(409,{authorized:false,error:'lease_expired_or_authorized'});
  const p=(await availableRoutes(db,env,[body.proof],now,c.job_id)).find(p=>p.route===c.route&&p.connection_id===c.connection_id);
  if((env.ROVOR_HOSTED_WORKFORCE!=='1')||!await gate(db)||!p){
   await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='stopped_or_admission_revoked'
    WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims
     WHERE job_id=? AND lease_digest=? AND authorized_at IS NULL)`).bind(now,c.job_id,c.job_id,c.lease_digest).run();
   return value(200,{authorized:false,state:'stopped_or_admission_revoked'});
  }
  // A second authorization of the same lease is forbidden; no replay on restart.
  const r=await db.prepare(`UPDATE hud_hosted_workforce_claims SET authorized_at=?
    WHERE job_id=? AND lease_digest=? AND authorized_at IS NULL AND expires_at>?
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=? AND state='running')
    AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
    AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at<=?)
    AND (job_id NOT LIKE 'gc-rec-%' OR EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at>?))`)
    .bind(now,c.job_id,c.lease_digest,now,c.job_id,now,now).run();
  if(r.meta?.changes===1)return value(200,{authorized:true});
  // An expired standing window must fail an unstarted claim without making
  // it look like an uncertain provider call. Never touch a newer lease.
  await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='standing_approval_expired'
    WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims
     WHERE job_id=? AND lease_digest=? AND authorized_at IS NULL)
    AND (EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at<=?)
      OR (id LIKE 'gc-rec-%' AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at>?)))`)
    .bind(now,c.job_id,c.job_id,c.lease_digest,now,now).run();
  return value(200,{authorized:false});
 }catch{return value(503,{authorized:false,error:'authorization_unconfirmed'});}
}
// Only a definitive HTTP 429 from the already-authorized attempt may rotate
// that same job. Persist the rejected route/connection before issuing a new
// lease; an unknown transport error or partial reply is NEVER retried.
export async function retryHosted(env,body,now=Date.now()){
 const db=env.DB;
 try{
  const c=await findLease(db,body,now);
  if(!c||!n(c.authorized_at)||!c.authorized_at||body.http_status!==429||body.error!=='chat_rate_limited')
   return value(409,{error:'definitive_rate_limit_receipt_required'});
  const spec=await db.prepare('SELECT * FROM hud_job_plans WHERE job_id=?').bind(c.job_id).first();
  const eligible=routesForJob(await availableRoutes(db,env,body.proofs,now,c.job_id),spec).filter(p=>p.provider!==c.provider&&p.connection_id!==c.connection_id);
  const plan=await db.prepare('SELECT active,expires_at FROM hud_cloud_workforce_series WHERE id=1').first();
  const next=(env.ROVOR_HOSTED_WORKFORCE==='1')&&await gate(db)&&!(plan?.active===1&&plan.expires_at<=now)?eligible[0]:null;
  const nextToken=next?token():null,nextDigest=nextToken?await hash(nextToken):null,expires=now+LEASE;
  const oldDigest=await hash(body.lease_token);
  const recent=await db.prepare('SELECT COUNT(*) n FROM (SELECT rejected_at,connection_id FROM hud_hosted_workforce_rejections UNION ALL SELECT rejected_at,connection_id FROM hud_hosted_retry_history) WHERE connection_id=? AND rejected_at>?').bind(c.connection_id,now-3600000).first();
  const delay=Math.min(3600000,COOLDOWN_MS*2**Math.min(5,recent.n));
  const evidence=normalizeHostedRateLimit(body.rate_limit,c.provider,now);
  const cooldownUntil=Math.max(now+delay,evidence.retry_not_before||0);
  const reject=db.prepare(`INSERT INTO hud_hosted_workforce_rejections(job_id,route,provider,connection_id,rejected_at,cooldown_until,rerouted)
    SELECT job_id,route,provider,connection_id,?,?,0 FROM hud_hosted_workforce_claims
    WHERE job_id=? AND lease_digest=? AND authorized_at IS NOT NULL AND expires_at>?
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=? AND state='running')`).bind(now,cooldownUntil,c.job_id,oldDigest,now,c.job_id);
  const change=next?db.prepare(`UPDATE hud_hosted_workforce_claims SET lease_digest=?,expires_at=?,route=?,provider=?,actual_model=?,connection_id=?,authorized_at=NULL
    WHERE job_id=? AND lease_digest=? AND authorized_at IS NOT NULL AND changes()=1
    AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=? AND state='running')`)
    .bind(nextDigest,expires,next.route,next.provider,next.actual_model,next.connection_id,c.job_id,oldDigest,c.job_id):null;
  const mark=next?db.prepare(`UPDATE hud_hosted_workforce_rejections SET rerouted=1 WHERE job_id=? AND route=? AND changes()=1`).bind(c.job_id,c.route):null;
  const finish=db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='chat_rate_limited'
    WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims WHERE job_id=? AND lease_digest=?)
    AND EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections WHERE job_id=? AND route=?)`).bind(now,c.job_id,c.job_id,oldDigest,c.job_id,c.route);
  // Immutable metadata keyed by the attempt, so a scoped requeue cannot erase it.
  const evidenceWrite=db.prepare(`INSERT OR IGNORE INTO hud_hosted_rate_limit_evidence(job_id,lease_digest,rejected_at,limit_source,retry_not_before,hint_kind)
   SELECT job_id,?,rejected_at,?,?,? FROM hud_hosted_workforce_rejections
   WHERE job_id=? AND route=? AND rejected_at=?`).bind(oldDigest,evidence.limit_source,evidence.retry_not_before,evidence.hint_kind,c.job_id,c.route,now);
  const batch=await db.batch(next?[reject,change,mark,finish,evidenceWrite]:[reject,finish,evidenceWrite]);
  if(batch[0].meta?.changes!==1)return value(409,{error:'rate_limit_already_recorded'});
  if(!next||batch[1].meta?.changes!==1)return value(200,{job:null,state:'rate_limited'});
  const j=await db.prepare("SELECT prompt,employee FROM hud_cloud_workforce_jobs WHERE id=? AND state='running'").bind(c.job_id).first();
  if(!j)return value(503,{error:'retry_claim_unconfirmed'});
  return value(200,{state:'rotated',job:{id:c.job_id,employee:j.employee,prompt:j.prompt,lease_token:nextToken,route:next,expires_at:expires,steps:JSON.parse(spec?.steps_json||"[]")}});
 }catch{return value(503,{error:'rate_limit_receipt_unconfirmed'});}
}
export async function finishHosted(env,body,now=Date.now()){
 const db=env.DB;
 try{
  const c=await findLease(db,body,now);
  if(!c||!n(c.authorized_at)||!c.authorized_at)return value(409,{error:'lease_expired_or_unauthorized'});
  if(body.state!=='complete'){
   if(!['failed','uncertain'].includes(body.state)||!['chat_upstream_failed','chat_upstream_unavailable','chat_rate_limited','response_too_large','invalid_receipt'].includes(body.error))return value(400,{error:'invalid_result'});
   const r=await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state=?,finished_at=?,error_code=?
    WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims
      WHERE job_id=? AND lease_digest=? AND authorized_at=? AND expires_at>?)`)
    .bind(body.state,now,body.error,c.job_id,c.job_id,c.lease_digest,c.authorized_at,now).run();
   return value(r.meta?.changes===1?200:409,{accepted:r.meta?.changes===1});
  }
  const pending=await db.prepare(`SELECT 1 FROM hud_job_plans p WHERE p.job_id=? AND json_array_length(steps_json)>0
    AND json_array_length(steps_json)<>(SELECT COUNT(*) FROM hud_job_steps WHERE job_id=p.job_id AND step_index>0 AND checkpoint_json IS NOT NULL)`).bind(c.job_id).first();
  if(pending)return value(409,{error:'unfinished_steps'});
  if(body.provider!==c.provider||body.actual_model!==c.actual_model||body.requested_model!==c.route||
    !n(body.tokens_input)||body.tokens_input<1||!n(body.tokens_output)||body.tokens_output<1||
    body.cost_usd!==0||typeof body.request_id!=='string'||! /^[a-zA-Z0-9._:-]{1,160}$/.test(body.request_id)||
    typeof body.output!=='string'||!body.output.trim()||body.output.length>12000)return value(400,{error:'invalid_exact_receipt'});
  const digest=await hash(body.output);
  const error=c.job_id.startsWith('wr-')?(/^ACCEPT\r?\n[^\r\n]{8,800}$/u.test(body.output.trim())?'walter_accepted':'walter_escalated'):null;
  // The lease may rotate while the output is being hashed or reviewed.
  // Tie the actual state change and receipt to the exact authorized attempt,
  // not merely to a still-running job with the same ID.
  const a=db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='needs_review',finished_at=?,actual_model=?,output=?,output_sha256=?,error_code=?
    WHERE id=? AND state='running' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims
     WHERE job_id=? AND lease_digest=? AND authorized_at=? AND expires_at>?)`)
    .bind(now,c.actual_model,body.output,digest,error,c.job_id,c.job_id,c.lease_digest,c.authorized_at,now);
  const b=db.prepare(`INSERT INTO hud_hosted_workforce_usage(job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,request_id,cost_usd)
   SELECT id,output_sha256,?,?,?,?,?,?,?,0 FROM hud_cloud_workforce_jobs WHERE id=? AND state='needs_review' AND output_sha256=? AND finished_at=? AND changes()=1`)
   .bind(c.provider,c.route,c.actual_model,body.tokens_input,body.tokens_output,now,body.request_id,c.job_id,digest,now);
  let review=null;try{review=await prepareWalterReview(env,c.job_id,body.output,digest,now);}catch{}
  const r=await db.batch(review?[a,b,review]:[a,b]);
  if(r[0].meta?.changes===0)return value(409,{accepted:false,error:'lease_changed_before_result'});
  return value(r.slice(0,2).every(x=>x.meta?.changes===1)?200:503,{accepted:r.slice(0,2).every(x=>x.meta?.changes===1)});
 }catch{return value(503,{error:'result_unconfirmed'});}
}


// Owner route only, after explicit acknowledgment of the unknown result.
// This is NOT a model result, human PASS, retry, refund, or STOP override.
export async function closeHostedUncertain(db,id,now=Date.now()){
 if(!ID.test(id||'')||!n(now)||!now)return value(400,{error:'invalid_uncertain_job'});
 try{
  const a=db.prepare(`INSERT INTO hud_hosted_uncertain_closures
    (job_id,closed_at,original_state,original_error_code,original_finished_at,original_authorized_at)
    SELECT j.id,?,j.state,j.error_code,j.finished_at,c.authorized_at
    FROM hud_cloud_workforce_jobs j JOIN hud_hosted_workforce_claims c ON c.job_id=j.id
    WHERE j.id=? AND j.state IN ('running','uncertain') AND j.human_review='not_recorded'
      AND j.output IS NULL AND j.output_sha256 IS NULL AND j.actual_model IS NULL
      AND c.authorized_at>0 AND (j.finished_at IS NULL OR j.finished_at>=c.authorized_at) AND c.expires_at<=?
      AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=0
      AND (SELECT active FROM hud_cloud_workforce_series WHERE id=1)=0
      AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
      AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_usage u WHERE u.job_id=j.id)
      AND NOT EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures r WHERE r.job_id=j.id)`).bind(now,id,now);
  const b=db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=COALESCE(finished_at,?),error_code='owner_closed_unknown_result'
    WHERE id=? AND state IN ('running','uncertain') AND changes()=1
      AND EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures WHERE job_id=? AND closed_at=?)`).bind(now,id,id,now);
  const result=await db.batch([a,b]);
  if(result[0].meta?.changes!==1||result[1].meta?.changes!==1)return value(409,{error:'stopped_expired_uncertain_hosted_job_required'});
  return value(200,{job_id:id,state:'failed',inference_outcome:'unknown',closed_at:now,replayed:false,stop_preserved:true});
 }catch{return value(503,{error:'uncertain_closure_unconfirmed'});}
}

export async function findDueScopedRejection(db,now,approvedAt){
 if(!Number.isSafeInteger(approvedAt))return null;
 return db.prepare(`SELECT j.id,c.lease_digest FROM hud_cloud_workforce_jobs j
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id
 JOIN hud_hosted_workforce_rejections r ON r.job_id=j.id AND r.route=c.route
 WHERE (j.id LIKE 'gc-patch-src-%' OR j.id LIKE 'wr-gc-patch-src-%') AND j.created_at>=? AND j.state='failed'
 AND j.error_code='chat_rate_limited' AND j.output IS NULL AND j.human_review='not_recorded'
 AND c.authorized_at IS NOT NULL AND r.rerouted=0 AND r.cooldown_until<=?
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND (SELECT COUNT(*) FROM hud_hosted_retry_history WHERE job_id=j.id)<2
 AND r.rejected_at + CASE WHEN EXISTS(SELECT 1 FROM hud_hosted_retry_history WHERE job_id=j.id)
 THEN 900000 ELSE 300000 END<=?
 ORDER BY r.rejected_at LIMIT 1`).bind(approvedAt,now,now).first();
}
export async function retryScopedRejection(db,now,approvedAt){
 const prior=await findDueScopedRejection(db,now,approvedAt);
 if(!prior)return;
 const {id,lease_digest:key}=prior;
 await db.batch([
  db.prepare(`INSERT OR IGNORE INTO hud_hosted_retry_history
   SELECT c.job_id,c.lease_digest,c.route,c.provider,c.connection_id,c.actual_model,c.authorized_at,
    c.expires_at,r.rejected_at,r.cooldown_until,?
   FROM hud_hosted_workforce_claims c JOIN hud_hosted_workforce_rejections r ON c.job_id=r.job_id AND r.route=c.route
   JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
   WHERE c.job_id=? AND c.lease_digest=? AND j.state='failed' AND j.error_code='chat_rate_limited'
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at=? AND expires_at>?)`).bind(now,id,key,approvedAt,now),
  db.prepare(`DELETE FROM hud_hosted_workforce_rejections WHERE job_id=? AND rerouted=0 AND changes()=1
   AND route=(SELECT route FROM hud_hosted_workforce_claims WHERE job_id=?)`).bind(id,id),
  db.prepare('DELETE FROM hud_hosted_workforce_claims WHERE job_id=? AND lease_digest=? AND changes()=1').bind(id,key),
  db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='queued',started_at=NULL,finished_at=NULL,error_code=NULL
   WHERE id=? AND changes()=1`).bind(id)
 ]);
}

// Step zero is an exact inference receipt. No new model call on resume.
// Reserve each external action once. A lost acknowledgement freezes the job.
export async function heartbeat(env,body,now=Date.now()){
 const db=env.DB,c=await findLease(db,body,now);
 if(!c?.authorized_at||env.ROVOR_HOSTED_WORKFORCE!=='1')return value(409,{active:false});
 const guard=`EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c
 JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id WHERE c.job_id=? AND c.lease_digest=?
 AND c.expires_at>? AND j.state='running' AND c.authorized_at IS NOT NULL
 AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE active=1 AND expires_at<=?)
 AND (c.job_id NOT LIKE 'gc-rec-%' OR EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE active=1 AND expires_at>?)))`;
 const args=[c.job_id,c.lease_digest,now,now,now];
 const i=body.step_index;
 let stmt;
 if(i===undefined){
  stmt=db.prepare(`UPDATE hud_hosted_workforce_claims SET expires_at=?
    WHERE job_id=? AND lease_digest=? AND ${guard}`).bind(now+LEASE,c.job_id,c.lease_digest,...args);
 }else{
  if(!n(i)||i>16)return value(400,{active:false});
  const key=c.job_id+':'+i;
  if(body.checkpoint===undefined){
   stmt=db.prepare(`INSERT OR IGNORE INTO hud_job_steps(job_id,step_index,idempotency_key,observed_at)
    SELECT ?,?,?,? WHERE ${guard} AND EXISTS(SELECT 1 FROM hud_job_steps
    WHERE job_id=? AND step_index=? AND checkpoint_json IS NOT NULL)
    AND ?<=(SELECT json_array_length(steps_json) FROM hud_job_plans WHERE job_id=?)`)
    .bind(c.job_id,i,key,now,...args,c.job_id,i-1,i,c.job_id);
  }else{
   const data=JSON.stringify(body.checkpoint);
   if(!body.checkpoint||data.length>20000)return value(400,{active:false});
   if(i===0){
    const a=body.checkpoint;
    if(a.state!=='complete'||a.cost_usd!==0||a.provider!==c.provider||a.actual_model!==c.actual_model||a.requested_model!==c.route||
       !n(a.tokens_input)||!a.tokens_input||!n(a.tokens_output)||!a.tokens_output||!a.request_id||typeof a.output!=='string'||!a.output.trim())return value(400,{active:false});
    stmt=db.prepare(`INSERT OR IGNORE INTO hud_job_steps SELECT ?,0,?,?,? WHERE ${guard}`).bind(c.job_id,key,data,now,...args);
   }else stmt=db.prepare(`UPDATE hud_job_steps SET checkpoint_json=?,observed_at=?
     WHERE idempotency_key=? AND checkpoint_json IS NULL AND ${guard}`).bind(data,now,key,...args);
  }
 }
 const ok=(await stmt.run()).meta.changes===1;
 return value(ok?200:409,{active:ok});
}
