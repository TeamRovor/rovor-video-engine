import {continuousSeriesExpiry} from './standing-workforce-policy.mjs';
import {isServiceCatalogFollowthrough,serviceCatalogFollowthroughAdmissionSql,serviceCatalogFollowthroughChangedSql,serviceCatalogFollowthroughCandidate,serviceCatalogFollowthroughQueueGuard,revalidateServiceCatalogFollowthrough} from './service-catalog-followthrough.mjs';
import {recoveredServiceReview} from './failed-artifact-recovery.mjs';
import {servicePageRecoveryRecipe} from './service-page-recovery.mjs';
import {isServiceCoverage,serviceCoverageAdmissionSql,serviceCoverageChangedSql,serviceCoverageCandidate,serviceCoverageQueueGuard,revalidateServiceCoverage} from './service-coverage-opportunities.mjs';
import {supervisorCorrectionJobSql,supervisorReviewJobSql,ownerArtifactRejectedSql,supervisorReviewProofSql,supervisorQualityFindingSql} from './supervisor-policy.mjs';
import {walterVerdict} from './walter-review-format.mjs';
import {recoveredTemplateFile} from './recovered-templates.mjs';
import {RECOVERY_RECIPE_VERSION} from './recovered-template-recipes.mjs';
import {objectiveDependencyAdmissionSql,objectiveDependencyProofSql} from './objective-dependencies.mjs';
import {attemptCount,HOSTED_BACKGROUND_DAILY} from './attempt-budget.mjs';
import {projectCapacityLinksSql} from './project-link-capacity.mjs';
// The canonical GitHub queue already owns work. Promote a newly approved,
// public-safe objective packet into the existing D1 queue once, never invent
// private project prompts, replay old tasks, or create a second executor.
import {fetchCanonicalQueue,planApprovedJobs} from '../ghost-cloud/approved-feed.mjs';
import {bootstrapMode} from './hosted-bootstrap.mjs';
import {nativePythonPrompt,PYTHON_KINDS,BUSINESS_LANDING_JOB,activeNativeRequestsSql,isStaticNativePythonJob,isBazaarNativePythonJob,nativeStaticAlternativeRouteSql} from './native-python-tools.mjs';
import {readNativePython,pythonDemand} from './native-python.mjs';
import {isVisualStudy,visualStudyAdmissionSql,visualStudyChangedSql,visualStudyCandidate,visualStudyQueueGuard,revalidateVisualStudy} from './creative-study-opportunities.mjs';
import {isWalterContinuation,openMilestoneSql,walterContinuationAdmissionSql,walterContinuationChangedSql,walterContinuationCandidate,walterContinuationQueueGuard,revalidateWalterContinuation} from './walter-continuation.mjs';
const PROJECT='a8c81b20-2dd6-4cf6-a839-881339d22901',CLIENT_PROJECT='1cefd927-4346-4b7e-8fe0-0c84b77a51a1',CREATIVE_PROJECT='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
const projectOf=route=>route.project===undefined||route.project==='business'?PROJECT:route.project==='client_delivery'?CLIENT_PROJECT:route.project==='creative_delivery'?CREATIVE_PROJECT:null;
const taskIdentity=(task,revision,artifact,project,dependencies=[])=>JSON.stringify([task,revision,...(artifact?[artifact]:[]),...(project===PROJECT?[]:[project]),...(dependencies.length?[dependencies]:[])]);
const DAY=86400000, SHA=/^[a-f0-9]{40}$/, REV=/^v(?:[2-9]|[1-9][0-9]+)$/;
const ARTIFACT_EMPLOYEES=new Set(['Mike','Gus','Hank','Saul','Walter','Jane','Jesse','Gale']);
const GOALS=new Set(['deliver-promised-work','win-qualified-clients','reduce-repeat-work','develop-content-engine']);
const safeTime=n=>Number.isSafeInteger(n)&&n>0;
const secret=/-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|AIza|sk-|xox[baprs]-)[A-Za-z0-9_-]{16,}|(?:api[_-]?key|access[_-]?token|password|secret)\s*[:=]\s*[^\s]{8,}/i;
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');

// The original approved canonical packet, including task dependencies and
// capability constraints, is validated by the existing public job planner.
// Revision, rather than a new deploy SHA or elapsed time, is the identity.
export async function objectiveCandidates(tasks,routing,commit,approvedAt,now,verifiedDependencies=new Map(),standingExpiresAt=null){
 if(!Array.isArray(tasks?.tasks)||tasks.tasks.length>500||!routing?.tasks||!SHA.test(commit)||!safeTime(approvedAt)||!safeTime(now))throw Error('objective_source_invalid');
 const durable=continuousSeriesExpiry(standingExpiresAt);
 const eligible=tasks.tasks.filter(t=>{
  const at=Date.parse(t?.updated_at||''),p=t?.cloud_inference,r=routing.tasks[t?.id];
  return t?.status==='active'&&p?.approved_for_cloud===true&&p.data_class==='public_repository'&&REV.test(p.revision||'')&&
   GOALS.has(r?.objective)&&Number.isSafeInteger(t.priority)&&t.priority>0&&Number.isFinite(at)&&at<=now&&(durable||at>=now-7*DAY||verifiedDependencies.get(t.id)?.kind==='native')&&
   typeof p.prompt==='string'&&p.prompt.length<=4000&&!secret.test(p.prompt)&&!secret.test(t.title||'');
 }).sort((a,b)=>a.priority-b.priority||Date.parse(a.updated_at)-Date.parse(b.updated_at)||a.id.localeCompare(b.id));
 const out=[];
 // Process the entire bounded canonical feed. A prefix of already-attempted
 // or dependency-blocked packets must not hide later permitted objectives.
 // The existing 500-task input limit, one-job atomic queue gate, and
 // provider/standing-authorization checks still bound work.
 // A still-active, explicitly approved v2+ public packet is durable under
 // the owner's until-STOP grant. Its unchanged exact identity is still
 // excluded by the existing attempt/receipt gate. Finite grants retain
 // their prior seven-day window. Future dates and revoked packets fail.
 const fresh=eligible.filter(t=>durable||Date.parse(t.updated_at)>=now-7*DAY);
 // An exact completed still-approved canonical source retains its evidence
 // even after the seven-day new-work promotion window. It is never requeued.
 const anchorOnly=eligible.filter(t=>!fresh.includes(t)&&verifiedDependencies.get(t.id)?.kind==='native');
 for(const t of [...fresh,...anchorOnly]){
  try{
   const route=routing.tasks[t.id],artifact=route.artifact_type,project=projectOf(route),ids=route.artifact_dependencies;
   if(!project)continue;
   // The existing GitHub depends_on graph still requires actual canonical
   // completion. This separate, explicit private-file prerequisite enables
   // autonomous continuation without falsely marking a GitHub task or owner review done.
   if(ids!==undefined&&(!artifact||!Array.isArray(ids)||!ids.length||ids.length>8||new Set(ids).size!==ids.length||
     ids.some(id=>typeof id!=='string'||id===t.id||!tasks.tasks.some(row=>row.id===id))))continue;
   const dependencies=(ids||[]).map(id=>{const e=verifiedDependencies.get(id);return e?{...e,task_id:id}:null;});
   if(dependencies.some(e=>!e||e.project!==project))continue;
   const [job]=await planApprovedJobs(tasks,routing,commit,[{task_id:t.id,revision:t.cloud_inference.revision}]);
   if(!job)continue;
   // Only an approved, immutable routing packet selects a tool. Never
   // treat model output or private project instructions as a command.
   if(artifact!==undefined&&(!PYTHON_KINDS.includes(artifact)||!ARTIFACT_EMPLOYEES.has(job.employee)||!nativePythonPrompt(artifact,job.prompt)))continue;
   const digest=await hash(taskIdentity(job.task_id,t.cloud_inference.revision,artifact,project,ids));
   const id=artifact?'gc-native-python-'+digest.slice(0,32):'gc-objective-'+digest.slice(0,40);
   out.push({job:{...job,id,...(artifact?{prompt:nativePythonPrompt(artifact,job.prompt)}:{})},canonical_job_id:job.id,revision:t.cloud_inference.revision,...(anchorOnly.includes(t)?{anchor_only:true}:{}),objective:route.objective,project,...(artifact?{artifact_type:artifact}:{}),...(dependencies.length?{dependencies}:{})});
  }catch{} // An unsupported capability, missing dependency or bad packet isn't an approved runnable job.
 }
 return out;
}


