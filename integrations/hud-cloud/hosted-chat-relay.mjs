import {geminiAuthorizeSql,geminiAuthorizeArgs} from './hosted-gemini-free.mjs';
import {cloudflareAuthorizeSql,cloudflareAuthorizeArgs} from './hosted-cloudflare-bootstrap.mjs';
import {bazaarAuthorizeSql,bazaarAuthorizeArgs,validBazaarResult,bazaarReceiptUnusedSql,bazaarReceiptUnusedArgs} from './hosted-bazaarlink-bootstrap.mjs';
// Explicit private-browser-submitted conversations only. Never imports historical Mac
// queued requests, files, telemetry, private projects, or employee prompts.
// Registered Railway worker receives one selected-model job under an expiring
// lease, never the general writer token or arbitrary conversation history.
import {parseHostedChatRequest} from '../../tools/hud_chat.mjs';
import {normalizeHostedRateLimit} from './hosted-rate-limit.mjs';
import {OWNER_CHAT_PREFERENCE,actionTicket,actionGuidance,parseHostedAction,internalActionKind,ACTION_NOT_EXECUTED,actionReceipt,originalArtifactDecision} from './hosted-chat-actions.mjs';
import {VISION_ROUTE,verifyVisionAttachment} from './hosted-chat-vision.mjs';
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i,HASH=/^[a-f0-9]{64}$/;
const ROUTE=/^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/;
const RECEIPT=/^[A-Za-z0-9._:-]{1,160}$/;
const MAX_QUEUE=3,TTL=90_000,LEASE=120_000,RETAIN=600_000,MAILBOX_RETAIN=86400000,BRIDGE=45_000,DEMAND=100_000;
export const HOSTED_CHAT_CONSENT='selected_hosted_provider_v1';
const ret=(status,body)=>({status,body});
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const leaseToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const sql=(db,q,...args)=>db.prepare(q).bind(...args);
// Operational counts survive ordinary chat receipt expiry without retaining
// private messages or request/session/job identifiers. Best-effort only: the
// real queue/lease result is authoritative even if this diagnostic write fails.
const CHAT_TRANSITIONS=new Set(['submit_session_missing','submit_invalid','submit_consent_rejected',
 'submit_route_unavailable','submit_stopped','submit_busy','submit_accepted','submit_unconfirmed',
 'claim_accepted','claim_unconfirmed','authorize_accepted','authorize_denied','result_complete','result_failed','result_unconfirmed']);
