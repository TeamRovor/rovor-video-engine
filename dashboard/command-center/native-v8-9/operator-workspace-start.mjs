/** The authenticated home has one host and no legacy dashboard fallback. */
import {mountOperatorWorkspace,SOURCE_REVIEW_FILES,artifactPage,sourceReviewByteLimit} from './operator-workspace.mjs';
import {mountMotionGallery,bindChatMotionLinks,mountOwnerReadyShelf} from './project-terminal-files.mjs';
import {installChatViewport} from './chat-viewport.mjs';
import {createChatDraftStore} from './chat-draft-store.mjs';
import {groundedIntent,naturalUsageRefresh} from './chat-read-intents.mjs';
const PRIVATE=new Set(['rovor-hud-telemetry.rovordigital.workers.dev','employees.rovordigital.com']);
async function read(path,signal){
 const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal});
 if(r.status===401)throw Error('browser_access_required');
 if(!r.ok)throw Object.assign(Error('private read unavailable'),{status:r.status});return r.json();
}
// Both existing owner files and workforce artifacts are exact original
// text, never HTML. Each caller fixes its own authenticated route and cap.
async function readExactText(path,digest,signal,maxBytes,mime='text/plain',header='X-ROVOR-Output-SHA256'){
 const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal});
 if(!r.ok||r.headers.get(header)!==digest||!(Array.isArray(mime)?mime:[mime]).some(m=>r.headers.get('Content-Type')?.startsWith(m)))throw Error('original unavailable');
 const reader=r.body?.getReader(),chunks=[];if(!reader)throw Error('original missing');
 let size=0;try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>maxBytes)throw Error('original too large');chunks.push(next.value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(actual!==digest)throw Error('original digest mismatch');
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
// Installed release changes should not leave an old client running forever
// on iOS's restored tab. Check the exact protected marker quietly; reload
// ordinary chat, overview or explicitly idle Files when safe; never while a draft/request is active.
export function watchHudRelease(doc,win,baseline,workspace,{readRelease=signal=>read('/api/hud/release',signal),chat=()=>win.ROVOR_HUD_CHAT,clock=Date.now}={}){
 if(!/^[a-f0-9]{40}$/.test(baseline||'')||!workspace)return ()=>{};
 let stopped=false,checking=false,last=0,pending=null,controller=null,lastInteraction=-Infinity;
 const safe=()=>{
  const active=doc.activeElement,editable=['INPUT','TEXTAREA','SELECT'].includes(active?.tagName);
  // An empty, idle desktop composer can stay focused indefinitely. Do not
  // let that pin a stale release; a visible keyboard or any attachment/draft
  // still blocks the update via the viewport and chat's own readiness.
  const keyboard=doc.querySelector('.rw')?.dataset?.chatKeyboard==='true'||(win.visualViewport&&win.innerHeight-win.visualViewport.height>100);
  const emptyComposer=active?.tagName==='TEXTAREA'&&active.matches?.('#rvc form textarea')&&!active.value&&!keyboard&&clock()-lastInteraction>=2000;
  return !doc.hidden&&(['overview','ai'].includes(workspace.getView())||workspace.canReloadForUpdate?.()===true)&&!doc.querySelector('dialog[open]')&&
   !doc.querySelector('#screen:not([hidden])')&&(!editable||emptyComposer)&&chat()?.canReloadForUpdate?.()===true;
 };
 const apply=()=>{
  if(!pending||!safe()||stopped)return;
  try{
   const key='rovor-hud-release-reload',old=JSON.parse(win.sessionStorage.getItem(key)||'null');
   if(old?.target===pending&&Number.isSafeInteger(old.at)&&clock()-old.at<90000)return;
   win.sessionStorage.setItem(key,JSON.stringify({target:pending,at:clock()}));
  }catch{return;} // If persistence unavailable, avoid an update loop.
  stopped=true;win.location.reload();
 };
 const check=async(force=false)=>{
  if(stopped||doc.hidden||checking)return;
  if(pending){apply();if(stopped)return;}
  const now=clock();if(!force&&now-last<30000)return;
  checking=true;last=now;controller=new AbortController();
  const timer=win.setTimeout(()=>controller?.abort(),8000);
  try{const result=await readRelease(controller.signal);
   if(result?.source==='private_hud_release'&&/^[a-f0-9]{40}$/.test(result.release_sha||'')){
    pending=result.release_sha===baseline?null:result.release_sha;apply();
   }
  }catch{}finally{win.clearTimeout(timer);controller=null;checking=false;}
 };
 const visible=()=>{if(!doc.hidden)void check(true);},interaction=()=>{lastInteraction=clock();};
 doc.addEventListener('visibilitychange',visible);doc.addEventListener('focusout',visible);win.addEventListener('pageshow',visible);win.addEventListener('focus',visible);
 for(const event of ['input','keydown','pointerdown','compositionstart'])doc.addEventListener(event,interaction);
 const poll=win.setInterval(()=>void check(),30000);void check(true);
 return ()=>{stopped=true;controller?.abort();win.clearInterval(poll);doc.removeEventListener('visibilitychange',visible);doc.removeEventListener('focusout',visible);win.removeEventListener('pageshow',visible);win.removeEventListener('focus',visible);for(const event of ['input','keydown','pointerdown','compositionstart'])doc.removeEventListener(event,interaction);};
}
function start(){
 if(!PRIVATE.has(location.hostname)||!['/','/index.html'].includes(location.pathname))return;
 const host=document.getElementById('rovor-workspace-host'),chat=document.getElementById('rvc-fab'),native=window.ROVOR_NATIVE;
 if(!host||!chat||!native?.open||host.firstElementChild)return;
 window.ROVOR_HUD_CHAT?.attachReadIntents?.(groundedIntent,naturalUsageRefresh);
 let draftStorage=null;try{draftStorage=window.localStorage;}catch{}
 window.ROVOR_HUD_CHAT?.attachDraftStore?.(createChatDraftStore(draftStorage));
 let lastAsk=null,controller,disposeViewport,disposeMotionLinks;
 const panel=document.getElementById('rvc');
 const restoreFocus=panel?new MutationObserver(()=>{
  if(panel.dataset.open==='false'&&lastAsk?.isConnected){lastAsk.focus({preventScroll:true});lastAsk=null;}
 }):null;
 try{
  controller=mountOperatorWorkspace(host,{
   readHostedUsage:(signal,detail=true)=>read('/api/hud/omniroute/hosted-usage'+(detail?'':'?view=summary'),signal),
   readDirectCatalog:signal=>read('/api/hud/provider-catalogs',signal),
   refreshHostedUsage:async signal=>{
    const r=await fetch('/api/hud/owner/omniroute-usage',{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'manual',headers:{Accept:'application/json','Content-Type':'application/json'},body:'{}',signal});
    if(r.status===401||r.status===403)throw Error('browser_access_required');
    if(!r.ok)throw Error('hosted_reading_unconfirmed');return r.json();
   },
   readWorkforce:signal=>read('/api/hud/workforce/status',signal),
   readWorkforceOwner:signal=>read('/api/hud/owner/session',signal),
   readWorkforceDraft:(id,signal)=>{
    if(!/^[a-z0-9][a-z0-9-]{0,149}$/.test(id))throw Error('invalid_result_id');
    return read('/api/hud/workforce/draft/'+id,signal);
   },
   saveWorkforceDecision:async(data,signal)=>{
    const r=await fetch('/api/hud/workforce/review',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal});
    if(!r.ok)throw Error('decision_unconfirmed');return r.json();
   },
   writeWorkforceControl:async(data,signal)=>{
    const r=await fetch('/api/hud/owner/workforce',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal});
    if(r.status===401||r.status===403)throw Error('owner_access_required');
    if(!r.ok)throw Error('control_unconfirmed');return r.json();
   },
   readCanonicalAssignments:async(signal,employee='')=>{
    const path='/api/hud/owner/canonical-assignments'+(employee?'?'+new URLSearchParams({employee}):'');
    const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal});
    if(r.status===401||r.status===403)throw Error('owner_access_required');
    if(!r.ok)throw Error('assignment_options_unavailable');return r.json();
   },
   queueCanonicalAssignment:async(data,signal)=>{
    const r=await fetch('/api/hud/owner/canonical-assignments',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal});
    if(r.status===401||r.status===403)throw Error('owner_access_required');
    const value=await r.json();if(!r.ok)throw Error(value.error||'assignment_intake_unconfirmed');return value;
   },
   readChatRoutes:signal=>read('/api/hud/chat/models',signal),
   readRouteAdmission: async (signal) => {
    const attempt = async () => read('/api/hud/omniroute/route-admission', signal);
    try {
        return await attempt();
    } catch (err) {
        if (signal?.aborted) throw err;
        if (err.status && [502, 503, 504].includes(err.status)) {
            try {
                return await attempt();
            } catch (e) {
                throw e;
            }
        }
        throw err;
    }
},
   changeProviderPause:async(data,signal)=>{
    const r=await fetch('/api/hud/owner/omniroute-provider',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal});
    if(r.status===401||r.status===403)throw Error('browser_access_required');
    const v=await r.json();if(!r.ok)throw Error(v.error||'provider_state_unconfirmed');return v;
   },
   requestChatRoutes:async signal=>{
    const r=await fetch('/api/hud/chat/ready',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal});
    if(!r.ok)throw Error('hosted_route_check_unavailable');return r.json();
   },
   readFiles:async(params,signal)=>{const path='/api/hud/workforce/artifacts?'+params.toString();try{return await read(path,signal)}catch(e){if((e.status===502||e.status===503||e.status===504)&&!signal?.aborted)return read(path,signal);throw e}},
   readOwnerDocuments:async signal=>{
    const r=await fetch('/api/hud/owner/documents',{credentials:'same-origin',cache:'no-store',signal});
    if(r.status===401||r.status===403)throw Error('owner_access_required');
    if(!r.ok)throw Error('document_library_unavailable');return r.json();
   },
   changeOwnerDocument:async(data,signal)=>{
    const r=await fetch('/api/hud/owner/documents',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal});
    if(r.status===401||r.status===403)throw Error('owner_access_required');
    const value=await r.json();if(!r.ok)throw Error(value.error||'document_change_unconfirmed');return value;
   },
   readOwnerDocument:(path,digest,signal)=>{
    if(!/^\/api\/hud\/owner\/document\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\/[a-f0-9]{64}$/.test(path)||!path.endsWith('/'+digest))throw Error('invalid document reference');
    return readExactText(path,digest,signal,16384);
   },
   readArtifact:(path,digest,signal)=>{
    if(/^\/api\/hud\/tools\/recovered-file\/[a-f0-9]{32}\/[a-f0-9]{64}$/.test(path)&&path.endsWith('/'+digest))return readExactText(path,digest,signal,22000,['text/csv','text/html'],'X-ROVOR-Artifact-SHA256');
    if(/^\/api\/hud\/tools\/python-file\/[a-f0-9]{32}\/[a-f0-9]{64}$/.test(path)&&path.endsWith('/'+digest))return readExactText(path,digest,signal,22000,['text/csv','text/html','image/svg+xml'],'X-ROVOR-Artifact-SHA256');
    if(!/^\/api\/hud\/workforce\/artifact\/[a-z0-9][a-z0-9-]{0,149}\/[a-f0-9]{64}$/.test(path)||!path.endsWith('/'+digest))throw Error('invalid file reference');
    return readExactText(path,digest,signal,120000);
   },
   readProjects:(params,signal)=>read('/api/hud/projects'+(params.size?'?'+params.toString():''),signal),
   saveProject:async(data,signal)=>{
    const r=await fetch('/api/hud/projects',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal});
    if(r.status===401||r.status===403)throw Error('browser_access_required');
    const value=await r.json();if(!r.ok)throw Error(value.error||'save_unconfirmed');return value;
   },
   changeProjectAssignment:async(data,signal)=>{
    const r=await fetch('/api/hud/projects/assignment',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal});
    if(r.status===401||r.status===403)throw Error('browser_access_required');
    const value=await r.json();if(!r.ok)throw Error(value.error||'link_unconfirmed');return value;
   },
   readProjectReports:(id,revision,signal)=>read('/api/hud/projects/reports?'+new URLSearchParams({id,revision:String(revision)}),signal),
   changeProjectReport:async(data,signal)=>{
    const r=await fetch('/api/hud/projects/reports',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal});
    if(r.status===401||r.status===403)throw Error('browser_access_required');
    const value=await r.json();if(!r.ok)throw Error(value.error||'report_link_unconfirmed');return value;
   },
   changeProjectKnowledge:async(data,signal)=>{
    const r=await fetch('/api/hud/projects/knowledge',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal});
    if(r.status===401||r.status===403)throw Error('browser_access_required');
    const value=await r.json();if(!r.ok)throw Error(value.error||'knowledge_save_unconfirmed');return value;
   },
   readConcepts:(params,signal)=>read('/api/hud/tools/concept-images'+(params.size?'?'+params.toString():''),signal),
   generateConcept:async(data,signal)=>{
    const r=await fetch('/api/hud/tools/artwork-request',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal});
    if(r.status===401||r.status===403)throw Error('browser_session_required');
    const value=await r.json();if(!r.ok)throw Error(value.error||'unconfirmed');return value;
   },
   readArtworkRequest:(id,signal)=>read('/api/hud/tools/artwork-request/'+encodeURIComponent(id),signal),
   readConceptImage:async(path,digest,signal)=>{
    if(!/^\/api\/hud\/tools\/concept-image\/[a-f0-9-]{36}\/[a-f0-9]{64}$/.test(path)||!path.endsWith('/'+digest))throw Error('invalid image reference');
    const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal});
    const mime=r.headers.get('Content-Type');
    if(!r.ok||r.headers.get('X-ROVOR-Output-SHA256')!==digest||!['image/jpeg','image/png'].includes(mime))throw Error('image unavailable');
    const reader=r.body?.getReader(),chunks=[];if(!reader)throw Error('image missing');let size=0;
    try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>512000)throw Error('image too large');chunks.push(next.value);}}
    finally{await reader.cancel().catch(()=>{});}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
    if(actual!==digest)throw Error('image fingerprint mismatch');
    return new Blob([bytes],{type:mime});
   },
   readSearch:async(query,signal)=>{const path='/api/hud/search?'+new URLSearchParams({q:query});try{return await read(path,signal)}catch(e){if((e.status===502||e.status===503||e.status===504)&&!signal?.aborted)return read(path,signal);throw e}},
   readToolReports:(signal,cursor=null)=>read('/api/hud/tools/reports'+(cursor?'?'+new URLSearchParams({before_at:String(cursor.at),before_id:cursor.id,before_kind:cursor.kind}):''),signal),
   readToolReport:(path,digest,signal)=>{
    if(!/^\/api\/hud\/tools\/report\/(website|search-discovery)\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\/[a-f0-9]{64}$/.test(path)||!path.endsWith('/'+digest))throw Error('invalid report reference');
    return readExactText(path,digest,signal,8192,'application/json');
   },
   readWebsite:signal=>read('/api/hud/tools/website',signal),
   readWebsiteLink:signal=>read('/api/hud/tools/website-link',signal),
   checkWebsiteLink:async(path,signal,mode='head')=>{
    const r=await fetch('/api/hud/owner/website-link-check',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(mode==='html'?{path,mode}:{path}),cache:'no-store',signal});
    if(r.status===401||r.status===403)throw Error('browser_access_required');
    const value=await r.json();if(!r.ok)throw Error(value.error||'website_link_unavailable');return value;
   },
   inspectWebsite:async signal=>{
    const r=await fetch('/api/hud/owner/website-inspect',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store',signal});
    if(r.status===401||r.status===403)throw Error('browser_access_required');
    if(!r.ok)throw Error('website_tool_unavailable');
    return r.json();
   },
   readDiscovery:signal=>read('/api/hud/tools/search-discovery',signal),
   auditDiscovery:async signal=>{
    const r=await fetch('/api/hud/owner/search-discovery-audit',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store',signal});
    if(r.status===401||r.status===403)throw Error('browser_access_required');
    if(!r.ok)throw Error('audit_unavailable');return r.json();
   },
   readDeployedSource:(path,signal)=>{
    if(!SOURCE_REVIEW_FILES.some(x=>x[0]===path))throw Error('source_not_permitted');
    return read('/api/hud/github/source?'+new URLSearchParams({path}),signal);
   },
   readPublicSource:async(path,commit,signal)=>{
    if(!SOURCE_REVIEW_FILES.some(x=>x[0]===path)||!/^[a-f0-9]{40}$/.test(commit))throw Error('source_not_permitted');
    const url='https://raw.githubusercontent.com/TeamRovor/rovor-video-engine/'+commit+'/'+path;
    const r=await fetch(url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal});
    if(!r.ok||!r.body)throw Error('public_file_unavailable');
    const reader=r.body.getReader(),chunks=[];let size=0;
    try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;
     if(size>sourceReviewByteLimit(path))throw Error('source_too_large');chunks.push(next.value);}}
    finally{await reader.cancel().catch(()=>{});}
    if(!size)throw Error('source_empty');
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    const text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);
    const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    return {source:'public_pinned_github_file',path,commit,sha256,bytes:size,text:text.slice(0,1800),truncated:text.length>1800};
   },
   getEngineering:()=>native.state,
   refreshEngineering:()=>native.refresh(),
   mountChat:(slot,route,prepareText,prepareIdea)=>window.ROVOR_HUD_CHAT?.mountWorkspace?.(slot,route,prepareText,prepareIdea)===true,
   unmountChat:()=>window.ROVOR_HUD_CHAT?.unmountWorkspace?.(),
   isConversationArchive:text=>window.ROVOR_HUD_CHAT?.isConversationArchive?.(text)===true,
   restoreConversation:text=>window.ROVOR_HUD_CHAT?.restoreConversation?.(text)===true,
   stageChatContext:(text,kind)=>window.ROVOR_HUD_CHAT?.stagePublicContext?.(text,kind)===true,
   openAsk:()=>{if(panel?.dataset.open==='true')return;lastAsk=document.activeElement;chat.click();},
   openNative:view=>native.open(view,document.activeElement)
  });
  if(panel)restoreFocus?.observe(panel,{attributes:true,attributeFilter:['data-open']});
  host.hidden=false;document.body.classList.add('rw-active','motion-off');
  window.ROVOR_OPERATOR_WORKSPACE=controller;
  try{organizeWorkspace(host)}catch{console.warn('Workspace sections unavailable')}
  // The controller must exist before the first welcome is drawn.
  if(!location.hash||location.hash==='#workspace=ai'){
   if(!location.hash)try{history.replaceState(history.state,'',location.pathname+location.search+'#workspace=ai');}catch{}
   controller.navigate('ai');
  }
  disposeViewport=installChatViewport(host,panel);disposeMotionLinks=bindChatMotionLinks(panel);
  const release=document.querySelector('script[src="/operator-workspace-start.mjs"]')?.dataset.rovorRelease;
  watchHudRelease(document,window,release,controller);
  if(controller.getView()==='ai')winLatest();
  import('./launch-sheet.mjs').then(({installLaunchSheet}) => installLaunchSheet(host))
    .catch(() => console.warn('Launch sheet unavailable'));
  function winLatest(){requestAnimationFrame(()=>{const log=panel?.querySelector('#rvc-log');if(log)log.scrollTop=log.scrollHeight;});}
 }catch{
  restoreFocus?.disconnect();disposeViewport?.();disposeMotionLinks?.();controller?.destroy();
  // Do not silently expose the obsolete dashboard's empty/legacy counters
  // when the authenticated native workspace fails to mount on a restored tab.
  const recovery=document.createElement('section');recovery.className='rw-card';recovery.setAttribute('role','alert');
  const title=document.createElement('h2');title.textContent='Private workspace could not open';
  const note=document.createElement('p');note.textContent='Current provider and workforce status are unavailable, not zero. Reload the live private HUD to reconnect.';
  const link=document.createElement('a');link.className='rw-button rw-primary';link.href='https://'+PRIVATE+'/#workspace=overview';link.textContent='Reload live HUD';
  recovery.append(title,note,link);host.replaceChildren(recovery);host.hidden=false;document.body.classList.add('rw-active','motion-off');
 }
}
// Module scripts execute at interactive before DOMContentLoaded. The existing
// classic chat creates its FAB on DOMContentLoaded, so initialize afterward.
if(document.readyState!=='complete')document.addEventListener('DOMContentLoaded',start,{once:true});else start();

