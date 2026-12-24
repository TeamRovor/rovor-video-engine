// Dedicated dynamic admission for the explicitly approved existing native
// BazaarLink Free connection. The private VPS proves its account/key/header
// first; this trusted server separately checks the exact public free alias.
// Never enable from a catalog, expired proof, arbitrary static route, or a
// different key. Default disabled; this module itself sends no inference.
import {BAZAAR_PROVIDER,BAZAAR_MODEL,BAZAAR_ROUTE,exactBazaarPublicPrice} from './hosted-bazaarlink-proof.mjs';
export const BAZAAR_EVIDENCE='bazaarlink_zero_balance_exact_free_native_headers_v1';
export const BAZAAR_FRESH_MS=90000;
const ID=/^[A-Za-z0-9_-]{1,128}$/,HASH=/^[a-f0-9]{64}$/;
const ret=(status,body)=>({status,body});
export function bazaarConfigured(env){
 return env?.ROVOR_BAZAARLINK_FREE_ENABLED==='1'&&ID.test(env.ROVOR_BAZAARLINK_CONNECTION_ID||'')&&HASH.test(env.ROVOR_BAZAARLINK_KEY_MARKER_SHA256||'');
}
const exactBinding=(env,b)=>bazaarConfigured(env)&&b?.route===BAZAAR_ROUTE&&b.connection_id===env.ROVOR_BAZAARLINK_CONNECTION_ID&&b.connection_key_marker_sha256===env.ROVOR_BAZAARLINK_KEY_MARKER_SHA256;
const route=r=>({route:BAZAAR_ROUTE,provider:BAZAAR_PROVIDER,actual_model:BAZAAR_MODEL,connection_id:r.connection_id,connection_key_marker_sha256:r.marker,verified_at:r.verified_at,evidence:BAZAAR_EVIDENCE});
async function publicPrice(send){
 const r=await send('https://api.bazaarlink.ai/v1/models',{method:'GET',redirect:'manual',cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(8000)});
 if(r.status!==200||r.redirected||!r.body){await r.body?.cancel().catch(()=>{});return false;}
 let size=0;const chunks=[],reader=r.body.getReader();
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2*1024*1024)return false;chunks.push(value);}}
 finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let i=0;for(const c of chunks){bytes.set(c,i);i+=c.length;}
 return exactBazaarPublicPrice(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
}
export async function prepareBazaarBootstrap(env,b,now=Date.now(),send=fetch){
 if(!exactBinding(env,b)||b.provider!==BAZAAR_PROVIDER||b.actual_model!==BAZAAR_MODEL||b.evidence!==BAZAAR_EVIDENCE||b.inference_sent!==false||b.connection_enabled!==true||
   !Number.isSafeInteger(b.observed_at)||b.observed_at<=0||b.observed_at>now+5000||now-b.observed_at>BAZAAR_FRESH_MS)return ret(400,{error:'bazaar_account_proof_invalid'});
 try{
  if(!await publicPrice(send)){await revokeBazaarBootstrap(env,b);return ret(409,{error:'bazaar_exact_free_price_unconfirmed'});}
  const at=Math.min(now,b.observed_at);
  const result=await env.DB.prepare(`INSERT INTO hud_hosted_bazaarlink_binding(id,connection_id,marker,verified_at)
    VALUES(1,?,?,?) ON CONFLICT(id) DO UPDATE SET verified_at=excluded.verified_at
    WHERE connection_id=excluded.connection_id AND marker=excluded.marker AND verified_at<=excluded.verified_at`)
    .bind(b.connection_id,b.connection_key_marker_sha256,at).run();
  return result.meta?.changes===1?ret(200,{route:route({connection_id:b.connection_id,marker:b.connection_key_marker_sha256,verified_at:at}),inference_sent:false}):ret(409,{error:'bazaar_binding_changed'});
 }catch{await revokeBazaarBootstrap(env,b);return ret(503,{error:'bazaar_proof_unavailable'});}
}
export async function activateBazaarBootstrap(env,b,now=Date.now()){
 if(!exactBinding(env,b)||b.restricted_key_verified!==true||!ID.test(b.key_id||'')||!Number.isSafeInteger(b.verified_at))return ret(400,{error:'bazaar_restricted_key_proof_required'});
 try{
  const r=await env.DB.prepare(`UPDATE hud_hosted_bazaarlink_binding SET activated_at=COALESCE(activated_at,?),key_id=?
     WHERE id=1 AND connection_id=? AND marker=? AND verified_at=? AND verified_at>=? AND verified_at<=?
     AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
     AND NOT EXISTS(SELECT 1 FROM hud_hosted_bazaarlink_pause WHERE provider='bazaarlink')`)
    .bind(now,b.key_id,b.connection_id,b.connection_key_marker_sha256,b.verified_at,now-BAZAAR_FRESH_MS,now).run();
  return r.meta?.changes===1?ret(200,{activated:true,inference_sent:false,stop_unchanged:true}):ret(409,{error:'bazaar_account_proof_not_current'});
 }catch{return ret(503,{error:'bazaar_activation_unavailable'});}
}
export async function revokeBazaarBootstrap(env,b){
 if(!exactBinding(env,b))return ret(400,{error:'bazaar_binding_changed'});
 try{
  await env.DB.prepare('UPDATE hud_hosted_bazaarlink_binding SET verified_at=0,activated_at=NULL,key_id=NULL WHERE connection_id=? AND marker=?').bind(b.connection_id,b.connection_key_marker_sha256).run();
  return ret(200,{revoked:true,inference_sent:false,stop_unchanged:true});
 }catch{return ret(503,{error:'bazaar_revoke_unavailable'});}
}
export async function bazaarPolicy(env,now=Date.now()){
 if(!bazaarConfigured(env))return [];
 const r=await env.DB.prepare('SELECT * FROM hud_hosted_bazaarlink_binding WHERE id=1').first();
 return r?.connection_id===env.ROVOR_BAZAARLINK_CONNECTION_ID&&r.marker===env.ROVOR_BAZAARLINK_KEY_MARKER_SHA256&&ID.test(r.key_id||'')&&r.activated_at>0&&r.verified_at>0&&r.verified_at<=now&&now-r.verified_at<=BAZAAR_FRESH_MS?[route(r)]:[];
}
export const bazaarAuthorizeSql=`AND (?=0 OR EXISTS(SELECT 1 FROM hud_hosted_bazaarlink_binding b
 WHERE b.id=1 AND b.activated_at>0 AND b.key_id IS NOT NULL AND b.connection_id=? AND b.marker=?
 AND b.verified_at=? AND b.verified_at>=? AND b.verified_at<=?))`;
