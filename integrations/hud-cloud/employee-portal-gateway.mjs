// The Netlify site proxies ONLY employees.rovordigital.com to this path.
// No new session, key, worker or authority: the original private HUD handler
// still checks every credential, lease, route, STOP and origin. The prefix
// is routing, not authentication. Never forward a server bearer or headers.
const HUD='https://rovor-hud-telemetry.rovordigital.workers.dev';
const EMPLOYEE='https://employees.rovordigital.com';
const PARENT='https://www.rovordigital.com';
export const EMPLOYEE_GATEWAY='/_rovor-employee-v1/';
const cookieNames=new Set(['rovor_hud_reader','rovor_hud_owner','__Host-rovor_chat']);
const frameDocuments=new Set(['/','/index.html','/login','/usage','/workforce-review.html','/workforce-review','/owner-activate','/access/continue']);
const deny=()=>Response.json({error:'employee_gateway_denied'},{status:403,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function employeeGateway(request,dispatch){
 const url=new URL(request.url),root=url.pathname===EMPLOYEE_GATEWAY.slice(0,-1),path=root?'':url.pathname.slice(EMPLOYEE_GATEWAY.length);
 if(url.origin!==HUD||!root&&!url.pathname.startsWith(EMPLOYEE_GATEWAY)||path.startsWith('/')||path.startsWith('_rovor-employee-v1')||/%(?:2f|5c|00)/i.test(path)||request.headers.has('Authorization'))return deny();
 const target=new URL(HUD);target.pathname='/'+path;target.search=url.search;
 if(!['GET','HEAD','POST'].includes(request.method)||/^\/(?:mcp(?:\/|$)|api\/hud\/(?:hosted-worker(?:\/|$)|ingest(?:\/|$)|omniroute\/console-channel(?:\/|$)|chat\/(?:bridge|claim|result)(?:\/|$)|workforce\/(?:hosted|tick|intake)(?:\/|$)))/.test(target.pathname))return deny();
 const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
 // The browser's employee origin must be exact for every mutation. Do not
 // translate a customer-site/cross-site Origin or an absent write Origin.
 if(origin&&origin!==EMPLOYEE||request.method==='POST'&&(origin!==EMPLOYEE||site&&site!=='same-origin'))return deny();
 const headers=new Headers();
 for(const name of ['Accept','Content-Type','Range','If-None-Match','If-Modified-Since'])if(request.headers.has(name))headers.set(name,request.headers.get(name));
 const cookies=(request.headers.get('Cookie')||'').split(';').map(s=>s.trim()).filter(s=>cookieNames.has(s.split('=',1)[0])&&s.includes('='));
 if(cookies.length)headers.set('Cookie',cookies.join('; '));
 if(origin===EMPLOYEE)headers.set('Origin',HUD);
 const inner=new Request(target,{method:request.method,headers,...(request.method==='POST'?{body:request.body,duplex:'half'}:{})});
 const res=await dispatch(inner),out=new Headers(res.headers);
 // Host-only secure cookies stay scoped to the employee hostname. Never
 // expose private responses to the Netlify CDN or any shared cache.
 if(/(?:^|;)\s*domain\s*=/i.test(out.get('Set-Cookie')||''))return deny();
 out.set('Cache-Control','private, no-store, max-age=0');out.set('CDN-Cache-Control','no-store');out.set('Netlify-CDN-Cache-Control','no-store');out.append('Vary','Cookie, Authorization, Origin');out.set('X-Robots-Tag','noindex, nofollow');
 const location=out.get('Location');if(location){try{const resolved=new URL(location,HUD);if(resolved.origin===HUD)out.set('Location',EMPLOYEE+resolved.pathname+resolved.search+resolved.hash);}catch{return deny();}}
 // Only the actual UI documents may be framed, and ONLY by the exact public
 // ROVOR website. No wildcard, no removal of artifact/sandbox restrictions.
 if(frameDocuments.has(target.pathname)&&(out.get('Content-Type')||'').includes('text/html')){
  const csp=out.get('Content-Security-Policy')||'';
  const directives=csp.split(';').map(s=>s.trim()).filter(s=>s&&!/^frame-ancestors\b/i.test(s));
  directives.push('frame-ancestors '+PARENT);out.set('Content-Security-Policy',directives.join('; '));out.delete('X-Frame-Options');
 }
 // A browser may accept the POST but withhold the cookie in a frame.
 // Open a fresh top-level context only on a user gesture. Never carry a
 // login value, fragment or return URL into the new tab. The direct HUD
 // disallows framing, so an existing direct link also needs a new context.
 if(request.method==='GET'&&target.pathname==='/login'&&res.status===200&&
    out.get('Content-Type')?.startsWith('text/html')){
  const html=await res.text();
  const direct='href="'+HUD+'/login"';
  const external='target="_blank" rel="noopener noreferrer"';
  const page=html.includes(direct)
   ?html.replace(direct,direct+' '+external)
   :html.replace('</form>','</form><p style="margin:12px 0 0"><a style="display:inline-flex;align-items:center;min-height:44px;color:#bcecff" href="'+EMPLOYEE+'/" '+external+'>Open workspace in a new tab</a></p>');
  for(const header of ['Content-Length','Content-Encoding','ETag','Content-MD5'])out.delete(header);
  return new Response(page,{status:200,headers:out});
 }
 return new Response(res.body,{status:res.status,statusText:res.statusText,headers:out});
}
