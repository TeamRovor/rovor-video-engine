import {isPublicCampaignNativeJobId,publicCampaignNativeJobIdSql,publicRepositoryPatchJobId,publicRepositoryPatchJobIdSql} from './public-campaign-scope.mjs';
// Kilo's anonymous API permits only free models. A native custom-json node
// has no credentials, pins one exact request template and wraps the entire
// upstream JSON because OmniRoute's custom JSON executor doesn't map usage.
// Only canonical public objective jobs can use this route; never Ask ROVOR.
export const KILO_PROVIDER='kilo',KILO_MODEL='prime-intellect/intellect-4:free',KILO_ROUTE=KILO_PROVIDER+'/'+KILO_MODEL;
export const KILO_ENDPOINT='https://ai-gateway.kilo.ai/api/v1/chat/completions',KILO_CATALOG='https://ai-gateway.kilo.ai/api/v1/models';
export const KILO_EVIDENCE='kilo_anonymous_exact_free_public_objective_v1',KILO_FRESH=90000;
const ID=/^[A-Za-z0-9_-]{1,128}$/,HASH=/^[a-f0-9]{64}$/,OBJECTIVE=/^gc-objective-[a-f0-9]{40}$/;
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
const validTime=n=>Number.isSafeInteger(n)&&n>0;
export const kiloPublicJob=id=>typeof id==='string'&&(OBJECTIVE.test(id)||isPublicCampaignNativeJobId(id)||publicRepositoryPatchJobId(id));
export const kiloConfigured=env=>env?.ROVOR_KILO_FREE_ENABLED==='1'&&ID.test(env.ROVOR_KILO_CONNECTION_ID||'')&&HASH.test(env.ROVOR_KILO_BINDING_SHA256||'');
const template={model:KILO_MODEL,messages:'{{messages}}',stream:false,max_tokens:1800};
const zero=v=>(typeof v==='number'||typeof v==='string')&&/^0(?:\.0+)?$/.test(String(v));
function exactTemplate(c){const t=c?.requestTemplate;return c?.method==='POST'&&c.authType==='none'&&c.responsePath==='$'&&
 t&&Object.keys(t).sort().join(',')==='max_tokens,messages,model,stream'&&Object.entries(template).every(([k,v])=>t[k]===v)&&
 Object.keys(c).every(k=>['method','authType','authHeader','requestTemplate','responsePath'].includes(k));}
