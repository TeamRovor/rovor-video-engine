// The completed service catalog is an intermediate business result, not the
// end of the approved work. Use its actual four reviewed files to discover
// one distinct, usable customer decision resource. No extra planner call.
import {serviceCatalogReference,SERVICE_CATALOG_PROJECT as PROJECT} from './project-service-catalog.mjs';
import {serviceCoverageLabels} from './service-coverage-opportunities.mjs';
import {supervisorReviewProofSql,supervisorQualityFindingSql} from './supervisor-policy.mjs';
import {RECOVERED_SERVICE_REVIEW_PREFIX} from './recovered-service-review-policy.mjs';
import {nativePythonPrompt,PYTHON_IMAGE} from './native-python-tools.mjs';
const TASK='service-catalog-fit-guide-v1',JOB='gc-native-python-c21ff655f06f6f9ca1d6d047e4b7f539',TITLE='Service fit and project discovery guide';
const BRIEF='Walter: create a distinct HTML companion for ROVOR business operations and client-ready website services. The independent accepted service catalog contains Branding, Advertising & local presence, Customer experience, and Complete digital renovation. Produce a practical client-facing service fit guide with four distinct real-world problem signals, how to choose a primary service, when services should be combined, what information to bring to discovery, and a clear decision path for the next conversation. It must be a polished standalone private HTML page, not another catalog, intake form, project plan, or generic description. Use no invented customers, rates, fixed revision counts, delivery formats, deadlines, reporting commitments or guaranteed outcomes. Do not publish, contact anyone or use external resources.';
const prompt=nativePythonPrompt('html',BRIEF),esc=s=>"'"+s.replaceAll("'","''")+"'",HASH=/^[a-f0-9]{64}$/;
export const isServiceCatalogFollowthrough=task=>task===TASK;
const tasks=serviceCoverageLabels.map(({key})=>'service-coverage-'+key+'-v1');
const taskList=tasks.map(esc).join(',');
const field=(alias,name)=>`json_extract(CASE WHEN ${alias}.type='object' THEN ${alias}.value ELSE '{}' END,'$.${name}')`;
const reviewInput=w=>`CASE WHEN json_valid(substr(${w}.prompt,${RECOVERED_SERVICE_REVIEW_PREFIX.length+1})) THEN substr(${w}.prompt,${RECOVERED_SERVICE_REVIEW_PREFIX.length+1}) ELSE '{}' END`;
// Only a concrete exact accepted file can become a source, not the earlier
// failed producer or an independently rejected source.
export function reviewedServiceDependencyProofSql(alias,project,revision,series){
 const f=n=>field(alias,n);
 const usage=(job,u,c)=>`JOIN hud_hosted_workforce_usage ${u} ON ${u}.job_id=${job}.id AND ${u}.output_sha256=${job}.output_sha256 AND ${u}.actual_model=${job}.actual_model AND ${u}.recorded_at=${job}.finished_at AND ${u}.cost_usd=0 AND ${u}.tokens_input>0 AND ${u}.tokens_output>0 JOIN hud_hosted_workforce_claims ${c} ON ${c}.job_id=${job}.id AND ${c}.provider=${u}.provider AND ${c}.route=${u}.requested_model AND ${c}.actual_model=${u}.actual_model AND ${c}.authorized_at BETWEEN 1 AND ${u}.recorded_at`;
 return `(${f('kind')}='reviewed_service' AND ${f('project')}=${project} AND ${project}='${PROJECT}' AND ${f('task_id')} IN (${taskList}) AND EXISTS(
  SELECT 1 FROM hud_project_objective_assignments a JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.task_id=a.task_id AND j.revision=a.task_revision AND j.source_commit=a.source_commit
  JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=a.project_id
  WHERE a.project_id=${project} AND a.project_revision=${revision} AND a.series_approved_at=${series} AND a.task_id=${f('task_id')} AND a.job_id=${f('job_id')} AND a.canonical_job_id=a.job_id AND a.objective='win-qualified-clients' AND a.task_revision='v2' AND j.human_review<>'failed'
  AND ((${f('source')}='native' AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND EXISTS(
   SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete' AND x.image='${PYTHON_IMAGE}'
   JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256 AND sr.project_id=a.project_id AND sr.project_revision=a.project_revision AND sr.series_approved_at=a.series_approved_at
   JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted' ${usage('j','u','cl')}
   WHERE n.id=${f('id')} AND n.job_id=j.id AND n.project_id=a.project_id AND n.project_revision=a.project_revision AND n.series_approved_at=a.series_approved_at AND n.artifact_type='html' AND x.artifact_sha256=${f('sha')} AND u.provider=sr.parent_provider AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')}) )
 OR (${f('source')}='recovered' AND j.state IN ('failed','needs_review') AND EXISTS(
   SELECT 1 FROM hud_project_failed_artifact_recoveries r JOIN hud_cloud_workforce_jobs w ON w.id='wr-service-recovery-'||r.id AND w.task_id=r.id AND w.revision=r.sha256 AND w.employee='Walter' AND w.kind='checklist' AND w.state='needs_review' AND w.error_code='walter_accepted' AND w.human_review<>'failed' ${usage('w','u','cl')}
   WHERE r.id=${f('id')} AND r.failed_job_id=j.id AND r.task_id=a.task_id AND r.task_revision=a.task_revision AND r.project_id=a.project_id AND r.project_revision=a.project_revision AND r.series_approved_at=a.series_approved_at AND r.recipe_version='public-service-page-recovery-v1' AND r.artifact_type='html' AND r.sha256=${f('sha')}
    AND substr(w.prompt,1,${RECOVERED_SERVICE_REVIEW_PREFIX.length})=${esc(RECOVERED_SERVICE_REVIEW_PREFIX)} AND json_extract(${reviewInput('w')},'$.objective')=json_extract(j.prompt,'$.brief') AND json_extract(${reviewInput('w')},'$.artifact_sha256')=r.sha256 AND json_extract(${reviewInput('w')},'$.artifact')=r.content)))))`;
}
const catalogGuard=(project,revision,series,hash)=>`EXISTS(SELECT 1 FROM hud_project_actions p WHERE p.project_id=${project} AND p.revision=${revision} AND p.action='service-catalog' AND p.state='verified' AND p.artifact_sha256=${hash}) AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series z WHERE z.id=1 AND z.active=1 AND z.approved_at=${series})`;
export const serviceCatalogFollowthroughAdmissionSql=a=>`(${a}.task_id<>'${TASK}' OR (${a}.job_id='${JOB}' AND ${a}.canonical_job_id=${a}.job_id AND ${a}.project_id='${PROJECT}' AND ${a}.task_revision='v2' AND ${a}.objective='win-qualified-clients'
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.id=${a}.job_id AND j.task_id='${TASK}' AND j.employee='Walter' AND j.kind='plan' AND j.title=${esc(TITLE)} AND j.prompt=${esc(prompt)})
 AND EXISTS(SELECT 1 FROM hud_project_objective_dependency_receipts r WHERE r.job_id=${a}.job_id AND json_array_length(r.evidence)=4 AND (SELECT COUNT(DISTINCT json_extract(value,'$.task_id')) FROM json_each(r.evidence) WHERE json_extract(value,'$.task_id') IN (${taskList}))=4 AND NOT EXISTS(SELECT 1 FROM json_each(r.evidence) dep WHERE json_extract(dep.value,'$.kind')<>'reviewed_service' OR json_extract(dep.value,'$.catalog_sha')<>json_extract(r.evidence,'$[0].catalog_sha'))
 AND length(json_extract(r.evidence,'$[0].catalog_sha'))=64)))`;
