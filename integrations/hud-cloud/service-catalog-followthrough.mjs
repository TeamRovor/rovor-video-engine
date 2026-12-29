// The completed service catalog is an intermediate business result, not the
// end of the approved work. Use its actual four reviewed files to discover
// one distinct, usable customer decision resource. No extra planner call.
import {serviceCatalogReference,SERVICE_CATALOG_PROJECT as PROJECT} from './project-service-catalog.mjs';
import {serviceCoverageLabels} from './service-coverage-opportunities.mjs';
import {TASK,JOB,TITLE,prompt,HASH,catalogGuard,serviceCatalogFollowthroughAdmissionSql} from './service-catalog-followthrough-policy.mjs';
export {isServiceCatalogFollowthrough,serviceCatalogFollowthroughAdmissionSql,reviewedServiceDependencyProofSql} from './service-catalog-followthrough-policy.mjs';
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
 return {job:{id:JOB,task_id:TASK,employee:'Saul',kind:'plan',title:TITLE,prompt,source_commit:commit},project:PROJECT,revision:'v2',canonical_job_id:JOB,objective:'win-qualified-clients',artifact_type:'html',dependencies,serviceCatalogFollowthrough:cat.sha256};
}
export function serviceCatalogFollowthroughQueueGuard(c,project,revision,series){
 if(project!==PROJECT||c.job.id!==JOB||c.job.prompt!==prompt||!HASH.test(c.serviceCatalogFollowthrough||''))throw Error('service_catalog_scope_invalid');
 return {sql:catalogGuard('?', '?','?','?'),args:[project,revision,c.serviceCatalogFollowthrough,series.approved_at]};
}
export async function revalidateServiceCatalogFollowthrough(db,pending,now=Date.now()){const a=await db.prepare("SELECT a.project_id,a.project_revision,json_extract(r.evidence,'$[0].catalog_sha') sha FROM hud_project_objective_assignments a JOIN hud_project_objective_dependency_receipts r ON r.job_id=a.job_id WHERE a.job_id=? AND "+serviceCatalogFollowthroughAdmissionSql('a')).bind(pending.job_id).first();if(!a)return false;const cat=await serviceCatalogReference(db,a.project_id,a.project_revision,now);return cat?.sha256===a.sha;}
