// VPS container entry. Use a single private Docker network and no published
// ports. Existing browser, writer and signed-edge authorization is unchanged.
// Production runner must fence D1 before enabling this container’s cron.
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {readFileSync,existsSync} from 'node:fs';
import {enableVpsLaneIsolation} from '../scheduled-lanes.mjs';
import app from '../worker.mjs';
import {createVpsHudRuntime} from './runtime.mjs';
import {createLocalAssets} from './local-assets.mjs';
if(!existsSync('/.dockerenv')||process.env.ROVOR_HUD_PRIVATE_CONTAINER!=='1')throw Error('private_container_required');
const config=JSON.parse(readFileSync('/private/runtime-config.json','utf8'));
const release=process.env.ROVOR_HUD_RELEASE_SHA;
if(!/^[a-f0-9]{40}$/.test(release||''))throw Error('exact_release_required');
const ASSETS=await createLocalAssets('/app/dashboard/command-center/native-v8-9');
const rt=createVpsHudRuntime({application:app,environment:{...config,ASSETS,ROVOR_HUD_RELEASE_SHA:release},filename:process.env.ROVOR_VPS_HUD_DB||'/private/staging.sqlite',edgeSecret:config.ROVOR_VPS_HUD_EDGE_SECRET});
const SLOW_REQUEST_MS=1000,STARTUP_MAINTENANCE_DELAY_MS=8000;
// Caddy sits in front of this process. Node's 5s default idle timeout closes
// sockets the proxy may still reuse, which shows up as connection resets.
const KEEP_ALIVE_TIMEOUT_MS=125000,HEADERS_TIMEOUT_MS=130000;
function safeCode(error){const code=typeof error?.code==='string'?error.code:'';return /^[A-Z0-9_]{1,40}$/.test(code)?code:'unknown';}
function listener(port,origin,handler){
 const server=createServer(async(req,res)=>{
  const started=Date.now();
  let method=req.method||'GET',path='/';
  req.on('aborted',()=>console.warn(JSON.stringify({event:'hud_request_aborted',method,path,port})));
  req.on('error',error=>console.warn(JSON.stringify({event:'hud_request_error',code:safeCode(error),method,path,port})));
  res.on('error',error=>console.warn(JSON.stringify({event:'hud_response_error',code:safeCode(error),method,path,port})));
  try{
  if(!req.url||!req.url.startsWith('/')||req.url.startsWith('//')){res.writeHead(404);res.end();return;}
  const url=new URL(req.url,origin);if(url.origin!==origin){res.writeHead(404);res.end();return;}
  path=url.pathname;
  const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!==undefined)headers.set(k,Array.isArray(v)?v.join(', '):v);
  const request=new Request(url,{method,headers,...(['GET','HEAD'].includes(method)?{}:{body:Readable.toWeb(req),duplex:'half'})});
  const r=await handler(request);res.statusCode=r.status;for(const [k,v] of r.headers)if(k!=='set-cookie')res.setHeader(k,v);const cookies=r.headers.getSetCookie();if(cookies.length)res.setHeader('Set-Cookie',cookies);if(r.body)Readable.fromWeb(r.body).pipe(res);else res.end();
 }catch{if(!res.headersSent)res.writeHead(503,{'Cache-Control':'no-store'});res.end();}
  finally{
   const ms=Date.now()-started;
   if(ms>=SLOW_REQUEST_MS)console.warn(JSON.stringify({event:'hud_slow_request',ms,method,path,status:res.statusCode||0,port}));
  }
 });
 server.keepAliveTimeout=KEEP_ALIVE_TIMEOUT_MS;
 server.headersTimeout=HEADERS_TIMEOUT_MS;
 server.on('clientError',(error,socket)=>{
  console.warn(JSON.stringify({event:'hud_client_error',code:safeCode(error),port}));
  if(socket.writable)socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
 });
 server.on('timeout',()=>console.warn(JSON.stringify({event:'hud_socket_timeout',port})));
 server.listen(port,'0.0.0.0');return server;
}
const servers=[listener(18331,'https://employees.rovordigital.com',rt.fetchEmployee),listener(18332,'https://rovor-hud-telemetry.rovordigital.workers.dev',rt.fetchInternal),listener(18333,'https://omni.rovordigital.com',rt.fetch)];
let timer=null,startup=null,closing=false;
const outstanding=new Set();
const cron=()=>{
 if(closing)return;
 // Each overlapping wake can retain at least one previously idle lane.
 // A fully occupied wake settles immediately. Drain every outstanding
 // callback before closing the shared database.
 const started=Date.now();
 const work=Promise.resolve().then(()=>rt.scheduled({scheduledTime:Date.now()}))
  .catch(()=>console.warn('hud_maintenance_unconfirmed'))
  .finally(()=>{const ms=Date.now()-started;if(ms>=SLOW_REQUEST_MS)console.warn(JSON.stringify({event:'hud_scheduled_wake',ms}));});
 outstanding.add(work);
 void work.finally(()=>outstanding.delete(work));
};
if(process.env.ROVOR_HUD_ACTIVE==='1'){
 if(process.env.ROVOR_HUD_D1_FENCE_VERIFIED!=='1')throw Error('d1_fence_required');
 enableVpsLaneIsolation();
 timer=setInterval(cron,300000);
 // Serve the first owner/worker requests before the five-minute maintenance
 // burst. Later wakes keep the existing single interval.
 startup=setTimeout(cron,STARTUP_MAINTENANCE_DELAY_MS);
}
const close=async()=>{if(closing)return;closing=true;if(timer)clearInterval(timer);if(startup)clearTimeout(startup);await Promise.all(servers.map(s=>new Promise(resolve=>s.close(resolve))));await Promise.race([Promise.allSettled([...outstanding]),new Promise(resolve=>setTimeout(resolve,8000))]);await rt.close();process.exit(0);};process.on('SIGTERM',close);process.on('SIGINT',close);
process.on('uncaughtException',()=>{console.error('hud_runtime_crash');process.exit(1);});
console.log('private HUD runtime listening; authoritative scheduling '+(timer?'enabled':'disabled'));