async function verifiedNativeObjectives(env,tasks,routing,commit,now){
 const db=env.DB,verified=new Map();
 const {results}=await db.prepare(`SELECT a.task_id,a.task_revision,a.job_id,a.canonical_job_id,a.project_id,n.id,n.artifact_type,j.prompt
  FROM hud_project_objective_assignments a JOIN hud_native_python_requests n ON n.job_id=a.job_id
  JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.task_id=a.task_id AND j.revision=a.task_revision AND j.source_commit=a.source_commit
  JOIN hud_project_revisions p ON p.id=a.project_id AND p.revision=a.project_revision AND p.stage='active'
  JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete'
  WHERE a.task_id NOT LIKE 'walter-continuation-%' AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND j.state='needs_review' AND j.human_review<>'failed' AND NOT ${ownerArtifactRejectedSql('j','x.artifact_sha256')} AND n.project_id=a.project_id
   AND n.project_revision=a.project_revision AND n.series_approved_at=a.series_approved_at
  ORDER BY x.finished_at DESC LIMIT 500`).all();
 for(const row of results||[]){
  const task=tasks.tasks.find(t=>t.id===row.task_id),route=routing.tasks[row.task_id];
  if(!task||task.cloud_inference?.revision!==row.task_revision||route?.artifact_type!==row.artifact_type||!PYTHON_KINDS.includes(row.artifact_type)||projectOf(route)!==row.project_id)continue;
  try{
   // Recompute the exact approved prior packet; no canonical status is changed.
   const [canonical]=await planApprovedJobs(tasks,routing,commit,[{task_id:row.task_id,revision:row.task_revision}]);
   const id='gc-native-python-'+(await hash(taskIdentity(row.task_id,row.task_revision,row.artifact_type,row.project_id,route.artifact_dependencies))).slice(0,32);
   if(canonical?.id!==row.canonical_job_id||id!==row.job_id||row.id!==id.slice('gc-native-python-'.length)||row.prompt!==nativePythonPrompt(row.artifact_type,canonical.prompt))continue;
   const receipt=await readNativePython(env,row.id,now),r=receipt.body;
   if(receipt.status===200&&r.state==='complete'&&r.inference_used===true&&r.cost_usd===0&&r.job_id===id&&/^[a-f0-9]{64}$/.test(r.artifact_sha256||''))
    verified.set(row.task_id,{job_id:id,id:row.id,sha:r.artifact_sha256,project:row.project_id,kind:'native'});
  }catch{}
 }
 // A deterministic recovery is a distinct validated file, never a native
 // inference receipt or an independent model acceptance. Only the original
 // current approved packet and exact immutable replacement can unlock a
 // dependent approved task. Walter's native-review anchors remain distinct.
 const recovered=(await db.prepare(`SELECT r.id,r.task_id,r.task_revision,r.project_id,r.parent_job_id,r.sha256,r.recipe_version,
  a.canonical_job_id,j.prompt FROM hud_project_recovered_templates r
  JOIN hud_project_objective_assignments a ON a.job_id=r.parent_job_id AND a.task_id=r.task_id AND a.task_revision=r.task_revision
   AND a.project_id=r.project_id AND a.project_revision=r.project_revision AND a.series_approved_at=r.series_approved_at
  JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.source_commit=a.source_commit AND j.task_id=a.task_id AND j.revision=a.task_revision
  JOIN hud_project_revisions p ON p.id=r.project_id AND p.revision=r.project_revision AND p.stage='active'
  WHERE p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND r.recipe_version=? AND r.saved_at<=?
  ORDER BY r.saved_at DESC LIMIT 500`).bind(RECOVERY_RECIPE_VERSION,now).all()).results||[];
 for(const row of recovered){
  if(verified.has(row.task_id))continue;
  const task=tasks.tasks.find(t=>t.id===row.task_id),route=routing.tasks[row.task_id];
  if(!task||task.cloud_inference?.revision!==row.task_revision||route?.artifact_type!=='csv'||projectOf(route)!==row.project_id)continue;
  try{
   const [canonical]=await planApprovedJobs(tasks,routing,commit,[{task_id:row.task_id,revision:row.task_revision}]);
   const id='gc-native-python-'+(await hash(taskIdentity(row.task_id,row.task_revision,'csv',row.project_id,route.artifact_dependencies))).slice(0,32);
   if(canonical?.id!==row.canonical_job_id||id!==row.parent_job_id||row.prompt!==nativePythonPrompt('csv',canonical.prompt))continue;
   const file=await recoveredTemplateFile(db,row.id,row.sha256);
   if(file?.headers.get('X-ROVOR-Artifact-SHA256')===row.sha256)verified.set(row.task_id,{job_id:id,id:row.id,sha:row.sha256,project:row.project_id,kind:'recovered'});
  }catch{}
 }
 return verified;
}

// Exact receipt must remain linked to the same active project revision and
// original standing authorization at *both* claim and provider authorization.
const objectiveJobSql=id=>`(${id} LIKE 'gc-objective-%' OR EXISTS(SELECT 1 FROM hud_project_objective_assignments oa WHERE oa.job_id=${id}))`;
export const objectiveAdmissionSql=(id,now,release=null)=>`(NOT ${objectiveJobSql(id)} OR EXISTS(
 SELECT 1 FROM hud_project_objective_assignments a
 JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.task_id=a.task_id AND j.revision=a.task_revision AND j.source_commit=a.source_commit
 JOIN hud_project_assignment_links l ON l.job_id=a.job_id AND l.project_id=a.project_id
 JOIN hud_project_revisions p ON p.id=a.project_id AND p.revision=a.project_revision AND p.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at AND z.approved_at<=${Number.isSafeInteger(now)?now:0} AND z.expires_at>${Number.isSafeInteger(now)?now:0}
 WHERE a.job_id=${id} AND (${release===null?'1':SHA.test(release||'')?"a.validated_release_sha='"+release+"'":'0'}) AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
 AND ${walterContinuationAdmissionSql('a')}
 AND ${visualStudyAdmissionSql('a')}
 AND ${serviceCoverageAdmissionSql('a',Number.isSafeInteger(now)?now:0)}
 AND ${serviceCatalogFollowthroughAdmissionSql('a')}
 AND ${objectiveDependencyAdmissionSql('a')}
 AND (j.id NOT LIKE 'gc-native-python-%' OR EXISTS(SELECT 1 FROM hud_native_python_requests n
 WHERE n.job_id=j.id AND n.project_id=a.project_id AND n.project_revision=a.project_revision
 AND n.series_approved_at=a.series_approved_at AND n.expires_at>${Number.isSafeInteger(now)?now:0}))))`;
const ownerWaiting=(at)=>`(EXISTS(SELECT 1 FROM hud_pending_typed_work a JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at WHERE a.state='waiting' AND a.expires_at>${at} AND z.expires_at>${at})
 OR EXISTS(SELECT 1 FROM hud_direct_source_requests a JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at WHERE a.state='waiting' AND a.expires_at>${at} AND z.expires_at>${at})
 OR EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id AND j.state='queued' JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=n.series_approved_at WHERE n.expires_at>${at} AND z.expires_at>${at} AND j.id<>'${BUSINESS_LANDING_JOB}' AND NOT EXISTS(SELECT 1 FROM hud_project_objective_assignments a WHERE a.job_id=j.id) AND NOT ${supervisorCorrectionJobSql('j.id')}))`;
export const objectiveDispatchSql=(id,now)=>`(NOT ${objectiveJobSql(id)} OR NOT ${ownerWaiting(Number.isSafeInteger(now)?now:0)})`;

// The first concurrent pilot is deliberately narrower than the regular
// scheduler: independently approved ordinary public objective text only.
// Exact identity/receipt, no native tool, source writer or owner assignment.
export const parallelObjectiveSql=j=>`(${j}.id LIKE 'gc-objective-%' AND length(${j}.id)=53
 AND substr(${j}.id,14) NOT GLOB '*[^a-f0-9]*'
 AND ${j}.employee IN ('Jane','Jesse','Gale','Gus','Saul','Hank')
 AND ${j}.kind IN ('research','plan','checklist')
 AND ${j}.human_review='not_recorded' AND ${j}.output IS NULL AND ${j}.output_sha256 IS NULL AND ${j}.actual_model IS NULL
 AND EXISTS(SELECT 1 FROM hud_project_objective_assignments a WHERE a.job_id=${j}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_owner_canonical_assignments a WHERE a.job_id=${j}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_chat_work_assignments a WHERE a.job_id=${j}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_github_patch_task_sources a WHERE a.job_id=${j}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_github_patch_jobs a WHERE a.job_id=${j}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests a WHERE a.job_id=${j}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_repo_worktrees a WHERE a.job_id=${j}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests a WHERE a.job_id=${j}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_terminal_requests_v2 a WHERE a.job_id=${j}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_supervisor_reviews a WHERE a.reviewer_id=${j}.id))`;
