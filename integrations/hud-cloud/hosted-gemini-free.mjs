// Read-only project and API key binding for one free Gemini text route.
// No paid tier, new inference key, default provider, or broad Google scopes.
import {googleServiceToken} from './gemini-cloud-monitoring.mjs';
export const GEMINI_MODEL='gemini-3.5-flash-lite',GEMINI_ROUTE='gemini/'+GEMINI_MODEL;
export const GEMINI_EVIDENCE='google_project_no_billing_v1',GEMINI_FRESH_MS=90000;
const SHA=/^[a-f0-9]{64}$/,ID=/^[A-Za-z0-9_-]{1,128}$/,PROJECT=/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/,KEY=/^(?:AIza[A-Za-z0-9_-]{35}|AQ\.[A-Za-z0-9._-]{21,509})$/;
// Google AI Studio now issues service-account-bound authorization keys in
// addition to standard keys. Shape is input hygiene only; exact LookupKey,
// project identity, no billing, catalog and connection proof remain mandatory.
export const geminiKeyMarkerShape=value=>typeof value==='string'&&/^(?:AIza[A-Za-z0-9_-]{4}|AQ\.[A-Za-z0-9._-]{5})\*{4}[A-Za-z0-9._-]{4}$/.test(value);
const ret=(status,body)=>({status,body});
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('');
// Fixed, non-secret readiness states distinguish missing configuration from
// actual provider proof. Never expose account IDs, model keys or PEM values.
export function geminiConfigurationState(env){
 const project=env.GEMINI_MONITOR_PROJECT;
 if(env.ROVOR_HOSTED_GEMINI_MODEL!==GEMINI_MODEL)return 'model_not_enabled';
 if(!KEY.test(env.GEMINI_API_KEY||''))return 'inference_key_format_unconfirmed';
 if(!PROJECT.test(project||''))return 'monitor_project_unconfigured';
 if(typeof env.GEMINI_MONITOR_SERVICE_ACCOUNT_EMAIL!=='string'||!env.GEMINI_MONITOR_SERVICE_ACCOUNT_EMAIL.endsWith('@'+project+'.iam.gserviceaccount.com'))return 'monitor_identity_unconfirmed';
 if(typeof env.GEMINI_MONITOR_SERVICE_ACCOUNT_KEY!=='string'||!env.GEMINI_MONITOR_SERVICE_ACCOUNT_KEY.includes('BEGIN PRIVATE KEY'))return 'monitor_credential_unconfigured';
 return 'configured';
}
export const geminiConfigured=env=>geminiConfigurationState(env)==='configured';
const GEMINI_CHECK_STATES=new Set(['connection_identity_mismatch','metadata_token_unavailable','free_status_token_unavailable',
 'key_lookup_unavailable','key_lookup_mismatch','free_status_unavailable','project_identity_unavailable','project_identity_mismatch','project_not_unbilled','catalog_unavailable','model_not_listed','proof_unconfirmed','verified']);