export function bazaarAuthorizeArgs(route,now){
 return [route.route===BAZAAR_ROUTE?1:0,route.connection_id,route.connection_key_marker_sha256||'',route.verified_at||0,now-BAZAAR_FRESH_MS,now];
}

// Exact direct upstream receipt proof stays private. The worker binds this
// digest to the actual generation response before returning the completed
// result. No raw generation ID or prompt is retained. Chat receipt records
// deliberately carry no job/session/output hash beyond the original queue.
export function validBazaarResult(body,authorizedAt,now){
 if(body.provider!==BAZAAR_PROVIDER)return !Object.hasOwn(body,'bazaar_receipt');
 const r=body.bazaar_receipt;
 return body.requested_model===BAZAAR_ROUTE&&r&&Object.keys(r).sort().join(',')==='cost_usd,observed_at,receipt_sha256,tokens_input,tokens_output'&&
  HASH.test(r.receipt_sha256||'')&&r.cost_usd===0&&r.tokens_input===body.tokens_input&&r.tokens_output===body.tokens_output&&
  Number.isSafeInteger(r.observed_at)&&r.observed_at>=authorizedAt-5000&&r.observed_at<=now+5000&&now-r.observed_at<=90000;
}
export const bazaarReceiptUnusedSql='AND (?=0 OR NOT EXISTS(SELECT 1 FROM hud_hosted_bazaarlink_receipts WHERE receipt_sha256=?))';
export function bazaarReceiptUnusedArgs(body){return [body.provider===BAZAAR_PROVIDER?1:0,body.bazaar_receipt?.receipt_sha256||''];}
