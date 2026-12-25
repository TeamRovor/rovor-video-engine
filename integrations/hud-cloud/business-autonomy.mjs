// Broad normal-key "keep working" requests advance the existing real private
// project before internal source maintenance. No new queue, clock, external
// message or model call here; existing authorized hosted claims execute work.
import {bootstrapMode} from './hosted-bootstrap.mjs';
import {ensureRovorProjectFromVerifiedWork,ensureClientOperationsFromVerifiedWork} from './project-library.mjs';
import {queueInitialBusinessProject} from './approved-workforce.mjs';
import {advanceBusinessQuality} from './business-quality.mjs';
import {queueBusinessResearchNext} from './business-research-next.mjs';
import {queueNextBusinessProject} from './business-next.mjs';
const P='a8c81b20-2dd6-4cf6-a839-881339d22901';
const ret=(status,body)=>({status,body});
export async function requestBusinessWork(env,body,now=Date.now()){
 if(!body||Object.keys(body).join(',')!=='confirm'||body.confirm!=='continue_public_business_work_v1'||!Number.isSafeInteger(now)||now<=0)
  return ret(400,{error:'explicit_autonomy_request_required'});
 const db=env.DB;
 try{
  if(!await bootstrapMode(db))return ret(503,{error:'hosted_workforce_unavailable'});
  if(!await db.prepare('SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1').first())return ret(409,{error:'workforce_stopped'});
  if(!await db.prepare('SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at<=? AND expires_at>?').bind(now,now).first())return ret(409,{error:'standing_authorization_inactive'});
  const created=await ensureRovorProjectFromVerifiedWork(db,now);
  const operations=await ensureClientOperationsFromVerifiedWork(db,now);
  const initial=await queueInitialBusinessProject(db,now);
  const review=await advanceBusinessQuality(db,now);
  const next=await queueNextBusinessProject(env,now);
  const researched=await queueBusinessResearchNext(env,now);
  const project=await db.prepare('SELECT 1 FROM hud_project_revisions WHERE id=? AND stage<>\'closed\' AND revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=?)').bind(P,P).first();
  const counts=await db.prepare(`SELECT COUNT(*) AS total,
   COALESCE(SUM(CASE WHEN j.state IN ('queued','running','uncertain') THEN 1 ELSE 0 END),0) AS active,
   COALESCE(SUM(CASE WHEN j.state='needs_review' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0) THEN 1 ELSE 0 END),0) AS saved
   FROM hud_project_assignment_links l JOIN hud_cloud_workforce_jobs j ON j.id=l.job_id WHERE l.project_id=?`).bind(P).first();
  const reviews=await db.prepare("SELECT COUNT(*) AS n FROM hud_cloud_workforce_jobs WHERE id GLOB 'wr-gc-biz-client-website-package-v1-part-0[1-4]' AND state IN ('queued','running','uncertain')").first();
  const terminals=await db.prepare("SELECT COUNT(*) AS n FROM hud_public_terminal_tasks_v3 WHERE state IN ('dispatching','submitted','running','uncertain')").first();
  if(![counts?.total,counts?.active,counts?.saved,reviews?.n,terminals?.n].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('project_state_unconfirmed');
  return ret(200,{source:'authorized_business_autonomy',state:initial||review?.queued||next||researched?'queued':counts.active||reviews.n||terminals.n?'already_working':(created?.state==='created'||operations?.state==='created')?'project_created':project?'waiting':'no_current_project',project_present:!!project,
   active_jobs:counts.active+reviews.n,active_terminal:terminals.n,saved_project_results:counts.saved,inference_started:false,mac_required:false});
 }catch{return ret(503,{error:'business_autonomy_unconfirmed'});}
}
