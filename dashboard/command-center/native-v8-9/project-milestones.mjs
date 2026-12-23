// Local calendar-day planning, persisted only by existing project Save.
export function validMilestoneDate(value){
 if(typeof value!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(value))return false;
 const at=Date.parse(value+'T00:00:00Z');return Number.isFinite(at)&&new Date(at).toISOString().slice(0,10)===value;
}
export function milestoneTiming(value,done,now=Date.now()){
 if(!validMilestoneDate(value)||!Number.isFinite(now))return '';
 if(done)return 'Completed';
 const d=new Date(now),today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 const delta=Math.round((Date.parse(value+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
 return delta<0?Math.abs(delta)+' day'+(delta===-1?'':'s')+' overdue':delta===0?'Due today':delta===1?'Due tomorrow':'Due in '+delta+' days';
}
export function mountProjectMilestones({doc,make,button,now,dirty}){
 const box=make(doc,'div','rw-project-milestones'),list=make(doc,'div','rw-project-milestone-list');
 const add=button(doc,'Add milestone',()=>{append('',false);dirty();});
 box.append(make(doc,'h3','','Milestones'),make(doc,'p','rw-source','Optional due dates are calendar days in your current device time zone. No automatic dispatch or reminder.'),list,add);
 function append(title,done,date){
  if(list.children.length>=8)return;
  const row=make(doc,'div','rw-project-milestone'),check=make(doc,'input');check.type='checkbox';check.checked=done;check.setAttribute('aria-label','Milestone done');
  const name=make(doc,'input','rw-project-input');name.type='text';name.value=title;name.required=true;name.maxLength=180;name.setAttribute('aria-label','Milestone name');
  const remove=button(doc,'Remove',()=>{row.remove();add.disabled=false;dirty();});
  const label=make(doc,'label','rw-project-field','Due date (optional)'),due=make(doc,'input','rw-project-input'),status=make(doc,'small','rw-source');
  label.style.gridColumn='2/-1';due.type='date';due.min='2000-01-01';due.max='2099-12-31';due.value=validMilestoneDate(date)?date:'';due.setAttribute('aria-label','Milestone due date');
  status.setAttribute('role','status');status.style.gridColumn='2/-1';
  const update=()=>{status.textContent=milestoneTiming(due.value,check.checked,now());status.hidden=!status.textContent;};
  due.addEventListener('input',update);check.addEventListener('change',update);label.append(due);
  row.append(check,name,remove,label,status);list.append(row);add.disabled=list.children.length>=8;update();
 }
 function load(milestones){list.replaceChildren();add.disabled=false;for(const m of milestones)append(m.title,m.done,m.due_date);}
 function read(){return [...list.children].map(row=>{
  const due=row.querySelector('input[type=date]').value;
  return {title:row.querySelector('input[type=text]').value.trim(),done:row.querySelector('input[type=checkbox]').checked,...(due?{due_date:due}:{})};
 });}
 return {box,list,add,load,read};
}

// No inferred dates: validate the exact latest revision identities from the
// owner's list before showing the next eight open saved milestones.
export function projectAgenda(data){
 const a=data?.deadline_agenda,projects=data?.items;
 if(!Array.isArray(projects)||!a||!Number.isSafeInteger(a.total)||a.total<0||a.total>800||a.total>projects.reduce((n,p)=>n+(p.stage==='closed'?0:p.milestones_total-p.milestones_done),0)||
    !Array.isArray(a.items)||a.items.length!==Math.min(8,a.total))return null;
 const byId=new Map(projects.map(p=>[p.id,p])),seen=new Set();let prev=null;
 for(const r of a.items){
  const p=byId.get(r?.project_id),key=r?.project_id+':'+r?.index;
  if(!p||p.stage==='closed'||r.revision!==p.revision||!Number.isSafeInteger(r.index)||r.index<0||r.index>=p.milestones_total||
     !validMilestoneDate(r.due_date)||typeof r.title!=='string'||!r.title.trim()||r.title.length>180||seen.has(key)||
     Object.keys(r).sort().join(',')!=='due_date,index,project_id,revision,title'||
     (prev&&(prev.due_date>r.due_date||(prev.due_date===r.due_date&&(prev.project_id>r.project_id||(prev.project_id===r.project_id&&prev.index>=r.index))))))return null;
  seen.add(key);prev=r;
 }
 return {total:a.total,items:a.items.map(r=>({...r,project:byId.get(r.project_id).title}))};
}
export function mountProjectAgenda({doc,make,button,now,openProject}){
 const box=make(doc,'section','rw-project-agenda'),heading=make(doc,'h3','','Upcoming deadlines'),rows=make(doc,'div','rw-project-agenda-list'),summary=make(doc,'p','rw-source');
 rows.style.cssText='display:grid;gap:8px';box.append(heading,summary,rows);box.hidden=true;
 function clear(){box.hidden=true;rows.replaceChildren();summary.textContent='';}
 function load(data){
  clear();const agenda=projectAgenda(data);if(!agenda?.items.length)return;
  summary.textContent=(agenda.total>agenda.items.length?'Next '+agenda.items.length+' of ':'')+agenda.total+' open dated milestones · saved projects only';
  for(const r of agenda.items){
   const b=button(doc,'',()=>openProject(r.project_id),'rw-button rw-project-agenda-row'),label=make(doc,'span','rw-project-name');
   label.append(make(doc,'strong','',r.title),make(doc,'small','',r.project+' · '+r.due_date+' · '+milestoneTiming(r.due_date,false,now())));
   b.style.cssText='display:flex;justify-content:space-between;text-align:left;min-width:0';b.append(label,make(doc,'span','rw-project-chevron','›'));rows.append(b);
  }
  box.hidden=false;
 }
 return {box,load,clear};
}
