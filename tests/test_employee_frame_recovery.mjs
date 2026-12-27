import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {employeeGateway,EMPLOYEE_GATEWAY} from '../integrations/hud-cloud/employee-portal-gateway.mjs';

const hud='https://rovor-hud-telemetry.rovordigital.workers.dev';
const employee='https://employees.rovordigital.com';
const source=readFileSync(new URL('../integrations/hud-cloud/worker.mjs',import.meta.url),'utf8');
const login=source.split('const LOGIN = `')[1].split('`;')[0];
const page=(html,path='login?next=/usage')=>employeeGateway(new Request(hud+EMPLOYEE_GATEWAY+path),
 async()=>new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','ETag':'old','Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'"}}));

test('the deployed form and direct-link variant both escape the sandbox without transferring login data',async()=>{
 const base=login.replace(/<a [^>]*href="https:\/\/rovor-hud-telemetry\.rovordigital\.workers\.dev\/login"[^>]*>.*?<\/a>/,'');
 for(const html of [login,base,base.replace('</main>','<a href="'+hud+'/login">Direct</a></main>')]){
  const r=await page(html),body=await r.text();
  const links=body.match(/<a [^>]+>/g);
  assert.equal(links.length,1);
  assert.ok(links[0].includes('href="'+(html.includes('href="'+hud+'/login"')?hud+'/login':employee+'/')+'"'));
  assert.match(links[0],/target="_blank" rel="noopener noreferrer"/);
  assert.equal(body.split('<script>')[1],html.split('<script>')[1]);
  assert.equal(r.headers.get('etag'),null);
  assert.match(r.headers.get('cache-control'),/no-store/);
  assert.equal(r.headers.get('content-security-policy'),"default-src 'self'; frame-ancestors https://www.rovordigital.com");
 }
 assert.equal(await (await page(login,'usage')).text(),login);
});

test('the login POST stays origin-bound and forwards both host-only cookies unchanged',async()=>{
 const cookies=['rovor_hud_reader','rovor_hud_owner'].map(k=>k+'=fixture; Path=/; HttpOnly; Secure; SameSite=Strict');
 let calls=0;
 for(const origin of [employee,'https://www.rovordigital.com']){
  const r=await employeeGateway(new Request(hud+EMPLOYEE_GATEWAY+'login',{method:'POST',headers:{Origin:origin,'Sec-Fetch-Site':'same-origin'},body:'{}'}),async req=>{
   calls++;
   assert.equal(req.headers.get('Origin'),hud);
   return new Response(null,{status:204,headers:cookies.map(c=>['Set-Cookie',c])});
  });
  assert.equal(r.status,origin===employee?204:403);
  assert.deepEqual(r.headers.getSetCookie(),origin===employee?cookies:[]);
 }
 assert.equal(calls,1);
});

test('Chromium keeps the frame session at phone, compact keyboard and desktop sizes',
 {skip:process.env.ROVOR_FRAME_BROWSER!=='1',timeout:30000},async()=>{
 const {createServer}=await import('node:http');
 const {execFile}=await import('node:child_process');
 const {promisify}=await import('node:util');
 const {mkdtempSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const profile=mkdtempSync(tmpdir()+'/rovor-frame-');
 const sizes=[[390,777],[320,284],[1440,869]];
 const listen=async server=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  return 'http://127.0.0.1:'+server.address().port;
 };
 // Two loopback origins, no live keys, no external page loads. Keep the
 // actual form handler, sandbox and same-site cross-origin embedding.
 const form=await (await page(login)).text();
 const app=createServer((req,res)=>{
  res.setHeader('Content-Type','text/html');
  res.setHeader('Cache-Control','no-store');
  if(req.url==='/login'&&req.method==='GET'){
   res.end(form.replace('</body>',`<script>
    const a=document.querySelector('a'),key=document.querySelector('#key');
    key.focus();
    if(a.target==='_blank' && a.relList.contains('noopener') && a.relList.contains('noreferrer') &&
       document.documentElement.scrollWidth<=innerWidth && a.offsetWidth>0 && key.offsetWidth>0){
     key.value='fixture';document.querySelector('form').requestSubmit();
    }
   </script></body>`));
  }else if(req.url==='/login'&&req.method==='POST'&&req.headers.origin===appURL){
   res.writeHead(204,{'Set-Cookie':'frame_test=yes; HttpOnly; Path=/; SameSite=Strict'});res.end();
  }else if(req.url==='/'&&req.headers.cookie==='frame_test=yes'){
   res.end('<script>parent.postMessage("ready",'+JSON.stringify(parentURL)+')</script>');
  }else{res.writeHead(404);res.end();}
 });
 const appURL=await listen(app);
 const shell=createServer((req,res)=>{
  res.setHeader('Content-Type','text/html');
  res.end(`<body><script>
   const seen=new Set();
   onmessage=e=>{
    if(e.origin!==${JSON.stringify(appURL)}||e.data!=='ready')return;
    seen.add(e.source);
    document.body.dataset.loaded=seen.size;
   };
  </script>`+sizes.map(([w,h])=>`<iframe width="${w}" height="${h}" sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer" src="${appURL}/login"></iframe>`).join(''));
 });
 const parentURL=await listen(shell);
 try{
  const {stdout}=await promisify(execFile)('google-chrome',['--headless','--disable-background-networking','--user-data-dir='+profile,'--virtual-time-budget=5000','--dump-dom',parentURL],{timeout:20000});
  assert.match(stdout,/data-loaded="3"/);
 }finally{
  shell.close();app.close();rmSync(profile,{recursive:true,force:true,maxRetries:3});
 }
});
