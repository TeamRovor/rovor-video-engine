// Owner-only private document associations. No model, content copy, or share.
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const HASH=/^[a-f0-9]{64}$/;
const valid=x=>x&&typeof x.id==='string'&&ID.test(x.id)&&typeof x.name==='string'&&/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}\.(?:txt|md|json)$/i.test(x.name)&&
 typeof x.sha256==='string'&&HASH.test(x.sha256)&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&x.bytes<=16384&&x.href==='/api/hud/owner/document/'+x.id+'/'+x.sha256;
export const validOwnerDocument=x=>valid(x)&&Number.isSafeInteger(x.created_at);
export function verifiedPrivateDocumentSearch(data,query,now=Date.now()){
 if(!data||Object.keys(data).sort().join(',')!=='items,more,observed_at,query,scanned,source,unreadable'||
  data.source!=='private_d1_owner_document_search'||data.query!==query||!Number.isSafeInteger(data.observed_at)||data.observed_at<=0||
  data.observed_at>now+5000||now-data.observed_at>120000||!Number.isSafeInteger(data.scanned)||data.scanned<0||data.scanned>20||
  !Number.isSafeInteger(data.unreadable)||data.unreadable<0||data.unreadable>data.scanned||typeof data.more!=='boolean'||
  !Array.isArray(data.items)||data.items.length>8||data.items.length+data.unreadable>data.scanned||(data.more&&(data.items.length!==8||data.scanned-data.unreadable<=8))||
  new Set(data.items.map(x=>x?.id)).size!==data.items.length||
  data.items.some(x=>!validOwnerDocument(x)||Object.keys(x).sort().join(',')!=='bytes,created_at,href,id,name,sha256'||x.created_at<=0||x.created_at>data.observed_at))return null;
 return data;
}
export function conversationArchiveFilename(text,stamp){
 let title='';try{title=JSON.parse(text).title;}catch{}
 const label=typeof title==='string'?title.replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40):'';
 return 'rovor-conversation-'+(label?label+'-':'')+stamp+'.json';
}
// A chat archive is stored as the exact portable JSON, but the owner does
// not have to read or edit JSON to save it. The transcript is presentation
// only and is never substituted for the bytes used to restore/download.
export function conversationArchiveTranscript(text){
 let value;try{value=JSON.parse(text);}catch{return null;}
 if(value?.source!=='rovor_private_conversation_v1'||typeof value.title!=='string'||!Array.isArray(value.messages)||value.messages.length<1||value.messages.length>30)return null;
 if(!value.messages.every(x=>x&&['user','assistant'].includes(x.role)&&typeof x.content==='string'))return null;
 return value.title+'\n\n'+value.messages.map(m=>(m.role==='user'?'You':m.state==='reply'?'Saved reply':'Saved request status')+':\n'+m.content).join('\n\n');
}
export function mountArchiveDraft({doc,make,button,field,submit,description,summary,onDiscard}){
 const box=make(doc,'div','rw-tool-list'),note=make(doc,'p','rw-source'),preview=make(doc,'details','rw-owner-archive-preview');
 const transcript=make(doc,'pre','rw-file-preview');
 preview.append(make(doc,'summary','','Read saved transcript'),transcript);
 const discard=button(doc,'Discard unsaved archive',onDiscard);box.append(note,preview,discard);box.hidden=true;
 function paint(active,busy){
  const text=active?conversationArchiveTranscript(field.value):null,show=typeof text==='string';
  box.hidden=!show;field.hidden=show;description.hidden=show;discard.disabled=busy;
  submit.textContent=show?'Save conversation':'Save private text';summary.textContent=show?'Save conversation archive':'Create a text document';
  if(show){note.textContent='Private conversation snapshot · resume it from Files on another signed-in device. No model request is sent.';transcript.textContent=text;}
  else{preview.open=false;transcript.textContent='';}
 }
 return {box,paint};
}
export function mountProjectDocumentLinks({doc,win,make,button,linked,readOwnerDocuments,canWrite}){
 const box=make(doc,'section','rw-project-assignments rw-project-documents'),rows=make(doc,'div','rw-project-rows'),notice=make(doc,'p','rw-source');notice.setAttribute('role','status');
 const select=make(doc,'select','rw-project-input');select.setAttribute('aria-label','Document to attach');select.hidden=true;
 const find=button(doc,'Find private documents',()=>void findDocs()),attach=button(doc,'Attach document',()=>{if(select.value!=='')void change('link',candidates[Number(select.value)]);});
 const refresh=button(doc,'Refresh attachments',()=>{if(project&&!busy)void load(project);});attach.hidden=true;find.disabled=true;box.hidden=true;
 box.append(make(doc,'h3','','Private documents'),make(doc,'p','rw-source','Attach a saved file by reference. Contents remain owner-only and are not sent to AI or included in the project handoff.'),rows,find,select,attach,refresh,notice);
 let project=null,links=[],candidates=[],ctl=null,busy=false,ready=false;
 const route='/api/hud/projects/documents';
 function matches(p,c){return ctl===c&&project?.id===p.id&&project.revision===p.revision;}
 function clear(){ctl?.abort();ctl=null;project=null;links=[];candidates=[];busy=false;ready=false;rows.replaceChildren();select.hidden=attach.hidden=true;find.disabled=true;box.hidden=true;notice.textContent='';}
 async function request(path,c,data){
  const r=await win.fetch(path,{credentials:'same-origin',cache:'no-store',signal:c.signal,...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})});
  if(r.status===401||r.status===403)throw Error('owner_access_required');
  if(!r.ok)throw Error('unconfirmed');return r.json();
 }
 function paint(data,p){
  if(data?.source!=='private_d1_project_documents'||data.project_id!==p.id||data.project_revision!==p.revision||!Array.isArray(data.items)||data.items.length>12||!data.items.every(valid)||new Set(data.items.map(x=>x.id)).size!==data.items.length)throw Error('invalid');
  links=data.items;rows.replaceChildren();
  for(const x of links){
   const row=make(doc,'div','rw-assignment-row'),name=make(doc,'span','rw-project-name'),actions=make(doc,'span','rw-actions'),file=linked(doc,'Download',x.href);file.download='';
   name.append(make(doc,'strong','',x.name),make(doc,'small','',x.bytes.toLocaleString()+' bytes · exact private reference'));
   actions.append(file,button(doc,'Unlink document',()=>void change('unlink',x)));row.append(name,actions);rows.append(row);
  }
  if(!links.length)rows.append(make(doc,'p','rw-muted','No private documents attached.'));
  ready=true;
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
  }catch(e){if(matches(p,c))notice.textContent=e.message==='owner_access_required'?'Existing owner access is needed.':'Reference not confirmed. Reopen the project to refresh.';}
  finally{win.clearTimeout(t);if(matches(p,c)){busy=false;state();}}
 }
 return {box,load,clear,isBusy:()=>busy};
}
