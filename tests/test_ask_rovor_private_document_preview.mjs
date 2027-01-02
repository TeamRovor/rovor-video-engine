import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {conversationArchiveTranscript,paintPrivateDocumentPreview,readPrivateDocumentPreview,mountArchiveDraft,mountProjectDocumentLinks} from '../dashboard/command-center/native-v8-9/project-documents.mjs';

const id='12345678-1234-4234-8234-123456789abc',pid='87654321-4321-4321-8321-cba987654321';
const archive=JSON.stringify({source:'rovor_private_conversation_v1',title:'Campaign decisions',messages:[{role:'user',content:'Make it easier to read.'},{role:'assistant',state:'reply',content:'<img src=x onerror=alert(1)>\nThe exact reply.'},{role:'assistant',state:'queued',content:'Saved request status.'}]});
async function documentFor(text=archive){
 const bytes=new TextEncoder().encode(text),sha256=Array.from(new Uint8Array(await webcrypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 return {id,name:'conversation.json',bytes:bytes.length,sha256,href:'/api/hud/owner/document/'+id+'/'+sha256,created_at:Date.now()};
}
const response=(file,text=archive,extra={})=>new Response(text,{headers:{'Content-Type':'text/plain; charset=utf-8','X-ROVOR-Output-SHA256':file.sha256,...extra}});
function setup(){
 const doc={},make=(d,tag,cls='',text='')=>node(tag,cls,text);
 function node(tag,className='',text=''){
  return {tag,className,style:{},dataset:{},attrs:{},children:[],value:'',open:false,hidden:false,_text:String(text),
   set textContent(x){this._text=String(x);this.children=[];},get textContent(){return this._text+this.children.map(x=>x.textContent).join('');},
   append(...items){this.children.push(...items);},replaceChildren(...items){this._text='';this.children=items;},setAttribute(k,v){this.attrs[k]=v;},addEventListener(){},
   querySelector(s){for(const child of this.children){if(s.startsWith('.')?child.className.split(' ').includes(s.slice(1)):child.tag===s)return child;const nested=child.querySelector(s);if(nested)return nested;}return null;}
  };
 }
 const button=(d,label,callback)=>Object.assign(make(d,'button','',label),{onclick:callback}),linked=(d,label,href)=>Object.assign(make(d,'a','',label),{href});
 return {doc,make,node,button,linked};
}
const flush=()=>new Promise(r=>setImmediate(r));
async function waitFor(fn){for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('preview did not settle');}

test('saved conversations display roles and exact message text rather than raw JSON or HTML',()=>{
 const h=setup(),host=h.node('div');assert.equal(paintPrivateDocumentPreview(h.doc,h.make,host,archive),true);
 const thread=host.querySelector('.rw-archive-thread');assert.deepEqual(thread.children.map(x=>x.dataset.role),['user','assistant','assistant']);
 assert.equal(thread.children[0].children[0].textContent,'You');assert.equal(thread.children[1].children[0].textContent,'ROVOR');
 assert.equal(thread.children[1].children[1].textContent,'<img src=x onerror=alert(1)>\nThe exact reply.');assert.equal(thread.children[2].children[0].textContent,'Saved request status');
 assert.equal(host.querySelector('img'),null);assert.doesNotMatch(host.textContent,/rovor_private_conversation_v1/);
 assert.match(conversationArchiveTranscript(archive),/Saved reply:\n<img/);
 assert.equal(paintPrivateDocumentPreview(h.doc,h.make,host,'# Original private text'),false);assert.equal(host.textContent,'# Original private text');
});

test('archive draft preview remains expanded while save state updates; clears after leaving archive',()=>{
 const h=setup(),field=h.node('textarea'),submit=h.node('button'),description=h.node('p'),summary=h.node('summary');
 field.value=archive;const ui=mountArchiveDraft({...h,field,submit,description,summary,onDiscard(){}});
 ui.paint(true,false);assert.equal(field.hidden,true);assert.equal(submit.textContent,'Save conversation');
 const details=ui.box.querySelector('details'),thread=details.querySelector('pre');details.open=true;assert.match(thread.textContent,/Saved reply:/);assert.match(thread.style.cssText,/overflow:visible/);
 ui.paint(true,true);assert.equal(details.open,true);assert.equal(details.querySelector('pre'),thread);
 ui.paint(false,false);assert.equal(details.open,false);assert.equal(details.querySelector('pre').textContent,'');assert.equal(field.hidden,false);
});

test('private preview verifies exact bounded bytes, header and digest, never follows another URL',async()=>{
 const f=await documentFor(),calls=[];
 assert.equal(await readPrivateDocumentPreview(f,async(path,opts)=>{calls.push([path,opts]);return response(f);},webcrypto),archive);
 assert.deepEqual(calls[0],[f.href,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal:undefined}]);
 await assert.rejects(readPrivateDocumentPreview({...f,href:'https://example.invalid/'},async()=>{throw Error('must not fetch');},webcrypto),/document_unverified/);
 for(const bad of [response(f,archive.replace('exact','wrong')),response(f,archive+'more bytes'),response(f,archive,{'X-ROVOR-Output-SHA256':'a'.repeat(64)}),response(f,archive,{'Content-Type':'text/html'}),response(f,archive,{'Content-Length':'1'}),new Response('',{status:403})]){
  await assert.rejects(readPrivateDocumentPreview(f,async()=>bad,webcrypto),/document_unverified|owner_access_required/);
 }
 assert.equal(await readPrivateDocumentPreview(f,async()=>response(f,archive,{'Content-Encoding':'gzip','Content-Length':'10'}),webcrypto),archive,'digest verifies decompressed original bytes');
});

test('project attachment preview makes no file read before explicit action and discards a closed preview response',async()=>{
 const h=setup(),f=await documentFor(),calls=[];let pending=null,readMode='pending';
 const win={crypto:webcrypto,setTimeout:()=>1,clearTimeout(){},fetch:async(path,opts)=>{
  calls.push([path,opts]);if(path.startsWith('/api/hud/projects/documents?'))return Response.json({source:'private_d1_project_documents',project_id:pid,project_revision:1,items:[f]});
  assert.equal(path,f.href);
  if(readMode==='pending')return new Promise(resolve=>{pending=resolve;});
  return readMode==='bad'?response(f,archive+'changed'):response(f);
 }};
 const links=mountProjectDocumentLinks({...h,win,readOwnerDocuments:async()=>({source:'private_d1_owner_documents',items:[f]}),canWrite:()=>true});
 await links.load({id:pid,revision:1});
 assert.equal(calls.length,1);assert.match(calls[0][0],/projects\/documents\?/);
 const row=links.box.querySelector('.rw-assignment-row'),preview=row.querySelector('.rw-private-project-preview'),control=row.children[1].children[0];
 assert.equal(preview.hidden,true);assert.equal(control.attrs['aria-expanded'],'false');
 control.onclick();assert.equal(calls.length,2);assert.equal(preview.hidden,false);
 control.onclick();assert.equal(calls[1][1].signal.aborted,true);pending(response(f));await flush();assert.equal(preview.hidden,true);assert.equal(preview.querySelector('.rw-archive-thread'),null);
 readMode='bad';control.onclick();await waitFor(()=>preview.textContent.includes('could not be verified'));assert.match(preview.textContent,/could not be verified/);const retry=preview.querySelector('button');assert.equal(retry.hidden,false);
 readMode='ok';retry.onclick();await waitFor(()=>preview.textContent.includes('Verified original'));assert.match(preview.textContent,/Verified original/);assert.equal(preview.querySelector('.rw-archive-thread').children.length,3);
 assert.equal(control.attrs['aria-expanded'],'true');
 links.clear();assert.equal(preview.querySelector('.rw-archive-thread'),null);
 assert.ok(calls.slice(1).every(([url,opts])=>url===f.href&&opts.method==='GET'&&opts.credentials==='same-origin'));
});

test('an unconfirmed unlink hides stale references and requires read-only reconciliation before another write',async()=>{
 const h=setup(),f=await documentFor(),calls=[];
 let serverItems=[f],postCount=0;
 const payload=()=>({source:'private_d1_project_documents',project_id:pid,project_revision:1,items:serverItems});
 const win={crypto:webcrypto,setTimeout:()=>1,clearTimeout(){},fetch:async(path,opts)=>{
  calls.push([path,opts]);
  if(opts.method==='POST'){
   postCount++;
   const change=JSON.parse(opts.body);
   assert.deepEqual(change,{action:postCount===1?'unlink':'link',project_id:pid,project_revision:1,document_id:f.id,sha256:f.sha256});
   if(postCount===1){serverItems=[];throw Error('connection dropped');} // Applied, response lost.
   serverItems=[f];return Response.json(payload());
  }
  assert.match(path,/\/api\/hud\/projects\/documents\?/);return Response.json(payload());
 }};
 const links=mountProjectDocumentLinks({...h,win,readOwnerDocuments:async()=>({source:'private_d1_owner_documents',items:[f]}),canWrite:()=>true});
 await links.load({id:pid,revision:1});
 const staleUnlink=links.box.querySelector('.rw-assignment-row').children[1].children[2];
 staleUnlink.onclick();
 await waitFor(()=>links.box.textContent.includes('Reference not confirmed'));
 assert.equal(postCount,1);
 assert.equal(links.box.querySelector('.rw-assignment-row'),null,'unverified stale attachment rows must not remain actionable');
 staleUnlink.onclick();await flush();
 assert.equal(postCount,1,'uncertain prior write must not be replayed');
 assert.match(links.box.textContent,/Refresh attachments/);
 const refresh=links.box.children.find(x=>x.tag==='button'&&x.textContent==='Refresh attachments');
 refresh.onclick();
 await waitFor(()=>links.box.textContent.includes('No private documents attached.'));
 assert.equal(postCount,1);assert.equal(calls.filter(([,opts])=>opts.method!=='POST').length,2);
 const find=links.box.children.find(x=>x.tag==='button'&&x.textContent==='Find private documents');
 assert.equal(find.disabled,false);find.onclick();
 await waitFor(()=>links.box.textContent.includes('Choose a document, then attach it.'));
 const select=links.box.querySelector('select');select.value='0';
 links.box.children.find(x=>x.tag==='button'&&x.textContent==='Attach document').onclick();
 await waitFor(()=>links.box.textContent.includes('Private file attached.'));
 assert.equal(postCount,2,'only a new explicit selection after refresh permits another write');
 assert.ok(links.box.querySelector('.rw-assignment-row'));
 links.clear();
});
