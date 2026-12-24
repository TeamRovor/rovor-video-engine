// Queue intake is not a provider eligibility claim. Expose the actual
// bounded owner-readiness gate; do not infer provider quota or progress.
const BLOCKERS=Object.freeze({
 unavailable:'Queue readiness could not be verified. Refresh before assigning.',
 hosted_unavailable:'Hosted queue is unavailable. Check cloud runtime in Workforce.',
 stopped:'STOP is active. Resume workforce before queueing.',
 authorization_required:'Recurring workforce authorization is missing. Review the existing workforce controls.',
 plan_inactive:'The standing workforce plan is inactive or expired.',
 worker_contact_stale:'No fresh hosted-worker contact. Check runtime in Workforce.',
 queue_busy:'A queued or active assignment must finish or be resolved first.',
 review_limit:'Review the saved employee results before queueing more.',
 attempt_limit:'Daily rolling attempt cap reached.'
});
export function assignmentReadinessMessage(x){
 const base=(Object.hasOwn(BLOCKERS,x?.blocker)?BLOCKERS[x.blocker]:null)||'You can inspect these tasks; dispatch capacity or STOP currently prevents queueing.';
 return base+(x?.blocker==='attempt_limit'&&Number.isSafeInteger(x.retryAt)?' Earliest recorded slot: '+new Date(x.retryAt).toLocaleString()+'.':'');
}
export async function canonicalAssignmentEvidence(data,digest){
 if(data?.source!=='pinned_public_owner_assignments'||data.mac_required!==false||data.model_call_started!==false||
  !/^[a-f0-9]{40}$/.test(data.source_commit||'')||typeof data.ready!=='boolean'||!Array.isArray(data.candidates)||data.candidates.length>8)return null;
 const seen=new Set(),items=[];
 for(const x of data.candidates){
  if(!x||typeof x.title!=='string'||!x.title.trim()||x.title.length>200||
   typeof x.employee!=='string'||!x.employee.trim()||x.employee.length>50||typeof x.kind!=='string'||!x.kind||x.kind.length>60||
   typeof x.prompt!=='string'||!x.prompt.trim()||x.prompt.length>4000||x.source_commit!==data.source_commit||
   !/^[a-z0-9][a-z0-9-]{0,149}$/.test(x.task_id||'')||!/^v(?:[2-9]|[1-9][0-9]+)$/.test(x.revision||'')||
   !/^gc-[a-f0-9]{48}$/.test(x.job_id||'')||seen.has(x.job_id)||!/^[a-f0-9]{64}$/.test(x.packet_sha256||'')||
   await digest(JSON.stringify([x.job_id,x.task_id,x.employee,x.kind,x.title,x.prompt,x.source_commit]))!==x.packet_sha256)return null;
  seen.add(x.job_id);items.push({job_id:x.job_id,task_id:x.task_id,employee:x.employee,kind:x.kind,title:x.title,prompt:x.prompt,source_commit:x.source_commit,revision:x.revision,packet_sha256:x.packet_sha256});
 }
 const batchLimit=Object.hasOwn(data,'batch_limit')?data.batch_limit:data.ready?1:0;
 if(!Number.isSafeInteger(batchLimit)||batchLimit<0||batchLimit>3||data.ready!==(batchLimit>0))return null;
 const hasBlocker=Object.hasOwn(data,'blocker')||Object.hasOwn(data,'retry_at');
 if(hasBlocker&&((data.ready?data.blocker!==null:!Object.hasOwn(BLOCKERS,data.blocker))||
    (data.retry_at!==null&&(!Number.isSafeInteger(data.retry_at)||data.retry_at<=0||data.blocker!=='attempt_limit'))))return null;
 return {ready:data.ready,sourceCommit:data.source_commit,items,batchLimit,...(hasBlocker?{blocker:data.blocker,retryAt:data.retry_at}:{})};
}


