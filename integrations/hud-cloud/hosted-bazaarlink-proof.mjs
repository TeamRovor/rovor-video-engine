// Read-only candidate proof for the already approved BazaarLink Free key.
// This module has no inference, route activation, credential export or
// native configuration mutation. Do not admit a route from this alone.
// Provider docs: https://bazaarlink.ai/en/docs#free-models
// API reference: https://bazaarlink.ai/en/docs/api
// Pinned upstream OmniRoute release/v3.8.55 a4bb92e... chatCore merges
// model-level extra headers and connection customHeaders into final outbound
// request; exact running image and native model/config still need proof.
export const BAZAAR_PROVIDER='bazaarlink';
export const BAZAAR_MODEL='qwen/qwen3.7-flash:free';
export const BAZAAR_ROUTE=BAZAAR_PROVIDER+'/'+BAZAAR_MODEL;
const ORIGIN='https://api.bazaarlink.ai/v1';
const keyShape=k=>typeof k==='string'&&/^sk-bl-[A-Za-z0-9_-]{20,180}$/.test(k);
const zero=v=>v===0||typeof v==='string'&&/^0(?:\.0+)?$/.test(v);
const cap=v=>v===0.01||typeof v==='string'&&/^0\.010*$/.test(v);
const count=v=>Number.isSafeInteger(v)&&v>=0;
const digest=async(s)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('');
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const empty=v=>v===undefined||v===null||record(v)&&Object.keys(v).length===0;
const headerFalse=(headers,required=true)=>{
 if(headers==null)return !required;
 if(!record(headers))return false;
 const entries=Object.entries(headers).filter(([k])=>k.trim().toLowerCase()==='x-free-fallback');
 return entries.length===0?!required&&Object.keys(headers).length===0:entries.length===1&&Object.keys(headers).length===1&&entries[0][1]==='false';
};
function protocolHeadersSafe(row){
 const config=row?.compatByProtocol;if(config==null)return true;
 return record(config)&&Object.values(config).every(v=>record(v)&&headerFalse(v.upstreamHeaders,false)&&empty(v.requestDefaults));
}
export function exactBazaarNativeBinding({key,connections,models}){
 if(!keyShape(key)||!Array.isArray(connections)||!Array.isArray(models?.models)||!Array.isArray(models?.modelCompatOverrides))return null;
 const rows=connections.filter(x=>x?.provider===BAZAAR_PROVIDER);
 if(rows.length!==1)return null;
 const c=rows[0],p=c.providerSpecificData;
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(c.id||'')||c.authType!=='apikey'||c.apiKey!==key.slice(0,8)+'****'+key.slice(-4)||
  !record(p)||c.perKeyProxyEnabled===true||c.proxyUrl!=null&&c.proxyUrl!==''||!empty(p.requestDefaults)||!headerFalse(p.customHeaders)||p.extraApiKeys!=null&&(!Array.isArray(p.extraApiKeys)||p.extraApiKeys.length!==0)||
  p.baseUrl!=null&&!['https://bazaarlink.ai/api/v1','https://api.bazaarlink.ai/v1','https://bazaarlink.ai/api/v1/chat/completions','https://api.bazaarlink.ai/v1/chat/completions'].includes(p.baseUrl))return null;
 // Require the bare exact custom alias and model-level header as independent
 // protection against connection setting drift. No alternate or auto model.
 const aliases=new Set([BAZAAR_MODEL,'bzl/'+BAZAAR_MODEL,BAZAAR_ROUTE]);
 const exact=models.models.filter(x=>aliases.has(x?.id));
 if(exact.length!==1||exact[0].id!==BAZAAR_MODEL||exact[0].isFree!==true||exact[0].isHidden===true||!headerFalse(exact[0].upstreamHeaders)||!protocolHeadersSafe(exact[0])||!empty(exact[0].requestDefaults))return null;
 if(models.modelCompatOverrides.filter(x=>aliases.has(x?.id)).some(x=>!headerFalse(x.upstreamHeaders,false)||!protocolHeadersSafe(x)||!empty(x.requestDefaults)))return null;
 return {connection_id:c.id,mask:c.apiKey,enabled:c.isActive===true};
}
export function exactBazaarAccount(credits,info,expectedLabel){
 const c=credits?.data,k=info?.data;
 if(!record(c)||!record(k)||!zero(c.total_credits)||!zero(c.total_usage)||typeof expectedLabel!=='string'||!expectedLabel.trim()||expectedLabel.length>120||k.label!==expectedLabel||
    k.is_free_tier!==true||k.is_management_key!==false||k.is_provisioning_key!==false||
    !cap(k.limit)||!cap(k.limit_remaining)||!['monthly','month'].includes(k.limit_reset)||
    ![k.usage,k.usage_daily,k.usage_weekly,k.usage_monthly].every(zero)||!count(k.requests_daily))return false;
 return true;
}
export function exactBazaarPublicPrice(doc){
 if(!Array.isArray(doc?.data)||doc.data.length>20000)return false;
 const r=doc.data.filter(x=>x?.id===BAZAAR_MODEL);
 return r.length===1&&record(r[0].pricing)&&zero(r[0].pricing.prompt)&&zero(r[0].pricing.completion)&&Object.values(r[0].pricing).every(zero)&&Array.isArray(r[0].architecture?.output_modalities)&&r[0].architecture.output_modalities.includes('text');
}
async function boundedRead(send,path,key,max){
 const r=await send(ORIGIN+path,{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(8000),headers:{Accept:'application/json',...(key?{Authorization:'Bearer '+key}:{})}});
 if(r.status!==200||r.redirected||!r.body){await r.body?.cancel().catch(()=>{});throw Error('read_unavailable');}
 const reader=r.body.getReader(),chunks=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max)throw Error('oversized');chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export async function bazaarReadOnlyProof({key,expectedLabel,connections,models,send=fetch,clock=Date.now}={}){
 const native=exactBazaarNativeBinding({key,connections,models});
 if(!native)return {state:'native_binding_unconfirmed',inference_sent:false};
 try{
  const [credits,info,catalog]=await Promise.all([boundedRead(send,'/credits',key,8192),boundedRead(send,'/key',key,8192),boundedRead(send,'/models',null,2*1024*1024)]);
  if(!exactBazaarAccount(credits,info,expectedLabel))return {state:'zero_balance_or_key_limit_unconfirmed',inference_sent:false};
  if(!exactBazaarPublicPrice(catalog))return {state:'exact_free_model_unconfirmed',inference_sent:false};
  const at=clock();if(!Number.isSafeInteger(at)||at<=0)return {state:'clock_unconfirmed',inference_sent:false};
  return {state:'candidate_proof_verified',inference_sent:false,route:BAZAAR_ROUTE,provider:BAZAAR_PROVIDER,actual_model:BAZAAR_MODEL,connection_id:native.connection_id,connection_key_marker_sha256:await digest(native.mask),observed_at:at,connection_enabled:native.enabled};
 }catch{return {state:'read_only_proof_unavailable',inference_sent:false};}
}