function organizeWorkspace(host){
 const root=host.querySelector('.rw'),home=root?.querySelector('[data-view-section="overview"]');
 if(!home)return;
 mountOrbit(root,home);
 const work=root.querySelector('[data-view-section="work"]'),network=root.querySelector('[data-view-section="network"]');
 function sections(view,groups,label,initial=0){
  if(!view||groups.some(([,items])=>items.some(x=>!x)))return;
  const bar=document.createElement('div');bar.className='desk-switch';bar.setAttribute('role','group');bar.setAttribute('aria-label',label);
  const allItems=[...new Set(groups.flatMap(([,items])=>items))];
  const select=index=>{
   for(const item of allItems)item.classList.toggle('desk-away',!groups[index]?.[1].includes(item));
   groups.forEach(([,items],i)=>bar.children[i].setAttribute('aria-pressed',String(i===index)));
   groups[index]?.[2]?.();
  };
  groups.forEach(([name],i)=>{
   const b=document.createElement('button');b.type='button';b.textContent=name;
   b.onclick=()=>{select(i);bar.scrollIntoView({block:'nearest'})};bar.append(b);
  });
  view.prepend(bar);select(initial);view.classList.add('desk-sections');
  return select;
 }
 if(work){
  const [status,brief,queue,team,history]=work.children;
  const choose=sections(work,[['Status',[status]],['Team',[team,history]],['Tasks',[brief,queue]]],'Workforce views');
  if(choose){
   new MutationObserver(()=>{
    if(!work.hidden)choose(history.querySelector('select')?.value?1:0);
   }).observe(work,{attributes:true,attributeFilter:['hidden']});
   const controls=status.querySelector('.rw-workforce-controls');
   if(controls)work.insertBefore(controls,status);
   work.addEventListener('click',e=>{if(e.target.closest('.rw-role-button'))history.scrollIntoView({block:'start'})});
  }
 }
 if(network){
  const [providers,usage,catalog]=network.children;
  const choose=sections(network,[['Providers',[providers]],['Usage',[usage]],['Catalog',[catalog]]],'Network views');
  if(choose){
   network.addEventListener('click',e=>{if(e.target.closest('.rw-inspect')?.textContent==='View models')choose(2)},true);
   new MutationObserver(()=>{
    if(network.hidden)choose(0);
   }).observe(network,{attributes:true,attributeFilter:['hidden']});
   root.addEventListener('click',e=>{
    if(!network.hidden&&!e.target.closest('[data-view-section="network"],[data-nav],.rw-quick')&&catalog.querySelector('.ma-model-details[open]'))choose(2);
   });
  }
 }
 root.classList.add('desk-live');
 // Keep all editors mounted so deep links and pending drafts survive section changes.
 const projects=root.querySelector('[data-view-section="projects"]');
 const mission=projects?.querySelector('.rw-shared-mission');
 if(mission?.nextElementSibling)projects.prepend(mission.nextElementSibling);
 const files=root.querySelector('[data-view-section="files"]'),creative=root.querySelector('[data-view-section="creative"]');
 if(files?.children.length===4){
  const [outputs,reports,notes,storage]=files.children;
  const query='motion clip',gallery=mountMotionGallery(document,{load:async signal=>{
   const data=await read('/api/hud/workforce/artifacts?'+new URLSearchParams({view:'ready',q:query}),signal);
   return artifactPage(data,query,Date.now(),'ready');
  }});
  files.prepend(gallery.root);
  let deviceShelf=null,deviceShelfLoading=null,deviceVideosOnly=false;
  const refreshDeviceShelf=()=>{
   if(files.hidden)return;
   if(deviceShelf){void deviceShelf.refresh(deviceVideosOnly);return;}
   if(!deviceShelfLoading)deviceShelfLoading=import('./studio-image.mjs').then(module=>{
    if(!gallery.root.isConnected)return;
    deviceShelf=module.mountDeviceMediaShelf(gallery.root);if(!files.hidden)return deviceShelf.refresh(deviceVideosOnly);
   }).catch(()=>{}).finally(()=>{deviceShelfLoading=null;});
  };
  const displayGallery=compact=>{gallery.root.classList.toggle('rv-library-compact',compact);deviceVideosOnly=!compact;if(!files.hidden){void gallery.refresh();refreshDeviceShelf()}};
  const choose=sections(files,[['Library',[gallery.root,outputs],()=>displayGallery(true)],['Videos',[gallery.root],()=>displayGallery(false)],['Reports',[reports]],['Notes',[notes]],['Storage',[storage]]],'Files sections',0);
  if(choose){
   const projectsButton=root.querySelector('[data-nav="files"]');
   const watch=()=>{projectsButton?.click();choose(1);files.querySelector('.desk-switch')?.scrollIntoView({block:'nearest'})};
   const quick=[...home.querySelectorAll('.rw-quick')].find(b=>b.querySelector('strong')?.textContent==='Files');
   if(quick){
    quick.querySelector('strong').textContent='Videos';quick.querySelector('small').textContent='Watch finished studio work';
    quick.setAttribute('aria-label','Videos');const svg=quick.querySelector('svg path');if(svg)svg.setAttribute('d','M3 5h18v14H3zM10 9l5 3-5 3z');
    quick.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();watch()},true);
   }
   if(creative){
    const action=document.createElement('button');action.type='button';action.className='rw-button rw-primary';action.textContent='Watch saved videos';action.onclick=watch;creative.prepend(action);
   }
   const list=outputs.querySelector('.rw-file-list');
   if(list){
    const more=document.createElement('button');more.type='button';more.className='rw-button desk-more';list.after(more);
    let limit=6;
    const render=()=>{
     const rows=[...list.querySelectorAll(':scope > .rw-file-row')];
     rows.forEach((row,i)=>row.classList.toggle('rv-result-older',i>=limit&&!row.contains(document.activeElement)));
     more.hidden=rows.length<=6;more.textContent=limit>=rows.length?'Show latest six':'Show '+Math.min(6,rows.length-limit)+' more';
    };
    more.onclick=()=>{limit=limit>=list.querySelectorAll(':scope > .rw-file-row').length?6:limit+6;render()};
    new MutationObserver(()=>{limit=6;render()}).observe(list,{childList:true});render();
   }
   const draft=notes.querySelector('.rw-owner-create');
   if(draft)new MutationObserver(()=>{if(!files.hidden&&draft.open)choose(3)}).observe(draft,{attributes:true,attributeFilter:['open']});
   const ownerPreview=[...notes.children].find(e=>e.querySelector(':scope > h2')?.textContent==='Document preview');
   if(ownerPreview)new MutationObserver(()=>{if(!files.hidden&&!ownerPreview.hidden)choose(3)}).observe(ownerPreview,{attributes:true,attributeFilter:['hidden']});
   const archive=[...notes.querySelectorAll('button')].find(b=>b.textContent==='Show only saved chats');
   if(archive)new MutationObserver(()=>{if(!files.hidden&&archive.textContent==='Show all private documents')choose(3)}).observe(archive,{childList:true});
   root.addEventListener('click',e=>{if(e.target.closest('button')?.textContent==='Open saved website reports')choose(2)});
   new MutationObserver(()=>{if(files.hidden)choose(0);else if(draft?.open&&draft.querySelector('input')?.value)choose(3);else{void gallery.refresh();refreshDeviceShelf()}}).observe(files,{attributes:true,attributeFilter:['hidden']});
  }
 }
 // Home is a launchpad, not a diagnostic report. Show actual completed files
 // before the existing workforce controls and optional tools.
 const command=home.querySelector('.rw-command'),attention=home.querySelector('.rw-attention'),readout=home.querySelector('.rw-readout'),extra=home.querySelector('.rw-secondary-apps details');
 if(command&&attention&&readout&&extra){
  const shortcuts=command.querySelector('.rw-actions'),optional=document.createElement('div');optional.className='rh-secondary-actions';
  for(const button of [...shortcuts.querySelectorAll('.rw-quick')]){
   const label=button.querySelector('strong')?.textContent;
   if(!['Projects','Videos','View results'].includes(label))optional.append(button);
  }
  extra.querySelector('summary').after(optional);
  const openFiles=()=>root.querySelector('[data-nav="files"]')?.click();
  const shelf=mountOwnerReadyShelf(document,{openFiles,load:async signal=>artifactPage(await read('/api/hud/workforce/artifacts?view=ready',signal),'',Date.now(),'ready')});
  attention.before(shelf.root);
  const status=document.createElement('details'),summary=document.createElement('summary'),metrics=document.createElement('div');
  status.className='rh-system-details';summary.textContent='System details';metrics.className='rh-system-metrics';metrics.append(...readout.children);
  status.append(summary,metrics);readout.append(status);
  root.classList.add('rh-owner-home');
  const refreshShelf=()=>{if(!home.hidden&&!document.hidden)void shelf.refresh()};
  new MutationObserver(refreshShelf).observe(home,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',refreshShelf);refreshShelf();
 }
 for(const [id,names] of [['projects',['Library','Mission','Source','Assign','Queue']]]){
  const view=root.querySelector('[data-view-section="'+id+'"]');
  if(!view||view.children.length!==names.length)continue;
  const nav=document.createElement('nav');nav.className='desk-index';nav.setAttribute('aria-label',id+' sections');
  [...view.children].forEach((item,i)=>{
   const button=document.createElement('button');button.type='button';button.textContent=names[i];
   button.onclick=()=>{
    if(item.tagName==='DETAILS')item.open=true;
    const heading=item.querySelector('h2,summary')||item;
    heading.tabIndex=-1;heading.focus({preventScroll:true});item.scrollIntoView({block:'start'});
   };
   nav.append(button);
  });
  view.prepend(nav);
 }
 const jobs=work?.querySelector('.rw-job-list');
 if(jobs){
  const next=document.createElement('button');next.type='button';next.className='rw-button desk-more';jobs.after(next);
  let limit=6;
  const render=()=>{
   const rows=[...jobs.children].filter(row=>row.classList.contains('rw-job-row'));
   rows.forEach((row,i)=>row.classList.toggle('desk-older',i>=limit&&!row.contains(document.activeElement)));
   next.hidden=rows.length<=6;
   next.textContent=limit>=rows.length?'Show latest six':'Show '+Math.min(6,rows.length-limit)+' older · '+Math.min(rows.length,limit)+' of '+rows.length;
  };
  next.onclick=()=>{
   const reset=limit>=jobs.querySelectorAll('.rw-job-row').length;
   limit=reset?6:limit+6;render();
   if(reset)jobs.scrollIntoView({block:'start'});
  };
  work.querySelector('.rw-job-filter')?.addEventListener('change',()=>{limit=6;render()});
  new MutationObserver(render).observe(jobs,{childList:true});render();
 }

}

