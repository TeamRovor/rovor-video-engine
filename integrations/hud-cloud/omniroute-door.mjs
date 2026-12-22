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
 async function register(){
  if(!configured)return 'unconfigured';
  const health=await send(app+'/api/health',{redirect:'error',signal:AbortSignal.timeout(45000)});
  await health.body?.cancel();
  if(health.status!==200)return 'private_health_'+health.status;
  const summary=env.CONNECTION_TOTALS?JSON.parse(env.CONNECTION_TOTALS):undefined;
  return 'registered_'+await contact({action:'register',healthy:true,summary});
 }
 async function enter(request){
  if(request.method!=='POST'||request.headers.get('origin')!==hud||
     !/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type')||'')||
     Number(request.headers.get('content-length')||0)!==71)return plain(403);
  const match=/^ticket=([a-f0-9]{64})$/.exec(await request.text());
  if(!match||await contact({action:'redeem',ticket:match[1]})!==204)return plain(403,'Open OmniRoute again from the owner HUD.');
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
  for(const name of ['accept','content-type','origin','referer','x-csrf-token','x-xsrf-token','rsc','next-url',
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
 return {register,fetch:async r=>{try{return await serve(r);}catch{return plain(503,'Gateway unavailable. Reopen from the HUD.');}}};
}
if(typeof Bun!=='undefined'){
 const server=consoleServer(Bun.env);
 Bun.serve({port:Number(Bun.env.PORT||8080),hostname:'0.0.0.0',fetch:server.fetch,maxRequestBodySize:8*1024*1024,idleTimeout:90});
 server.register().then(s=>console.log('console_start '+s)).catch(()=>console.log('console_start unavailable'));
}