// One explicit, already-authorized primary is necessary. This guard is
// reused by producer and claim selection; no worker capability is persisted
// or inferred from ordinary cron/owner calls.
export const parallelChatFreeSql="NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running'))";
export const parallelUnknownFreeSql="NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state='uncertain')";
export async function parallelPrimary(db,now){
 return db.prepare(`SELECT j.id,j.employee,c.provider,c.connection_id FROM hud_cloud_workforce_jobs j
  JOIN hud_hosted_workforce_claims c ON c.job_id=j.id
  WHERE j.state='running' AND c.authorized_at>0 AND c.expires_at>?
  AND ${parallelObjectiveSql('j')}
  AND (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='running')=1
  AND ${parallelUnknownFreeSql} AND ${parallelChatFreeSql}
  AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
  AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at<=? AND expires_at>?)`).bind(now,now-120000,now,now,now).first();
}
const samePrimary=(a,b)=>a&&b&&a.id===b.id&&a.employee===b.employee&&a.provider===b.provider&&a.connection_id===b.connection_id;
const parallelOrdinaryJob=(j,primary)=>/^gc-objective-[a-f0-9]{40}$/.test(j?.id||'')&&
 ['Jane','Jesse','Gale','Gus','Saul','Hank'].includes(j.employee)&&j.employee!==primary.employee&&['research','plan','checklist'].includes(j.kind);
