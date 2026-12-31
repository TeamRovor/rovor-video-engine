/**
 * Operator Atlas, transport-agnostic. Accept only the normalized, authenticated
 * home usage view from the existing adapter, never fetch or dispatch here.
 * A line encodes observed request volume, NOT a provider connection, entitlement
 * or real-time inference. Nulls stay null; zero is a reported zero.
 */
export const PROVIDERS = Object.freeze([
  ['gemini','Gemini'], ['groq','Groq'], ['nvidia','NVIDIA'],
  ['mistral','Mistral'], ['cloudflare','Cloudflare'], ['openrouter','OpenRouter'],
  ['cohere','Cohere'], ['sambanova','SambaNova'], ['huggingface','Hugging Face']
].map(([id,label])=>Object.freeze({id,label})));
// Public provider documentation is separate from the user's current account.
// Links are fixed official sources, never data from an inference response.
const PUBLIC_GUIDANCE=Object.freeze({
 gemini:['Free-tier API access depends on the exact Google project and model. A connected key does not establish the billing mode.','https://ai.google.dev/gemini-api/docs/billing'],
 groq:['Groq publishes free-plan limits. The signed-in organization has the exact current limits; ROVOR still checks the connected account.','https://console.groq.com/docs/rate-limits'],
 openrouter:['Free model IDs and account request limits can change. Only an exact currently verified $0 route is used; a rate limit is not a paid fallback.','https://openrouter.ai/docs/api_reference/limits'],
 cloudflare:['Workers AI publishes a 10,000-neuron daily free allocation. Account plan, model restrictions and remaining usage still matter.','https://developers.cloudflare.com/workers-ai/platform/pricing/'],
 nvidia:['API Catalog trial terms allow evaluation but not production. A separate verified production entitlement would be needed.','https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf'],
 mistral:['The current published Free mode does not include API usage. A legacy or separately granted account allowance would need verification.','https://docs.mistral.ai/admin/billing-usage/usage-limits/'],
 cohere:['Trial keys are limited to testing and proofs of concept. A current production-compatible $0 grant must be established separately.','https://docs.cohere.com/docs/cohere-faqs'],
 sambanova:['SambaCloud publishes a free tier but describes its Preview models as evaluation rather than production use.','https://docs.sambanova.ai/docs/en/models/rate-limits'],
 huggingface:['Current Inference Providers pricing lists no included credits for Free users. Legacy or separately granted free usage would need current account evidence.','https://huggingface.co/docs/inference-providers/main/pricing']
});
export function providerPublicGuidance(id){
 if(typeof id!=='string'||!Object.hasOwn(PUBLIC_GUIDANCE,id))return null;
 const [text,url]=PUBLIC_GUIDANCE[id];return {text,url,reviewed:'2026-12-23'};
}
const MAX_AGE_MS=90000;
const validCount=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000000;
const byId=new Map(PROVIDERS.map(p=>[p.id,p]));
const unknown=()=>({fresh:false,coverage:'unknown',source:null,observedAt:null,attempts:null,successes:null,active:null,reported:0,connectionInventory:null,
  rows:PROVIDERS.map(p=>({...p,configured:null,connectionCount:null,enabledCount:null,attempts:null,successes:null,tokens:null,limits:[],modelUsage:null,catalog:null,share:null,state:'unknown'}))});

/** Input shape matches readHomeUsage()'s output after its source validation. */
export function deriveAtlas(report,now=Date.now()){
  if(!report||!Number.isFinite(now)||!Number.isFinite(report.observed_at)||
     report.observed_at>now+5000||now-report.observed_at>MAX_AGE_MS||
     !['complete','partial'].includes(report.coverage)||
     !Array.isArray(report.providers)||report.providers.length!==PROVIDERS.length)return unknown();
  const seen=new Map();
  for(const row of report.providers){
    if(!row||!byId.has(row.id)||seen.has(row.id)||typeof row.configured!=='boolean'||
       !validCount(row.attempts)||!validCount(row.successes)||row.successes>row.attempts)return unknown();
    seen.set(row.id,row);
  }
  const attempts=[...seen.values()].reduce((n,p)=>n+p.attempts,0);
  const successes=[...seen.values()].reduce((n,p)=>n+p.successes,0);
  const active=[...seen.values()].filter(p=>p.attempts>0).length;
  return {fresh:true,coverage:report.coverage,source:'normalized_observed_log',observedAt:report.observed_at,attempts,successes,active,reported:9,
    rows:PROVIDERS.map(p=>{
      const observed=seen.get(p.id);
      return {...p,configured:observed.configured,attempts:observed.attempts,successes:observed.successes,
        tokens:null,limits:[],modelUsage:null,catalog:null,share:report.coverage==='complete'&&attempts>0?observed.attempts/attempts:null,
        state:observed.attempts===0?'zero':'recorded'};
    })};
}
// Exact contract of the authenticated hosted-only usage endpoint.
// Missing connections remain null even when another provider has measured zero.
const limitUnits={groq:{requests_per_day:'Requests / day',tokens_per_minute:'Tokens / minute'},
  cloudflare:{neurons:'Estimated neurons / day'},mistral:{'API Budget':'API budget'}};
