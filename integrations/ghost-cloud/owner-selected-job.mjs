import {planApprovedJobs} from './approved-feed.mjs';
const ID=/^[a-z0-9][a-z0-9-]{0,149}$/;
// The chooser validates a new, explicitly unapproved v2+ canonical packet.
// This is pure planning; only the calling owner-authorized path may queue it.
export async function planOwnerSelectedJob(tasks,routing,commit,taskId,revision){
 if(!Array.isArray(tasks?.tasks))throw Error('canonical_queue_invalid');
 const candidate=tasks.tasks.find(t=>t.id===taskId);
 if(!ID.test(taskId||'')||!/^v(?:[2-9]|[1-9][0-9]+)$/.test(revision||'')||!candidate||candidate.cloud_inference?.revision!==revision||
    candidate.cloud_inference?.approved_for_cloud!==false||
    candidate.cloud_inference?.data_class!=='public_repository')
  throw Error('new_unapproved_canonical_candidate_required');
 const selection={...candidate,cloud_inference:{...candidate.cloud_inference,approved_for_cloud:true}};
 const canonical={...tasks,tasks:tasks.tasks.map(t=>t===candidate?selection:t)};
 const [job]=await planApprovedJobs(canonical,routing,commit,[{task_id:taskId,revision}]);
 if(!job||job.prompt.length>4000||job.id.startsWith('gc-rec-'))
  throw Error('new_canonical_packet_incompatible_with_pinned_gemini');
 return job;
}

