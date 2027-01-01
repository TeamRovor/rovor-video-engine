// Railway Function. The OmniRoute container has NO public domain or TCP proxy.
// Only the HUD's short-lived, owner-issued POST can start a console session.
// No bearer auth, arbitrary upstream, or public inference endpoint.
const app='http://omniroute.railway.internal:20128';
const token=/^[a-f0-9]{64}$/;
const validDomain=/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]\.up\.railway\.app$/;
const plain=(code,msg='Access denied')=>new Response(msg,{status:code,headers:{
 'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
 'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"}});
const random=()=>crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');

// Private reads only. Send numbers and provider codes. Discard connection IDs,
// credential metadata, all native log rows, labels and account details.
const tracked=['openrouter','groq','gemini','nvidia','cloudflare-ai','mistral','cohere','sambanova','huggingface'];
const tracks={groq:['requests_per_day','tokens_per_minute'],'cloudflare-ai':['neurons'],mistral:['API Budget']};
const natural=n=>Number.isSafeInteger(n)&&n>=0;
// v3.8.55 /call-logs model filters match actual AND requested names with
// SQL LIKE. Aggregate exact persisted model IDs from one bounded connection
// scan; if the rows and independent totals disagree, no model claim is made.
const MAX_MODEL_SCAN=250,MAX_CATALOG=1600,MAX_DETAIL_BYTES=26000;
const modelId=v=>typeof v==='string'&&v!=='-'&&/^[A-Za-z0-9@._:/+~-]{1,180}$/.test(v);
export function exactModelUsage(rows,totals,ok,provider,connectionId){
 if(!Array.isArray(rows)||![totals?.count,totals?.inputTokens,totals?.outputTokens,ok].every(natural)||
    totals.count>MAX_MODEL_SCAN||ok>totals.count)return null;
 const persisted=rows.filter(r=>r?.active!==true&&r?.completed!==true&&r?.detailState!=='in-memory');
 if(persisted.length!==totals.count)return null;
 const seen=new Set(),models=new Map();let successes=0,input=0,output=0;
 for(const r of persisted){
  if(typeof r?.id!=='string'||!r.id||seen.has(r.id)||r.connectionId!==connectionId||r.provider!==provider||
     !modelId(r.model)||!/^\/(?:api\/)?v1\//.test(r.path||'')||
     !natural(r.status)||r.status>599||![r.tokens?.in,r.tokens?.out].every(natural))return null;
  seen.add(r.id);
  const good=r.status>=200&&r.status<300;
  const m=models.get(r.model)||{id:r.model,calls:0,ok:0,input_tokens:0,output_tokens:0};
  m.calls++;m.ok+=Number(good);m.input_tokens+=r.tokens.in;m.output_tokens+=r.tokens.out;
  successes+=Number(good);input+=r.tokens.in;output+=r.tokens.out;
  if(![m.input_tokens,m.output_tokens,input,output].every(natural))return null;
  models.set(r.model,m);
 }
 if(successes!==ok||input!==totals.inputTokens||output!==totals.outputTokens)return null;
 return {coverage:'complete',models:[...models.values()].sort((a,b)=>b.calls-a.calls||a.id.localeCompare(b.id))};
}
// The management catalog includes configured routes and aliases, not proof
// of current inference entitlement or per-model remaining allowance.
export function hostedCatalog(data,provider){
 const bucket=data?.catalog?.[provider];
 if(!bucket||!Array.isArray(bucket.models)||bucket.models.length>10000)return null;
 const ids=new Map();let invalid=false;
 for(const row of bucket.models){
  if(row?.type&&row.type!=='chat')continue;
  if(!modelId(row?.id)){invalid=true;continue;}
  const previous=ids.get(row.id);
  // A conflicting tag is never promoted to free.
  ids.set(row.id,{id:row.id,free_tag:previous?previous.free_tag&&row.free===true:row.free===true});
 }
 const models=[...ids.values()].sort((a,b)=>a.id.localeCompare(b.id));
 return {reported:models.length,complete:!invalid&&models.length<=MAX_CATALOG,models:models.slice(0,MAX_CATALOG)};
}
export function fitModelDetail(detail){
 const size=()=>new TextEncoder().encode(JSON.stringify(detail)).length;
 // Preserve exact usage. If a very large catalog exceeds the Worker body
 // limit, retain a bounded list and explicitly report the omitted coverage.
 if(detail.usage&&new TextEncoder().encode(JSON.stringify(detail.usage)).length>MAX_DETAIL_BYTES-1000)detail.usage=null;
 if(detail.catalog&&size()>MAX_DETAIL_BYTES){
   const all=detail.catalog.models;let lo=0,hi=all.length;
   detail.catalog.complete=false;
   while(lo<hi){const mid=Math.ceil((lo+hi)/2);detail.catalog.models=all.slice(0,mid);
    if(size()<=MAX_DETAIL_BYTES)lo=mid;else hi=mid-1;}
   detail.catalog.models=all.slice(0,lo);
 }
 if(size()>MAX_DETAIL_BYTES)detail.usage=null;
 return detail;
}
export function catalogChunks(at,provider,catalog){
 if(!catalog||!catalog.models.length)return [];
 const pieces=[];let rows=[],bytes=0;
 for(const model of catalog.models){
  const n=new TextEncoder().encode(JSON.stringify(model)).length+1;
  if(rows.length&&bytes+n>24000){pieces.push(rows);rows=[];bytes=0;}
  rows.push(model);bytes+=n;
 }
 if(rows.length)pieces.push(rows);
 if(pieces.length>16)return []; // preserve the explicit partial detail instead
 return pieces.map((models,index)=>({at,provider,index,parts:pieces.length,reported:catalog.reported,
   complete:catalog.complete,models}));
}
// Inventory comes from the same authenticated complete provider list, not
// from call history. Never export connection IDs, names or key material.
export function connectionInventory(connections){
 if(!Array.isArray(connections)||connections.length>1000||connections.some(c=>!c||typeof c.provider!=='string'||!c.provider))return null;
 const ids=new Set();
 for(const c of connections.filter(c=>tracked.includes(c.provider))){
  if(!/^[a-zA-Z0-9_-]{1,128}$/.test(c.id||'')||ids.has(c.id))return null;
  ids.add(c.id);
 }
 return tracked.map(provider=>{
  const items=connections.filter(c=>c.provider===provider);
  return {provider,connection_count:items.length,enabled_count:items.every(c=>typeof c.isActive==='boolean')?items.filter(c=>c.isActive).length:null};
 });
}
function combineModelUsage(parts){
 if(parts.some(p=>!p||p.coverage!=='complete'))return null;
 const models=new Map();
 for(const p of parts)for(const m of p.models){
  const sum=models.get(m.id)||{id:m.id,calls:0,ok:0,input_tokens:0,output_tokens:0};
  for(const k of ['calls','ok','input_tokens','output_tokens']){sum[k]+=m[k];if(!natural(sum[k]))return null;}
  models.set(m.id,sum);
 }
 if(models.size>MAX_MODEL_SCAN)return null;
 return {coverage:'complete',models:[...models.values()].sort((a,b)=>b.calls-a.calls||a.id.localeCompare(b.id))};
}
export async function hostedCounts(read,clock=Date.now,{includeModels=false,publishAggregate=null}={}){
 const {connections}=await read('/api/providers');
 if(!Array.isArray(connections))throw Error('inventory');
 const inventory=connectionInventory(connections);
 const rows=[],detailByProvider=new Map(),detailPlans=new Map();
 // Bound concurrent private reads; a single unavailable provider must not
 // hide the other eight. Never fabricate zero usage for an unreadable row.
 async function readProvider(provider){
  const items=connections.filter(c=>c?.provider===provider&&c.isActive!==false);
  if(!items.length||items.length>8||items.some(c=>!/^[a-zA-Z0-9_-]{1,128}$/.test(c.id||''))||new Set(items.map(c=>c.id)).size!==items.length)return null;
  const limits=[],plans=[];let calls=0,ok=0,tokens=0;
  try{
   // Multiple currently enabled accounts may belong to one provider. Sum
   // exactly observed call/token logs only when every account read succeeds.
   for(const item of items){
    // The aggregate needs counters, not a large raw log response. This
    // matters for busy accounts above the exact model-scan coverage bound.
    const id=item.id,path='/api/usage/call-logs?excludeTests=1&limit=1&includeTotals=1&connectionId='+id;
    const sample=await read(path),totals=sample.totals;
    if(![totals?.count,totals?.inputTokens,totals?.outputTokens].every(natural))return null;
    const successes=totals.count?(await read(path.replace(/limit=\d+/,'limit=1')+'&status=ok')).totals.count:0;
    if(!natural(successes)||successes>totals.count)return null;
    calls+=totals.count;ok+=successes;tokens+=totals.inputTokens+totals.outputTokens;
    if(![calls,ok,tokens].every(natural))return null;
    if(includeModels)plans.push({id,totals:{count:totals.count,inputTokens:totals.inputTokens,outputTokens:totals.outputTokens},successes,
     ready:totals.count<=1||totals.count>MAX_MODEL_SCAN,usage:totals.count<=1?exactModelUsage(totals.count===0?[]:sample.rows,totals,successes,provider,id):null});
   }
   // Quotas belong to individual accounts. Never add separate/shared limits
   // or label one account's allowance as a whole multi-account provider.
   if(items.length===1&&Object.hasOwn(tracks,provider)){
    try{
     const {quotas}=await read('/api/usage/'+items[0].id);
     for(const key of tracks[provider]){
       const q=quotas?.[key];
       if(!q||q.unlimited||![q.total,q.used,q.remaining].every(n=>Number.isFinite(n)&&n>=0&&n<1e15)||q.total===0||q.remaining>q.total)continue;
       if(key==='API Budget'&&!/^[A-Z]{3}$/.test(q.currency||''))continue;
       const reset=Date.parse(q.resetAt);
       limits.push({key,used:q.used,total:q.total,left:q.remaining,reset:natural(reset)?reset:null,
        currency:key==='API Budget'?q.currency:null});
     }
    }catch{} // Missing usage permissions are not an inference failure.
   }
   if(includeModels)detailPlans.set(provider,plans);
   return {provider,calls,ok,tokens,limits};
  }catch{return null;}
 }
 // Keep the same maximum of three provider reads, but avoid a fixed
 // batch barrier: one slow account must not leave two proven read slots idle.
 // Store by original index to keep the exact stable provider order.
 const readings=new Array(tracked.length);let next=0;
 async function readSlot(){
  for(;;){const i=next++;if(i>=tracked.length)return;readings[i]=await readProvider(tracked[i]);}
 }
 await Promise.all(Array.from({length:3},()=>readSlot()));
 rows.push(...readings.filter(Boolean));
 if(!rows.length&&!inventory)throw Error('usage unavailable');
 // Account counters and allowances have already been read. Persist their
 // original observation before any optional catalog request can stall.
 const at=clock(),aggregate={at,rows,...(inventory?{inventory}:{})};
 const publication=publishAggregate?await publishAggregate(aggregate):null;
 if(!includeModels)return aggregate;
 const details=[],catalogParts=[];
 if(publishAggregate&&publication!==204)return {...aggregate,publication,details,catalogParts};
 // Only after the account reading has been saved, retrieve the larger
 // detail evidence where exact coverage is even possible. A changed total
 // is not the same observation; do not attach it to the saved aggregate.
 let detailIndex=0;
 async function detailSlot(){
  for(;;){
   const row=rows[detailIndex++];if(!row)return;
   const plans=detailPlans.get(row.provider)||[],parts=[];
   if(plans.some(p=>p.ready&&!p.usage)){detailByProvider.set(row.provider,null);continue;}
   for(const plan of plans){
    if(plan.ready){parts.push(plan.usage);continue;}
    try{
     const sample=await read('/api/usage/call-logs?excludeTests=1&limit='+MAX_MODEL_SCAN+'&includeTotals=1&connectionId='+plan.id);
     if(!['count','inputTokens','outputTokens'].every(k=>sample.totals?.[k]===plan.totals[k])){parts.push(null);continue;}
     parts.push(exactModelUsage(sample.rows,plan.totals,plan.successes,row.provider,plan.id));
    }catch{parts.push(null);}
   }
   detailByProvider.set(row.provider,combineModelUsage(parts));
  }
 }
 await Promise.all(Array.from({length:3},()=>detailSlot()));
 let catalog=null;
 if(rows.length){try{catalog=await read('/api/models/catalog?configuredOnly=1');}catch{}}
 for(const row of rows){
   const full=hostedCatalog(catalog,row.provider);
   const detail=fitModelDetail({at,provider:row.provider,usage:detailByProvider.get(row.provider)??null,
     catalog:full?{...full,models:[...full.models]}:null});
   details.push(detail);
   if(full&&detail.catalog.models.length<full.models.length)
     catalogParts.push(...catalogChunks(at,row.provider,full));
 }
 return {...aggregate,details,catalogParts,...(publishAggregate?{publication}:{})};
}

export function consoleServer(env,send=fetch,clock=Date.now){
 const hud=env.PRIVATE_HUD_ORIGIN;
 const domain=env.ROVOR_CONSOLE_DOMAIN??env.RAILWAY_PUBLIC_DOMAIN;
 const portable=env.ROVOR_CONSOLE_DOMAIN!==undefined;
 const origin='https://'+domain;
 const hudTransport=portable&&domain==='omni.rovordigital.com'&&env.ROVOR_VPS_HUD_LOCAL==='1'?'http://rovor-hud-runtime:18332':hud;
 const sessions=new Map();
 const configured=/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(hud)&&
  (portable?domain==='omni.rovordigital.com'&&!env.RAILWAY_PUBLIC_DOMAIN:validDomain.test(domain))&&token.test(env.CONSOLE_SERVICE_SECRET);
 async function contact(body){
  // The VPS receiver uses a short HTTP/1.1 idle timeout. Native account
  // reads can take longer between ticket redemption and aggregate delivery.
  // Use a fresh private socket for each small authenticated control POST:
  // Bun's keepalive:false (not just Connection: close) prevents reuse.
  // One aggregate callback has slightly more time; never resend it.
  const privateTransport=hudTransport!==hud;
  const r=await send(hudTransport+'/api/hud/omniroute/console-channel',{method:'POST',redirect:'error',
   ...(privateTransport?{keepalive:false}:{}),
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.CONSOLE_SERVICE_SECRET,...(privateTransport?{Connection:'close'}:{})},
   body:JSON.stringify({...body,origin}),signal:AbortSignal.timeout(privateTransport&&body.action==='hosted'?20000:12000)});
  await r.body?.cancel().catch(()=>{});
  return r.status;
 }

 // Private networking can wake the container before its port accepts requests.
 // Retry only the idempotent health check. Never replay a login or an operation.
 let waking=null;
 async function awake(){
  if(!waking)waking=(async()=>{
   for(const wait of [0,1000,2000,3500,6000,8500]){
    if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
    try{
     const r=await send(app+'/api/health',{redirect:'error',signal:AbortSignal.timeout(4000)});
     await r.body?.cancel();
     if(r.status===200)return true;
     if(r.status<500)return false;
    }catch{}
   }
   return false;
  })().finally(()=>{waking=null});
  return waking;
 }
 let refresh=null,lastRead=0,lastFailure=null;
 async function sample(){
  // Fixed diagnostic stages only; available only after a valid read ticket.
  lastFailure='native_configuration';
  if(!token.test(env.CONSOLE_INITIAL_PASSWORD))return 503;
  lastFailure='native_health';
  if(!await awake())return 503;
  lastFailure='native_login';
  const login=await send(app+'/api/auth/login',{method:'POST',redirect:'manual',
    headers:{'Content-Type':'application/json',Origin:origin,'X-Forwarded-Proto':'https',
      'X-Forwarded-Host':domain},body:JSON.stringify({password:env.CONSOLE_INITIAL_PASSWORD}),
    signal:AbortSignal.timeout(45000)});
  const cookie=login.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
  await login.body?.cancel();
  if(login.status!==200||!cookie.includes('auth_token='))return 503;
  const read=async path=>{
    const r=await send(app+path,{headers:{Cookie:cookie,Accept:'application/json'},
      redirect:'error',signal:AbortSignal.timeout(12500)});
    if(!r.ok)throw Error('read');
    return r.json();
  };
  lastFailure='provider_read';
  const data=await hostedCounts(read,clock,{includeModels:true,publishAggregate:async aggregate=>{
   lastFailure='aggregate_publish';
   let status;
   try{status=await contact({action:'hosted',data:aggregate});}
   catch(error){status=['AbortError','TimeoutError'].includes(error?.name)?504:502;}
   if(status===204){lastRead=clock();lastFailure=null;}
   return status;
  }});
  const result=data.publication;
  let details=0;
  if(result===204){
   // Publish one small sanitized provider detail per existing registered
   // gateway. Aggregate read remains successful if a detail cannot persist.
   const published=await Promise.allSettled(data.details.map(d=>contact({action:'hosted-models',data:d})));
   details=published.filter(p=>p.status==='fulfilled'&&p.value===204).length;
   const eligible=new Set(data.details.filter((_,i)=>published[i].status==='fulfilled'&&published[i].value===204).map(d=>d.provider));
   const parts=data.catalogParts.filter(p=>eligible.has(p.provider));
   // Separate bounded messages preserve full catalogs without raising the
   // Worker's global body cap or resending raw provider data.
   for(let i=0;i<parts.length;i+=4)await Promise.allSettled(parts.slice(i,i+4).map(p=>contact({action:'hosted-catalog-part',data:p})));
  }
  console.log('console_start usage_'+result+'_rows_'+data.rows.length+'_limits_'+data.rows.reduce((n,r)=>n+r.limits.length,0)+'_model_detail_'+details);
  return result;
 }
 async function update(){
   if(lastRead&&clock()-lastRead<60000)return 204;
   if(!refresh)refresh=sample().catch(()=>503).finally(()=>{refresh=null});
   return refresh;
 }
 async function refreshUsage(request){
  const length=request.headers.get('content-length');
  if(request.method!=='POST'||request.headers.has('origin')||
    request.headers.get('content-type')!=='text/plain'||length!==null&&length!=='64'||!request.body)return plain(403);
  // A reverse proxy can send an otherwise valid 64-byte ticket in chunked
  // transport. Check the exact bounded body, not a mandatory length header.
  const bytes=new Uint8Array(64),reader=request.body.getReader();let offset=0;
  try{
   for(;;){const {done,value}=await reader.read();if(done)break;
    if(offset+value.byteLength>bytes.length)return plain(403);
    bytes.set(value,offset);offset+=value.byteLength;
   }
  }finally{await reader.cancel().catch(()=>{});}
  if(offset!==bytes.length)return plain(403);
  let ticket;try{ticket=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{return plain(403);}
  if(!token.test(ticket)||await contact({action:'read-ticket',ticket})!==204)return plain(403);
  const status=await update();
  if(status===204)return new Response(null,{status:204});
  // The ticket is already redeemed. Preserve the actual bounded aggregate
  // rejection or transport status so scheduled diagnostics are actionable;
  // never expose an upstream body or retry a possibly committed write.
  const failure=plain(lastFailure==='aggregate_publish'&&[400,401,403,409,422,429,500,502,503,504].includes(status)?status:503);
  if(lastFailure)failure.headers.set('X-ROVOR-Usage-Stage',lastFailure);
  return failure;
 }
 async function register(){
  if(!configured)return 'unconfigured';
  if(!await awake())return 'private_health_unavailable';
  const summary=env.CONNECTION_TOTALS?JSON.parse(env.CONNECTION_TOTALS):undefined;
  return 'registered_'+await contact({action:'register',healthy:true,summary});
 }
 async function enter(request){
  if(request.method!=='POST'||request.headers.get('origin')!==hud||
     !/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type')||'')||
     Number(request.headers.get('content-length')||0)!==71)return plain(403);
  const match=/^ticket=([a-f0-9]{64})$/.exec(await request.text());
  if(!match||await contact({action:'redeem',ticket:match[1]})!==204)return plain(403,'Open OmniRoute again from the owner HUD.');
  if(!await awake())return plain(503,'The gateway is still starting. Reopen OmniRoute from the HUD.');
  const session=random();
  sessions.set(session,clock()+900000);
  const h=new Headers({Location:'/dashboard/providers','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  h.append('Set-Cookie','__Host-rovor_console='+session+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=900');
  // Native OmniRoute still validates its own password. Never send it to a browser.
  // Changed passwords or MFA leave the user at the normal protected login.
  if(token.test(env.CONSOLE_INITIAL_PASSWORD)){
    const login=await send(app+'/api/auth/login',{method:'POST',redirect:'manual',
      headers:{'Content-Type':'application/json',Origin:origin,'X-Forwarded-Proto':'https',
       'X-Forwarded-Host':domain},body:JSON.stringify({password:env.CONSOLE_INITIAL_PASSWORD}),
      signal:AbortSignal.timeout(45000)});
    if(login.status===200)for(const c of login.headers.getSetCookie()){
     if(!/;\s*domain=/i.test(c))h.append('Set-Cookie',c);
    }
    await login.body?.cancel();
  }
  return new Response(null,{status:303,headers:h});
 }
 async function serve(request){
  const u=new URL(request.url);
  if(!configured||u.host!==domain)return plain(403);
  if(u.pathname==='/usage-refresh'&&!u.search)return refreshUsage(request);
  if(u.pathname==='/enter'&&!u.search)return enter(request);
  const parts=(request.headers.get('cookie')||'').split(';').map(x=>x.trim());
  const auth=parts.filter(x=>x.startsWith('__Host-rovor_console='));
  const id=auth.length===1?auth[0].slice('__Host-rovor_console='.length):'';
  const now=clock();
  for(const [k,t] of sessions)if(t<=now)sessions.delete(k);
  if(!token.test(id)||!sessions.has(id))return plain(403,'Use the private ROVOR HUD to open OmniRoute.');
  if(request.headers.has('Authorization')||request.headers.has('Upgrade'))return plain(403);
  if(!['GET','HEAD','POST','PATCH','PUT','DELETE'].includes(request.method))return plain(405);
  if(!['GET','HEAD'].includes(request.method)&&request.headers.get('Origin')!==origin)return plain(403);
  const dest=new URL(app);
  // Copy path and query individually. Neither can select an upstream host.
  dest.pathname=u.pathname;dest.search=u.search;
  if(/^\/\/|\\|%(?:2f|5c|25|2e)/i.test(u.pathname)||
     /^\/(?:api\/)?(?:v1(?:beta)?|mcp|openai|anthropic|chat\/completions|responses)(?:\/|$)/i.test(decodeURIComponent(u.pathname)))
   return plain(403);
  const headers=new Headers({'X-Forwarded-Host':u.host,'X-Forwarded-Proto':'https'});
  for(const name of ['accept','content-type','origin','referer','x-csrf-token','x-xsrf-token','x-omniroute-csrf','rsc','next-url',
     'next-router-state-tree','next-router-prefetch','next-action','sec-fetch-site','accept-language'])
    if(request.headers.has(name))headers.set(name,request.headers.get(name));
  const native=parts.filter(x=>x&&!x.startsWith('__Host-rovor_console=')).join('; ');
  if(native)headers.set('cookie',native);
  const upstream=await send(dest.href,{method:request.method,headers,redirect:'manual',
   body:request.body,duplex:'half',signal:AbortSignal.timeout(60000)});
  const h=new Headers(upstream.headers);
  for(const key of ['transfer-encoding','connection','content-encoding','content-length','access-control-allow-origin','access-control-allow-credentials'])h.delete(key);
  h.set('Cache-Control','private, no-store');h.set('Referrer-Policy','no-referrer');h.set('X-Frame-Options','DENY');
  if(h.has('location')){
    const location=new URL(h.get('location'),origin+u.pathname);
    if(location.origin!==origin&&location.origin!==app)return plain(403);
    h.set('location',origin+location.pathname+location.search);
  }
  if(u.pathname==='/api/auth/logout')sessions.delete(id);
  return new Response(upstream.body,{status:upstream.status,headers:h});
 }
 return {register,update,fetch:async r=>{try{return await serve(r);}catch{return plain(503,'Gateway unavailable. Reopen from the HUD.');}}};
}
if(typeof Bun!=='undefined'){
 const server=consoleServer(Bun.env);
 Bun.serve({port:Number(Bun.env.PORT||8080),hostname:'0.0.0.0',fetch:server.fetch,maxRequestBodySize:8*1024*1024,idleTimeout:90});
 server.register().then(async s=>{
  console.log('console_start '+s);
  if(s==='registered_204'&&Bun.env.SAMPLE_ON_RELEASE==='1')console.log('console_start read_'+await server.update());
 }).catch(()=>console.log('console_start unavailable'));
}
