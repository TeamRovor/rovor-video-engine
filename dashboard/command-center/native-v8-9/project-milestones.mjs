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
