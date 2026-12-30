// Compatibility entrypoint only. The original application and database are
// local to the existing VPS. This Worker has no D1 binding or scheduler.
import {signEdgeRequest} from './edge-envelope.mjs';
import {edgeArtwork,ART_RUN,ART_READY,ART_ADMIT} from './artwork-bridge.mjs';
const target='https://omni.rovordigital.com/__rovor-hud-edge-v1';
export async function forward(request,env,send=fetch){
 try{
  const headers=new Headers(request.headers);
  // Some fetch transports populate Accept by default. Sign the exact value
  // that will be forwarded rather than an absent header.
  if(!headers.has('Accept'))headers.set('Accept','*/*');
  const original=new Request(request,{headers});
  const envelope=await signEdgeRequest(original,env.ROVOR_VPS_HUD_EDGE_SECRET);
  const upstream=await send(target,{method:original.method,headers:envelope.headers,redirect:'manual',...(['GET','HEAD'].includes(original.method)?{}:{body:envelope.body})});
  // Preserve status, redirects, cookie scope, streaming and original
  // application authentication; never cache private owner data at the edge.
  const out=new Headers(upstream.headers);out.set('Cache-Control','private, no-store');
  return new Response(upstream.body,{status:upstream.status,statusText:upstream.statusText,headers:out});
 }catch{return new Response('Private workspace temporarily unavailable',{status:503,headers:{'Cache-Control':'no-store'}});}
}
export default {fetch(request,env){const path=new URL(request.url).pathname;return [ART_RUN,ART_READY,ART_ADMIT].includes(path)?edgeArtwork(request,env):forward(request,env);}};