export async function recordHostedChatTransition(db,now,stage){
 if(!CHAT_TRANSITIONS.has(stage)||!Number.isSafeInteger(now)||now<0)return;
 const minute=Math.floor(now/60000);
 try{await db.batch([
  sql(db,'DELETE FROM hud_hosted_chat_transitions WHERE minute<?',minute-1439),
  sql(db,`INSERT INTO hud_hosted_chat_transitions(minute,stage,count) VALUES(?,?,1)
   ON CONFLICT(minute,stage) DO UPDATE SET count=MIN(count+1,1000000)`,minute,stage)
 ]);}catch{} // No diagnostic failure may change a queue or inference receipt.
}
export async function pruneHostedChatTransitions(db,now){
 if(!Number.isSafeInteger(now)||now<0)return;
 try{await sql(db,'DELETE FROM hud_hosted_chat_transitions WHERE minute<?',Math.floor(now/60000)-1439).run();}catch{}
}
const DAY=86400000;
const USAGE_PROVIDERS=new Set(['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface','bazaarlink']);
const positive=n=>Number.isSafeInteger(n)&&n>0;
// Only an accepted exact, positive-token $0 completion can reach this
// private aggregate. A statistics failure cannot change the chat result.
// The conditional lease transition is the once-only counting gate.
async function recordHostedChatUsage(db,now,b){
 if(!Number.isSafeInteger(now)||now<1||!USAGE_PROVIDERS.has(b.provider)||!positive(b.tokens_input)||!positive(b.tokens_output)||b.cost_usd!==0)return;
 try{
  await sql(db,`INSERT INTO hud_hosted_chat_daily_usage(day,provider,replies,input_tokens,output_tokens,first_at,last_at)
   VALUES(?,?,1,?,?,?,?) ON CONFLICT(day,provider) DO UPDATE SET
   replies=replies+1,input_tokens=input_tokens+excluded.input_tokens,output_tokens=output_tokens+excluded.output_tokens,
   first_at=MIN(first_at,excluded.first_at),last_at=MAX(last_at,excluded.last_at)`,
   Math.floor(now/DAY),b.provider,b.tokens_input,b.tokens_output,now,now).run();
 }catch{} // Report recorded totals only; earlier replies are not backfilled.
}
export async function pruneHostedChatUsage(db,now){
 if(!Number.isSafeInteger(now)||now<1)return;
 try{await sql(db,'DELETE FROM hud_hosted_chat_daily_usage WHERE day<?',Math.floor(now/DAY)-29).run();}catch{}
}
export async function hostedChatUsageSummary(db,now){
 if(!Number.isSafeInteger(now)||now<1)return null;
 const day=Math.floor(now/DAY),from=(day-29)*DAY;
 try{
  const rows=(await sql(db,`SELECT provider,SUM(replies) replies,SUM(input_tokens) input_tokens,SUM(output_tokens) output_tokens,
   MIN(first_at) first_at,MAX(last_at) last_at FROM hud_hosted_chat_daily_usage WHERE day BETWEEN ? AND ? GROUP BY provider`,day-29,day).all()).results||[];
  if(rows.length>USAGE_PROVIDERS.size||rows.some(r=>!USAGE_PROVIDERS.has(r.provider)||![r.replies,r.input_tokens,r.output_tokens,r.first_at,r.last_at].every(positive)||
    r.input_tokens<r.replies||r.output_tokens<r.replies||r.first_at<from||r.first_at>r.last_at||r.last_at>now))return null;
  return {source:'private_hosted_chat_recorded_usage',observed_at:now,window_start:from,rows:rows.map(({provider,replies,input_tokens,output_tokens,first_at,last_at})=>({provider,replies,input_tokens,output_tokens,first_at,last_at}))};
 }catch{return null;}
}
export function hostedChatIntakeStage(result){
 if(result?.status===202&&result.body?.state==='queued'&&ID.test(result.body?.job_id||''))return 'submit_accepted';
 const code=result?.body?.error;
 return ({
  chat_session_required:'submit_session_missing',invalid_chat:'submit_invalid',credential_in_prompt:'submit_invalid',
  hosted_chat_consent_required:'submit_consent_rejected',model_not_available:'submit_route_unavailable',
  omniroute_offline:'submit_route_unavailable',workforce_stopped:'submit_stopped',chat_busy:'submit_busy'
 })[code]||'submit_unconfirmed';
}
const gate=async db=>(await sql(db,'SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first())?.enabled===1;
const distinct=x=>[...new Set(x)];
const pausedModels=async(db,models)=>{
 const paused=(await sql(db,'SELECT provider FROM hud_hosted_provider_pause_state').all()).results||[];
 return models.filter(model=>!paused.some(p=>model.startsWith(p.provider+'/')));
};

const validRoute=r=>r&&ROUTE.test(r.route||'')&&typeof r.connection_id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(r.connection_id)&&typeof r.provider==='string'&&r.route===r.provider+'/'+r.actual_model;
const allowedError=new Set(['chat_upstream_failed','chat_upstream_unavailable','chat_rate_limited','model_not_available','response_too_large','invalid_receipt','repo_context_unavailable']);
const containsCredential=s=>/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|AQ\.[A-Za-z0-9._-]{21,}|(?:gh[pousr]_|github_pat_|AIza|gsk_|sk-or-v1-|xox[baprs]-)[A-Za-z0-9_-]{16,})/i.test(s);
// A completed reply requested by the resumable browser is retained for up
// to one day only until the original browser confirms its durable local save.
// All other jobs (including old clients and failures) keep the old window.
const receiptExpiredSql="finished_at IS NOT NULL AND finished_at < CASE WHEN (state='complete' OR EXISTS(SELECT 1 FROM hud_hosted_chat_alternates a JOIN hud_hosted_chat_jobs c ON c.id=a.child_job_id WHERE a.parent_job_id=hud_hosted_chat_jobs.id)) AND EXISTS(SELECT 1 FROM hud_hosted_chat_mailboxes m WHERE m.job_id=hud_hosted_chat_jobs.id AND m.delivered_at IS NULL) THEN ? ELSE ? END";
const receiptExpiryArgs=now=>[now-MAILBOX_RETAIN,now-RETAIN];
export async function expireHostedChat(db,now){
 // One ordered D1 transaction instead of three sequential network trips.
 await db.batch([
  sql(db,`UPDATE hud_hosted_chat_jobs SET state='failed',error='relay_timeout',request_body=NULL,finished_at=?
   WHERE (state='queued' AND created_at<?) OR (state='running' AND lease_expires_at<?)`,now,now-TTL,now),
  sql(db,'DELETE FROM hud_hosted_chat_jobs WHERE '+receiptExpiredSql,...receiptExpiryArgs(now)),
  sql(db,'DELETE FROM hud_hosted_chat_access WHERE NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE id=hud_hosted_chat_access.job_id)'),
  sql(db,'DELETE FROM hud_hosted_chat_holds WHERE cooldown_until<=?',now)]);

}
export async function hostedChatDemand(db,now){
 // One indexed D1 read, including when the HUD is closed. CASE avoids even
 // the queue lookup while a valid browser demand heartbeat is present.
 const d=await sql(db,`SELECT CASE
  WHEN EXISTS(SELECT 1 FROM hud_hosted_chat_presence WHERE id=1 AND typeof(demand_until)='integer'
   AND demand_until BETWEEN ? AND 9007199254740991) THEN 1
  WHEN EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state='queued' AND created_at>=?) THEN 1
  ELSE 0 END AS demanded`,now,now-TTL).first();
 return d?.demanded===1;
}
export async function hostedChatCatalog(db,now,{ownerHint=false}={}){
 const base={transport:'hosted_omniroute',mac_required:false,source:'registered_private_railway_chat',online:false,models:[],last_seen_at:null};
 const row=await sql(db,`SELECT c.enabled,p.updated_at,p.models FROM hud_cloud_workforce_control c
  LEFT JOIN hud_hosted_chat_presence p ON p.id=1 WHERE c.id=1`).first();
 if(row?.enabled!==1)return {...base,stopped:true};
 if(!Number.isSafeInteger(row?.updated_at)||row.updated_at>now+5000||now-row.updated_at>BRIDGE)return base;
 try{
  const models=JSON.parse(row.models);
  if(!Array.isArray(models)||models.length>100||models.some(m=>!ROUTE.test(m)))return base;
  // An already-published catalog is not permission to queue a rate-limited
  // exact route. Hide current durable chat/employee refusals immediately,
  // even before the Railway companion publishes its next catalog.
  const holds=(await sql(db,`SELECT route,NULL AS provider FROM hud_hosted_chat_holds WHERE cooldown_until>?
   UNION SELECT route,NULL AS provider FROM hud_hosted_workforce_rejections WHERE cooldown_until>?
   UNION SELECT NULL AS route,provider FROM hud_hosted_provider_pause_state`,now,now).all()).results||[];
  const blocked=new Set(holds.map(r=>r.route)),paused=new Set(holds.map(r=>r.provider));
  const available=models.filter(m=>!blocked.has(m)&&!paused.has(m.split('/')[0]));
  // A short-lived, provider-only hint for the normal owner UI. This is
  // not permission to send and never hides an explicitly selectable route.
  let busyHint={};
  if(ownerHint&&available.length)try{
   const active=(await sql(db,`SELECT DISTINCT c.provider FROM hud_hosted_workforce_claims c
    JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
    WHERE j.state='running' AND c.authorized_at IS NOT NULL AND c.expires_at>?`,now).all()).results||[];
   const providers=distinct(active.map(r=>r.provider).filter(p=>available.some(m=>m.startsWith(p+'/'))));
   busyHint={employee_busy_providers:providers,employee_busy_observed_at:now};
  }catch{/* A missing hint never blocks chat or changes admission. */}
  return {...base,online:available.length>0,models:distinct(available),last_seen_at:row.updated_at,...busyHint};
 }catch{return base;}
}
export async function readyHostedChat(db,now){
 // Gate the heartbeat in the same SQL statement: no separate STOP read,
 // and a concurrent STOP cannot slip between a read and the heartbeat write.
 // This is not an inference or authorization.
 await sql(db,`INSERT INTO hud_hosted_chat_presence(id,demand_until,updated_at,models)
  SELECT 1,?,NULL,'[]' WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
  ON CONFLICT(id) DO UPDATE SET demand_until=excluded.demand_until
  WHERE demand_until<excluded.demand_until-20000`,now+DEMAND).run();
 return ret(200,await hostedChatCatalog(db,now,{ownerHint:true}));
}
export async function publishHostedChat(db,routes,now){
 if(!Array.isArray(routes)||routes.length>100||routes.some(r=>!validRoute(r)))return ret(400,{error:'invalid_chat_catalog'});
 const models=await gate(db)?distinct(await pausedModels(db,routes.map(r=>r.route))):[];
 await sql(db,`INSERT INTO hud_hosted_chat_presence(id,demand_until,updated_at,models) VALUES(1,0,?,?)
  ON CONFLICT(id) DO UPDATE SET updated_at=excluded.updated_at,models=excluded.models`,now,JSON.stringify(models)).run();
 return ret(200,{accepted:true,count:models.length});
}
export async function enqueueHostedChat(db,b,now,session,newId=()=>crypto.randomUUID()){
 if(!HASH.test(session||''))return ret(403,{error:'chat_session_required'});
 if(!b||Array.isArray(b)||!['confirm_send,context,messages,model','client_request_id,confirm_send,context,messages,model','client_request_id,confirm_send,context,messages,model,resume_reply','client_request_id,confirm_send,context,messages,model,resume_reply,smart_alternate'].includes(Object.keys(b).filter(k=>!['context_mode','image_attachment','image_consent'].includes(k)).sort().join(','))||
    (Object.hasOwn(b,'context_mode')&&b.context_mode!=='off')||
    (Object.hasOwn(b,'client_request_id')&&!ID.test(b.client_request_id||''))||
    (Object.hasOwn(b,'resume_reply')&&b.resume_reply!==true)||
    (Object.hasOwn(b,'smart_alternate')&&(!ROUTE.test(b.smart_alternate||'')||b.resume_reply!==true))||b.confirm_send!==HOSTED_CHAT_CONSENT||b.context!==false)return ret(400,{error:'hosted_chat_consent_required'});
 const hasImage=Object.hasOwn(b,'image_attachment');
 if(hasImage!==Object.hasOwn(b,'image_consent')||hasImage&&(b.image_consent!=='public_safe_gemini_vision_v2'||b.model!==VISION_ROUTE||Object.hasOwn(b,'smart_alternate')||!Array.isArray(b.messages)||b.messages.length!==1||b.messages[0]?.role!=='user'))return ret(400,{error:'image_vision_consent_required'});
 const image=hasImage?await verifyVisionAttachment(b.image_attachment):null;
 if(hasImage&&!image)return ret(400,{error:'image_attachment_invalid'});
 await expireHostedChat(db,now);
 const cat=await hostedChatCatalog(db,now);
 if(!cat.online)return ret(503,{error:cat.stopped?'workforce_stopped':'omniroute_offline'});
 let request;try{request=parseHostedChatRequest(JSON.stringify({model:b.model,messages:b.messages,context:false}),cat.models);}
 catch(e){return ret(400,{error:e.message==='model_not_available'?'model_not_available':'invalid_chat'});}
 if(b.context_mode==='off')request.context_mode='off';
 if(image){request.image_attachment=image;request.image_consent='public_safe_gemini_vision_v2';}
 if(request.messages.some(m=>containsCredential(m.content)))return ret(400,{error:'credential_in_prompt'});
 // An optional alternate is a separate, explicit Smart routing choice.
 // Never accept a combo/auto direction, a duplicate provider or an
 // alternative not currently admitted by the same hosted catalog.
 if(b.smart_alternate&&(b.smart_alternate===request.model||b.smart_alternate.split('/')[0]===request.model.split('/')[0]))return ret(400,{error:'smart_alternate_unavailable'});
 const alternate=cat.models.includes(b.smart_alternate)?b.smart_alternate:null;

 const id=b.client_request_id||newId();
 if(!ID.test(id))throw Error('invalid_hosted_chat_id');
 // Only the explicitly supplied text is saved. No attached private data.
 const job=sql(db,`INSERT OR IGNORE INTO hud_hosted_chat_jobs(id,state,model,request_body,created_at)
  SELECT ?,'queued',?,?,? WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state WHERE provider=?)
  AND (SELECT COUNT(*) FROM hud_hosted_chat_jobs WHERE state IN ('queued','running'))<?
  AND (SELECT COUNT(*) FROM hud_hosted_chat_jobs WHERE created_at>=?)<12`,
  id,request.model,JSON.stringify(request),now,request.model.split('/')[0],MAX_QUEUE,now-60000);
 const access=sql(db,`INSERT INTO hud_hosted_chat_access(job_id,session_sha256) SELECT ?,? WHERE changes()=1`,id,session);
 const mailbox=b.resume_reply===true?sql(db,'INSERT INTO hud_hosted_chat_mailboxes(job_id) SELECT ? WHERE changes()=1',id):null;
 const alt=alternate?sql(db,'INSERT INTO hud_hosted_chat_alternates(parent_job_id,child_job_id,alternate_model) SELECT ?,?,? WHERE changes()=1',id,crypto.randomUUID(),alternate):null;
 const vision=image?sql(db,`INSERT INTO hud_hosted_chat_vision_receipts(job_id,sha256,mime_type,width,height,bytes) SELECT ?,?,?,?,?,? WHERE changes()=1`,id,image.sha256,image.mime_type,image.width,image.height,image.bytes):null;
 const writes=await db.batch([job,access,...vision?[vision]:[],...mailbox?[mailbox]:[],...alt?[alt]:[]]);
 const r=writes[0];
 if(r.meta?.changes!==1){
  // A client-generated ID is the receipt handle, recorded before transport.
  // A repeated ID must never create a second job or reveal another browser.
  if(b.client_request_id&&await sql(db,'SELECT job_id FROM hud_hosted_chat_access WHERE job_id=? AND session_sha256=?',id,session).first())return ret(409,{error:'chat_request_id_already_used'});
  return ret(429,{error:'chat_busy'});
 }
 if(writes.slice(1).some(x=>x?.meta?.changes!==1))throw Error('chat_access_binding_unconfirmed');
 return ret(202,{job_id:id,state:'queued',requested_model:request.model});
}
// The owner's explicitly requested conversational preference is public-safe
// instruction, not hidden workspace data or a fabricated action/receipt.
// Apply it at dispatch (even with an older open browser), preserving every
// original message and the immutable request body. No extra inference.
export {OWNER_CHAT_PREFERENCE};
export function withOwnerChatPreference(request,ticket=null){
 const messages=request?.messages,preference=OWNER_CHAT_PREFERENCE+(ticket?actionGuidance(ticket):'');
 if(!Array.isArray(messages)||!messages.length||messages.at(-1)?.role!=='user'||messages.some(m=>typeof m?.content!=='string'))return request;
 if(!ticket&&(messages.length>=30||messages.reduce((n,m)=>n+m.content.length,preference.length)>40000))return request;
 const prior=messages.slice(0,-1),last=messages.at(-1);
 // Preserve the full current request and newest context. Reserve bounded
 // space for the action contract even in a long existing conversation.
 while(prior.length&&(prior.length+2>30||prior.reduce((n,m)=>n+m.content.length,preference.length+last.content.length)>40000)){
  if(prior[0]?.role==='user'&&prior[1]?.role==='assistant')prior.splice(0,2);else prior.shift();
 }
 if(preference.length+last.content.length>40000)return request;
 return {...request,...(ticket&&/^[a-f0-9]{24}$/.test(ticket)?{workspace_action_ticket:ticket}:{}),messages:[...prior,{role:'user',content:preference},last]};
}
export async function claimHostedChat(db,routes,now){
 await expireHostedChat(db,now);
 if(!await gate(db)||!Array.isArray(routes)||!routes.length)return ret(200,{job:null});
 const eligible=routes.filter(validRoute);
 const models=distinct(eligible.map(r=>r.route));
 if(!models.length)return ret(200,{job:null});
 const j=await sql(db,`SELECT id,model FROM hud_hosted_chat_jobs WHERE state='queued' AND created_at>=?
  AND model IN(SELECT value FROM json_each(?)) ORDER BY created_at,id LIMIT 1`,now-TTL,JSON.stringify(models)).first();
 if(!j)return ret(200,{job:null});
 const p=eligible.find(r=>r.route===j.model);if(!p)return ret(200,{job:null});
 const token=leaseToken(),hash=await digest(token),expires=now+LEASE;
 const row=await sql(db,`UPDATE hud_hosted_chat_jobs SET state='running',started_at=?,lease_digest=?,lease_expires_at=?,provider=?,actual_model=?,connection_id=?
  WHERE id=? AND state='queued' AND created_at>=? AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state='running')
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c JOIN hud_cloud_workforce_jobs w ON w.id=c.job_id WHERE w.state='running' AND (c.provider=? OR c.connection_id=?))
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state WHERE provider=?)
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_holds WHERE connection_id=? AND cooldown_until>?)
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections WHERE connection_id=? AND cooldown_until>?)
  RETURNING id,model,request_body`,now,hash,expires,p.provider,p.actual_model,p.connection_id,j.id,now-TTL,p.provider,p.connection_id,p.provider,p.connection_id,now,p.connection_id,now).first();
 if(!row)return ret(200,{job:null});
 let request;try{request=JSON.parse(row.request_body);}catch{
  await recordHostedChatTransition(db,now,'claim_unconfirmed');return ret(503,{error:'chat_claim_unconfirmed'});
 }
 await recordHostedChatTransition(db,now,'claim_accepted');
 return ret(200,{job:{id:row.id,model:row.model,request:request.image_attachment?request:withOwnerChatPreference(request,await actionTicket(row.id)),lease_token:token,route:p,expires_at:expires}});
}
async function lease(db,b,now){
 if(!ID.test(b?.job_id||'')||!HASH.test(b?.lease_token||''))return null;
 return sql(db,"SELECT * FROM hud_hosted_chat_jobs WHERE id=? AND lease_digest=? AND lease_expires_at>? AND state='running'",b.job_id,await digest(b.lease_token),now).first();
}
export async function authorizeHostedChat(db,b,routes,now){
 const j=await lease(db,b,now);
 if(!j||j.authorized_at!==null){
  await recordHostedChatTransition(db,now,'authorize_denied');return ret(409,{authorized:false,error:'chat_lease_expired'});
 }
 const p=Array.isArray(routes)&&routes.find(r=>validRoute(r)&&r.route===j.model&&r.connection_id===j.connection_id);
 if(!p||!await gate(db)){
  await sql(db,"UPDATE hud_hosted_chat_jobs SET state='failed',error='model_not_available',request_body=NULL,finished_at=? WHERE id=? AND lease_digest=? AND authorized_at IS NULL AND state='running'",now,j.id,j.lease_digest).run();
  await recordHostedChatTransition(db,now,'authorize_denied');return ret(200,{authorized:false});
 }
 // The initial claim can spend time collecting exact account proof. Only
 // the one successful authorization resets its result deadline. No renewal
 // of an already authorized lease and no extension of a stale claim.
 const r=await sql(db,`UPDATE hud_hosted_chat_jobs SET authorized_at=?,lease_expires_at=? WHERE id=? AND lease_digest=? AND lease_expires_at>? AND authorized_at IS NULL AND state='running'
  AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state p WHERE p.provider=hud_hosted_chat_jobs.provider)
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c JOIN hud_cloud_workforce_jobs w ON w.id=c.job_id WHERE w.state='running' AND (c.provider=hud_hosted_chat_jobs.provider OR c.connection_id=hud_hosted_chat_jobs.connection_id))
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_holds WHERE connection_id=? AND cooldown_until>?)
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections WHERE connection_id=? AND cooldown_until>?)
  ${geminiAuthorizeSql}
  ${cloudflareAuthorizeSql}
  ${bazaarAuthorizeSql}`,
  now,now+LEASE,j.id,j.lease_digest,now,j.connection_id,now,j.connection_id,now,...geminiAuthorizeArgs(p,now),...cloudflareAuthorizeArgs(p,now),...bazaarAuthorizeArgs(p,now)).run();
 const authorized=r.meta?.changes===1;
 // A rejected final gate never sent an inference. Clear the exact unstarted
 // chat immediately, but do not change another request's authorized lease.
 if(!authorized)await sql(db,"UPDATE hud_hosted_chat_jobs SET state='failed',error='model_not_available',request_body=NULL,finished_at=? WHERE id=? AND lease_digest=? AND authorized_at IS NULL AND state='running'",now,j.id,j.lease_digest).run();
 await recordHostedChatTransition(db,now,authorized?'authorize_accepted':'authorize_denied');
 return ret(200,{authorized});
}
export async function finishHostedChat(db,b,now){
 const j=await lease(db,b,now);
 if(!j||!Number.isSafeInteger(j.authorized_at)){
  await recordHostedChatTransition(db,now,'result_unconfirmed');return ret(409,{error:'chat_lease_expired'});
 }
 let statements=[];
 let vision=null;try{const a=JSON.parse(j.request_body)?.image_attachment;if(a){
   vision=await sql(db,'SELECT sha256,mime_type,width,height,bytes FROM hud_hosted_chat_vision_receipts WHERE job_id=?',j.id).first();
   if(!vision||vision.sha256!==a.sha256||j.model!==VISION_ROUTE||j.provider!=='gemini'||j.actual_model!==VISION_ROUTE.split('/')[1])throw Error('vision_receipt_invalid');
  }}catch{await recordHostedChatTransition(db,now,'result_unconfirmed');return ret(400,{error:'invalid_exact_receipt'});}
 if(b.state==='complete'){
  if(vision?(b.vision_sha256!==vision.sha256||internalActionKind(b.output)):Object.hasOwn(b,'vision_sha256')){
   await recordHostedChatTransition(db,now,'result_unconfirmed');return ret(400,{error:'invalid_exact_receipt'});
  }
  if(b.requested_model!==j.model||b.provider!==j.provider||b.actual_model!==j.actual_model||
     !Number.isSafeInteger(b.tokens_input)||b.tokens_input<1||!Number.isSafeInteger(b.tokens_output)||b.tokens_output<1||
     b.cost_usd!==0||!RECEIPT.test(b.request_id||'')||typeof b.output!=='string'||!b.output.trim()||b.output.length>12000||!validBazaarResult(b,j.authorized_at,now))
    {await recordHostedChatTransition(db,now,'result_unconfirmed');return ret(400,{error:'invalid_exact_receipt'});}
  statements.push(sql(db,`UPDATE hud_hosted_chat_jobs SET state='complete',output=?,output_sha256=?,tokens_input=?,tokens_output=?,cost_usd=0,request_id=?,finished_at=?,request_body=NULL
   WHERE id=? AND lease_digest=? AND authorized_at=? AND lease_expires_at>? AND state='running'
   ${bazaarReceiptUnusedSql}`,b.output,await digest(b.output),b.tokens_input,b.tokens_output,b.request_id,now,j.id,j.lease_digest,j.authorized_at,now,...bazaarReceiptUnusedArgs(b)));
  if(vision)statements.push(sql(db,`UPDATE hud_hosted_chat_vision_receipts SET verified_at=? WHERE job_id=? AND sha256=? AND verified_at IS NULL AND changes()=1`,now,j.id,vision.sha256));
  if(b.provider==='bazaarlink')statements.push(sql(db,`INSERT INTO hud_hosted_bazaarlink_receipts(receipt_sha256,kind,tokens_input,tokens_output,cost_usd,observed_at,recorded_at)
   SELECT ?,'chat',?,?,0,?,? WHERE changes()=1`,b.bazaar_receipt.receipt_sha256,b.tokens_input,b.tokens_output,b.bazaar_receipt.observed_at,now));
 }else{
  const error=allowedError.has(b.error)?b.error:'chat_upstream_unavailable';
  statements.push(sql(db,"UPDATE hud_hosted_chat_jobs SET state='failed',error=?,finished_at=?,request_body=NULL WHERE id=? AND lease_digest=? AND authorized_at=? AND lease_expires_at>? AND state='running'",error,now,j.id,j.lease_digest,j.authorized_at,now));
  if(b.http_status===429&&error==='chat_rate_limited'){
   const evidence=normalizeHostedRateLimit(b.rate_limit,j.provider,now),until=Math.max(now+120000,evidence.retry_not_before||0);
   statements.push(sql(db,`INSERT INTO hud_hosted_chat_holds(connection_id,route,provider,cooldown_until)
    SELECT ?,?,?,? WHERE changes()=1 ON CONFLICT(connection_id) DO UPDATE SET cooldown_until=MAX(cooldown_until,excluded.cooldown_until)`,j.connection_id,j.model,j.provider,until));
   const a=await sql(db,`SELECT a.* FROM hud_hosted_chat_alternates a JOIN hud_hosted_chat_mailboxes m ON m.job_id=a.parent_job_id
    JOIN hud_hosted_chat_access s ON s.job_id=a.parent_job_id WHERE a.parent_job_id=? AND m.delivered_at IS NULL`,j.id).first();
   if(!vision&&a&&ID.test(a.child_job_id||'')&&ROUTE.test(a.alternate_model||'')&&a.alternate_model.split('/')[0]!==j.provider){
    const cat=await hostedChatCatalog(db,now);
    let request=null;try{const raw=JSON.parse(j.request_body);if(cat.online&&cat.models.includes(a.alternate_model)){request=parseHostedChatRequest(JSON.stringify({model:a.alternate_model,messages:raw.messages,context:false}),cat.models);if(raw.context_mode==='off')request.context_mode='off';}}catch{}
    if(request){
     // The parent has now received a verified terminal refusal and its body
     // is cleared by the first statement. The one preauthorized alternate
     // becomes an ordinary new job under the same browser and queue caps.
     statements.push(sql(db,`INSERT OR IGNORE INTO hud_hosted_chat_jobs(id,state,model,request_body,created_at)
      SELECT ?,'queued',?,?,? WHERE changes()=1 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
      AND EXISTS(SELECT 1 FROM hud_hosted_chat_jobs p JOIN hud_hosted_chat_alternates a ON a.parent_job_id=p.id
       JOIN hud_hosted_chat_access s ON s.job_id=p.id JOIN hud_hosted_chat_mailboxes m ON m.job_id=p.id
       WHERE p.id=? AND p.state='failed' AND p.error='chat_rate_limited' AND p.finished_at=? AND a.child_job_id=? AND a.alternate_model=? AND m.delivered_at IS NULL)
      AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state WHERE provider=?)
      AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_holds WHERE route=? AND cooldown_until>?)
      AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections WHERE route=? AND cooldown_until>?)
      AND (SELECT COUNT(*) FROM hud_hosted_chat_jobs WHERE state IN ('queued','running'))<?
      AND (SELECT COUNT(*) FROM hud_hosted_chat_jobs WHERE created_at>=?)<12`,a.child_job_id,request.model,JSON.stringify(request),now,j.id,now,a.child_job_id,request.model,request.model.split('/')[0],request.model,now,request.model,now,MAX_QUEUE,now-60000));
     statements.push(sql(db,`INSERT INTO hud_hosted_chat_access(job_id,session_sha256) SELECT ?,session_sha256 FROM hud_hosted_chat_access WHERE job_id=? AND changes()=1`,a.child_job_id,j.id));
     statements.push(sql(db,`INSERT INTO hud_hosted_chat_mailboxes(job_id) SELECT ? WHERE changes()=1`,a.child_job_id));
    }
   }
  }
 }
 // Record a model-selected permitted action atomically with the actual
 // positive-token zero-cost chat decision, never from an unverified answer.
 const action=b.state==='complete'&&!vision?parseHostedAction(b.output,await actionTicket(j.id)):null;
 if(action){
  const original=action.kind==='assign_task'?originalArtifactDecision(j.request_body):null;
  statements.push(sql(db,`INSERT OR IGNORE INTO hud_hosted_chat_actions(job_id,output_sha256,kind,state,created_at,result_json)
 SELECT id,output_sha256,?,'pending',?,? FROM hud_hosted_chat_jobs WHERE id=? AND state='complete' AND output_sha256=?`,action.kind,now,original?JSON.stringify(original):null,j.id,await digest(b.output)));
 }
 const malformed=b.state==='complete'&&!vision&&!action?internalActionKind(b.output):null;
 if(malformed)statements.push(sql(db,`INSERT OR IGNORE INTO hud_hosted_chat_actions(job_id,output_sha256,kind,state,created_at,finished_at,result_json)
 SELECT id,output_sha256,?,'failed',?,?,? FROM hud_hosted_chat_jobs WHERE id=? AND state='complete' AND output_sha256=?`,malformed,now,now,JSON.stringify({text:ACTION_NOT_EXECUTED}),j.id,await digest(b.output)));
 const result=await db.batch(statements),accepted=result[0]?.meta?.changes===1&&(b.provider!=='bazaarlink'||b.state!=='complete'||result[1]?.meta?.changes===1)&&(!vision||b.state!=='complete'||result[1]?.meta?.changes===1);
 if(accepted&&b.state==='complete')await recordHostedChatUsage(db,now,b);
 await recordHostedChatTransition(db,now,accepted?(b.state==='complete'?'result_complete':'result_failed'):'result_unconfirmed');
 return accepted?ret(200,{accepted:true,...(action?{action_pending:true}:{})}):ret(409,{error:'chat_lease_changed'});
}
export async function statusHostedChat(db,id,now,session){
 if(!HASH.test(session||''))return ret(403,{error:'chat_session_required'});
 if(!ID.test(id))return ret(400,{error:'invalid_job_id'});
 // Polling is frequent. Read the exact session-bound row first, without
 // global maintenance writes. Scheduled/claim/intake cleanup still runs.
 const read=()=>sql(db,'SELECT state,model,provider,actual_model,output,output_sha256,tokens_input,tokens_output,cost_usd,request_id,error,created_at,started_at,authorized_at,lease_expires_at,finished_at,EXISTS(SELECT 1 FROM hud_hosted_chat_mailboxes m WHERE m.job_id=hud_hosted_chat_jobs.id AND m.delivered_at IS NULL) AS mailbox_pending,EXISTS(SELECT 1 FROM hud_hosted_chat_alternates a JOIN hud_hosted_chat_jobs c ON c.id=a.child_job_id WHERE a.parent_job_id=hud_hosted_chat_jobs.id) AS has_alternate,EXISTS(SELECT 1 FROM hud_hosted_chat_vision_receipts v WHERE v.job_id=hud_hosted_chat_jobs.id) AS has_vision FROM hud_hosted_chat_jobs WHERE id=? AND EXISTS(SELECT 1 FROM hud_hosted_chat_access WHERE job_id=? AND session_sha256=?)',id,id,session).first();
 let j=await read();if(!j)return ret(404,{error:'job_not_found'});
 if((j.state==='queued'&&j.created_at<now-TTL)||(j.state==='running'&&Number.isSafeInteger(j.lease_expires_at)&&j.lease_expires_at<now)){
  // An authorization or completion may race this read. Only expire the
  // requested job if its durable state and current deadline still match.
  await sql(db,`UPDATE hud_hosted_chat_jobs SET state='failed',error='relay_timeout',request_body=NULL,finished_at=?
   WHERE id=? AND EXISTS(SELECT 1 FROM hud_hosted_chat_access WHERE job_id=? AND session_sha256=?)
   AND ((state='queued' AND created_at<?) OR (state='running' AND lease_expires_at<?))`,now,id,id,session,now-TTL,now).run();
  j=await read();if(!j)return ret(404,{error:'job_not_found'});
 }
 if(Number.isSafeInteger(j.finished_at)&&j.finished_at<now-((j.state==='complete'||j.has_alternate===1)&&j.mailbox_pending===1?MAILBOX_RETAIN:RETAIN)){
  await db.batch([
   sql(db,`DELETE FROM hud_hosted_chat_jobs WHERE id=? AND ${receiptExpiredSql} AND EXISTS(SELECT 1 FROM hud_hosted_chat_access WHERE job_id=? AND session_sha256=?)`,id,...receiptExpiryArgs(now),id,session),
   sql(db,`DELETE FROM hud_hosted_chat_access WHERE job_id=? AND session_sha256=? AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE id=?)`,id,session,id)]);
  return ret(404,{error:'job_not_found'});
 }
 if(j.state==='failed'&&j.error==='chat_rate_limited'){
  const next=await sql(db,`SELECT a.child_job_id,a.alternate_model FROM hud_hosted_chat_alternates a JOIN hud_hosted_chat_jobs c ON c.id=a.child_job_id AND c.model=a.alternate_model
   JOIN hud_hosted_chat_access s ON s.job_id=c.id WHERE a.parent_job_id=? AND s.session_sha256=?`,id,session).first();
  if(next)return ret(200,{state:'redirected',requested_model:j.model,alternate_model:next.alternate_model,alternate_job_id:next.child_job_id,error:'chat_rate_limited'});
 }
 const completed=j.state==='complete';
 let action=null,vision=null;
 if(completed&&j.has_vision){
  const v=await sql(db,'SELECT sha256,mime_type,width,height,bytes,verified_at FROM hud_hosted_chat_vision_receipts WHERE job_id=?',id).first();
  if(!v||v.verified_at!==j.finished_at||j.model!==VISION_ROUTE||j.provider!=='gemini')return ret(409,{error:'image_receipt_unconfirmed'});
  vision={...v,route:VISION_ROUTE};
 }
 if(completed&&!vision&&internalActionKind(j.output)){
  const row=await sql(db,'SELECT kind,state,output_sha256,result_json FROM hud_hosted_chat_actions WHERE job_id=?',id).first();
  action=actionReceipt(row,id,j.output_sha256)||{job_id:id,kind:internalActionKind(j.output),state:'failed',source_sha256:j.output_sha256,result:{text:ACTION_NOT_EXECUTED}};
  if(action&&['pending','running'].includes(action.state))return ret(200,{state:'running',requested_model:j.model,action_pending:true});
  if(!action)action={job_id:id,kind:parseHostedAction(j.output,await actionTicket(id)).kind,state:'uncertain',source_sha256:j.output_sha256,result:{text:'The selected workspace action could not be confirmed.'}};
 }
 const stamps=[j.created_at,j.started_at,j.authorized_at,j.finished_at];
 const timing=completed&&stamps.every(Number.isSafeInteger)&&stamps[0]>0&&stamps.every((v,i)=>i===0||v>=stamps[i-1])&&stamps[3]<=now&&stamps[3]-stamps[0]<=TTL+LEASE
  ?{queue_ms:stamps[1]-stamps[0],preflight_ms:stamps[2]-stamps[1],response_ms:stamps[3]-stamps[2]}:null;
 return ret(200,{state:j.state,requested_model:j.model,output:completed?j.output:null,error:j.error??null,
  ...(completed?{actual_model:j.actual_model,provider:j.provider,tokens_input:j.tokens_input,tokens_output:j.tokens_output,cost_usd:j.cost_usd,request_id:j.request_id,output_sha256:j.output_sha256,model_attribution:'exact_hosted_receipt',...(action?{action_receipt:action}:{}),...(vision?{vision_receipt:vision}:{}),...(timing?{timing}:{})}:{})});
}
// A receipt ack is not an inference, cancellation, or read by another
// viewer. Require the exact verified response digest and original browser.
export async function acknowledgeHostedReply(db,id,body,now,session){
 if(!HASH.test(session||''))return ret(403,{error:'chat_session_required'});
 if(!ID.test(id)||!body||Array.isArray(body)||Object.keys(body).join(',')!=='output_sha256'||!HASH.test(body.output_sha256||''))return ret(400,{error:'invalid_reply_ack'});
 const match=()=>sql(db,`SELECT m.delivered_at FROM hud_hosted_chat_mailboxes m JOIN hud_hosted_chat_jobs j ON j.id=m.job_id
  JOIN hud_hosted_chat_access a ON a.job_id=j.id WHERE j.id=? AND a.session_sha256=? AND j.state='complete'
  AND j.output_sha256=? AND j.finished_at>=?`,id,session,body.output_sha256,now-MAILBOX_RETAIN).first();
 const row=await match();if(!row)return ret(404,{error:'job_not_found'});
 if(row.delivered_at===null)await sql(db,`UPDATE hud_hosted_chat_mailboxes SET delivered_at=?
  WHERE job_id=? AND delivered_at IS NULL AND EXISTS(SELECT 1 FROM hud_hosted_chat_jobs j JOIN hud_hosted_chat_access a ON a.job_id=j.id
  WHERE j.id=? AND a.session_sha256=? AND j.state='complete' AND j.output_sha256=? AND j.finished_at>=?)`,now,id,id,session,body.output_sha256,now-MAILBOX_RETAIN).run();
 const confirmed=await match();
 if(Number.isSafeInteger(confirmed?.delivered_at)){
  await sql(db,`UPDATE hud_hosted_chat_mailboxes SET delivered_at=COALESCE(delivered_at,?)
    WHERE job_id IN(SELECT a.parent_job_id FROM hud_hosted_chat_alternates a JOIN hud_hosted_chat_access s ON s.job_id=a.parent_job_id
    WHERE a.child_job_id=? AND s.session_sha256=?)`,now,id,session).run();
  return ret(200,{acknowledged:true,model_call_started:false});
 }
 return ret(409,{error:'reply_ack_unconfirmed'});
}
export async function cancelHostedChat(db,id,now,session){
 if(!HASH.test(session||''))return ret(403,{error:'chat_session_required'});
 if(!ID.test(id))return ret(400,{error:'invalid_job_id'});
 await expireHostedChat(db,now);
 if(!await sql(db,'SELECT job_id FROM hud_hosted_chat_access WHERE job_id=? AND session_sha256=?',id,session).first())return ret(404,{error:'job_not_found'});
 const r=await sql(db,"UPDATE hud_hosted_chat_jobs SET state='failed',error='user_cancelled',request_body=NULL,finished_at=? WHERE id=? AND state='queued' AND EXISTS(SELECT 1 FROM hud_hosted_chat_access WHERE job_id=? AND session_sha256=?)",now,id,id,session).run();
 if(r.meta?.changes===1)return ret(200,{cancelled:true,before_claim:true});
 return ret(409,{error:'request_already_claimed',cancelled:false});
}
