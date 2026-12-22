/** Native private operator workspace. No secondary scheduler, inference trigger,
 *  credentials, arbitrary destinations, or simulated status. Existing private
 *  actions and validated authenticated readbacks are injected by the host. */
import {mountAtlas,deriveHostedAtlas,showCount} from './mission-atlas.mjs';
const providerLink=id=>'/usage?view=cloud#provider-'+(id==='cloudflare'?'cloudflare-ai':id);
const numeric=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9;
export function workforceEvidence(doc,now=Date.now()){
 const a=doc?.admission;
 if(doc?.source!=='existing_cloudflare_hud_gemini_workforce'||doc.mac_required!==false||
    typeof doc.enabled!=='boolean'||a?.source!=='read_only_private_D1'||!Number.isSafeInteger(a.observed_at)||
    Math.abs(now-a.observed_at)>300000||
    ![a.queued_jobs,a.running_or_uncertain,a.pending_reviews].every(numeric))return null;
 return {enabled:doc.enabled,observedAt:a.observed_at,queued:a.queued_jobs,running:a.running_or_uncertain,reviews:a.pending_reviews};
}
export function engineeringEvidence(state){
 if(state?.mode!=='verified'||!Array.isArray(state.tasks)||typeof state.sha!=='string'||!/^[a-f0-9]{7,64}$/i.test(state.sha))return null;
 const counts={active:0,blocked:0,ready:0,done:0};
 for(const t of state.tasks)if(Object.hasOwn(counts,t?.status))counts[t.status]++;
 return {counts,sha:state.sha.slice(0,8)};
}

const navItems=[
 ['overview','Overview','M3 10 12 3l9 7v10h-6v-6H9v6H3z'],
 ['network','AI network','M12 5v14M5 12h14M8 8l8 8M16 8l-8 8'],
 ['work','Workforce','M4 7h16v13H4zM8 7V4h8v3M9 12l2 2 4-4'],
 ['activity','Activity','M3 12h4l3-7 4 14 3-7h4'],
 ['system','System','M4 7h16M4 12h16M4 17h16M8 4v6m7-1v6m-5-1v6']
];
function make(doc,tag,cls='',text=''){
 const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;
}
function icon(doc,path){
 const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const p=doc.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);return svg;
}
function linked(doc,label,href,cls='rw-button'){
 const a=make(doc,'a',cls,label);a.href=href;return a;
}
function button(doc,label,fn,cls='rw-button'){
 const b=make(doc,'button',cls,label);b.type='button';b.addEventListener('click',fn);return b;
}
function group(doc,kicker,title,description){
 const section=make(doc,'section','rw-card');section.append(make(doc,'p','rw-kicker',kicker),make(doc,'h2','',title));
 if(description)section.append(make(doc,'p','rw-muted',description));return section;
}
function metric(doc,label){
 const root=make(doc,'div','rw-metric'),value=make(doc,'strong','','—');
 root.append(make(doc,'span','',label),value);return {root,value};
}
function time(value){return new Date(value).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}

/** Only approved host controls can be supplied. Mount does GET readbacks on
 *  visible pages, with one bounded per-source read and no automatic gateway
 *  wake. Destroy cancels polls and pending requests. */
