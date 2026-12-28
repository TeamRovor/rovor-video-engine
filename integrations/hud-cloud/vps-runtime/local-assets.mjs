import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.ico':'image/x-icon','.webmanifest':'application/manifest+json','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
export async function createLocalAssets(directory){
 const root=await realpath(directory);
 return Object.freeze({async fetch(request){
  const url=new URL(request.url),path=url.pathname==='/'?'/index.html':url.pathname;
  if(!['GET','HEAD'].includes(request.method)||!/^\/[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(path)||path.split('/').some(x=>x==='..'||x.startsWith('.')))return new Response('Not found',{status:404});
  const file=resolve(root,'.'+path),type=types[extname(file).toLowerCase()];
  if(!file.startsWith(root+sep)||!type)return new Response('Not found',{status:404});
  try{const canonical=await realpath(file);if(!canonical.startsWith(root+sep)||!(await stat(canonical)).isFile())return new Response('Not found',{status:404});const bytes=await readFile(canonical);return new Response(request.method==='HEAD'?null:bytes,{headers:{'Content-Type':type,'Content-Length':String(bytes.length),'Cache-Control':'private, no-store'}});}catch{return new Response('Not found',{status:404});}
 }});
}
