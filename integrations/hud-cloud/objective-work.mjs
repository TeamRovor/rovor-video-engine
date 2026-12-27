import {attemptCount} from './attempt-budget.mjs';
import {projectCapacityLinksSql} from './project-link-capacity.mjs';
// The canonical GitHub queue already owns work. Promote a newly approved,
// public-safe objective packet into the existing D1 queue once, never invent
// private project prompts, replay old tasks, or create a second executor.
import {fetchCanonicalQueue,planApprovedJobs} from '../ghost-cloud/approved-feed.mjs';
import {bootstrapMode} from './hosted-bootstrap.mjs';
const PROJECT='a8c81b20-2dd6-4cf6-a839-881339d22901';
const DAY=86400000, SHA=/^[a-f0-9]{40}$/, REV=/^v(?:[2-9]|[1-9][0-9]+)$/;
const GOALS=new Set(['deliver-promised-work','win-qualified-clients','reduce-repeat-work','develop-content-engine']);
const safeTime=n=>Number.isSafeInteger(n)&&n>0;
const secret=/-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|AIza|sk-|xox[baprs]-)[A-Za-z0-9_-]{16,}|(?:api[_-]?key|access[_-]?token|password|secret)\s*[:=]\s*[^\s]{8,}/i;
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),x=>x.toString(16).padStart(2,'0')).join('');

// The original approved canonical packet, including task dependencies and
// capability constraints, is validated by the existing public job planner.
// Revision, rather than a new deploy SHA or elapsed time, is the identity.
export async function objectiveCandidates(tasks,routing,commit,approvedAt,now){
 if(!Array.isArray(tasks?.tasks)||tasks.tasks.length>500||!routing?.tasks||!SHA.test(commit)||!safeTime(approvedAt)||!safeTime(now))throw Error('objective_source_invalid');
 const eligible=tasks.tasks.filter(t=>{
  const at=Date.parse(t?.updated_at||''),p=t?.cloud_inference,r=routing.tasks[t?.id];
  return t?.status==='active'&&p?.approved_for_cloud===true&&p.data_class==='public_repository'&&REV.test(p.revision||'')&&
   GOALS.has(r?.objective)&&Number.isSafeInteger(t.priority)&&t.priority>0&&at>=now-7*DAY&&at<=now&&
   typeof p.prompt==='string'&&p.prompt.length<=4000&&!secret.test(p.prompt)&&!secret.test(t.title||'');
 }).sort((a,b)=>a.priority-b.priority||Date.parse(a.updated_at)-Date.parse(b.updated_at)||a.id.localeCompare(b.id));
 const out=[];
 for(const t of eligible.slice(0,30)){
  try{
   const [job]=await planApprovedJobs(tasks,routing,commit,[{task_id:t.id,revision:t.cloud_inference.revision}]);
   if(!job)continue;
   const id='gc-objective-'+(await hash(JSON.stringify([job.task_id,t.cloud_inference.revision]))).slice(0,40);
   out.push({job:{...job,id},canonical_job_id:job.id,revision:t.cloud_inference.revision,objective:routing.tasks[t.id].objective});
  }catch{} // An unsupported capability, missing dependency or bad packet isn't an approved runnable job.
 }
 return out;
}

// Exact receipt must remain linked to the same active project revision and
// original standing authorization at *both* claim and provider authorization.
export const objectiveAdmissionSql=(id,now,release=null)=>`(${id} NOT LIKE 'gc-objective-%' OR EXISTS(
 SELECT 1 FROM hud_project_objective_assignments a
 JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.task_id=a.task_id AND j.revision=a.task_revision AND j.source_commit=a.source_commit
 JOIN hud_project_assignment_links l ON l.job_id=a.job_id AND l.project_id=a.project_id
 JOIN hud_project_revisions p ON p.id=a.project_id AND p.revision=a.project_revision AND p.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at AND z.approved_at<=${Number.isSafeInteger(now)?now:0} AND z.expires_at>${Number.isSafeInteger(now)?now:0}
 WHERE a.job_id=${id} AND (${release===null?'1':SHA.test(release||'')?"a.validated_release_sha='"+release+"'":'0'}) AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)))`;
const ownerWaiting=(at)=>`(EXISTS(SELECT 1 FROM hud_pending_typed_work a JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at WHERE a.state='waiting' AND a.expires_at>${at} AND z.expires_at>${at})
 OR EXISTS(SELECT 1 FROM hud_direct_source_requests a JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at WHERE a.state='waiting' AND a.expires_at>${at} AND z.expires_at>${at}))`;
