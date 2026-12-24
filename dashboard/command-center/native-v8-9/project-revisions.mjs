import {validMilestoneDate} from './project-milestones.mjs';
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const text=(v,max)=>typeof v==='string'&&v.length<=max;
export function projectRevisionSnapshot(x,p,revision){
 if(x?.source!=='private_d1_project_revision'||x.id!==p?.id||x.current_revision!==p?.revision||x.revision!==revision||revision>=p.revision||!Number.isSafeInteger(x.updated_at))return null;
 const r=x.plan;
 if(!r||Object.keys(r).sort().join(',')!=='milestones,next_action,objective,priority,stage,title'||
 !text(r.title,120)||!r.title.trim()||!text(r.objective,1200)||!r.objective.trim()||!text(r.next_action,400)||
 !['high','normal','low'].includes(r.priority)||!['draft','active','quality','review','closed'].includes(r.stage)||
 !Array.isArray(r.milestones)||r.milestones.length>8||!r.milestones.every(m=>m&&text(m.title,180)&&m.title.trim()&&typeof m.done==='boolean'&&(!Object.hasOwn(m,'due_date')||validMilestoneDate(m.due_date))))return null;
 return r;
}
export function mountProjectRevisions({doc,win,make,button,canStage,stagePlan}){
 const box=make(doc,'details','rw-project-revisions'),select=make(doc,'select','rw-project-input');select.setAttribute('aria-label','Earlier project revision');
 const notice=make(doc,'p','rw-source');notice.setAttribute('role','status');const preview=make(doc,'pre','rw-file-preview');preview.hidden=true;
 const inspect=button(doc,'Inspect earlier plan',()=>void read()),stage=button(doc,'Use earlier plan',()=>use(),'rw-button rw-primary');
 stage.disabled=true;box.hidden=true;box.append(make(doc,'summary','','Review earlier project plan'),make(doc,'p','rw-source','Restore plan text and milestones into the current editor. Your current saved revision, linked files, knowledge and jobs stay unchanged until you explicitly save a new revision.'),select,inspect,preview,stage,notice);
 let current=null,controller=null,loaded=null;
 function clear(){controller?.abort();controller=null;current=null;loaded=null;box.hidden=true;box.open=false;select.replaceChildren();preview.textContent='';preview.hidden=true;stage.disabled=true;notice.textContent='';}
 function load(p,history){
  clear();if(!p||!ID.test(p.id)||p.revision<2||!Array.isArray(history))return;
  const choices=history.filter(x=>Number.isSafeInteger(x.revision)&&x.revision>0&&x.revision<p.revision);
  if(!choices.length)return;current={id:p.id,revision:p.revision};box.hidden=false;inspect.disabled=false;
  for(const x of choices){const o=make(doc,'option','','Revision '+x.revision+' · '+new Date(x.updated_at).toLocaleString());o.value=String(x.revision);select.append(o);}
 }
 function reset(){controller?.abort();controller=null;loaded=null;stage.disabled=true;inspect.disabled=false;preview.hidden=true;preview.textContent='';notice.textContent='';}
 select.addEventListener('change',reset);
 async function read(){
  if(!current||inspect.disabled)return;reset();const selected=Number(select.value),p=current,c=new AbortController();controller=c;inspect.disabled=true;
  const timer=win.setTimeout(()=>c.abort(),10000);notice.textContent='Reading private saved plan…';
  try{
   const url='/api/hud/projects/revision?'+new URLSearchParams({id:p.id,revision:String(selected),current_revision:String(p.revision)});
   const result=await win.fetch(url,{credentials:'same-origin',cache:'no-store',signal:c.signal});
   if(result.status===401||result.status===403)throw Error('browser_access_required');
   if(!result.ok)throw Error('unconfirmed');const plan=projectRevisionSnapshot(await result.json(),p,selected);if(!plan)throw Error('invalid');
   if(controller!==c||current!==p)return;
   loaded={plan,revision:selected};preview.textContent=plan.title+'\n\nObjective: '+plan.objective+'\nNext action: '+(plan.next_action||'None')+'\nStage: '+plan.stage+' · Priority: '+plan.priority+'\n\n'+plan.milestones.map(m=>(m.done?'[Done] ':'[Open] ')+m.title+(m.due_date?' · Due '+m.due_date:'')).join('\n');
   preview.hidden=false;stage.disabled=false;notice.textContent='Read-only revision '+selected+'. No changes saved.';
  }catch(e){if(controller===c)notice.textContent=e.message==='browser_access_required'?'Use your existing HUD access key to continue.':'Earlier plan unavailable, or the current project changed. Reopen it.';}
  finally{win.clearTimeout(timer);if(controller===c){controller=null;inspect.disabled=false;}}
 }
 function use(){
  if(!loaded||!current||stage.disabled)return;
  if(!canStage(current)){notice.textContent='Save or discard unsaved edits, then reopen the earlier plan.';return;}
  stagePlan(loaded.plan);stage.disabled=true;notice.textContent='Earlier plan staged in the editor. Choose Save project to create a new revision; no changes saved yet.';
 }
 return {box,load,clear};
}

// Manual idea text is copied only after the owner chooses an action. A
// longer idea fits the existing private file library, not a truncated plan.
export function ideaProjectFields(entry){
 if(!entry||entry.source!=='ask_rovor'||entry.state!=='pending_review'||!ID.test(entry.id||'')||
    !Number.isFinite(Date.parse(entry.created_at))||typeof entry.text!=='string'||entry.text!==entry.text.trim()||entry.text.length<8||entry.text.length>1600||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(entry.text))return null;
 const title=entry.text.replace(/\s+/g,' ').slice(0,120).trim();
 return {text:entry.text,project:entry.text.length<=1200?{title,objective:entry.text}:null};
}