// This wake is immutable new work only, never repeat the periodically updated
// project-action timestamp or artificially consume slots.
export const serviceCatalogFollowthroughChangedSql=`EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id LIKE 'wr-service-recovery-%' AND error_code='walter_accepted' AND finished_at>=?)`;
export async function serviceCatalogFollowthroughCandidate(env,projects,series,commit,now){
 const p=projects.get(PROJECT),db=env.DB;if(!p||p.links.n>=11||p.p.stage!=='active'||p.p.open_milestone!==1||!prompt)return null;
 if(await db.prepare("SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.id=? OR j.task_id=? OR EXISTS(SELECT 1 FROM hud_project_assignment_links l WHERE l.job_id=j.id AND l.project_id=? AND (lower(j.title) LIKE '%service fit%guide%' OR lower(j.title) LIKE '%service comparison%guide%')) LIMIT 1").bind(JOB,TASK,PROJECT).first())return null;
 // The materialized catalog must independently revalidate exact bytes, not
 // solely a cached project checkpoint or a previously produced digest.
 const cat=await serviceCatalogReference(db,PROJECT,p.p.revision,now);if(!cat||!HASH.test(cat.sha256)||cat.source_count!==4)return null;
 if(!await db.prepare('SELECT 1 WHERE '+catalogGuard('?', '?','?','?')).bind(PROJECT,p.p.revision,cat.sha256,series.approved_at).first().catch(()=>null))return null;
 const dependencies=[];
 for(const {key,sha256} of cat.source_refs){
  const task_id='service-coverage-'+key+'-v1';
  let r=await db.prepare(`SELECT r.id,r.failed_job_id job_id,'recovered' AS source FROM hud_project_failed_artifact_recoveries r WHERE r.task_id=? AND r.sha256=? AND r.project_id=? AND r.project_revision=? AND r.series_approved_at=?`).bind(task_id,sha256,PROJECT,p.p.revision,series.approved_at).first();
  if(!r)r=await db.prepare(`SELECT n.id,n.job_id,'native' AS source FROM hud_native_python_requests n JOIN hud_project_objective_assignments a ON a.job_id=n.job_id JOIN hud_native_python_effective_attempts x ON x.id=n.id WHERE a.task_id=? AND x.artifact_sha256=? AND n.project_id=? AND n.project_revision=? AND n.series_approved_at=?`).bind(task_id,sha256,PROJECT,p.p.revision,series.approved_at).first();
  if(!r)return null;dependencies.push({kind:'reviewed_service',source:r.source,id:r.id,job_id:r.job_id,task_id,project:PROJECT,sha:sha256,catalog_sha:cat.sha256});
 }
 if(dependencies.length!==4)return null;
 return {job:{id:JOB,task_id:TASK,employee:'Walter',kind:'plan',title:TITLE,prompt,source_commit:commit},project:PROJECT,revision:'v2',canonical_job_id:JOB,objective:'win-qualified-clients',artifact_type:'html',dependencies,serviceCatalogFollowthrough:cat.sha256};
}
export function serviceCatalogFollowthroughQueueGuard(c,project,revision,series){
 if(project!==PROJECT||c.job.id!==JOB||c.job.prompt!==prompt||!HASH.test(c.serviceCatalogFollowthrough||''))throw Error('service_catalog_scope_invalid');
 return {sql:catalogGuard('?', '?','?','?'),args:[project,revision,c.serviceCatalogFollowthrough,series.approved_at]};
}
export async function revalidateServiceCatalogFollowthrough(db,pending,now=Date.now()){const a=await db.prepare("SELECT a.project_id,a.project_revision,json_extract(r.evidence,'$[0].catalog_sha') sha FROM hud_project_objective_assignments a JOIN hud_project_objective_dependency_receipts r ON r.job_id=a.job_id WHERE a.job_id=? AND "+serviceCatalogFollowthroughAdmissionSql('a')).bind(pending.job_id).first();if(!a)return false;const cat=await serviceCatalogReference(db,a.project_id,a.project_revision,now);return cat?.sha256===a.sha;}