const validModelId=v=>typeof v==='string'&&v!=='-'&&/^[A-Za-z0-9@._:/+~-]{1,180}$/.test(v);
function validateHostedModelDetail(detail,parent,at){
 let usage=null,catalog=null;
 if(!detail||!parent||detail.at!==at)return {usage,catalog};
 if(detail.usage?.coverage==='complete'&&Array.isArray(detail.usage.models)&&detail.usage.models.length<=250){
  const seen=new Set(),list=[];let calls=0,ok=0,tokens=0,valid=true;
  for(const m of detail.usage.models){
   if(!validModelId(m?.id)||seen.has(m.id)||![m.calls,m.ok,m.input_tokens,m.output_tokens].every(validCount)||!m.calls||m.ok>m.calls){valid=false;break;}
   seen.add(m.id);calls+=m.calls;ok+=m.ok;tokens+=m.input_tokens+m.output_tokens;
   list.push({id:m.id,calls:m.calls,ok:m.ok,input_tokens:m.input_tokens,output_tokens:m.output_tokens});
  }
  if(valid&&calls===parent.attempts&&ok===parent.successes&&tokens===parent.tokens)usage=list;
 }
 if(detail.catalog&&validCount(detail.catalog.reported)&&typeof detail.catalog.complete==='boolean'&&
    Array.isArray(detail.catalog.models)&&detail.catalog.models.length<=1600&&detail.catalog.reported>=detail.catalog.models.length&&
    (!detail.catalog.complete||detail.catalog.reported===detail.catalog.models.length)){
  const seen=new Set(),list=[];let valid=true;
  for(const m of detail.catalog.models){
   if(!validModelId(m?.id)||seen.has(m.id)||typeof m.free_tag!=='boolean'){valid=false;break;}
   seen.add(m.id);list.push({id:m.id,free_tag:m.free_tag});
  }
  if(valid)catalog={reported:detail.catalog.reported,complete:detail.catalog.complete,models:list};
 }
 return {usage,catalog};
}
// Provider connection inventory and activity are distinct observations.
// Only the complete exact registered provider inventory can establish zero.
function validatedConnectionInventory(report){
 const raw=report?.connection_inventory;
 if(!Array.isArray(raw)||raw.length!==PROVIDERS.length)return null;
 const map=new Map();
 for(const item of raw){
  const id=item?.provider==='cloudflare-ai'?'cloudflare':item?.provider;
  if(!byId.has(id)||map.has(id)||!validCount(item.connection_count)||item.connection_count>1000||
   (item.enabled_count!==null&&(!validCount(item.enabled_count)||item.enabled_count>item.connection_count))||(item.connection_count===0&&item.enabled_count!==0))return null;
  map.set(id,{connectionCount:item.connection_count,enabledCount:item.enabled_count});
 }
 if([...map.values()].reduce((n,r)=>n+r.connectionCount,0)>1000)return null;
 const configured=[...map.values()].filter(x=>x.connectionCount>0).length;
 const enabled=[...map.values()].filter(x=>x.enabledCount>0).length;
 return {map,configured,enabled,enabledUnknown:[...map.values()].filter(x=>x.enabledCount===null).length,observedAt:report.observed_at};
}
// The registered VPS's actual scheduled controller lease is read-only
// metadata, independent of provider balances, route admission and chat demand.
export function hostedRefreshSummary(report,now=Date.now(),format=t=>new Date(t).toLocaleString()){
 const x=report?.refresh;
 if(report?.source!=='hosted_omniroute_saved_usage'||report.window!=='retained_current_connections'||report.connection_checks_excluded!==true||
  x?.source!=='registered_vps_usage_refresh_lease')return null;
 const a=x.last_attempt_at,n=x.next_eligible_at;
 if(!(a===null||Number.isSafeInteger(a)&&a>=1e12&&a<=now+60000)||
  !(n===null||a!==null&&Number.isSafeInteger(n)&&[600000,1200000].includes(n-a)))return null;
 const next=()=>n<=now?'Next scheduled attempt is eligible now; completion is not confirmed.':'Next eligible after '+format(n)+'; actual scheduler timing may vary.';
 if(x.state==='stopped')return 'Automatic VPS refresh is paused by STOP. Saved readings keep their original time.';
 if(x.state==='not_attempted'&&a===null&&n===null)return 'Automatic VPS refresh has not attempted a reading yet.';
 if(x.state==='last_refresh_confirmed'&&a!==null&&n===a+600000)return 'Automatic VPS refresh confirmed at '+format(a)+'. '+next();
 if(['refresh_pending_or_unconfirmed','refresh_unconfirmed_backoff'].includes(x.state)&&a!==null&&n===a+1200000)
  return 'VPS refresh attempted at '+format(a)+'; not yet confirmed. '+next();
 if(x.state==='unknown_lease'&&a!==null&&n===null)return 'VPS refresh timing is not confirmed. Saved readings keep their original time.';
 return null;
}
export function deriveHostedAtlas(report,now=Date.now()){
  if(report?.source!=='hosted_omniroute_saved_usage'||report.window!=='retained_current_connections'||
     report.connection_checks_excluded!==true||!Number.isSafeInteger(report.observed_at)||
     report.observed_at<1e12||report.observed_at>now+60000||
     !Array.isArray(report.providers)||report.providers.length>9)return unknown();
  const connectionInventory=validatedConnectionInventory(report);
  if(!report.providers.length&&!connectionInventory)return unknown();
  const seen=new Map();
  for(const p of report.providers){
    const id=p?.provider==='cloudflare-ai'?'cloudflare':p?.provider;
    if(!byId.has(id)||seen.has(id)||![p.calls,p.ok,p.tokens].every(validCount)||p.ok>p.calls||
       !Array.isArray(p.limits)||p.limits.length>2)return unknown();
    const limits=[],keys=new Set();
    for(const q of p.limits){
      if(!Object.hasOwn(limitUnits[id]||{},q?.key)||keys.has(q.key)||
         ![q.used,q.total,q.left].every(n=>Number.isFinite(n)&&n>=0&&n<1e15)||q.total===0||q.left>q.total||
         (q.key==='API Budget'?!/^[A-Z]{3}$/.test(q.currency||''):q.currency!==null)||
         (q.reset!==null&&(!Number.isSafeInteger(q.reset)||q.reset<0||q.reset>8640000000000000)))return unknown();
      keys.add(q.key);limits.push({label:limitUnits[id][q.key],used:q.used,total:q.total,left:q.left,
        currency:q.currency,reset:q.reset,expired:q.reset!==null&&q.reset<=now});
    }
    seen.set(id,{attempts:p.calls,successes:p.ok,tokens:p.tokens,limits});
  }
  const sum=key=>[...seen.values()].reduce((n,p)=>n+p[key],0);
  const reported=seen.size,attempts=reported?sum('attempts'):null,successes=reported?sum('successes'):null;
  const detailed=new Map();
  if(Array.isArray(report.model_details)&&report.model_details.length<=9)for(const d of report.model_details){
    const id=d?.provider==='cloudflare-ai'?'cloudflare':d?.provider;
    if(seen.has(id)&&!detailed.has(id))detailed.set(id,validateHostedModelDetail(d,seen.get(id),report.observed_at));
  }
  const fresh=now-report.observed_at<=900000;
  return {fresh,coverage:reported===9?'complete':'partial',source:report.source,observedAt:report.observed_at,
    attempts,successes,active:reported?[...seen.values()].filter(p=>p.attempts>0).length:null,reported,connectionInventory,
    rows:PROVIDERS.map(p=>{
      const item=seen.get(p.id),connection=connectionInventory?.map.get(p.id);
      return {...p,configured:connection?connection.connectionCount>0:null,connectionCount:connection?.connectionCount??null,enabledCount:connection?.enabledCount??null,attempts:item?.attempts??null,successes:item?.successes??null,
        tokens:item?.tokens??null,limits:item?.limits??[],modelUsage:detailed.get(p.id)?.usage??null,catalog:detailed.get(p.id)?.catalog??null,share:reported===9&&attempts>0?item.attempts/attempts:null,
        state:!item?'unknown':item.attempts===0?'zero':'recorded'};
    })};
}
/** Only recent, consistent provider-reported account balances are displayed as
 * available usage. Estimated Cloudflare neurons and expired readings are not
 * exact allowance. A null reset is valid when the provider does not supply it. */
