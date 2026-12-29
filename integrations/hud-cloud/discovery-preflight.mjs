// One independent metadata-only GitHub read before a free model attempt.
// GitHub source bodies, logs, raw issues, code and credentials never enter
// any model prompt. Failure to verify leaves a queued task untouched.
import {githubAppConfigured,mintGithubReadToken,readGithubReviewEvidence} from './github-app.mjs';
const KEY=/^cloud-discovery-((?:run|issue|pr)-[1-9][0-9]{0,11})$/;
const ALLOWED=new Set(['check_failed','issue_open','pull_open']);
const STALE=new Set(['check_passed_now','check_other_outcome','newer_check_passed',
 'issue_closed','issue_assigned','issue_no_longer_labeled','pull_merged','pull_closed',
 'pull_now_draft','pull_assigned','pull_recently_active']);

// Only explicit, verified non-actionable evidence may permanently consume a job.
// A running CI check, unverifiable PR timestamp or unknown result is retryable
// metadata uncertainty, not a terminal conclusion. No inference is authorized.
export function classifyDiscoveryEvidence(evidence,sourceKey=null){
 const reason=evidence?.state;
 // A newer completed failure still needs investigation, but NOT a report
 // for this older exact run. The GitHub reader already restricts this signal
 // to a later push on the same workflow; manual dispatches stay independent.
 // If the successor identity is missing or invalid, leave the job untouched.
 if(reason==='newer_check_failed'){
  const match=/^run-([1-9][0-9]{0,11})$/.exec(sourceKey||'');
  const related=evidence?.related_id;
  return match&&Number.isSafeInteger(related)&&related>0&&related<=999999999999&&related!==Number(match[1])
   ?{state:'stale',reason}:{state:'unavailable'};
 }
 if(ALLOWED.has(reason))return {state:'actionable',reason};
 if(STALE.has(reason))return {state:'stale',reason};
 return {state:'unavailable'};
}

export async function verifyDiscoveryJobFreshness(env,taskId,now=Date.now(),send=fetch){
 const match=KEY.exec(taskId||'');
 if(!match||!Number.isSafeInteger(now)||now<1||!githubAppConfigured(env))
  return {state:'unavailable'};
 try{
  const token=await mintGithubReadToken(env,now,send);
  const evidence=await readGithubReviewEvidence(token,match[1],send,now);
  return classifyDiscoveryEvidence(evidence,match[1]);
 }catch{
  return {state:'unavailable'};
 }
}