// A preview can open the same exact packet, never carry approval or select an
// updated packet silently. The chooser independently reads the current source.
export function matchingAssignmentPreview(items,expected){
 if(!Array.isArray(items)||!expected||!/^gc-[a-f0-9]{48}$/.test(expected.job_id||'')||!/^[a-f0-9]{64}$/.test(expected.packet_sha256||''))return null;
 return items.find(x=>['job_id','task_id','revision','source_commit','packet_sha256'].every(k=>x[k]===expected[k]))||null;
}
export function assignmentPreviewReadinessKey(ledger){
 if(!ledger)return 'unknown';
 return JSON.stringify([ledger.enabled,ledger.recurring,ledger.contact,ledger.queued,ledger.running,ledger.reviews,ledger.reviewLimit,
  ledger.attempts?.used,ledger.attempts?.limit,ledger.attempts?.nextAt,ledger.readiness?.queue_clear,ledger.readiness?.attempt_slot_available,ledger.readiness?.review_slot_available]);
}
export function mountAssignmentPreview({doc,win,make,button,group,read,digest,open,now,isActive,isDestroyed}){
 const root=group(doc,'OWNER DECISION','Assignments awaiting approval','Reviewed public tasks available to inspect. Nothing is queued until you approve the exact instructions.');
 root.classList.add('rw-assignment-preview');root.hidden=typeof read!=='function';
 const status=make(doc,'p','rw-source'),list=make(doc,'div','rw-tool-list');
 status.setAttribute('role','status');
 const reload=button(doc,'Refresh choices',()=>void load(),'rw-button'),
 all=button(doc,'Review all tasks',()=>open(null),'rw-button rw-primary');all.hidden=true;
 const actions=make(doc,'div','rw-actions');actions.append(reload,all);root.append(status,list,actions);
 let ctl=null;
 function clear(){
  ctl?.abort();ctl=null;reload.disabled=false;list.replaceChildren();all.hidden=true;
  status.textContent='Open Workforce to read current task choices.';
 }
 function paint(value){
  list.replaceChildren();all.hidden=!value||value.items.length<=3;
  if(!value){status.textContent='Current reviewed assignments could not be verified. No tasks were queued.';return;}
  const n=value.items.length,checked=new Date(now()).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  status.textContent=(n?n+' reviewed public task'+(n===1?'':'s'):'No new reviewed public tasks')+' · Read '+checked+' · '+
    (value.ready?'Can queue up to '+value.batchLimit+' · free routes checked before execution':assignmentReadinessMessage(value));
  for(const item of value.items.slice(0,3)){
   const row=button(doc,'',()=>open(item),'rw-project-row');row.dataset.assignmentPreview='true';
   const name=make(doc,'span','rw-project-name');name.append(make(doc,'strong','',item.title),make(doc,'small','',item.employee+' · '+item.kind));
   row.append(name,make(doc,'span','rw-project-stage','Review'),make(doc,'span','rw-project-chevron','›'));list.append(row);
  }
 }
 async function load(){
  if(typeof read!=='function'||!isActive()||isDestroyed()||ctl)return;
  const control=new AbortController();ctl=control;reload.disabled=true;list.replaceChildren();all.hidden=true;
  status.textContent='Reading current reviewed assignments…';
  const timeout=win.setTimeout(()=>control.abort(),12000);
  try{
   const verified=await canonicalAssignmentEvidence(await read(control.signal),digest);
   if(ctl===control&&!isDestroyed()&&isActive())paint(verified);
  }catch(err){
   if(ctl===control&&!isDestroyed()&&isActive()){
    paint(null);if(err?.message==='owner_access_required')status.textContent='Existing owner access is required to read reviewed assignments.';
   }
  }finally{win.clearTimeout(timeout);if(ctl===control){ctl=null;reload.disabled=false;}}
 }
 clear();return {root,load,clear};
}