async function rememberGeminiCheck(env,now,state){
 if(!GEMINI_CHECK_STATES.has(state))return;
 try{await env.DB.prepare(`INSERT INTO hud_hosted_gemini_setup_status(id,state,checked_at) VALUES(1,?,?)
  ON CONFLICT(id) DO UPDATE SET state=excluded.state,checked_at=excluded.checked_at
  WHERE excluded.checked_at>=hud_hosted_gemini_setup_status.checked_at`).bind(state,now).run();}catch{}
}
export async function geminiSetupSummary(env,now){
 const configuration=geminiConfigurationState(env);
 try{
  const row=await env.DB.prepare('SELECT state,checked_at FROM hud_hosted_gemini_setup_status WHERE id=1').first();
  return {configuration,last_binding_state:row&&GEMINI_CHECK_STATES.has(row.state)?row.state:null,
   last_binding_checked_at:Number.isSafeInteger(row?.checked_at)&&row.checked_at<=now&&row.checked_at>0?row.checked_at:null};
 }catch{return {configuration,last_binding_state:null,last_binding_checked_at:null};}
}
const marker=env=>hash(env.GEMINI_API_KEY.slice(0,8)+'****'+env.GEMINI_API_KEY.slice(-4));
const active=async db=>(await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first())?.enabled===1;
async function readJson(send,url,headers){
 const r=await send(url,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(8000),headers:{Accept:'application/json',...headers}});
 if(r.status!==200||r.redirected===true){await r.body?.cancel();throw Error('gemini_verification_unavailable');}
 const length=Number(r.headers.get('content-length'));
 if(Number.isFinite(length)&&length>100000){await r.body?.cancel();throw Error('gemini_verification_unavailable');}
 const body=await r.text();
 if(body.length>100000)throw Error('gemini_verification_unavailable');
 return JSON.parse(body);
}
async function inspectGeminiFreeProject(env,now,send,tokenProvider=googleServiceToken){
 const configuration=geminiConfigurationState(env);
 if(configuration!=='configured')return {state:configuration,evidence:null};
 const project=env.GEMINI_MONITOR_PROJECT,fail=state=>({state,evidence:null});
 try{
  // The existing exact binding still requires all Google read-only proofs.
  // Keep calls parallel and return only a fixed stage if one fails.
  const [meta,billing]=await Promise.allSettled([
   tokenProvider(env,send,now,'https://www.googleapis.com/auth/cloud-platform.read-only'),
   tokenProvider(env,send,now,'https://www.googleapis.com/auth/cloud-billing.readonly')
  ]);
  if(meta.status!=='fulfilled'||typeof meta.value!=='string'||meta.value.length<20)return fail('metadata_token_unavailable');
  if(billing.status!=='fulfilled'||typeof billing.value!=='string'||billing.value.length<20)return fail('free_status_token_unavailable');
  const authorization={Authorization:'Bearer '+meta.value};
  const [lookupResult,freeResult]=await Promise.allSettled([
   readJson(send,'https://apikeys.googleapis.com/v2/keys:lookupKey?'+new URLSearchParams({keyString:env.GEMINI_API_KEY}),authorization),
   readJson(send,'https://cloudbilling.googleapis.com/v1/projects/'+encodeURIComponent(project)+'/billingInfo',{Authorization:'Bearer '+billing.value})
  ]);
  if(lookupResult.status!=='fulfilled')return fail('key_lookup_unavailable');
  const lookup=lookupResult.value;
  const number=/^projects\/([1-9][0-9]{4,19})\/locations\/global$/.exec(lookup?.parent||'')?.[1];
  if(!number||typeof lookup?.name!=='string'||!lookup.name.startsWith(lookup.parent+'/keys/')||!ID.test(lookup.name.slice((lookup.parent+'/keys/').length)))return fail('key_lookup_mismatch');
  if(freeResult.status!=='fulfilled')return fail('free_status_unavailable');
  const account=freeResult.value;
  let identity;try{identity=await readJson(send,'https://cloudresourcemanager.googleapis.com/v3/projects/'+number,authorization);}catch{return fail('project_identity_unavailable');}
  if(identity?.name!=='projects/'+number||identity.projectId!==project||identity.state!=='ACTIVE')return fail('project_identity_mismatch');
  if(account?.name!=='projects/'+project+'/billingInfo'||account.projectId!==project||account.billingEnabled!==false||
     (Object.hasOwn(account,'billingAccountName')&&account.billingAccountName!==''))return fail('project_not_unbilled');
  let catalog;try{catalog=await readJson(send,'https://generativelanguage.googleapis.com/v1beta/models/'+GEMINI_MODEL,{'x-goog-api-key':env.GEMINI_API_KEY});}catch{return fail('catalog_unavailable');}
  if(catalog?.name!=='models/'+GEMINI_MODEL||!Array.isArray(catalog.supportedGenerationMethods)||!catalog.supportedGenerationMethods.includes('generateContent'))return fail('model_not_listed');
  return {state:'verified',evidence:{project_sha256:await hash(project+'\n'+number),marker:await marker(env),verified_at:now,evidence:GEMINI_EVIDENCE}};
 }catch{return fail('proof_unconfirmed');}
}
export async function verifyGeminiFreeProject(env,now,send,tokenProvider=googleServiceToken){
 return (await inspectGeminiFreeProject(env,now,send,tokenProvider)).evidence;
}
export async function geminiBinding(env,now=Date.now()){
 if(!geminiConfigured(env))return null;
 try{
  const row=await env.DB.prepare('SELECT connection_id,marker,project_sha256,verified_at FROM hud_hosted_gemini_binding WHERE id=1').first();
  if(!row||!ID.test(row.connection_id)||row.marker!==await marker(env)||!SHA.test(row.project_sha256)||!Number.isSafeInteger(row.verified_at)||row.verified_at>now||now-row.verified_at>GEMINI_FRESH_MS)return null;
  return {route:GEMINI_ROUTE,provider:'gemini',actual_model:GEMINI_MODEL,connection_id:row.connection_id,connection_key_marker_sha256:row.marker,project_sha256:row.project_sha256,verified_at:row.verified_at,evidence:GEMINI_EVIDENCE};
 }catch{return null;}
}
export async function prepareGeminiBinding(env,body,now,send=fetch,tokenProvider=googleServiceToken){
 if(!geminiConfigured(env))return ret(409,{error:'gemini_binding_mismatch'});
 if(body?.route!==GEMINI_ROUTE||body.catalog_listed!==true||!ID.test(body.connection_id||'')||
    body.connection_key_marker_sha256!==await marker(env)){
  if(await active(env.DB))await rememberGeminiCheck(env,now,'connection_identity_mismatch');
  return ret(409,{error:'gemini_binding_mismatch'});
 }
 if(!await active(env.DB))return ret(409,{error:'stopped'});
 const inspected=await inspectGeminiFreeProject(env,now,send,tokenProvider),evidence=inspected.evidence;
 if(!evidence){
  await rememberGeminiCheck(env,now,inspected.state);
  // Invalidate a previous matching proof immediately, including on a
  // transport failure. Nothing may use stale billing entitlement.
  await env.DB.prepare('UPDATE hud_hosted_gemini_binding SET verified_at=0 WHERE id=1 AND connection_id=? AND marker=?')
   .bind(body.connection_id,body.connection_key_marker_sha256).run();
  return ret(409,{error:'gemini_free_project_unconfirmed'});
 }
 const result=await env.DB.prepare(`INSERT INTO hud_hosted_gemini_binding(id,connection_id,marker,project_sha256,verified_at)
 SELECT 1,?,?,?,? WHERE (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
 ON CONFLICT(id) DO UPDATE SET verified_at=excluded.verified_at
 WHERE connection_id=excluded.connection_id AND marker=excluded.marker AND project_sha256=excluded.project_sha256`)
 .bind(body.connection_id,evidence.marker,evidence.project_sha256,now).run();
 if(result.meta?.changes!==1){await rememberGeminiCheck(env,now,'proof_unconfirmed');return ret(409,{error:'gemini_binding_changed_or_stopped'});}
 const route=await geminiBinding(env,now);
 const verified=route&&route.connection_id===body.connection_id;
 await rememberGeminiCheck(env,now,verified?'verified':'proof_unconfirmed');
 return verified?ret(200,{route,inference_sent:false}):ret(409,{error:'gemini_binding_unconfirmed'});
}

// Recheck the immutable proof row in the authorization UPDATE itself. A
// concurrent failed billing read must not authorize an older selected proof.
export const geminiAuthorizeSql=`AND (?=0 OR EXISTS(SELECT 1 FROM hud_hosted_gemini_binding g
 WHERE g.id=1 AND g.connection_id=? AND g.marker=? AND g.project_sha256=? AND g.verified_at=? AND g.verified_at>=? AND g.verified_at<=?))`;
export function geminiAuthorizeArgs(route,now){
 return [route.route===GEMINI_ROUTE&&route.project_sha256?1:0,route.connection_id,route.connection_key_marker_sha256||'',route.project_sha256||'',route.verified_at||0,now-GEMINI_FRESH_MS,now];
}