export function measuredHostedLimits(model,now=Date.now()){
 if(model?.source!=='hosted_omniroute_saved_usage'||model.fresh!==true||!Array.isArray(model.rows)||
    !Number.isSafeInteger(model.observedAt)||model.observedAt>now||now-model.observedAt>900000)return [];
 return model.rows.flatMap(r=>r.limits.filter(q=>
   (q.label==='Requests / day'||q.label==='Tokens / minute'||q.label==='API budget')&&
   [q.used,q.total,q.left].every(n=>Number.isFinite(n)&&n>=0)&&q.total>0&&q.used<=q.total&&q.left<=q.total&&
   (q.currency?Math.abs(q.used+q.left-q.total)<0.000001:[q.used,q.total,q.left].every(Number.isSafeInteger)&&q.used+q.left===q.total)&&
   (q.reset===null||Number.isSafeInteger(q.reset)&&q.reset>now)&&
   (q.label!=='Tokens / minute'||now-model.observedAt<=60000&&q.reset!==null)
 ).map(q=>({provider:r.id,name:r.label,observedAt:model.observedAt,...q})));
}
// A dated same-period account reading can be shown as historical only when
// the 15-minute current threshold has elapsed. Never infer remaining now.
export function lastReportedHostedLimits(model,now=Date.now()){
 if(model?.source!=='hosted_omniroute_saved_usage'||!Array.isArray(model.rows)||
    !Number.isSafeInteger(model.observedAt)||model.observedAt>now||now-model.observedAt<=900000||now-model.observedAt>3600000)return [];
 const historical=measuredHostedLimits({...model,fresh:true},model.observedAt);
 return historical.filter(q=>q.label!=='Tokens / minute'&&
   (q.reset!==null?q.reset>now:q.label!=='Requests / day'||Math.floor(q.observedAt/86400000)===Math.floor(now/86400000)));
}
// The existing direct account bridge is a distinct source, not proof of the
// hosted connection or per-model allowance. Never substitute stale data.
function exactDirectCounter(q,now,maxAge){
 if(q?.source!=='authenticated_openrouter_key_free_model_daily_requests'||q.scope!=='provider_account')return null;
 const {used,limit,remaining,observed_at,resets_at}=q,day=Math.floor(now/86400000);
 if(![used,limit,remaining,observed_at,resets_at].every(Number.isSafeInteger)||used<0||remaining<0||limit<1||limit>10000000||
    used+remaining!==limit||observed_at<=0||observed_at>now||now-observed_at>maxAge||
    Math.floor(observed_at/86400000)!==day||resets_at!==(day+1)*86400000||resets_at<=now)return null;
 return {used,total:limit,left:remaining,observedAt:observed_at,reset:resets_at};
}
function directCounterCandidates(document,now,maxAge){
 const expected=new Set(['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface']);
 if(document?.source!=='cloudflare_site_catalog_bridge'||document.mac_required!==false||!Array.isArray(document.providers)||document.providers.length!==9||
    new Set(document.providers.map(p=>p?.provider)).size!==9||document.providers.some(p=>!expected.has(p?.provider)))return [];
 const row=document.providers.find(p=>p.provider==='openrouter'),account=document.openrouter_account_quota;
 if(row?.direct_setup_blocker!==null)return [];
 const independent=account?.source==='private_openrouter_account_quota'&&account.model_called===false;
 const denied=independent&&['provider_auth_denied','key_unavailable','unconfigured'].includes(account.state);
 if(denied)return [];
 const data=maxAge===900000?account?.current:account?.last_observed;
 const observed=independent&&(maxAge!==900000||account.state==='ready')?exactDirectCounter(data,now,maxAge):null;
 const legacy=row.catalog_source==='direct_provider'&&row.status==='catalog_received'&&row.freshness==='fresh'?exactDirectCounter(row.free_model_daily_requests,now,maxAge):null;
 // A newer failed independent read invalidates an older catalogue counter
 // as a current allowance, but the exact dated last observation is useful.
 const validLegacy=legacy&&(!independent||!Number.isSafeInteger(account.checked_at)||legacy.observedAt>=account.checked_at||maxAge!==900000)?legacy:null;
 return [observed,validLegacy].filter(Boolean).sort((a,b)=>b.observedAt-a.observedAt);
}
// Google Service Usage reports effective project ceilings, never usage or
// remaining requests. The server has bound them to the actual VPS model.
export function boundGeminiProjectLimits(document,now=Date.now()){
 const d=document?.gemini_project_limits;
 if(document?.source!=='cloudflare_site_catalog_bridge'||document.mac_required!==false||d?.source!=='google_service_usage_bound_project_limits'||d.state!=='verified_limits'||
  !Number.isSafeInteger(d.observed_at)||d.observed_at<=0||d.observed_at>now||now-d.observed_at>3600000||
  !Array.isArray(d.limits)||!d.limits.length||d.limits.length>12)return null;
 const seen=new Set(),rows=[];
 for(const q of d.limits){
  if(q?.model!=='gemini-3.5-flash-lite'||!['requests','input_tokens'].includes(q.unit)||!['minute','day'].includes(q.window)||
   !Number.isSafeInteger(q.limit)||q.limit<0||q.limit>1e9||
   !(q.location===null&&q.location_dimension===null||['location','region'].includes(q.location_dimension)&&typeof q.location==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(q.location)))return null;
  const k=JSON.stringify([q.unit,q.window,q.location_dimension,q.location]);if(seen.has(k))return null;seen.add(k);
  rows.push({model:q.model,unit:q.unit,window:q.window,location:q.location,limit:q.limit});
 }
 return {observedAt:d.observed_at,rows};
}
// A denied quota API is not an inference block. A paired Monitoring
// interval is actual project telemetry but NOT the live remaining window.
export function boundGeminiProjectSampleInfo(document,now=Date.now()){
 const d=document?.gemini_project_limits,m=d?.monitoring;
 if(document?.source!=='cloudflare_site_catalog_bridge'||document.mac_required!==false||d?.source!=='google_service_usage_bound_project_limits'||
  d.state==='verified_limits'||!Number.isSafeInteger(d.observed_at)||d.observed_at<=0||d.observed_at>now||now-d.observed_at>3600000)return null;
 const stages={metadata_token:'read-only token',key_lookup:'key identity lookup',project_identity:'project identity',service_usage:'Service Usage quota API',postcheck:'binding check'};
 const stage=Object.hasOwn(stages,d.stage)?stages[d.stage]:null;
 if(!stage&&d.state!=='permission_denied')return null;
 const status=d.state==='permission_denied'?'Google denied '+(stage||'the quota metadata read')+'.':d.state==='no_exact_limits'?'No exact project ceilings were returned.':'Google quota metadata is unconfirmed.';
 const observed=[];
 if(m?.source==='google_cloud_monitoring_free_tier_project_metrics'&&m.state==='sampled_project_quota'&&Array.isArray(m.rows)&&m.rows.length<=12){
  const seen=new Set();
  for(const r of m.rows){
   if(r?.model!=='gemini-3.5-flash-lite'||!['requests','input_tokens'].includes(r.unit)||!Number.isSafeInteger(r.limit)||r.limit<1||r.limit>1e9||
    !Number.isSafeInteger(r.sampled_usage)||r.sampled_usage<0||r.sampled_usage>r.limit||r.source!==m.source||r.scope!=='google_project_sample'||r.reset_at!==null||
    ![r.sample_started_at,r.sample_ended_at,r.limit_observed_at].every(t=>Number.isSafeInteger(t)&&t>0&&t<=now+10000)||
    r.sample_started_at>=r.sample_ended_at||r.sample_ended_at-r.sample_started_at>3600000||now-r.sample_ended_at>900000||now-r.limit_observed_at>900000||
    typeof r.limit_name!=='string'||!/^[A-Za-z0-9._:/-]{1,150}$/.test(r.limit_name)||typeof r.location!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(r.location))continue;
   const key=JSON.stringify([r.unit,r.limit_name,r.location]);if(seen.has(key))return {status,rows:[],monitoringState:'invalid_samples'};seen.add(key);
   observed.push({unit:r.unit,limit:r.limit,usage:r.sampled_usage,endedAt:r.sample_ended_at,location:r.location});
  }
 }
 const known=['permission_denied','authentication_failed','not_configured','no_paired_current_samples','oversized_response','metric_page_incomplete','invalid_metric_response','unavailable'];
 return {status,rows:observed,monitoringState:observed.length?'sampled_project_quota':known.includes(m?.state)?m.state:m?.state==='sampled_project_quota'?'no_paired_current_samples':null};
}
export function directOpenRouterAllowance(document,now=Date.now()){
 return directCounterCandidates(document,now,900000)[0]??null;
}
// Same account proof, same UTC-day reset, dated historical reading only. Do
// not use this in admission, a fresh allowance gauge, or automatic routing.
export function lastReportedOpenRouterAllowance(document,now=Date.now()){
 if(directOpenRouterAllowance(document,now))return null;
 return directCounterCandidates(document,now,3600000)[0]??null;
}
export function atlasProvider(model,id){
  return model.rows.find(p=>p.id===id)||model.rows[0]||null;
}
export function edgeWidth(row,model){
  if(row.attempts===null||row.attempts===0)return 1;
  // Absolute capped scale; independent of view selection; labels show exact values.
  // On partial coverage the thickness still represents each measured count,
  // but no percentage of the total is claimed.
  return 1+Math.min(5,Math.log2(1+row.attempts)/1.7);
}
export const showCount=value=>value===null?'—':value.toLocaleString('en-US');
const connectionText=row=>row.connectionCount==null?'':row.connectionCount===0?'No configured connection':row.connectionCount+' connection'+(row.connectionCount===1?'':'s')+(row.enabledCount===null?' · enabled state unreported':' · '+row.enabledCount+' enabled');
const stateText=row=>{
 const connection=connectionText(row),usage=row.state==='unknown'?'':row.state==='zero'?'0 logged calls':'Logged activity';
 return [connection,usage].filter(Boolean).join(' · ')||'No reported evidence';
};
const areaNames=['gemini','groq','nvidia','mistral','cloudflare','openrouter','cohere','sambanova','huggingface'];
export function nodePosition(index){
  const angle=(-90+index*360/areaNames.length)*Math.PI/180;
  return {x:50+40*Math.cos(angle),y:50+38*Math.sin(angle)};
}

