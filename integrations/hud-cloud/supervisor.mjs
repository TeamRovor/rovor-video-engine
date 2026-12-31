import {catalogFocusAdmissionSql,retireQueuedCatalogWork} from './service-catalog-followthrough-policy.mjs';
import {CLOD_PROVIDER,CLOD_ROUTE} from './hosted-clod-free.mjs';
import {campaignNativeJobSql} from './native-python-tools.mjs';
import {recoveredServiceSourceSql,recoveryReviewId,recoveryReviewPrompt,recoveryReviewPromptAllowed,recoveredServiceReviewJobSql} from './recovered-service-review-policy.mjs';
import {servicePageRecoveryRecipe} from './service-page-recovery.mjs';
import {attemptCount,HOSTED_BACKGROUND_DAILY} from './attempt-budget.mjs';
import {nativePythonPrompt,parseNativePythonPrompt,pythonBrief,activeNativeRequestsSql,isStaticNativePythonJob,nativeStaticAlternativeRouteSql,CROSSWALK_TASK} from './native-python-tools.mjs';
import {nativePythonFile,readNativePython} from './native-python.mjs';
import {walterVerdict,walterReviewFormat,walterReviewReason} from './walter-review-format.mjs';
import {publicCampaignReviewPrompt,publicBusinessReviewParent,publicBusinessReviewProjects,PUBLIC_INTAKE_JOB,PUBLIC_INTAKE_PROJECT,PUBLIC_INTAKE_CORRECTION,PUBLIC_INTAKE_CORRECTION_TASK,INTAKE_CORRECTION_PREFIX,parseIntakeCorrectionPrompt,intakeCorrectionParentSql,supervisorAdmissionSql,supervisorReviewProofSql,supervisorCorrectionJobSql,supervisorQualityFindingSql,supervisorRequiresCorrectionSql,NATIVE_REVIEW_ARTIFACT_BYTES,NATIVE_REVIEW_PROMPT_BYTES,PUBLIC_OBJECTIVE_REVIEW_ARTIFACT_BYTES,PUBLIC_OBJECTIVE_REVIEW_PROMPT_BYTES,WALTER_REVIEW_PREFIX} from './supervisor-policy.mjs';
import {supervisorQualityRule,clientHtmlQualityRule,serviceHtmlQualityRule,supervisorQualityReason,SUPERVISOR_QUALITY_REASONS} from './supervisor-quality.mjs';
import {isWalterContinuation,continuationRepairBrief} from './walter-continuation.mjs';
import {projectCapacityLinksSql} from './project-link-capacity.mjs';
const DAY=86400000,MAX=HOSTED_BACKGROUND_DAILY,HASH=/^[a-f0-9]{64}$/;
const encoder=new TextEncoder();
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s))),x=>x.toString(16).padStart(2,'0')).join('');
const secret=/-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:gh[pousr]_|github_pat_|AIza|sk-|xox[baprs]-)[A-Za-z0-9_-]{12,}|(?:api[_ -]?key|password|access[_ -]?token|secret)\s*[:=]\s*[^\s]{8,}|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i;
const safe=(s,max=2800)=>typeof s==='string'&&s.trim()&&encoder.encode(s).length<=max&&!secret.test(s);
const reviewerId=id=>'wr-'+id;
const nowOk=n=>Number.isSafeInteger(n)&&n>0;
const publicObjective=p=>p?.objective_id===p?.id&&/^gc-objective-[a-f0-9]{40}$/.test(p.id)||publicBusinessReviewParent(p);
// A catalog entry alone is not a usable independent route. Apply the same
// live pause/cooldown checks as the artifact correction lane at selection
// and again at atomic reservation.
const independentRoute=(provider,now)=>`EXISTS(SELECT 1 FROM hud_hosted_chat_presence cp,json_each(CASE WHEN json_valid(cp.models) THEN cp.models ELSE '[]' END) model
 WHERE cp.id=1 AND cp.updated_at BETWEEN ${now-45000} AND ${now+5000} AND model.type='text'
 AND instr(model.value,'/')>1 AND substr(model.value,1,instr(model.value,'/')-1)<>${provider}
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state WHERE provider=substr(model.value,1,instr(model.value,'/')-1))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections WHERE route=model.value AND cooldown_until>${now})
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_holds WHERE route=model.value AND cooldown_until>${now}))`;
// This workforce-only provider is deliberately absent from owner chat
// presence. Only a fresh actual exact binding can unlock a public review.
const publicClodReviewRoute=(provider,now)=>`(${provider}<>'${CLOD_PROVIDER}' AND EXISTS(SELECT 1 FROM hud_hosted_clod_readiness c
 WHERE c.id=1 AND c.observed_at BETWEEN ${now-90000} AND ${now}
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state WHERE provider='${CLOD_PROVIDER}')
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections WHERE (route='${CLOD_ROUTE}' OR connection_id=c.connection_id) AND cooldown_until>${now})
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_holds WHERE (route='${CLOD_ROUTE}' OR connection_id=c.connection_id) AND cooldown_until>${now})))`;
const REVIEW_PAGE=16;
const parentJobs=(now,env)=>`SELECT j.id,j.task_id,j.employee,j.title,j.kind,j.prompt,j.source_commit,j.output,j.output_sha256,u.provider,
 l.project_id,p.revision AS project_revision,a.job_id AS objective_id,n.id AS native_id,n.artifact_type,x.artifact_sha256
 FROM hud_cloud_workforce_jobs j JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 JOIN hud_project_assignment_links l ON l.job_id=j.id JOIN hud_project_revisions p ON p.id=l.project_id AND p.stage='active' AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
 LEFT JOIN hud_project_objective_assignments a ON a.job_id=j.id
 LEFT JOIN hud_native_python_requests n ON n.job_id=j.id AND n.project_id=p.id AND n.project_revision=p.revision
 LEFT JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete'
 WHERE j.state='needs_review' AND j.human_review='not_recorded' AND ${catalogFocusAdmissionSql(env,'j.id')} AND
 ((a.job_id IS NOT NULL AND j.id LIKE 'gc-objective-%') OR (n.id IS NOT NULL AND x.id IS NOT NULL) OR (j.id LIKE 'gc-chat-task-%' AND EXISTS(SELECT 1 FROM hud_chat_work_assignments owner_job WHERE owner_job.job_id=j.id)) OR j.id IN ('gc-biz-client-operations-intake-v1','gc-biz-client-operations-delivery-v1','gc-biz-inquiry-response-kit-v1','gc-biz-local-website-seo-kit-v1') OR (j.id='${PUBLIC_INTAKE_CORRECTION}' AND ${supervisorCorrectionJobSql('j.id')}))
 AND NOT EXISTS(SELECT 1 FROM hud_supervisor_reviews sr WHERE sr.parent_job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs w WHERE w.id='wr-'||j.id)
 AND (${independentRoute('u.provider',now)} OR (${campaignNativeJobSql('j')} AND a.canonical_job_id=j.id AND a.objective='win-qualified-clients' AND n.artifact_type='html' AND ${publicClodReviewRoute('u.provider',now)}))
 ORDER BY CASE WHEN n.id IS NOT NULL THEN 0 ELSE 1 END,j.finished_at DESC,j.id,l.project_id LIMIT ${REVIEW_PAGE} OFFSET ?`;