export const objectiveDispatchSql=(id,now)=>`(${id} NOT LIKE 'gc-objective-%' OR NOT ${ownerWaiting(Number.isSafeInteger(now)?now:0)})`;

const STATES=new Set(['stopped','standing_inactive','worker_contact_stale','queue_busy','owner_request_waiting','background_capacity_exhausted','project_inactive','project_link_capacity','source_unavailable','no_fresh_approved_objective','already_attempted','objective_queued','admission_changed']);
async function record(db,now,state,queued=false,sourceCommit=null,seriesApprovedAt=null){
 if(!STATES.has(state))throw Error('objective_state_invalid');
 await db.prepare(`INSERT INTO hud_project_objective_clock(id,observed_at,result_state,source_commit,series_approved_at) VALUES(1,?,?,?,?)
 ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at,result_state=excluded.result_state,source_commit=excluded.source_commit,series_approved_at=excluded.series_approved_at WHERE hud_project_objective_clock.observed_at<=excluded.observed_at`).bind(now,state,sourceCommit,seriesApprovedAt).run();
 return {state,queued};
}
const attemptsSql=attemptCount();
export async function maintainObjectiveWork(env,now=Date.now(),backgroundLimit=24,send=fetch,clock=null){
 const db=env.DB;if(!safeTime(now)||backgroundLimit!==24)return {state:'invalid_context',queued:false};
 // Never revive a queued task after the project/series changed. No started,
 // authorized, uncertain or saved result is touched.
 await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='objective_scope_changed'
 WHERE id LIKE 'gc-objective-%' AND state='queued' AND started_at IS NULL AND NOT ${objectiveAdmissionSql('hud_cloud_workforce_jobs.id',now)}`).bind(now).run();
 const done=(s,q=false)=>record(db,now,s,q);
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
  let current;
  try{const {tasks,routing}=await fetchCanonicalQueue(commit,send);current=await objectiveCandidates(tasks,routing,commit,z.approved_at,now);}catch{return done('source_unavailable');}
  const same=current.some(c=>c.job.id===pending.job_id&&c.canonical_job_id===pending.canonical_job_id&&c.job.task_id===pending.task_id&&c.revision===pending.task_revision);
  if(same){
   await db.prepare(`UPDATE hud_project_objective_assignments SET validated_release_sha=? WHERE job_id=? AND validated_release_sha=?
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.id=hud_project_objective_assignments.job_id AND j.state='queued' AND j.started_at IS NULL)`).bind(commit,pending.job_id,pending.validated_release_sha).run();
   return done('queue_busy');
  }
  await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='objective_source_revoked' WHERE id=? AND state='queued' AND started_at IS NULL`).bind(now,pending.job_id).run();
  return done('admission_changed');
 }
 if(await db.prepare("SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain') LIMIT 1").first())return done('queue_busy');
 if(await db.prepare('SELECT 1 WHERE '+ownerWaiting(now)).first())return done('owner_request_waiting');
 const budget=await db.prepare('SELECT '+attemptsSql+' AS n').bind(now-DAY,now-DAY).first();
 if(!Number.isSafeInteger(budget?.n)||budget.n>=backgroundLimit)return done('background_capacity_exhausted');
 const p=await db.prepare('SELECT revision,stage FROM hud_project_revisions WHERE id=? ORDER BY revision DESC LIMIT 1').bind(PROJECT).first();
 if(p?.stage!=='active'||!Number.isSafeInteger(p.revision))return done('project_inactive');
 const links=await db.prepare('SELECT ('+projectCapacityLinksSql+') AS n').bind(PROJECT).first();
 if(!Number.isSafeInteger(links?.n)||links.n>=12)return done('project_link_capacity');
 if(!SHA.test(commit||''))return done('source_unavailable');
 const last=await db.prepare('SELECT result_state FROM hud_project_objective_clock WHERE id=1 AND source_commit=? AND series_approved_at=?').bind(commit,z.approved_at).first();
 if(['no_fresh_approved_objective','already_attempted'].includes(last?.result_state))return record(db,now,last.result_state,false,commit,z.approved_at);
 let candidates;
 const started=Date.now();
 try{const {tasks,routing}=await fetchCanonicalQueue(commit,send);candidates=await objectiveCandidates(tasks,routing,commit,z.approved_at,now);}catch{return done('source_unavailable');}
 if(!candidates.length)return record(db,now,'no_fresh_approved_objective',false,commit,z.approved_at);
 // Recheck live time and all mutable prerequisites in the *same atomic batch*
 // that inserts the existing job, project link and authorization receipt.
 const at=Math.max(now+Math.max(0,Date.now()-started),typeof clock==='function'?clock():now);
 for(const c of candidates){
  const j=c.job;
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
    .bind(commit,j.id,c.canonical_job_id,j.task_id,c.revision,c.objective,PROJECT,p.revision,z.approved_at,commit).run();
   continue;
  }
  const put=db.prepare(`INSERT OR IGNORE INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
   SELECT ?,?,?,?,?,?,?,?,?,'queued','not_recorded'
   WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
    AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND source_commit=? AND approved_at=? AND expires_at=? AND expires_at>?)
    AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
    AND EXISTS(SELECT 1 FROM hud_project_revisions WHERE id=? AND revision=? AND stage='active' AND revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=?))
    AND (${projectCapacityLinksSql})<12
    AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
    AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id IN (?,?) OR (task_id=? AND revision=?))
    AND NOT ${ownerWaiting(at)}
    AND ${attemptsSql}<?`)
   .bind(j.id,j.task_id,j.employee,j.kind,j.title,j.prompt,j.source_commit,c.revision,at,z.source_commit,z.approved_at,z.expires_at,at,at-120000,at,PROJECT,p.revision,PROJECT,PROJECT,j.id,c.canonical_job_id,j.task_id,c.revision,at-DAY,at-DAY,backgroundLimit);
  const receipt=db.prepare(`INSERT INTO hud_project_objective_assignments(job_id,project_id,project_revision,series_approved_at,objective,task_id,task_revision,source_commit,canonical_job_id,validated_release_sha,queued_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE changes()=1`).bind(j.id,PROJECT,p.revision,z.approved_at,c.objective,j.task_id,c.revision,j.source_commit,c.canonical_job_id,commit,at);
  const link=db.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) SELECT ?,?,? WHERE changes()=1').bind(PROJECT,j.id,at);
  const rows=await db.batch([put,receipt,link]);
  if(rows[0]?.meta?.changes!==1)return done('admission_changed');
  if(rows[1]?.meta?.changes!==1||rows[2]?.meta?.changes!==1)throw Error('objective_receipt_unconfirmed');
  return record(db,at,'objective_queued',true,commit,z.approved_at);
 }
 return record(db,now,'already_attempted',false,commit,z.approved_at);
}

