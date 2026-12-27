import {pathToFileURL} from 'node:url';
const DIRECT='https://rovor-hud-telemetry.rovordigital.workers.dev';
const DOMAIN='https://employees.rovordigital.com';
const known=new Set(['unauthorized','origin_denied','employee_gateway_denied','invalid_login','service_not_configured']);
async function result(r){
 let error=null;
 if(r.status!==204&&r.headers.get('content-type')?.includes('application/json')){
  try{const d=await r.json();if(known.has(d?.error))error=d.error;}catch{}
 }else await r.body?.cancel().catch(()=>{});
 return {status:r.status,error};
}
const request=(send,origin,path,opts={})=>send(origin+path,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000),...opts});
const login=(send,origin,token)=>request(send,origin,'/login',{method:'POST',headers:{Origin:origin,'Sec-Fetch-Site':'same-origin','Content-Type':'application/json'},body:JSON.stringify({token})});
export async function probeEmployeeLogin({send=fetch,reader,owner}={}){
 const out={};
 for(const [label,origin] of [['direct',DIRECT],['domain',DOMAIN]]){
  const bad=await result(await login(send,origin,'invalid-rovor-diagnostic-only'));
  const unauth=await result(await request(send,origin,'/api/hud/status'));
  out[label]={invalid_login:bad,anonymous_status:unauth};
  if(bad.status!==401||bad.error!=='unauthorized'||unauth.status!==401||unauth.error!=='unauthorized')continue;
  for(const [kind,token] of [['reader',reader],['owner',owner]]){
   if(typeof token!=='string'||token.length<32||/[\r\n]/.test(token))continue;
   const res=await login(send,origin,token),summary=out[label][kind]=await result(res);
   if(res.status!==204)continue;
   // Keep the session only in memory and use only the exact approved origin.
   const cookies=res.headers.getSetCookie(),cookie=cookies.find(c=>c.startsWith('rovor_hud_reader=')&&!c.includes('Max-Age=0'));
   const ownerCookie=cookies.find(c=>c.startsWith('rovor_hud_owner=')&&!c.includes('Max-Age=0'));
   summary.reader_cookie=!!cookie&&/;\s*Secure(?:;|$)/i.test(cookie)&&/;\s*HttpOnly(?:;|$)/i.test(cookie)&&!/;\s*Domain=/i.test(cookie);
   summary.owner_cookie=!!ownerCookie&&!/;\s*Domain=/i.test(ownerCookie);
   if(!summary.reader_cookie)continue;
   const cookieHeader=[cookie,...(ownerCookie?[ownerCookie]:[])].map(c=>c.split(';')[0]).join('; ');
   const home=await request(send,origin,'/',{headers:{Cookie:cookieHeader,'Sec-Fetch-Site':'same-origin'}});
   summary.workspace_status=home.status;await home.body?.cancel().catch(()=>{});
   const status=await request(send,origin,'/api/hud/status',{headers:{Cookie:cookieHeader,'Sec-Fetch-Site':'same-origin'}});
   summary.authenticated_status=status.status;await status.body?.cancel().catch(()=>{});
  }
 }
 return out;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 // Keep the browser fixture on the unprivileged PR runner only.
 if(process.argv.includes('--anonymous')&&process.env.GITHUB_EVENT_NAME==='pull_request'){
  const {execFileSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  execFileSync(process.execPath,['--test',fileURLToPath(new URL('../../tests/test_employee_frame_recovery.mjs',import.meta.url))],
   {stdio:'inherit',env:{PATH:process.env.PATH,HOME:process.env.HOME,ROVOR_FRAME_BROWSER:'1'}});
 }
 try{
  const out=await probeEmployeeLogin(process.argv.includes('--anonymous')?{}:{reader:process.env.ROVOR_HUD_READER_TOKEN,owner:process.env.ROVOR_HUD_OWNER_TOKEN});
  console.log('ROVOR_EMPLOYEE_DOMAIN_LOGIN '+JSON.stringify(out));
  // Anonymous-only probe records real transport behavior but does not hold a repair PR.
  if(!process.argv.includes('--anonymous')&&(!out.domain?.reader?.reader_cookie||out.domain.reader.authenticated_status!==200||out.domain.reader.workspace_status!==200))process.exitCode=1;
 }catch{console.error('ROVOR_EMPLOYEE_DOMAIN_LOGIN transport_unavailable');process.exitCode=1;}
}
