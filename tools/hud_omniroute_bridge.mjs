#!/usr/bin/env node
/** Private view of installed OmniRoute, serving the existing HUD. Data endpoints are read-only.
 * The only write-like path is the paired, same-origin /api/chat (bounded chat to local OmniRoute).
 * No database writes, arbitrary forwarding, or worker control.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawn,spawnSync,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {reduceProviderQuota} from './hud_verified_quota.mjs';
import {createCallLogCollector} from './hud_provider_usage.mjs';
import {createChat,CHAT_LIMITS} from './hud_chat.mjs';
import {createNotifier,macNotify} from './hud_alerts.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const ID=/^[a-zA-Z0-9][a-zA-Z0-9._:/+@-]{0,199}$/;
const safeID=x=>typeof x==='string'&&ID.test(x)?x:null;
const count=x=>Number.isSafeInteger(x)&&x>=0?x:null;
const WINDOWS={'1m':60000,'1h':3600000,'24h':86400000,'7d':604800000};
const same=(a,b)=>{if(typeof a!=='string'||typeof b!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&crypto.timingSafeEqual(x,y);};

export function normalize(catalog,analytics,{period='24h',now=Date.now(),start,end,allowEmpty=false}={}){
  if(!Array.isArray(catalog?.data)||catalog.data.length>10000)throw Error('inventory_shape_unsupported');
  const models=new Map();
  for(const row of catalog.data){
    const id=safeID(row?.id);if(!id||row.owned_by==='combo')continue;
    models.set(id,{id,name:id,provider:safeID(row.owned_by),requests:null,tokens:null,request_share_percent:null,quota_used_percent:null});
  }
  if(!models.size&&!allowEmpty)throw Error('inventory_empty');
  const rows=analytics?.byModel;
  const total=count(analytics?.summary?.totalRequests);
  const unique=count(analytics?.summary?.uniqueModels);
  if(!Array.isArray(rows)||rows.length>50||total===null||unique===null)throw Error('usage_shape_unsupported');
  let attributed=0;
  const grouped=new Map();
  for(const row of rows){
    const id=safeID(row?.rawModel)||safeID(row?.model);
    const provider=safeID(row?.provider),n=count(row?.requests),tokens=count(row?.totalTokens);
    if(!id||n===null||tokens===null)throw Error('usage_row_invalid');
    const key=provider+'\n'+id;
    if(grouped.has(key))throw Error('usage_row_duplicate');
    grouped.set(key,{id,provider,n,tokens});attributed+=n;
  }
  if(attributed>total)throw Error('usage_total_inconsistent');
  // /analytics returns its top 50; never turn missing rows into verified zero.
  const complete=unique<=rows.length&&attributed===total;
  const used=new Set();
  for(const {id,provider,n,tokens} of grouped.values()){
    const exact=provider?`${provider}/${id}`:id;
    let candidates=[...models.values()].filter(m=>m.id===exact);
    if(!candidates.length)candidates=[...models.values()].filter(m=>m.id===id);
    if(!candidates.length)candidates=[...models.values()].filter(m=>m.id.endsWith('/'+id)&&(!provider||m.provider===provider));
    // Ambiguous aliases are not duplicated into multiple filled bars.
    let target=candidates.length===1?candidates[0]:null;
    if(!target){const key=`usage:${provider||'unknown'}:${id}`;target={id:key,name:id,provider,inventory_member:false,requests:null,tokens:null,request_share_percent:null,quota_used_percent:null};models.set(key,target);}
    if(used.has(target.id))throw Error('usage_alias_collision');used.add(target.id);
    Object.assign(target,{requests:n,tokens,request_share_percent:total?100*n/total:0});
  }
  return {schema_version:1,source:'local_omniroute_read_only_bridge',snapshot_at:new Date(now).toISOString(),period,window_start:start,window_end:end,
    inventory_count:catalog.data.filter(r=>safeID(r?.id)&&r.owned_by!=='combo').reduce((s,r)=>s.add(r.id),new Set()).size,
    request_count:total,usage_coverage:complete?'complete_aggregate':'partial_top_50_or_unattributed',quota_state:'unknown_not_estimated',
    models:[...models.values()].sort((a,b)=>(b.requests??-1)-(a.requests??-1)||a.name.localeCompare(b.name)),
    semantics:'Completed recorded request share, not quota or active-worker load. Catalog presence is not a successful model test.'};
}

export function normalizeOwned(providers,analytics,options={}){
  if(!Array.isArray(providers?.connections)||providers.connections.length>2000)throw Error('connections_shape_unsupported');
  const groups=new Map(),connectionSlots=[];
  for(const row of providers.connections){
    const provider=safeID(row?.provider);if(!provider)throw Error('connection_provider_invalid');
    const group=groups.get(provider)||{provider,name:provider,connection_count:0,enabled_count:0};
    group.connection_count++;
    const enabled=row.isActive!==false;
    if(enabled)group.enabled_count++;
    // Stable within an inventory observation; never expose ID/key/account label.
    connectionSlots.push({provider,account_slot:group.connection_count,enabled});
    groups.set(provider,group);
  }
  const all=normalize({data:[]},analytics,{...options,allowEmpty:true});
  all.models=all.models.filter(m=>groups.has(m.provider));
  all.connections=[...groups.values()];
  all.connection_slots=connectionSlots;
  all.connection_count=all.connections.reduce((n,g)=>n+g.connection_count,0);
  all.inventory_count=all.models.length;
  all.inventory_scope='configured_connections_and_recorded_models';
  all.models_scope='recorded_models_matched_to_configured_provider_ids_only';
  // Provider-authoritative cached limits are keyed by LIVE connection ID only.
  // No limit or reset time is fabricated from historical requests or model names.
  all.quota=reduceProviderQuota(providers,options.quotaDocument,{now:options.now??Date.now()});
  all.request_usage=options.requestUsage??null;
  return all;
}

export function createCollector(read,{clock=Date.now}={}){
  const cache=new Map(),pending=new Map(),readCallLogs=createCallLogCollector(read,{clock});let inventory=null,inventoryAt=0,quotaDocument=null,quotaAt=0;
  return async period=>{
    if(!WINDOWS[period])throw Error('period_invalid');const now=clock();
    if(cache.has(period)&&now-cache.get(period).fetched<5000)return cache.get(period).value;
    if(pending.has(period))return pending.get(period);
    const task=(async()=>{
      if(!inventory||now-inventoryAt>60000){inventory=await read('/api/providers');inventoryAt=now;}
      const end=new Date(Math.floor(now/5000)*5000).toISOString(),start=new Date(Date.parse(end)-WINDOWS[period]).toISOString();
      // Explicit moving boundaries avoid OmniRoute's 60-second analytics cache.
      const usage=await read('/api/usage/analytics?range=all&startDate='+encodeURIComponent(start)+'&endDate='+encodeURIComponent(end));
      const requestUsage=await readCallLogs(inventory.connections);
      // Cached quota read is optional: lack of provider evidence must not break
      // historical usage or force outbound inference/refresh requests.
      if(!quotaAt||now-quotaAt>=60000){quotaAt=now;try{quotaDocument=await read('/api/usage/provider-limits');}catch{quotaDocument=null;}}
      const value=normalizeOwned(inventory,usage,{period,now:clock(),start,end,quotaDocument,requestUsage});cache.set(period,{fetched:clock(),value});return value;
    })();pending.set(period,task);try{return await task;}finally{pending.delete(period);}
  };
}

export function createBridge({collect,hud,adapter,quotaAddon='',chat=null,chatAddon='',pairCode=crypto.randomBytes(32).toString('hex'),port=0,reusablePairing=false,clock=Date.now,viewerOrigin='https://teamrovor.github.io'}){
  const sessions=new Map(),allowedHosts=new Set();let pairingOpen=true;
  const reply=(res,status,body,type='application/json',extra={})=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"frame-ancestors 'none'; base-uri 'none'",...extra});res.end(body);};
  const externalTokens=new Map();
  const denied=res=>reply(res,401,JSON.stringify({error:'pairing_required'}));
  const server=http.createServer(async(req,res)=>{
    const host=req.headers.host;if(!allowedHosts.has(host))return reply(res,403,'{}');
    const external=req.headers.origin===viewerOrigin;
    if(req.headers.origin&&!external&&!['http://'+host,'https://'+host].includes(req.headers.origin))return reply(res,403,'{}');
    if(external){res.setHeader('Access-Control-Allow-Origin',viewerOrigin);res.setHeader('Vary','Origin');}
    if(req.headers['sec-fetch-site']==='cross-site'&&!external)return reply(res,403,'{}');
    const url=new URL(req.url,'http://'+host);
    const cookie=String(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('rovor_hud='))?.slice(10);
    const bearer=String(req.headers.authorization||'').replace(/^Bearer /,'');
    const bearerOK=externalTokens.has(bearer)&&externalTokens.get(bearer)>clock();
    const authenticated=!!(cookie&&sessions.has(cookie)&&sessions.get(cookie)>clock());
    if(req.method==='OPTIONS'&&external&&['/pair/external','/api/hud/omniroute'].includes(url.pathname))return reply(res,204,'','application/json',{'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'300'});
    if(['/pair','/pair/external'].includes(url.pathname)&&req.method==='POST'){
      const externalPair=url.pathname==='/pair/external';
      if(externalPair&&!external)return reply(res,403,'{}');
      const origin=req.headers.origin;
      if(!externalPair&&!['http://'+host,'https://'+host].includes(origin))return reply(res,403,'{}');
      if(Number(req.headers['content-length']||0)>256)return reply(res,413,'{}');
      let body='';try{for await(const chunk of req){body+=chunk;if(body.length>256){reply(res,413,'{}');return;}}}catch{return;}
      let supplied;try{supplied=JSON.parse(body).code;}catch{return denied(res);}
      if(!pairingOpen||!same(supplied,pairCode))return denied(res);
      if(externalPair){if(!reusablePairing)pairingOpen=false;const token=crypto.randomBytes(32).toString('hex');externalTokens.set(token,clock()+86400000);return reply(res,200,JSON.stringify({token,scope:'read_hud_snapshot',expires_at:new Date(clock()+86400000).toISOString()}));}
      if(!reusablePairing)pairingOpen=false;const session=crypto.randomBytes(32).toString('hex');sessions.set(session,clock()+7*86400000);
      const secure=host.endsWith('.trycloudflare.com')?'; Secure':'';
      return reply(res,200,'{"paired":true}','application/json',{'Set-Cookie':`rovor_hud=${session}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${secure}`});
    }
    if(chat&&url.pathname==='/api/chat'&&req.method==='POST'){
      // Paired browser cookie only: never the external bearer, and never cross-origin.
      if(!authenticated)return denied(res);
      if(req.headers.origin!=='http://'+host&&req.headers.origin!=='https://'+host)return reply(res,403,'{}');
      if(!String(req.headers['content-type']||'').startsWith('application/json'))return reply(res,415,'{}');
      if(Number(req.headers['content-length']||0)>CHAT_LIMITS.bodyBytes)return reply(res,413,'{}');
      let body='';try{for await(const chunk of req){body+=chunk;if(body.length>CHAT_LIMITS.bodyBytes){reply(res,413,'{}');return;}}}catch{return;}
      const abort=new AbortController();res.on('close',()=>abort.abort());
      const result=await chat.respond(body,abort.signal);
      if(!result.stream)return reply(res,result.status,JSON.stringify(result.json));
      res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"frame-ancestors 'none'; base-uri 'none'"});
      try{for await(const chunk of result.stream){if(!res.write(chunk))await new Promise(r=>res.once('drain',r));}}catch{}finally{result.done();res.end();}
      return;
    }
    if(req.method!=='GET')return reply(res,405,'{}',undefined,{'Allow':'GET'});
    if(url.pathname==='/'&&!authenticated){
      const login=`<!doctype html><meta name="viewport" content="width=device-width"><title>Pair ROVOR HUD</title><body style="background:#020916;color:#bde5ff;font:16px system-ui;padding:32px"><h1>ROVOR · Connect HUD</h1><p id="status">Pairing this device…</p><script>(async()=>{let code=new URLSearchParams(location.hash.slice(1)).get('pair');history.replaceState(null,'','/');if(!code){document.getElementById('status').textContent='Open the private pairing link printed on your Mac.';return}try{const r=await fetch('/pair',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})});document.getElementById('status').textContent=r.ok?'Connected. Opening HUD…':'Pairing failed or link already used.';if(r.ok)location.reload()}catch{document.getElementById('status').textContent='Connection failed.'}})();</script>`;
      return reply(res,200,login,'text/html');
    }
    if(!authenticated&&!(bearerOK&&url.pathname==='/api/hud/omniroute'))return denied(res);
    if(url.pathname==='/')return reply(res,200,hud.replace('</body>',(quotaAddon?'<script src="/hud-quota.js"></script>':'')+(chat&&chatAddon?'<script src="/hud-chat.js"></script>':'')+'<script>window.ROVOR_QUOTA_BOARD?.start?.();window.ROVOR_START_OMNIROUTE?.();</script></body>'),'text/html');
    if(url.pathname==='/hud-live.js')return reply(res,200,adapter,'text/javascript');
    if(url.pathname==='/hud-quota.js'&&quotaAddon)return reply(res,200,quotaAddon,'text/javascript');
    if(chat&&chatAddon&&url.pathname==='/hud-chat.js'&&authenticated)return reply(res,200,chatAddon,'text/javascript');
    if(chat&&url.pathname==='/api/chat/models'&&authenticated){
      try{return reply(res,200,JSON.stringify({models:await chat.models()}));}catch{return reply(res,503,'{"error":"models_unavailable"}');}
    }
    // The optional loopback diagnostic serves the same read contract. This
    // path accepts only a paired session and has no workforce permissions.
    if(url.pathname==='/api/hud/state'&&authenticated){
      const periods=Object.fromEntries(await Promise.all(['24h','1h','1m'].map(async period=>{
        try{return [period,await collect(period)];}catch{return [period,null];}
      })));
      return reply(res,200,JSON.stringify({periods,limits:[],observed_at:new Date().toISOString()}));
    }
    if(url.pathname==='/api/hud/omniroute'){
      const period=url.searchParams.get('period')||'24h';if(!WINDOWS[period])return reply(res,400,'{"error":"period_invalid"}');
      try{return reply(res,200,JSON.stringify(await collect(period)));}catch{return reply(res,503,'{"error":"omniroute_unavailable_or_unauthorized"}');}
    }
    return reply(res,404,'{}');
  });
  server.requestTimeout=10000;server.headersTimeout=10000;
  return {server,pairCode,allowedHosts,async listen(){await new Promise((r,j)=>{server.once('error',j);server.listen(port,'127.0.0.1',r)});const address=server.address();allowedHosts.add('127.0.0.1:'+address.port);allowedHosts.add('localhost:'+address.port);return address.port;}};
}

function persistentPairCode(){
  const sec='/usr/bin/security',svc='rovordigital.hud.bridge.pair';
  const get=spawnSync(sec,['find-generic-password','-s',svc,'-w'],{encoding:'utf8',timeout:5000});
  if(get.status===0&&/^[0-9a-f]{64}$/.test(get.stdout.trim()))return get.stdout.trim();
  const code=crypto.randomBytes(32).toString('hex');
  const add=spawnSync(sec,['add-generic-password','-U','-a',os.userInfo().username,'-s',svc,'-w',code],{encoding:'utf8',timeout:5000});
  if(add.status!==0)throw new Error('keychain_unavailable');
  return code;
}

function endpointKeyFromKeychain(){
  let key=process.env.OMNIROUTE_API_KEY;
  if(!key&&process.platform==='darwin'){
    const p=spawnSync('/usr/bin/security',['find-generic-password','-s','rovordigital.omniroute.endpoint','-w'],{encoding:'utf8',timeout:5000});if(p.status===0)key=p.stdout.trim();
  }
  return key;
}

async function installedReader(){
  const candidates=[process.env.OMNIROUTE_CLI,path.join(process.env.HOME||'','.local/bin/omniroute'),...String(process.env.PATH||'').split(path.delimiter).map(p=>path.join(p,'omniroute'))].filter(Boolean);
  let root;
  for(const file of candidates){try{let dir=path.dirname(fs.realpathSync(file));for(let i=0;i<5;i++,dir=path.dirname(dir)){if(fs.existsSync(path.join(dir,'bin/cli/api.mjs'))){root=dir;break;}}if(root)break;}catch{}}
  if(!root)throw Error('installed_omniroute_cli_not_found');
  const {getCliToken,CLI_TOKEN_HEADER}=await import(pathToFileURL(path.join(root,'bin/cli/utils/cliToken.mjs')).href);
  const token=await getCliToken();if(!token)throw Error('local_cli_auth_unavailable');
  let endpointKey=process.env.OMNIROUTE_API_KEY;
  if(!endpointKey&&process.platform==='darwin'){
    const p=spawnSync('/usr/bin/security',['find-generic-password','-s','rovordigital.omniroute.endpoint','-w'],{encoding:'utf8',timeout:5000});if(p.status===0)endpointKey=p.stdout.trim();
  }
  return async resource=>{
    if(resource!=='/api/providers'&&resource!=='/api/usage/provider-limits'&&!resource.startsWith('/api/usage/analytics?')&&!resource.startsWith('/api/usage/call-logs?'))throw Error('read_path_denied');
    const headers={'Accept':'application/json',[CLI_TOKEN_HEADER]:token};if(endpointKey)headers.Authorization='Bearer '+endpointKey;
    const r=await fetch('http://127.0.0.1:20128'+resource,{headers,redirect:'error',signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw Error('gateway_read_failed');
    if(Number(r.headers.get('content-length')||0)>4*1024*1024)throw Error('gateway_response_oversized');
    let body='';for await(const chunk of r.body){body+=Buffer.from(chunk).toString('utf8');if(body.length>4*1024*1024)throw Error('gateway_response_oversized');}return JSON.parse(body);
  };
}

export function createWorkerReader(run=promisify(execFile),clock=Date.now){
  let previous=null,at=0,pending=null;
  return async()=>{
    if(previous&&clock()-at<5000)return previous;
    if(pending)return pending;
    pending=(async()=>{
      try{
        const result=await run('python3',[path.join(ROOT,'tools/hud_employee_snapshot.py')],{timeout:8000,maxBuffer:262144,env:process.env});
        const doc=JSON.parse(result.stdout);
        if(!['existing_worker_sqlite_read_only','worker_state_unavailable'].includes(doc.source)||!Array.isArray(doc.employees)||doc.employees.length!==8)throw Error();
        previous=doc;at=clock();return doc;
      }catch{previous=null;return {source:'worker_state_unavailable',employees:[],heartbeat:{available:false}};}
      finally{pending=null;}
    })();return pending;
  };
}

async function main(){
  const remote=process.argv.includes('--remote'),persistent=process.argv.includes('--persistent');
  if(remote&&persistent){console.error('--persistent is local-only and cannot be combined with --remote.');process.exit(2);}
  const reader=await installedReader(),readModels=createCollector(reader),readWorkers=createWorkerReader();
  const collect=async period=>({...await readModels(period),workforce:await readWorkers()});
  const first=await collect('24h');
  const chat=createChat({apiKey:endpointKeyFromKeychain(),status:()=>collect('24h')});
  const bridge=createBridge({collect,chat,chatAddon:fs.readFileSync(path.join(ROOT,'dashboard/command-center/native-v8-9/hud-chat.js'),'utf8'),port:20129,...(persistent?{pairCode:persistentPairCode(),reusablePairing:true}:{}),hud:fs.readFileSync(path.join(ROOT,'dashboard/command-center/native-v8-9/index.html'),'utf8'),adapter:fs.readFileSync(path.join(ROOT,'dashboard/command-center/native-v8-9/live-omniroute.js'),'utf8'),quotaAddon:fs.readFileSync(path.join(ROOT,'dashboard/command-center/native-v8-9/live-quota-board.js'),'utf8')});
  const port=await bridge.listen();
  if(persistent&&process.platform==='darwin'){
    const alerts=createNotifier({notify:macNotify(spawn)});
    const check=()=>collect('24h').then(alerts).catch(()=>{});
    setTimeout(check,60000).unref();setInterval(check,300000).unref();
  }
  console.log(`OmniRoute connected: ${first.connection_count} configured connections; ${first.models.length} recorded models; ${first.request_count} recorded requests in 24h. ${first.quota.records.length} fresh provider-reported quota rows (unknown limits remain unknown).`);
  let tunnel;
  if(remote){
    tunnel=spawn('cloudflared',['tunnel','--url','http://127.0.0.1:'+port,'--no-autoupdate'],{stdio:['ignore','ignore','pipe']});
    tunnel.on('error',()=>{console.log('cloudflared unavailable. Local link only; no software installed.');console.log(`http://127.0.0.1:${port}/#pair=${bridge.pairCode}`)});
    let printed=false,buffer='';tunnel.stderr.on('data',chunk=>{buffer=(buffer+chunk.toString()).slice(-8192);const url=buffer.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);if(url&&!printed){printed=true;bridge.allowedHosts.add(new URL(url[0]).host);console.log('PRIVATE PHONE PAIRING LINK (one use): '+url[0]+'/#pair='+bridge.pairCode);}});
    tunnel.on('exit',()=>{console.log('Remote tunnel stopped. Remote live sync is unavailable.');});
  }else if(persistent)console.log('HUD bridge running (local only). Open http://127.0.0.1:'+port+'/ and pair once; the pairing code is kept in your Keychain.');else console.log(`PRIVATE LOCAL PAIRING LINK (one use): http://127.0.0.1:${port}/#pair=${bridge.pairCode}`);
  for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{tunnel?.kill();bridge.server.close(()=>process.exit(0));});
}
export function isEntrypoint(argvPath=process.argv[1],moduleUrl=import.meta.url){
  try{return !!argvPath&&fs.realpathSync(argvPath)===fs.realpathSync(fileURLToPath(moduleUrl));}catch{return false;}
}
if(isEntrypoint())main().catch(()=>{console.error('HUD bridge could not connect. Check that OmniRoute is running on this Mac, local CLI authentication works, and the saved endpoint key can list models. No worker or authentication settings were changed.');process.exitCode=1;});
