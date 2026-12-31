import {events,backgroundEvents,HOSTED_PROVIDER_LIMITED} from './attempt-budget.mjs';
import {prioritizeActions,reconcileProjectActions} from './project-actions.mjs';
import {maintainObjectiveWork,objectiveTeamPlan} from './objective-work.mjs';
import {maintainSupervisorReviews} from './supervisor.mjs';
import {nativeDiscoveryTick} from './native-github-discovery.mjs';
import {boostReplenishmentWhenIdle} from './replenishment-boost.mjs';
import {maintainRecoveredTemplates} from './recovered-templates.mjs';
import {maintainMotionPortfolioEdition} from './project-portfolio-preview.mjs';
import {maintainOriginalAudio} from './original-audio.mjs';
import {profileSql} from './blender-profiles.mjs';
import {advanceWebsiteQuality,websiteQualityReviewIdsSql} from './website-copy-quality.mjs';
// Broad normal-key "keep working" advances real private projects. Independent
// bounded lanes share the same existing queue, standing scope, STOP and budget.
import {bootstrapMode} from './hosted-bootstrap.mjs';
import {ensureRovorProjectFromVerifiedWork,ensureClientOperationsFromVerifiedWork,CLIENT_OPERATIONS_PROJECT,CLIENT_OPERATIONS_ERRORS} from './project-library.mjs';
import {queueInitialBusinessProject,quarantineExpiredDiscoveryReport,HOSTED_PRIORITY_DAILY,HOSTED_BACKGROUND_DAILY} from './approved-workforce.mjs';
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
 const db=env.DB,errors=[],results={}
 const stages=[
  ['system_project',()=>ensureRovorProjectFromVerifiedWork(db,now)],
  ['client_operations',()=>ensureClientOperationsFromVerifiedWork(db,now)],
  // If priority lookup fails, completed work still gets reviewed before new ordinary work.
  ['discovery_recovery',()=>quarantineExpiredDiscoveryReport(db,typeof clock==='function'?Math.max(now,clock()):now)],
  ['supervisor_review',()=>maintainSupervisorReviews(env,typeof clock==='function'?Math.max(now,clock()):now)],
  // Recover actual dependency receipts and replenish the canonical queue before
  // unselected legacy producers, preview rendering, and other housekeeping.
  ['template_recovery',()=>maintainRecoveredTemplates(env,typeof clock==='function'?Math.max(now,clock()):now)],
  // The one-time initial approved project seed is a prerequisite, not a periodic campaign.
  ['initial_business',()=>queueInitialBusinessProject(db,now)],
  ['objective_replenishment',()=>maintainObjectiveWork(env,typeof clock==='function'?Math.max(now,clock()):now,HOSTED_BACKGROUND_DAILY,fetch,clock)],
  ['client_operations_next',()=>advanceClientOperations(env,now)],
  ['quality_review',()=>advanceBusinessQuality(db,now)],
  ['next_business',()=>queueNextBusinessProject(env,now)],
  ['website_repair',()=>queueWebsiteCopyRepair(env,now)],
  ['research_next',()=>queueBusinessResearchNext(env,now)],
  ['website_quality',()=>advanceWebsiteQuality(db,now)],
  ['project_actions',()=>reconcileProjectActions(db,typeof clock==='function'?Math.max(now,clock()):now,validateClientFile)],
  ['motion_portfolio',()=>maintainMotionPortfolioEdition(env,typeof clock==='function'?Math.max(now,clock()):now)],
  ['original_audio',()=>maintainOriginalAudio(env,typeof clock==='function'?Math.max(now,clock()):now)]
 ];
 const ordered=await prioritizeActions(db,stages).catch(()=>stages);
 for(const [stage,execute] of ordered){try{results[stage]=await execute();if(stage==='motion_portfolio'&&results[stage]?.state==='unconfirmed')errors.push('motion_portfolio_unconfirmed');if(stage==='client_operations'&&CLIENT_OPERATIONS_ERRORS.includes(results[stage]?.stage_error)){errors.push(results[stage].stage_error);console.warn('business_lane_unconfirmed:'+results[stage].stage_error);}}catch{errors.push(stage+'_unconfirmed');console.warn('business_lane_unconfirmed:'+stage);}}
 return {results,errors}
}
// Report real locally tracked terminal work separately from model employees.
// Only a running task with an actual workflow run ID means confirmed work.
async function terminalWorkSnapshot(db){
 const c=await db.prepare(`SELECT
   COALESCE(SUM(CASE WHEN state='running' AND run_id>0 THEN 1 ELSE 0 END),0) running,
   COALESCE(SUM(CASE WHEN state IN ('dispatching','submitted') THEN 1 ELSE 0 END),0) queued,
   COALESCE(SUM(CASE WHEN state='uncertain' OR state='running' AND COALESCE(run_id,0)<=0 THEN 1 ELSE 0 END),0) uncertain
   FROM hud_public_terminal_tasks_v4 WHERE state IN ('dispatching','submitted','running','uncertain')`).first()
 if(!c||![c.running,c.queued,c.uncertain].every(n=>Number.isSafeInteger(n)&&n>=0)||c.running+c.queued+c.uncertain>100)throw Error('terminal_counts_unconfirmed')
 let current=null
 if(c.running){
  const r=await db.prepare(`SELECT operation,${profileSql('t')} AS profile FROM hud_public_terminal_tasks_v4 t WHERE state='running' AND run_id>0 ORDER BY updated_at DESC,id LIMIT 1`).first()
  if(r&&['website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene'].includes(r.operation)){
   const kind=r.operation==='blender_studio_scene'?r.profile:r.operation
   if(['website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit','orbital','character','product_pedestal','editorial_tunnel','product_composite_handoff','product_motion','product_motion_portrait'].includes(kind))current=kind
  }
 }
 return {...c,current}
}
// An explicit owner request must use the same real native discovery lane
// as the VPS scheduler when all project lanes leave the queue empty. The
// existing idle clock, freshness, STOP and source-evidence gates still apply.
// When objective replenishment reports already_attempted or no_fresh_approved_objective,
// force one inline discovery boost before falling through to the normal tick.
async function nativeAfterProjects(env,now){
 if(await env.DB.prepare("SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain') LIMIT 1").first())return {state:'queue_busy'}
 const last=await env.DB.prepare('SELECT result_state FROM hud_project_objective_clock WHERE id=1').first()
 const attempt=await boostReplenishmentWhenIdle(env,now,last?.result_state)
 // A boost only means discovery was attempted. Queue state stays on the tick
 // result, so an empty scan is not reported as a new assignment.
 if(attempt?.boosted===true){
  const inner=attempt.discovery&&typeof attempt.discovery==='object'?attempt.discovery:{}
  return {state:typeof inner.state==='string'?inner.state:'discovery_unconfirmed',discovery_key:typeof inner.discovery_key==='string'?inner.discovery_key:null,...(inner.assignment_queued===true?{assignment_queued:true}:{}),replenishment_boosted:true}
 }
 return nativeDiscoveryTick(env,now)
}
export async function requestBusinessWork(env,body,now=Date.now(),defer=null){
 if(!body||Object.keys(body).join(',')!=='confirm'||body.confirm!=='continue_public_business_work_v1'||!Number.isSafeInteger(now)||now<=0)
  return ret(400,{error:'explicit_autonomy_request_required'})
 const db=env.DB
 try{
  if(!await bootstrapMode(db))return ret(503,{error:'hosted_workforce_unavailable'})
  if(!await db.prepare('SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1').first())return ret(409,{error:'workforce_stopped'})
  if(!await db.prepare('SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at<=? AND expires_at>?').bind(now,now).first())return ret(409,{error:'standing_authorization_inactive'})
 }catch{return ret(503,{error:'business_autonomy_unconfirmed',stage_errors:['authorization_unconfirmed']})}
 // Interactive delegation never waits for twelve maintenance stages, GitHub
 // reference reads, or team-plan formatting. The same authorized scheduler
 // continues in the request's existing background lifetime; cron recovers it.
 if(typeof defer==='function'){
  try{
   const stats=await db.prepare(`SELECT
    (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='running') executing,
    (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='queued') queued,
    (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='uncertain') uncertain`).first()
   if(!stats||![stats.executing,stats.queued,stats.uncertain].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('work_counts_unconfirmed')
   const active=stats.executing+stats.queued+stats.uncertain
   let terminalWork=null;try{terminalWork=await terminalWorkSnapshot(db);}catch{} 
   const terminals=terminalWork?terminalWork.running+terminalWork.queued+terminalWork.uncertain:null
   const recent=await db.prepare('SELECT observed_at FROM hud_project_objective_clock WHERE id=1').first()
   const requested=!Number.isSafeInteger(recent?.observed_at)||recent.observed_at<now-30000||recent.observed_at>now
   const started=Date.now(),clock=()=>now+Math.max(0,Date.now()-started)
   if(requested)defer((async()=>{
    if(!await bootstrapMode(db)||(await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first())?.enabled!==1)return
    await maintainBusinessLanes(env,clock(),clock)
    await nativeAfterProjects(env,clock())
   })().catch(()=>console.warn('interactive_business_continuation_unconfirmed')))
   return ret(200,{source:'authorized_business_autonomy',state:stats.executing||terminalWork?.running?'already_working':stats.queued||terminalWork?.queued?'queued':'waiting',project_present:null,active_jobs:active<=100?active:null,active_terminal:terminals,saved_project_results:null,work_counts:stats,terminal_work:terminalWork,background_requested:requested,inference_started:false,mac_required:false,stage_errors:terminalWork?[]:['terminal_status_unconfirmed']})
  }catch{/* Keep the existing synchronous action if the fast snapshot cannot be confirmed. */}
 }
 const {results,errors}=await maintainBusinessLanes(env,now)
 let discovery=null;try{discovery=await nativeAfterProjects(env,now);}catch{errors.push('native_discovery_unconfirmed')}
 let project=null,operations=null,counts=null,reviews=null,terminals=null,global=null
 const integer=n=>Number.isSafeInteger(n)&&n>=0
 try{const rows=await db.prepare(`SELECT id FROM hud_project_revisions p WHERE id IN (?,?) AND stage<>'closed' AND revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)`).bind(P,CLIENT_OPERATIONS_PROJECT).all()
  if(!Array.isArray(rows.results))throw Error();project=rows.results.length>0;operations=rows.results.some(r=>r.id===CLIENT_OPERATIONS_PROJECT)
 }catch{errors.push('project_status_unconfirmed')}
 try{const v=await db.prepare(`SELECT COUNT(*) AS total,
   COALESCE(SUM(CASE WHEN j.state IN ('queued','running','uncertain') THEN 1 ELSE 0 END),0) AS active,
   COALESCE(SUM(CASE WHEN j.state='queued' THEN 1 ELSE 0 END),0) AS queued,
   COALESCE(SUM(CASE WHEN j.state IN ('running','uncertain') THEN 1 ELSE 0 END),0) AS in_flight,
   COALESCE(SUM(CASE WHEN j.state='needs_review' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0) THEN 1 ELSE 0 END),0) AS saved
   FROM hud_cloud_workforce_jobs j WHERE EXISTS(SELECT 1 FROM hud_project_assignment_links l WHERE l.job_id=j.id AND l.project_id IN (?,?,?))`).bind(P,CLIENT_OPERATIONS_PROJECT,'7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1').first();if(![v?.total,v?.active,v?.saved,v?.queued,v?.in_flight].every(integer))throw Error();counts=v
 }catch{errors.push('project_results_unconfirmed')}
 try{const v=await db.prepare(`SELECT COUNT(*) AS n FROM hud_cloud_workforce_jobs WHERE (id GLOB 'wr-gc-biz-client-website-package-v1-part-0[1-4]' OR id IN ${websiteQualityReviewIdsSql}) AND state IN ('queued','running','uncertain')`).first();if(!integer(v?.n))throw Error();reviews=v.n}catch{errors.push('review_status_unconfirmed')}
 try{const v=await db.prepare("SELECT COUNT(*) AS n FROM hud_public_terminal_tasks_v4 WHERE state IN ('dispatching','submitted','running','uncertain')").first();if(!integer(v?.n))throw Error();terminals=v.n}catch{errors.push('terminal_status_unconfirmed')}
 try{const v=await db.prepare(`SELECT COALESCE(SUM(state='queued'),0) queued,COALESCE(SUM(state='running'),0) executing,COALESCE(SUM(state='uncertain'),0) uncertain FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain')`).first();if(![v?.queued,v?.executing,v?.uncertain].every(integer))throw Error();global=v}catch{errors.push('global_work_status_unconfirmed')}
 const active=global?global.queued+global.executing+global.uncertain:counts&&reviews!==null?counts.active+reviews:null
 const queued=discovery?.assignment_queued===true||results.client_operations_next?.queued||results.initial_business||results.quality_review?.queued||results.next_business||results.website_repair||results.research_next||results.website_quality?.queued||results.supervisor_review?.queued||results.objective_replenishment?.queued
 const created=results.system_project?.state==='created'||results.client_operations?.state==='created'
 return ret(200,{source:'authorized_business_autonomy',state:queued?'queued':active>0||terminals>0?'already_working':results.client_operations_next?.state==='waiting_capacity'?'waiting_capacity':created?'project_created':errors.length?'partial':project?'waiting':'no_current_project',project_present:project,operations_project_present:operations,
  team_plan:await objectiveTeamPlan(env,Date.now()).catch(()=>null),throughput:await businessThroughput(db,now).catch(()=>null),project_actions:results.project_actions??[],objective_replenishment_state:results.objective_replenishment?.state??null,native_discovery_state:discovery?.state??null,replenishment_boosted:discovery?.replenishment_boosted===true,work_counts:global,client_operations_state:results.client_operations_next?.state??null,client_operations_adoption:results.client_operations?.state??null,active_jobs:active,queued_project_jobs:counts?.queued??null,in_flight_project_jobs:counts?.in_flight??null,active_terminal:terminals,saved_project_results:counts?.saved??null,inference_started:false,mac_required:false,stage_errors:errors})
}

// Report application pressure independently of provider balances. The event
// sources and inclusive rolling boundary match hosted admission, including retries.
export async function businessThroughput(db,now){
 const day=86400000,start=now-day
 const r=await db.prepare(`WITH attempts AS (${events}), background AS (${backgroundEvents})
 SELECT (SELECT COUNT(*) FROM attempts) total,(SELECT COUNT(*) FROM background) background_count,
 (SELECT at FROM attempts ORDER BY at DESC LIMIT 1 OFFSET ?) overall_boundary,
 (SELECT at FROM background ORDER BY at DESC LIMIT 1 OFFSET ?) background_boundary,
 (SELECT COUNT(*) FROM hud_hosted_workforce_usage u
  JOIN hud_cloud_workforce_jobs j ON j.id=u.job_id AND j.output_sha256=u.output_sha256
   AND j.actual_model=u.actual_model AND j.finished_at=u.recorded_at AND j.state='needs_review'
  JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.route=u.requested_model
   AND c.actual_model=u.actual_model AND c.provider=u.provider AND c.authorized_at BETWEEN 1 AND u.recorded_at
  WHERE u.recorded_at BETWEEN ? AND ? AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
   AND length(u.request_id)>0 AND length(j.output)>0) saved,
 (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='running') executing,
 (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='queued') queued,
 (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='uncertain') uncertain`)
 .bind(start,start,start,start,HOSTED_PRIORITY_DAILY-1,HOSTED_BACKGROUND_DAILY-1,start,now).first()
 if(!r||![r.total,r.background_count,r.saved,r.executing,r.queued,r.uncertain].every(n=>Number.isSafeInteger(n)&&n>=0)||r.background_count>r.total)return null
 const next=at=>Number.isSafeInteger(at)&&at>=start&&at<=now?at+day+1:null
 const overall=next(r.overall_boundary),background=next(r.background_boundary)
 return {observed_at:now,provider_limited:HOSTED_PROVIDER_LIMITED,attempts:r.total,overall_limit:HOSTED_PRIORITY_DAILY,
  background_attempts:r.background_count,background_limit:HOSTED_BACKGROUND_DAILY,
  overall_slot:overall,background_slot:Math.max(overall||0,background||0)||null,
  saved_outputs:r.saved,executing:r.executing,queued:r.queued,uncertain:r.uncertain}
}
