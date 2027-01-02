import {isPublicCampaignNativeJobId,publicCampaignNativeJobIdSql,publicRepositoryPatchJobId,publicRepositoryPatchJobIdSql} from './public-campaign-scope.mjs';
// Exact account-bound Requesty route. This is intentionally not a general
// Requesty adapter: managed model names, other models and private chat are
// never admitted. Activation requires an account attestation covering terms,
// prepaid-zero billing, no payment method or auto-top-up/BYOK, an exact
// organization allowlist and a restricted non-admin key.
// Docs: https://docs.requesty.ai/quickstart and
// https://docs.requesty.ai/api-reference/endpoint/models-list
export const REQUESTY_PROVIDER='requesty';
export const REQUESTY_MODEL='google/gemma-4-31b-it';
export const REQUESTY_ROUTE=REQUESTY_PROVIDER+'/'+REQUESTY_MODEL;
export const REQUESTY_CATALOG='https://router.requesty.ai/v1/models';
export const REQUESTY_EVIDENCE='requesty_one_exact_prepaid_zero_public_objective_v1';
export const REQUESTY_FRESH=90000;
const CONNECTION=/^[A-Za-z0-9_-]{1,128}$/,HASH=/^[a-f0-9]{64}$/,MASK=/^[^*]{8}\*{4}[^*]{4}$/,JOB=/^gc-objective-[a-f0-9]{40}$/;
const UPSTREAM_ID=/^rqsty-cmpl-[A-Za-z0-9._:-]{1,140}$/;
const goodTime=t=>Number.isSafeInteger(t)&&t>0;
const positive=n=>Number.isSafeInteger(n)&&n>0;
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const own=(x,k)=>Object.prototype.hasOwnProperty.call(x,k);
const empty=x=>x===undefined||x===null||x===''||(Array.isArray(x)&&x.length===0)||(object(x)&&Object.keys(x).length===0);
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,'0')).join('');
// Canonical objective IDs are issued only by the already public_repository
// classified, approved objective planner. At claim/authorize, also retain
// the existing objectiveAdmissionSql/standing-control/STOP checks.
export const requestyPublicJob=id=>typeof id==='string'&&(JOB.test(id)||isPublicCampaignNativeJobId(id)||publicRepositoryPatchJobId(id));
// chat_demand is an always-on catalog/heartbeat signal, not a queued chat.
// Only use a freshly confirmed empty interactive queue during the ordinary
// dispatch window. Unknown queue state, STOP or reconciliation fail closed.
export function requestyAdmissionWindow(policy){
 return policy?.enabled===true&&policy.stop_open===true&&
  policy.chat_waiting===false&&['idle','pending'].includes(policy.work_demand);
}
export function requestyStaticPolicyAllowed(p){
 return p?.route===REQUESTY_ROUTE&&p.provider===REQUESTY_PROVIDER&&p.actual_model===REQUESTY_MODEL&&
 p.workforce_only===true&&p.hard_zero_cost===true&&p.production_terms_verified===true&&p.restricted_connection===true&&
 p.no_fallback===true&&p.account_prepaid_zero_no_payment_no_byok===true;
}
// Read a masked key marker only; reject plaintext even if it resembles the
// provider's credential format. A duplicate account or any override fails.
export async function requestyConnectionBinding(rows,expected,proxy,allowDisabled=false){
 if(!Array.isArray(rows)||!CONNECTION.test(expected?.connection_id||'')||
  !HASH.test(expected?.connection_key_marker_sha256||'')||proxy?.level!=='direct'||proxy.proxy!==null)return null;
 const found=rows.filter(x=>x?.provider===REQUESTY_PROVIDER);
 if(found.length!==1)return null;
 const c=found[0],p=c.providerSpecificData;
 if(c.id!==expected.connection_id||c.authType!=='apikey'||(c.isActive!==true&&!(allowDisabled&&c.isActive===false))||!MASK.test(c.apiKey||'')||
  !object(p)||p.importFreeModelsOnly!==true||p.validationModelId!==REQUESTY_MODEL||
  c.perKeyProxyEnabled===true||p.perKeyProxyEnabled===true||
  [c.baseUrl,c.proxyUrl,c.customHeaders,c.accessToken,c.refreshToken,c.extraApiKeys,p.baseUrl,p.proxyUrl,p.customHeaders,p.extraApiKeys,p.customUserAgent,p.requestDefaults,p.customJson].some(x=>!empty(x)))return null;
 // The backend's actual management read uses this exact masked value.
 const marker=await hash(c.apiKey);
 if(marker!==expected.connection_key_marker_sha256)return null;
 return {connection_id:c.id,connection_key_marker_sha256:marker};
}
function priceFieldsZero(row,required){
 if(!object(row))return false;
 if(required&&(row.input_price!==0||row.output_price!==0))return false;
 // Fail on all explicitly declared non-zero price/cost fields, including
 // cache variants and future provider price fields. Null is not a price.
 for(const [key,value] of Object.entries(row))
  if(/(?:^|_)(?:price|cost)(?:_|$)/i.test(key)&&value!==0)return false;
 return true;
}
function exactPriceModel(m){
 if(!object(m)||m.id!==REQUESTY_MODEL||m.api!=='chat'||!priceFieldsZero(m,false)||
  m.isFree===false||m.is_free===false||m.free===false||!Array.isArray(m.pricing)||
  m.pricing.length<1||m.pricing.length>100)return false;
 // Flattened prices may be omitted for banded schedules; when supplied they
 // must agree. Every band must explicitly attest both token prices, with
 // a zero-threshold band and no missing, duplicate or non-numeric threshold.
 const seen=new Set();
 for(const band of m.pricing){
  if(!priceFieldsZero(band,true)||!Number.isSafeInteger(band.prompt_tokens_threshold)||
   band.prompt_tokens_threshold<0||seen.has(band.prompt_tokens_threshold))return false;
  seen.add(band.prompt_tokens_threshold);
 }
 return seen.has(0);
}
export function exactRequestyPriceCatalog(doc,restricted=false){
 if(doc?.object!=='list'||!Array.isArray(doc.data)||doc.data.length<1||doc.data.length>10000||
  restricted&&doc.data.length!==1)return false;
 const matches=doc.data.filter(m=>m?.id===REQUESTY_MODEL);
 return matches.length===1&&exactPriceModel(matches[0]);
}
// OmniRoute's discovery normalizer may omit free pricing fields, so this
// separately establishes *account scope* by a fresh authenticated upstream
// listing. Raw public or restricted zero pricing must ALSO be verified.
export function exactRequestyNativeDiscovery(doc,connectionId){
 if(!CONNECTION.test(connectionId||'')||doc?.provider!==REQUESTY_PROVIDER||
  doc.connectionId!==connectionId||doc.source!=='api'||doc.discoveryFailure||doc.degraded===true||
  !Array.isArray(doc.models)||doc.models.length!==1)return false;
 const m=doc.models[0];
 return m?.id===REQUESTY_MODEL&&m.isFree!==false&&m.is_free!==false&&m.free!==false&&
  m.visibility!=='hide'&&(m.source==null||m.source==='api'||m.source==='upstream')&&
  (!own(m,'pricing')||Array.isArray(m.pricing)&&m.pricing.length>0&&m.pricing.every(b=>priceFieldsZero(b,true)));
}
// Bounded recovery for read-only admission metadata. Only a transport
// interruption can retry the same read once; HTTP refusal, malformed
// response, price mismatch, mutation, and inference are never retried here.
export function requestyReadInterrupted(e){
 return ['TimeoutError','AbortError'].includes(e?.name)||(e?.name==='TypeError'&&e?.message==='fetch failed');
}
export async function requestyReadOnlyRetry(read){
 try{return await read();}
 catch(e){
  if(!requestyReadInterrupted(e))throw e;
  return read();
 }
}
export async function requestyPublicPriceEvidence(send=fetch){
 // Recover a transient read interruption on the exact public catalog only.
 // Both independent zero-price proofs remain mandatory; refusal, nonzero
 // pricing, malformed data, and all mutations still fail closed.
 try{return (await requestyReadOnlyRetry(async()=>{
  const r=await send(REQUESTY_CATALOG,{method:'GET',redirect:'manual',cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
  if(r.status!==200||r.redirected||!r.body){await r.body?.cancel().catch(()=>{});return false;}
  const parts=[],reader=r.body.getReader();let length=0;
  try{
   for(;;){const {value,done}=await reader.read();if(done)break;length+=value.byteLength;if(length>8*1024*1024)return false;parts.push(value);}
  }finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(length);let i=0;for(const p of parts){bytes.set(p,i);i+=p.length;}
  return exactRequestyPriceCatalog(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
 }))?'verified':'unconfirmed';}catch(e){return requestyReadInterrupted(e)?'transport_unavailable':'unconfirmed';}
}
export async function requestyPublicPriceVerified(send=fetch){return (await requestyPublicPriceEvidence(send))==='verified';}
// Only interrupted read-only proof receives an earlier recheck. Refusals,
// changed bindings, mutations, and uncertain inference retain normal holds.
export function requestyAdmissionRecheckDelay(stage,error){
 return (['proxy_read','public_price','account_catalog','connection_reread','key_policy','key_catalog'].includes(stage)&&requestyReadInterrupted(error))||
 (stage==='public_price'&&error?.message==='requesty_price_transport_unavailable')||
 (stage==='controller_price_proof'&&error?.message==='requesty_price_transport_unavailable')?90000:300000;
}
export function requestyProofMatches(policy,proof,now){
 return policy?.route===REQUESTY_ROUTE&&policy.provider===REQUESTY_PROVIDER&&policy.actual_model===REQUESTY_MODEL&&policy.workforce_only===true&&
 proof?.route===REQUESTY_ROUTE&&proof.evidence===REQUESTY_EVIDENCE&&proof.connection_id===policy.connection_id&&
 proof.connection_key_marker_sha256===policy.connection_key_marker_sha256&&goodTime(proof.observed_at)&&goodTime(now)&&
 proof.observed_at<=now+5000&&now-proof.observed_at<=REQUESTY_FRESH&&proof.key_id===policy.key_id&&CONNECTION.test(policy.key_id||'')&&proof.exact_account_catalog===true&&proof.raw_zero_pricing===true;
}
function positiveHeader(h,key){const v=h?.get(key);return /^[1-9][0-9]{0,10}$/.test(v||'')?Number(v):null;}
// The pinned OmniRoute OpenAI-format response preserves an explicit
// provider-reported usage.cost. A missing cost is not a zero-cost receipt;
// never accept the gateway's estimated cost alone.
export async function requestyCompletionReceipt(doc,headers,route,now){
 if(route?.route!==REQUESTY_ROUTE||route.provider!==REQUESTY_PROVIDER||route.actual_model!==REQUESTY_MODEL||
  !CONNECTION.test(route.connection_id||'')||!goodTime(now)||!headers||
  headers.get('X-OmniRoute-Provider')!==REQUESTY_PROVIDER||headers.get('X-OmniRoute-Model')!==REQUESTY_MODEL||
  headers.get('X-OmniRoute-Response-Cost')!=='0.0000000000'||
  headers.get('X-OmniRoute-Cache')!=='MISS'||headers.get('X-OmniRoute-Cache-Hit')==='true'||
  (headers.has('X-OmniRoute-Fallback-Attempts')&&headers.get('X-OmniRoute-Fallback-Attempts')!=='0'))return null;
 // The actual route is pinned with x-omniroute-connection and a restricted
 // key (the worker must verify this independently before calling).
 if(doc?.model!==REQUESTY_MODEL&&doc?.model!==REQUESTY_ROUTE||doc.object!=='chat.completion'||
  !UPSTREAM_ID.test(doc?.id||'')||
  !/^[A-Za-z0-9._:-]{1,160}$/.test(headers.get('X-OmniRoute-Request-Id')||''))return null;
 const u=doc.usage,choice=Array.isArray(doc.choices)&&doc.choices.length===1?doc.choices[0]:null;
 const i=positiveHeader(headers,'X-OmniRoute-Tokens-In'),o=positiveHeader(headers,'X-OmniRoute-Tokens-Out');
 const text=choice?.message?.content;
 if(!i||!o||!object(u)||u.cost!==0||u.prompt_tokens!==i||u.completion_tokens!==o||
  u.total_tokens!==i+o||u.estimated===true||u.is_byok===true||
  ['total_cost','cost_usd','cost_microdollars','cost_in_usd_ticks'].some(k=>own(u,k)&&u[k]!==0)||
  choice?.finish_reason!=='stop'||choice.message?.role!=='assistant'||choice.message?.tool_calls?.length||
  typeof text!=='string'||!text.trim()||text.length>12000)return null;
 const receipt_sha256=await hash(doc.id);
 return {state:'complete',provider:REQUESTY_PROVIDER,requested_model:REQUESTY_ROUTE,actual_model:REQUESTY_MODEL,
  tokens_input:i,tokens_output:o,cost_usd:0,request_id:'requesty-'+receipt_sha256,output:text,
  requesty_receipt:{receipt_sha256,observed_at:now,tokens_input:i,tokens_output:o,cost_usd:0,connection_id:route.connection_id}};
}
export function validRequestyResult(body,jobId,connectionId,authorizedAt,now){
 if(body?.provider!==REQUESTY_PROVIDER)return body!=null&&!own(body,'requesty_receipt');
 const r=body.requesty_receipt;
 return requestyPublicJob(jobId)&&CONNECTION.test(connectionId||'')&&body.requested_model===REQUESTY_ROUTE&&
  body.actual_model===REQUESTY_MODEL&&r&&Object.keys(r).sort().join(',')==='connection_id,cost_usd,observed_at,receipt_sha256,tokens_input,tokens_output'&&
  r.connection_id===connectionId&&HASH.test(r.receipt_sha256||'')&&body.request_id==='requesty-'+r.receipt_sha256&&
  r.cost_usd===0&&body.cost_usd===0&&positive(r.tokens_input)&&positive(r.tokens_output)&&
  r.tokens_input===body.tokens_input&&r.tokens_output===body.tokens_output&&goodTime(authorizedAt)&&goodTime(now)&&goodTime(r.observed_at)&&
  r.observed_at>=authorizedAt-5000&&r.observed_at<=now+5000&&now-r.observed_at<=REQUESTY_FRESH;
}
// Existing usage ledger request_id has a UNIQUE constraint. Atomically
// reject replayed upstream digest before attempting the result UPDATE.
export const requestyReceiptUnusedSql='AND (?=0 OR NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage WHERE request_id=?))';
export const requestyReceiptUnusedArgs=b=>[b.provider===REQUESTY_PROVIDER?1:0,b.request_id||''];

// Existing protected Worker/VPS private RPC lifecycle. No route is exposed
// until a fresh exact authenticated listing, independent raw free price check
// and existing restricted OmniRoute key readback have all succeeded.
const ret=(status,body)=>({status,body});
export function requestyConfigured(env){
 return env?.ROVOR_REQUESTY_FREE_ENABLED==='1'&&
  env.ROVOR_REQUESTY_ACCOUNT_ATTESTATION===REQUESTY_EVIDENCE&&
  CONNECTION.test(env.ROVOR_REQUESTY_CONNECTION_ID||'')&&HASH.test(env.ROVOR_REQUESTY_BINDING_SHA256||'');
}
export function requestyCandidate(env){
 return requestyConfigured(env)?{route:REQUESTY_ROUTE,provider:REQUESTY_PROVIDER,actual_model:REQUESTY_MODEL,
  connection_id:env.ROVOR_REQUESTY_CONNECTION_ID,connection_key_marker_sha256:env.ROVOR_REQUESTY_BINDING_SHA256,
  workforce_only:true,evidence:REQUESTY_EVIDENCE}:null;
}
const exact=(env,b)=>{const c=requestyCandidate(env);return c&&b?.route===c.route&&b.connection_id===c.connection_id&&
 b.connection_key_marker_sha256===c.connection_key_marker_sha256;};
const boundRoute=(env,at)=>({...requestyCandidate(env),verified_at:at});
export async function prepareRequesty(env,b,now,send=fetch){
 if(!exact(env,b)||b.evidence!==REQUESTY_EVIDENCE||b.connection_enabled!==true||
  b.exact_account_catalog!==true||b.inference_sent!==false||!goodTime(b.observed_at)||
  b.observed_at>now+5000||now-b.observed_at>REQUESTY_FRESH)return ret(400,{error:'requesty_binding_invalid'});
 try{
  const price=await requestyPublicPriceEvidence(send);
  if(price!=='verified'){await revokeRequesty(env,b);return price==='transport_unavailable'?ret(503,{error:'requesty_price_transport_unavailable'}):ret(409,{error:'requesty_exact_zero_price_unconfirmed'});}
  const at=Math.min(now,b.observed_at);
  const r=await env.DB.prepare('INSERT INTO hud_hosted_requesty_binding(id,connection_id,marker,verified_at) VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET verified_at=excluded.verified_at,activated_at=NULL,key_id=NULL WHERE connection_id=excluded.connection_id AND marker=excluded.marker AND verified_at<=excluded.verified_at')
   .bind(b.connection_id,b.connection_key_marker_sha256,at).run();
  return r.meta?.changes===1?ret(200,{route:boundRoute(env,at),inference_sent:false,raw_zero_pricing:true}):ret(409,{error:'requesty_binding_changed'});
 }catch{await revokeRequesty(env,b);return ret(503,{error:'requesty_proof_unavailable'});}
}
export async function activateRequesty(env,b,now){
 if(!exact(env,b)||b.restricted_key_verified!==true||!CONNECTION.test(b.key_id||'')||!goodTime(b.verified_at))return ret(400,{error:'requesty_restricted_key_required'});
 try{
  const r=await env.DB.prepare("UPDATE hud_hosted_requesty_binding SET activated_at=COALESCE(activated_at,?),key_id=? WHERE id=1 AND connection_id=? AND marker=? AND verified_at=? AND verified_at BETWEEN ? AND ? AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1 AND NOT EXISTS(SELECT 1 FROM hud_hosted_requesty_pause WHERE provider='requesty')")
   .bind(now,b.key_id,b.connection_id,b.connection_key_marker_sha256,b.verified_at,now-REQUESTY_FRESH,now).run();
  return r.meta?.changes===1?ret(200,{activated:true,stop_unchanged:true,inference_sent:false}):ret(409,{error:'requesty_activation_unconfirmed'});
 }catch{return ret(503,{error:'requesty_activation_unavailable'});}
}
export async function revokeRequesty(env,b){
 if(!exact(env,b))return ret(400,{error:'requesty_binding_changed'});
 try{
  await env.DB.prepare('UPDATE hud_hosted_requesty_binding SET verified_at=0,activated_at=NULL,key_id=NULL WHERE connection_id=? AND marker=?')
   .bind(b.connection_id,b.connection_key_marker_sha256).run();
  return ret(200,{revoked:true,stop_unchanged:true,inference_sent:false});
 }catch{return ret(503,{error:'requesty_revoke_unavailable'});}
}
export async function requestyPolicy(env,now){
 if(!requestyConfigured(env))return [];
 let r;try{r=await env.DB.prepare('SELECT * FROM hud_hosted_requesty_binding WHERE id=1').first();}catch{return [];}
 return r?.connection_id===env.ROVOR_REQUESTY_CONNECTION_ID&&r.marker===env.ROVOR_REQUESTY_BINDING_SHA256&&
  CONNECTION.test(r.key_id||'')&&goodTime(r.activated_at)&&goodTime(r.verified_at)&&r.verified_at<=now&&now-r.verified_at<=REQUESTY_FRESH?
  [{...boundRoute(env,r.verified_at),key_id:r.key_id}]:[];
}
export const requestyAuthorizeSqlFor=id=>`AND (?=0 OR (((${id} GLOB 'gc-objective-*' AND length(${id})=53) OR ${publicCampaignNativeJobIdSql(id)} OR ${publicRepositoryPatchJobIdSql(id)}) AND EXISTS(SELECT 1 FROM hud_hosted_requesty_binding b WHERE b.id=1 AND b.connection_id=? AND b.marker=? AND b.verified_at=? AND b.verified_at BETWEEN ? AND ? AND b.activated_at>0 AND b.key_id=?) AND NOT EXISTS(SELECT 1 FROM hud_hosted_requesty_pause WHERE provider='requesty')))`;
export const requestyAuthorizeSql=requestyAuthorizeSqlFor('job_id');
export const requestyAuthorizeArgs=(p,now)=>[p.route===REQUESTY_ROUTE?1:0,p.connection_id,p.connection_key_marker_sha256||'',p.verified_at||0,now-REQUESTY_FRESH,now,p.key_id||''];
