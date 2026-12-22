// Read-only entitlement check for the existing Cloudflare account and model.
// No inference, plan change, API key disclosure, or admission by absence.
// Official: https://developers.cloudflare.com/api/accounts/subscriptions/methods/get/
// https://developers.cloudflare.com/workers-ai/platform/pricing/
// https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/
export const CLOUDFLARE_FREE_CANDIDATE='@cf/zai-org/glm-4.7-flash';
const ID=/^[a-f0-9]{32}$/i;
const validKey=x=>typeof x==='string'&&x.length>=16&&x.length<=512&&!/[\s\x00-\x1f\x7f]/.test(x);
const safe=(reason,more={})=>({source:'cloudflare_account_entitlement_read',candidate:CLOUDFLARE_FREE_CANDIDATE,
 account_plan_evidence:reason,model_listed:false,billing_read:'unavailable',candidate_for_native_binding:false,
 route_admitted:false,inference_sent:false,...more});
async function boundedJson(r,limit=262144){
 if(!r.body)throw Error('body_unavailable');
 const read=r.body.getReader(),parts=[];let len=0;
 try{for(;;){const {done,value}=await read.read();if(done)break;len+=value.byteLength;if(len>limit)throw Error('body_too_large');parts.push(value);}}
 finally{await read.cancel().catch(()=>{});}
 const raw=new Uint8Array(len);let offset=0;for(const part of parts){raw.set(part,offset);offset+=part.byteLength;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
}
async function get(send,account,path,key){
 let r;try{r=await send('https://api.cloudflare.com/client/v4/accounts/'+account+path,{method:'GET',redirect:'manual',
  headers:{Authorization:'Bearer '+key,Accept:'application/json'},signal:AbortSignal.timeout(10000)});}
 catch{return {status:'transport_unavailable'};}
 if(r.status===401||r.status===403){await r.body?.cancel().catch(()=>{});return {status:'denied'};}
 if(r.status!==200||r.redirected){await r.body?.cancel().catch(()=>{});return {status:'http_unavailable'};}
 try{const doc=await boundedJson(r);return doc?.success===true&&Array.isArray(doc.result)?{status:'ok',doc}:{status:'invalid_response'};}
 catch{return {status:'invalid_response'};}
}
async function subscriptions(send,account,key){
 const rows=[];let total=null;
 for(let page=1;page<=4;page++){
  const r=await get(send,account,'/subscriptions?per_page=50&page='+page,key);
  if(r.status!=='ok')return r;
  const info=r.doc.result_info,items=r.doc.result;
  if(!info||info.page!==page||!Number.isSafeInteger(info.total_count)||info.total_count<0||
     !Number.isSafeInteger(info.count)||info.count!==items.length||items.length>50||
     (total!==null&&total!==info.total_count))return {status:'incomplete'};
  total=info.total_count;rows.push(...items);
  if(rows.length===total)return {status:'ok',rows};
  if(rows.length>total||items.length===0)return {status:'incomplete'};
 }
 return {status:'incomplete'};
}
export function classifyWorkersPlan(rows){
 if(!Array.isArray(rows))return 'unknown';
 let workerCount=0,explicit=0;
 for(const r of rows){
  if(!r||typeof r!=='object'||typeof r.state!=='string'||!r.rate_plan||typeof r.rate_plan.id!=='string'||typeof r.rate_plan.public_name!=='string')return 'unknown';
  const rp=r.rate_plan,tag=rp.id+' '+rp.public_name;
  if(!/(workers|unbound|bundled|ai.gateway|workers.ai)/i.test(tag))continue;
  if(['Cancelled','Failed','Expired'].includes(r.state))continue;
  workerCount++;
  if(r.state==='Trial'||r.state==='AwaitingPayment'||(typeof r.price==='number'&&r.price>0))return 'paid_or_trial_present';
  const explicitFree=(rp.id.toUpperCase()==='WORKERS_FREE'||rp.public_name==='Workers Free')&&
   rp.scope==='account'&&rp.externally_managed===false&&rp.is_contract===false&&r.price===0&&r.state==='Provisioned';
  if(!explicitFree)return 'unknown';
  explicit++;
 }
 if(workerCount===1&&explicit===1)return 'explicit_workers_free';
 // Absence is only a candidate for default Free, not a hard-dollar proof.
 return workerCount===0?'no_workers_subscription_observed':'unknown';
}
export async function probeCloudflareFreeAccount(env,send=fetch){
 const account=env?.CLOUDFLARE_ACCOUNT_ID,aiKey=env?.ROVOR_CLOUD_CLOUDFLARE_AI_API_KEY||env?.CLOUDFLARE_AI_API_KEY,
   billingKey=env?.CLOUDFLARE_API_TOKEN;
 if(!ID.test(account||''))return safe('missing_account_or_ai_credential');
 // Existing deployment credential may establish account-level billing evidence
 // even when the AI key resides only in private OmniRoute. Never use it for
 // inference/model discovery, nor mark this an eligible bound AI route.
 if(!validKey(aiKey)){
  if(!validKey(billingKey))return safe('missing_account_or_ai_credential');
  const billing=await subscriptions(send,account,billingKey);
  if(billing.status!=='ok')return safe('billing_'+billing.status);
  return safe(classifyWorkersPlan(billing.rows),{billing_read:'deployment_credential'});
 }
 const model=await get(send,account,'/ai/models/search?search='+encodeURIComponent(CLOUDFLARE_FREE_CANDIDATE)+'&per_page=20',aiKey);
 const listed=model.status==='ok'&&model.doc.result.filter(x=>x?.name===CLOUDFLARE_FREE_CANDIDATE).length===1;
 let billing=await subscriptions(send,account,aiKey),billingRead='ai_credential';
 // The existing deployment credential may read billing on the same account;
 // never use it for model calls, never grant new scope. Its result alone does
 // not suffice for a self-refreshing route (the model key must be able to
 // independently re-check its account entitlement).
 if(billing.status==='denied'&&validKey(billingKey)&&billingKey!==aiKey){
  billing=await subscriptions(send,account,billingKey);billingRead='deployment_credential';
 }
 if(billing.status!=='ok')return safe('billing_'+billing.status,{model_listed:listed,billing_read:'unavailable'});
 const plan=classifyWorkersPlan(billing.rows);
 return safe(plan,{model_listed:listed,billing_read:billingRead,
  candidate_for_native_binding:listed&&plan==='explicit_workers_free'&&billingRead==='ai_credential'});
}
// Public repository workflow logs get only outcome booleans, no private
// subscription names, plan price, IDs, response bodies, or token material.
export function publicAccountProbeSummary(r){
 return {source:'cloudflare_free_account_probe',candidate:CLOUDFLARE_FREE_CANDIDATE,
   exact_catalog_model_observed:r.model_listed===true,billing_read_available:r.billing_read!=='unavailable',
   same_ai_credential_can_read_billing:r.billing_read==='ai_credential',
   account_free_entitlement_proven:r.account_plan_evidence==='explicit_workers_free',
   candidate_for_native_binding:r.candidate_for_native_binding===true,route_admitted:false,inference_sent:false};
}
if(typeof process!=='undefined'&&process.argv?.[1]?.endsWith('/verify-cloudflare-free-account.mjs')){
 probeCloudflareFreeAccount(process.env).then(r=>console.log(JSON.stringify(publicAccountProbeSummary(r))))
  .catch(()=>console.log(JSON.stringify(publicAccountProbeSummary(safe('probe_unavailable')))));
}