export function buildAssignmentDialog({doc,make,button,linked,root,closeAssignment,submitAssignment,addReviewedTask,submitAssignmentBatch,loadAssignments,ownerLink,mountChat,navigate,openAsk,customize,loginUnavailable}){
 const assignDialog=make(doc,'dialog','rw-assign-dialog');assignDialog.setAttribute('aria-label','Assign a task');
 const assignHead=make(doc,'div','rw-assign-head'),assignTitle=make(doc,'h2','','Assign a task'),assignClose=button(doc,'Close',()=>closeAssignment(),'rw-button');
 assignHead.append(assignTitle,assignClose);
 const assignIntro=make(doc,'p','rw-muted','Choose a reviewed public task, inspect its instructions, then queue it for the hosted workforce.');
 const assignProjectNote=make(doc,'p','rw-source');assignProjectNote.hidden=true;
 const assignStatus=make(doc,'p','rw-source');assignStatus.setAttribute('role','status');
 const assignList=make(doc,'div','rw-assign-list'),assignDetail=make(doc,'section','rw-assign-detail');assignDetail.hidden=true;
 const assignName=make(doc,'h3','',''),assignMeta=make(doc,'p','rw-source'),assignPrompt=make(doc,'pre','rw-source-excerpt');
 const assignConsent=make(doc,'input','');assignConsent.type='checkbox';const assignLabel=make(doc,'label','rw-assign-consent');
 const assignConsentText=make(doc,'span','','I reviewed this exact public task. Queue it through the free hosted workforce.');
 assignLabel.append(assignConsent,assignConsentText);
 const assignSubmit=button(doc,'Queue task',()=>void submitAssignment(),'rw-button rw-primary');
 const assignAddBatch=button(doc,'Add reviewed task to batch',()=>addReviewedTask(),'rw-button');assignAddBatch.hidden=true;
 const assignBatch=make(doc,'section','rw-assign-batch'),assignBatchTitle=make(doc,'h3','','Reviewed batch'),assignBatchRows=make(doc,'div','rw-assign-batch-rows');
 const assignBatchConsent=make(doc,'input','');assignBatchConsent.type='checkbox';
 const assignBatchConsentLabel=make(doc,'label','rw-assign-consent');assignBatchConsentLabel.append(assignBatchConsent,make(doc,'span','','I reviewed all selected public tasks and approve this exact batch for free hosted execution.'));
 const assignBatchSubmit=button(doc,'Queue reviewed batch',()=>void submitAssignmentBatch(),'rw-button rw-primary');
 assignBatch.append(assignBatchTitle,assignBatchRows,assignBatchConsentLabel,assignBatchSubmit);assignBatch.hidden=true;
 const assignReview=linked(doc,'Open workforce results','/workforce-review.html','rw-button');assignReview.hidden=true;
 assignDetail.append(assignName,assignMeta,assignPrompt,assignLabel,assignSubmit,assignAddBatch);
 const assignReload=button(doc,'Reload tasks',()=>void loadAssignments(),'rw-button');
 const assignRecovery=make(doc,'div','rw-actions');assignRecovery.hidden=true;
 const assignLogin=ownerLink('work');
 assignRecovery.append(assignLogin,
  button(doc,'Ask a model',()=>{closeAssignment();if(mountChat)navigate('ai');else openAsk();}),
  button(doc,'Choose model',()=>{closeAssignment();navigate('network');}),
  button(doc,'Customize HUD',()=>{closeAssignment();customize.click();}));
 function recoverOwnerAccess(){
  assignIntro.hidden=true;assignRecovery.hidden=false;
  assignLogin.hidden=loginUnavailable();
  assignStatus.textContent=assignLogin.hidden?'Owner sign-in is unavailable on this deployment. Chat and local HUD settings are still available.':
   'You have viewer access. To queue employee tasks, use your owner key in the new tab, then return here. Owner access lasts 24 hours. Chat and HUD settings don’t require it.';
  assignReload.textContent='Check access again';
 }
 assignDialog.append(assignHead,assignIntro,assignProjectNote,assignStatus,assignRecovery,assignList,assignDetail,assignBatch,assignReload,assignReview);root.append(assignDialog);
 return {assignDialog,assignTitle,assignClose,assignIntro,assignProjectNote,assignStatus,assignList,assignDetail,assignName,assignMeta,assignPrompt,assignConsent,assignConsentText,assignSubmit,assignAddBatch,assignBatch,assignBatchTitle,assignBatchRows,assignBatchConsent,assignBatchSubmit,assignReview,assignReload,assignRecovery,recoverOwnerAccess};
}