export async function kiloConnectionBinding(connections,connectionId=null){
 if(!Array.isArray(connections))return null;
 const candidates=connections.filter(c=>c?.provider?.startsWith('openai-compatible-custom-json-')&&c.providerSpecificData?.baseUrl===KILO_ENDPOINT);
 if(candidates.length!==1)return null;const c=candidates[0],p=c.providerSpecificData;
 if(!ID.test(c.id||'')||(connectionId&&c.id!==connectionId)||c.isActive!==true||c.apiKey||c.accessToken||c.refreshToken||
 p.baseUrl!==KILO_ENDPOINT||!exactTemplate(p.customJson)||p.customHeaders&&Object.keys(p.customHeaders).length)return null;
 return {connection_id:c.id,native_provider:c.provider,connection_key_marker_sha256:await hash([c.provider,c.id,KILO_ROUTE,KILO_ENDPOINT].join('\n'))};
}
export function exactKiloCatalog(doc){
 const rows=doc?.data;
 if(!Array.isArray(rows))return false;const matches=rows.filter(m=>m?.id===KILO_MODEL);
 if(matches.length!==1)return false;const m=matches[0],p=m.pricing;
 return m.isFree===true&&m.expiration_date===null&&Array.isArray(m.inference_provider_ids)&&m.inference_provider_ids.length===1&&m.inference_provider_ids[0]==='primeintellect'&&
 p&&zero(p.prompt)&&zero(p.completion)&&Object.values(p).every(zero);
}
async function price(send){
 const r=await send(KILO_CATALOG,{method:'GET',redirect:'manual',cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(8000)});
 if(r.status!==200||r.redirected||!r.body){await r.body?.cancel().catch(()=>{});return false;}
 let size=0;const chunks=[],reader=r.body.getReader();try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4*1024*1024)return false;chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});}const bytes=new Uint8Array(size);let i=0;for(const c of chunks){bytes.set(c,i);i+=c.length;}
 return exactKiloCatalog(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
}
const ret=(status,body)=>({status,body});
const exact=(env,b)=>kiloConfigured(env)&&b?.route===KILO_ROUTE&&b.connection_id===env.ROVOR_KILO_CONNECTION_ID&&b.connection_key_marker_sha256===env.ROVOR_KILO_BINDING_SHA256;
const route=r=>({route:KILO_ROUTE,provider:KILO_PROVIDER,actual_model:KILO_MODEL,connection_id:r.connection_id,connection_key_marker_sha256:r.marker,verified_at:r.verified_at,evidence:KILO_EVIDENCE,workforce_only:true});
export async function prepareKilo(env,b,now,send=fetch){
 if(!exact(env,b)||b.evidence!==KILO_EVIDENCE||b.connection_enabled!==true||b.inference_sent!==false||!validTime(b.observed_at)||b.observed_at>now+5000||now-b.observed_at>KILO_FRESH)return ret(400,{error:'kilo_binding_invalid'});
 try{
  if(!await price(send)){await revokeKilo(env,b);return ret(409,{error:'kilo_free_price_unconfirmed'});}
  const at=Math.min(now,b.observed_at);
  const result=await env.DB.prepare(`INSERT INTO hud_hosted_kilo_binding(id,connection_id,marker,verified_at) VALUES(1,?,?,?)
   ON CONFLICT(id) DO UPDATE SET verified_at=excluded.verified_at WHERE connection_id=excluded.connection_id AND marker=excluded.marker AND verified_at<=excluded.verified_at`).bind(b.connection_id,b.connection_key_marker_sha256,at).run();
  return result.meta?.changes===1?ret(200,{route:route({connection_id:b.connection_id,marker:b.connection_key_marker_sha256,verified_at:at}),inference_sent:false}):ret(409,{error:'kilo_binding_changed'});
 }catch{await revokeKilo(env,b);return ret(503,{error:'kilo_proof_unavailable'});}
}
export async function activateKilo(env,b,now){
 if(!exact(env,b)||b.restricted_key_verified!==true||!ID.test(b.key_id||'')||!validTime(b.verified_at))return ret(400,{error:'kilo_restricted_key_required'});
 try{const r=await env.DB.prepare(`UPDATE hud_hosted_kilo_binding SET activated_at=COALESCE(activated_at,?),key_id=?
  WHERE id=1 AND connection_id=? AND marker=? AND verified_at=? AND verified_at BETWEEN ? AND ?
  AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1 AND NOT EXISTS(SELECT 1 FROM hud_hosted_kilo_pause WHERE provider='kilo')`).bind(now,b.key_id,b.connection_id,b.connection_key_marker_sha256,b.verified_at,now-KILO_FRESH,now).run();
  return r.meta?.changes===1?ret(200,{activated:true,stop_unchanged:true,inference_sent:false}):ret(409,{error:'kilo_activation_unconfirmed'});}catch{return ret(503,{error:'kilo_activation_unavailable'});}
}
export async function revokeKilo(env,b){
 if(!exact(env,b))return ret(400,{error:'kilo_binding_changed'});
 try{await env.DB.prepare('UPDATE hud_hosted_kilo_binding SET verified_at=0,activated_at=NULL,key_id=NULL WHERE connection_id=? AND marker=?').bind(b.connection_id,b.connection_key_marker_sha256).run();return ret(200,{revoked:true,stop_unchanged:true,inference_sent:false});}catch{return ret(503,{error:'kilo_revoke_unavailable'});}
}
export async function kiloPolicy(env,now){
 if(!kiloConfigured(env))return [];
 const r=await env.DB.prepare('SELECT * FROM hud_hosted_kilo_binding WHERE id=1').first();
 return r?.connection_id===env.ROVOR_KILO_CONNECTION_ID&&r.marker===env.ROVOR_KILO_BINDING_SHA256&&ID.test(r.key_id||'')&&validTime(r.activated_at)&&validTime(r.verified_at)&&r.verified_at<=now&&now-r.verified_at<=KILO_FRESH?[route(r)]:[];
}
export const kiloAuthorizeSqlFor=id=>`AND (?=0 OR ((${id} LIKE 'gc-objective-%' OR ${publicCampaignNativeJobIdSql(id)} OR ${publicRepositoryPatchJobIdSql(id)}) AND EXISTS(SELECT 1 FROM hud_hosted_kilo_binding b
 WHERE b.id=1 AND b.connection_id=? AND b.marker=? AND b.verified_at=? AND b.verified_at BETWEEN ? AND ? AND b.activated_at>0 AND b.key_id IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_kilo_pause WHERE provider='kilo')))`;