const STATES=new Set(['stopped','standing_inactive','worker_contact_stale','queue_busy','owner_request_waiting','background_capacity_exhausted','project_inactive','project_link_capacity','source_unavailable','no_fresh_approved_objective','already_attempted','objective_queued','admission_changed','artifact_tool_unavailable','artifact_execution_pending']);
async function record(db,now,state,queued=false,sourceCommit=null,seriesApprovedAt=null){
 if(!STATES.has(state))throw Error('objective_state_invalid');
 await db.prepare(`INSERT INTO hud_project_objective_clock(id,observed_at,result_state,source_commit,series_approved_at) VALUES(1,?,?,?,?)
 ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at,result_state=excluded.result_state,source_commit=excluded.source_commit,series_approved_at=excluded.series_approved_at WHERE hud_project_objective_clock.observed_at<=excluded.observed_at`).bind(now,state,sourceCommit,seriesApprovedAt).run();
 return {state,queued};
}
const attemptsSql=attemptCount();
export async function maintainObjectiveWork(env,now=Date.now(),backgroundLimit=HOSTED_BACKGROUND_DAILY,send=fetch,clock=null,parallel=null){
 const db=env.DB;if(!safeTime(now)||!Number.isSafeInteger(backgroundLimit)||backgroundLimit<1||backgroundLimit>HOSTED_BACKGROUND_DAILY)return {state:'invalid_context',queued:false};
 // Never revive a queued task after the project/series changed. No started,
 // authorized, uncertain or saved result is touched.
 await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='objective_scope_changed'
 WHERE ${objectiveJobSql('hud_cloud_workforce_jobs.id')} AND state='queued' AND started_at IS NULL AND NOT ${objectiveAdmissionSql('hud_cloud_workforce_jobs.id',now)}`).bind(now).run();
 // Parallel scans have a narrower candidate set. Do not overwrite the
 // normal scheduler's cached negative result or truthfully active status.
 const done=(s,q=false)=>parallel?{state:s,queued:q}:record(db,now,s,q);
 if(!await bootstrapMode(db)||(await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first())?.enabled!==1)return done('stopped');
 const z=await db.prepare('SELECT source_commit,approved_at,expires_at FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at<=? AND expires_at>?').bind(now,now).first();
 if(!z||!SHA.test(z.source_commit||''))return done('standing_inactive');
 // Earlier serial maintenance may overlap a newer authenticated VPS heartbeat.
 // Re-read time, never loosen the 120-second freshness or accept future data.
 if(typeof clock==='function')now=Math.max(now,clock());
 if(!safeTime(now)||now>=z.expires_at)return done('standing_inactive');
 if(!await db.prepare('SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?').bind(now-120000,now).first())return done('worker_contact_stale');
 const commit=env.ROVOR_HUD_RELEASE_SHA;
 const pending=await db.prepare(`SELECT a.job_id,a.canonical_job_id,a.task_id,a.task_revision,a.validated_release_sha FROM hud_project_objective_assignments a
  JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id WHERE j.state='queued' AND j.started_at IS NULL LIMIT 1`).first();
 if(pending&&pending.validated_release_sha!==commit){
  if(!SHA.test(commit||''))return done('source_unavailable');
  let current,verified;
  try{const {tasks,routing}=await fetchCanonicalQueue(commit,send);verified=await verifiedNativeObjectives(env,tasks,routing,commit,now);current=await objectiveCandidates(tasks,routing,commit,z.approved_at,now,verified,z.expires_at);}catch{return done('source_unavailable');}
  const same=isServiceCatalogFollowthrough(pending.task_id)?await revalidateServiceCatalogFollowthrough(db,pending,now):isServiceCoverage(pending.task_id)?await revalidateServiceCoverage(db,pending,now):isVisualStudy(pending.task_id)?await revalidateVisualStudy(env,pending,now):isWalterContinuation(pending.task_id)?await revalidateWalterContinuation(db,pending,verified,current):current.some(c=>c.job.id===pending.job_id&&c.canonical_job_id===pending.canonical_job_id&&c.job.task_id===pending.task_id&&c.revision===pending.task_revision);
  if(same){
   await db.prepare(`UPDATE hud_project_objective_assignments SET validated_release_sha=? WHERE job_id=? AND validated_release_sha=?
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.id=hud_project_objective_assignments.job_id AND j.state='queued' AND j.started_at IS NULL)`).bind(commit,pending.job_id,pending.validated_release_sha).run();
   return done('queue_busy');
  }
  await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='objective_source_revoked' WHERE id=? AND state='queued' AND started_at IS NULL`).bind(now,pending.job_id).run();
  return done('admission_changed');
 }
 // A generated campaign 429 is not a new assignment and must retain the
 // original receipt. Revalidate the exact public packet on a new release
 // only after a definitive authorized upstream rejection with no output.
 if(SHA.test(commit||'')){
  const {results:limited}=await db.prepare(`SELECT a.job_id,a.task_id,a.validated_release_sha
   FROM hud_project_objective_assignments a JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id
   JOIN hud_hosted_workforce_claims cl ON cl.job_id=j.id
   JOIN hud_hosted_workforce_rejections r ON r.job_id=j.id AND r.route=cl.route AND r.rerouted=0
   JOIN hud_hosted_rate_limit_evidence e ON e.job_id=j.id AND e.lease_digest=cl.lease_digest AND e.rejected_at=r.rejected_at
   WHERE a.task_id LIKE 'service-catalog-campaign-%' AND a.series_approved_at=? AND a.validated_release_sha<>?
   AND j.state='failed' AND j.error_code='chat_rate_limited' AND j.output IS NULL AND j.output_sha256 IS NULL AND cl.authorized_at IS NOT NULL
   AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
   ORDER BY j.finished_at LIMIT 8`).bind(z.approved_at,commit).all();
  for(const row of limited)if(isServiceCatalogFollowthrough(row.task_id)&&await revalidateServiceCatalogFollowthrough(db,row,now)){
   await db.prepare(`UPDATE hud_project_objective_assignments SET validated_release_sha=? WHERE job_id=? AND validated_release_sha=? AND series_approved_at=?
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j JOIN hud_hosted_workforce_claims c ON c.job_id=j.id JOIN hud_hosted_workforce_rejections r ON r.job_id=j.id AND r.route=c.route AND r.rerouted=0 JOIN hud_hosted_rate_limit_evidence e ON e.job_id=j.id AND e.lease_digest=c.lease_digest AND e.rejected_at=r.rejected_at
     WHERE j.id=hud_project_objective_assignments.job_id AND j.state='failed' AND j.error_code='chat_rate_limited' AND j.output IS NULL AND j.output_sha256 IS NULL AND c.authorized_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id))`).bind(commit,row.job_id,row.validated_release_sha,z.approved_at).run();
  }
 }
 if(parallel){
  if(!samePrimary(await parallelPrimary(db,now),parallel)||
    await db.prepare("SELECT 1 FROM hud_cloud_workforce_jobs WHERE state='queued' LIMIT 1").first())return done('queue_busy');
 }else if(await db.prepare(`SELECT 1 FROM hud_cloud_workforce_jobs j WHERE state IN ('running','uncertain') OR (state='queued' AND NOT ${supervisorReviewJobSql('j.id')} AND NOT ${supervisorCorrectionJobSql('j.id')}) LIMIT 1`).first())return done('queue_busy');
 if(await db.prepare('SELECT 1 WHERE '+ownerWaiting(now)).first())return done('owner_request_waiting');
 // A model tool call is not a delivered file. Give the existing sandbox the
 // next slot and do not cache an exhausted backlog before its receipt exists.
 if(await db.prepare(`SELECT 1 FROM hud_project_objective_assignments a JOIN hud_native_python_requests n ON n.job_id=a.job_id JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id LEFT JOIN hud_native_python_effective_attempts x ON x.id=n.id JOIN hud_project_revisions p ON p.id=a.project_id AND p.revision=a.project_revision AND p.stage='active' WHERE p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND n.expires_at>? AND n.series_approved_at=? AND (x.id IS NULL OR x.state='running' AND x.expires_at>?) AND EXISTS(SELECT 1 FROM hud_native_python_contact WHERE id=1 AND observed_at BETWEEN ? AND ?) LIMIT 1`).bind(now,z.approved_at,now,now-120000,now).first())return done('artifact_execution_pending');
 const budget=await db.prepare('SELECT '+attemptsSql+' AS n').bind(now-DAY,now-DAY).first();
 if(!Number.isSafeInteger(budget?.n)||budget.n>=backgroundLimit)return done('background_capacity_exhausted');
 const projects=new Map();
 for(const project of [PROJECT,CLIENT_PROJECT,CREATIVE_PROJECT]){
  const p=await db.prepare(`SELECT revision,stage,priority,updated_at,CASE WHEN ${openMilestoneSql('p')} THEN 1 ELSE 0 END AS open_milestone FROM hud_project_revisions p WHERE id=? ORDER BY revision DESC LIMIT 1`).bind(project).first();
  if(p?.stage!=='active'||!Number.isSafeInteger(p.revision))continue;
  const links=await db.prepare('SELECT ('+projectCapacityLinksSql+') AS n').bind(project).first();
  if(Number.isSafeInteger(links?.n))projects.set(project,{p,links});
 }
 if(!projects.size)return done('project_inactive');
 if([...projects.values()].every(x=>x.links.n>=12))return done('project_link_capacity');
 if(!SHA.test(commit||''))return done('source_unavailable');
 const last=await db.prepare('SELECT result_state,observed_at FROM hud_project_objective_clock WHERE id=1 AND source_commit=? AND series_approved_at=?').bind(commit,z.approved_at).first();
 // Cache only the last actual discovery scan, not the last poll. Advancing
 // this watermark on cache hits can hide later evidence and makes the negative
 // result look freshly inspected. A full scan at least every five minutes
 // also covers mutable eligibility not represented by the event predicates.
 const freshNegativeScan=safeTime(last?.observed_at)&&last.observed_at<=now&&now-last.observed_at<300000;
 if(freshNegativeScan&&['no_fresh_approved_objective','already_attempted'].includes(last?.result_state)&&!await db.prepare(`SELECT 1 WHERE EXISTS(SELECT 1 FROM hud_native_python_effective_attempts x JOIN hud_native_python_requests n ON n.id=x.id JOIN hud_project_objective_assignments a ON a.job_id=n.job_id WHERE x.state IN ('complete','failed') AND x.finished_at>=?) OR EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.state IN ('needs_review','failed') AND j.finished_at>?) OR EXISTS(SELECT 1 FROM hud_project_recovered_templates r WHERE r.saved_at>=?) OR ${walterContinuationChangedSql} OR ${visualStudyChangedSql} OR ${serviceCoverageChangedSql} OR ${serviceCatalogFollowthroughChangedSql}`).bind(last.observed_at,last.observed_at,last.observed_at,last.observed_at,last.observed_at,last.observed_at,last.observed_at,last.observed_at,last.observed_at).first())return {state:last.result_state,queued:false};
 let candidates,verified;
 const started=Date.now();
 try{const {tasks,routing}=await fetchCanonicalQueue(commit,send);verified=parallel?new Map():await verifiedNativeObjectives(env,tasks,routing,commit,now);candidates=await objectiveCandidates(tasks,routing,commit,z.approved_at,now,verified,z.expires_at);}catch{return done('source_unavailable');}
 // Recheck live time and all mutable prerequisites in the *same atomic batch*
 // that inserts the existing job, project link and authorization receipt.
 const at=Math.max(now+Math.max(0,Date.now()-started),typeof clock==='function'?clock():now);
 let unavailable=false,capacity=false;
 const artifactReady=(at,staticEligible=false,campaignEligible=false)=>`EXISTS(SELECT 1 FROM hud_native_python_contact WHERE id=1 AND observed_at BETWEEN ${at-120000} AND ${at})
 AND EXISTS(SELECT 1 FROM hud_hosted_chat_presence p,json_each(CASE WHEN json_valid(p.models) THEN p.models ELSE '[]' END) model WHERE p.id=1 AND p.updated_at BETWEEN ${at-45000} AND ${at+5000} AND (model.value='groq/openai/gpt-oss-20b' ${staticEligible?"OR "+nativeStaticAlternativeRouteSql("model.value",campaignEligible?"1":"0"):""})
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state WHERE provider=substr(model.value,1,instr(model.value,'/')-1))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections WHERE route=model.value AND cooldown_until>${at})
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_holds WHERE route=model.value AND cooldown_until>${at}))
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id LEFT JOIN hud_native_python_effective_attempts x ON x.id=n.id WHERE n.expires_at>${at} AND (j.state IN ('queued','running','uncertain') OR j.state='needs_review' AND x.id IS NULL OR x.state='running' AND x.expires_at>${at}))
 AND ${activeNativeRequestsSql(at)}<511`;
 // Try the eligible canonical backlog first. A capacity- or tool-blocked
 // canonical artifact must not starve independent evidence-based work in
 // another project. Every generated candidate still passes its own exact
 // project, route, tool, owner-priority and atomic admission checks.
 async function* ordered(){
  yield* candidates.filter(c=>!c.anchor_only&&(!parallel||!c.artifact_type&&!c.dependencies?.length&&parallelOrdinaryJob(c.job,parallel)));
  if(parallel)return;
  if(!await db.prepare("SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain') LIMIT 1").first()&&!await pythonDemand(db,at,true)){
   const c=await walterContinuationCandidate(env,projects,candidates,verified,z,commit,at);
   if(c)yield c;
   const study=await visualStudyCandidate(env,projects,z,commit,at);if(study)yield study;
   const service=await serviceCoverageCandidate(env,projects,z,commit,at);if(service)yield service;
   const next=await serviceCatalogFollowthroughCandidate(env,projects,z,commit,at);if(next)yield next;
  }
 }
 for await(const c of ordered()){
  const j=c.job,project=c.project,scope=projects.get(project);
  if(!scope||scope.links.n>=12){capacity=true;continue;}
  const {p,links}=scope;
  const prior=await db.prepare('SELECT 1 FROM hud_cloud_workforce_jobs WHERE id IN (?,?) OR (task_id=? AND revision=?) LIMIT 1').bind(j.id,c.canonical_job_id,j.task_id,c.revision).first();
  if(prior){
   // An unchanged, still-approved objective may recover from a proven 429.
   // Revalidate the exact packet on this release; keep the original job and
   // project link. The hosted retry path owns cooldown, attempt and lease checks.
   await db.prepare(`UPDATE hud_project_objective_assignments SET validated_release_sha=?
    WHERE job_id=? AND canonical_job_id=? AND task_id=? AND task_revision=? AND objective=?
    AND project_id=? AND project_revision=? AND series_approved_at=? AND validated_release_sha<>?
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j JOIN hud_hosted_workforce_claims cl ON cl.job_id=j.id
     JOIN hud_hosted_workforce_rejections r ON r.job_id=j.id AND r.route=cl.route AND r.rerouted=0
     JOIN hud_hosted_rate_limit_evidence e ON e.job_id=j.id AND e.lease_digest=cl.lease_digest AND e.rejected_at=r.rejected_at
     WHERE j.id=hud_project_objective_assignments.job_id AND j.state='failed' AND j.error_code='chat_rate_limited'
     AND j.output IS NULL AND j.human_review='not_recorded' AND cl.authorized_at IS NOT NULL
     AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id))`)
    .bind(commit,j.id,c.canonical_job_id,j.task_id,c.revision,c.objective,project,p.revision,z.approved_at,commit).run();
   continue;
  }
  // Leave the final project file slot for a direct owner request. Other
  // valid objectives may still run, but do not consume a reserved file slot.
  if(c.artifact_type&&(links.n>=11||!await db.prepare('SELECT 1 WHERE '+artifactReady(at,isStaticNativePythonJob(j),isBazaarNativePythonJob(j))).first())){unavailable=true;continue;}
  const continuationGuard=c.continuation?walterContinuationQueueGuard(c,project,p.revision,z):c.visualStudy?visualStudyQueueGuard(c,project,p.revision,z):c.serviceCoverage?serviceCoverageQueueGuard(c,project,at):c.serviceCatalogFollowthrough?serviceCatalogFollowthroughQueueGuard(c,project,p.revision,z):null;
  const put=db.prepare(`INSERT OR IGNORE INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
   SELECT ?,?,?,?,?,?,?,?,?,'queued','not_recorded'
   WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND source_commit=? AND approved_at=? AND expires_at=? AND expires_at>?)
    AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
    AND EXISTS(SELECT 1 FROM hud_project_revisions WHERE id=? AND revision=? AND stage='active' AND revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=?))
    AND (${projectCapacityLinksSql})<${c.artifact_type?11:12}
    ${parallel?`AND ${parallelUnknownFreeSql} AND ${parallelChatFreeSql}
     AND (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='running')=1
     AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state='queued')
     AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs primary_job JOIN hud_hosted_workforce_claims cl ON cl.job_id=primary_job.id
      WHERE primary_job.id=? AND primary_job.employee<>? AND primary_job.state='running'
      AND cl.provider=? AND cl.connection_id=? AND cl.authorized_at>0 AND cl.expires_at>?
      AND ${parallelObjectiveSql('primary_job')})`:`AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j WHERE state IN ('running','uncertain') OR (state='queued' AND NOT ${supervisorReviewJobSql('j.id')} AND NOT ${supervisorCorrectionJobSql('j.id')}))`}
    AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id IN (?,?) OR (task_id=? AND revision=?))
    AND NOT ${ownerWaiting(at)}
    ${c.artifact_type?'AND '+artifactReady(at,isStaticNativePythonJob(j),isBazaarNativePythonJob(j)):''}
    ${continuationGuard?'AND '+continuationGuard.sql:''}
    ${c.dependencies?.length?`AND NOT EXISTS(SELECT 1 FROM json_each(?) dep WHERE NOT ${objectiveDependencyProofSql('dep',"'"+project+"'",p.revision,z.approved_at)})`:''}
    AND ${attemptsSql}<?`)
   .bind(j.id,j.task_id,j.employee,j.kind,j.title,j.prompt,j.source_commit,c.revision,at,z.source_commit,z.approved_at,z.expires_at,at,at-120000,at,project,p.revision,project,project,...(parallel?[parallel.id,j.employee,parallel.provider,parallel.connection_id,at]:[]),j.id,c.canonical_job_id,j.task_id,c.revision,...(continuationGuard?.args||[]),...(c.dependencies?.length?[JSON.stringify(c.dependencies)]:[]),at-DAY,at-DAY,backgroundLimit);
  const receipt=db.prepare(`INSERT INTO hud_project_objective_assignments(job_id,project_id,project_revision,series_approved_at,objective,task_id,task_revision,source_commit,canonical_job_id,validated_release_sha,queued_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE changes()=1`).bind(j.id,project,p.revision,z.approved_at,c.objective,j.task_id,c.revision,j.source_commit,c.canonical_job_id,commit,at);
  const link=db.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) SELECT ?,?,? WHERE changes()=1').bind(project,j.id,at);
  const writes=[put,receipt,link];
  if(c.artifact_type)writes.push(db.prepare(`INSERT INTO hud_native_python_requests(id,job_id,artifact_type,employee,created_at,series_approved_at,expires_at,project_id,project_revision)
   SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1`).bind(j.id.slice('gc-native-python-'.length),j.id,c.artifact_type,j.employee,at,z.approved_at,Math.min(z.expires_at,at+DAY),project,p.revision));
  // Store exact dependency identities in the same transaction as the job and link.
  if(c.dependencies?.length)writes.push(db.prepare(`INSERT INTO hud_project_objective_dependency_receipts(job_id,evidence) SELECT ?,? WHERE changes()=1`).bind(j.id,JSON.stringify(c.dependencies)));
  if(c.continuation)writes.push(db.prepare(`INSERT INTO hud_walter_continuations(job_id,project_id,project_revision,series_approved_at,anchor_job_id,artifact_sha256,reviewer_id,review_sha256,memory_refs,memory_checked_at,queued_at) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE changes()=1`)
   .bind(j.id,project,p.revision,z.approved_at,c.continuation.anchor_job_id,c.continuation.artifact_sha256,c.continuation.reviewer_id,c.continuation.review_sha256,c.continuation.memory_refs,c.continuation.memory_checked_at,at));
  if(c.visualStudy){const v=c.visualStudy;writes.push(db.prepare(`INSERT INTO hud_project_visual_studies(job_id,project_id,project_revision,series_approved_at,source_job_id,source_sha256,reviewer_id,review_sha256,verdict,design_key,queued_at) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE changes()=1`).bind(j.id,project,p.revision,z.approved_at,v.source_job_id,v.source_sha256,v.reviewer_id,v.review_sha256,v.verdict,v.design_key,at));}
  const rows=await db.batch(writes);
  if(rows[0]?.meta?.changes!==1)return done('admission_changed');
  if(rows.slice(1).some(r=>r?.meta?.changes!==1))throw Error('objective_receipt_unconfirmed');
  return record(db,at,'objective_queued',true,commit,z.approved_at);
 }
 return unavailable?done('artifact_tool_unavailable'):capacity?done('project_link_capacity'):parallel?done('no_fresh_approved_objective'):record(db,now,candidates.length?'already_attempted':'no_fresh_approved_objective',false,commit,z.approved_at);
}

