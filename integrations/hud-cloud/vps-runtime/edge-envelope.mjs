// Shared edge/origin authentication. No SQL, credentials, or private records
// appear in a public request path. TLS protects the forwarded original headers.
const hostnames=new Set(['rovor-hud-telemetry.rovordigital.workers.dev','employees.rovordigital.com']);
const encoder=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const validSecret=s=>typeof s==='string'&&s.length>=43&&s.length<=256;
const exactHeaders=['authorization','content-type','cookie','origin','referer','sec-fetch-site','x-rovor-console-origin','accept','range','if-none-match','if-modified-since'];
const headerNames=['x-rovor-edge-host','x-rovor-edge-path','x-rovor-edge-time','x-rovor-edge-nonce','x-rovor-edge-signature'];
const hmacKey=secret=>crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const sha=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
const headerText=h=>exactHeaders.map(k=>[k,h.get(k)||'']);
async function payload({host,path,method,time,nonce,body,headers}){return encoder.encode(JSON.stringify(['rovor-edge/v1',host,path,method,time,nonce,await sha(body),headerText(headers)]));}
const bodyLimit=5*1024*1024;
async function readBody(request){
 const size=Number(request.headers.get('content-length'));if(size>bodyLimit)throw Error('edge_body_too_large');
 if(!request.body)return new Uint8Array(0);
 const reader=request.body.getReader(),chunks=[];let count=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;count+=value.byteLength;if(count>bodyLimit){await reader.cancel();throw Error('edge_body_too_large');}chunks.push(value);}}finally{reader.releaseLock();}
 const body=new Uint8Array(count);let at=0;for(const chunk of chunks){body.set(chunk,at);at+=chunk.byteLength;}return body;
}
function target(host,path){
 if(!hostnames.has(host)||typeof path!=='string'||!path.startsWith('/')||path.startsWith('//')||path.length>4096)return null;
 try{const u=new URL('https://'+host+path);return u.hostname===host&&u.protocol==='https:'&&u.pathname+u.search===path?u:null;}catch{return null;}
}
export async function signEdgeRequest(request,secret,now=Date.now()){
 if(!validSecret(secret))throw Error('edge_auth_not_configured');
 const u=new URL(request.url),path=u.pathname+u.search;if(!target(u.hostname,path))throw Error('edge_origin_invalid');
 const body=await readBody(request);
 const time=String(now),nonce=hex(crypto.getRandomValues(new Uint8Array(16))),headers=new Headers(request.headers);
 for(const name of headerNames)headers.delete(name);
 const bytes=await payload({host:u.hostname,path,method:request.method,time,nonce,body,headers});
 const sig=hex(await crypto.subtle.sign('HMAC',await hmacKey(secret),bytes));
 for(const [name,value] of headerNames.map((h,i)=>[h,[u.hostname,path,time,nonce,sig][i]]))headers.set(name,value);
 return {headers,body};
}
export function createEdgeVerifier(secret,{clock=Date.now,maxAgeMs=30000}={}){
 if(!validSecret(secret))throw Error('edge_auth_not_configured');
 const key=hmacKey(secret),seen=new Map();
 return async request=>{
  const [host,path,time,nonce,sig]=headerNames.map(h=>request.headers.get(h));
  const url=target(host,path),now=clock(),at=Number(time);
  if(!url||!/^\d{13}$/.test(time||'')||!Number.isSafeInteger(at)||Math.abs(now-at)>maxAgeMs||!(/^[a-f0-9]{32}$/).test(nonce||'')||!(/^[a-f0-9]{64}$/).test(sig||''))return null;
  if(seen.has(nonce))return null;
  let body;try{body=await readBody(request);}catch{return null;}
  const bytes=await payload({host,path,method:request.method,time,nonce,body,headers:request.headers});
  const good=await crypto.subtle.verify('HMAC',await key,Uint8Array.from(sig.match(/../g),v=>parseInt(v,16)),bytes);if(!good)return null;
  // Check again after the async HMAC verification; concurrent replays cannot
  // both pass. This process is the one database authority, not a replica.
  if(seen.has(nonce))return null;for(const [id,expires] of seen)if(expires<now)seen.delete(id);
  if(seen.size>=20000)return null;seen.set(nonce,now+maxAgeMs*2);
  const headers=new Headers(request.headers);for(const name of headerNames)headers.delete(name);
  headers.delete('host');headers.delete('content-length');
  return new Request(url,{method:request.method,headers,...(['GET','HEAD'].includes(request.method)?{}:{body})});
 };
}
