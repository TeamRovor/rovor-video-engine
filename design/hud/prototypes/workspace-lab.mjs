import {mountAtlas,PROVIDERS,deriveAtlas,showCount} from '../../../dashboard/command-center/native-v8-9/mission-atlas.mjs';
const $=id=>document.getElementById(id);
const sample=[26,11,0,7,14,23,3,1,9]; // synthetic QA fixture, deliberately zero in one slot
function report(mode){
 const t=Date.now()-(mode==='Stale'?120000:500);
 return {observed_at:t,coverage:mode==='Partial'?'partial':'complete',
  providers:PROVIDERS.map((p,i)=>({id:p.id,configured:i!==2,attempts:sample[i],successes:Math.max(0,sample[i]-Math.min(sample[i],i%3))}))};
}
const atlas=mountAtlas($('atlas'),{inspector:$('inspector'),
 onSelect(){if(matchMedia('(max-width:620px)').matches)$('inspector').scrollIntoView({block:'start'});},
 onInspect(id){setVariant('studio');atlas.select(id);$('inspector').scrollIntoView({block:'nearest'});}});
function update(){
 const data=report($('fixture-state').value);const result=deriveAtlas(data);
 atlas.update(data);
 $('metric-calls').textContent=showCount(result.attempts);
 $('metric-other').textContent=result.attempts===null?'—':showCount(result.attempts-result.successes);
 $('metric-success').textContent=showCount(result.successes);
}
const variants={mission:['Operations','OPERATIONS / OVERVIEW','What needs your attention? Start with a goal, then inspect the actual activity.'],atlas:['AI network','OPERATIONS / NETWORK','Understand where work flows. Select a provider to inspect the evidence.'],studio:['Providers','OPERATIONS / PROVIDERS','Inspect exact provider activity with a stable, searchable-workspace layout.']};
function setVariant(v){
 if(!variants[v])return;
 document.body.dataset.variant=v;const [title,context,sub]=variants[v];
 $('page-title').textContent=title;$('location-label').textContent=title;$('context-label').textContent=context;$('page-subtitle').textContent=sub;
 document.querySelectorAll('[data-variant]').forEach(b=>{if(b.tagName==='BUTTON')b.setAttribute('aria-pressed',String(b.dataset.variant===v));});
 document.querySelectorAll('[data-nav]').forEach(b=>{b.classList.toggle('selected',b.dataset.nav===v);b.setAttribute('aria-current',b.dataset.nav===v?'page':'false');});
}
let returnFocus=null;
function dialog(title,text){
 returnFocus=document.activeElement;$('dialog-title').textContent=title;$('dialog-text').textContent=text;$('lab-dialog').hidden=false;$('dialog-close').focus();
}
function closeDialog(){$('lab-dialog').hidden=true;returnFocus?.focus();returnFocus=null;}
$('dialog-close').onclick=closeDialog;
$('lab-dialog').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeDialog();}else if(e.key==='Tab'){e.preventDefault();$('dialog-close').focus();}});
$('fixture-state').onchange=update;
document.querySelectorAll('button[data-variant]').forEach(b=>b.onclick=()=>setVariant(b.dataset.variant));
document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{const v=b.dataset.nav;if(variants[v])setVariant(v);else dialog(v==='work'?'Review and workforce':'System evidence','Prototype navigation only. Existing authenticated control and review screens will be used in the real HUD. No request or job is executed from this lab.');});
const ask=()=>dialog('Ask ROVOR','Prototype action: the production adapter must open the existing authenticated model browser and composer. No provider prompt is sent.');
$('ask').onclick=ask;$('mission-ask').onclick=ask;
$('mission-review').onclick=()=>dialog('Review-ready report','Synthetic fixture: the real action must open the existing authenticated review inbox. No decision is recorded.');
$('mission-stop').onclick=()=>dialog('Workforce STOP','Synthetic fixture state: only a confirmed backend STOP acknowledgement may change the real system.');
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();ask();}});
update();setVariant('atlas');