function element(doc,tag,className='',text=''){
  const node=doc.createElement(tag);if(className)node.className=className;if(text)node.textContent=text;return node;
}
function svgNode(doc,tag,attrs={}){
  const node=doc.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,String(v));
  return node;
}
// A live route list is a separate short-lived observation. Group only exact
// known provider prefixes; no inference, quota or account eligibility claim.
export function groupLiveProviderRoutes(result,now=Date.now()){
 if(result?.state!=='selectable'||!Array.isArray(result.models)||!result.models.length||result.models.length>100||
    !Number.isSafeInteger(result.observedAt)||result.observedAt>now+5000||now-result.observedAt>45000)return null;
 const groups=new Map(PROVIDERS.map(p=>[p.id,[]])),seen=new Set();
 for(const model of result.models){
  if(typeof model!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/.test(model)||!model.includes('/')||seen.has(model))return null;
  const prefix=model.split('/')[0],provider=prefix==='cloudflare-ai'?'cloudflare':prefix;
  if(provider==='bazaarlink'&&model==='bazaarlink/qwen/qwen3.7-flash:free'&&!groups.has(provider))groups.set(provider,[]);
  if(!groups.has(provider))return null;
  seen.add(model);groups.get(provider).push(model);
 }
 return {groups,providers:[...groups.values()].filter(rows=>rows.length).length,observedAt:result.observedAt};
}
/** Stable button nodes; update text/line properties only, preserving focus. */
export function mountAtlas(root,{inspector=null,onSelect=()=>{},onInspect=()=>{},onUseModel=()=>{},hostedOnly=false,now=()=>Date.now()}={}){
  if(!root?.ownerDocument)throw Error('atlas root required');
  const doc=root.ownerDocument;
  root.replaceChildren();
  const title=element(doc,'div','ma-heading');
  const headingText=element(doc,'div','ma-heading-text');
  headingText.append(element(doc,'span','ma-kicker','NETWORK / CALL LOG'),element(doc,'h2','','Provider activity'));
  const freshness=element(doc,'span','ma-freshness','No fresh evidence');
  freshness.setAttribute('role','status');
  title.append(headingText,freshness);
  const plot=element(doc,'div','ma-plot');plot.setAttribute('role','group');plot.setAttribute('aria-label','Select a provider: recorded requests, not route connectivity or quota');
  const svg=svgNode(doc,'svg',{viewBox:'0 0 1000 700',preserveAspectRatio:'none','aria-hidden':'true',class:'ma-edges'});
  const paths=svgNode(doc,'g',{class:'ma-lines'});
  svg.append(paths);
  const lines=new Map(),nodes=new Map(),listNodes=new Map();
  for(let i=0;i<PROVIDERS.length;i++){
    const p=PROVIDERS[i],point=nodePosition(i);
    const edge=svgNode(doc,'line',{x1:500,y1:350,x2:point.x*10,y2:point.y*7,stroke:'currentColor','stroke-width':1,'vector-effect':'non-scaling-stroke','stroke-dasharray':'4 7'});
    paths.append(edge);lines.set(p.id,edge);
  }
  plot.append(svg);
  const hub=element(doc,'div','ma-hub');
  hub.append(element(doc,'span','ma-hub-kicker','ROVOR NETWORK'),element(doc,'strong','ma-hub-value','—'),element(doc,'span','ma-hub-label','With logged calls'));
  plot.append(hub);
  const list=element(doc,'div','ma-list');list.setAttribute('role','group');list.setAttribute('aria-label','Provider activity list');
  for(let i=0;i<PROVIDERS.length;i++){
    const p=PROVIDERS[i],point=nodePosition(i);
    const button=element(doc,'button','ma-node');button.type='button';
    button.style.setProperty('--ma-x',point.x+'%');button.style.setProperty('--ma-y',point.y+'%');
    const name=element(doc,'span','ma-node-name',p.label),count=element(doc,'strong','ma-node-count','—');
    button.append(name,count);button.setAttribute('aria-pressed','false');button.addEventListener('click',()=>select(p.id));
    plot.append(button);nodes.set(p.id,{button,count});
    const row=element(doc,'button','ma-row');row.type='button';row.append(element(doc,'span','ma-row-name',p.label));
    const status=element(doc,'small','ma-row-status','No fresh evidence'),amount=element(doc,'strong','ma-row-count','—');
    const allowance=element(doc,'small','ma-row-allowance');allowance.hidden=true;row.append(status,amount,allowance);row.setAttribute('aria-pressed','false');row.addEventListener('click',()=>select(p.id));list.append(row);listNodes.set(p.id,{row,status,amount,allowance});
  }
  const legend=element(doc,'p','ma-legend','Lines represent recorded calls only. Connections without recorded calls have no numeric label.');
  root.append(title,plot,legend,list);
  let current=unknown(),selected=PROVIDERS[0].id,liveResult=null;
  let details=null;
  if(inspector){
    inspector.replaceChildren();const description=element(doc,'div','ma-inspector-body');
    const provider=element(doc,'h2','ma-inspector-title','Gemini');
    const state=element(doc,'p','ma-inspector-state','No fresh evidence');
    const stats=element(doc,'div','ma-inspector-stats');
    const stat=(label)=>{const n=element(doc,'div','ma-stat');const value=element(doc,'strong','','—');n.append(element(doc,'span','',label),value);stats.append(n);return value;};
    const attempts=stat('Logged calls'),successes=stat('Logged successes'),rate=stat('Logged success rate'),tokens=stat('Recorded tokens'),share=stat('Share of calls');
    const allowances=element(doc,'div','ma-allowances');
    const liveModels=element(doc,'section','ma-allowances');liveModels.hidden=true;
    const liveStatus=element(doc,'p','ma-model-note');liveStatus.setAttribute('role','status');liveStatus.setAttribute('aria-live','polite');
    const modelDetails=element(doc,'details','ma-model-details'),modelSummary=element(doc,'summary','','Model usage & catalog');
    const modelTabs=element(doc,'div','ma-model-tabs'),logged=element(doc,'button','ma-model-tab','Logged usage'),catalog=element(doc,'button','ma-model-tab','Gateway catalog');
    logged.type=catalog.type='button';modelTabs.append(logged,catalog);
    const input=element(doc,'input','ma-model-search');input.type='search';input.placeholder='Find exact model ID';input.setAttribute('aria-label','Search selected provider models');
    const modelMeta=element(doc,'p','ma-model-meta'),modelList=element(doc,'div','ma-model-list'),more=element(doc,'button','ma-model-more','Show more models');more.type='button';
    modelDetails.append(modelSummary,modelTabs,input,modelMeta,modelList,more);

    const guidance=element(doc,'details','ma-model-details ma-provider-guidance'),guidanceSummary=element(doc,'summary','','Published free-access requirements'),guidanceText=element(doc,'p','ma-inspector-source'),guidanceDate=element(doc,'small','ma-inspector-source'),guidanceLink=element(doc,'a','ma-inspector-open','Official provider documentation');
    guidanceLink.target='_blank';guidanceLink.rel='noopener noreferrer';guidance.append(guidanceSummary,guidanceText,guidanceDate,guidanceLink);
    const source=element(doc,'p','ma-inspector-source','Current source unavailable.');
    const inspection=element(doc,'button','ma-inspector-open','View provider report');inspection.type='button';
    inspection.addEventListener('click',()=>onInspect(selected));
    description.append(provider,state,liveModels,liveStatus,stats,allowances,modelDetails,source,inspection,guidance);inspector.append(description);
    details={provider,state,attempts,successes,rate,tokens,share,allowances,liveModels,liveStatus,modelSummary,logged,catalog,input,modelMeta,modelList,more,source,inspection,guidance,guidanceText,guidanceDate,guidanceLink};
    logged.addEventListener('click',()=>{modelTab='logged';modelLimit=30;renderModels();});
    catalog.addEventListener('click',()=>{modelTab='catalog';modelLimit=30;renderModels();});
    input.addEventListener('input',()=>{modelLimit=30;renderModels();});
    more.addEventListener('click',()=>{modelLimit+=30;renderModels();});
    modelDetails.addEventListener('toggle',renderModels);
  }
  let modelTab='catalog',modelLimit=30,modelSelected=null,modelSignature=null,liveSignature=null,allowanceSignature=null;
  function renderModels(){
    if(!details)return;
    const row=atlasProvider(current,selected);
    if(modelSelected!==selected){modelSelected=selected;modelLimit=30;details.input.value='';modelTab=row.modelUsage?.length?'logged':'catalog';}
    details.logged.setAttribute('aria-pressed',String(modelTab==='logged'));
    details.catalog.setAttribute('aria-pressed',String(modelTab==='catalog'));
    const c=row.catalog,u=row.modelUsage;
    details.modelSummary.textContent='Models · '+(c?c.reported+' listed':'catalog unknown')+' · '+(u?u.length+' with calls':'usage unknown');
    // The detailed catalog can hold thousands of IDs. Do not construct
    // hidden rows, and retain identical visible nodes during passive polls.
    if(!details.modelSummary.parentElement.open){
      if(modelSignature!==null){details.modelList.replaceChildren();modelSignature=null;}
      return;
    }
    const data=modelTab==='logged'?u:c?.models??null;
    const query=details.input.value.trim().toLowerCase();
    const found=data?.filter(m=>m.id.toLowerCase().includes(query))??[],visible=found.slice(0,modelLimit);
    const meta=modelTab==='logged'?
      (u===null?'Exact model usage unavailable.':u.length?'Recorded models · per-model allowance unknown.':'No retained model calls at this reading.'):
      (c===null?'Hosted catalog unavailable.':c.models.length+' of '+c.reported+' listed routes'+(c.complete?'':' · partial')+' · listed routes do not establish model allowance or entitlement.');
    const signature=JSON.stringify([selected,modelTab,query,modelLimit,meta,found.length,visible]);
    if(modelSignature===signature)return;
    modelSignature=signature;details.modelList.replaceChildren();details.modelMeta.textContent=meta;
    if(found.length===0&&query)details.modelList.append(element(doc,'p','ma-model-note','No matching model in this reading.'));
    for(const m of visible){
      const item=element(doc,'div','ma-model-item'),id=element(doc,'strong','',m.id);
      const desc=modelTab==='logged'?showCount(m.calls)+' calls · '+showCount(m.ok)+' 2xx · '+showCount(m.input_tokens)+' in / '+showCount(m.output_tokens)+' out':
        (m.free_tag?'Free-tagged · unverified':'Listed · unverified');
      item.append(id,element(doc,'small','',desc));details.modelList.append(item);
    }
    details.more.hidden=found.length<=modelLimit;
    if(query&&data)details.modelMeta.textContent+=' '+found.length+' matches.';
  }
  function paint(){
    const checkedAt=now(),live=groupLiveProviderRoutes(liveResult,checkedAt),measuredByProvider=new Map(PROVIDERS.map(p=>[p.id,[]]));
    for(const limit of measuredHostedLimits(current,checkedAt))measuredByProvider.get(limit.provider).push(limit);
    freshness.textContent=current.observedAt?(current.fresh?'Recorded log':'Saved log · dated')+' · '+current.reported+'/9 reported':'No reported evidence';
    freshness.dataset.state=current.fresh?'fresh':current.observedAt?'dated':'unknown';
    hub.querySelector('.ma-hub-value').textContent=live?String(live.providers):current.connectionInventory?(current.connectionInventory.enabledUnknown?'—':String(current.connectionInventory.enabled)):current.active===null?'—':String(current.active);
    hub.querySelector('.ma-hub-label').textContent=live?'Providers selectable now':current.connectionInventory?'Enabled at inventory read':'Providers with logged calls';
    for(const row of current.rows){
      const node=nodes.get(row.id),entry=listNodes.get(row.id),edge=lines.get(row.id),isSelected=row.id===selected;
      for(const b of [node.button,entry.row]){b.dataset.state=row.state;b.setAttribute('aria-pressed',String(isSelected));
        b.setAttribute('aria-label',row.label+', '+(connectionText(row)?connectionText(row)+', ':'')+(row.attempts===null?'unknown logged calls':showCount(row.attempts)+' logged calls')+', show details');}
      node.count.textContent=row.attempts===null?'':showCount(row.attempts);entry.amount.textContent=node.count.textContent;node.count.hidden=entry.amount.hidden=row.attempts===null;entry.status.textContent=stateText(row)+(live?' · '+live.groups.get(row.id).length+' selectable now':'');
      const measured=measuredByProvider.get(row.id);
      entry.allowance.hidden=!measured.length;entry.allowance.textContent=measured.map(q=>q.left.toLocaleString('en-US',{maximumFractionDigits:2})+' / '+q.total.toLocaleString('en-US',{maximumFractionDigits:2})+' '+q.label+(q.currency?' '+q.currency:'')+' left').join(' · ');
      edge.dataset.state=row.state;edge.dataset.selected=String(isSelected);edge.setAttribute('stroke-width',edgeWidth(row,current));
      edge.setAttribute('stroke-dasharray',row.state==='unknown'?'4 7':row.state==='zero'?'2 9':'none');
    }
    if(details){
      const row=atlasProvider(current,selected);
      details.provider.textContent=row.label;
      const g=providerPublicGuidance(row.id);details.guidance.hidden=!g;
      if(g){details.guidanceText.textContent=g.text;details.guidanceDate.textContent='Published guidance · checked '+g.reviewed+' · not an account-specific verification.';details.guidanceLink.href=g.url;}

      details.state.textContent=stateText(row)+(row.connectionCount==null&&row.configured!==null?(row.configured?' · configured in snapshot':' · unconfigured in snapshot'):'');
      const routes=live?.groups.get(row.id)??null,signature=JSON.stringify([row.id,routes]);
      if(liveSignature!==signature){
       liveSignature=signature;details.liveModels.replaceChildren();details.liveModels.hidden=!live;
       if(routes){
        details.liveModels.append(element(doc,'h3','',routes.length?routes.length+' selectable hosted model'+(routes.length===1?'':'s'):'No selectable model in this live check'));
        for(const model of routes.slice(0,12)){
         const b=element(doc,'button','ma-model-more',model);b.type='button';
         b.setAttribute('aria-label','Open '+model+' in Ask AI');
         b.onclick=()=>{const fresh=groupLiveProviderRoutes(liveResult,now());
          if(fresh?.groups.get(row.id).includes(model)&&onUseModel(model)!==false){details.liveStatus.textContent='';return;}
          details.liveStatus.textContent='This model’s live availability has expired or changed. Refresh provider readings or reopen Ask AI to select a current free route.';
         };
         details.liveModels.append(b);
        }
        if(routes.length>12)details.liveModels.append(element(doc,'small','','Open Ask AI for the remaining models.'));
       }
      }

      details.attempts.textContent=showCount(row.attempts);details.successes.textContent=showCount(row.successes);details.tokens.textContent=showCount(row.tokens);
      details.rate.textContent=row.attempts>0?(row.successes/row.attempts*100).toFixed(1)+'%':'—';
      details.share.textContent=row.share===null?'—':(row.share*100).toFixed(1)+'%';
      for(const [stat,value] of [[details.attempts,row.attempts],[details.successes,row.successes],[details.tokens,row.tokens],[details.rate,row.attempts>0?row.successes:null],[details.share,row.share]])stat.parentElement.hidden=value===null;
      const measured=measuredByProvider.get(row.id),limitSignature=JSON.stringify([row.id,measured,current.fresh]);
      details.allowances.hidden=!measured.length;
      if(allowanceSignature!==limitSignature){allowanceSignature=limitSignature;details.allowances.replaceChildren();
      for(const q of measured){
        const wrap=element(doc,'div','ma-limit'),title=element(doc,'span','ma-limit-label',q.label);
        const num=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
        const value=element(doc,'strong','ma-limit-value',num(q.left)+' / '+num(q.total)+(q.currency?' '+q.currency:'')+' left');
        const meter=element(doc,'meter','ma-limit-meter');meter.min=0;meter.max=q.total;meter.value=q.left;
        meter.setAttribute('aria-label',q.label+' remaining at last read');
        const when=element(doc,'small','ma-limit-reset',(!current.fresh||q.expired?'Dated reading · ':'')+
          (q.reset===null?'Reset unknown':q.expired?'Reset passed':new Date(q.reset).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})));
        wrap.append(title,value,meter,when);details.allowances.append(wrap);
      }}
      renderModels();
      details.source.textContent=current.observedAt?(current.source==='hosted_omniroute_saved_usage'?'Hosted OmniRoute retained connection log':'Recorded OmniRoute log')+
        ' · '+new Date(current.observedAt).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+
        ' · '+current.coverage+' coverage. Connection checks excluded in hosted reports. Quota and eligibility are separate.':'No current authenticated activity report. A missing reading is not zero or offline.';
    }
  }
  function select(id){if(!byId.has(id))return;if(details&&selected!==id)details.liveStatus.textContent='';selected=id;paint();onSelect(id);}
  return {setLiveRoutes(result){if(liveResult===result)return;liveResult=result;paint();},update(report,shouldPaint=true,retained=false){current=hostedOnly||report?.source==='hosted_omniroute_saved_usage'?deriveHostedAtlas(report,now()):deriveAtlas(report,now());if(retained&&current.observedAt)current={...current,fresh:false};if(shouldPaint)paint();return current;},select,
    openModels(query='',tab='catalog'){if(details){details.modelSummary.parentElement.open=true;modelTab=tab==='logged'?'logged':'catalog';details.input.value=typeof query==='string'?query.slice(0,180):'';modelLimit=30;renderModels();details.input.focus({preventScroll:true});details.modelSummary.scrollIntoView({block:'nearest'});}},
    getModel:()=>current,getSelected:()=>selected};
}

