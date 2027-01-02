import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {saveNativeAppDescriptor,readNativeAppIndex,nativeAppDescriptorFile} from '../integrations/hud-cloud/native-app-preview.mjs';
import {nativeAppIntent,appStateReducer,createNativeAppPreview,nativeAppReceiptFromDocument,isNativeAppDocument,standaloneNativeAppHtml,runPublicAppPreview,mountNativeAppPreview,nativeAppReceiptFromIndex,mountNativeAppLibrary} from '../dashboard/command-center/native-v8-9/native-app-preview.mjs';
const id='3ea84269-cce5-4192-8a27-e3801b30dfea';
test('explicit application intent builds only a known functioning preview',()=>{
 assert.deepEqual(nativeAppIntent('Build an app'),{kind:'tasks'});
 assert.deepEqual(nativeAppIntent('Please create a lead tracker app'),{kind:'leads'});
 assert.deepEqual(nativeAppIntent('Build a simple app for managing inventory'),{kind:'inventory'});
 assert.deepEqual(nativeAppIntent('Make a quote calculator app'),{kind:'quote'});
 assert.deepEqual(nativeAppIntent('Build an app for Uber'),{kind:'unsupported'});
 assert.deepEqual(nativeAppIntent('Build a task tracker app with API integration'),{kind:'unsupported'});
 assert.equal(nativeAppIntent('Design a website'),null);
 assert.equal(nativeAppIntent('How do I build an app?'),null);
 assert.equal(nativeAppIntent('Do not build an app'),null);
});
test('task and lead apps implement actual add, status change and removal',()=>{
 let s=appStateReducer('tasks',null,{type:'add',label:'Launch ROVOR site'});
 assert.equal(s.rows.length,1);assert.equal(s.rows[0].status,'todo');
 s=appStateReducer('tasks',s,{type:'next',id:1});
 assert.equal(s.rows[0].status,'done');
 s=appStateReducer('tasks',s,{type:'remove',id:1});
 assert.equal(s.rows.length,0);
 s=appStateReducer('leads',null,{type:'add',label:'Contact'});
 s=appStateReducer('leads',s,{type:'next',id:1});
 assert.equal(s.rows[0].status,'contacted');
 s=appStateReducer('leads',s,{type:'next',id:1});
 assert.equal(s.rows[0].status,'won');
});
test('inventory and quote apps maintain real quantities and arithmetic inputs',()=>{
 let s=appStateReducer('inventory',null,{type:'add',label:'Camera',quantity:2});
 s=appStateReducer('inventory',s,{type:'increment',id:1,delta:1});assert.equal(s.rows[0].quantity,3);
 s=appStateReducer('inventory',s,{type:'increment',id:1,delta:-1});assert.equal(s.rows[0].quantity,2);
 let q=appStateReducer('quote',null,{type:'add',label:'Editing',quantity:2,rate:65});
 q=appStateReducer('quote',q,{type:'tax',value:6});
 assert.equal(q.rows[0].quantity*q.rows[0].rate,130);assert.equal(q.tax,6);
 const invalid=appStateReducer('quote',q,{type:'add',label:'Invalid',quantity:1,rate:-10});assert.equal(invalid.rows.length,1);
});
function appDatabase(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 sql.exec('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1');
 const db={prepare(query){const stmt=sql.prepare(query);let args=[];const api={bind(...v){args=v;return api;},async first(){return stmt.get(...args)||null;},async all(){return {results:stmt.all(...args)};},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}};return api;}};
 return {sql,db};
}
function fakeFetch(db,requests=[],drop=false){
 return async(path,opts)=>{
  requests.push([path,opts]);
  if(opts.method==='POST'){
   const result=await saveNativeAppDescriptor(db,JSON.parse(opts.body),1798709000000);
   if(drop)throw Error('transport');
   return Response.json(result.body,{status:result.status});
  }
  if(path==='/api/hud/tools/app-preview'){const result=await readNativeAppIndex(db);return Response.json(result.body,{status:result.status});}
  const m=/^\/api\/hud\/tools\/app-preview\/([a-f0-9-]{36})\/([a-f0-9]{64})$/.exec(path);
  return m&&await nativeAppDescriptorFile(db,m[1],m[2])||new Response('missing',{status:404});
 };
}
test('bare lead tracker aliases resolve only to the fixed private lead descriptor',async()=>{
 for(const text of ['Build a lead tracker','Create a sales lead tracker','Make a prospect tracker','Build a sales pipeline tracker','Design a leads tracker','Develop a prospects tracker','Please create a lead tracker app'])
  assert.deepEqual(nativeAppIntent(text),{kind:'leads'},text);
 for(const text of ['Build a lead tracker that connects to CRM','Build a prospect tracker with login','Build a sales pipeline tracker for customer data','Do not build a lead tracker','How to build a prospect tracker'])
  assert.equal(nativeAppIntent(text),null,text);
 assert.deepEqual(nativeAppIntent('Build a lead tracker app with API integration'),{kind:'unsupported'});
 assert.deepEqual(nativeAppIntent('Build a project tracker'),{kind:'tasks'});
 assert.deepEqual(nativeAppIntent('Build an inventory tracker'),{kind:'inventory'});
 assert.deepEqual(nativeAppIntent('Make a quote calculator'),{kind:'quote'});
 const {sql,db}=appDatabase(),requests=[];
 try{
  const result=await createNativeAppPreview(nativeAppIntent('Build a lead tracker'),id,fakeFetch(db,requests));
  assert.equal(requests.length,1);assert.equal(requests[0][0],'/api/hud/tools/app-preview');
  assert.equal(requests[0][1].credentials,'same-origin');assert.equal(requests[0][1].method,'POST');
  assert.deepEqual(JSON.parse(requests[0][1].body),{id,kind:'leads'});
  assert.equal(result.receipt.saved,true);assert.equal(result.receipt.kind,'leads');
  const file=await nativeAppDescriptorFile(db,id,result.receipt.sha256);
  assert.equal(file.status,200);
  assert.deepEqual(JSON.parse(await file.text()),{format:'rovor.app.preview.v1',kind:'leads',title:'ROVOR Lead Tracker'});
  assert.equal(sql.prepare('SELECT count(*) AS n FROM hud_native_app_previews').get().n,1);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM hud_owner_documents').get().n,0);
 }finally{sql.close();}
});
test('private cloud app save routes only id and enum to dedicated ledger; receipt reopens exact descriptor',async()=>{
 const {sql,db}=appDatabase(),requests=[],result=await createNativeAppPreview({kind:'tasks'},id,fakeFetch(db,requests));
 assert.equal(requests.length,1);assert.equal(requests[0][0],'/api/hud/tools/app-preview');
 assert.equal(requests[0][1].method,'POST');assert.equal(requests[0][1].credentials,'same-origin');
 assert.deepEqual(JSON.parse(requests[0][1].body),{id,kind:'tasks'});
 assert.equal(result.receipt.saved,true);assert.match(result.message,/saved in Files/);
 assert.equal(isNativeAppDocument(result.receipt),true);
 const index=await readNativeAppIndex(db);assert.equal(index.status,200);assert.equal(index.body.items.length,1);
 assert.deepEqual(nativeAppReceiptFromIndex(index.body.items[0]),result.receipt);
 assert.equal(nativeAppReceiptFromDocument(result.receipt).storage,'owner');
 const response=await nativeAppDescriptorFile(db,id,result.receipt.sha256);assert.equal(response.status,200);
 assert.deepEqual(JSON.parse(await response.text()),{format:'rovor.app.preview.v1',kind:'tasks',title:'ROVOR Project Tracker'});
 assert.equal(await nativeAppDescriptorFile(db,id,'0'.repeat(64)),null);
 assert.equal(sql.prepare('SELECT count(*) AS n FROM hud_owner_documents').get().n,0);
});
test('lost response is reconciled by exact app identity without retrying POST',async()=>{
 const {sql,db}=appDatabase(),seen=[];
 const result=await createNativeAppPreview({kind:'lead'},id).catch(e=>e.message);assert.equal(result,'app_request_invalid');
 const saved=await createNativeAppPreview({kind:'leads'},id,fakeFetch(db,seen,true));
 assert.equal(saved.receipt.saved,true);assert.equal(seen.filter(r=>r[1].method==='POST').length,1);assert.equal(seen.length,2);
 assert.equal(sql.prepare('SELECT count(*) AS n FROM hud_native_app_previews').get().n,1);
});
test('app descriptors enforce STOP, prevent arbitrary user content and preserve original identity',async()=>{
 const {sql,db}=appDatabase(),now=1798709000000;
 assert.equal((await saveNativeAppDescriptor(db,{id,kind:'tasks',entries:['private']},now)).status,400);
 assert.equal((await saveNativeAppDescriptor(db,{id,kind:'script'},now)).status,400);
 sql.exec('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1');
 assert.equal((await saveNativeAppDescriptor(db,{id,kind:'tasks'},now)).body.error,'app_preview_stopped');
 sql.exec('UPDATE hud_cloud_workforce_control SET enabled=1 WHERE id=1');
 assert.equal((await saveNativeAppDescriptor(db,{id,kind:'tasks'},now)).status,201);
 sql.exec('UPDATE hud_cloud_workforce_control SET enabled=0 WHERE id=1');
 assert.equal((await saveNativeAppDescriptor(db,{id,kind:'tasks'},now)).body.duplicate,true);
 assert.equal((await saveNativeAppDescriptor(db,{id,kind:'inventory'},now)).status,409);
 assert.equal((await readNativeAppIndex(db)).body.items.length,1);
 assert.throws(()=>sql.prepare('UPDATE hud_native_app_previews SET kind=? WHERE id=?').run('quote',id));
 assert.equal(sql.prepare('SELECT count(*) AS n FROM hud_owner_documents').get().n,0);
});
test('fixed app descriptor capacity does not add owner documents',async()=>{
 const {sql,db}=appDatabase(),now=1798709000000;
 for(let i=0;i<100;i++){
  const uuid='3ea84269-cce5-4192-8a27-'+i.toString(16).padStart(12,'0');
  assert.equal((await saveNativeAppDescriptor(db,{id:uuid,kind:'tasks'},now+i)).status,201);
 }
 assert.equal((await saveNativeAppDescriptor(db,{id,kind:'tasks'},now)).body.error,'app_preview_capacity');
 assert.equal((await readNativeAppIndex(db)).body.items.length,100);
 assert.equal(sql.prepare('SELECT count(*) AS n FROM hud_owner_documents').get().n,0);
});
test('no cloud save claim on rejected or mismatched receipt; unsupported app makes no call',async()=>{
 let n=0;
 const result=await createNativeAppPreview({kind:'inventory'},id,async()=>{n++;return new Response('bad',{status:403});});
 assert.equal(result.receipt.saved,false);assert.match(result.message,/could not be confirmed/);assert.equal(n,2);
 const no=await runPublicAppPreview({kind:'unsupported'},async()=>{throw Error('unexpected network');});
 assert.equal(no.reference,null);assert.equal(no.terminal,true);assert.match(no.text,/No app or code was generated/);
});
test('standalone app includes the actual trusted offline runtime and a deny-all network CSP',()=>{
 const html=standaloneNativeAppHtml('quote',id);assert.match(html,/ROVOR Quote Calculator/);
 assert.match(html,/connect-src 'none'/);assert.match(html,/form-action 'none'/);assert.match(html,/appStateReducer/);assert.match(html,/Export entries/);
 assert.doesNotMatch(html,/<script[^>]+src=|<iframe|eval\(/);
 assert.match(html,/min-height:44px/);assert.match(html,/input\{[^}]*font-size:16px/);
 assert.match(html,/prefers-reduced-motion:reduce/);assert.match(html,/overflow-wrap:anywhere/);
 const script=html.match(/<script>([\s\S]+)<\/script>/)[1];
 // Compile only: no browser globals are invoked here.
 assert.doesNotThrow(()=>new Function(script));
 assert.throws(()=>standaloneNativeAppHtml('arbitrary',id));
});

test('interactive preview actually mounts a working task UI and restores its local entries',async()=>{
 class Element{
  constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.handlers={};this.style={};this.attrs={};this.value='';this.isConnected=true;}
  append(...nodes){this.children.push(...nodes);for(const n of nodes)n.parent=this;}
  after(node){this.parent.append(node);}
  attachShadow(){return this.shadowRoot=new Element('shadow',this.ownerDocument);}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  setAttribute(name,value){this.attrs[name]=String(value);}
  addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}
  focus(){let n=this;while(n.parent)n=n.parent;n.activeElement=this;}
  click(){return Promise.all((this.handlers.click||[]).map(fn=>fn({preventDefault(){}})));}
  get valueAsNumber(){return Number(this.value);}
 }
 const data=new Map(),doc={defaultView:{localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}}};
 doc.createElement=tag=>new Element(tag,doc);
 const scan=(n,p)=>{if(p(n))return n;for(const child of [...n.children,...(n.shadowRoot?[n.shadowRoot]:[])]){const found=scan(child,p);if(found)return found;}return null;};
 const result=await createNativeAppPreview({kind:'tasks'},id,async()=>new Response('no',{status:403}));
 const {sql,db}=appDatabase(),requests=[];
 const host=new Element('main',doc);const legacy={...result.receipt};delete legacy.storage;
 assert.equal(await mountNativeAppPreview(host,legacy,fakeFetch(db,requests)),true);
 const title=scan(host,n=>n.tagName==='input');title.value='Finish live project';
 scan(host,n=>n.tagName==='button'&&n.textContent==='Add task').click();
 assert.ok(scan(host,n=>n.textContent==='Finish live project'));
 const oldStatus=scan(host,n=>n.tagName==='button'&&n.textContent==='To do');
 assert.equal(oldStatus.attrs['aria-label'],'Change status (To do) — Finish live project');
 oldStatus.focus();await oldStatus.click();
 const updatedStatus=scan(host,n=>n.tagName==='button'&&n.textContent==='Done');
 assert.equal(updatedStatus.attrs['aria-label'],'Change status (Done) — Finish live project');
 assert.match(updatedStatus.className,/complete/);
 assert.equal(scan(host,n=>n.tagName==='shadow').activeElement,updatedStatus);
 const meter=scan(host,n=>n.tagName==='progress');assert.equal(meter.hidden,false);assert.equal(meter.max,1);assert.equal(meter.value,1);
 assert.ok(scan(host,n=>n.textContent==='1 completed / 1 tasks'));
 await scan(host,n=>n.tagName==='button'&&n.textContent==='Save this app in Files').click();
 assert.equal(sql.prepare('SELECT count(*) AS n FROM hud_native_app_previews').get().n,1);
 const saveRequest=requests.find(r=>r[1].method==='POST');assert.deepEqual(JSON.parse(saveRequest[1].body),{id,kind:'tasks'});
 const again=new Element('main',doc);await mountNativeAppPreview(again,legacy,fakeFetch(db,requests));
 assert.equal(requests.filter(r=>r[1].method==='POST').length,1);
 assert.ok(scan(again,n=>n.textContent==='1 completed / 1 tasks'));
 const files=new Element('main',doc),library=mountNativeAppLibrary({host:files,fetcher:fakeFetch(db,requests)});
 await library.load();assert.ok(scan(files,n=>n.textContent==='1 saved private app designs · app entries remain device-local.'));
 await scan(files,n=>n.tagName==='button'&&n.textContent==='Open app').click();
 assert.ok(scan(files,n=>n.textContent==='1 completed / 1 tasks'));
 const remove=scan(again,n=>n.tagName==='button'&&n.textContent==='Remove');assert.equal(remove.attrs['aria-label'],'Remove — Finish live project');remove.focus();await remove.click();
 assert.equal(scan(again,n=>n.tagName==='progress').hidden,true);assert.equal(scan(again,n=>n.tagName==='shadow').activeElement,scan(again,n=>n.tagName==='input'));
 assert.ok(scan(again,n=>n.textContent==='0 completed / 0 tasks'));
});
