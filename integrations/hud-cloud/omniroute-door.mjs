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
export async function hostedCounts(read,clock=Date.now){
 const {connections}=await read('/api/providers');
 if(!Array.isArray(connections))throw Error('inventory');
 const rows=[];
 // Bound concurrent private reads; a single unavailable provider must not
 // hide the other eight. Never fabricate zero usage for an unreadable row.
 async function readProvider(provider){
  const items=connections.filter(c=>c.provider===provider&&c.isActive!==false);
  if(items.length!==1||!/^[a-zA-Z0-9_-]{1,128}$/.test(items[0]?.id||''))return null;
  const id=items[0].id;
  const path='/api/usage/call-logs?excludeTests=1&limit=1&includeTotals=1&connectionId='+id;
  try{
   const totals=(await read(path)).totals;
   if(![totals?.count,totals?.inputTokens,totals?.outputTokens].every(natural))return null;
   const tokens=totals.inputTokens+totals.outputTokens;
   if(!natural(tokens))return null;
   const ok=totals.count?(await read(path+'&status=ok')).totals.count:0;
   if(!natural(ok)||ok>totals.count)return null;
   const limits=[];
   if(Object.hasOwn(tracks,provider)){
    try{
     const {quotas}=await read('/api/usage/'+id);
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
   return {provider,calls:totals.count,ok,tokens,limits};
  }catch{return null;}
 }
 for(let i=0;i<tracked.length;i+=3){
  const batch=await Promise.all(tracked.slice(i,i+3).map(readProvider));
  rows.push(...batch.filter(Boolean));
 }
 if(!rows.length)throw Error('usage unavailable');
 return {at:clock(),rows};
}

export function consoleServer(env,send=fetch,clock=Date.now){
 const hud=env.PRIVATE_HUD_ORIGIN;
 const origin='https://'+env.RAILWAY_PUBLIC_DOMAIN;
 const sessions=new Map();
 const configured=/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(hud)&&
  validDomain.test(env.RAILWAY_PUBLIC_DOMAIN)&&token.test(env.CONSOLE_SERVICE_SECRET);
 async function contact(body){
  const r=await send(hud+'/api/hud/omniroute/console-channel',{method:'POST',redirect:'error',
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+env.CONSOLE_SERVICE_SECRET},
   body:JSON.stringify({...body,origin}),signal:AbortSignal.timeout(12000)});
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
 let refresh=null,lastRead=0;
 async function sample(){
  if(!token.test(env.CONSOLE_INITIAL_PASSWORD)||!await awake())return 503;
  const login=await send(app+'/api/auth/login',{method:'POST',redirect:'manual',
    headers:{'Content-Type':'application/json',Origin:origin,'X-Forwarded-Proto':'https',
      'X-Forwarded-Host':env.RAILWAY_PUBLIC_DOMAIN},body:JSON.stringify({password:env.CONSOLE_INITIAL_PASSWORD}),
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
  const data=await hostedCounts(read,clock);
  const result=await contact({action:'hosted',data});
  if(result===204)lastRead=clock();
  console.log('console_start usage_'+result+'_rows_'+data.rows.length+'_limits_'+data.rows.reduce((n,r)=>n+r.limits.length,0));
  return result;
 }
 async function update(){
   if(lastRead&&clock()-lastRead<60000)return 204;
   if(!refresh)refresh=sample().catch(()=>503).finally(()=>{refresh=null});
   return refresh;
 }
 async function refreshUsage(request){
  if(request.method!=='POST'||request.headers.has('origin')||
    request.headers.get('content-type')!=='text/plain'||request.headers.get('content-length')!=='64')return plain(403);
  const ticket=await request.text();
  if(!token.test(ticket)||await contact({action:'read-ticket',ticket})!==204)return plain(403);
  return await update()===204?new Response(null,{status:204}):plain(503);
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
  const h=new Headers({Location:'/home','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  h.append('Set-Cookie','__Host-rovor_console='+session+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=900');
  // Native OmniRoute still validates its own password. Never send it to a browser.
  // Changed passwords or MFA leave the user at the normal protected login.
  if(token.test(env.CONSOLE_INITIAL_PASSWORD)){
    const login=await send(app+'/api/auth/login',{method:'POST',redirect:'manual',
      headers:{'Content-Type':'application/json',Origin:origin,'X-Forwarded-Proto':'https',
       'X-Forwarded-Host':env.RAILWAY_PUBLIC_DOMAIN},body:JSON.stringify({password:env.CONSOLE_INITIAL_PASSWORD}),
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
  if(!configured||u.host!==env.RAILWAY_PUBLIC_DOMAIN)return plain(403);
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