// A valid file digest is not independent approval. Only Walter's exact
// verified decision (and the absence of a deterministic quality finding)
// authorizes an owner-facing completed stage.
async function objectiveArtifactReview(db,job,sha){
 const r=await db.prepare(`SELECT sr.reviewer_id,verdict.output,verdict.output_sha256,verdict.error_code,
  CASE WHEN ${supervisorQualityFindingSql('sr')} THEN 1 ELSE 0 END AS quality_rejected
  FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs verdict ON verdict.id=sr.reviewer_id
  JOIN hud_cloud_workforce_jobs parent ON parent.id=sr.parent_job_id AND parent.output_sha256=sr.parent_output_sha256
  WHERE sr.parent_job_id=? AND sr.artifact_sha256=? AND ${supervisorReviewProofSql('sr')}
  ORDER BY verdict.finished_at DESC LIMIT 1`).bind(job,sha).first();
 if(!r||typeof r.output!=='string'||!(/^[a-f0-9]{64}$/).test(r.output_sha256||'')||await hash(r.output)!==r.output_sha256||walterVerdict(r.output)!==r.error_code)return {state:'pending'};
 return {state:r.error_code==='walter_accepted'&&!r.quality_rejected?'accepted':'changes_requested',reviewer_id:r.reviewer_id,review_sha:r.output_sha256};
}
// A saved deterministic replacement is a real private file, not a successful
// model receipt or an independent model decision. Preserve both outcomes and
// verify the stored file through the same download path before displaying it.
async function objectiveRecoveredFile(db,row,now){
 if(!['failed','needs_review'].includes(row.state)||row.human_review==='failed')return null;
 const r=await db.prepare(`SELECT id,title,artifact_type,sha256,bytes,saved_at,task_id,recipe_version
 FROM hud_project_failed_artifact_recoveries WHERE failed_job_id=? AND task_id=? AND task_revision=? AND project_id=? AND project_revision=? AND saved_at BETWEEN ? AND ? ORDER BY saved_at DESC LIMIT 1`)
  .bind(row.job_id,row.task_id,row.task_revision,row.project_id,row.project_revision,now-86400000,now).first();
 if(!r||!(/^[a-f0-9]{32}$/.test(r.id||'')&&/^[a-f0-9]{64}$/.test(r.sha256||''))||!['html','csv'].includes(r.artifact_type)||
  !Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>22000||!safeTime(r.saved_at)||r.saved_at<now-86400000||r.saved_at>now||typeof r.title!=='string'||r.title.trim()!==r.title||r.title.length<3||r.title.length>180||secret.test(r.title)||/[{}<>\x00-\x1f\x7f]|[a-f0-9]{24,}/i.test(r.title))return null;
 const f=await recoveredTemplateFile(db,r.id,r.sha256);
 if(!f||f.status!==200||f.headers.get('X-ROVOR-Artifact-SHA256')!==r.sha256||f.headers.get('Content-Type')!=='text/'+r.artifact_type+'; charset=utf-8'||(await f.arrayBuffer()).byteLength!==r.bytes)return null;
 const recipe=servicePageRecoveryRecipe(r.task_id,r.recipe_version),review=recipe?await recoveredServiceReview(db,r,recipe).catch(()=>null):null;
 const reviewState=recipe?(review?.verified&&review.verdict==='walter_accepted'?'accepted':review?.verified&&review.verdict==='walter_escalated'?'changes_requested':'pending'):null;
 return {verified:true,inference_used:false,id:r.id,title:reviewState==='accepted'?r.title.replace(' · review pending',''):r.title,artifact_type:r.artifact_type,sha256:r.sha256,bytes:r.bytes,saved_at:r.saved_at,...(reviewState?{review_state:reviewState}:{})};
}
export async function objectiveWorkStatus(db,now=Date.now()){
 const clock=await db.prepare('SELECT observed_at,result_state FROM hud_project_objective_clock WHERE id=1').first();
 const row=await db.prepare(`SELECT a.job_id,a.objective,a.task_id,a.task_revision,a.project_id,a.project_revision,a.queued_at,j.state,j.human_review,j.employee,j.title,
  CASE WHEN j.state='needs_review' AND j.human_review<>'failed' AND length(j.output_sha256)=64 AND EXISTS(
   SELECT 1 FROM hud_hosted_workforce_usage u JOIN hud_hosted_workforce_claims c ON c.job_id=u.job_id
   WHERE u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model
   AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND u.recorded_at=j.finished_at
   AND c.actual_model=u.actual_model AND c.route=u.requested_model AND c.provider=u.provider AND c.authorized_at>0 AND c.authorized_at<=u.recorded_at) THEN 1 ELSE 0 END AS positive
 FROM hud_project_objective_assignments a JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id
 JOIN hud_project_assignment_links l ON l.job_id=a.job_id AND l.project_id=a.project_id
 WHERE a.task_id NOT LIKE 'service-catalog-%' OR j.state IN ('queued','running','uncertain')
 ORDER BY a.queued_at DESC LIMIT 1`).first();
 const native=row&&/^gc-native-python-[a-f0-9]{32}$/.test(row.job_id);
 const valid=row&&GOALS.has(row.objective)&&(/^gc-objective-[a-f0-9]{40}$/.test(row.job_id)||native)&&(/^[a-z0-9][a-z0-9-]{0,149}$/.test(row.task_id)||isServiceCatalogFollowthrough(row.task_id))&&REV.test(row.task_revision)&&safeTime(row.queued_at)&&['queued','running','uncertain','failed','needs_review'].includes(row.state)&&['not_recorded','passed','failed'].includes(row.human_review);
 const display=valid&&native&&ARTIFACT_EMPLOYEES.has(row.employee)&&typeof row.title==='string'&&row.title.trim()===row.title&&row.title.length>2&&row.title.length<=180&&!secret.test(row.title)&&!/[{}<>\x00-\x1f\x7f]|[a-f0-9]{24,}|\b(?:password|credential|api key|private key|secret)\b/i.test(row.title)?{display_employee:row.employee,display_title:row.title}:{};
 let artifact=null;
 if(valid&&native){
  const id=row.job_id.slice('gc-native-python-'.length);
  try{
   const r=await readNativePython({DB:db},id,now),value=r.body;
   if(r.status===200&&value.job_id===row.job_id&&PYTHON_KINDS.includes(value.artifact_type)&&['submitted','running','failed','uncertain','complete'].includes(value.state)){
    const verified=value.state==='complete'&&row.positive===1&&value.inference_used===true&&value.cost_usd===0&&/^[a-f0-9]{64}$/.test(value.artifact_sha256||'')&&Number.isSafeInteger(value.artifact_bytes)&&value.artifact_bytes>0;
    artifact={artifact_type:value.artifact_type,artifact_state:value.state==='complete'&&!verified?'uncertain':value.state,artifact_verified:verified,...(verified?{artifact_sha256:value.artifact_sha256,artifact_bytes:value.artifact_bytes}:{})};
    if(verified){
     const decision=await objectiveArtifactReview(db,row.job_id,value.artifact_sha256);
     artifact.artifact_review_state=decision.state;
     if(decision.state==='changes_requested'){
      // A single exact approved correction is a separate file; never use
      // the old rejected digest as its download or completion evidence.
      const corrected=await db.prepare(`SELECT n.id,n.job_id FROM hud_supervisor_corrections sc JOIN hud_native_python_requests n ON n.job_id=sc.job_id
       WHERE sc.reviewer_id=? AND sc.review_sha256=? AND n.artifact_type=?`).bind(decision.reviewer_id,decision.review_sha,value.artifact_type).first();
      if(corrected&&/^gc-native-python-[a-f0-9]{32}$/.test(corrected.job_id||'')&&corrected.id===corrected.job_id.slice('gc-native-python-'.length)){
       const c=await readNativePython({DB:db},corrected.id,now),v=c.body;
       if(c.status===200&&v.job_id===corrected.job_id&&v.state==='complete'&&v.artifact_type===value.artifact_type&&v.inference_used===true&&v.cost_usd===0&&/^[a-f0-9]{64}$/.test(v.artifact_sha256||'')&&Number.isSafeInteger(v.artifact_bytes)&&v.artifact_bytes>0){
        const review=await objectiveArtifactReview(db,corrected.job_id,v.artifact_sha256);
        artifact.artifact_review_state=review.state;
        if(review.state==='accepted')artifact={...artifact,artifact_delivery_job_id:corrected.job_id,artifact_sha256:v.artifact_sha256,artifact_bytes:v.artifact_bytes};
       }
      }
     }
    }
   }
  }catch{}
  artifact??={artifact_state:'unknown',artifact_verified:false};
 }
 const recovery=valid?await objectiveRecoveredFile(db,row,now).catch(()=>null):null;
 // A new assignment must not erase the most recently saved private file.
 // Use exact linked objective identity, not an arbitrary recovery or job title.
 let latestRecovery=null;
 try{
  const latest=await db.prepare(`SELECT a.job_id,a.task_id,a.task_revision,a.project_id,a.project_revision,j.state
   FROM hud_project_failed_artifact_recoveries r JOIN hud_project_objective_assignments a ON a.job_id=r.failed_job_id AND a.task_id=r.task_id AND a.task_revision=r.task_revision AND a.project_id=r.project_id AND a.project_revision=r.project_revision
   JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.state IN ('failed','needs_review') AND j.human_review<>'failed'
   JOIN hud_project_assignment_links l ON l.project_id=a.project_id AND l.job_id=j.id
   WHERE a.task_id NOT LIKE 'service-catalog-%' AND r.saved_at BETWEEN ? AND ? ORDER BY r.saved_at DESC,r.id LIMIT 1`).bind(now-86400000,now).first();
  if(latest){
   const file=latest.job_id===row?.job_id?recovery:await objectiveRecoveredFile(db,latest,now);
   if(file)latestRecovery={job_id:latest.job_id,state:latest.state,recovery:file};
  }
 }catch{}
 return {last_check:clock&&safeTime(clock.observed_at)&&STATES.has(clock.result_state)?clock:null,last_assignment:valid?{job_id:row.job_id,objective:row.objective,task_id:row.task_id,task_revision:row.task_revision,queued_at:row.queued_at,state:row.state,human_review:row.human_review,positive_zero_cost_receipt:row.positive===1,...display,...(artifact||{}),...(recovery?{recovery}:{})}:null,...(latestRecovery?{latest_recovery:latestRecovery}:{})};
}

