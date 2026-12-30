// Existing account-bound Cloudflare Workers AI binding, reached only by the
// private VPS's signed, single-use, already-reserved artwork call. No key
// copied to the VPS, no new scheduler, no generic proxy or new database.
import {signEdgeRequest,createEdgeVerifier} from './edge-envelope.mjs';
import {ART_GENERATOR,ART_REVIEWER,ART_REVIEWER_ALT,ART_REVIEWER_DECISION} from '../artwork-lane.mjs';
const origin='https://rovor-hud-telemetry.rovordigital.workers.dev',target='https://omni.rovordigital.com/__rovor-hud-edge-v1';
export const ART_RUN='/__rovor-artwork-run-v1',ART_ADMIT='/__rovor-artwork-admit-v1',ART_READY='/__rovor-artwork-ready-v1';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,HASH=/^[a-f0-9]{64}$/;
const reviewModels=new Set([ART_REVIEWER,ART_REVIEWER_ALT,ART_REVIEWER_DECISION]);
const ret=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const valid=o=>o&&Object.keys(o).sort().join(',')==='account,attempt,digest,id,model,stage'&&UUID.test(o.id||'')&&HASH.test(o.account||'')&&HASH.test(o.digest||'')&&
 (o.stage==='generate'&&o.attempt===0&&o.model===ART_GENERATOR||o.stage==='review'&&[1,2].includes(o.attempt)&&reviewModels.has(o.model));
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const signed=async (request,secret,send,destination=request.url,now=Date.now())=>{
 const headers=new Headers(request.headers);if(!headers.has('Accept'))headers.set('Accept','*/*');
 const e=await signEdgeRequest(new Request(request,{headers}),secret,now);
 return send(destination,{method:request.method,headers:e.headers,redirect:'manual',signal:AbortSignal.timeout(90000),...(request.method==='GET'?{}:{body:e.body})});
};
export function createVpsArtworkBridge({account,secret,send=fetch,clock=Date.now}){
 if(!HASH.test(account||'')||typeof secret!=='string'||secret.length<43)return null;
 let ready=false,checked=0,pending=null;
 const refresh=async()=>{
  if(pending)return pending;if(checked&&clock()-checked<30000)return ready;
  pending=(async()=>{try{const r=await signed(new Request(origin+ART_READY+'?account='+account),secret,send,origin+ART_READY+'?account='+account,clock());ready=r.status===200&&(await r.json()).ready===true;}catch{ready=false;}checked=clock();return ready;})().finally(()=>{pending=null;});return pending;
 };
 return {get ready(){return ready;},refresh,async run(model,input,claim){
  if(!ready||!claim)throw Error('artwork_bridge_not_ready');
  const headers=new Headers();let bytes;
  if(model===ART_GENERATOR){const p=input?.multipart;if(!p?.body||!/^multipart\/form-data; boundary=/.test(p.contentType||''))throw Error('artwork_multipart_required');headers.set('Content-Type',p.contentType);bytes=new Uint8Array(await new Response(p.body).arrayBuffer());}
  else{headers.set('Content-Type','application/json');bytes=new TextEncoder().encode(JSON.stringify(input));}
  if(!bytes.length||bytes.length>1500000)throw Error('artwork_bridge_size');
  const meta={id:claim.id,stage:claim.stage,attempt:claim.attempt,model,account,digest:await digest(bytes)};
  if(!valid(meta))throw Error('artwork_claim_invalid');
  const request=new Request(origin+ART_RUN+'?'+new URLSearchParams(Object.entries(meta).map(([k,v])=>[k,String(v)])),{method:'POST',body:bytes,headers});
  const r=await signed(request,secret,send,request.url,clock());if(r.status!==200)throw Error('artwork_bridge_unconfirmed');
  const result=await r.json();if(result?.ok!==true||!Object.hasOwn(result,'result'))throw Error('artwork_bridge_unconfirmed');return result.result;
 }};
}
// Public edge callers never reach the admission callback via forwarding. The
// signed edge request is checked by the existing VPS verifier before this
// application-independent, narrowly scoped authorization is evaluated.
export async function admitArtworkBridge(env,request,now=Date.now()){
 try{
  if(request.method!=='POST'||env.ROVOR_ARTWORK_ENABLED!=='1')return ret(403,{authorized:false});
  const body=await request.json();if(!valid(body)||body.account!==env.ROVOR_ARTWORK_ACCOUNT_SHA256)return ret(403,{authorized:false});
  const {id,stage,attempt,model,account,digest:sha}=body,db=env.DB;
  const r=await db.prepare(`INSERT OR IGNORE INTO hud_artwork_bridge_dispatches(concept_id,stage,attempt,model,payload_sha256,authorized_at)
   SELECT ?,?,?,?,?,? FROM hud_artwork_runs a JOIN hud_concept_images i ON i.id=a.concept_id
   WHERE a.concept_id=? AND a.generator=?
    AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series z WHERE z.id=1 AND z.active=1 AND z.approved_at<=? AND z.expires_at>?)
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pauses WHERE provider='cloudflare-ai')
    AND EXISTS(SELECT 1 FROM hud_hosted_cf_bootstrap_route b WHERE b.id=1 AND b.activated_at>0 AND b.key_id IS NOT NULL AND b.account_sha256=? AND b.verified_at BETWEEN ? AND ?)
    AND ((?='generate' AND i.state='running' AND i.started_at BETWEEN ? AND ? AND a.generation_reserved=130)
      OR (?='review' AND i.state='saved' AND a.review_state='running' AND a.review_model=?
       AND EXISTS(SELECT 1 FROM hud_artwork_review_attempts r WHERE r.concept_id=a.concept_id AND r.attempt_no=? AND r.state='running' AND r.reserved=120 AND r.started_at BETWEEN ? AND ?)))`)
   .bind(id,stage,attempt,model,sha,now,id,ART_GENERATOR,now,now,account,now-90000,now,stage,now-120000,now,stage,model,attempt,now-120000,now).run();
  return ret(r.meta?.changes===1?200:409,{authorized:r.meta?.changes===1});
 }catch{return ret(503,{authorized:false});}
}
export async function edgeArtwork(request,env,send=fetch,clock=Date.now){
 try{
  const u=new URL(request.url);if(u.origin!==origin||u.pathname===ART_ADMIT)return ret(404,{error:'not_found'});
  const original=await createEdgeVerifier(env.ROVOR_VPS_HUD_EDGE_SECRET,{clock})(request);
  if(!original||original.url!==request.url||!HASH.test(env.ROVOR_ARTWORK_ACCOUNT_SHA256||'')||typeof env.AI?.run!=='function')return ret(403,{error:'artwork_binding_unavailable'});
  const q=Object.fromEntries(u.searchParams);if(u.pathname===ART_READY)return ret(original.method==='GET'&&Object.keys(q).join(',')==='account'&&q.account===env.ROVOR_ARTWORK_ACCOUNT_SHA256?200:403,{ready:q.account===env.ROVOR_ARTWORK_ACCOUNT_SHA256});
  const meta={...q,attempt:Number(q.attempt)};
  if(u.pathname!==ART_RUN||original.method!=='POST'||!valid(meta)||meta.account!==env.ROVOR_ARTWORK_ACCOUNT_SHA256)return ret(403,{error:'artwork_claim_invalid'});
  const bytes=new Uint8Array(await original.arrayBuffer()),ct=original.headers.get('content-type')||'';
  if(!bytes.length||bytes.length>1500000||await digest(bytes)!==meta.digest)return ret(403,{error:'artwork_payload_invalid'});
  let input;
  if(meta.stage==='generate'){if(!/^multipart\/form-data; boundary=/.test(ct))return ret(403,{error:'artwork_payload_invalid'});input={multipart:{body:new Response(bytes).body,contentType:ct}};}
  else{if(ct!=='application/json')return ret(403,{error:'artwork_payload_invalid'});input=JSON.parse(new TextDecoder().decode(bytes));}
  const admit=await signed(new Request(origin+ART_ADMIT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(meta)}),env.ROVOR_VPS_HUD_EDGE_SECRET,send,target,clock());
  if(admit.status!==200||(await admit.json()).authorized!==true)return ret(409,{error:'artwork_claim_not_authorized'});
  return ret(200,{ok:true,result:await env.AI.run(meta.model,input)});
 }catch{return ret(503,{error:'artwork_result_unconfirmed'});}
}
