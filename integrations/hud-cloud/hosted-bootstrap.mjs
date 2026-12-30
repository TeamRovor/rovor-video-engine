import {GEMINI_ROUTE,prepareGeminiBinding} from './hosted-gemini-free.mjs';
import {cloudflareMode,cloudflarePolicy} from './hosted-cloudflare-bootstrap.mjs';
import {CF_ROUTE,CF_FRESH_MS} from './hosted-cloudflare-proof.mjs';
// One bounded public-source pilot candidate. Never generalize a free-tagged
// catalog, trial-only API or user-controlled URL into an approved production route.
// https://openrouter.ai/api/v1/models/google/gemma-4-31b-it:free/endpoints
export const BOOTSTRAP_ROUTE='openrouter/google/gemma-4-31b-it:free';
const MODEL='google/gemma-4-31b-it:free';
export const OPENROUTER_GLM_MODEL='z-ai/glm-5.3:free',OPENROUTER_GLM_ROUTE='openrouter/'+OPENROUTER_GLM_MODEL;
// Fixed exact model+endpoint pairs, not dynamic free aliases. All three
// share the existing OpenRouter account allowance and provider cooldown.
// Model publishers explicitly permit commercial use:
// https://huggingface.co/zai-org/GLM-5.3/blob/main/LICENSE
// NVIDIA-hosted free variants are trial-only even though the weights are open.
// https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf
// https://huggingface.co/PrimeIntellect/INTELLECT-4
// https://ai.google.dev/gemma/docs/gemma_4_license
export const OPENROUTER_TRIAL_ONLY_ROUTES=Object.freeze(['openrouter/nvidia/nemotron-3.5-lightning:free','openrouter/nvidia/nemotron-3-ultra-550b-a55b:free']);
export const OPENROUTER_EXTRA_SPECS=Object.freeze([
 [OPENROUTER_GLM_MODEL,'decart/fp4','Decart'],
 ['prime-intellect/intellect-4:free','primeintellect/mxfp8','PrimeIntellect'],
 ['google/gemma-4-26b-a4b-it:free','google-ai-studio','Google AI Studio']
].map(([model,tag,provider])=>Object.freeze({route:'openrouter/'+model,model,tag,provider})));
export const openRouterExtraSpec=route=>OPENROUTER_EXTRA_SPECS.find(s=>s.route===route);
export const isOpenRouterExtraRoute=route=>!!openRouterExtraSpec(route);
export const OPENROUTER_EXTRA_SQL=OPENROUTER_EXTRA_SPECS.map(s=>"'"+s.route+"'").join(',');
// Decart's hosted terms limit sharing generated output with third parties.
// Use GLM 5.3 only for internal independent review, not client-ready copy.
// https://cogito.decart.ai/legal/terms.pdf section 3.6(c)
export const isOpenRouterExtraProducerRoute=route=>isOpenRouterExtraRoute(route)&&route!==OPENROUTER_GLM_ROUTE;
export const OPENROUTER_EXTRA_PRODUCER_SQL=OPENROUTER_EXTRA_SPECS.filter(s=>isOpenRouterExtraProducerRoute(s.route)).map(s=>"'"+s.route+"'").join(',');

