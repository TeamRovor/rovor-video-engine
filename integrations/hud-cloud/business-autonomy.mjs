import {prioritizeActions,reconcileProjectActions} from './project-actions.mjs';
import {maintainObjectiveWork} from './objective-work.mjs';
import {advanceWebsiteQuality,websiteQualityReviewIdsSql} from './website-copy-quality.mjs';
// Broad normal-key "keep working" advances real private projects. Independent
// bounded lanes share the same existing queue, standing scope, STOP and budget.
import {bootstrapMode} from './hosted-bootstrap.mjs';
import {ensureRovorProjectFromVerifiedWork,ensureClientOperationsFromVerifiedWork,CLIENT_OPERATIONS_PROJECT,CLIENT_OPERATIONS_ERRORS} from './project-library.mjs';
import {queueInitialBusinessProject} from './approved-workforce.mjs';
import {advanceBusinessQuality} from './business-quality.mjs';
import {queueBusinessResearchNext} from './business-research-next.mjs';
import {queueNextBusinessProject} from './business-next.mjs';
import {advanceClientOperations,validateClientFile} from './client-operations-next.mjs';
import {queueWebsiteCopyRepair} from './website-copy-repair.mjs';
const P='a8c81b20-2dd6-4cf6-a839-881339d22901';
const ret=(status,body)=>({status,body});
// Fixed stage labels only: never emit D1 SQL, output, request/session IDs,
// credentials or arbitrary exception text. Keep separate successful work.
export async function maintainBusinessLanes(env,now=Date.now(),clock=null){
 const db=env.DB,errors=[],results={};
 const stages=[
  ['system_project',()=>ensureRovorProjectFromVerifiedWork(db,now)],
  ['client_operations',()=>ensureClientOperationsFromVerifiedWork(db,now)],
  ['client_operations_next',()=>advanceClientOperations(env,now)],
  ['initial_business',()=>queueInitialBusinessProject(db,now)],
  ['quality_review',()=>advanceBusinessQuality(db,now)],
  ['next_business',()=>queueNextBusinessProject(env,now)],
  ['website_repair',()=>queueWebsiteCopyRepair(env,now)],
  ['research_next',()=>queueBusinessResearchNext(env,now)],
  ['website_quality',()=>advanceWebsiteQuality(db,now)],
  ['project_actions',()=>reconcileProjectActions(db,typeof clock==='function'?Math.max(now,clock()):now,validateClientFile)],
  ['objective_replenishment',()=>maintainObjectiveWork(env,typeof clock==='function'?Math.max(now,clock()):now,24,fetch,clock)]
 ];
 const ordered=await prioritizeActions(db,stages).catch(()=>stages);
 for(const [stage,execute] of ordered){try{results[stage]=await execute();if(stage==='client_operations'&&CLIENT_OPERATIONS_ERRORS.includes(results[stage]?.stage_error)){errors.push(results[stage].stage_error);console.warn('business_lane_unconfirmed:'+results[stage].stage_error);}}catch{errors.push(stage+'_unconfirmed');console.warn('business_lane_unconfirmed:'+stage);}}
 return {results,errors};
}
export async function requestBusinessWork(env,body,now=Date.now()){
 if(!body||Object.keys(body).join(',')!=='confirm'||body.confirm!=='continue_public_business_work_v1'||!Number.isSafeInteger(now)||now<=0)
  return ret(400,{error:'explicit_autonomy_request_required'});
 const db=env.DB;
 try{
  if(!await bootstrapMode(db))return ret(503,{error:'hosted_workforce_unavailable'});
  if(!await db.prepare('SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1').first())return ret(409,{error:'workforce_stopped'});
  if(!await db.prepare('SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at<=? AND expires_at>?').bind(now,now).first())return ret(409,{error:'standing_authorization_inactive'});
 }catch{return ret(503,{error:'business_autonomy_unconfirmed',stage_errors:['authorization_unconfirmed']});}
 const {results,errors}=await maintainBusinessLanes(env,now);
 let project=null,operations=null,counts=null,reviews=null,terminals=null;
 const integer=n=>Number.isSafeInteger(n)&&n>=0;
 try{const rows=await db.prepare(`SELECT id FROM hud_project_revisions p WHERE id IN (?,?) AND stage<>'closed' AND revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)`).bind(P,CLIENT_OPERATIONS_PROJECT).all();
  if(!Array.isArray(rows.results))throw Error();project=rows.results.length>0;operations=rows.results.some(r=>r.id===CLIENT_OPERATIONS_PROJECT);
 }catch{errors.push('project_status_unconfirmed');}
 try{const v=await db.prepare(`SELECT COUNT(*) AS total,
   COALESCE(SUM(CASE WHEN j.state IN ('queued','running','uncertain') THEN 1 ELSE 0 END),0) AS active,
   COALESCE(SUM(CASE WHEN j.state='queued' THEN 1 ELSE 0 END),0) AS queued,
   COALESCE(SUM(CASE WHEN j.state IN ('running','uncertain') THEN 1 ELSE 0 END),0) AS in_flight,
   COALESCE(SUM(CASE WHEN j.state='needs_review' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0) THEN 1 ELSE 0 END),0) AS saved
   FROM hud_cloud_workforce_jobs j WHERE EXISTS(SELECT 1 FROM hud_project_assignment_links l WHERE l.job_id=j.id AND l.project_id IN (?,?))`).bind(P,CLIENT_OPERATIONS_PROJECT).first();if(![v?.total,v?.active,v?.saved,v?.queued,v?.in_flight].every(integer))throw Error();counts=v;
 }catch{errors.push('project_results_unconfirmed');}
 try{const v=await db.prepare(`SELECT COUNT(*) AS n FROM hud_cloud_workforce_jobs WHERE (id GLOB 'wr-gc-biz-client-website-package-v1-part-0[1-4]' OR id IN ${websiteQualityReviewIdsSql}) AND state IN ('queued','running','uncertain')`).first();if(!integer(v?.n))throw Error();reviews=v.n;}catch{errors.push('review_status_unconfirmed');}
 try{const v=await db.prepare("SELECT COUNT(*) AS n FROM hud_public_terminal_tasks_v3 WHERE state IN ('dispatching','submitted','running','uncertain')").first();if(!integer(v?.n))throw Error();terminals=v.n;}catch{errors.push('terminal_status_unconfirmed');}
 const active=counts&&reviews!==null?counts.active+reviews:null;
 const queued=results.client_operations_next?.queued||results.initial_business||results.quality_review?.queued||results.next_business||results.website_repair||results.research_next||results.website_quality?.queued||results.objective_replenishment?.queued;
 const created=results.system_project?.state==='created'||results.client_operations?.state==='created';
 return ret(200,{source:'authorized_business_autonomy',state:results.client_operations_next?.state==='waiting_capacity'?'waiting_capacity':queued?'queued':active>0||terminals>0?'already_working':created?'project_created':errors.length?'partial':project?'waiting':'no_current_project',project_present:project,operations_project_present:operations,
  project_actions:results.project_actions??[],objective_replenishment_state:results.objective_replenishment?.state??null,client_operations_state:results.client_operations_next?.state??null,client_operations_adoption:results.client_operations?.state??null,active_jobs:active,queued_project_jobs:counts?.queued??null,in_flight_project_jobs:counts?.in_flight??null,active_terminal:terminals,saved_project_results:counts?.saved??null,inference_started:false,mac_required:false,stage_errors:errors});
}
