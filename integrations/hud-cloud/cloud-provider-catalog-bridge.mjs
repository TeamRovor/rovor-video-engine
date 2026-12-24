import {readBoundGeminiLimits,publicBoundGeminiLimits} from './gemini-project-limits.mjs';
import {directProviderCatalog,directCatalogSetupBlocker,directOpenRouterAccountCounter} from './direct-provider-catalog.mjs';
// Read-only, Mac-independent bridge from the EXISTING owner-private Site.
// Never sends prompts, calls chat completions, changes STOP, or grants free-tier
// eligibility. Site D1 and Cloudflare D1 are DISTINCT trust boundaries.
export const CATALOG_PROVIDERS=Object.freeze([
 'gemini','groq','mistral','nvidia','cohere','sambanova',
 'cloudflare-ai','openrouter','huggingface'
]);
const ORIGIN='https://rovor-private-hud.mm98z652cq.chatgpt.site';
const SERVICE=ORIGIN+'/api/ghost/service';
const INTERVAL=300000;
const FRESH=3600000;
const MAX_BODY=110000;
const safeModel=s=>typeof s==='string'&&/^[a-zA-Z0-9@][a-zA-Z0-9_./:@+-]{0,199}$/.test(s);
// An authenticated OpenRouter key counter is evidence of daily free-model
// request capacity, not a provider billing attestation or an admitted route.
const validOpenRouterRequests=q=>q&&typeof q==='object'&&!Array.isArray(q)&&
 Object.keys(q).length===3&&['used','limit','remaining'].every(k=>Object.hasOwn(q,k))&&
 Number.isSafeInteger(q.used)&&Number.isSafeInteger(q.limit)&&
 Number.isSafeInteger(q.remaining)&&q.limit>0&&q.limit<=10000000&&
 q.used>=0&&q.remaining>=0&&q.used+q.remaining===q.limit;