// On an explicit owner request, read the current reviewed task feed and
// discriminate true job records from ready but not yet admitted assignments.
// This is a projection, not another scheduler or any inference.
export async function objectiveTeamPlan(env,now=Date.now(),send=fetch){
 const db=env.DB,commit=env.ROVOR_HUD_RELEASE_SHA;
 if(!SHA.test(commit||'')||!safeTime(now))return null;
 const series=await db.prepare('SELECT approved_at,expires_at FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at>?').bind(now).first();
 if(!series)return null;
 const {tasks,routing}=await fetchCanonicalQueue(commit,send);
 const candidates=await objectiveCandidates(tasks,routing,commit,series.approved_at,now,await verifiedNativeObjectives(env,tasks,routing,commit,now),series.expires_at);
 const project=await db.prepare('SELECT revision,stage FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1').bind(CREATIVE_PROJECT).first();
 if(project?.stage!=='active')return null;
 const plan=[];
 for(const c of candidates.filter(v=>v.project===CREATIVE_PROJECT).slice(0,8)){
  const row=await db.prepare('SELECT id,state FROM hud_cloud_workforce_jobs WHERE id IN (?,?) OR (task_id=? AND revision=?) ORDER BY created_at DESC LIMIT 1').bind(c.job.id,c.canonical_job_id,c.job.task_id,c.revision).first();
  plan.push({employee:c.job.employee,title:c.job.title,task_id:c.job.task_id,state:row?.state??'ready',job_id:row?.id??null});
 }
 return {source:'reviewed_canonical_team_plan',project_id:CREATIVE_PROJECT,release_sha:commit,observed_at:now,assignments:plan};
}
const directHex=(value,len)=>typeof value==='string'&&value.length===len&&/^[a-f0-9]+$/.test(value);
const directTime=value=>Number.isSafeInteger(value)&&value>0;
const directDigest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
const directRole=value=>['Mike','Jane','Jesse','Gale','Gus','Saul','Hank'].includes(value);
const safePath=value=>typeof value==='string'&&value.length>0&&value.length<=200&&!/[\\\x00-\x1f\x7f]/.test(value)&&value.split('/').every(x=>x&&x!=='.'&&x!=='..');
export function directAuthorityFresh(p,now){
 return !!p&&directTime(now)&&directHex(p.currentHead,40)&&directTime(p.observedAt)&&directTime(p.checkedAt)&&directTime(p.catchupCheckedAt)&&directTime(p.proofExpiresAt)&&
 p.observedAt<=p.catchupCheckedAt&&p.catchupCheckedAt<=p.checkedAt&&p.checkedAt<=now&&now-p.observedAt<=45000&&p.proofExpiresAt>now&&p.proofExpiresAt<=p.checkedAt+10000&&p.proofExpiresAt<=p.observedAt+45000;
}
export async function materializeDirectAuthority(db,proof,now){
 if(!directAuthorityFresh(proof,now))return null;
 const load=async tuple=>{
  if(!tuple||!/^gc-patch-src-[a-f0-9]{40}$/.test(tuple.job_id??'')||tuple.task_id!=='patch-'+tuple.job_id.slice(13)||
    !directHex(tuple.request_id,64)||!directHex(tuple.session_sha256,64)||!safePath(tuple.path)||tuple.base_commit!==proof.currentHead||
    !directHex(tuple.blob_sha,40)||!directHex(tuple.snippet_sha256,64)||!directHex(tuple.prompt_sha256,64)||!directHex(tuple.series_source_commit,40)||
    !Number.isSafeInteger(tuple.start_line)||tuple.start_line<1||!Number.isSafeInteger(tuple.end_line)||tuple.end_line<tuple.start_line||
    !directRole(tuple.employee)||tuple.kind!=='code_review'||tuple.job_actual_model!==null||!['queued','running'].includes(tuple.job_state)||
    !directTime(tuple.series_approved_at)||!directTime(tuple.series_expires_at)||tuple.series_approved_at>now||tuple.series_expires_at<=now||
    !directTime(tuple.request_created_at)||!directTime(tuple.request_expires_at)||tuple.request_created_at>now||tuple.request_expires_at<=now||
    !directTime(tuple.source_authorized_at)||tuple.source_authorized_at!==tuple.job_created_at||tuple.job_created_at>now||
    tuple.source_authorized_at<tuple.series_approved_at)return null;
  const leaseFields=['job_started_at','lease_digest','lease_expires_at','authorized_at','route','provider','connection_id','actual_model'];
  if(tuple.job_state==='queued'&&leaseFields.some(k=>tuple[k]!==null))return null;
  if(tuple.job_state==='running'&&(!directTime(tuple.job_started_at)||tuple.job_started_at>now||!directHex(tuple.lease_digest,64)||!directTime(tuple.lease_expires_at)||tuple.lease_expires_at<=now||
     (tuple.authorized_at!==null&&(!directTime(tuple.authorized_at)||tuple.authorized_at<tuple.job_started_at||tuple.authorized_at>now))||
     ![tuple.route,tuple.provider,tuple.connection_id,tuple.actual_model].every(v=>typeof v==='string'&&v.length>0)||tuple.route!==tuple.provider+'/'+tuple.actual_model))return null;
  const row=await db.prepare("SELECT j.prompt,s.snippet,r.request_text FROM hud_cloud_workforce_jobs j JOIN hud_github_patch_task_sources s ON s.job_id=j.id JOIN hud_direct_source_requests r ON r.job_id=j.id AND r.id=? WHERE j.id=?").bind(tuple.request_id,tuple.job_id).first();
  if(!row||typeof row.prompt!=='string'||row.prompt.length>4000||typeof row.snippet!=='string'||!row.snippet||typeof row.request_text!=='string'||!row.request_text||
     await directDigest(row.prompt)!==tuple.prompt_sha256||await directDigest(row.snippet)!==tuple.snippet_sha256)return null;
  let packet;try{const at=row.prompt.indexOf('\n');if(at<0)return null;packet=JSON.parse(row.prompt.slice(at+1));}catch{return null;}
  if(packet?.repository_source_v1!==true||packet.path!==tuple.path||packet.base_commit!==tuple.base_commit||packet.blob_sha!==tuple.blob_sha||
    packet.source_excerpt!==row.snippet||packet.objective!==row.request_text||packet.author!==tuple.employee||
    ['native_tool_call','native_direct_source_v2','autonomous_native','autonomous_functional','functional_corrective','corrective_attempt'].some(k=>Object.hasOwn(packet,k)))return null;
  return Object.freeze({...tuple,job_prompt:row.prompt,source_excerpt:row.snippet,request_text:row.request_text});
 };
 try{
  const candidate=await load(proof.candidate),primary=proof.primary===null?null:await load(proof.primary);
  if(!candidate||proof.primary!==null&&!primary||primary&&(primary.job_id===candidate.job_id||primary.request_id===candidate.request_id||primary.employee===candidate.employee||primary.path===candidate.path))return null;
  return Object.freeze({...proof,candidate,primary});
 }catch{return null;}
}
export const directAuthorAttestation=t=>({stage:'source_author',request_id:t.request_id,source_path:t.path,base_commit:t.base_commit,blob_sha:t.blob_sha,snippet_sha256:t.snippet_sha256});
// Bounded SQL fragment, only internal materialized authority with known exact tuple.
// Expected row lease overrides used only for optional primary postclaim/postauth.
export function directAuthorRowGate(alias,t,now,expected={}){
 if(!['candidate_job','primary_job','j','other'].includes(alias)||!t?.job_prompt||!directTime(now))throw Error('parallel_direct_gate_invalid');
 const a=alias,e={...t,...expected},lease=e.job_state==='running';
 const sql=a+".id=? AND "+a+".task_id=? AND "+a+".employee=? AND "+a+".kind=? AND "+a+".prompt=? AND "+a+".source_commit=? AND "+a+".created_at=? AND "+a+".started_at IS ? AND "+a+".state=? AND "+a+".human_review='not_recorded' AND "+a+".actual_model IS NULL AND "+a+".output IS NULL AND "+a+".output_sha256 IS NULL AND "+a+".finished_at IS NULL AND "+a+".error_code IS NULL AND "+a+".reviewed_at IS NULL"+
 " AND EXISTS(SELECT 1 FROM hud_github_patch_task_sources s JOIN hud_direct_source_requests r ON r.job_id=s.job_id JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 WHERE s.job_id="+a+".id AND s.path=? AND s.base_commit=? AND s.blob_sha=? AND s.snippet_sha256=? AND s.snippet=? AND s.start_line=? AND s.end_line=? AND s.authorized_at=? AND r.id=? AND r.session_sha256=? AND r.target='repository_source_v1' AND r.request_text=? AND r.state='queued' AND r.error_code IS NULL AND r.series_approved_at=? AND r.created_at=? AND r.expires_at=? AND r.expires_at>? AND z.approved_at=r.series_approved_at AND z.source_commit=? AND z.expires_at=? AND z.expires_at>? AND NOT EXISTS(SELECT 1 FROM hud_direct_source_request_aliases u WHERE u.request_id=r.id))"+
 " AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id="+a+".id) AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_usage u WHERE u.job_id="+a+".id) AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections u WHERE u.job_id="+a+".id) AND NOT EXISTS(SELECT 1 FROM hud_hosted_retry_history u WHERE u.job_id="+a+".id) AND NOT EXISTS(SELECT 1 FROM hud_direct_source_attempt_outcomes u WHERE u.job_id="+a+".id OR u.request_id=?) AND NOT EXISTS(SELECT 1 FROM hud_native_source_attempt_outcomes u WHERE u.job_id="+a+".id)"+
 (lease?" AND EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c WHERE c.job_id="+a+".id AND c.lease_digest=? AND c.expires_at=? AND c.expires_at>? AND c.authorized_at IS ? AND c.route=? AND c.provider=? AND c.connection_id=? AND c.actual_model=?)":" AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c WHERE c.job_id="+a+".id)");
 const args=[t.job_id,t.task_id,t.employee,t.kind,t.job_prompt,t.base_commit,t.job_created_at,e.job_started_at,e.job_state,t.path,t.base_commit,t.blob_sha,t.snippet_sha256,t.source_excerpt,t.start_line,t.end_line,t.source_authorized_at,t.request_id,t.session_sha256,t.request_text,t.series_approved_at,t.request_created_at,t.request_expires_at,now,t.series_source_commit,t.series_expires_at,now,t.request_id,...(lease?[e.lease_digest,e.lease_expires_at,now,e.authorized_at,e.route,e.provider,e.connection_id,e.actual_model]:[])];
 return {sql,args};
}
export function directCurrentGate(p,now){
 return {sql:"EXISTS(SELECT 1 FROM hud_native_repo_catchup c WHERE c.id=1 AND c.state='ready' AND c.observed_at=? AND c.checked_at=? AND CASE WHEN json_valid(c.snapshot) THEN json_extract(c.snapshot,'$.head_sha') END=? AND c.observed_at BETWEEN ? AND ?) AND ? > ?",
 args:[p.observedAt,p.catchupCheckedAt,p.currentHead,now-45000,now,p.proofExpiresAt,now]};
}
// Cheap hint only. No inference or GitHub calls from policy polling.
export async function directParallelHint(db,now,phase='claim',candidateId=null){
 const running=phase==='authorize'?2:1;
 const global=await db.prepare(`SELECT 1 AS ready WHERE
  (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
  AND (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='running')=?
  AND ${directPairIdleSql}
  AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
  AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at<=? AND expires_at>?)`).bind(running,now,now,now-120000,now,now,now).first();
 if(!global)return null;
 const secondary=phase==='authorize';
 return db.prepare(`SELECT p.id AS primaryId,p.employee AS employee,pc.provider,pc.connection_id,q.id AS candidateId
  FROM hud_cloud_workforce_jobs p JOIN hud_hosted_workforce_claims pc ON pc.job_id=p.id
  JOIN hud_github_patch_task_sources ps ON ps.job_id=p.id
  JOIN hud_cloud_workforce_jobs q ON q.id<>p.id AND q.employee<>p.employee
  JOIN hud_github_patch_task_sources qs ON qs.job_id=q.id AND qs.path<>ps.path AND qs.base_commit=ps.base_commit
  WHERE p.state='running' AND q.state=? AND pc.authorized_at>0 AND pc.expires_at>?
  AND p.id GLOB 'gc-patch-src-*' AND q.id GLOB 'gc-patch-src-*' AND length(p.id)=53 AND length(q.id)=53
  AND p.kind='code_review' AND q.kind='code_review'
  AND (p.employee IN ('Mike','Jane','Jesse','Gale','Gus','Saul','Hank')) AND (q.employee IN ('Mike','Jane','Jesse','Gale','Gus','Saul','Hank'))
  AND (? IS NULL OR q.id=?) ORDER BY q.created_at,q.id LIMIT 1`).bind(secondary?'running':'queued',now,candidateId,candidateId).first();
}
export const directPairIdleSql=`NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state='uncertain' OR (id LIKE 'wr-%' AND state IN ('queued','running')))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting' AND expires_at>?)
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting' AND expires_at>?)
 AND NOT EXISTS(SELECT 1 FROM hud_github_patch_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_github_native_releases WHERE state IN ('claimed','uncertain'))`;