// Optional authenticated workspace model receipt detail must reconcile exactly with the
// corresponding already-validated provider totals. Unknown detail stays hidden.
export function employeeModelUsage(detail,rows,observedAt){
 if(!Array.isArray(detail)||detail.length>100)return null;
 const groups=new Map(rows.map(r=>[r.provider,[]])),seen=new Set();
 for(const m of detail){
  const group=groups.get(m?.provider),key=m?.provider+':'+m?.model;
  if(!group||Object.keys(m).filter(k=>k!=='outputs_24h').sort().join(',')!=='input_tokens,last_output_at,model,output_tokens,outputs,provider'||
     (Object.hasOwn(m,'outputs_24h')&&(!validCount(m.outputs_24h)||m.outputs_24h>m.outputs||(m.outputs_24h>0)!==(m.last_output_at>=observedAt-86400000)))||
     !/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(m.model||'')||seen.has(key)||
     ![m.outputs,m.input_tokens,m.output_tokens].every(x=>validCount(x)&&x>0)||!Number.isSafeInteger(m.last_output_at)||
     m.last_output_at<observedAt-30*86400000||m.last_output_at>observedAt)return null;
  seen.add(key);group.push(m);
 }
 for(const r of rows){
  const g=groups.get(r.provider);
  if(g.reduce((n,m)=>n+m.outputs,0)!==r.outputCount)return null;
  if(validCount(r.outputCount24h)){if(g.some(m=>!validCount(m.outputs_24h))||g.reduce((n,m)=>n+m.outputs_24h,0)!==r.outputCount24h)return null;}
  else if(g.some(m=>Object.hasOwn(m,'outputs_24h')))return null;
  if(g.length&&(g.reduce((n,m)=>n+m.input_tokens,0)!==r.receiptInput||g.reduce((n,m)=>n+m.output_tokens,0)!==r.receiptOutput||
    Math.max(...g.map(m=>m.last_output_at))!==r.lastOutputAt))return null;
  g.sort((a,b)=>b.outputs-a.outputs||b.last_output_at-a.last_output_at||a.model.localeCompare(b.model));
 }
 return groups;
}
// Optional authenticated workspace dispatch detail uses the identical rolling 24h window.
// Missing or mismatched detail is unknown, never fabricated as zero.
export function employeeModelDispatches(detail,rows){
 if(!Array.isArray(detail)||detail.length>100||rows.some(r=>!validCount(r.dispatchCount24h)))return null;
 const groups=new Map(rows.map(r=>[r.provider,[]])),seen=new Set();
 for(const m of detail){
  const group=groups.get(m?.provider),key=m?.provider+':'+m?.model;
  if(!group||Object.keys(m).sort().join(',')!=='attempts,model,provider'||
     !/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(m.model||'')||seen.has(key)||!validCount(m.attempts)||m.attempts<1)return null;
  seen.add(key);group.push(m);
 }
 for(const r of rows)if(groups.get(r.provider).reduce((n,m)=>n+m.attempts,0)!==r.dispatchCount24h)return null;
 return groups;
}
export function employeeModelActivity(r){
 const receipts=new Map((r.receiptModels||[]).map(m=>[m.model,m])),attempts=new Map((r.dispatchModels||[]).map(m=>[m.model,m.attempts]));
 return Array.from(new Set([...receipts.keys(),...attempts.keys()])).map(model=>({model,attempts:r.dispatchModels?attempts.get(model)??0:null,receipt:receipts.get(model)??null,receiptsKnown:Array.isArray(r.receiptModels),outputs24h:Array.isArray(r.receiptModels)&&validCount(r.outputCount24h)?receipts.get(model)?.outputs_24h??0:null})).sort((a,b)=>(b.attempts??0)-(a.attempts??0)||(b.receipt?.outputs??0)-(a.receipt?.outputs??0)||a.model.localeCompare(b.model));
}
export function appendEmployeeUsage(doc,make,row,r,time,expanded){
 if(r.chatUsage)row.append(make(doc,'small','rw-provider-output rw-provider-chat-usage',r.chatUsage.replies+' recorded $0 Ask AI '+(r.chatUsage.replies===1?'reply':'replies')+' · '+r.chatUsage.input_tokens.toLocaleString()+' input / '+r.chatUsage.output_tokens.toLocaleString()+' output tokens · Since '+time(r.chatUsage.first_at)+' · Not remaining quota'));
 if(Number.isSafeInteger(r.dispatchCount24h))row.append(make(doc,'small','rw-provider-output',r.dispatchCount24h+' authorized workforce '+(r.dispatchCount24h===1?'attempt':'attempts')+' in 24h · Not account quota'));
 if(validCount(r.outputCount24h))row.append(make(doc,'small','rw-provider-output',r.outputCount24h.toLocaleString()+' verified $0 employee '+(r.outputCount24h===1?'output':'outputs')+' in 24h'));
 if(r.outputCount)row.append(make(doc,'small','rw-provider-output',r.outputCount+' verified $0 employee '+(r.outputCount===1?'output':'outputs')+' in 30d · Last '+time(r.lastOutputAt)+(r.receiptInput!==undefined?' · '+r.receiptInput.toLocaleString()+' input / '+r.receiptOutput.toLocaleString()+' output tokens':'')));
 const activity=employeeModelActivity(r);if(!activity.length)return;
 const details=make(doc,'details','rw-employee-model-usage');details.dataset.provider=r.provider;details.open=expanded;details.style.cssText='grid-column:1/-1;min-width:0';
 details.append(make(doc,'summary','','Models used for employee work'));
 const list=make(doc,'div','rw-tool-list');
 for(const m of activity){
  const stats=[];if(m.attempts!==null)stats.push(m.attempts.toLocaleString()+' authorized attempts in 24h');
  if(m.outputs24h!==null)stats.push(m.outputs24h.toLocaleString()+' verified $0 outputs in 24h');
  if(m.receipt)stats.push(m.receipt.outputs.toLocaleString()+' verified $0 outputs in 30d',m.receipt.input_tokens.toLocaleString()+' input / '+m.receipt.output_tokens.toLocaleString()+' output tokens');
  else if(m.receiptsKnown)stats.push('0 verified $0 outputs in 30d');
  const item=make(doc,'div','rw-employee-model-row'),name=make(doc,'strong','',m.model),usage=make(doc,'small','',stats.join(' · '));
  item.style.cssText='display:grid;grid-template-columns:minmax(0,1fr);gap:4px;padding:8px 0;border-top:1px solid var(--rw-border,#2d4052)';name.style.overflowWrap='anywhere';usage.style.cssText='grid-column:1;grid-row:auto;justify-self:start';const copyBtn=make(doc,'button','rw-button','Copy ID');copyBtn.onclick=async()=>{try{await doc.defaultView.navigator.clipboard.writeText(m.model);copyBtn.textContent='Copied';}catch(e){copyBtn.textContent='Copy unavailable';}};item.append(name,usage,copyBtn);list.append(item);
 }
 details.append(list);row.append(details);
}