function mountOrbit(root,home){
 const stage=home.querySelector('.rd-stage'),launch=home.querySelector('.rd-launch'),counts=home.querySelector('.rd-pulse'),ask=home.querySelector('.rd-ask');
 if(!stage||!launch||!counts||!ask)return;
 const make=(tag,name,text)=>{const el=document.createElement(tag);el.className=name;if(text)el.textContent=text;return el};
 const visual=make('div','orbit-visual');visual.setAttribute('aria-hidden','true');
 const globe=make('div','orbit-earth'),surface=make('div','orbit-map');
 globe.append(surface);
 visual.append(globe,make('i','orbit-band'),make('i','orbit-band orbit-second'));
 const clock=make('time','orbit-time'),date=make('div','orbit-date'),period=make('span','orbit-meridian');
 const hours=make('span','orbit-hours');clock.append(hours,period);
 const calendar=new Intl.DateTimeFormat('en-US',{weekday:'long',month:'short',day:'numeric'});
 let timer;
 function tick(){
  clearTimeout(timer);if(document.hidden||!stage.isConnected)return;
  const now=new Date();
  greeting.textContent='Workspace';
  hours.textContent=(now.getHours()%12||12)+':'+String(now.getMinutes()).padStart(2,'0');
  period.textContent=now.getHours()<12?'AM':'PM';date.textContent=calendar.format(now);clock.dateTime=now.toISOString();
  timer=setTimeout(tick,60010-now.getSeconds()*1000-now.getMilliseconds());
 }
 const greeting=make('div','studio-greeting');
 const stamp=make('div','studio-stamp');stamp.append(date,clock);
 launch.replaceChildren(stamp,greeting,ask);stage.replaceChildren(visual,launch,counts);
 const title=home.querySelector('.rw-command h2');if(title)title.textContent='Shortcuts';
 const nav=root.querySelector('.rw-nav');
 const compact=make('button','orbit-collapse','‹');compact.type='button';
 function resizeRail(value){root.classList.toggle('orbit-mini',value);compact.textContent=value?'›':'‹';compact.setAttribute('aria-expanded',String(!value));compact.setAttribute('aria-label',value?'Expand sidebar':'Collapse sidebar')}
 try{resizeRail(localStorage.getItem('rovor.rail.compact')==='yes')}catch{resizeRail(false)}
 compact.onclick=()=>{resizeRail(!root.classList.contains('orbit-mini'));try{localStorage.setItem('rovor.rail.compact',root.classList.contains('orbit-mini')?'yes':'no')}catch{}};
 if(nav)nav.before(compact);
 root.classList.add('orbit-ui');document.addEventListener('visibilitychange',tick);tick();
}
