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

