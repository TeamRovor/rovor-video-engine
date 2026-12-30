// The authenticated, registered private worker attests only this exact account
// check. No raw account IDs, billing tokens, subscriptions or prompts are stored.
// Immutable connection/account binding: subsequent verification cannot re-enroll.
import {CF_ROUTE,CF_MODEL,CF_EVIDENCE,CF_FRESH_MS,CF_EXTRA_MODELS,cfAccountRoute} from './hosted-cloudflare-proof.mjs';
const ID=/^[A-Za-z0-9_-]{1,128}$/, HASH=/^[a-f0-9]{64}$/;
const ret=(status,body)=>({status,body});
const route=r=>({route:CF_ROUTE,provider:'cloudflare-ai',actual_model:CF_MODEL,connection_id:r.connection_id,connection_key_marker_sha256:r.marker,account_sha256:r.account_sha256,verified_at:r.verified_at});
function valid(b){return b?.route===CF_ROUTE&&ID.test(b.connection_id||'')&&HASH.test(b.connection_key_marker_sha256||'')&&HASH.test(b.account_sha256||'');}
export async function prepareCloudflareBootstrap(env,b,now=Date.now()){
 try{
  if(!valid(b)||b.provider!=='cloudflare-ai'||b.actual_model!==CF_MODEL||b.evidence!==CF_EVIDENCE||
   !Number.isSafeInteger(b.observed_at)||b.observed_at<=0||b.observed_at>now+5000||now-b.observed_at>CF_FRESH_MS)return ret(400,{error:'cf_account_proof_invalid'});
  const observed=Math.min(now,b.observed_at);
  const r=await env.DB.prepare(`INSERT INTO hud_hosted_cf_bootstrap_route(id,connection_id,marker,account_sha256,verified_at)
   VALUES(1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET verified_at=excluded.verified_at
   WHERE connection_id=excluded.connection_id AND marker=excluded.marker AND account_sha256=excluded.account_sha256 AND verified_at<=excluded.verified_at`)
   .bind(b.connection_id,b.connection_key_marker_sha256,b.account_sha256,observed).run();
  return r.meta?.changes===1?ret(200,{route:route({connection_id:b.connection_id,marker:b.connection_key_marker_sha256,account_sha256:b.account_sha256,verified_at:observed}),scope:'public_repository_only',inference_sent:false}):ret(409,{error:'cf_account_binding_changed'});
 }catch{return ret(503,{error:'cf_account_proof_unavailable'});}
}
export async function activateCloudflareBootstrap(env,b,now=Date.now()){
 try{
  if(!valid(b)||b.restricted_key_verified!==true||!ID.test(b.key_id||''))return ret(400,{error:'cf_restricted_key_proof_required'});
  const r=await env.DB.prepare(`UPDATE hud_hosted_cf_bootstrap_route SET activated_at=COALESCE(activated_at,?),key_id=?
   WHERE id=1 AND connection_id=? AND marker=? AND account_sha256=? AND verified_at>=? AND verified_at<=?`)
   .bind(now,b.key_id,b.connection_id,b.connection_key_marker_sha256,b.account_sha256,now-CF_FRESH_MS,now).run();
  return r.meta?.changes===1?ret(200,{activated:true,scope:'public_repository_only',stop_unchanged:true,inference_sent:false}):ret(409,{error:'cf_account_proof_not_current'});
 }catch{return ret(503,{error:'cf_activation_unavailable'});}
}
export async function cloudflarePolicy(db,now=Date.now(),extra=false){
 const r=await db.prepare('SELECT * FROM hud_hosted_cf_bootstrap_route WHERE id=1').first();
 if(!(r?.activated_at>0&&r.verified_at>0&&r.verified_at<=now&&now-r.verified_at<=CF_FRESH_MS))return [];
 const base=route(r);
 return [base,...(extra?CF_EXTRA_MODELS.map(actual_model=>({...base,route:'cloudflare-ai/'+actual_model,actual_model})):[])];
}
export async function cloudflareMode(db){
 const r=await db.prepare('SELECT activated_at FROM hud_hosted_cf_bootstrap_route WHERE id=1').first();
 return Number.isSafeInteger(r?.activated_at)&&r.activated_at>0;
}

// Match the exact fresh account proof in the authorization write itself.
// A claim obtained before a concurrent refresh/revocation must not become
// a paid or unverified Cloudflare request.
export const cloudflareAuthorizeSql=`AND (?=0 OR EXISTS(SELECT 1 FROM hud_hosted_cf_bootstrap_route cf
 WHERE cf.id=1 AND cf.activated_at>0 AND cf.connection_id=? AND cf.marker=? AND cf.account_sha256=?
 AND cf.verified_at=? AND cf.verified_at>=? AND cf.verified_at<=?))`;
export function cloudflareAuthorizeArgs(route,now){
 return [cfAccountRoute(route.route)&&route.account_sha256?1:0,route.connection_id,route.connection_key_marker_sha256||'',route.account_sha256||'',route.verified_at||0,now-CF_FRESH_MS,now];
}