export const kiloAuthorizeSql=kiloAuthorizeSqlFor('job_id');
export const kiloAuthorizeArgs=(p,now)=>[p.route===KILO_ROUTE?1:0,p.connection_id,p.connection_key_marker_sha256||'',p.verified_at||0,now-KILO_FRESH,now];
// Diagnostic codes only: no content, provider-supplied identifiers, usage
// amounts or credentials enter logs. Admission is unchanged.
function parseKiloReceipt(outer){
 const c=outer?.choices;if(!Array.isArray(c)||c.length!==1||typeof c[0]?.message?.content!=='string'||c[0].message.content.length>256000)return {problem:'wrapper'};
 let d;try{d=JSON.parse(c[0].message.content);}catch{return {problem:'wrapper_json'};}
 const u=d?.usage,x=d?.choices;
 if(!d||typeof d.id!=='string'||!/^[A-Za-z0-9._:-]{1,160}$/.test(d.id))return {problem:'request_identity'};
 if(![KILO_MODEL,KILO_MODEL.slice(0,-5)].includes(d.model)||d.provider!=null&&d.provider!=='primeintellect')return {problem:'exact_model_provider'};
 if(!Array.isArray(x)||x.length!==1||x[0]?.finish_reason!=='stop')return {problem:'completion_state'};
 if(typeof x[0]?.message?.content!=='string'||!x[0].message.content.trim()||x[0].message.content.length>12000)return {problem:'content_bounds'};
 if(!Number.isSafeInteger(u?.prompt_tokens)||u.prompt_tokens<=0||!Number.isSafeInteger(u?.completion_tokens)||u.completion_tokens<=0||u.completion_tokens>1800)return {problem:'token_meter'};
 if(!['cost','cost_usd','cost_microdollars','total_cost'].every(k=>!Object.hasOwn(u,k)||zero(u[k]))||u.is_byok===true)return {problem:'zero_cost'};
 return {d,u,x};
}
export const kiloCompletionReceiptProblem=outer=>parseKiloReceipt(outer).problem??null;
export async function kiloCompletionReceipt(outer,now){
 // The outer OmniRoute wrapper's synthetic usage is not provider evidence.
 const {problem,d,u,x}=parseKiloReceipt(outer);if(problem)return null;
 // Exact anonymous model requests cannot bill; the current catalog proof is
 // revalidated at authorization. Preserve upstream positive usage, not an
 // estimate, and reject every observed nonzero cost or unexpected model.
 const digest=await hash(d.id);
 return {state:'complete',provider:KILO_PROVIDER,requested_model:KILO_ROUTE,actual_model:KILO_MODEL,tokens_input:u.prompt_tokens,tokens_output:u.completion_tokens,cost_usd:0,
 request_id:'kilo-'+digest,output:x[0].message.content,kilo_receipt:{receipt_sha256:digest,observed_at:now,tokens_input:u.prompt_tokens,tokens_output:u.completion_tokens,cost_usd:0}};
}
export function validKiloResult(body,jobId,authorizedAt,now){
 if(body.provider!==KILO_PROVIDER)return !Object.hasOwn(body,'kilo_receipt');
 const r=body.kilo_receipt;
 return kiloPublicJob(jobId)&&body.requested_model===KILO_ROUTE&&r&&Object.keys(r).sort().join(',')==='cost_usd,observed_at,receipt_sha256,tokens_input,tokens_output'&&HASH.test(r.receipt_sha256||'')&&body.request_id==='kilo-'+r.receipt_sha256&&r.cost_usd===0&&r.tokens_input===body.tokens_input&&r.tokens_output===body.tokens_output&&validTime(r.observed_at)&&r.observed_at>=authorizedAt-5000&&r.observed_at<=now+5000&&now-r.observed_at<=KILO_FRESH;
}
export const kiloReceiptUnusedSql='AND (?=0 OR NOT EXISTS(SELECT 1 FROM hud_hosted_kilo_receipts WHERE receipt_sha256=?))';
export const kiloReceiptUnusedArgs=b=>[b.provider===KILO_PROVIDER?1:0,b.kilo_receipt?.receipt_sha256||''];