// The gateway's estimated cost is not the provider bill. Match the exact
// completed opaque generation ID at BazaarLink. A missing/changed receipt
// is never retried as an inference.
// Reserve the entire lookup window inside the already-authorized inference
// budget. Official BazaarLink docs say generation stats may lag completion
// by a few seconds. Poll only the same exact ID on a definitive 404; no
// alternate identifier, no account aggregate, no second inference request.
// Dec 27 production account readback: the exact successful free generation
// returned HTTP 404 during the old 9s lookup, but the same authenticated
// generation subsequently settled at HTTP 200. The returned provider label
// was the exact upstream host below, contrary to the documented fixed value.
// Reserve this bounded read-only window within the existing lease; never
// retry inference, infer a receipt from aggregate usage, or change cost gates.
export const BAZAAR_RECEIPT_LOOKUP_MS=24000;
const BAZAAR_RECEIPT_MAX_LOOKUP_MS=60000;
// Reuse otherwise-unused time within the existing execute budget. The initial
// inference still reserves the original 24s; settlement never extends a lease.
export function bazaarReceiptBudget(totalMs,elapsedMs){
 if(!Number.isFinite(totalMs)||!Number.isFinite(elapsedMs)||totalMs<1||elapsedMs<0)return 0;
 return Math.max(0,Math.min(BAZAAR_RECEIPT_MAX_LOOKUP_MS,Math.floor(totalMs-elapsedMs)));
}
const BAZAAR_RECEIPT_DELAYS=[500,1200,2400,4000,6000,6000,...Array(7).fill(5000)];
// Production account's settled December 27 paid-free logs show the exact
// same restricted key/model served in both US and Europe. No generic host
// wildcard. The receipt ID, exact model, tokens, time and cost remain mandatory.
// Dec 30: two completed requests under the same restricted key independently
// settled at /v1/generation with the exact Qwen free model and cost=0 (319/182
// Hong Kong; 1521/43 Singapore). Accept only these exact additional labels.
const BAZAAR_RECEIPT_PROVIDERS=new Set([BAZAAR_PROVIDER,'Alibaba Cloud (United States)','Alibaba Cloud (Europe)','Alibaba Cloud (Hong Kong)','Alibaba Cloud (Singapore)']);
export async function bazaarReceiptEvidence({key,receiptId,input,output,startedAt,clock=Date.now,send=fetch,wait=ms=>new Promise(r=>setTimeout(r,ms)),monotonic=()=>performance.now(),lookupMs=BAZAAR_RECEIPT_LOOKUP_MS,diagnostic=()=>{}}={}){
 const reject=reason=>{try{diagnostic(reason);}catch{}return null;};
 if(!keyShape(key))return reject('bazaar_receipt_key_invalid');
 if(typeof receiptId!=='string'||! /^[A-Za-z0-9._:-]{6,128}$/.test(receiptId))return reject('bazaar_receipt_id_invalid');
 if(!Number.isSafeInteger(input)||input<1||!Number.isSafeInteger(output)||output<1||!Number.isSafeInteger(startedAt)||startedAt<1)return reject('bazaar_receipt_parameters_invalid');
 const window=bazaarReceiptBudget(lookupMs,0);
 if(window<1)return reject('bazaar_generation_lookup_timeout');
 const url=ORIGIN+'/generation?id='+encodeURIComponent(receiptId),deadline=monotonic()+window;
 for(let attempt=0;attempt<=BAZAAR_RECEIPT_DELAYS.length;attempt++)try{
  const remaining=Math.floor(deadline-monotonic());
  if(remaining<1)return reject('bazaar_generation_lookup_timeout');
  const r=await send(url,{method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(Math.min(2500,remaining)),headers:{Accept:'application/json',Authorization:'Bearer '+key}});
  if(r.redirected){await r.body?.cancel().catch(()=>{});return reject('bazaar_generation_redirected');}
  if(r.status===404){
   await r.body?.cancel().catch(()=>{});
   const delay=BAZAAR_RECEIPT_DELAYS[attempt];
   if(delay===undefined||deadline-monotonic()<=delay)return reject('bazaar_generation_http_404');
   await wait(delay);continue;
  }
  if(r.status!==200||!r.body){await r.body?.cancel().catch(()=>{});return reject('bazaar_generation_http_status_invalid');}
  const reader=r.body.getReader(),chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384)return reject('bazaar_generation_body_invalid');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  if(monotonic()>deadline)return reject('bazaar_generation_lookup_timeout');
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  let d;try{d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))?.data;}catch{return reject('bazaar_generation_body_invalid');}
  if(!record(d))return reject('bazaar_generation_body_invalid');
  if(d.id!==receiptId)return reject('bazaar_generation_id_mismatch');
  if(!BAZAAR_RECEIPT_PROVIDERS.has(d.provider))return reject('bazaar_generation_provider_mismatch');
  if(![BAZAAR_MODEL,'qwen/qwen3.7-flash'].includes(d.model))return reject('bazaar_generation_model_mismatch');
  if(d.status!==200)return reject('bazaar_generation_status_invalid');
  const at=Date.parse(d.created_at);
  if(!Number.isFinite(at)||at<startedAt-5000||at>clock()+5000)return reject('bazaar_generation_timestamp_invalid');
  if(d.usage?.prompt_tokens!==input||d.usage?.completion_tokens!==output)return reject('bazaar_generation_token_mismatch');
  if(!zero(d.usage.cost)||d.cost_breakdown!==undefined&&(!record(d.cost_breakdown)||!zero(d.cost_breakdown.total)))return reject('bazaar_generation_cost_unconfirmed');
  return {receipt_sha256:await digest(receiptId),observed_at:clock(),tokens_input:input,tokens_output:output,cost_usd:0};
 }catch{return reject('bazaar_generation_transport_unavailable');}
 return reject('bazaar_generation_http_404');
}

export async function bazaarReceiptProof(options){return !!await bazaarReceiptEvidence(options);}
