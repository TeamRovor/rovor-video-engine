// Node 24 VPS entrypoint. Two distinct loopback listeners: only the employee
// listener is routed from the HTTPS vhost. The worker's private listener is
// NEVER exposed by the reverse proxy. No generic network database interface.
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pathToFileURL} from 'node:url';
import {createVpsHudRuntime} from './runtime.mjs';
import {createLocalAssets} from './local-assets.mjs';
const canonical='https://rovor-hud-telemetry.rovordigital.workers.dev',employee='https://employees.rovordigital.com';
export function listenLoopback({port,origin,handle,strictHost=false}){
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('hud_port_invalid');
 const server=createServer(async(req,res)=>{
  try{
   if(strictHost&&req.headers.host!==new URL(origin).host||typeof req.url!=='string'||!req.url.startsWith('/')||req.url.startsWith('//')){res.writeHead(404);res.end();return;}
   const url=new URL(req.url,origin);if(url.origin!==origin){res.writeHead(404);res.end();return;}
   const method=req.method||'GET',headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join(', '):v);
   const request=new Request(url,{method,headers,...(['GET','HEAD'].includes(method)?{}:{body:Readable.toWeb(req),duplex:'half'})});
   const response=await handle(request);res.statusCode=response.status;
   for(const [k,v] of response.headers)if(k!=='set-cookie')res.setHeader(k,v);
   const cookies=response.headers.getSetCookie();if(cookies.length)res.setHeader('Set-Cookie',cookies);
   if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
  }catch{if(!res.headersSent)res.writeHead(503,{'Cache-Control':'no-store'});res.end();}
 });
 return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve(server));});
}
export async function main(env=process.env){
 if(env.ROVOR_VPS_HUD_STAGE!=='1')throw Error('hud_staged_runtime_not_enabled');
 if(env.ROVOR_VPS_HUD_AUTHORITY==='1')throw Error('hud_cutover_requires_separate_verified_release');
 const {default:application}=await import('../worker.mjs');
 const ASSETS=await createLocalAssets(env.ROVOR_VPS_HUD_ASSETS);
 const runtime=createVpsHudRuntime({application,environment:{...env,ASSETS},filename:env.ROVOR_VPS_HUD_DB,edgeSecret:env.ROVOR_VPS_HUD_EDGE_SECRET});
 const publicPort=Number(env.ROVOR_VPS_HUD_EMPLOYEE_PORT||'18331'),privatePort=Number(env.ROVOR_VPS_HUD_PRIVATE_PORT||'18332');
 if(publicPort===privatePort)throw Error('hud_ports_must_be_distinct');
 let a,b;
 try{a=await listenLoopback({port:publicPort,origin:employee,strictHost:true,handle:runtime.fetchEmployee});b=await listenLoopback({port:privatePort,origin:canonical,handle:runtime.fetchInternal});}
 catch(e){a?.close();await runtime.close();throw e;}
 // Staging is read/verification only; do not publish DNS, redirect workers or
 // start cron until the authoritative imported snapshot and handoff are proven.
 const stop=()=>{a.close();b.close();void runtime.close();};process.once('SIGTERM',stop);process.once('SIGINT',stop);
 return {runtime,publicPort,privatePort};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(()=>{console.error('hud_vps_runtime_not_started');process.exitCode=1;});
