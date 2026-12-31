// Compatibility entrypoint only. The original application and database are
// local to the existing VPS. This Worker has no D1 binding or scheduler.
import {signEdgeRequest} from './edge-envelope.mjs';
import {edgeArtwork,ART_RUN,ART_READY,ART_ADMIT} from './artwork-bridge.mjs';
const target='https://omni.rovordigital.com/__rovor-hud-edge-v1';
const retryableStatus=new Set([502,503,504]);
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function signedForward(request,env,send){
  const headers=new Headers(request.headers);
  // Some fetch transports populate Accept by default. Sign the exact value
  // that will be forwarded rather than an absent header.
  if(!headers.has('Accept'))headers.set('Accept','*/*');
  const original=new Request(request,{headers});
  // Each attempt needs a fresh nonce: the VPS rejects replayed envelopes.
  const envelope=await signEdgeRequest(original,env.ROVOR_VPS_HUD_EDGE_SECRET);
  return send(target,{method:original.method,headers:envelope.headers,redirect:'manual',...(['GET','HEAD'].includes(original.method)?{}:{body:envelope.body})});
}
export async function forward(request,env,send=fetch){
 const retryable=['GET','HEAD'].includes(request.method);
 const attempts=retryable?4:1;
 try{
  for(let attempt=0;attempt<attempts;attempt++){
   try{
    const upstream=await signedForward(request.clone(),env,send);
    if(retryable&&retryableStatus.has(upstream.status)&&attempt<attempts-1){
     await upstream.body?.cancel().catch(()=>{});
     await pause(120*(attempt+1));
     continue;
    }
    // Preserve status, redirects, cookie scope, streaming and original
    // application authentication; never cache private owner data at the edge.
    const out=new Headers(upstream.headers);out.set('Cache-Control','private, no-store');
    return new Response(upstream.body,{status:upstream.status,statusText:upstream.statusText,headers:out});
   }catch(error){
    if(!retryable||attempt===attempts-1)throw error;
    await pause(120*(attempt+1));
   }
  }
 }catch{return new Response('Private workspace temporarily unavailable',{status:503,headers:{'Cache-Control':'no-store'}});}
 return new Response('Private workspace temporarily unavailable',{status:503,headers:{'Cache-Control':'no-store'}});
}
export default {fetch(request,env){const path=new URL(request.url).pathname;return [ART_RUN,ART_READY,ART_ADMIT].includes(path)?edgeArtwork(request,env):forward(request,env);}};
