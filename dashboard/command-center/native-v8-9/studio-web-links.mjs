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
export function mountWebsiteLinkChecker({doc,win,make,button,readWebsiteLink,checkWebsiteLink,now,isActive,isDestroyed}){
 const root=make(doc,'div','rw-website-link-check'),label=make(doc,'label','rw-project-field','Check one observed public page');
 const pick=make(doc,'select','rw-project-input');pick.setAttribute('aria-label','Observed website path');label.append(pick);
 const run=button(doc,'Check HTTP status',()=>void check(),'rw-button rw-primary'),status=make(doc,'p','rw-source');status.setAttribute('role','status');
 root.append(label,run,make(doc,'p','rw-source','One HEAD request to the selected company path; redirects are not followed. Not a rendered page or link crawl.'),status);root.hidden=true;
 let paths=[],ctl=null,busy=false;
 const controls=()=>{run.disabled=busy||!paths.includes(pick.value)||typeof checkWebsiteLink!=='function';pick.disabled=busy;};
 function setPaths(input){
  const previous=pick.value;paths=Array.isArray(input)&&input.length<=12&&input.every(safePath)?[...new Set(input)]:[];
  root.hidden=paths.length===0;pick.replaceChildren();
  for(const path of paths){const option=make(doc,'option','',path);option.value=path;pick.append(option);}
  if(paths.includes(previous))pick.value=previous;controls();
 }
 function paint(value,expected=null){
  const r=websiteLinkEvidence(value,now(),expected);
  if(!r){status.textContent=value?.in_progress?'A recent check is in progress.':'No verified saved page check.';return;}
  const descriptions={reachable:'HEAD returned success',redirect_observed:'Redirect observed (not followed)',redirect_rejected:'Unexpected redirect rejected',http_error:'HEAD returned an HTTP error',unavailable:'No response confirmed'};
  status.textContent=r.path+' · '+(r.status===null?'No HTTP status':'HTTP '+r.status)+' · '+descriptions[r.state]+' · '+new Date(r.observedAt).toLocaleString()+(r.reused?' · recent receipt reused':'');
 }
 async function load(){
  if(typeof readWebsiteLink!=='function'||busy||!isActive())return;
  ctl?.abort();const current=new AbortController();ctl=current;const timer=win.setTimeout(()=>current.abort(),12000);
  try{const value=await readWebsiteLink(current.signal);if(ctl===current&&!isDestroyed()&&isActive())paint(value);}
  catch{if(ctl===current&&!isDestroyed()&&isActive())status.textContent='Saved page-check receipt unavailable.';}
  finally{win.clearTimeout(timer);if(ctl===current)ctl=null;}
 }
 async function check(){
  if(run.disabled||!paths.includes(pick.value)||!isActive())return;
  const path=pick.value;ctl?.abort();const current=new AbortController();ctl=current;busy=true;controls();
  const timer=win.setTimeout(()=>current.abort(),15000);status.textContent='Checking '+path+'…';
  try{const value=await checkWebsiteLink(path,current.signal);if(ctl===current&&!isDestroyed()&&isActive())paint(value,path);}
  catch(err){if(ctl===current&&!isDestroyed()&&isActive())status.textContent=err?.message==='owner_access_required'?'Existing owner login is required to start this check.':err?.message==='fresh_observed_website_path_required'?'Refresh the homepage inspection before checking this path.':err?.message==='website_link_check_limit_or_busy'?'Check limit reached or another check is running. Try again later.':'Check outcome unconfirmed. Reopen Web Studio to read the saved result; no retry was sent.';}
  finally{win.clearTimeout(timer);if(ctl===current){ctl=null;busy=false;controls();}}
 }
 pick.addEventListener('change',controls);
 function clear(){ctl?.abort();ctl=null;busy=false;setPaths([]);}
 return {root,setPaths,load,clear};
}
