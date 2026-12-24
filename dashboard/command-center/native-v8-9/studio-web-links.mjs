// Manual checks and bounded automatic worker HEAD observations use observed public paths.
// There is no automatic crawl, redirect follow or inference.
const safePath=p=>typeof p==='string'&&p.length<=120&&/^\/(?:[a-z0-9_-]{1,32}\/)*(?:[a-z0-9_-]{1,32}(?:\.html)?\/?)?$/i.test(p)&&
 !p.split('/').some(x=>/^(?:api|admin|auth|oauth|account|login|logout|signin|signout|checkout|cart|reset|private|dashboard|billing|token|secret|password)$/i.test(x.replace(/\.html$/i,'')));
export function websiteLinkEvidence(value,now=Date.now(),expectedPath=null){
 const receipt=value?.receipt,r=receipt?.result;
 if(value?.source!=='rovor_website_link_receipts'||typeof value.in_progress!=='boolean'||!['owner','worker'].includes(receipt?.actor)||
    r?.source!=='rovor_public_website_tool'||r.tool!=='website.check_link'||!safePath(r.path)||
    !['https://rovordigital.com'+r.path,'https://www.rovordigital.com'+r.path].includes(r.requested_url)||(expectedPath!==null&&r.path!==expectedPath)||
    !Number.isSafeInteger(r.observed_at)||r.observed_at<1||r.observed_at>now+5000||
    !['reachable','redirect_observed','redirect_rejected','http_error','unavailable','stopped_before_fetch'].includes(r.state)||
    !(r.http_status===null||Number.isInteger(r.http_status)&&r.http_status>=100&&r.http_status<=599))return null;
 if(r.state==='reachable'&&!(r.http_status>=200&&r.http_status<300))return null;
 if(r.state==='redirect_observed'&&![301,302,303,307,308].includes(r.http_status))return null;
 if(r.state==='stopped_before_fetch'&&(receipt.actor!=='worker'||r.http_status!==null))return null;
 return {path:r.path,status:r.http_status,state:r.state,observedAt:r.observed_at,reused:value.reused===true,actor:receipt.actor};
}
export function websitePageEvidence(value,now=Date.now(),expectedPath=null){
 const receipt=value?.receipt,r=receipt?.result;
 if(value?.source!=='rovor_website_link_receipts'||typeof value.in_progress!=='boolean'||receipt?.actor!=='owner'||
    r?.source!=='rovor_public_website_tool'||r.tool!=='website.inspect_page'||!safePath(r.path)||
    !['https://rovordigital.com'+r.path,'https://www.rovordigital.com'+r.path].includes(r.requested_url)||r.final_url!==r.requested_url||(expectedPath!==null&&r.path!==expectedPath)||
    !Number.isSafeInteger(r.observed_at)||r.observed_at<1||r.observed_at>now+5000||
    !['inspected','inspected_prefix','redirect_observed','redirect_rejected','http_error','not_html','unavailable'].includes(r.state)||
    !(r.http_status===null||Number.isInteger(r.http_status)&&r.http_status>=100&&r.http_status<=599))return null;
 if(r.state==='redirect_observed'&&![301,302,303,307,308].includes(r.http_status))return null;
 if(r.state==='not_html'&&!(r.http_status>=200&&r.http_status<300))return null;
 let metadata=null;
 if(['inspected','inspected_prefix'].includes(r.state)){
  const bytes=r.state==='inspected'?r.bytes:r.sample_bytes,digest=r.state==='inspected'?r.sha256:r.sample_sha256;
  if(!(r.http_status>=200&&r.http_status<300)||!Number.isSafeInteger(bytes)||bytes<0||bytes>524288||typeof digest!=='string'||!/^([a-f0-9]{64})$/.test(digest)||
     !(r.title===null||typeof r.title==='string'&&r.title.length<=180)||![r.description_tag,r.viewport_tag,r.canonical_tag].every(x=>x===true||x===false||x===null)||
     !['declared','missing','empty','ambiguous','unobserved'].includes(r.static_accessibility?.language)||
     !['restriction_declared','no_restriction_observed','missing','ambiguous','unobserved'].includes(r.static_accessibility?.viewport_zoom))return null;
  metadata={title:r.title,bytes,digest,description:r.description_tag,viewport:r.viewport_tag,canonical:r.canonical_tag,access:r.static_accessibility};
 }
 return {path:r.path,status:r.http_status,state:r.state,observedAt:r.observed_at,reused:value.reused===true,metadata};
}
// Ask ROVOR can check an exact observed public page without a selector.
// Only retry after the server explicitly refused before fetching because
// the homepage inventory was stale; refresh it at most once.
export async function runWebsitePathTool({checkWebsiteLink,inspectWebsite,path,mode,signal,now=Date.now}){
 if(!safePath(path)||path==='/'||!['head','html'].includes(mode)||typeof checkWebsiteLink!=='function')throw Error('website_tool_unavailable');
 let value;
 try{value=await checkWebsiteLink(path,signal,mode);}
 catch(e){
  if(e?.message!=='fresh_observed_website_path_required'||typeof inspectWebsite!=='function')throw e;
  await inspectWebsite(signal);
  try{value=await checkWebsiteLink(path,signal,mode);}
  catch(second){
   if(second?.message==='fresh_observed_website_path_required')return {text:path+' was not observed in the current public homepage navigation. No page request was sent.',unavailable:true};
   throw second;
  }
 }
 const r=mode==='head'?websiteLinkEvidence(value,now(),path):websitePageEvidence(value,now(),path);
 if(!r)throw Error('website_read_unconfirmed');
 const states={reachable:'HEAD returned success',redirect_observed:'Redirect observed (not followed)',redirect_rejected:'Unexpected redirect rejected',http_error:'HTTP error',unavailable:'No response confirmed',stopped_before_fetch:'STOP before fetch',inspected:'HTML inspected',inspected_prefix:'HTML prefix inspected',not_html:'Not HTML'};
 let text=path+': '+(r.status===null?'No HTTP status':'HTTP '+r.status)+' · '+states[r.state]+'. Observed '+new Date(r.observedAt).toLocaleString()+'.'+(r.reused?' Recent saved receipt reused.':'');
 if(r.metadata){
  const m=r.metadata,flag=x=>x===true?'present':x===false?'not found':'not observed';
  text+=' Title: '+(m.title||'not observed')+'. Description '+flag(m.description)+'; viewport '+flag(m.viewport)+'; canonical '+flag(m.canonical)+'. HTML language: '+m.access.language+'. '+m.bytes.toLocaleString()+' bytes '+(r.state==='inspected'?'read in full.':'sampled; not a full-page audit.');
 }
 return {text,unavailable:r.state==='unavailable'||r.state==='stopped_before_fetch'};
}
export function mountWebsiteLinkChecker({doc,win,make,button,readWebsiteLink,checkWebsiteLink,now,isActive,isDestroyed}){
 const root=make(doc,'div','rw-website-link-check'),label=make(doc,'label','rw-project-field','Check one observed public page');
 const pick=make(doc,'select','rw-project-input');pick.setAttribute('aria-label','Observed website path');label.append(pick);
 const run=button(doc,'Check HTTP status',()=>void check('head'),'rw-button rw-primary'),audit=button(doc,'Inspect page HTML',()=>void check('html')),status=make(doc,'p','rw-source');status.setAttribute('role','status');
 const facts=make(doc,'div','rw-tool-list');root.append(label,run,audit,make(doc,'p','rw-source','Check one public page with HEAD or inspect its bounded HTML. Workers also check previously observed links automatically. No redirected or external destinations, rendering or crawl.'),status,facts);root.hidden=true;
 let paths=[],ctl=null,busy=false;
 const controls=()=>{run.disabled=audit.disabled=busy||!paths.includes(pick.value)||typeof checkWebsiteLink!=='function';pick.disabled=busy;};
 function setPaths(input){
  const previous=pick.value;paths=Array.isArray(input)&&input.length<=12&&input.every(safePath)?[...new Set(input)]:[];
  root.hidden=paths.length===0;pick.replaceChildren();
  for(const path of paths){const option=make(doc,'option','',path);option.value=path;pick.append(option);}
  if(paths.includes(previous))pick.value=previous;controls();
 }
 function paint(value,expected=null,mode=null){
  facts.replaceChildren();
  const html=mode==='html'||mode===null&&value?.receipt?.result?.tool==='website.inspect_page';
  const r=html?websitePageEvidence(value,now(),expected):websiteLinkEvidence(value,now(),expected);
  if(!r){status.textContent=value?.in_progress?'A recent check is in progress.':'No verified saved page check.';return;}
  const descriptions={reachable:'HEAD returned success',redirect_observed:'Redirect observed (not followed)',redirect_rejected:'Unexpected redirect rejected',http_error:'HTTP error',unavailable:'No response confirmed',stopped_before_fetch:'STOP closed before checking',not_html:'Not HTML',inspected:'HTML inspected',inspected_prefix:'HTML prefix inspected'};
  status.textContent=r.path+' · '+(r.status===null?'No HTTP status':'HTTP '+r.status)+' · '+descriptions[r.state]+' · '+new Date(r.observedAt).toLocaleString()+(r.actor==='worker'?' · automatic worker check':'')+(r.reused?' · recent receipt reused':'');
  if(r.metadata){
   const m=r.metadata,tag=v=>v===true?'Present':v===false?'Not found':'Not observed';
   for(const [name,result]of [['Page title',m.title||'Not observed'],['Description',tag(m.description)],['Viewport',tag(m.viewport)],['Canonical',tag(m.canonical)],['HTML language',m.access.language],['Zoom declaration',m.access.viewport_zoom.replaceAll('_',' ')],['Read coverage',m.bytes.toLocaleString()+' bytes · '+(r.state==='inspected'?'complete response':'prefix only')]]){
    const row=make(doc,'div','rw-tool-row');row.append(make(doc,'strong','',name),make(doc,'span','',result));facts.append(row);
   }
  }
 }
 async function load(){
  if(typeof readWebsiteLink!=='function'||busy||!isActive())return;
  ctl?.abort();const current=new AbortController();ctl=current;const timer=win.setTimeout(()=>current.abort(),12000);
  try{const value=await readWebsiteLink(current.signal);if(ctl===current&&!isDestroyed()&&isActive())paint(value);}
  catch{if(ctl===current&&!isDestroyed()&&isActive())status.textContent='Saved page-check receipt unavailable.';}
  finally{win.clearTimeout(timer);if(ctl===current)ctl=null;}
 }
 async function check(mode){
  if(run.disabled||!paths.includes(pick.value)||!isActive())return;
  const path=pick.value;ctl?.abort();const current=new AbortController();ctl=current;busy=true;controls();
  const timer=win.setTimeout(()=>current.abort(),15000);facts.replaceChildren();status.textContent=(mode==='html'?'Inspecting ':'Checking ')+path+'…';
  try{const value=await checkWebsiteLink(path,current.signal,mode);if(ctl===current&&!isDestroyed()&&isActive())paint(value,path,mode);}
  catch(err){if(ctl===current&&!isDestroyed()&&isActive())status.textContent=err?.message==='browser_access_required'?'Use your existing HUD access key to continue.':err?.message==='fresh_observed_website_path_required'?'Refresh the homepage inspection before checking this path.':err?.message==='website_link_check_limit_or_busy'?'Check limit reached or another check is running. Try again later.':'Check outcome unconfirmed. Reopen Web Studio to read the saved result; no retry was sent.';}
  finally{win.clearTimeout(timer);if(ctl===current){ctl=null;busy=false;controls();}}
 }
 pick.addEventListener('change',controls);
 function clear(){ctl?.abort();ctl=null;busy=false;facts.replaceChildren();setPaths([]);}
 return {root,setPaths,load,clear};
}

