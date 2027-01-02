// Owner-only private document associations. No model, content copy, or share.
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const HASH=/^[a-f0-9]{64}$/;
const valid=x=>x&&typeof x.id==='string'&&ID.test(x.id)&&typeof x.name==='string'&&/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}\.(?:txt|md|json)$/i.test(x.name)&&
 typeof x.sha256==='string'&&HASH.test(x.sha256)&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&x.bytes<=16384&&x.href==='/api/hud/owner/document/'+x.id+'/'+x.sha256;
export const validOwnerDocument=x=>valid(x)&&Number.isSafeInteger(x.created_at);
export function conversationArchiveFilename(text,stamp){
 let title='';try{title=JSON.parse(text).title;}catch{}
 const label=typeof title==='string'?title.replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40):'';
 return 'rovor-conversation-'+(label?label+'-':'')+stamp+'.json';
}
// A chat archive is stored as the exact portable JSON, but the owner does
// not have to read or edit JSON to save it. The transcript is presentation
// only and is never substituted for the bytes used to restore/download.
function archiveValue(text){
 if(typeof text!=='string'||text.length>16384)return null;
 let value;try{value=JSON.parse(text);}catch{return null;}
 if(value?.source!=='rovor_private_conversation_v1'||typeof value.title!=='string'||!Array.isArray(value.messages)||value.messages.length<1||value.messages.length>30)return null;
 if(!value.messages.every(x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string'))return null;
 return value;
}
export function conversationArchiveTranscript(text){
 const value=archiveValue(text);if(!value)return null;
 return value.title+'\n\n'+value.messages.map(m=>(m.role==='user'?'You':m.state==='reply'?'Saved reply':'Saved request status')+':\n'+m.content).join('\n\n');
}
// Render the exact saved message content, in reading order, without using a
// code block or a second scrolling surface. Text is never interpreted as HTML.
export function paintPrivateDocumentPreview(doc,make,host,text){
 const archive=archiveValue(text);host.replaceChildren();
 if(!archive){
  const body=make(doc,'div','rw-private-original-text',text);body.style.cssText='font:400 16px/1.6 system-ui;white-space:pre-wrap;overflow-wrap:anywhere;min-width:0';host.append(body);return false;
 }
 const heading=make(doc,'h4','',archive.title||'Saved conversation');heading.style.cssText='margin:0;font:650 17px/1.3 system-ui;overflow-wrap:anywhere';
 const count=make(doc,'p','rw-source',archive.messages.length+' '+(archive.messages.length===1?'message':'messages')+' · saved conversation');
 const thread=make(doc,'div','rw-archive-thread');thread.style.cssText='display:grid;gap:16px;min-width:0';
 for(const m of archive.messages){
  const byUser=m.role==='user',article=make(doc,'article','rw-archive-message'),label=make(doc,'strong','',byUser?'You':m.state==='reply'?'ROVOR':'Saved request status'),body=make(doc,'div','',m.content);
  article.dataset.role=m.role;article.style.cssText='display:grid;gap:5px;min-width:0;padding:11px 13px;border:1px solid #b2d9f52b;border-radius:14px;'+(byUser?'background:#253542;margin-inline-start:clamp(0px,3vw,28px)':'background:transparent');
  label.style.cssText='font:600 13px/1.3 system-ui;color:#b2d9f5';
  body.style.cssText='font:400 16px/1.6 system-ui;white-space:pre-wrap;overflow-wrap:anywhere;min-width:0';
  article.append(label,body);thread.append(article);
 }
 host.append(heading,count,thread);return true;
}
// The same private file endpoint used by the existing document download.
// Read only on explicit Preview, and never render changed or unbounded bytes.
export async function readPrivateDocumentPreview(file,fetcher=fetch,crypt=globalThis.crypto,signal){
 if(!valid(file)||!crypt?.subtle)throw Error('document_unverified');
 const r=await fetcher(file.href,{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal});
 if(r.status===401||r.status===403)throw Error('owner_access_required');
 if(!r.ok||!/^text\/plain(?:;|$)/i.test(r.headers.get('Content-Type')||'')||r.headers.get('X-ROVOR-Output-SHA256')!==file.sha256)throw Error('document_unverified');
 const declared=r.headers.get('Content-Length'),encoding=r.headers.get('Content-Encoding');
 if(declared!==null&&(!/^\d+$/.test(declared)||(!encoding||encoding==='identity')&&Number(declared)!==file.bytes))throw Error('document_unverified');
 const reader=r.body?.getReader();if(!reader)throw Error('document_unverified');
 const bytes=new Uint8Array(file.bytes);let offset=0;
 try{
  for(;;){const {value,done}=await reader.read();if(done)break;if(!(value instanceof Uint8Array)||offset+value.byteLength>bytes.length)throw Error('document_unverified');bytes.set(value,offset);offset+=value.byteLength;}
 }finally{await reader.cancel().catch(()=>{});}
 if(offset!==bytes.length)throw Error('document_unverified');
 const sha=Array.from(new Uint8Array(await crypt.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(sha!==file.sha256)throw Error('document_unverified');
 const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text))throw Error('document_unverified');
 return text;
}
export function mountArchiveDraft({doc,make,button,field,submit,description,summary,onDiscard}){
 const box=make(doc,'div','rw-tool-list'),note=make(doc,'p','rw-source'),preview=make(doc,'details','rw-owner-archive-preview');
 const transcript=make(doc,'pre','rw-archive-transcript');transcript.style.cssText='margin:0;min-width:0;max-width:100%;max-height:none;overflow:visible;white-space:pre-wrap;overflow-wrap:anywhere;font:400 16px/1.6 system-ui;padding-block:10px';
 const previewLabel=make(doc,'summary','','Read saved conversation');previewLabel.style.minHeight='44px';
 preview.append(previewLabel,transcript);
 const discard=button(doc,'Discard unsaved archive',onDiscard);box.append(note,preview,discard);box.hidden=true;let rendered=null;
 function paint(active,busy){
  const value=active?archiveValue(field.value):null,show=!!value;
  box.hidden=!show;field.hidden=show;description.hidden=show;discard.disabled=busy;
  submit.textContent=show?'Save conversation':'Save private text';summary.textContent=show?'Save conversation archive':'Create a text document';
  if(show){note.textContent='Private conversation snapshot · resume it from Files on another device with your existing access. No model request is sent.';
   if(rendered!==field.value){transcript.textContent=conversationArchiveTranscript(field.value);rendered=field.value;}
  }else{preview.open=false;transcript.replaceChildren();rendered=null;}
 }
 return {box,paint};
}
export function mountProjectDocumentLinks({doc,win,make,button,linked,readOwnerDocuments,canWrite}){
 const box=make(doc,'section','rw-project-assignments rw-project-documents'),rows=make(doc,'div','rw-project-rows'),notice=make(doc,'p','rw-source');notice.setAttribute('role','status');
 const select=make(doc,'select','rw-project-input');select.setAttribute('aria-label','Document to attach');select.hidden=true;
 const find=button(doc,'Find private documents',()=>void findDocs()),attach=button(doc,'Attach document',()=>{if(select.value!=='')void change('link',candidates[Number(select.value)]);});
 const refresh=button(doc,'Refresh attachments',()=>{if(project&&!busy)void load(project);});attach.hidden=true;find.disabled=true;box.hidden=true;
 box.append(make(doc,'h3','','Private documents'),make(doc,'p','rw-source','Attach a saved file by reference. Contents remain owner-only and are not sent to AI or included in the project handoff.'),rows,find,select,attach,refresh,notice);
 let project=null,links=[],candidates=[],ctl=null,busy=false,ready=false,previewActive=null;
 const route='/api/hud/projects/documents';
 function matches(p,c){return ctl===c&&project?.id===p.id&&project.revision===p.revision;}
 function closePreview(){
  const old=previewActive;previewActive=null;if(!old)return;old.controller?.abort();old.panel.hidden=true;old.body.replaceChildren();old.status.textContent='';old.retry.hidden=true;old.control.textContent='Preview';old.control.setAttribute('aria-expanded','false');
 }
 function clear(){closePreview();ctl?.abort();ctl=null;project=null;links=[];candidates=[];busy=false;ready=false;rows.replaceChildren();select.hidden=attach.hidden=true;find.disabled=true;box.hidden=true;notice.textContent='';}
 async function request(path,c,data){
  const r=await win.fetch(path,{credentials:'same-origin',cache:'no-store',signal:c.signal,...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
  if(r.status===401||r.status===403)throw Error('owner_access_required');
  if(!r.ok)throw Error('unconfirmed');return r.json();
 }
 function paint(data,p){
  if(data?.source!=='private_d1_project_documents'||data.project_id!==p.id||data.project_revision!==p.revision||!Array.isArray(data.items)||data.items.length>12||!data.items.every(valid)||new Set(data.items.map(x=>x.id)).size!==data.items.length)throw Error('invalid');
  closePreview();links=data.items;rows.replaceChildren();
  for(const x of links){
   const row=make(doc,'div','rw-assignment-row'),name=make(doc,'span','rw-project-name'),actions=make(doc,'span','rw-actions'),file=linked(doc,'Download',x.href);file.download='';
   name.append(make(doc,'strong','',x.name),make(doc,'small','',x.bytes.toLocaleString()+' bytes · exact private reference'));
   const panel=make(doc,'section','rw-private-project-preview'),status=make(doc,'p','rw-source'),body=make(doc,'div','rw-private-project-preview-body');
   panel.id='rw-project-doc-preview-'+x.id;panel.hidden=true;panel.style.cssText='grid-column:1/-1;min-width:0;padding:12px;border:1px solid #b2d9f529;border-radius:12px;background:#151c25';
   panel.setAttribute('role','region');panel.setAttribute('aria-label','Preview '+x.name);status.setAttribute('role','status');body.style.cssText='display:grid;gap:10px;min-width:0';
   const retry=button(doc,'Retry preview',()=>{const a=previewActive;if(a?.panel===panel)void readPreview(a);});retry.hidden=true;retry.style.minHeight='44px';
   const control=button(doc,'Preview',()=>{if(previewActive?.panel===panel){closePreview();return;}
    if(!ready||!project)return;closePreview();const a={file:x,project,panel,status,body,retry,control,controller:null};previewActive=a;panel.hidden=false;control.textContent='Close preview';control.setAttribute('aria-expanded','true');void readPreview(a);
   });control.style.minHeight='44px';control.setAttribute('aria-expanded','false');control.setAttribute('aria-controls',panel.id);
   panel.append(status,body,retry);actions.append(control,file,button(doc,'Unlink document',()=>void change('unlink',x)));row.append(name,actions,panel);rows.append(row);
  }
  if(!links.length)rows.append(make(doc,'p','rw-muted','No private documents attached.'));
  ready=true;
 }
 async function readPreview(active){
  if(previewActive!==active||project!==active.project)return;
  active.controller?.abort();const controller=new AbortController();active.controller=controller;
  active.retry.hidden=true;active.status.textContent='Reading verified original…';active.body.replaceChildren();
  const timeout=win.setTimeout(()=>controller.abort(),10000),current=()=>previewActive===active&&project===active.project&&active.controller===controller;
  try{
   const text=await readPrivateDocumentPreview(active.file,(...args)=>win.fetch(...args),win.crypto,controller.signal);
   if(!current())return;if(controller.signal.aborted)throw Error('document_unverified');
   paintPrivateDocumentPreview(doc,make,active.body,text);active.status.textContent='Verified original · private';
  }catch(e){if(current()){active.status.textContent=e.message==='owner_access_required'?'Existing owner access could not be confirmed. The original is unchanged.':'The original could not be verified. Retry or download the saved copy.';active.retry.hidden=false;}}
  finally{win.clearTimeout(timeout);}
 }
 function state(){find.disabled=busy||!ready||links.length>=12||typeof readOwnerDocuments!=='function';attach.disabled=busy||!ready||links.length>=12||select.value==='';}
 function begin(){ctl?.abort();const c=new AbortController();ctl=c;return [c,win.setTimeout(()=>c.abort(),10000)];}
 async function load(p){
  clear();if(!p?.revision||!ID.test(p.id))return;
  project={id:p.id,revision:p.revision};const current=project;box.hidden=false;notice.textContent='Reading private references…';
  const [c,t]=begin();
  try{const d=await request(route+'?'+new URLSearchParams({id:current.id,revision:String(current.revision)}),c);if(matches(current,c)){paint(d,current);notice.textContent='';}}
  catch(e){if(matches(current,c))notice.textContent=e.message==='owner_access_required'?'Existing owner access is needed.':'Private attachments unavailable. Reopen this project.';}
  finally{win.clearTimeout(t);if(matches(current,c))state();}
 }
 async function findDocs(){
  if(!project||find.disabled)return;const p=project,[c,t]=begin();busy=true;state();notice.textContent='Reading saved private documents…';
  try{
   const data=await readOwnerDocuments(c.signal);if(!matches(p,c))return;
   if(data?.source!=='private_d1_owner_documents'||!Array.isArray(data.items)||data.items.length>20||!data.items.every(valid))throw Error('invalid');
   candidates=data.items.filter(x=>!links.some(y=>y.id===x.id));select.replaceChildren();const blank=make(doc,'option','','Choose a file');blank.value='';select.append(blank);
   candidates.forEach((x,i)=>{const o=make(doc,'option','',x.name+' · '+x.bytes+' B');o.value=String(i);select.append(o);});select.hidden=attach.hidden=!candidates.length;
   notice.textContent=candidates.length?'Choose a document, then attach it.':'No unlinked private files. Save a document in Files.';
  }catch(e){if(matches(p,c))notice.textContent='Private document library unavailable.';}
  finally{win.clearTimeout(t);if(matches(p,c)){busy=false;state();}}
 }
 select.addEventListener('change',state);
 async function change(action,x){
  if(!project||!ready||busy||!valid(x))return;
  if(!canWrite()){notice.textContent='Save or discard pending project changes first.';return;}
  const p=project,[c,t]=begin();busy=true;state();notice.textContent='Saving reference…';
  try{
   const data=await request(route,c,{action,project_id:p.id,project_revision:p.revision,document_id:x.id,sha256:x.sha256});
   if(!matches(p,c))return;paint(data,p);
   const result=links.find(y=>y.id===x.id);if(action==='link'?result?.sha256!==x.sha256:!!result)throw Error('unconfirmed');
   select.hidden=attach.hidden=true;notice.textContent=action==='link'?'Private file attached.':'Reference removed; original file remains in Files.';
  }catch(e){if(matches(p,c)){
   // A lost or mismatched POST response does not prove that the reference
   // is unchanged. Withdraw stale selections and controls; only the
   // existing explicit read-only refresh may establish the current links.
   closePreview();ready=false;links=[];candidates=[];rows.replaceChildren();select.replaceChildren();select.hidden=attach.hidden=true;
   notice.textContent=e.message==='owner_access_required'?'Existing owner access is needed. Refresh attachments when access is restored.':'Reference not confirmed. Use Refresh attachments before making another change.';
  }}
  finally{win.clearTimeout(t);if(matches(p,c)){busy=false;state();}}
 }
 return {box,load,clear,isBusy:()=>busy};
}

