import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeAppIntent,appStateReducer,createNativeAppPreview,nativeAppReceiptFromDocument,isNativeAppDocument,standaloneNativeAppHtml,runPublicAppPreview,mountNativeAppPreview} from '../dashboard/command-center/native-v8-9/native-app-preview.mjs';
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
test('private cloud descriptor save uses the already authorized owner-documents API and is verified',async()=>{
 const requests=[];
 const result=await createNativeAppPreview({kind:'tasks'},id,async(path,opts)=>{
  requests.push([path,opts]);const b=JSON.parse(opts.body);
  return Response.json({source:'private_d1_owner_documents',item:{id:b.id,name:b.name,sha256:b.sha256,bytes:atob(b.content_b64).length,href:'/api/hud/owner/document/'+b.id+'/'+b.sha256}},{status:201});
 });
 assert.equal(requests.length,1);assert.equal(requests[0][0],'/api/hud/owner/documents');
 assert.equal(requests[0][1].method,'POST');assert.equal(requests[0][1].credentials,'same-origin');
 assert.equal(result.receipt.saved,true);assert.match(result.message,/saved in Files/);
 assert.equal(isNativeAppDocument(result.receipt),true);
 assert.deepEqual(nativeAppReceiptFromDocument(result.receipt),result.receipt);
});
test('lost response is reconciled by the exact document identity without retrying POST',async()=>{
 const seen=[];let body;
 const result=await createNativeAppPreview({kind:'lead'},id).catch(e=>e.message);
 assert.equal(result,'app_request_invalid');
 const saved=await createNativeAppPreview({kind:'leads'},id,async(path,opts)=>{
  seen.push([path,opts.method]);if(opts.method==='POST'){body=JSON.parse(opts.body);throw Error('transport');}
  return new Response(Uint8Array.from(atob(body.content_b64),v=>v.charCodeAt(0)),{headers:{'Content-Type':'text/plain','X-ROVOR-Output-SHA256':body.sha256}});
 });
 assert.equal(saved.receipt.saved,true);assert.equal(seen.filter(r=>r[1]==='POST').length,1);assert.equal(seen.length,2);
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
 const script=html.match(/<script>([\s\S]+)<\/script>/)[1];
 // Compile only: no browser globals are invoked here.
 assert.doesNotThrow(()=>new Function(script));
 assert.throws(()=>standaloneNativeAppHtml('arbitrary',id));
});

test('interactive preview actually mounts a working task UI and restores its local entries',async()=>{
 class Element{
  constructor(tag,doc){this.tagName=tag;this.ownerDocument=doc;this.children=[];this.handlers={};this.style={};this.value='';this.isConnected=true;}
  append(...nodes){this.children.push(...nodes);for(const n of nodes)n.parent=this;}
  after(node){this.parent.append(node);}
  attachShadow(){return this.shadowRoot=new Element('shadow',this.ownerDocument);}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  setAttribute(){}
  addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}
  focus(){}
  click(){for(const fn of this.handlers.click||[])fn({preventDefault(){}});}
  get valueAsNumber(){return Number(this.value);}
 }
 const data=new Map(),doc={defaultView:{localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}}};
 doc.createElement=tag=>new Element(tag,doc);
 const scan=(n,p)=>{if(p(n))return n;for(const child of [...n.children,...(n.shadowRoot?[n.shadowRoot]:[])]){const found=scan(child,p);if(found)return found;}return null;};
 const result=await createNativeAppPreview({kind:'tasks'},id,async()=>new Response('no',{status:403}));
 const host=new Element('main',doc);assert.equal(await mountNativeAppPreview(host,result.receipt),true);
 const title=scan(host,n=>n.tagName==='input');title.value='Finish live project';
 scan(host,n=>n.tagName==='button'&&n.textContent==='Add task').click();
 assert.ok(scan(host,n=>n.textContent==='Finish live project'));
 scan(host,n=>n.tagName==='button'&&n.textContent==='To do').click();
 assert.ok(scan(host,n=>n.textContent==='1 completed / 1 tasks'));
 const again=new Element('main',doc);await mountNativeAppPreview(again,result.receipt);
 assert.ok(scan(again,n=>n.textContent==='1 completed / 1 tasks'));
 scan(again,n=>n.tagName==='button'&&n.textContent==='Remove').click();
 assert.ok(scan(again,n=>n.textContent==='0 completed / 0 tasks'));
});