// A private scheduler status is advisory, not a promise that cron ran.
export function websiteMaintenanceLabel(packet,now=Date.now(),format=v=>new Date(v).toLocaleString()){
 const m=packet?.source==='rovor_website_receipts'?packet.maintenance:null;
 const states={paused:'Automatic inspection paused by STOP.',inactive:'Automatic inspection is not authorized by an active plan.',expired:'Automatic inspection plan expired.',ends_before_next:'The approved plan ends before the next automatic inspection.',unavailable:'Automatic inspection schedule unavailable.'};
 if(!m)return '';
 if(Object.hasOwn(states,m.state)&&m.next_eligible_at===null)return states[m.state];
 if(!Number.isSafeInteger(m.next_eligible_at)||m.next_eligible_at<1)return '';
 if(m.state==='due'&&m.next_eligible_at<=now+5000)return 'Automatic inspection due at the next eligible cloud check.';
 if(m.state==='waiting')return m.next_eligible_at<=now?'Automatic inspection due; waiting for the cloud check.':'Next automatic inspection eligible after '+format(m.next_eligible_at)+'.';
 return '';
}

// Each entry names the actual tool and observed path, not a generic report.
// Historical rows with no type metadata keep a truthful generic label.
export function toolReportTitle(f){
 if(f?.kind==='search-discovery')return 'Search discovery audit';
 if(f?.kind!=='website')return 'Saved report';
 if(f.tool==='website.inspect_home'&&f.path===null)return 'Homepage inspection';
 if(f.tool==='website.check_link'&&safePath(f.path))return 'HTTP check · '+f.path;
 if(f.tool==='website.inspect_page'&&safePath(f.path))return 'HTML inspection · '+f.path;
 return 'Public website report';
}
const reportID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const reportKind=k=>['website','search-discovery'].includes(k);
const validCursor=c=>c&&Object.keys(c).sort().join(',')==='at,id,kind'&&Number.isSafeInteger(c.at)&&c.at>0&&reportID.test(c.id)&&reportKind(c.kind);
export function toolReportPage(data){
 if(data?.source!=='private_d1_tool_reports'||!Array.isArray(data.items)||data.items.length>20||
    typeof data.more!=='boolean'||!Number.isSafeInteger(data.unreadable)||data.unreadable<0||data.unreadable+data.items.length>20||
    !(data.next==null||data.more&&validCursor(data.next)))throw Error('invalid report page');
 const seen=new Set();
 for(const f of data.items){
  if(!reportKind(f.kind)||!['owner','worker'].includes(f.actor)||!reportID.test(f.id)||!/^[a-f0-9]{64}$/.test(f.sha256)||
     !Number.isSafeInteger(f.bytes)||f.bytes<1||f.bytes>8192||!Number.isSafeInteger(f.finished_at)||f.finished_at<1||
     f.href!=='/api/hud/tools/report/'+f.kind+'/'+f.id+'/'+f.sha256||seen.has(f.kind+':'+f.id))throw Error('invalid report');
  seen.add(f.kind+':'+f.id);
 }
 return {items:data.items,next:data.next??null,more:data.more,unreadable:data.unreadable};
}
export function mountToolReportLibrary({doc,win,group,make,button,linked,icon,time,readToolReports,readToolReport,isActive,isDestroyed,openWebsite}){
 const root=group(doc,'CLOUD TOOL OUTPUTS','Website reports','Read or download saved inspections and search discovery audits. No new scan or model request.');
 const meta=make(doc,'p','rw-source'),rows=make(doc,'div','rw-file-list');meta.setAttribute('role','status');
 const nav=make(doc,'div','rw-actions'),previous=button(doc,'Newer',()=>{if(stack.length>1){stack.pop();void load();}}),next=button(doc,'Older',()=>{if(page?.next){stack.push(page.next);void load();}}),refresh=button(doc,'Refresh reports',()=>{stack=[null];void load();});
 const preview=group(doc,'ORIGINAL JSON','Report preview'),previewMeta=make(doc,'p','rw-source'),body=make(doc,'pre','rw-file-preview');body.setAttribute('tabindex','0');
 previewMeta.setAttribute('role','status');preview.append(previewMeta,body,button(doc,'Close report preview',()=>close(true)));preview.hidden=true;
 nav.append(previous,next,refresh,button(doc,'Open Web Studio',openWebsite));root.append(meta,rows,nav,preview);
 let stack=[null],page=null,ctl=null,previewCtl=null,trigger=null;
 function close(focus=false){previewCtl?.abort();previewCtl=null;preview.hidden=true;body.textContent='';previewMeta.textContent='';if(focus&&trigger?.isConnected)trigger.focus({preventScroll:true});trigger=null;}
 function controls(){previous.disabled=!!ctl||stack.length<2;next.disabled=!!ctl||!page?.next;refresh.disabled=!!ctl||typeof readToolReports!=='function';}
 async function open(f,b){
  if(typeof readToolReport!=='function'||!isActive())return;
  close();trigger=b;preview.hidden=false;previewMeta.textContent='Reading original '+toolReportTitle(f)+'…';
  const c=new AbortController();previewCtl=c;const timer=win.setTimeout(()=>c.abort(),10000);
  try{
   const text=await readToolReport(f.href,f.sha256,c.signal);
   if(isDestroyed()||!isActive()||previewCtl!==c)return;
   if(typeof text!=='string'||new TextEncoder().encode(text).length!==f.bytes)throw Error('invalid original');
   JSON.parse(text);body.textContent=text;previewMeta.textContent=toolReportTitle(f)+' · '+time(f.finished_at)+' · original JSON verified';body.focus({preventScroll:true});preview.scrollIntoView({block:'nearest'});
  }catch{if(!isDestroyed()&&isActive()&&previewCtl===c){body.textContent='';previewMeta.textContent='Saved report unavailable or original digest did not match.';}}
  finally{win.clearTimeout(timer);if(previewCtl===c)previewCtl=null;}
 }
 async function load(){
  ctl?.abort();close();rows.replaceChildren();page=null;meta.textContent='Reading saved reports…';
  if(typeof readToolReports!=='function'){meta.textContent='Report library unavailable.';controls();return;}
  const c=new AbortController();ctl=c;controls();const timer=win.setTimeout(()=>c.abort(),10000);
  try{
   const data=await readToolReports(c.signal,stack.at(-1));
   if(isDestroyed()||ctl!==c||!isActive())return;
   const model=toolReportPage(data);
   if(model.next&&stack.some(x=>x&&x.at===model.next.at&&x.id===model.next.id&&x.kind===model.next.kind))throw Error('repeated report cursor');
   page=model;
   const entries=model.items.map(f=>{
    const row=make(doc,'article','rw-file-row'),mark=make(doc,'span','rw-file-icon'),label=make(doc,'div','rw-file-name');
    mark.append(icon(doc,'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6'));
    label.append(make(doc,'strong','',toolReportTitle(f)),make(doc,'small','',time(f.finished_at)+' · '+f.actor+' · '+f.bytes+' B'));
    const actions=make(doc,'div','rw-file-actions'),view=button(doc,'Preview',()=>void open(f,view)),download=linked(doc,'Download JSON',f.href,'rw-button rw-primary');
    view.disabled=typeof readToolReport!=='function';view.dataset.toolReportPreview='true';download.download='';download.dataset.toolReport='true';actions.append(view,download);row.append(mark,label,actions);return row;
   });
   rows.replaceChildren(...entries);
   meta.textContent='Page '+stack.length+' · '+entries.length+' saved reports'+(model.unreadable?' · '+model.unreadable+' unreadable records':'')+(model.more&&!model.next?' · older records unavailable from this cursor':'')+(!entries.length&&!model.more?' · No more readable reports.':'');
  }catch{if(!isDestroyed()&&ctl===c)meta.textContent='Report library unavailable. No results assumed.';}
  finally{win.clearTimeout(timer);if(ctl===c){ctl=null;controls();}}
 }
 function clear(){ctl?.abort();ctl=null;close();stack=[null];page=null;rows.replaceChildren();controls();}
 controls();return {root,load,clear};
}
