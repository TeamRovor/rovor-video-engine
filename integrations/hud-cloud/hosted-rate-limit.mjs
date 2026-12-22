// Preserve only allowlisted rate-limit evidence. Never store upstream text,
// headers, keys, provider metadata, or model output. A hint can lengthen a
// hold, never shorten one or authorize a route.
// https://openrouter.ai/docs/api_reference/limits
// https://openrouter.ai/blog/tutorials/llm-api-rate-limits/
const SOURCES=new Set(['openrouter_free_tier_per_minute','openrouter_free_tier_daily','upstream_provider_shared_pool']);
const HINTS=new Set(['gateway_retry_after','openrouter_reset']);
const MAX_WAIT=48*3600000;
const integer=v=>Number.isSafeInteger(v);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const validTime=(v,now)=>integer(v)&&v>now&&v<=now+MAX_WAIT;
function timestamp(value,now){
 if(typeof value==='string'&&/^[0-9]{13}$/.test(value))value=Number(value);
 return validTime(value,now)?value:null;
}
function retryAfter(value,now){
 if(typeof value!=='string'||value.length>128)return null;
 if(/^[0-9]{1,6}$/.test(value)){
  const time=now+Number(value)*1000;
  return validTime(time,now)?time:null;
 }
 if(!/^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), [0-9]{2} [A-Z][a-z]{2} [0-9]{4} [0-9]{2}:[0-9]{2}:[0-9]{2} GMT$/.test(value))return null;
 const time=Date.parse(value);
 return validTime(time,now)?time:null;
}
async function boundedObject(response){
 if(!response.body)return null;
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16384)return null;chunks.push(value);}
  const bytes=new Uint8Array(size);let off=0;for(const c of chunks){bytes.set(c,off);off+=c.byteLength;}
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 }catch{return null;}finally{await reader.cancel().catch(()=>{});}
}
function metadata(doc){
 const candidates=[doc?.error?.metadata,doc?.upstream_details?.error?.metadata].filter(object);
 if(candidates.length!==1)return null;
 return candidates[0];
}
function findHeader(headers,name){
 if(!object(headers))return null;
 const matches=Object.entries(headers).filter(([key])=>key.toLowerCase()===name);
 return matches.length===1?matches[0][1]:null;
}
export async function readHostedRateLimit(response,provider,now){
 const header=retryAfter(response.headers.get('Retry-After'),now);
 const doc=await boundedObject(response);
 let source='unknown',reset=null;
 if(provider==='openrouter'){
  const m=metadata(doc);
  if(SOURCES.has(m?.limit_source))source=m.limit_source;
  // Only a documented OpenRouter account limit with an explicit reset.
  // The pinned OmniRoute gateway may normalize away the source altogether.
  if(source==='openrouter_free_tier_per_minute'||source==='openrouter_free_tier_daily'){
   const values=[timestamp(response.headers.get('X-RateLimit-Reset'),now),timestamp(findHeader(m?.headers,'x-ratelimit-reset'),now)].filter(integer);
   if(values.length)reset=Math.max(...values);
  }
 }
 return {limit_source:source,retry_not_before:Math.max(header||0,reset||0)||null,
  hint_kind:reset&&reset>=(header||0)?'openrouter_reset':header?'gateway_retry_after':null};
}
export function normalizeHostedRateLimit(value,provider,now){
 const source=provider==='openrouter'&&SOURCES.has(value?.limit_source)?value.limit_source:'unknown';
 const hint=HINTS.has(value?.hint_kind)&&validTime(value?.retry_not_before,now)&&
  (value.hint_kind!=='openrouter_reset'||source==='openrouter_free_tier_per_minute'||source==='openrouter_free_tier_daily')?value.hint_kind:null;
 return {limit_source:source,retry_not_before:hint?value.retry_not_before:null,hint_kind:hint};
}