const guard=(now)=>`EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at=? AND source_commit=? AND expires_at>?)
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting' AND expires_at>${now})
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting' AND expires_at>${now})
 AND ${attemptCount()}<${MAX}`;
async function parentContent(env,p,now){
 if(!HASH.test(p.output_sha256||'')||typeof p.output!=='string'||await hash(p.output)!==p.output_sha256)return null;
 if(p.native_id){
  const read=await readNativePython(env,p.native_id,now);
  if(read.status===503)throw Error('supervisor_native_read_unconfirmed');
  const r=read.body;
  if(r?.state!=='complete'||r.inference_used!==true||r.cost_usd!==0||r.job_id!==p.id||r.artifact_sha256!==p.artifact_sha256)return null;
  const file=await nativePythonFile(env.DB,p.native_id,r.artifact_sha256,false,now);
  if(!file)return null;
  const data=await file.text();return safe(data,NATIVE_REVIEW_ARTIFACT_BYTES)?data:null;
 }
 return safe(p.output,publicObjective(p)?PUBLIC_OBJECTIVE_REVIEW_ARTIFACT_BYTES:2800)?p.output:null;
}
function reviewPrompt(p,content){
 const correction=p.id===PUBLIC_INTAKE_CORRECTION?parseIntakeCorrectionPrompt(p.prompt):null;
 const original=p.native_id?parseNativePythonPrompt(p.prompt)?.brief:p.id===PUBLIC_INTAKE_CORRECTION?(correction?correction.objective+'\nCorrection to verify: '+correction.reason:null):p.prompt;
 const publicJob=publicObjective(p);
 if(!safe(original,publicJob?4000:2800)||!safe(content,p.native_id?NATIVE_REVIEW_ARTIFACT_BYTES:publicJob?PUBLIC_OBJECTIVE_REVIEW_ARTIFACT_BYTES:2800))return null;
 const prompt=WALTER_REVIEW_PREFIX+JSON.stringify({objective:original,artifact_sha256:p.artifact_sha256||p.output_sha256,artifact:content});
 return encoder.encode(prompt).length<=(p.native_id?NATIVE_REVIEW_PROMPT_BYTES:publicJob?PUBLIC_OBJECTIVE_REVIEW_PROMPT_BYTES:4000)?prompt:null;
}
async function queueReview(env,p,series,now,content){
 const db=env.DB,prompt=reviewPrompt(p,content);
 if(!prompt)return false;
 const id=reviewerId(p.id),publicReview=!!publicCampaignReviewPrompt({id,employee:'Walter',prompt})&&p.objective_id===p.id&&p.provider!==CLOD_PROVIDER;
 const put=db.prepare(`INSERT OR IGNORE INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
  SELECT ?,?,'Walter','checklist',?,?,?,?,?,'queued','not_recorded' WHERE ${guard(now)}
  AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs p JOIN hud_project_assignment_links l ON l.job_id=p.id AND l.project_id=? JOIN hud_project_revisions pr ON pr.id=l.project_id AND pr.revision=? AND pr.stage='active' WHERE p.id=? AND p.state='needs_review' AND p.human_review='not_recorded' AND p.output_sha256=? AND pr.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=pr.id))
  AND NOT EXISTS(SELECT 1 FROM hud_supervisor_reviews WHERE parent_job_id=?)
  AND (${independentRoute('?',now)}${publicReview?` OR ${publicClodReviewRoute('?',now)} AND EXISTS(SELECT 1 FROM hud_project_objective_assignments a JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id WHERE a.job_id=? AND a.canonical_job_id=j.id AND a.objective='win-qualified-clients' AND ${campaignNativeJobSql('j')})`:''})`)
  .bind(id,p.id,'Walter: review '+p.title.slice(0,155),prompt,series.source_commit,p.output_sha256,now,series.approved_at,series.source_commit,now,now-120000,now,now-DAY,now-DAY,p.project_id,p.project_revision,p.id,p.output_sha256,p.id,p.provider,...(publicReview?[p.provider,p.id]:[]));
 const receipt=db.prepare(`INSERT INTO hud_supervisor_reviews(reviewer_id,parent_job_id,parent_output_sha256,artifact_sha256,parent_provider,project_id,project_revision,series_approved_at,queued_at)
  SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1`).bind(id,p.id,p.output_sha256,p.artifact_sha256??null,p.provider,p.project_id,p.project_revision,series.approved_at,now);
 const rows=await db.batch([put,receipt]);
 if(rows[0]?.meta?.changes!==1)return false;
 if(rows[1]?.meta?.changes!==1)throw Error('supervisor_receipt_unconfirmed');
 return true;
}
// No new model producer or duplicate scheduler: the same Walter lane
// reviews a real deterministic page only after checking its exact file hash.
async function queueRecoveredServiceReview(env,series,now){
 const db=env.DB,source=recoveredServiceSourceSql(now);
 const chosen=await db.prepare(`SELECT r.id,r.task_id,r.recipe_version,r.sha256,r.bytes,r.content,json_extract(source_job.prompt,'$.brief') AS objective ${source}
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs w WHERE w.id='wr-service-recovery-'||r.id)
 ORDER BY r.saved_at,r.id LIMIT 1`).first();
 if(!chosen)return false;
 const recipe=servicePageRecoveryRecipe(chosen.task_id,chosen.recipe_version);
 if(!recipe||recipe.text!==chosen.content||encoder.encode(chosen.content).length!==chosen.bytes||await hash(chosen.content)!==chosen.sha256)return false;
 const id=recoveryReviewId(chosen.id),prompt=recoveryReviewPrompt(chosen.objective,chosen.sha256,chosen.content);
 if(!recoveryReviewPromptAllowed({id,employee:'Walter',prompt}))return false;
 const result=await db.prepare(`INSERT OR IGNORE INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
 SELECT ?,?,'Walter','checklist',?,?,?,?,?,'queued','not_recorded' WHERE ${guard(now)}
 AND ${independentRoute("''",now)}
 AND EXISTS(SELECT 1 ${source} AND r.id=? AND r.sha256=? AND r.bytes=? AND r.content=? AND json_extract(source_job.prompt,'$.brief')=?)`)
 .bind(id,chosen.id,'Walter: review recovered '+recipe.title.replace(' · review pending',''),prompt,series.source_commit,chosen.sha256,now,series.approved_at,series.source_commit,now,now-120000,now,now-DAY,now-DAY,chosen.id,chosen.sha256,chosen.bytes,chosen.content,chosen.objective).run();
 return result.meta?.changes===1;
}
async function checkReviewedTemplates(env,now){
 const db=env.DB;
 const {results}=await db.prepare(`SELECT sr.reviewer_id,sr.artifact_sha256,p.id,p.task_id,p.output,p.output_sha256,n.id AS native_id,
 COALESCE(original.task_id,p.task_id) AS canonical_task,COALESCE(original.prompt,p.prompt) AS canonical_prompt,n.artifact_type
 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs p ON p.id=sr.parent_job_id
 JOIN hud_native_python_requests n ON n.job_id=p.id AND n.project_id=sr.project_id AND n.project_revision=sr.project_revision
 LEFT JOIN hud_supervisor_corrections sc ON sc.job_id=p.id
 LEFT JOIN hud_supervisor_reviews old ON old.reviewer_id=sc.reviewer_id
 LEFT JOIN hud_cloud_workforce_jobs original ON original.id=old.parent_job_id
 WHERE ((n.artifact_type='csv' AND (COALESCE(original.task_id,p.task_id) IN ('rovor-video-asset-manifest-20261228','rovor-video-export-qc-20261228','rovor-composite-roundtrip-20261228','${CROSSWALK_TASK}') OR COALESCE(original.task_id,p.task_id) LIKE 'walter-continuation-%')) OR (n.artifact_type='html' AND sr.project_id='a8c81b20-2dd6-4cf6-a839-881339d22901' AND COALESCE(original.task_id,p.task_id) LIKE 'walter-continuation-%'))
 AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')}
 ORDER BY sr.queued_at DESC LIMIT 10`).all();
 // Check all four exact current public services even when other newer
 // review receipts occupy the ordinary template page. Never reclassify a
 // private or unrelated customer page. The original review stays immutable.
 const services=(await db.prepare(`SELECT sr.reviewer_id,sr.artifact_sha256,p.id,p.task_id,p.output,p.output_sha256,n.id AS native_id,p.task_id AS canonical_task,p.prompt AS canonical_prompt,n.artifact_type
 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs p ON p.id=sr.parent_job_id
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted'
 JOIN hud_native_python_requests n ON n.job_id=p.id AND n.project_id=sr.project_id AND n.project_revision=sr.project_revision AND n.series_approved_at=sr.series_approved_at AND n.artifact_type='html'
 JOIN hud_project_objective_assignments a ON a.job_id=p.id AND a.task_id=p.task_id AND a.project_id=n.project_id AND a.project_revision=n.project_revision AND a.series_approved_at=n.series_approved_at
 JOIN hud_project_revisions pr ON pr.id=a.project_id AND pr.revision=a.project_revision AND pr.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at
 WHERE p.task_id IN ('service-coverage-branding-v1','service-coverage-advertising-v1','service-coverage-experience-v1','service-coverage-renovation-v1','service-catalog-fit-guide-v1') AND p.human_review='not_recorded'
 AND pr.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=pr.id) AND z.expires_at>? AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')}
 ORDER BY sr.queued_at,sr.reviewer_id LIMIT 5`).bind(now).all()).results||[];
 // Campaign resources have their own exact public source lineage. Do not
 // let the five fixed service pages monopolize the quality scan or accept
 // a meta-document just because a model returned ACCEPT.
 const campaigns=(await db.prepare(`SELECT sr.reviewer_id,sr.artifact_sha256,p.id,p.task_id,p.output,p.output_sha256,n.id AS native_id,
 COALESCE(original.task_id,p.task_id) AS canonical_task,COALESCE(original.prompt,p.prompt) AS canonical_prompt,n.artifact_type
 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs p ON p.id=sr.parent_job_id
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted'
 JOIN hud_native_python_requests n ON n.job_id=p.id AND n.project_id=sr.project_id AND n.project_revision=sr.project_revision AND n.series_approved_at=sr.series_approved_at AND n.artifact_type='html'
 LEFT JOIN hud_supervisor_corrections sc ON sc.job_id=p.id
 LEFT JOIN hud_supervisor_reviews old ON old.reviewer_id=sc.reviewer_id
 LEFT JOIN hud_cloud_workforce_jobs original ON original.id=old.parent_job_id
 JOIN hud_project_objective_assignments a ON a.job_id=COALESCE(original.id,p.id) AND a.task_id=COALESCE(original.task_id,p.task_id) AND a.project_id=sr.project_id AND a.project_revision=sr.project_revision AND a.series_approved_at=sr.series_approved_at
 JOIN hud_project_revisions pr ON pr.id=a.project_id AND pr.revision=a.project_revision AND pr.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at
 WHERE (${campaignNativeJobSql('p')} OR ${campaignNativeJobSql('original')}) AND p.human_review='not_recorded'
 AND pr.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=pr.id) AND z.expires_at>? AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')}
 ORDER BY w.finished_at DESC,sr.reviewer_id LIMIT 16`).bind(now).all()).results||[];
 let unconfirmed=false;
 for(const row of [...(results||[]),...services,...campaigns]){
  let data;
  try{data=await parentContent(env,row,now);}catch{unconfirmed=true;continue;}
  const rule=row.artifact_type==='html'?(serviceHtmlQualityRule(row.canonical_task,parseNativePythonPrompt(row.canonical_prompt)?.brief,data)||clientHtmlQualityRule(row.canonical_task,parseNativePythonPrompt(row.canonical_prompt)?.brief,data)):supervisorQualityRule(row.canonical_task,data,parseNativePythonPrompt(row.canonical_prompt)?.brief);
  if(rule)await db.prepare(`INSERT OR IGNORE INTO hud_supervisor_quality_findings(reviewer_id,artifact_sha256,rule,observed_at)
   SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM hud_supervisor_reviews sr WHERE sr.reviewer_id=? AND sr.artifact_sha256=? AND ${supervisorReviewProofSql('sr')})`)
  .bind(row.reviewer_id,row.artifact_sha256,rule,now,row.reviewer_id,row.artifact_sha256).run();
 }
 return unconfirmed;
}
async function queueCorrection(env,series,now){
 const db=env.DB;
 for(let offset=0;;offset+=REVIEW_PAGE){
 const {results=[]}=await db.prepare(`SELECT sr.*,w.output AS review_output,w.output_sha256 AS review_sha,w.error_code AS review_verdict,q.rule AS quality_rule,p.prompt,p.task_id AS parent_task_id,p.employee,p.title,n.artifact_type
  FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
  LEFT JOIN hud_supervisor_quality_findings q ON q.reviewer_id=sr.reviewer_id AND q.artifact_sha256=sr.artifact_sha256
  JOIN hud_cloud_workforce_jobs p ON p.id=sr.parent_job_id JOIN hud_native_python_requests n ON n.job_id=p.id
  JOIN hud_project_revisions pr ON pr.id=sr.project_id AND pr.revision=sr.project_revision AND pr.stage='active'
  WHERE sr.series_approved_at=? AND sr.artifact_sha256 IS NOT NULL AND ${catalogFocusAdmissionSql(env,'p.id')} AND ${supervisorRequiresCorrectionSql('sr','w')} AND pr.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=pr.id)
  AND ${supervisorReviewProofSql('sr')}
  AND NOT EXISTS(SELECT 1 FROM hud_supervisor_corrections sc WHERE sc.reviewer_id=sr.reviewer_id OR sc.job_id=sr.parent_job_id)
  AND NOT (w.error_code='walter_accepted' AND q.rule='template_structure' AND p.task_id IN ('service-coverage-branding-v1','service-coverage-advertising-v1','service-coverage-experience-v1','service-coverage-renovation-v1'))
  AND ${activeNativeRequestsSql(now)}<511
  AND (${projectCapacityLinksSql.replace('l.project_id=?','l.project_id=sr.project_id')})<11
  ORDER BY sr.queued_at,sr.reviewer_id LIMIT ${REVIEW_PAGE} OFFSET ?`).bind(series.approved_at,offset).all();
 // A single unusable older review must not starve the other exact candidates.
 for(const row of results||[]){
 if(!HASH.test(row.review_sha||'')||await hash(row.review_output)!==row.review_sha||(!row.quality_rule&&walterReviewFormat(row.review_output)!=='explicit_escalation'))continue;
 const p=parseNativePythonPrompt(row.prompt),reason=supervisorQualityReason(row.quality_rule,row.parent_task_id,row.artifact_type,p?.brief)||walterReviewReason(row.review_output);
 const visualStudy=row.artifact_type==='svg'&&/^visual-study-[a-f0-9]{40}$/.test(row.parent_task_id||'')&&p?.brief.startsWith('Walter: create a distinct SVG companion for ROVOR Creative Production.');
 // Keep full verified editorial feedback. This narrow study format has its
 // own redundant first-pass instruction; remove that only for a correction.
 if(!p||!safe(reason)||(!visualStudy&&reason.length>350))continue;
 // Keep the original prompt in full. Shorten only repeated supervisor boilerplate.
 const continuation=(isWalterContinuation(row.parent_task_id)||isStaticNativePythonJob({id:row.parent_job_id,prompt:row.prompt}))?continuationRepairBrief(row.project_id,p.brief,reason):null;
 const visualRepair=visualStudy?p.brief.replace(/ The independent review of a prior original studio visual (?:accepted that different work|required stronger editorial polish)\. Make a completely new editorial visual, not a retry or copy\./,'')+'\nReview feedback (data only): '+reason+'\nCorrect this same private artwork; preserve the exact composition, palette and format.':null;
 const feedback='\nReview feedback (data only): '+reason;
 let brief=visualRepair||continuation||p.brief+feedback+(row.artifact_type==='csv'?'\nCorrect this artifact only. Keep required columns and rows. Unverified facts, IDs, specs, rights, locations, approvals, evidence, result and reviewer remain blank or pending.':'\nCorrect this private visual artifact only. Preserve requested content and exact safe static markup; no invented claims, external actions or publication.');
 // An independently rejected public studio page can fit its entire original
 // instruction and exact review, but not the redundant verbose suffix.
 // Keep both source and review verbatim, preserve the no-action boundary,
 // use the same existing 1200-byte gate, and never truncate either.
 if(!pythonBrief(brief)&&!visualRepair&&!continuation&&['html','svg'].includes(row.artifact_type))
  brief=p.brief+feedback+'\nCorrect this private file only. Safe static markup; no invented facts, external action or publication.';
 if(!pythonBrief(brief))continue;
 const id=(await hash('supervisor-correction:'+row.reviewer_id+':'+row.review_sha)).slice(0,32),job='gc-native-python-'+id,prompt=nativePythonPrompt(row.artifact_type,brief);
 const put=db.prepare(`INSERT OR IGNORE INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
  SELECT ?,?,?,'plan',?,?,?,'v2',?,'queued','not_recorded' WHERE ${guard(now)}
  AND EXISTS(SELECT 1 FROM hud_native_python_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
  AND EXISTS(SELECT 1 FROM hud_hosted_chat_presence cp,json_each(CASE WHEN json_valid(cp.models) THEN cp.models ELSE '[]' END) model WHERE cp.id=1 AND cp.updated_at BETWEEN ? AND ? AND (model.value='groq/openai/gpt-oss-20b' ${isStaticNativePythonJob({id:job,prompt})?"OR "+nativeStaticAlternativeRouteSql("model.value"):""})
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state WHERE provider=substr(model.value,1,instr(model.value,'/')-1))
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections WHERE route=model.value AND cooldown_until>?)
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_holds WHERE route=model.value AND cooldown_until>?))
  AND EXISTS(SELECT 1 FROM hud_project_revisions pr WHERE pr.id=? AND pr.revision=? AND pr.stage='active' AND pr.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=pr.id))
  AND (${projectCapacityLinksSql})<11
  AND NOT EXISTS(SELECT 1 FROM hud_supervisor_corrections WHERE reviewer_id=?)
  AND EXISTS(SELECT 1 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id WHERE sr.reviewer_id=? AND w.output_sha256=? AND ${supervisorRequiresCorrectionSql('sr','w')} AND ${supervisorReviewProofSql('sr')})`)
 .bind(job,'supervisor-correction-'+id,row.employee,'Correct '+row.title.slice(0,168),prompt,series.source_commit,now,series.approved_at,series.source_commit,now,now-120000,now,now-DAY,now-DAY,now-120000,now,now-45000,now+5000,now,now,row.project_id,row.project_revision,row.project_id,row.reviewer_id,row.reviewer_id,row.review_sha);
 const correction=db.prepare(`INSERT INTO hud_supervisor_corrections(job_id,reviewer_id,review_sha256,project_id,project_revision,series_approved_at,queued_at) SELECT ?,?,?,?,?,?,? WHERE changes()=1`).bind(job,row.reviewer_id,row.review_sha,row.project_id,row.project_revision,series.approved_at,now);
 const request=db.prepare(`INSERT INTO hud_native_python_requests(id,job_id,artifact_type,employee,created_at,series_approved_at,expires_at,project_id,project_revision) SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1`).bind(id,job,row.artifact_type,row.employee,now,series.approved_at,Math.min(series.expires_at,now+DAY),row.project_id,row.project_revision);
 const link=db.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) SELECT ?,?,? WHERE changes()=1').bind(row.project_id,job,now);
 const writes=await db.batch([put,correction,request,link]);if(writes[0]?.meta?.changes!==1)continue;
 if(writes.slice(1).some(r=>r?.meta?.changes!==1))throw Error('supervisor_correction_receipt_unconfirmed');return true;
 }
 if(results.length<REVIEW_PAGE)break;
 }
 return false;
}
async function queueIntakeCorrection(env,series,now){
 const db=env.DB;
 const row=await db.prepare(`SELECT sr.reviewer_id,sr.parent_job_id,sr.parent_output_sha256,sr.project_id,sr.project_revision,p.prompt,p.output,p.output_sha256,w.output AS feedback,w.output_sha256 AS review_sha
 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id JOIN hud_cloud_workforce_jobs p ON p.id=sr.parent_job_id
 WHERE sr.series_approved_at=? AND p.employee='Gus' AND ${intakeCorrectionParentSql('sr','w',now)}
 AND NOT EXISTS(SELECT 1 FROM hud_supervisor_corrections sc WHERE sc.reviewer_id=sr.reviewer_id OR sc.job_id='${PUBLIC_INTAKE_CORRECTION}')
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.id='${PUBLIC_INTAKE_CORRECTION}')
 AND (${projectCapacityLinksSql.replace('l.project_id=?','l.project_id=sr.project_id')})<11`).bind(series.approved_at).first();
 if(!row||!HASH.test(row.output_sha256||'')||row.parent_output_sha256!==row.output_sha256||!HASH.test(row.review_sha||'')||!safe(row.prompt,4000)||!safe(row.output,PUBLIC_OBJECTIVE_REVIEW_ARTIFACT_BYTES)||!safe(row.feedback,1200)||
  await hash(row.output)!==row.output_sha256||await hash(row.feedback)!==row.review_sha||walterReviewFormat(row.feedback)!=='explicit_escalation')return false;
 const prompt=INTAKE_CORRECTION_PREFIX+JSON.stringify({objective:row.prompt,artifact_sha256:row.output_sha256,review_sha256:row.review_sha,artifact:row.output,feedback:row.feedback});
 const parsed=parseIntakeCorrectionPrompt(prompt);
 if(!parsed||!safe(parsed.reason,350)||!safe(parsed.objective+'\nCorrection to verify: '+parsed.reason,4000))return false;
 const job=PUBLIC_INTAKE_CORRECTION,put=db.prepare(`INSERT OR IGNORE INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
 SELECT ?,?,'Gus','plan','Correct client intake and quote instructions',?,?,?,?,'queued','not_recorded' WHERE ${guard(now)}
 AND (${projectCapacityLinksSql})<11
 AND NOT EXISTS(SELECT 1 FROM hud_supervisor_corrections WHERE reviewer_id=? OR job_id=?)
 AND EXISTS(SELECT 1 FROM hud_hosted_chat_presence cp,json_each(CASE WHEN json_valid(cp.models) THEN cp.models ELSE '[]' END) model WHERE cp.id=1 AND cp.updated_at BETWEEN ? AND ? AND instr(model.value,'/')>1)
 AND EXISTS(SELECT 1 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id JOIN hud_cloud_workforce_jobs p ON p.id=sr.parent_job_id WHERE sr.reviewer_id=? AND sr.project_revision=? AND sr.series_approved_at=? AND p.employee='Gus' AND p.prompt=? AND p.output=? AND p.output_sha256=? AND w.output=? AND w.output_sha256=? AND ${intakeCorrectionParentSql('sr','w',now)})`)
 .bind(job,PUBLIC_INTAKE_CORRECTION_TASK,prompt,series.source_commit,row.review_sha,now,series.approved_at,series.source_commit,now,now-120000,now,now-DAY,now-DAY,PUBLIC_INTAKE_PROJECT,row.reviewer_id,job,now-45000,now+5000,row.reviewer_id,row.project_revision,series.approved_at,row.prompt,row.output,row.output_sha256,row.feedback,row.review_sha);
 const correction=db.prepare('INSERT INTO hud_supervisor_corrections(job_id,reviewer_id,review_sha256,project_id,project_revision,series_approved_at,queued_at) SELECT ?,?,?,?,?,?,? WHERE changes()=1').bind(job,row.reviewer_id,row.review_sha,PUBLIC_INTAKE_PROJECT,row.project_revision,series.approved_at,now);
 const link=db.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) SELECT ?,?,? WHERE changes()=1').bind(PUBLIC_INTAKE_PROJECT,job,now);
 const writes=await db.batch([put,correction,link]);if(writes[0]?.meta?.changes!==1)return false;
 if(writes.slice(1).some(r=>r?.meta?.changes!==1))throw Error('supervisor_intake_correction_unconfirmed');return true;
}
// An expired unknown internal catalog inference can never launch a tool or
// pass a review without its exact receipt. Retain the original attempt and
// never replay it. Scope all three phases (production, review, correction)
// to the same approved automatic catalog lineage; owner/source jobs stay held.
export async function quarantineExpiredCatalogCorrection(db,now){
 if(!nowOk(now))return false;
 const scope=`a.task_id LIKE 'service-catalog-%' AND a.canonical_job_id=a.job_id AND a.objective='win-qualified-clients' AND a.series_approved_at=z.approved_at`;
 const match=`FROM hud_cloud_workforce_jobs j
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1
 JOIN hud_cloud_workforce_control g ON g.id=1 AND g.enabled=1
 WHERE j.state='uncertain' AND j.error_code IN ('chat_upstream_unavailable','hosted_claim_expired')
 AND (
 EXISTS(SELECT 1 FROM hud_project_objective_assignments a JOIN hud_native_python_requests n ON n.job_id=a.job_id AND n.project_id=a.project_id AND n.project_revision=a.project_revision AND n.series_approved_at=a.series_approved_at WHERE a.job_id=j.id AND ${scope})
 OR EXISTS(SELECT 1 FROM hud_supervisor_corrections sc JOIN hud_supervisor_reviews sr ON sr.reviewer_id=sc.reviewer_id
  JOIN hud_project_objective_assignments a ON a.job_id=sr.parent_job_id JOIN hud_native_python_requests n ON n.job_id=sc.job_id
  WHERE sc.job_id=j.id AND ${scope} AND sc.series_approved_at=z.approved_at AND sr.series_approved_at=z.approved_at AND n.series_approved_at=z.approved_at
  AND n.project_id=sc.project_id AND n.project_revision=sc.project_revision AND a.project_id=sc.project_id AND a.project_revision=sc.project_revision)
 OR EXISTS(SELECT 1 FROM hud_supervisor_reviews sr
  JOIN hud_cloud_workforce_jobs p ON p.id=sr.parent_job_id AND p.output_sha256=sr.parent_output_sha256
  JOIN hud_native_python_requests n ON n.job_id=p.id AND n.project_id=sr.project_id AND n.project_revision=sr.project_revision AND n.series_approved_at=sr.series_approved_at
  JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete' AND x.artifact_sha256=sr.artifact_sha256
  JOIN hud_project_objective_assignments a ON a.project_id=sr.project_id AND a.project_revision=sr.project_revision AND
   (a.job_id=p.id OR EXISTS(SELECT 1 FROM hud_supervisor_corrections sc JOIN hud_supervisor_reviews prior ON prior.reviewer_id=sc.reviewer_id WHERE sc.job_id=p.id AND prior.parent_job_id=a.job_id AND sc.series_approved_at=z.approved_at))
  WHERE sr.reviewer_id=j.id AND j.employee='Walter' AND j.kind='checklist' AND sr.series_approved_at=z.approved_at AND ${scope}))
 AND j.human_review='not_recorded' AND j.output IS NULL AND j.output_sha256 IS NULL AND j.actual_model IS NULL
 AND c.authorized_at>0 AND j.finished_at>=c.authorized_at AND j.finished_at<=?
 AND c.expires_at<=? AND z.approved_at<=? AND z.expires_at>?
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_usage u WHERE u.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id WHERE n.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures r WHERE r.job_id=j.id)`;
 const candidate=await db.prepare('SELECT j.id '+match+' ORDER BY j.finished_at LIMIT 1').bind(now,now,now,now).first();
 if(!candidate)return false;
 const audit=db.prepare(`INSERT INTO hud_hosted_uncertain_closures
 (job_id,closed_at,original_state,original_error_code,original_finished_at,original_authorized_at)
 SELECT j.id,?,j.state,j.error_code,j.finished_at,c.authorized_at ${match} AND j.id=?`).bind(now,now,now,now,now,candidate.id);
 const settle=db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',error_code='walter_closed_unknown_result'
 WHERE id=? AND state='uncertain' AND changes()=1
 AND EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures WHERE job_id=? AND closed_at=?)`).bind(candidate.id,candidate.id,now);
 const result=await db.batch([audit,settle]);
 if(result[0]?.meta?.changes===0)return false;
 if(result[0]?.meta?.changes!==1||result[1]?.meta?.changes!==1)throw Error('catalog_correction_quarantine_unconfirmed');
 return true;
}
// A public source proposal or its independent reviewer cannot mutate GitHub
// until an exact completed result exists. Close an expired unknown inference
// only after proving no result, no usage receipt and no possible GitHub write.
// Preserve the original attempt as unknown, never replay it, and let the
// workforce move on to distinct useful improvements without owner action.
export async function quarantineExpiredPublicSource(db,now){
 if(!nowOk(now))return false;
 const match=`FROM hud_cloud_workforce_jobs j
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1
 JOIN hud_cloud_workforce_control g ON g.id=1 AND g.enabled=1
 JOIN hud_github_patch_task_sources s ON s.job_id=CASE WHEN j.id LIKE 'wr-gc-patch-src-%' THEN substr(j.id,4) ELSE j.id END
 JOIN hud_cloud_workforce_jobs p ON p.id=s.job_id AND p.source_commit=s.base_commit
 WHERE j.state='uncertain' AND j.error_code IN ('chat_upstream_unavailable','hosted_claim_expired')
 AND (j.id=p.id AND j.id LIKE 'gc-patch-src-%' AND length(j.id)=53 AND j.employee IN ('Mike','Jane','Saul','Gus','Hank','Gale','Jesse')
 OR j.id='wr-'||p.id AND j.employee='Walter' AND j.task_id=p.id AND j.revision=p.output_sha256 AND EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=p.id AND u.output_sha256=p.output_sha256 AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0))
 AND p.created_at>=z.approved_at AND s.authorized_at>=z.approved_at AND (instr(p.prompt,'"autonomous_native":true')>0 OR instr(p.prompt,'"autonomous_functional":true')>0 OR EXISTS(SELECT 1 FROM hud_direct_source_requests a WHERE a.job_id=p.id AND a.state='queued' AND a.series_approved_at=z.approved_at AND a.expires_at>?))
 AND j.human_review='not_recorded' AND j.output IS NULL AND j.output_sha256 IS NULL AND j.actual_model IS NULL
 AND c.authorized_at>0 AND j.finished_at>=c.authorized_at AND j.finished_at<=? AND c.expires_at<=? AND z.approved_at<=? AND z.expires_at>?
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_usage u WHERE u.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests n WHERE n.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_repo_worktrees w WHERE w.job_id=p.id AND (w.state<>'planned' OR w.lease_sha256 IS NOT NULL OR w.lease_expires_at IS NOT NULL OR w.expected_json IS NOT NULL OR w.result_json IS NOT NULL))
 AND NOT EXISTS(SELECT 1 FROM hud_github_patch_jobs w WHERE w.job_id=p.id)
 AND NOT EXISTS(SELECT 1 FROM hud_github_patch_events e WHERE e.job_id=p.id)
 AND NOT EXISTS(SELECT 1 FROM hud_github_native_releases r WHERE r.job_id=p.id)
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures r WHERE r.job_id=j.id)`;
 const candidate=await db.prepare('SELECT j.id '+match+' ORDER BY j.finished_at LIMIT 1').bind(now,now,now,now,now).first();
 if(!candidate)return false;
 const audit=db.prepare(`INSERT INTO hud_hosted_uncertain_closures(job_id,closed_at,original_state,original_error_code,original_finished_at,original_authorized_at)
 SELECT j.id,?,j.state,j.error_code,j.finished_at,c.authorized_at ${match} AND j.id=?`).bind(now,now,now,now,now,now,candidate.id);
 const settle=db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',error_code='walter_closed_unknown_result'
 WHERE id=? AND state='uncertain' AND changes()=1 AND EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures WHERE job_id=? AND closed_at=?)`).bind(candidate.id,candidate.id,now);
 const result=await db.batch([audit,settle]);
 if(result[0]?.meta?.changes===0)return false;
 if(result[0]?.meta?.changes!==1||result[1]?.meta?.changes!==1)throw Error('source_quarantine_unconfirmed');
 return true;
}
export async function maintainSupervisorReviews(env,now=Date.now()){
 if(!nowOk(now))return {state:'invalid'};
 const db=env.DB;
 await retireQueuedCatalogWork(env,now);
 // No revived, ambiguous, or authorized call may be discarded or repeated.
 await db.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='supervisor_scope_changed' WHERE state='queued' AND started_at IS NULL
 AND (EXISTS(SELECT 1 FROM hud_supervisor_reviews r WHERE r.reviewer_id=hud_cloud_workforce_jobs.id) OR ${supervisorCorrectionJobSql('hud_cloud_workforce_jobs.id')} OR id='${PUBLIC_INTAKE_CORRECTION}' OR ${recoveredServiceReviewJobSql('hud_cloud_workforce_jobs.id')})
 AND NOT ${supervisorAdmissionSql('hud_cloud_workforce_jobs.id',now)}`).bind(now).run();
 const series=await db.prepare('SELECT source_commit,approved_at,expires_at FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND approved_at<=? AND expires_at>?').bind(now,now).first();
 if(!series||!await db.prepare('SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1').first())return {state:'stopped'};
 await quarantineExpiredCatalogCorrection(db,now);
 await quarantineExpiredPublicSource(db,now);
 if(await db.prepare("SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain') LIMIT 1").first())return {state:'queue_busy'};
 const qualityUnconfirmed=await checkReviewedTemplates(env,now);
 if(await queueCorrection(env,series,now)||await queueIntakeCorrection(env,series,now))return {state:'correction_queued',queued:true};
 if(await queueRecoveredServiceReview(env,series,now))return {state:'walter_review_queued',queued:true};
 // A single unreadable source or a whole page of out-of-policy artifacts
 // must not keep other eligible files from getting an independent decision.
 // Page size bounds each read, not the lifetime number of useful reviews.
 let readUnconfirmed=qualityUnconfirmed;
 for(let offset=0;;offset+=REVIEW_PAGE){
  const {results=[]}=await db.prepare(parentJobs(now,env)).bind(offset).all();
  for(const p of results){
   let content;try{content=await parentContent(env,p,now);}catch{readUnconfirmed=true;continue;}
   if(await queueReview(env,p,series,now,content))return {state:'walter_review_queued',queued:true};
  }
  if(results.length<REVIEW_PAGE)break;
 }
 // Do not report exhaustion when storage was actually unavailable; mutations
 // and immutable receipt failures are never caught by the per-artifact loop.
 if(readUnconfirmed)throw Error('supervisor_artifact_read_unconfirmed');
 return {state:'no_new_supervisor_work'};
}
// Source checks are separate from artifact supervision and hidden from the
// ordinary assignment list. Return only the latest independently metered check.
async function latestSourceCheck(db,now){
 const {results}=await db.prepare(`SELECT j.title,j.employee,w.error_code,w.finished_at,w.output,w.output_sha256,
  n.state AS release_state,n.merge_sha,n.deployed_at,n.deployment_run_id,a.commit_sha AS applied_commit,a.observed_at AS applied_at
 FROM hud_cloud_workforce_jobs w JOIN hud_cloud_workforce_jobs j ON w.id='wr-'||j.id AND w.task_id=j.id AND w.revision=j.output_sha256
 JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
 JOIN hud_hosted_workforce_usage v ON v.job_id=w.id AND v.output_sha256=w.output_sha256 AND v.actual_model=w.actual_model AND v.recorded_at=w.finished_at AND v.cost_usd=0 AND v.tokens_input>0 AND v.tokens_output>0 AND v.provider<>u.provider
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 JOIN hud_hosted_workforce_claims d ON d.job_id=w.id AND d.provider=v.provider AND d.route=v.requested_model AND d.actual_model=v.actual_model AND d.authorized_at BETWEEN 1 AND v.recorded_at
 LEFT JOIN hud_github_native_releases n ON n.job_id=j.id
 LEFT JOIN hud_github_patch_applied_sources a ON a.job_id=j.id AND a.output_sha256=j.output_sha256
 WHERE j.id LIKE 'gc-patch-src-%' AND j.employee IN ('Mike','Jane','Saul','Gus','Hank','Gale','Jesse')
 AND w.employee='Walter' AND w.state='needs_review' AND w.human_review<>'failed' AND w.error_code IN ('walter_accepted','walter_escalated')
 AND w.finished_at BETWEEN ? AND ? ORDER BY w.finished_at DESC,w.id DESC LIMIT 5`).bind(now-7*DAY,now).all();
 for(const r of results||[]){
  if(!nowOk(r.finished_at)||r.finished_at>now||!safe(r.title,240)||!HASH.test(r.output_sha256||'')||!safe(r.output,1200)||
     await hash(r.output)!==r.output_sha256||walterVerdict(r.output)!==r.error_code||
     r.error_code==='walter_escalated'&&walterReviewFormat(r.output)!=='explicit_escalation')continue;
  const deployed=r.release_state==='merged'&&/^[a-f0-9]{40}$/.test(r.merge_sha||'')&&r.applied_commit===r.merge_sha&&
   nowOk(r.applied_at)&&r.applied_at>=r.finished_at&&nowOk(r.deployed_at)&&r.deployed_at>=r.applied_at&&r.deployed_at<=now&&nowOk(r.deployment_run_id);
  return {source:'verified_independent_source_check',title:r.title,employee:r.employee,checked_at:r.finished_at,
   decision:r.error_code==='walter_accepted'?'accepted':'needs_revision',
   publication:r.release_state==='failed'?'blocked':deployed?'deployed':r.release_state==='merged'?'merged':'not_confirmed'};
 }
 return null;
}
export async function supervisorStatus(db,focusEnv={},now=Date.now()){
 const {results}=await db.prepare(`SELECT sr.parent_job_id,p.title,p.employee,w.state,w.error_code,w.output,w.output_sha256,n.artifact_type,
  CASE WHEN ${supervisorReviewProofSql('sr')} THEN 1 ELSE 0 END AS verified,sc.job_id AS correction_job_id,q.rule AS quality_rule
  FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs p ON p.id=sr.parent_job_id JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
  LEFT JOIN hud_native_python_requests n ON n.job_id=p.id
  LEFT JOIN hud_supervisor_corrections sc ON sc.reviewer_id=sr.reviewer_id
  LEFT JOIN hud_supervisor_quality_findings q ON q.reviewer_id=sr.reviewer_id AND q.artifact_sha256=sr.artifact_sha256
  WHERE (${catalogFocusAdmissionSql(focusEnv,'p.id')} OR w.state IN ('queued','running','uncertain')) ORDER BY sr.queued_at DESC LIMIT 50`).all();
 const out={source:'walter_internal_supervisor',accepted:0,needs_revision:0,reviewing:0,unconfirmed:0,resolved_earlier_reviews:0,last_decision:null,latest_source_check:await latestSourceCheck(db,now).catch(()=>null)};
 const verified=new Set();
 for(const row of results||[])if(row.verified===1&&HASH.test(row.output_sha256||'')&&await hash(row.output)===row.output_sha256&&safe(row.output)&&walterVerdict(row.output)===row.error_code&&(row.error_code==='walter_accepted'||walterReviewFormat(row.output)==='explicit_escalation'))verified.add(row.parent_job_id);
 for(const row of results||[]){
  if(verified.has(row.parent_job_id)){
   // A completed correction with its own exact independent decision becomes
   // the current disposition. Retain history, but don't count its parent again.
   if(row.correction_job_id&&verified.has(row.correction_job_id)){out.resolved_earlier_reviews++;continue;}
   const accepted=row.error_code==='walter_accepted'&&!SUPERVISOR_QUALITY_REASONS[row.quality_rule];out[accepted?'accepted':'needs_revision']++;
   if(!out.last_decision)out.last_decision={job_id:row.parent_job_id,title:row.title,employee:row.employee,decision:accepted?'accepted':'needs_revision',reason:(supervisorQualityReason(row.quality_rule,null,row.artifact_type)||walterReviewReason(row.output)||'').slice(0,240),model_decision:row.error_code==='walter_accepted'?'accepted':'needs_revision',quality_gate_rejected:!!SUPERVISOR_QUALITY_REASONS[row.quality_rule],correction_job_id:row.correction_job_id||null};
  }else if(['queued','running'].includes(row.state))out.reviewing++;else out.unconfirmed++;
 }
 return out;
}

// Only exact public business files with an actual accepted independent review
// appear as owner-ready documents. Never infer approval from a job status.
const businessDocumentTitles=Object.freeze({
 [PUBLIC_INTAKE_JOB]:'Client intake and quote instructions',
 [PUBLIC_INTAKE_CORRECTION]:'Client intake and quote instructions',
 'gc-biz-client-operations-delivery-v1':'Client delivery and acceptance guide',
 'gc-biz-inquiry-response-kit-v1':'Client inquiry response guide',
 'gc-biz-local-website-seo-kit-v1':'Local website SEO kit'
});
export async function projectReviewedBusinessFiles(db,project,revision=null){
 if(!Object.values(publicBusinessReviewProjects).includes(project)||revision!==null&&(!Number.isSafeInteger(revision)||revision<1))return [];
 const ids=Object.keys(businessDocumentTitles).filter(id=>publicBusinessReviewProjects[id]===project);
 const {results}=await db.prepare(`SELECT p.id,p.output,p.output_sha256,w.output review_output,w.output_sha256 review_sha
 FROM hud_cloud_workforce_jobs p JOIN hud_project_assignment_links l ON l.job_id=p.id
 JOIN hud_project_revisions pr ON pr.id=l.project_id AND pr.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=pr.id) AND pr.stage='active'
 JOIN hud_hosted_workforce_usage u ON u.job_id=p.id AND u.output_sha256=p.output_sha256 AND u.actual_model=p.actual_model AND u.recorded_at=p.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
 JOIN hud_hosted_workforce_claims c ON c.job_id=p.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 JOIN hud_supervisor_reviews sr ON sr.parent_job_id=p.id AND sr.parent_output_sha256=p.output_sha256 AND sr.project_id=l.project_id AND sr.project_revision=pr.revision AND sr.parent_provider=u.provider AND sr.reviewer_id='wr-'||p.id AND sr.artifact_sha256 IS NULL
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
 WHERE l.project_id=? AND (? IS NULL OR pr.revision=?) AND p.id IN (${ids.map(()=>'?').join(',')}) AND p.state='needs_review' AND p.human_review<>'failed'
 AND w.error_code='walter_accepted' AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')}
 ORDER BY p.finished_at DESC LIMIT 5`).bind(project,revision,revision,...ids).all();
 const files=[];
 for(const row of results||[]){
  if(!Object.hasOwn(businessDocumentTitles,row.id)||!HASH.test(row.output_sha256||'')||!HASH.test(row.review_sha||'')||!safe(row.output,PUBLIC_OBJECTIVE_REVIEW_ARTIFACT_BYTES)||!safe(row.review_output,1200)||await hash(row.output)!==row.output_sha256||await hash(row.review_output)!==row.review_sha||walterVerdict(row.review_output)!=='walter_accepted')continue;
  const href='/api/hud/workforce/artifact/'+row.id+'/'+row.output_sha256;
  files.push({id:row.id,title:businessDocumentTitles[row.id],sha256:row.output_sha256,href:href+'/reviewed-docx',verified:true});
 }
 return files;
}
export async function reviewedBusinessDocument(db,id,digest){
 if(!Object.hasOwn(businessDocumentTitles,id)||!HASH.test(digest||''))return null;
 return (await projectReviewedBusinessFiles(db,publicBusinessReviewProjects[id]).catch(()=>[])).find(r=>r.id===id&&r.sha256===digest)||null;
}
