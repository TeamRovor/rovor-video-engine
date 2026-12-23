// Read-only project and API key binding for one free Gemini text route.
// No paid tier, new inference key, default provider, or broad Google scopes.
import {googleServiceToken} from './gemini-cloud-monitoring.mjs';
export const GEMINI_MODEL='gemini-3.5-flash-lite',GEMINI_ROUTE='gemini/'+GEMINI_MODEL;
export const GEMINI_EVIDENCE='google_project_no_billing_v1',GEMINI_FRESH_MS=90000;
const SHA=/^[a-f0-9]{64}$/,ID=/^[A-Za-z0-9_-]{1,128}$/,PROJECT=/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/,KEY=/^AIza[A-Za-z0-9_-]{35}$/;
const ret=(status,body)=>({status,body});
const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),v=>v.toString(16).padStart(2,'0')).join('');
export function geminiConfigured(env){
 const project=env.GEMINI_MONITOR_PROJECT;
 return env.ROVOR_HOSTED_GEMINI_MODEL===GEMINI_MODEL&&PROJECT.test(project||'')&&KEY.test(env.GEMINI_API_KEY||'')&&
 typeof env.GEMINI_MONITOR_SERVICE_ACCOUNT_EMAIL==='string'&&env.GEMINI_MONITOR_SERVICE_ACCOUNT_EMAIL.endsWith('@'+project+'.iam.gserviceaccount.com')&&
 typeof env.GEMINI_MONITOR_SERVICE_ACCOUNT_KEY==='string'&&env.GEMINI_MONITOR_SERVICE_ACCOUNT_KEY.includes('BEGIN PRIVATE KEY');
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
export async function verifyGeminiFreeProject(env,now,send,tokenProvider=googleServiceToken){
 if(!geminiConfigured(env))return null;
 const project=env.GEMINI_MONITOR_PROJECT;
 try{
  // Google documents LookupKey as read-only with cloud-platform.read-only,
  // projects.get as project metadata, and getBillingInfo as billing.readonly.
  // The exact existing key is sent only to Google's fixed official lookup
  // endpoint; redirects, raw responses and credential logging are prohibited.
  const [meta,billing]=await Promise.all([
   tokenProvider(env,send,now,'https://www.googleapis.com/auth/cloud-platform.read-only'),
   tokenProvider(env,send,now,'https://www.googleapis.com/auth/cloud-billing.readonly')
  ]);
  if(typeof meta!=='string'||meta.length<20||typeof billing!=='string'||billing.length<20)return null;
  const authorization={Authorization:'Bearer '+meta};
  const [lookup,account]=await Promise.all([
   readJson(send,'https://apikeys.googleapis.com/v2/keys:lookupKey?'+new URLSearchParams({keyString:env.GEMINI_API_KEY}),authorization),
   readJson(send,'https://cloudbilling.googleapis.com/v1/projects/'+encodeURIComponent(project)+'/billingInfo',{Authorization:'Bearer '+billing})
  ]);
  const number=/^projects\/([1-9][0-9]{4,19})\/locations\/global$/.exec(lookup?.parent||'')?.[1];
  if(!number||typeof lookup?.name!=='string'||!lookup.name.startsWith(lookup.parent+'/keys/')||!ID.test(lookup.name.slice((lookup.parent+'/keys/').length)))return null;
  const identity=await readJson(send,'https://cloudresourcemanager.googleapis.com/v3/projects/'+number,authorization);
  if(identity?.name!=='projects/'+number||identity.projectId!==project||identity.state!=='ACTIVE')return null;
  if(account?.name!=='projects/'+project+'/billingInfo'||account.projectId!==project||account.billingEnabled!==false||
     (Object.hasOwn(account,'billingAccountName')&&account.billingAccountName!==''))return null;
  const catalog=await readJson(send,'https://generativelanguage.googleapis.com/v1beta/models/'+GEMINI_MODEL,{'x-goog-api-key':env.GEMINI_API_KEY});
  if(catalog?.name!=='models/'+GEMINI_MODEL||!Array.isArray(catalog.supportedGenerationMethods)||!catalog.supportedGenerationMethods.includes('generateContent'))return null;
  return {project_sha256:await hash(project+'\n'+number),marker:await marker(env),verified_at:now,evidence:GEMINI_EVIDENCE};
 }catch{return null;}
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
 if(!geminiConfigured(env)||body?.route!==GEMINI_ROUTE||body.catalog_listed!==true||!ID.test(body.connection_id||'')||
    body.connection_key_marker_sha256!==await marker(env))return ret(409,{error:'gemini_binding_mismatch'});
 if(!await active(env.DB))return ret(409,{error:'stopped'});
 const evidence=await verifyGeminiFreeProject(env,now,send,tokenProvider);
 if(!evidence){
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
 if(result.meta?.changes!==1)return ret(409,{error:'gemini_binding_changed_or_stopped'});
 const route=await geminiBinding(env,now);
 return route&&route.connection_id===body.connection_id?ret(200,{route,inference_sent:false}):ret(409,{error:'gemini_binding_unconfirmed'});
}

// Recheck the immutable proof row in the authorization UPDATE itself. A
// concurrent failed billing read must not authorize an older selected proof.
export const geminiAuthorizeSql=`AND (?=0 OR EXISTS(SELECT 1 FROM hud_hosted_gemini_binding g
 WHERE g.id=1 AND g.connection_id=? AND g.marker=? AND g.project_sha256=? AND g.verified_at=? AND g.verified_at>=? AND g.verified_at<=?))`;
export function geminiAuthorizeArgs(route,now){
 return [route.route===GEMINI_ROUTE&&route.project_sha256?1:0,route.connection_id,route.connection_key_marker_sha256||'',route.project_sha256||'',route.verified_at||0,now-GEMINI_FRESH_MS,now];
}
