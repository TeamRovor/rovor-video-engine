// The only local transport is this fixed Unix socket. No Docker CLI, host
// command, HTTP port, shell invocation, path options or credential transfer.
import {createConnection} from 'node:net';
import {PYTHON_SANDBOX_FORMAT,PYTHON_IMAGE} from './native-python-tools.mjs';
const REPO='rovor.repo_worktree.v1';
const BROWSER='rovor.browser_verify.v1';
const SOCKET='/run/rovor-python-sandbox.sock',MAX=60000;
export function sandboxRPC(body,{connect=createConnection,timeout=22000}={}){
 return new Promise((resolve,reject)=>{
  const request=JSON.stringify({format:PYTHON_SANDBOX_FORMAT,...body});
  if(Buffer.byteLength(request)>(body.format===REPO?910000:20000))return reject(Error('sandbox_request_large'));
  const sock=connect({path:SOCKET}),chunks=[];let bytes=0,finished=false;
  const close=(error,value)=>{if(finished)return;finished=true;clearTimeout(timer);sock.destroy();error?reject(error):resolve(value);};
  const timer=setTimeout(()=>close(Error('sandbox_timeout')),timeout);
  sock.once('connect',()=>sock.end(request));
  sock.on('data',part=>{bytes+=part.length;if(bytes>MAX)return close(Error('sandbox_response_large'));chunks.push(part);});
  sock.once('error',()=>close(Error('sandbox_unavailable')));
  sock.once('end',()=>{try{close(null,JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))));}catch{close(Error('sandbox_response_invalid'));}});
  sock.once('close',()=>close(Error('sandbox_closed')));
 });
}
export function browserVerifyRPC(body,{connect=createConnection,timeout=30000}={}){
 if(!body||typeof body!=='object'||Array.isArray(body))return Promise.reject(Error('browser_request_invalid'));
 return sandboxRPC({...body,format:BROWSER,op:'verify'},{connect,timeout});
}
export async function sandboxCapabilities(call=sandboxRPC){
 try{const r=await call({op:'hello'},{timeout:5000}),ready=r?.format===PYTHON_SANDBOX_FORMAT&&r.ready===true&&r.image===PYTHON_IMAGE;return {ready,repair:ready&&r.csv_stdlib_v1===true,...(ready&&r.repo_worktree_v1===true?{worktree:true}:{}),...(ready&&r.browser_verify_v1===true?{browser_verify:true}:{})};}catch{return {ready:false,repair:false};}
}
export async function sandboxReady(call=sandboxRPC){return (await sandboxCapabilities(call)).ready;}
