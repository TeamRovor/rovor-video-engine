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
// The verified original stays downloadable, but the default result is a
// deliberately narrow, human-readable interpretation of saved observations.
const reportOutcomes={inspected:['HTML retrieved','good'],inspected_prefix:['Partial HTML inspected','limited'],reachable:['Page responded','good'],redirect_observed:['Redirect observed; not followed','limited'],redirect_rejected:['Redirect rejected','limited'],http_error:['HTTP error','error'],not_html:['Response was not HTML','limited'],unavailable:['No response confirmed','limited'],stopped_before_fetch:['Stopped before fetching','limited'],observed_robots:['Robots file inspected','good'],observed_sitemap:['Sitemap inspected','good']};
const reportStatus=x=>Number.isInteger(x)&&x>=100&&x<=599?'HTTP '+x:x===null?'No HTTP response':'HTTP status not recorded';
const reportFlag=x=>x===true?'Present':x===false?'Not found':'Not observed';
const boundedText=(x,n=180)=>typeof x==='string'&&x.length<=n&&!/[\u0000-\u001f\u007f]/.test(x)?x:'';
const countText=n=>Number.isSafeInteger(n)&&n>=0&&n<=1048576?n.toLocaleString():'';
function reportOutcome(state,http){
 if(!Object.hasOwn(reportOutcomes,state))return ['Outcome not recognized','limited'];
 if(['inspected','inspected_prefix','reachable','observed_robots','observed_sitemap'].includes(state)&&!(Number.isInteger(http)&&http>=200&&http<300))return ['Response not confirmed','limited'];
 return reportOutcomes[state];
}
export function readableToolReport(f,r){
 const empty={title:toolReportTitle(f),sections:[],limitation:'A readable summary is not available for this saved format. The verified original is still available.'};
 if(!r||typeof r!=='object'||!Number.isSafeInteger(r.observed_at)||r.observed_at<1||r.observed_at>f.finished_at)return empty;
 if(f.kind==='website'){
  if(r.source!=='rovor_public_website_tool'||!['website.inspect_home','website.inspect_page','website.check_link'].includes(r.tool)||
    f.tool!==undefined&&f.tool!==r.tool||r.tool!=='website.inspect_home'&&(!safePath(r.path)||f.path!==undefined&&f.path!==r.path))return empty;
  const allowed=r.tool==='website.check_link'?['reachable','redirect_observed','redirect_rejected','http_error','unavailable','stopped_before_fetch']:['inspected','inspected_prefix','redirect_observed','redirect_rejected','http_error','not_html','unavailable','stopped_before_fetch'];
  if(!allowed.includes(r.state))return empty;
  const title=boundedText(r.title),path=r.tool==='website.inspect_home'?'/':r.path;
  const [status,tone]=reportOutcome(r.state,r.http_status),facts=[['Page',path],['Response',reportStatus(r.http_status)]];
  if(title)facts.push(['Page title',title]);
  if(['inspected','inspected_prefix'].includes(r.state)){
   const bytes=countText(r.state==='inspected'?r.bytes:r.sample_bytes);
   if(bytes)facts.push(['HTML read',bytes+' bytes'+(r.state==='inspected_prefix'?' sampled':'')]);
   for(const [key,label] of [['description_tag','Description metadata'],['viewport_tag','Mobile viewport'],['canonical_tag','Canonical link']])if(typeof r[key]==='boolean'||r[key]===null)facts.push([label,reportFlag(r[key])]);
   const a=r.static_accessibility;
   const languageLabels={declared:'Declared',missing:'Missing',empty:'Empty',ambiguous:'Ambiguous',unobserved:'Not observed'},zoomLabels={restriction_declared:'Restriction declared',no_restriction_observed:'No restriction observed',missing:'Viewport missing',ambiguous:'Ambiguous',unobserved:'Not observed'};
   const language=Object.hasOwn(languageLabels,a?.language)?languageLabels[a.language]:null,zoom=Object.hasOwn(zoomLabels,a?.viewport_zoom)?zoomLabels[a.viewport_zoom]:null;
   if(language)facts.push(['HTML language',language]);
   if(zoom)facts.push(['Mobile zoom',zoom]);
  }
  const limitation=r.tool==='website.check_link'?'This is a saved HTTP check, not a visual page inspection. Redirects were not followed.':r.state==='inspected_prefix'?'Only a bounded HTML sample was inspected. This is not a whole-page, visual accessibility, SEO ranking or full-site audit.':r.state==='inspected'?'Static HTML only. This is not a rendered accessibility, SEO ranking or full-site audit.':'No complete page inspection is established by this result.';
  return {title:toolReportTitle(f),sections:[{title:r.tool==='website.inspect_home'?'Homepage':r.tool==='website.check_link'?'Page availability':'Page inspection',status,tone,facts}],limitation};
 }
 if(f.kind==='search-discovery'&&r.source==='rovor_public_search_discovery'&&Array.isArray(r.files)&&r.files.length<=2){
  const seen=new Set(),sections=[];
  for(const x of r.files){
   if(!x||!['robots','sitemap'].includes(x.kind)||seen.has(x.kind)||x.state==='observed_robots'&&x.kind!=='robots'||x.state==='observed_sitemap'&&x.kind!=='sitemap')return empty;
   seen.add(x.kind);const [status,tone]=reportOutcome(x.state,x.http_status),facts=[['Response',reportStatus(x.http_status)]];
   if(x.kind==='robots'&&x.state==='observed_robots'){
    for(const [key,label] of [['wildcard_agent','Wildcard user agent'],['root_disallow_directive','Root disallow directive'],['declares_site_sitemap','Site sitemap declaration']])if(typeof x[key]==='boolean')facts.push([label,reportFlag(x[key])]);
   }
   if(x.kind==='sitemap'&&x.state==='observed_sitemap'){
    const locations=countText(x.location_elements);if(locations)facts.push(['Listed locations',locations]);
    if(typeof x.homepage_listed==='boolean'||x.homepage_listed===null)facts.push(['Homepage',x.homepage_listed===true?'Listed':x.homepage_listed===false?'Not listed':'Not checked']);
    if(x.document_type==='sitemapindex')facts.push(['Document','Sitemap index']);else if(x.document_type==='urlset')facts.push(['Document','URL list']);
   }
   sections.push({title:x.kind==='robots'?'Robots.txt':'Sitemap.xml',status,tone,facts});
  }
  return {title:toolReportTitle(f),sections,limitation:'These are saved observations of two public discovery files, not a Google indexing check, crawl or inspection of child sitemaps.'};
 }
 return empty;
}
export function paintReadableToolReport(doc,make,host,model){
 host.replaceChildren();
 const heading=make(doc,'h4','',model.title);heading.style.cssText='margin:0;font:650 19px/1.35 system-ui;overflow-wrap:anywhere';
 host.append(heading);
 const grid=make(doc,'div','rw-report-findings');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px;min-width:0';
 for(const section of model.sections){
  const card=make(doc,'article','rw-report-finding');card.style.cssText='min-width:0;padding:14px;border:1px solid #414b59;border-radius:14px;background:#14181e';
  const title=make(doc,'h5','',section.title),status=make(doc,'p','',section.status);
  title.style.cssText='margin:0 0 7px;font:650 16px/1.3 system-ui;color:#f1f4f8';
  status.style.cssText='margin:0 0 12px;font:600 14px/1.4 system-ui;color:'+({good:'#a9e3bd',limited:'#f1ca88',error:'#f2aca8'}[section.tone]||'#b2d9f5');
  const details=make(doc,'dl','');details.style.cssText='display:grid;gap:10px;margin:0;min-width:0';
  for(const [key,value] of section.facts){
   const item=make(doc,'div','');item.style.cssText='min-width:0';
   const label=make(doc,'dt','',key),content=make(doc,'dd','',value);label.style.cssText='font:500 13px/1.35 system-ui;color:#b9c4d1';content.style.cssText='margin:3px 0 0;font:400 16px/1.45 system-ui;color:#f1f4f8;overflow-wrap:anywhere';
   item.append(label,content);details.append(item);
  }
  card.append(title,status,details);grid.append(card);
 }
 if(model.sections.length)host.append(grid);
 const note=make(doc,'p','rw-source',model.limitation);note.style.cssText='margin:0;font:400 14px/1.5 system-ui;overflow-wrap:anywhere';host.append(note);
}
export function mountToolReportLibrary({doc,win,group,make,button,linked,icon,time,readToolReports,readToolReport,isActive,isDestroyed,openWebsite}){
 const root=group(doc,'CLOUD TOOL OUTPUTS','Website reports','Read or download saved inspections and search discovery audits. No new scan or model request.');
 const meta=make(doc,'p','rw-source'),rows=make(doc,'div','rw-file-list');meta.setAttribute('role','status');
 const nav=make(doc,'div','rw-actions'),previous=button(doc,'Newer',()=>{if(stack.length>1){stack.pop();void load();}}),next=button(doc,'Older',()=>{if(page?.next){stack.push(page.next);void load();}}),refresh=button(doc,'Refresh reports',()=>{stack=[null];void load();});
 const preview=group(doc,'SAVED RESULT','Report preview'),previewMeta=make(doc,'p','rw-source'),findings=make(doc,'div','rw-report-summary'),original=make(doc,'details','rw-report-original'),body=make(doc,'pre','rw-file-preview');
 findings.style.cssText='display:grid;gap:12px;min-width:0';findings.setAttribute('tabindex','-1');
 const originalLabel=make(doc,'summary','','Show original report data');originalLabel.style.cssText='min-height:44px;display:list-item;align-content:center;color:#b2d9f5;cursor:pointer';
 body.style.cssText='max-height:none;overflow:visible;white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%';original.append(originalLabel,body);original.hidden=true;
 const retry=button(doc,'Retry saved preview',()=>{if(retryItem&&trigger)void open(retryItem,trigger)});retry.hidden=true;
 previewMeta.setAttribute('role','status');preview.append(previewMeta,findings,original,retry,button(doc,'Close report preview',()=>close(true)));preview.hidden=true;
 nav.append(previous,next,refresh,button(doc,'Open Web Studio',openWebsite));root.append(meta,rows,nav,preview);
 let stack=[null],page=null,ctl=null,previewCtl=null,trigger=null,retryItem=null;
 function close(focus=false){previewCtl?.abort();previewCtl=null;preview.hidden=true;body.textContent='';findings.replaceChildren();original.open=false;original.hidden=true;retry.hidden=true;retryItem=null;previewMeta.textContent='';if(focus&&trigger?.isConnected)trigger.focus({preventScroll:true});trigger=null;}
 function controls(){previous.disabled=!!ctl||stack.length<2;next.disabled=!!ctl||!page?.next;refresh.disabled=!!ctl||typeof readToolReports!=='function';}
 async function open(f,b){
  if(typeof readToolReport!=='function'||!isActive())return;
  close();trigger=b;preview.hidden=false;previewMeta.textContent='Reading original '+toolReportTitle(f)+'…';
  const c=new AbortController();previewCtl=c;const timer=win.setTimeout(()=>c.abort(),10000);
  try{
   const text=await readToolReport(f.href,f.sha256,c.signal);
   if(isDestroyed()||!isActive()||previewCtl!==c)return;
   if(typeof text!=='string'||new TextEncoder().encode(text).length!==f.bytes)throw Error('invalid original');
   if(c.signal.aborted)throw Error('preview interrupted');
   const parsed=JSON.parse(text),model=readableToolReport(f,parsed);paintReadableToolReport(doc,make,findings,model);
   body.textContent=text;original.open=false;original.hidden=false;previewMeta.textContent=time(f.finished_at)+' · Verified original';findings.focus({preventScroll:true});preview.scrollIntoView({block:'nearest'});
  }catch{if(!isDestroyed()&&isActive()&&previewCtl===c){body.textContent='';findings.replaceChildren();original.hidden=true;retryItem=f;retry.hidden=false;previewMeta.textContent='Could not verify the saved report. Retry to read the original, or download it from the list.';}}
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
    label.append(make(doc,'strong','',toolReportTitle(f)),make(doc,'small','',time(f.finished_at)+' · '+(f.actor==='owner'?'Owner check':'Automatic check')));
    const actions=make(doc,'div','rw-file-actions'),view=button(doc,'Preview',()=>void open(f,view)),download=linked(doc,'Download original',f.href,'rw-button rw-primary');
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