const validTime=n=>Number.isSafeInteger(n)&&n>0;
// The real VPS registration is an independent authority for its own saved
// connection catalog. Do not consult the separate historical Site when the
// registered VPS is the controller, even when its reading is temporarily old.
async function vpsController(db){
 const row=await db.prepare('SELECT origin FROM hud_omni_console WHERE id=1').first();
 return row?.origin==='https://omni.rovordigital.com';
}
const secret=env=>{
 const v=env?.GHOST_SITE_SERVICE_TOKEN;
 return typeof v==='string'&&/^[!-~]{32,1024}$/.test(v)&&
   v!==env.HUD_READER_TOKEN&&v!==env.HUD_WRITER_TOKEN?v:null;
};
// The tag stays in private D1. Its fixed domain separates it from provider
// authentication, and recomputing it requires the currently installed key.
async function quotaCredentialTag(credential){
 const encoder=new TextEncoder();
 const key=await crypto.subtle.importKey('raw',encoder.encode(credential),
  {name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=await crypto.subtle.sign('HMAC',key,
  encoder.encode('rovor/openrouter/free-model-daily-requests/v1'));
 return Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
}
// An independently authenticated account counter is not a model catalog.
// Keep it current on the existing five-minute Worker clock, at most once
// per ten minutes on success, with a durable failure backoff. If the same
// direct key is absent or quarantined, do nothing. No new scheduler or key.
const QUOTA_DAY=86400000,QUOTA_FRESH=15*60000,QUOTA_HISTORY=60*60000;
const QUOTA_STATES=new Set(['checking','ready','counter_unavailable','transport_unavailable','provider_auth_denied','provider_rate_limited','provider_http_unavailable','invalid_catalog_body','invalid_catalog_shape','key_unavailable','stopped_before_read','day_changed_during_read']);
const quotaReply=(state,current=null,last=null,checked_at=null)=>({source:'private_openrouter_account_quota',state,current,last_observed:last,checked_at,model_called:false});
const quotaReading=(row,now)=>{
 const q={used:row.used,limit:row.quota_limit,remaining:row.remaining},at=row.observed_at;
 if(!validOpenRouterRequests(q)||!validTime(at)||at>now||now-at>QUOTA_HISTORY||Math.floor(at/QUOTA_DAY)!==Math.floor(now/QUOTA_DAY))return null;
 return {...q,observed_at:at,resets_at:(Math.floor(at/QUOTA_DAY)+1)*QUOTA_DAY,source:'authenticated_openrouter_key_free_model_daily_requests',scope:'provider_account'};
};
export async function openRouterAccountQuotaStatus(env,now=Date.now()){
 if(!env?.DB||!validTime(now))return quotaReply('unavailable');
 if(directCatalogSetupBlocker(env,'openrouter'))return quotaReply('unconfigured');
 const tag=await quotaCredentialTag(env.OPENROUTER_API_KEY);
 const row=await env.DB.prepare('SELECT * FROM hud_openrouter_account_quota WHERE id=1').first();
 if(!row||row.key_tag!==tag||!QUOTA_STATES.has(row.state))return quotaReply('not_checked');
 const reading=['provider_auth_denied','key_unavailable'].includes(row.state)?null:quotaReading(row,now);
 const current=row.state==='ready'&&reading&&now-reading.observed_at<=QUOTA_FRESH?reading:null;
 return quotaReply(row.state,current,reading,validTime(row.attempted_at)?row.attempted_at:null);
}
export async function refreshOpenRouterAccountQuota(env,now=Date.now(),send=fetch,clock=Date.now){
 if(!env?.DB||!validTime(now))return {state:'unavailable',network_calls:0};
 if(directCatalogSetupBlocker(env,'openrouter'))return {state:'unconfigured',network_calls:0};
 const db=env.DB,tag=await quotaCredentialTag(env.OPENROUTER_API_KEY);
 const claim=await db.prepare(`INSERT INTO hud_openrouter_account_quota(id,key_tag,attempted_at,next_attempt_at,state)
  SELECT 1,?,?,?,'checking' WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
  ON CONFLICT(id) DO UPDATE SET key_tag=excluded.key_tag,attempted_at=excluded.attempted_at,next_attempt_at=excluded.next_attempt_at,state='checking',
   observed_at=CASE WHEN hud_openrouter_account_quota.key_tag=excluded.key_tag THEN hud_openrouter_account_quota.observed_at END,
   used=CASE WHEN hud_openrouter_account_quota.key_tag=excluded.key_tag THEN hud_openrouter_account_quota.used END,
   quota_limit=CASE WHEN hud_openrouter_account_quota.key_tag=excluded.key_tag THEN hud_openrouter_account_quota.quota_limit END,
   remaining=CASE WHEN hud_openrouter_account_quota.key_tag=excluded.key_tag THEN hud_openrouter_account_quota.remaining END
  WHERE hud_openrouter_account_quota.key_tag<>excluded.key_tag OR hud_openrouter_account_quota.next_attempt_at<=excluded.attempted_at`).bind(tag,now,now+20*60000).run();
 if(claim.meta?.changes!==1)return {state:'not_due_or_stopped',network_calls:0};
 let state='stopped_before_read',counter=null,network=0;
 const open=await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first();
 if(open?.enabled===1){
  if(directCatalogSetupBlocker(env,'openrouter')||await quotaCredentialTag(env.OPENROUTER_API_KEY)!==tag)state='key_unavailable';
  else{
   // The preceding rotating catalogue read may have already authenticated
   // this exact account. Reuse its actual same-key, same-day recent counter
   // rather than making a duplicate metadata request on that tick.
   const prior=await db.prepare("SELECT checked_at,status,models_json FROM hud_site_catalog_rows WHERE provider='openrouter'").first();
   let cached=null;try{cached=JSON.parse(prior?.models_json||'null');}catch{}
   if(prior?.status==='catalog_received'&&cached?.source==='direct_provider'&&cached.quota_credential_tag===tag&&
      validOpenRouterRequests(cached.free_model_daily_requests)&&validTime(prior.checked_at)&&prior.checked_at<=now&&now-prior.checked_at<=60000&&
      Math.floor(prior.checked_at/QUOTA_DAY)===Math.floor(now/QUOTA_DAY)){
    state='ready';counter={...cached.free_model_daily_requests,observed_at:prior.checked_at};
   }else{
    network=1;const answer=await directOpenRouterAccountCounter(env,send);
    state=answer.state==='authenticated'?'counter_unavailable':QUOTA_STATES.has(answer.state)?answer.state:'key_unavailable';
    if(answer.state==='authenticated'&&validOpenRouterRequests(answer.counter)){
     const finished=clock();
     if(validTime(finished)&&finished>=now&&finished-now<=60000&&Math.floor(finished/QUOTA_DAY)===Math.floor(now/QUOTA_DAY)){state='ready';counter={...answer.counter,observed_at:finished};}
     else state='day_changed_during_read';
    }
   }
  }
 }
 const clear=['provider_auth_denied','key_unavailable'].includes(state),next=now+(state==='ready'?10:clear?60:20)*60000;
 const saved=counter?await db.prepare(`UPDATE hud_openrouter_account_quota SET state='ready',next_attempt_at=?,observed_at=?,used=?,quota_limit=?,remaining=? WHERE id=1 AND key_tag=? AND attempted_at=? AND state='checking'`).bind(next,counter.observed_at,counter.used,counter.limit,counter.remaining,tag,now).run():
  await db.prepare(`UPDATE hud_openrouter_account_quota SET state=?,next_attempt_at=?,observed_at=CASE WHEN ?=1 THEN NULL ELSE observed_at END,used=CASE WHEN ?=1 THEN NULL ELSE used END,quota_limit=CASE WHEN ?=1 THEN NULL ELSE quota_limit END,remaining=CASE WHEN ?=1 THEN NULL ELSE remaining END WHERE id=1 AND key_tag=? AND attempted_at=? AND state='checking'`).bind(state,next,Number(clear),Number(clear),Number(clear),Number(clear),tag,now).run();
 return {state:saved.meta?.changes===1?state:'readback_unconfirmed',network_calls:network};
}

async function jsonBounded(response){
 if(!response.body)throw Error('invalid_body');
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>MAX_BODY)throw Error('oversized_body');
   chunks.push(value);
  }
 }finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let offset=0;
 for(const part of chunks){bytes.set(part,offset);offset+=part.byteLength;}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
