// A selected observed public path is checked only on an explicit owner click.
// There is no automatic crawl, redirect follow or inference.
const safePath=p=>typeof p==='string'&&p.length<=120&&/^\/(?:[a-z0-9_-]{1,32}\/)*(?:[a-z0-9_-]{1,32}(?:\.html)?\/?)?$/i.test(p)&&
 !p.split('/').some(x=>/^(?:api|admin|auth|oauth|account|login|logout|signin|signout|checkout|cart|reset|private|dashboard|billing|token|secret|password)$/i.test(x.replace(/\.html$/i,'')));
export function websiteLinkEvidence(value,now=Date.now(),expectedPath=null){
 const receipt=value?.receipt,r=receipt?.result;
 if(value?.source!=='rovor_website_link_receipts'||typeof value.in_progress!=='boolean'||receipt?.actor!=='owner'||
    r?.source!=='rovor_public_website_tool'||r.tool!=='website.check_link'||!safePath(r.path)||
    r.requested_url!=='https://rovordigital.com'+r.path||(expectedPath!==null&&r.path!==expectedPath)||
    !Number.isSafeInteger(r.observed_at)||r.observed_at<1||r.observed_at>now+5000||
    !['reachable','redirect_observed','redirect_rejected','http_error','unavailable'].includes(r.state)||
    !(r.http_status===null||Number.isInteger(r.http_status)&&r.http_status>=100&&r.http_status<=599))return null;
 if(r.state==='reachable'&&!(r.http_status>=200&&r.http_status<300))return null;
 if(r.state==='redirect_observed'&&![301,302,303,307,308].includes(r.http_status))return null;
 return {path:r.path,status:r.http_status,state:r.state,observedAt:r.observed_at,reused:value.reused===true};
}
export function websitePageEvidence(value,now=Date.now(),expectedPath=null){
 const receipt=value?.receipt,r=receipt?.result;
 if(value?.source!=='rovor_website_link_receipts'||typeof value.in_progress!=='boolean'||receipt?.actor!=='owner'||
    r?.source!=='rovor_public_website_tool'||r.tool!=='website.inspect_page'||!safePath(r.path)||
    r.requested_url!=='https://rovordigital.com'+r.path||r.final_url!==r.requested_url||(expectedPath!==null&&r.path!==expectedPath)||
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
export function mountWebsiteLinkChecker({doc,win,make,button,readWebsiteLink,checkWebsiteLink,now,isActive,isDestroyed}){
 const root=make(doc,'div','rw-website-link-check'),label=make(doc,'label','rw-project-field','Check one observed public page');
 const pick=make(doc,'select','rw-project-input');pick.setAttribute('aria-label','Observed website path');label.append(pick);
 const run=button(doc,'Check HTTP status',()=>void check('head'),'rw-button rw-primary'),audit=button(doc,'Inspect page HTML',()=>void check('html')),status=make(doc,'p','rw-source');status.setAttribute('role','status');
 const facts=make(doc,'div','rw-tool-list');root.append(label,run,audit,make(doc,'p','rw-source','Check one public page with HEAD or inspect its bounded HTML. No redirects, rendering, external destinations or crawl.'),status,facts);root.hidden=true;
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
  const descriptions={reachable:'HEAD returned success',redirect_observed:'Redirect observed (not followed)',redirect_rejected:'Unexpected redirect rejected',http_error:'HTTP error',unavailable:'No response confirmed',not_html:'Not HTML',inspected:'HTML inspected',inspected_prefix:'HTML prefix inspected'};
  status.textContent=r.path+' · '+(r.status===null?'No HTTP status':'HTTP '+r.status)+' · '+descriptions[r.state]+' · '+new Date(r.observedAt).toLocaleString()+(r.reused?' · recent receipt reused':'');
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
  catch(err){if(ctl===current&&!isDestroyed()&&isActive())status.textContent=err?.message==='owner_access_required'?'Existing owner login is required to start this check.':err?.message==='fresh_observed_website_path_required'?'Refresh the homepage inspection before checking this path.':err?.message==='website_link_check_limit_or_busy'?'Check limit reached or another check is running. Try again later.':'Check outcome unconfirmed. Reopen Web Studio to read the saved result; no retry was sent.';}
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