const ADMISSION_PROVIDERS=Object.freeze(['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface']);
const ADMISSION_OPTIONAL_PROVIDERS=Object.freeze(['bazaarlink','kilo','requesty','clodfree','orcafree']);
const ALL_ADMISSION_PROVIDERS=Object.freeze([...ADMISSION_PROVIDERS,...ADMISSION_OPTIONAL_PROVIDERS]);
const GEMINI_CONFIG_STATES=new Set(['model_not_enabled','inference_key_format_unconfirmed','monitor_project_unconfigured','monitor_identity_unconfirmed','monitor_credential_unconfigured','configured']);
const GEMINI_BINDING_STATES=new Set(['connection_identity_mismatch','metadata_token_unavailable','free_status_token_unavailable','key_lookup_unavailable','key_lookup_mismatch','free_status_unavailable','project_identity_unavailable','project_identity_mismatch','project_not_unbilled','catalog_unavailable','model_not_listed','proof_unconfirmed','verified']);
function validGeminiSetup(s,observedAt){
 return s&&Object.keys(s).sort().join(',')==='configuration,last_binding_checked_at,last_binding_state'&&GEMINI_CONFIG_STATES.has(s.configuration)&&
  (s.last_binding_state===null?s.last_binding_checked_at===null:GEMINI_BINDING_STATES.has(s.last_binding_state)&&Number.isSafeInteger(s.last_binding_checked_at)&&s.last_binding_checked_at>0&&s.last_binding_checked_at<=observedAt);
}
// Only provider-level metering, never conversation history. Older chat
// receipts expire and are not reconstructed; presence denotes recorded use.
export function recordedChatUsage(data,now=Date.now()){
 const day=86400000,validProviders=ALL_ADMISSION_PROVIDERS;
 if(data?.source!=='private_hosted_chat_recorded_usage'||Object.keys(data).sort().join(',')!=='observed_at,rows,source,window_start'||
   !Number.isSafeInteger(data.observed_at)||data.observed_at>now+5000||now-data.observed_at>120000||
   data.window_start!==(Math.floor(data.observed_at/day)-29)*day||!Array.isArray(data.rows)||data.rows.length>validProviders.length)return null;
 const rows=new Map();
 for(const r of data.rows){
  if(!r||Object.keys(r).sort().join(',')!=='first_at,input_tokens,last_at,output_tokens,provider,replies'||!validProviders.includes(r.provider)||rows.has(r.provider)||
    ![r.replies,r.input_tokens,r.output_tokens,r.first_at,r.last_at].every(x=>Number.isSafeInteger(x)&&x>0)||
    r.input_tokens<r.replies||r.output_tokens<r.replies||r.first_at<data.window_start||r.first_at>r.last_at||r.last_at>data.observed_at)return null;
  rows.set(r.provider,r);
 }
 return rows;
}
export function hostedAdmissionEvidence(doc,now=Date.now()){
 if(doc?.source!=='private_hosted_route_admission'||Object.keys(doc).filter(k=>!['model_receipts_30d','model_dispatches_24h','chat_recorded_usage','catalog_readiness','gemini_extra_models'].includes(k)).sort().join(',')!=='catalog_observed_at,mac_required,observed_at,providers,source,stop_open'||doc.mac_required!==false||typeof doc.stop_open!=='boolean'||
  !Number.isSafeInteger(doc.observed_at)||doc.observed_at>now+5000||now-doc.observed_at>120000||
  !Array.isArray(doc.providers)||doc.providers.length<ADMISSION_PROVIDERS.length||doc.providers.length>ALL_ADMISSION_PROVIDERS.length)return null;
 const at=doc.catalog_observed_at;
 if(at!==null&&(!Number.isSafeInteger(at)||at>doc.observed_at||doc.observed_at-at>45000))return null;
 const seen=new Set(),rows=[];
 for(const r of doc.providers){
  const n=r?.verified_policy_routes,h=r?.held_routes,q=r?.selectable_routes,retry=r?.cooldown_retry_at,pausedAt=r?.owner_paused_at;
  const setupPresent=Object.hasOwn(r||{},'setup');
  if(setupPresent&&(r.provider!=='gemini'||!validGeminiSetup(r.setup,doc.observed_at)))return null;
  const priorCheck=Object.hasOwn(r||{},'last_free_check_at')?r.last_free_check_at:null;
  if(Object.hasOwn(r||{},'last_free_check_at')&&(!['gemini','openrouter','cloudflare-ai'].includes(r.provider)||!Number.isSafeInteger(priorCheck)||priorCheck<1||priorCheck>doc.observed_at))return null;
  const dispatchCount=r?.dispatch_count_24h;
  if(Object.hasOwn(r||{},'dispatch_count_24h')&&!validCount(dispatchCount))return null;
  const outputCount24h=r?.output_count_24h;
  if(Object.hasOwn(r||{},'output_count_24h')&&(!validCount(outputCount24h)||outputCount24h>r.output_count_30d||(outputCount24h>0)!==(r.last_output_at>=doc.observed_at-86400000)))return null;
  const keys=Object.keys(r||{}).filter(k=>k!=='output_count_24h'&&k!=='setup'&&k!=='last_free_check_at'&&k!=='dispatch_count_24h'&&k!=='workforce_only').sort().join(','),receiptTokens=Object.hasOwn(r||{},'tokens_input_30d')||Object.hasOwn(r||{},'tokens_output_30d');
  if(!ALL_ADMISSION_PROVIDERS.includes(r?.provider)||(['kilo','requesty','clodfree','orcafree'].includes(r.provider)?r.workforce_only!==true:Object.hasOwn(r,'workforce_only'))||keys!==(receiptTokens?'cooldown_retry_at,held_routes,last_output_at,output_count_30d,owner_paused_at,provider,selectable_routes,state,tokens_input_30d,tokens_output_30d,verified_policy_routes':'cooldown_retry_at,held_routes,last_output_at,output_count_30d,owner_paused_at,provider,selectable_routes,state,verified_policy_routes')||seen.has(r.provider)||!validCount(n)||n>100||!validCount(h)||h>n||
   (at===null?q!==null:!validCount(q)||q>n-h||(pausedAt!==null&&q!==0))||
   (pausedAt!==null&&(!Number.isSafeInteger(pausedAt)||pausedAt<1||pausedAt>doc.observed_at))||
   (h===0?retry!==null:!Number.isSafeInteger(retry)||retry<=doc.observed_at||retry<=now)||
   !validCount(r.output_count_30d)||(r.output_count_30d===0?r.last_output_at!==null:!Number.isSafeInteger(r.last_output_at)||r.last_output_at<doc.observed_at-30*86400000||r.last_output_at>doc.observed_at))return null;
  if(receiptTokens&&!((r.tokens_input_30d===null&&r.tokens_output_30d===null)||(r.output_count_30d>0&&validCount(r.tokens_input_30d)&&r.tokens_input_30d>0&&validCount(r.tokens_output_30d)&&r.tokens_output_30d>0)))return null;
  const expected=!doc.stop_open?'stopped':pausedAt!==null?'owner_paused':n===0?'no_current_free_policy':h===n?'cooldown':
   q>0?'selectable':at===null?'awaiting_live_check':'not_advertised';
  if(r.state!==expected)return null;
  seen.add(r.provider);rows.push({provider:r.provider,...(r.workforce_only?{workforceOnly:true}:{}),policy:n,held:h,selectable:q,state:expected,retry,outputCount:r.output_count_30d,lastOutputAt:r.last_output_at,pausedAt,...(outputCount24h!==undefined?{outputCount24h}:{}),...(dispatchCount!==undefined?{dispatchCount24h:dispatchCount}:{}),...(priorCheck!==null?{lastFreeCheckAt:priorCheck}:{}),...(receiptTokens&&r.tokens_input_30d!==null?{receiptInput:r.tokens_input_30d,receiptOutput:r.tokens_output_30d}:{})});
 }
 if(!ADMISSION_PROVIDERS.every(p=>seen.has(p)))return null;
 const extras=doc.gemini_extra_models;
 if(extras!==undefined&&(!Array.isArray(extras)||extras.length!==2||new Set(extras.map(r=>r?.route)).size!==2||
  extras.some(r=>!['gemini/gemma-4-26b-a4b-it','gemini/gemma-4-31b-it'].includes(r?.route)||Object.keys(r).sort().join(',')!=='policy_verified,route,selectable'||typeof r.policy_verified!=='boolean'||(at===null?r.selectable!==null:typeof r.selectable!=='boolean')||(r.selectable===true&&(!r.policy_verified||!doc.stop_open)))))return null;
 const readiness=doc.catalog_readiness;
 if(readiness!==undefined&&(Object.keys(readiness||{}).sort().join(',')!=='independent_current,service_maintained'||readiness.service_maintained!==true||
   typeof readiness.independent_current!=='boolean'||readiness.independent_current&&(!doc.stop_open||at===null||!rows.some(r=>r.selectable>0))))return null;

 // A live catalog cannot remain advertised after the underlying proof expires.
 if(at!==null&&now-at>45000)return null;
 const usage=employeeModelUsage(doc.model_receipts_30d,rows,doc.observed_at);if(usage)for(const r of rows)r.receiptModels=usage.get(r.provider);
 const dispatch=employeeModelDispatches(doc.model_dispatches_24h,rows);if(dispatch)for(const r of rows)r.dispatchModels=dispatch.get(r.provider);
 const chat=recordedChatUsage(doc.chat_recorded_usage,now);if(chat)for(const r of rows)r.chatUsage=chat.get(r.provider);
 return {observedAt:doc.observed_at,catalogAt:at,rows,stopOpen:doc.stop_open,independentCatalog:readiness?.independent_current??null};
}