async function siteCall(token,body,send){
 const response=await send(SERVICE,{method:'POST',redirect:'manual',
  headers:{Authorization:'Bearer '+token,Accept:'application/json',
   'Content-Type':'application/json'},
  body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 if(response.status===401||response.status===403)return {error:'site_auth_denied'};
 if(!response.ok){await response.body?.cancel();return {error:'upstream_unavailable'};}
 try{return {value:await jsonBounded(response)};}
 catch{return {error:'invalid_contract'};}
}
async function inspect(env,provider,now,send){
 const key=secret(env);
 if(!key)return {status:'bridge_unconfigured',models:[],siteD1:false};
 try{
  const r=await siteCall(key,{operation:'inventory',provider},send);
  if(r.error)return {status:r.error,models:[],siteD1:false};
  const data=r.value;
  if(data?.provider!==provider||data.status!=='catalog_received'||
     !validTime(data.observed_at)||data.observed_at<now-300000||
     data.observed_at>now+60000||!Array.isArray(data.models)||
     data.models.length>20)
   return {status:'invalid_contract',models:[],siteD1:false};
  const models=[];
  for(const m of data.models){
   if(!safeModel(m?.id))return {status:'invalid_contract',models:[],siteD1:false};
   if(!models.includes(m.id))models.push(m.id);
  }
  // The *inventory* flag alone is not proof that the original Site's D1
  // readback is current. Confirm the exact row through an independent status
  // call. A cached Site check or provider catalog never enables inference.
  if(data.d1_persisted!==true||data.d1_observed_at!==data.observed_at)
   return {status:'site_receipt_missing',models,siteD1:false};
  const checked=await siteCall(key,{operation:'status'},send);
  if(checked.error)return {status:'site_readback_mismatch',models,siteD1:false};
  const state=checked.value;
  const rows=state?.execution_source==='cloud_provider'&&
   Array.isArray(state.providers)?state.providers:[];
  const row=rows.find(x=>x?.provider===provider);
  const valid=row?.last_check?.provider===provider&&
   row.last_check.status==='catalog_received'&&
   row.last_check.observed_at===data.observed_at;
  return {status:valid?'catalog_received':'site_readback_mismatch',
   models,siteD1:valid};
 }catch{return {status:'upstream_unavailable',models:[],siteD1:false};}
}
export async function refreshCatalogBridge(env,now=Date.now(),send=fetch){
 if(!env?.DB||!validTime(now))throw Error('catalog_bridge_unavailable');
 const db=env.DB;
 // Atomic D1 clock rotates at most one provider per native five-minute
 // window. A rolling 300-second lock can skip a clock tick when scheduling
 // jitter makes adjacent invocations less than 300 seconds apart.
 // The D1 row condition remains atomic, so concurrent isolates cannot fan out.
 const windowStart=Math.floor(now/INTERVAL)*INTERVAL;
 const lease=await db.prepare(`INSERT INTO hud_site_catalog_clock(id,next_index,last_started_at)
  VALUES(1,0,?) ON CONFLICT(id) DO UPDATE SET
  next_index=(hud_site_catalog_clock.next_index+1)%9,
  last_started_at=excluded.last_started_at
  WHERE hud_site_catalog_clock.last_started_at<?
  RETURNING next_index`).bind(now,windowStart).first();
 if(!lease)return {state:'interval_not_due',network_calls:0};
 const provider=CATALOG_PROVIDERS[lease.next_index];
 if(!provider)throw Error('catalog_clock_invalid');
 // Prefer the exact provider's own read-only HTTPS catalog when its
 // credential already exists on this Worker. The Site is optional fallback,
 // not a prerequisite for Groq/Gemini or a reason to call completions.
 const observedCredential=provider==='openrouter'?env.OPENROUTER_API_KEY:null;
 const direct=await directProviderCatalog(env,provider,send);
 // Track the missing direct key independently from a denied legacy Site relay.
 // This safe category carries no credential values and never enables inference.
 const directSetupBlocker=direct.status==='unconfigured'?
  (direct.error_category==='missing_account'?'missing_account':'no_provider_key'):null;
 // Preserve historical Site records but do not refresh them as if they
 // were the live VPS. Existing independent direct account checks still run.
 if(direct.status==='unconfigured'&&await vpsController(db))
   return {source:'cloudflare_site_catalog_bridge',provider,state:'hosted_vps_authoritative',network_calls:0,inference_online_verified:false};
 const found=direct.status==='unconfigured'?
  {...await inspect(env,provider,now,send),source:'original_site',error_category:null}:
  {status:direct.status==='catalog_received'?'catalog_received':'upstream_unavailable',
   source:'direct_provider',error_category:direct.error_category||null,
   models:direct.models,siteD1:false,
   ...(provider==='openrouter'&&direct.status==='catalog_received'&&
      validOpenRouterRequests(direct.free_model_daily_requests)?
      {free_model_daily_requests:direct.free_model_daily_requests}:{})};
 // Same scheduled direct provider rotation, not an extra scheduler. Only
 // the exact verified VPS-bound Gemini project can yield effective limits.
 const geminiLimits=provider==='gemini'&&direct.status==='catalog_received'&&await vpsController(db)?
  await readBoundGeminiLimits(env,now,send).catch(()=>null):null;
 const modelsJSON=JSON.stringify({source:found.source,
  error_category:found.error_category,direct_setup_blocker:directSetupBlocker,
  models:found.models,
  ...(geminiLimits?{gemini_project_limits:geminiLimits}:{}),
  ...(found.free_model_daily_requests?
   {free_model_daily_requests:found.free_model_daily_requests,
    quota_credential_tag:await quotaCredentialTag(observedCredential)}:{})});
 const saved=await db.prepare(`INSERT INTO hud_site_catalog_rows
  (provider,checked_at,status,site_d1_verified,models_json)
  VALUES(?,?,?,?,?) ON CONFLICT(provider) DO UPDATE SET
  checked_at=excluded.checked_at,status=excluded.status,
  site_d1_verified=excluded.site_d1_verified,
  models_json=excluded.models_json`)
  .bind(provider,now,found.status,found.siteD1?1:0,modelsJSON).run();
 if(saved.meta?.changes!==1)throw Error('catalog_bridge_write_unconfirmed');
 const row=await db.prepare(`SELECT checked_at,status,site_d1_verified,models_json
  FROM hud_site_catalog_rows WHERE provider=?`).bind(provider).first();
 if(!row||row.checked_at!==now||row.status!==found.status||
  row.site_d1_verified!==(found.siteD1?1:0)||row.models_json!==modelsJSON)
  throw Error('catalog_bridge_readback_unconfirmed');
 return {source:'cloudflare_site_catalog_bridge',provider,
  status:found.status,catalog_source:found.source,
  site_d1_verified:found.siteD1,
  model_count:found.models.length,worker_d1_verified:true,
  inference_online_verified:false,
  openrouter_free_requests_persisted:
   provider==='openrouter'&&!!found.free_model_daily_requests,...(geminiLimits?{gemini_project_limit_state:geminiLimits.state}:{})};
}
export async function catalogBridgeStatus(env,now=Date.now()){
 if(!env?.DB||!validTime(now))throw Error('catalog_bridge_unavailable');
 const rows=(await env.DB.prepare(`SELECT provider,checked_at,status,
  site_d1_verified,models_json FROM hud_site_catalog_rows`).all()).results||[];
 const known=new Map(rows.map(r=>[r.provider,r]));
 const hostedVps=await vpsController(env.DB);
 let savedGeminiLimits=null;
 if(hostedVps)try{const row=known.get('gemini'),record=JSON.parse(row?.models_json||'null');if(record?.source==='direct_provider')savedGeminiLimits=record.gemini_project_limits;}catch{}
 const geminiLimits=hostedVps?await publicBoundGeminiLimits(env,savedGeminiLimits,now):null;

 const currentTag=known.has('openrouter')&&!directCatalogSetupBlocker(env,'openrouter')?
  await quotaCredentialTag(env.OPENROUTER_API_KEY):null;
 const providers=CATALOG_PROVIDERS.map(provider=>{
  const row=known.get(provider);
  let models=[],catalogSource='original_site',directErrorCategory=null,
   directSetupBlocker=null,storedOpenRouterRequests=null;
  if(row)try{
   const value=JSON.parse(row.models_json);
   const list=Array.isArray(value)?value:value?.models;
   if(Array.isArray(list)&&list.length<=20&&list.every(safeModel))models=list;
   if(!Array.isArray(value)&&
      ['no_provider_key','missing_account'].includes(value?.direct_setup_blocker))
    directSetupBlocker=value.direct_setup_blocker;
   if(!Array.isArray(value)&&value?.source==='direct_provider'){
    catalogSource='direct_provider';
    const allowed=['no_provider_key','transport_unavailable',
     'provider_auth_denied','provider_rate_limited',
     'provider_http_unavailable','invalid_catalog_body',
     'invalid_catalog_shape','missing_account','unknown_provider'];
    directErrorCategory=allowed.includes(value.error_category)?value.error_category:null;
    if(provider==='openrouter'&&currentTag&&value.quota_credential_tag===currentTag&&
       validOpenRouterRequests(value.free_model_daily_requests))
     storedOpenRouterRequests=value.free_model_daily_requests;
   }
  }catch{}
  // The live server setup gate is authoritative for CURRENT key presence.
  // The D1 row remains an immutable historic catalog check and its status is
  // never promoted to authentication or inference when a key is newly added.
  directSetupBlocker=directCatalogSetupBlocker(env,provider);
  const checked=validTime(row?.checked_at)?row.checked_at:null;
  // Old Site checks remain in D1 for historical use, not current VPS proof.
  const supersededSite=hostedVps&&catalogSource==='original_site';
  if(supersededSite)models=[];
  // Fail closed after 15 minutes or a UTC-day boundary. This is a private
  // D1-backed quota observation only; Site fleet admission remains unchanged.
  const freshOpenRouterRequests=provider==='openrouter'&&
   catalogSource==='direct_provider'&&directSetupBlocker===null&&
   row?.status==='catalog_received'&&storedOpenRouterRequests!==null&&
   checked!==null&&checked<=now&&now-checked<=FRESH&&
   Math.floor(checked/86400000)===Math.floor(now/86400000)?
   {...storedOpenRouterRequests,observed_at:checked,
    resets_at:(Math.floor(checked/86400000)+1)*86400000,
    source:'authenticated_openrouter_key_free_model_daily_requests',
    scope:'provider_account'}:null;
  return {provider,status:supersededSite?'bridge_unconfigured':row?.status||'never_checked',
   catalog_source:catalogSource,direct_error_category:directErrorCategory,
   direct_setup_blocker:directSetupBlocker,
   checked_at:checked===null?null:new Date(checked).toISOString(),
   freshness:!supersededSite&&checked!==null&&checked<=now&&now-checked<=FRESH?'fresh':'stale_or_unavailable',
   model_count:models.length,models,
   site_d1_verified:!supersededSite&&row?.site_d1_verified===1,
   free_model_daily_requests:freshOpenRouterRequests,
   // This endpoint is intentionally NOT an inference admission source.
   free_billing_verified:false,quota_verified:false,canary_verified:false,
   inference_online_verified:false};
 });
 return {source:'cloudflare_site_catalog_bridge',mac_required:false,
  openrouter_account_quota:await openRouterAccountQuotaStatus(env,now),
  ...(geminiLimits?{gemini_project_limits:geminiLimits}:{}),
  provider_count:providers.length,site_d1_verified_count:providers.filter(x=>x.site_d1_verified&&x.freshness==='fresh').length,
  direct_catalog_received_count:providers.filter(x=>x.catalog_source==='direct_provider'&&
   x.freshness==='fresh'&&x.status==='catalog_received').length,
  inference_online_verified_count:0,providers};
}