const ENDPOINT='https://openrouter.ai/api/v1/models/google/gemma-4-31b-it:free/endpoints';
const FRESH=300000, TOKEN=/^[a-f0-9]{64}$/, ID=/^[a-zA-Z0-9_-]{1,128}$/;
const ret=(status,body)=>({status,body});
async function checkPrice(send,spec=null){
 // Workers' 2026-10-24 compatibility date does not support redirect:'error'.
 // Use manual mode and reject every non-200/redirected response instead.
 // The exact fixed public endpoint receives no credentials or job data.
 const r=await send(spec?'https://openrouter.ai/api/v1/models/'+spec.model+'/endpoints':ENDPOINT,{method:'GET',redirect:'manual',headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
 if(r.status!==200||r.redirected===true){await r.body?.cancel();return false;}
 const text=await r.text();
 if(text.length>100000)return false;
 const d=JSON.parse(text)?.data;
 const model=spec?.model??MODEL;
 if(d?.id!==model||!Array.isArray(d.endpoints)||d.endpoints.length!==1)return false;
 const ep=d.endpoints[0],p=ep?.pricing;
 return ep?.model_id===model&&ep.tag===(spec?.tag??'google-ai-studio')&&ep.provider_name===(spec?.provider??'Google AI Studio')&&ep.status===0&&
  p&&p.prompt==='0'&&p.completion==='0'&&Object.entries(p).every(([k,v])=>k==='discount'?v===0:(typeof v==='string'||typeof v==='number')&&/^0(?:\.0+)?$/.test(String(v)));
}
export async function bootstrapPolicy(db,now=Date.now(),env={}){
 const [r,cf,extraRows]=await Promise.all([db.prepare('SELECT * FROM hud_hosted_bootstrap_route WHERE id=1').first(),cloudflarePolicy(db,now,env.ROVOR_HOSTED_CF_EXTRA_MODELS==='1'),db.prepare('SELECT * FROM hud_hosted_openrouter_extra_routes_v2').all()]);
 const fresh=x=>x?.activated_at&&x.verified_at>0&&x.verified_at<=now&&now-x.verified_at<=FRESH;
 const primary=fresh(r)?[{route:BOOTSTRAP_ROUTE,provider:'openrouter',actual_model:MODEL,connection_id:r.connection_id,connection_key_marker_sha256:r.marker}]:[];
 const extra=OPENROUTER_EXTRA_SPECS.flatMap(spec=>{
  const x=(extraRows.results||[]).find(y=>y.route===spec.route);
  return fresh(x)&&r?.activated_at&&x.connection_id===r.connection_id&&x.marker===r.marker?[{route:spec.route,provider:'openrouter',actual_model:spec.model,connection_id:x.connection_id,connection_key_marker_sha256:x.marker,workforce_only:true}]:[];
 });
 return [...primary,...extra,...cf];
}
export async function bootstrapMode(db){
 const row=await db.prepare('SELECT activated_at FROM hud_hosted_bootstrap_route WHERE id=1').first();
 return (Number.isSafeInteger(row?.activated_at)&&row.activated_at>0)||await cloudflareMode(db);
}
const GROQ_MODEL='openai/gpt-oss-20b', GROQ_ROUTE='groq/'+GROQ_MODEL;
// The actual ROVOR Groq Free organization confirmed these exact models
// allowed with distinct model-level 100 RPD / 200k TPD entries. Retain the
// primary key binding and all account cooldowns; native gateway catalog and
// restricted connection/model key proof are still required before inference.
// Groq currently lists Qwen 3.8 27B as evaluation-only Preview, not
// production. Retain its connection, native catalog and past receipts,
// but do not admit new production calls until provider classification changes.
// https://console.groq.com/docs/models#preview-models
export const GROQ_PREVIEW_ONLY_ROUTES=Object.freeze(['groq/qwen/qwen3.8-27b']);
export const GROQ_EXTRA_MODELS=Object.freeze(['openai/gpt-oss-120b']);
export const GROQ_EXTRA_ROUTES=Object.freeze(GROQ_EXTRA_MODELS.map(m=>'groq/'+m));
export const groqExtraBindings=(env,primary)=>env.ROVOR_HOSTED_GROQ_EXTRA_MODELS==='1'&&primary?.route===GROQ_ROUTE&&primary.provider==='groq'
 ?GROQ_EXTRA_MODELS.map(actual_model=>({...primary,route:'groq/'+actual_model,actual_model})):[];

export function groqConfigured(env){
 return env.ROVOR_HOSTED_GROQ_MODEL===GROQ_MODEL&&/^gsk_[A-Za-z0-9]{24,128}$/.test(env.GROQ_HUD_API_KEY||'');
}
async function groqMarker(env){
 const key=env.GROQ_HUD_API_KEY;
 const bytes=new TextEncoder().encode(key.slice(0,8)+'****'+key.slice(-4));
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function groqBinding(env){
 if(!groqConfigured(env))return null;
 try{
  const r=await env.DB.prepare('SELECT connection_id,marker FROM hud_hosted_groq_binding WHERE id=1').first();
  if(r&&ID.test(r.connection_id)&&r.marker===await groqMarker(env))
   return {route:GROQ_ROUTE,provider:'groq',actual_model:GROQ_MODEL,connection_id:r.connection_id,connection_key_marker_sha256:r.marker};
 }catch{/* A missing migration must not interrupt other routes. */}
 return null;
}
async function bindGroq(env,body,now,send){
 if(!groqConfigured(env)||!await bootstrapMode(env.DB)||body.catalog_listed!==true||
    !ID.test(body.connection_id||'')||body.connection_key_marker_sha256!==await groqMarker(env))
  return ret(409,{error:'groq_binding_mismatch'});
 const open=await env.DB.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first();
 if(open?.enabled!==1)return ret(409,{error:'stopped'});
 const res=await send('https://api.groq.com/openai/v1/models',{redirect:'manual',signal:AbortSignal.timeout(7000),
  headers:{Authorization:'Bearer '+env.GROQ_HUD_API_KEY,Accept:'application/json'}});
 if(res.status!==200||res.redirected){await res.body?.cancel();return ret(409,{error:'groq_catalog_unavailable'});}
 const {data}=await res.json();
 if(!Array.isArray(data)||!data.some(m=>m?.id===GROQ_MODEL&&m.active===true))
  return ret(409,{error:'groq_model_unavailable'});
 await env.DB.prepare(`INSERT OR IGNORE INTO hud_hosted_groq_binding(id,connection_id,marker,bound_at)
  SELECT 1,?,?,? WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)`)
  .bind(body.connection_id,body.connection_key_marker_sha256,now).run();
 const route=await groqBinding(env);
 return route&&route.connection_id===body.connection_id?ret(200,{route,inference_sent:false}):ret(409,{error:'groq_binding_unconfirmed'});
}
export async function prepareBootstrap(env,body,now=Date.now(),send=fetch){
 try{
  if(body?.route===GEMINI_ROUTE)return await bootstrapMode(env.DB)?await prepareGeminiBinding(env,body,now,send):ret(409,{error:'bootstrap_not_active'});
  if(body?.route===GROQ_ROUTE)return await bindGroq(env,body,now,send);
  const spec=openRouterExtraSpec(body?.route),extra=!!spec;
  if(!body||(!extra&&body.route!==BOOTSTRAP_ROUTE)||!ID.test(body.connection_id||'')||!TOKEN.test(body.connection_key_marker_sha256||'')||body.catalog_listed!==true)return ret(400,{error:'bootstrap_candidate_invalid'});
  if(extra){
   const previous=await env.DB.prepare('SELECT connection_id,marker,activated_at FROM hud_hosted_bootstrap_route WHERE id=1').first();
   if(!previous?.activated_at||previous.connection_id!==body.connection_id||previous.marker!==body.connection_key_marker_sha256)return ret(409,{error:'bootstrap_connection_changed'});
  }
  let free;try{free=await checkPrice(send,spec);}catch{
   if(extra)await env.DB.prepare('UPDATE hud_hosted_openrouter_extra_routes_v2 SET verified_at=0 WHERE route=? AND connection_id=? AND marker=?').bind(spec.route,body.connection_id,body.connection_key_marker_sha256).run();
   return ret(503,{error:'bootstrap_price_transport_unavailable'});
  }
  if(!free){if(extra)await env.DB.prepare('UPDATE hud_hosted_openrouter_extra_routes_v2 SET verified_at=0 WHERE route=? AND connection_id=? AND marker=?').bind(spec.route,body.connection_id,body.connection_key_marker_sha256).run();return ret(409,{error:'exact_public_free_price_unavailable'});}
  // Only one authorized, registered gateway account. A changed credential
  // cannot silently replace an established policy; owner must review.
  const saved=extra?await env.DB.prepare(`INSERT INTO hud_hosted_openrouter_extra_routes_v2(route,connection_id,marker,verified_at)
   VALUES(?,?,?,?) ON CONFLICT(route) DO UPDATE SET verified_at=excluded.verified_at
   WHERE connection_id=excluded.connection_id AND marker=excluded.marker`).bind(spec.route,body.connection_id,body.connection_key_marker_sha256,now).run():
   await env.DB.prepare(`INSERT INTO hud_hosted_bootstrap_route(id,connection_id,marker,verified_at)
   VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET verified_at=excluded.verified_at
   WHERE connection_id=excluded.connection_id AND marker=excluded.marker`).bind(body.connection_id,body.connection_key_marker_sha256,now).run();
  if(saved.meta?.changes!==1)return ret(409,{error:'bootstrap_connection_changed'});
  return ret(200,{route:{route:body.route,provider:'openrouter',actual_model:spec?.model??MODEL,connection_id:body.connection_id,connection_key_marker_sha256:body.connection_key_marker_sha256,...(extra?{workforce_only:true}:{})},verified_at:now,scope:'public_repository_only',inference_sent:false});
 }catch{return ret(503,{error:'bootstrap_store_unavailable'});}
}
export async function activateBootstrap(env,body,now=Date.now()){
 try{
  const spec=openRouterExtraSpec(body?.route),extra=!!spec;
  if((!extra&&body?.route!==BOOTSTRAP_ROUTE)||!ID.test(body.key_id||'')||body.restricted_key_verified!==true||!ID.test(body.connection_id||'')||!TOKEN.test(body.connection_key_marker_sha256||''))
   return ret(400,{error:'restricted_key_proof_required'});
  if(extra){const previous=await env.DB.prepare('SELECT connection_id,marker,activated_at FROM hud_hosted_bootstrap_route WHERE id=1').first();if(!previous?.activated_at||previous.connection_id!==body.connection_id||previous.marker!==body.connection_key_marker_sha256)return ret(409,{error:'bootstrap_connection_changed'});}
  const result=extra?await env.DB.prepare(`UPDATE hud_hosted_openrouter_extra_routes_v2 SET activated_at=COALESCE(activated_at,?),key_id=?,ready_at=CASE WHEN key_id=? THEN ready_at ELSE NULL END
   WHERE route=? AND connection_id=? AND marker=? AND verified_at>=? AND verified_at<=?`)
   .bind(now,body.key_id,body.key_id,spec.route,body.connection_id,body.connection_key_marker_sha256,now-FRESH,now).run():
   await env.DB.prepare(`UPDATE hud_hosted_bootstrap_route SET activated_at=COALESCE(activated_at,?),key_id=?
   WHERE id=1 AND connection_id=? AND marker=? AND verified_at>=? AND verified_at<=?`)
   .bind(now,body.key_id,body.connection_id,body.connection_key_marker_sha256,now-FRESH,now).run();
  // No STOP, approval, seat, billing or scheduled work changes.
  return result.meta?.changes===1?ret(200,{activated:true,scope:'public_repository_only',stop_unchanged:true,inference_sent:false}):ret(409,{error:'bootstrap_policy_not_current'});
 }catch{return ret(503,{error:'bootstrap_activation_unconfirmed'});}
}


export async function openRouterExtraReadiness(db,now){
 const rows=(await db.prepare('SELECT route,connection_id,marker,ready_at FROM hud_hosted_openrouter_extra_routes_v2').all()).results||[];
 return new Map(rows.filter(r=>isOpenRouterExtraRoute(r.route)&&Number.isSafeInteger(r.ready_at)&&r.ready_at>0&&r.ready_at<=now&&now-r.ready_at<=90000).map(r=>[r.route,r]));
}
export async function recordOpenRouterExtraReadiness(db,routes,now){
 for(const r of routes.filter(p=>isOpenRouterExtraRoute(p.route)))await db.prepare('UPDATE hud_hosted_openrouter_extra_routes_v2 SET ready_at=? WHERE route=? AND connection_id=? AND marker=? AND (ready_at IS NULL OR ready_at<=?)').bind(now,r.route,r.connection_id,r.connection_key_marker_sha256,now).run();
}
export const openRouterReady=(ready,p)=>{const r=ready.get(p.route);return !!r&&r.connection_id===p.connection_id&&r.marker===p.connection_key_marker_sha256;};

// Authenticated policy contact is separate from route admission and inference.
// Throttle persisted observations to one per minute, never store credentials.
export async function recordHostedContact(db,now=Date.now()){
 if(!Number.isSafeInteger(now)||now<=0)return false;
 await db.prepare(`INSERT INTO hud_hosted_worker_contact(id,observed_at) VALUES(1,?)
   ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at
   WHERE observed_at<=excluded.observed_at-60000`).bind(now).run();
 const contact=await db.prepare('SELECT observed_at FROM hud_hosted_worker_contact WHERE id=1').first();
 return Number.isSafeInteger(contact?.observed_at)&&contact.observed_at>0&&contact.observed_at<=now&&now-contact.observed_at<60000;
}
export async function hostedPresence(db,now=Date.now()){
 const row=await db.prepare('SELECT observed_at FROM hud_hosted_worker_contact WHERE id=1').first();
 const bootstrap=await db.prepare('SELECT activated_at,verified_at FROM hud_hosted_bootstrap_route WHERE id=1').first();
 const observed=Number.isSafeInteger(row?.observed_at)&&row.observed_at>0&&row.observed_at<=now?row.observed_at:null;
 const cf=await db.prepare('SELECT activated_at,verified_at FROM hud_hosted_cf_bootstrap_route WHERE id=1').first();
 const orVerified=Number.isSafeInteger(bootstrap?.activated_at)&&bootstrap.activated_at>0&&Number.isSafeInteger(bootstrap?.verified_at)&&bootstrap.verified_at>0&&bootstrap.verified_at<=now?bootstrap.verified_at:null;
 const cfVerified=Number.isSafeInteger(cf?.activated_at)&&cf.activated_at>0&&Number.isSafeInteger(cf?.verified_at)&&cf.verified_at>0&&cf.verified_at<=now?cf.verified_at:null;
 const useCF=cfVerified!==null&&(orVerified===null||cfVerified>=orVerified);
 const verified=useCF?cfVerified:orVerified;
 return {source:'authenticated_private_hosted_policy',last_contact_at:observed,contact_fresh:observed!==null&&now-observed<=120000,
   last_route_verified_at:verified,route_proof_fresh:verified!==null&&now-verified<=(useCF?CF_FRESH_MS:FRESH),
   route:verified===null?null:useCF?CF_ROUTE:BOOTSTRAP_ROUTE,inference_proven:false};
}
