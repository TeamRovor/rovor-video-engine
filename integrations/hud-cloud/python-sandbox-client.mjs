// The only local transport is this fixed Unix socket. No Docker CLI, host
// command, HTTP port, shell invocation, path options or credential transfer.
import {createConnection} from 'node:net';
import {PYTHON_SANDBOX_FORMAT,PYTHON_IMAGE} from './native-python-tools.mjs';
const REPO='rovor.repo_worktree.v1',VOICE='rovor.voice.v1',MEDIA='rovor.media_mux.v1',GRAPHICS='rovor.graphics_motion.v1';
const SOCKET='/run/rovor-python-sandbox.sock',MAX=60000;
export function sandboxRPC(body,{connect=createConnection,timeout=22000}={}){
 return new Promise((resolve,reject)=>{
  const request=JSON.stringify({format:PYTHON_SANDBOX_FORMAT,...body});
  if(Buffer.byteLength(request)>(body.format===MEDIA?2100000:body.format===REPO?910000:20000))return reject(Error('sandbox_request_large'));
  const sock=connect({path:SOCKET}),chunks=[];let bytes=0,finished=false;
  const close=(error,value)=>{if(finished)return;finished=true;clearTimeout(timer);sock.destroy();error?reject(error):resolve(value);};
  const timer=setTimeout(()=>close(Error('sandbox_timeout')),timeout);
  sock.once('connect',()=>sock.end(request));
  sock.on('data',part=>{bytes+=part.length;if(bytes>(body.format===GRAPHICS?2600000:body.format===MEDIA?2200000:body.format===VOICE?800000:MAX))return close(Error('sandbox_response_large'));chunks.push(part);});
  sock.once('error',()=>close(Error('sandbox_unavailable')));
  sock.once('end',()=>{try{close(null,JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))));}catch{close(Error('sandbox_response_invalid'));}});
  sock.once('close',()=>close(Error('sandbox_closed')));
 });
}
export async function sandboxCapabilities(call=sandboxRPC){
 try{const r=await call({op:'hello'},{timeout:5000}),ready=r?.format===PYTHON_SANDBOX_FORMAT&&r.ready===true&&r.image===PYTHON_IMAGE;return {ready,repair:ready&&r.csv_stdlib_v1===true,...(ready&&r.repo_worktree_v1===true?{worktree:true}:{}),...(ready&&r.voice_v1===true?{voice:true}:{}),...(ready&&r.media_mux_v1===true&&/^sha256:[a-f0-9]{64}$/.test(r.media_image||'')?{media:r.media_image}:{}),...(ready&&r.graphics_motion_v1===true&&/^sha256:[a-f0-9]{64}$/.test(r.graphics_image||'')?{graphics:r.graphics_image,...(r.commercial_graphics_v1===true?{commercial:true}:{})}:{})};}catch{return {ready:false,repair:false};}
}
export async function sandboxReady(call=sandboxRPC){return (await sandboxCapabilities(call)).ready;}