export function directAuthorExclusiveSql(a){
 if(!['candidate_job','primary_job','j','other'].includes(a))throw Error('parallel_direct_alias_invalid');
 return `${a}.revision='v2'
 AND (SELECT COUNT(*) FROM hud_direct_source_requests r WHERE r.job_id=${a}.id AND r.state='queued' AND r.target='repository_source_v1' AND NOT EXISTS(SELECT 1 FROM hud_direct_source_request_aliases x WHERE x.request_id=r.id))=1
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_rate_limit_evidence x WHERE x.job_id=${a}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_github_patch_chat_edits x WHERE x.job_id=${a}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_owner_canonical_assignments x WHERE x.job_id=${a}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_chat_work_assignments x WHERE x.job_id=${a}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_project_objective_assignments x WHERE x.job_id=${a}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_direct_source_stages x WHERE x.stage_job_id=${a}.id OR x.continuation_job_id=${a}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_repo_worktrees x WHERE x.job_id=${a}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_github_patch_jobs x WHERE x.job_id=${a}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests x WHERE x.job_id=${a}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_terminal_requests_v2 x WHERE x.job_id=${a}.id)
 AND NOT EXISTS(SELECT 1 FROM hud_supervisor_reviews x WHERE x.reviewer_id=${a}.id)`;
}
export function directAuthorityBatchChecks(db,batchId,start,proof,now,{expected={},secondary=false,phase='claim',routeChecks=[]}={}){
 if(!Array.isArray(routeChecks)||routeChecks.length!==(secondary?2:1)||routeChecks.some(g=>!g||typeof g.sql!=='string'||!Array.isArray(g.args)))throw Error('parallel_direct_route_authority_invalid');
 const checks=[];
 function add(sql,args){checks.push(db.prepare('INSERT INTO hud_hosted_workforce_batch_checks(batch_id,gate_no) SELECT ?,? '+sql).bind(batchId,start+checks.length,...args));}
 const current=directCurrentGate(proof,now);
 add('WHERE '+current.sql,current.args);
 // Bootstrap is the durable registration authority. Match bootstrapMode
 // in this same atomic batch, rather than inheriting its earlier read.
 add(`WHERE EXISTS(SELECT 1 FROM hud_hosted_bootstrap_route b WHERE b.id=1 AND typeof(b.activated_at)='integer' AND b.activated_at BETWEEN 1 AND 9007199254740991)
  OR EXISTS(SELECT 1 FROM hud_hosted_cf_bootstrap_route b WHERE b.id=1 AND typeof(b.activated_at)='integer' AND b.activated_at BETWEEN 1 AND 9007199254740991)`,[]);
 for(const gate of routeChecks)add('WHERE '+gate.sql,gate.args);
 const currentRunning=secondary?(phase==='authorize'?2:1):1;
 add(`WHERE (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1 AND (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='running')=? AND ${directPairIdleSql} AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)`,[currentRunning,now,now,now-120000,now]);
 const rows=[['candidate_job',proof.candidate,expected],...(secondary?[['primary_job',proof.primary,{}]]:[])];
 for(const [a,tuple,override] of rows){
  const gate=directAuthorRowGate(a,tuple,now,override);
  add('FROM hud_cloud_workforce_jobs '+a+' WHERE '+gate.sql,gate.args);
  add('FROM hud_cloud_workforce_jobs '+a+' WHERE '+a+'.id=? AND '+directAuthorExclusiveSql(a),[tuple.job_id]);
 }
 return checks;
}