// Inventory, recent account limits and route admission expire independently.
export function providerCards(usage,admission,at,{historical=false}={}){
 const limits=measuredHostedLimits(usage,at);
 const inventory=usage?.connectionInventory;
 const valid=!historical&&admission&&at-admission.observedAt<=120000&&
  (admission.catalogAt===null||at-admission.catalogAt<=45000)&&
  !admission.rows.some(r=>r.retry!==null&&r.retry<=at);
 const rows=Object.keys(providerLabels).filter(provider=>!['bazaarlink','kilo','requesty','clodfree','orcafree'].includes(provider)||(valid||historical&&admission)&&admission.rows.some(r=>r.provider===provider)).map(provider=>{
  const id=provider==='cloudflare-ai'?'cloudflare':provider;
  const saved=inventory?.map.get(id);
  const route=(valid||historical&&admission)&&admission.rows.find(r=>r.provider===provider);
  const connection=['kilo','requesty','clodfree','orcafree'].includes(provider)?'Public workforce tasks only · no private chat':provider==='bazaarlink'?(route?.policy>0?'Verified native candidate connection':'Candidate · current native connection unverified'):!saved?'Inventory unavailable':!saved.connectionCount?'Not connected':
   saved.enabledCount===null?'Connected · enabled state unknown':saved.enabledCount===0?'Disabled':
   saved.enabledCount===1&&saved.connectionCount===1?'Enabled':saved.enabledCount+' of '+saved.connectionCount+' enabled';
  return {provider,connection,id,limits:limits.filter(q=>q.provider===id),
   ...(route||{state:'unknown',retry:null,pausedAt:null})};
 });
 return {rows,enabled:inventory?.enabledUnknown?null:inventory?.enabled??null,
  selectable:!valid||admission.stopOpen&&admission.catalogAt===null?null:rows.filter(r=>r.state==='selectable').length,
  selectableModels:!valid||admission.stopOpen&&admission.catalogAt===null?null:!admission.stopOpen?0:rows.every(r=>validCount(r.selectable))?rows.reduce((sum,r)=>sum+r.selectable,0):null,
  outputs:valid||historical&&admission?rows.reduce((sum,r)=>sum+(r.outputCount??0),0):null,
  measured:new Set(limits.map(q=>q.provider)).size||null,valid:!!valid};
}
export const providerLabels=Object.freeze({'gemini':'Gemini','groq':'Groq','openrouter':'OpenRouter','cloudflare-ai':'Cloudflare AI','nvidia':'NVIDIA','mistral':'Mistral','cohere':'Cohere','sambanova':'SambaNova','huggingface':'Hugging Face','bazaarlink':'BazaarLink','kilo':'Kilo Gateway','requesty':'Requesty','clodfree':'CLōD','orcafree':'OrcaRouter'});