export function mountOperatorWorkspace(host,{readHostedUsage,readWorkforce,openAsk,openNative,getEngineering,now=()=>Date.now(),
  intervalMs=60000}={}){
 if(!host?.ownerDocument||![readHostedUsage,readWorkforce,openAsk,openNative,getEngineering].every(fn=>typeof fn==='function'))
  throw Error('workspace requires authenticated host adapters');
 const doc=host.ownerDocument,win=doc.defaultView;
 const root=make(doc,'div','rw');root.dataset.rwView='network';
 const sidebar=make(doc,'aside','rw-sidebar'),brand=make(doc,'div','rw-brand');
 brand.append(make(doc,'span','rw-mark','R'),make(doc,'div','rw-brand-text','ROVOR DIGITAL'));brand.lastChild.append(make(doc,'small','','Intelligence workspace'));
 const nav=make(doc,'nav','rw-nav');nav.setAttribute('aria-label','Workspace navigation');
 const navButtons=new Map(),views=new Map();
 const sidebarFoot=make(doc,'div','rw-sidebar-foot');
 sidebarFoot.append(make(doc,'i','rw-dot'),make(doc,'span','','Private cloud workspace'));
 sidebar.append(brand,nav,sidebarFoot);
 const main=make(doc,'main','rw-main');main.id='rw-main';
 const toolbar=make(doc,'header','rw-toolbar'),breadcrumb=make(doc,'div','rw-breadcrumb','ROVOR / '),place=make(doc,'strong','','Overview');breadcrumb.append(place);
 const ask=button(doc,'Ask ROVOR',()=>openAsk(),'rw-ask');ask.prepend(icon(doc,'M12 2 14.5 9.5 22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z'));
 const statusWrap=make(doc,'div','rw-toolbar-status'),status=make(doc,'span','','Cloud readings pending');status.setAttribute('role','status');
 const reviewBadge=linked(doc,'Review / STOP','/workforce-review.html','rw-review-mini');reviewBadge.hidden=true;statusWrap.append(status,reviewBadge);
 toolbar.append(breadcrumb,statusWrap,ask);main.append(toolbar);
 const content=make(doc,'div','rw-content');
 const titles={overview:['Overview','Direct the AI workforce and find what needs your attention.'],
  network:['AI network','Inspect recorded hosted model activity and provider-reported allowance.'],
  work:['Workforce','Review actual private job state. Repository claims are separate.'],
  activity:['Activity','Read the source-verified changes and recorded workforce outputs.'],
  system:['System','Inspect existing gateway controls and system evidence.']};
 const hero=make(doc,'header','rw-heading'),h1=make(doc,'h1','','Overview'),sub=make(doc,'p','rw-muted',titles.overview[1]);
 hero.append(make(doc,'p','rw-kicker','ROVOR / INTELLIGENCE OS'),h1,sub);content.append(hero);
 for(const [id,label,path] of navItems){
  const b=button(doc,label,()=>navigate(id),'rw-nav-button');b.prepend(icon(doc,path));nav.append(b);navButtons.set(id,b);
  const view=make(doc,'section','rw-view');view.dataset.viewSection=id;view.hidden=id!=='overview';views.set(id,view);content.append(view);
 }
 main.append(content);root.append(sidebar,main);host.replaceChildren(root);
 const overview=views.get('overview');
 const mission=make(doc,'div','rw-mission');
 const command=group(doc,'COMMAND','Ask your models','Choose an available model and send a request when ready.');
 command.classList.add('rw-command');const askMain=button(doc,'Open chat →',()=>openAsk(),'rw-button rw-primary');
 const commandActions=make(doc,'div','rw-actions');commandActions.append(askMain,linked(doc,'OmniRoute →','/api/hud/owner/omniroute','rw-button'));command.append(commandActions);
 const attention=group(doc,'WORKFORCE','Needs attention');const overviewLedger=make(doc,'div','rw-ledger');
 const overviewReview=linked(doc,'Review work / STOP →','/workforce-review.html','rw-button');
 attention.append(overviewLedger,overviewReview);mission.append(command,attention);overview.append(mission);
 const usageCard=group(doc,'HOSTED USAGE','Model activity','Connection checks excluded. Retained calls are not remaining free quota or confirmed job execution.');
 const totals=make(doc,'div','rw-metrics'),calls=metric(doc,'Logged calls'),ok=metric(doc,'Logged successes'),coverage=metric(doc,'Reported providers');
 totals.append(calls.root,ok.root,coverage.root);usageCard.append(totals);
 const usageMeta=make(doc,'p','rw-source','No saved cloud reading yet.');
 const usageActions=make(doc,'div','rw-actions');
 usageActions.append(button(doc,'Inspect AI network →',()=>navigate('network')),linked(doc,'Cloud usage & refresh','/usage?view=cloud'));
 usageCard.append(usageMeta,usageActions);overview.prepend(usageCard);
 const engineering=group(doc,'ENGINEERING','Project queue','GitHub work records do not attest that an AI employee is running.');
 const engineeringRows=make(doc,'div','rw-metrics'),engKeys=[['ready','Ready'],['active','Claimed'],['blocked','Blocked'],['done','Done']];
 const engMetrics=engKeys.map(([key,label])=>[key,metric(doc,label)]);
 for(const [,m] of engMetrics)engineeringRows.append(m.root);
 engineering.append(engineeringRows,button(doc,'Open engineering tasks →',()=>openNative('tasks')));overview.append(engineering);
 const network=views.get('network'),atlasLayout=make(doc,'div','rw-atlas-layout'),atlasRoot=make(doc,'section','rw-card rw-atlas'),inspector=make(doc,'aside','rw-card rw-inspector');
 const networkSummary=make(doc,'div','rw-net-summary'),networkCalls=metric(doc,'Logged calls'),networkSuccess=metric(doc,'Logged successes'),networkCoverage=metric(doc,'Reported providers');
 networkSummary.append(networkCalls.root,networkSuccess.root,networkCoverage.root);
 const atlas=mountAtlas(atlasRoot,{inspector,onSelect(){if(win?.matchMedia('(max-width:620px)').matches)inspector.scrollIntoView({block:'start'});},
  onInspect(id){win.location.assign(providerLink(id));},now});
 const modes=make(doc,'div','rw-atlas-modes');modes.setAttribute('role','group');modes.setAttribute('aria-label','Provider view');
 const modeMap=button(doc,'Network',()=>setMode('map'),'rw-mode'),modeList=button(doc,'List',()=>setMode('list'),'rw-mode');
 modes.append(modeMap,modeList);function setMode(mode){atlasRoot.dataset.mode=mode;modeMap.setAttribute('aria-pressed',String(mode==='map'));modeList.setAttribute('aria-pressed',String(mode==='list'));}
 setMode(win?.matchMedia('(max-width:350px)').matches?'list':'map');atlasRoot.prepend(modes);
 atlasLayout.append(atlasRoot,inspector);network.append(networkSummary,atlasLayout);const networkActions=make(doc,'div','rw-actions');networkActions.append(linked(doc,'Full hosted usage & refresh →','/usage?view=cloud'),button(doc,'Search hosted model catalog →',()=>atlas.openModels()),linked(doc,'Manage hosted OmniRoute →','/api/hud/owner/omniroute'),button(doc,'Additional model reports',()=>openNative('workload')),button(doc,'Ask a model →',()=>openAsk(),'rw-button rw-primary'));network.append(networkActions);
 const work=views.get('work'),workCard=group(doc,'LIVE PRIVATE LEDGER','Job status'),workLedger=make(doc,'div','rw-ledger');
 workCard.append(workLedger,linked(doc,'Review outputs / STOP →','/workforce-review.html','rw-button rw-primary'));
 const taskCard=group(doc,'ENGINEERING','Repository task queue','Find the next verified source task without confusing claims with execution.');
 taskCard.append(button(doc,'Open task queue →',()=>openNative('tasks')),button(doc,'Search commands →',()=>openNative('command')));
 work.append(workCard,taskCard);
 const activity=views.get('activity'),activityCard=group(doc,'SOURCE EVIDENCE','Engineering activity','View the existing GitHub-backed revision history and task updates.');
 activityCard.append(button(doc,'Open recent activity →',()=>openNative('activity')),button(doc,'Repository revisions →',()=>openNative('github')),linked(doc,'Review completed workforce outputs','/workforce-review.html'));
 activity.append(activityCard);
 const system=views.get('system'),systemCard=group(doc,'INFRASTRUCTURE','Private cloud controls','The hosted gateway uses a protected owner session. Viewer access does not authorize job or credential changes.');
 systemCard.append(linked(doc,'OmniRoute management →','/api/hud/owner/omniroute'),linked(doc,'Provider usage & limits →','/usage?view=cloud'),button(doc,'System diagnostics →',()=>openNative('systems')),button(doc,'Repository API capacity →',()=>openNative('quota')),button(doc,'Legacy display settings →',()=>openNative('settings')),linked(doc,'Switch to classic layout','/?layout=classic'));
 system.append(systemCard);
 let current='network',pending=null,destroyed=false;
 function navigate(id){
  if(!views.has(id))return;
  current=id;root.dataset.rwView=id;for(const [name,section] of views)section.hidden=name!==id;
  for(const [name,b] of navButtons){b.setAttribute('aria-current',name===id?'page':'false');b.classList.toggle('selected',name===id);}
  place.textContent=titles[id][0];h1.textContent=titles[id][0];sub.textContent=titles[id][1];
  if(main.scrollTop>0)main.scrollTo({top:0,behavior:'auto'});
 }
 function renderLedger(box,model){
  box.replaceChildren();
  const live=make(doc,'p','rw-ledger-state',model?model.enabled?'Dispatch enabled · provider checks apply':'STOP active · no new claims':'Workforce status unavailable');
  live.dataset.state=model?model.enabled?'enabled':'stopped':'unknown';box.append(live);
  const values=make(doc,'div','rw-metrics');
  for(const [key,label] of [['queued','Queued'],['running','In flight*'],['reviews','Review']]){
   const m=metric(doc,label);m.value.textContent=showCount(model?.[key]??null);values.append(m.root);
  }
  box.append(values,make(doc,'p','rw-source',model?'D1 readback · '+time(model.observedAt)+' · *includes uncertain jobs.':'No inferred job counts.'));
 }
 function renderEngineering(){
  let e=null;try{e=engineeringEvidence(getEngineering());}catch{}
  for(const [key,m] of engMetrics)m.value.textContent=showCount(e?.counts[key]??null);
 }
 function updateUsage(report){
  atlas.update(report);const m=deriveHostedAtlas(report,now());
  calls.value.textContent=showCount(m.attempts);ok.value.textContent=showCount(m.successes);
  coverage.value.textContent=m.observedAt?m.reported+'/9':'—';networkCalls.value.textContent=calls.value.textContent;networkSuccess.value.textContent=ok.value.textContent;networkCoverage.value.textContent=coverage.value.textContent;
  usageMeta.textContent=m.observedAt?(m.fresh?'Hosted log · ':'Saved hosted log · dated · ')+time(m.observedAt)+' · '+m.coverage+' coverage':'No hosted reading. Open Cloud usage to refresh as owner.';
  status.textContent=m.observedAt?(m.fresh?'Cloud reading':'Saved cloud reading')+' · '+m.reported+'/9':'Cloud usage unknown';
 }
 async function refresh(){
  if(destroyed||pending||doc.hidden)return;
  pending=new AbortController();const signal=pending.signal;
  const timer=win.setTimeout(()=>pending?.abort(),10000);
  try{
   const [u,w]=await Promise.allSettled([Promise.resolve().then(()=>readHostedUsage(signal)),Promise.resolve().then(()=>readWorkforce(signal))]);
   if(destroyed)return;
   updateUsage(u.status==='fulfilled'?u.value:null);
   const ledger=w.status==='fulfilled'?workforceEvidence(w.value,now()):null;
   renderLedger(overviewLedger,ledger);renderLedger(workLedger,ledger);renderEngineering();reviewBadge.hidden=!ledger;reviewBadge.textContent=ledger?ledger.reviews+' review'+(ledger.reviews===1?'':'s')+' · '+(ledger.enabled?'Enabled':'STOP'):'';
  }finally{win.clearTimeout(timer);pending=null;}
 }
 renderLedger(overviewLedger,null);renderLedger(workLedger,null);renderEngineering();updateUsage(null);navigate('network');
 const visible=()=>{if(!doc.hidden)void refresh();};
 doc.addEventListener('visibilitychange',visible);
 const poll=win.setInterval(()=>void refresh(),intervalMs);void refresh();
 return {navigate,refresh,updateUsage,getView:()=>current,destroy(){
   destroyed=true;pending?.abort();win.clearInterval(poll);doc.removeEventListener('visibilitychange',visible);root.remove();
 }};
}
