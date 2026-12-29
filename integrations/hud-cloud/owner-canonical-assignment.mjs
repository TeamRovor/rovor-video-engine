// Native version of the existing protected hosted_once owner selection.
// No arbitrary prompt, credential sharing, paid call, or new execution path.
import {fetchCanonicalQueue} from '../ghost-cloud/approved-feed.mjs';
import {planOwnerSelectedJob} from '../ghost-cloud/owner-selected-job.mjs';
import {getRepoSource} from './repo-source.mjs';
import {intake,intakeOwnerBatch,validOwnerAssignmentProject,status as workforceStatus} from './approved-workforce.mjs';
import {bootstrapMode} from './hosted-bootstrap.mjs';
const SHA=/^[a-f0-9]{40}$/,HASH=/^[a-f0-9]{64}$/,ID=/^[a-z0-9][a-z0-9-]{0,149}$/,REV=/^v(?:[2-9]|[1-9][0-9]+)$/;
const ret=(status,body)=>({status,body});
const EMPLOYEES=new Set(['Walter','Mike','Jane','Jesse','Gale','Gus','Saul','Hank']);
const digest=async job=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([job.id,job.task_id,job.employee,job.kind,job.title,job.prompt,job.source_commit])))),v=>v.toString(16).padStart(2,'0')).join('');
// Cache resolved public immutable source for preview only. Never retain a
// cross-request fetch promise, owner readiness, selection or write authority.
let previewSource=null;
export async function readCanonicalPreviewSource(commit,send=fetch,clock=Date.now){
 const at=clock();
 if(previewSource?.commit===commit&&previewSource.send===send&&at>=previewSource.at&&at-previewSource.at<45000)
  return structuredClone(previewSource.documents);
 const documents=await fetchCanonicalQueue(commit,send);
 if(!Array.isArray(documents.tasks?.tasks)||!documents.routing?.tasks||typeof documents.routing.tasks!=='object'||Array.isArray(documents.routing.tasks))
  throw Error('canonical_queue_invalid');
 previewSource={commit,send,at:clock(),documents:structuredClone(documents)};
 return documents;
}
async function pinnedQueue(env,request,send,previewOnly=false){
 const source=await getRepoSource(env,request,'coordination/TASK-INTAKE.md');
 const commit=source.body?.commit;
 if(source.status!==200||source.body?.source!=='reviewed_github_checkout'||!SHA.test(commit||''))
  throw Error('reviewed_source_unavailable');
 const docs=await (previewOnly?readCanonicalPreviewSource(commit,send):fetchCanonicalQueue(commit,send));
 return {...docs,commit};
}
// Fresh D1 readiness evidence only. This is NOT inference eligibility.
export function projectAssignmentReadiness(s,now){
 const denied=(blocker,retry_at=null)=>({capacity:0,blocker,retry_at});
 if(!s||typeof s!=='object'||typeof s.enabled!=='boolean')return denied('unavailable');
 if(s.enabled===false)return denied('stopped');
 if(s.recurring_execution_authorized===false)return denied('authorization_required');
 if(s.standing_plan?.active===false)return denied('plan_inactive');
 if(s.hosted_presence?.contact_fresh===false)return denied('worker_contact_stale');
 const a=s.admission,r=s.start_readiness;
 if(s.recurring_execution_authorized!==true||s.standing_plan?.active!==true||s.hosted_presence?.contact_fresh!==true||
   ![r?.queue_clear,r?.attempt_slot_available,r?.review_slot_available].every(x=>typeof x==='boolean')||
   ![a?.pending_reviews,a?.pending_review_limit,a?.rolling_day_attempts,a?.rolling_day_limit].every(x=>Number.isSafeInteger(x)&&x>=0))
  return denied('unavailable');
 if(!r.queue_clear)return denied('queue_busy');
 // The live hosted ledger already moved to provider-governed work. Its
 // historical review target is not an execution cap; honor the actual
 // readiness flag, and retain the legacy limit on every other transport.
 const providerGoverned=s.execution_transport==='hosted_omniroute'&&a.provider_limited===true&&s.standing_plan.provider_limited===true;
 if(!r.review_slot_available||!providerGoverned&&a.pending_reviews>=a.pending_review_limit)return denied('review_limit');
 if(!r.attempt_slot_available||a.rolling_day_attempts>=a.rolling_day_limit){
  const at=a.earliest_rolling_slot_at;
  return denied('attempt_limit',Number.isSafeInteger(at)&&at>now?at:null);
 }
 const capacity=Math.max(0,Math.min(3,providerGoverned?3:a.pending_review_limit-a.pending_reviews,a.rolling_day_limit-a.rolling_day_attempts));
 return capacity>0?{capacity,blocker:null,retry_at:null}:denied('unavailable');
}
async function assignmentReadiness(env,now){
 if(!await bootstrapMode(env.DB))return {capacity:0,blocker:'hosted_unavailable',retry_at:null};
 const before=await workforceStatus(env.DB,now,true);
 return projectAssignmentReadiness(before.status===200?before.body:null,now);
}
async function capacity(env,now){return (await assignmentReadiness(env,now)).capacity;}
const readiness=async(env,now)=>(await capacity(env,now))>0;
async function preview(job,revision){
 return {task_id:job.task_id,revision,title:job.title,employee:job.employee,kind:job.kind,prompt:job.prompt,
  source_commit:job.source_commit,job_id:job.id,packet_sha256:await digest(job)};
}
export async function listOwnerCanonicalAssignments(env,request,now,send=fetch,employee=null){
 if(employee!==null&&!EMPLOYEES.has(employee))return ret(400,{error:'invalid_employee_filter'});
 const started=Date.now();
 try{
  const {tasks,routing,commit}=await pinnedQueue(env,request,send,true);
  if(!Array.isArray(tasks?.tasks))throw Error('canonical_queue_invalid');
  const candidates=[],planned=[];
  // Expose only reviewed public, currently unapproved v2+ packets compatible
  // with the exact existing cloud planner, never a raw task list or private data.
  for(const t of tasks.tasks.filter(t=>t?.status==='active'&&t.cloud_inference?.approved_for_cloud===false&&
    t.cloud_inference.data_class==='public_repository'&&REV.test(t.cloud_inference.revision||'')&&
    (employee===null||t.cloud_inference.employee===employee)).slice(0,20)){
   let job;try{job=await planOwnerSelectedJob(tasks,routing,commit,t.id,t.cloud_inference.revision);}catch{continue;}
   planned.push({job,revision:t.cloud_inference.revision});
  }
  // One bounded fresh D1 lookup instead of a network round-trip per candidate.
  // The preview source may be cached, but existing job identity never is.
  const ids=planned.map(x=>x.job.id);
  if(ids.length){
   const {results}=await env.DB.prepare('SELECT id FROM hud_cloud_workforce_jobs WHERE id IN ('+ids.map(()=>'?').join(',')+')').bind(...ids).all();
   if(!Array.isArray(results)||results.some(r=>!ids.includes(r?.id)))throw Error('assignment_job_readback_invalid');
   const existing=new Set(results.map(r=>r.id));
   for(const {job,revision} of planned){if(existing.has(job.id))continue;candidates.push(await preview(job,revision));if(candidates.length>=8)break;}
  }
  const state=await assignmentReadiness(env,now+Math.max(0,Date.now()-started));
  return ret(200,{source:'pinned_public_owner_assignments',source_commit:commit,ready:state.capacity>0,batch_limit:state.capacity,
   blocker:state.blocker,retry_at:state.retry_at,candidates,model_call_started:false,mac_required:false,...(employee!==null?{employee_filter:employee}:{})});
 }catch{return ret(503,{error:'canonical_assignment_readback_unavailable'});}
}
export async function queueOwnerCanonicalBatch(env,request,body,now,send=fetch){
 const started=Date.now(),withProject=Object.hasOwn(body||{},'project'),project=withProject?body.project:null;
 if(!body||Array.isArray(body)||Object.keys(body).sort().join(',')!==(withProject?'confirm,items,project,source_commit':'confirm,items,source_commit')||
   body.confirm!=='queue_selected_public_canonical_batch'||!SHA.test(body.source_commit||'')||(withProject&&!validOwnerAssignmentProject(project))||
   !Array.isArray(body.items)||body.items.length<2||body.items.length>3||
   body.items.some(x=>!x||Array.isArray(x)||Object.keys(x).sort().join(',')!=='packet_sha256,revision,task_id'||!ID.test(x.task_id||'')||!REV.test(x.revision||'')||!HASH.test(x.packet_sha256||''))||
   new Set(body.items.map(x=>x.task_id)).size!==body.items.length)return ret(400,{error:'explicit_canonical_batch_required'});
 try{
  if(await capacity(env,now)<body.items.length)return ret(409,{error:'hosted_batch_capacity_or_conflict'});
  const {tasks,routing,commit}=await pinnedQueue(env,request,send);
  if(commit!==body.source_commit)return ret(409,{error:'canonical_assignment_source_changed'});
  const packets=[];
  for(const item of body.items){
   let job;try{job=await planOwnerSelectedJob(tasks,routing,commit,item.task_id,item.revision);}catch{return ret(409,{error:'canonical_assignment_candidate_changed'});}
   if(await digest(job)!==item.packet_sha256)return ret(409,{error:'canonical_assignment_candidate_changed'});
   packets.push({job,revision:item.revision,packet_sha256:item.packet_sha256});
  }
  return intakeOwnerBatch(env.DB,packets,now+Math.max(0,Date.now()-started),project);
 }catch{return ret(503,{error:'canonical_assignment_intake_unavailable'});}
}
export async function queueOwnerCanonicalAssignment(env,request,body,now,send=fetch){
 if(body?.confirm==='queue_selected_public_canonical_batch')return queueOwnerCanonicalBatch(env,request,body,now,send);
 const started=Date.now();
 const withProject=Object.hasOwn(body||{},'project'),project=withProject?body.project:null;
 if(!body||Array.isArray(body)||Object.keys(body).sort().join(',')!==(withProject?'confirm,packet_sha256,project,revision,source_commit,task_id':'confirm,packet_sha256,revision,source_commit,task_id')||
    (withProject&&!validOwnerAssignmentProject(project))||
    body.confirm!=='queue_one_public_canonical_assignment'||!ID.test(body.task_id||'')||!REV.test(body.revision||'')||
    !SHA.test(body.source_commit||'')||!HASH.test(body.packet_sha256||''))
  return ret(400,{error:'explicit_canonical_selection_required'});
 try{
  if(!await readiness(env,now))return ret(409,{error:'hosted_queue_or_capacity_unavailable'});
  const {tasks,routing,commit}=await pinnedQueue(env,request,send);
  if(commit!==body.source_commit)return ret(409,{error:'canonical_assignment_source_changed'});
  let job;try{job=await planOwnerSelectedJob(tasks,routing,commit,body.task_id,body.revision);}
  catch{return ret(409,{error:'canonical_assignment_candidate_changed'});}
  if(await digest(job)!==body.packet_sha256)return ret(409,{error:'canonical_assignment_candidate_changed'});
  if(await env.DB.prepare('SELECT id FROM hud_cloud_workforce_jobs WHERE id=?').bind(job.id).first())
   return ret(409,{error:'existing_immutable_assignment'});
  // Same immutable job identity as hosted_once. The atomic intake also
  // rechecks STOP, queue, worker contact, authorization and attempt/review caps.
  return intake(env.DB,{approval:'trusted_canonical_owner_approval_v1',job,revision:body.revision},now+Math.max(0,Date.now()-started),body.packet_sha256,project);
 }catch{return ret(503,{error:'canonical_assignment_intake_unavailable'});}
}