export function hostedRouteEvidence(doc,now=Date.now()){
 const route=/^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/;
 if(doc?.source!=='registered_private_railway_chat'||doc.transport!=='hosted_omniroute'||doc.mac_required!==false||
  typeof doc.online!=='boolean'||!Array.isArray(doc.models)||doc.models.length>100||
  doc.models.some(m=>typeof m!=='string'||!route.test(m))||new Set(doc.models).size!==doc.models.length)return null;
 if(doc.stopped===true)return !doc.online&&!doc.models.length?{state:'stopped',models:[]}:null;
 if(doc.online!==true||!doc.models.length||!Number.isSafeInteger(doc.last_seen_at)||
  doc.last_seen_at>now+5000||now-doc.last_seen_at>45000)return {state:'unknown',models:[]};
 return {state:'selectable',models:doc.models.slice(),observedAt:doc.last_seen_at};
}

// Home shares ordinary signed-in readiness with the provider directory but
// never sends a prompt. Keep the controller separate from the large reviewed
// workspace source snapshot; its user-visible state is always live or unknown.
export function mountHomeRouteReadiness({doc,win,now,active,ledger,readRoutes,requestRoutes,parseRoutes,value,note,onDemand=()=>{}}){
 let view=null,lastView=null,ctl=null,retryAt=0,timer=null,measured=null;
 const canRead=()=>active()&&!doc.hidden&&ledger()?.enabled!==false,canWake=()=>canRead()&&ledger()?.enabled===true;
 note.setAttribute('role','status');
 function paint(checking=!!ctl){
  const live=view?.state==='selectable'&&Number.isSafeInteger(view.observedAt)&&now()-view.observedAt<=45000;
  const stopped=ledger()?.enabled===false||view?.state==='stopped';
  const label=stopped?'Paused':live?String(view.models.length):'—';
  if(value.textContent!==label)value.textContent=label;
  const detail=(stopped?'STOP active':live?'Across '+new Set(view.models.map(m=>m.split('/')[0])).size+' providers · live catalog':checking?'Checking verified free models':lastView?'Last verified '+lastView.models.length+' models · '+new Date(lastView.observedAt).toLocaleString()+' · current readiness unknown':'No current free-model check')+(measured===null?' · Account limits unknown':' · Account limits verified: '+measured);
  if(note.textContent!==detail)note.textContent=detail;
 }
 function clear(forget=false){ctl?.abort();ctl=null;win.clearTimeout(timer);timer=null;view=null;retryAt=0;if(forget)lastView=null;}
 function accept(checked){view=checked;if(checked?.state==='selectable')lastView=checked;if(checked?.state==='stopped')lastView=null;}
 async function refresh(){
  if(!canRead()||typeof readRoutes!=='function'||typeof requestRoutes!=='function'||ctl||now()<retryAt)return;
  if(view?.state==='selectable'&&now()-view.observedAt<30000)return;
  const controller=new AbortController();ctl=controller;retryAt=now()+45000;
  const current=()=>canRead()&&!controller.signal.aborted&&ctl===controller;
  const deadline=win.setTimeout(()=>controller.abort(),48000);paint(true);
  try{
   let checked=null;try{checked=parseRoutes(await readRoutes(controller.signal),now());}catch{}
   if(!current())return;
   if(checked?.state==='selectable'||checked?.state==='stopped'){accept(checked);paint(false);return;}
   if(!canWake()){view=null;return;}
   onDemand(now());checked=parseRoutes(await requestRoutes(controller.signal),now());
   if(!current())return;
   for(let i=0;i<16&&checked?.state!=='selectable'&&checked?.state!=='stopped';i++){
    if(!current())return;
    await new Promise(resolve=>win.setTimeout(resolve,2200));
    if(!current())return;
    checked=parseRoutes(await readRoutes(controller.signal),now());
   }
   if(current()){accept(checked);paint(false);}
  }catch{if(current())paint(false);}
  finally{
   win.clearTimeout(deadline);
   if(ctl===controller){
    ctl=null;paint();win.clearTimeout(timer);
    if(canRead()&&view?.state!=='stopped'){
     const delay=view?.state==='selectable'?Math.max(1000,Math.min(view.observedAt+45001-now(),45000)):60000;
     timer=win.setTimeout(()=>{paint();void refresh();},delay);
    }
   }
  }
 }
 return {refresh,clear,paint,measured(n){measured=Number.isSafeInteger(n)&&n>=0?n:null;paint();}};
}