export async function objectiveWorkStatus(db){
 const clock=await db.prepare('SELECT observed_at,result_state FROM hud_project_objective_clock WHERE id=1').first();
 const row=await db.prepare(`SELECT a.job_id,a.objective,a.task_id,a.task_revision,a.queued_at,j.state,j.human_review,
  CASE WHEN j.state='needs_review' AND j.human_review<>'failed' AND length(j.output_sha256)=64 AND EXISTS(
   SELECT 1 FROM hud_hosted_workforce_usage u JOIN hud_hosted_workforce_claims c ON c.job_id=u.job_id
   WHERE u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model
   AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND u.recorded_at=j.finished_at
   AND c.actual_model=u.actual_model AND c.route=u.requested_model AND c.provider=u.provider AND c.authorized_at>0 AND c.authorized_at<=u.recorded_at) THEN 1 ELSE 0 END AS positive
 FROM hud_project_objective_assignments a JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id
 JOIN hud_project_assignment_links l ON l.job_id=a.job_id AND l.project_id=a.project_id ORDER BY a.queued_at DESC LIMIT 1`).first();
 const valid=row&&GOALS.has(row.objective)&&/^gc-objective-[a-f0-9]{40}$/.test(row.job_id)&&/^[a-z0-9][a-z0-9-]{0,149}$/.test(row.task_id)&&REV.test(row.task_revision)&&safeTime(row.queued_at)&&['queued','running','uncertain','failed','needs_review'].includes(row.state)&&['not_recorded','passed','failed'].includes(row.human_review);
 return {last_check:clock&&safeTime(clock.observed_at)&&STATES.has(clock.result_state)?clock:null,last_assignment:valid?{job_id:row.job_id,objective:row.objective,task_id:row.task_id,task_revision:row.task_revision,queued_at:row.queued_at,state:row.state,human_review:row.human_review,positive_zero_cost_receipt:row.positive===1}:null};
}
