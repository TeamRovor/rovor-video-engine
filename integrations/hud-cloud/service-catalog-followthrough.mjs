import {editorialItem,editorialWindow} from './walter-editorial.mjs';
import {campaignItem,campaignOpportunities,campaignRoleOpportunities,nextCampaignRepair,campaignReceiptHold,campaignFailedFormatProofSql} from './service-campaign-opportunities.mjs';
// The completed service catalog is an intermediate business result, not the
// end of the approved work. Use its actual four reviewed files to discover
// distinct client resources. No extra planner call.
import {serviceCatalogReference,SERVICE_CATALOG_PROJECT as PROJECT} from './project-service-catalog.mjs';
import {serviceCoverageLabels} from './service-coverage-opportunities.mjs';
import {TASK,catalogAssignments,catalogBusinessAssignments,HASH,catalogGuard,serviceCatalogFollowthroughAdmissionSql,catalogAutonomyEnabled} from './service-catalog-followthrough-policy.mjs';
export {isServiceCatalogFollowthrough,serviceCatalogFollowthroughAdmissionSql,reviewedServiceDependencyProofSql} from './service-catalog-followthrough-policy.mjs';
// A verified catalog can materialize after the last review, while the
// objective clock keeps sliding on cache hits. Revisit on a half-hour VPS
// heartbeat boundary, using the existing tick only. This invalidates a
// negative lookup, never a job identity, cooldown or admission decision.
export const serviceCatalogFollowthroughChangedSql=`EXISTS(
 SELECT 1 FROM (SELECT ? AS last_check) c WHERE
 EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id LIKE 'wr-service-recovery-%' AND error_code='walter_accepted' AND finished_at>=c.last_check)
 OR EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at/1800000>c.last_check/1800000))`;

const DAY=86400000;
// Gate only NEW editorial selection. Queued editorial identities, briefs and
// editorialAdmissionSql stay unchanged so already admitted jobs remain valid.
async function editorialSelectionAllowed(db,now){
 try{
  const row=await db.prepare(`SELECT
    SUM(CASE WHEN w.error_code='walter_accepted' THEN 1 ELSE 0 END) AS accepted,
    COUNT(*) AS reviewed
   FROM hud_cloud_workforce_jobs j
   JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id
   JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
   WHERE j.task_id LIKE 'service-catalog-post-%' AND w.employee='Walter'
    AND w.state='needs_review' AND w.error_code IN ('walter_accepted','walter_escalated')
    AND w.finished_at BETWEEN ? AND ?`).bind(now-3*DAY,now).first();
  if(!row||!Number.isSafeInteger(row.reviewed)||row.reviewed<4)return true;
  return (row.accepted||0)/row.reviewed>=0.4;
 }catch{return true;}
}
export async function nextCatalogAssignment(db,now,holdCampaign=false){
 const editorial=await editorialSelectionAllowed(db,now)?editorialWindow(now):[];
 const choices=[...catalogAssignments,...catalogBusinessAssignments,...(holdCampaign?[]:[...campaignRoleOpportunities(),...campaignOpportunities()]),...editorial];
 const {results}=await db.prepare(`SELECT j.id,j.task_id,j.title FROM hud_cloud_workforce_jobs j
 WHERE j.task_id IN (SELECT value FROM json_each(?)) OR j.id IN (SELECT value FROM json_each(?))
 OR EXISTS(SELECT 1 FROM hud_project_assignment_links l WHERE l.job_id=j.id AND l.project_id=?
 AND (lower(j.title) IN (SELECT value FROM json_each(?)) OR lower(j.title) LIKE '%service fit%guide%' OR lower(j.title) LIKE '%service comparison%guide%'))`)
 .bind(JSON.stringify(choices.map(a=>a.task)),JSON.stringify(choices.map(a=>a.id)),PROJECT,JSON.stringify(choices.map(a=>a.title.toLowerCase()))).all();
 return choices.find(a=>a.prompt&&!results.some(j=>j.id===a.id||j.task_id===a.task||
  j.title.toLowerCase()===a.title.toLowerCase()||a.task===TASK&&/service (fit|comparison).*guide/i.test(j.title)))??null;
}
export async function serviceCatalogFollowthroughCandidate(env,projects,series,commit,now){
 if(!catalogAutonomyEnabled(env))return null;
 const p=projects.get(PROJECT),db=env.DB;if(!p||p.links.n>=11||p.p.stage!=='active'||p.p.open_milestone!==1)return null;
 const hold=await campaignReceiptHold(db,commit);
 const item=await nextCatalogAssignment(db,now,hold)||(!hold&&await nextCampaignRepair(db));if(!item)return null;
 const {id:JOB,task:taskId,title:TITLE,prompt}=item;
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
 return {job:{id:JOB,task_id:taskId,employee:item.employee||'Saul',kind:'plan',title:TITLE,prompt,source_commit:commit},project:PROJECT,revision:'v2',canonical_job_id:JOB,objective:'win-qualified-clients',artifact_type:item.kind||'html',dependencies,serviceCatalogFollowthrough:cat.sha256};
}
export function serviceCatalogFollowthroughQueueGuard(c,project,revision,series){
 const item=[...catalogAssignments,...catalogBusinessAssignments].find(a=>a.task===c.job.task_id)||campaignItem(c.job.task_id)||editorialItem(c.job.task_id);
 if(project!==PROJECT||!item||(item.employee&&c.job.employee!==item.employee)||item.kind&&c.artifact_type!==item.kind||c.job.id!==item.id||c.job.title!==item.title||c.job.prompt!==item.prompt||!HASH.test(c.serviceCatalogFollowthrough||''))throw Error('service_catalog_scope_invalid');
 if(item.task.endsWith('-repair-v2')){const old=campaignItem(item.task.replace(/-repair-v2$/,'-v1'));return {sql:catalogGuard('?', '?','?','?')+" AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs r WHERE r.id=? AND r.task_id=? AND "+campaignFailedFormatProofSql('r')+")",args:[project,revision,c.serviceCatalogFollowthrough,series.approved_at,old.id,old.task]};}
 return {sql:catalogGuard('?', '?','?','?'),args:[project,revision,c.serviceCatalogFollowthrough,series.approved_at]};
}
export async function revalidateServiceCatalogFollowthrough(db,pending,now=Date.now()){const a=await db.prepare("SELECT a.project_id,a.project_revision,json_extract(r.evidence,'$[0].catalog_sha') sha FROM hud_project_objective_assignments a JOIN hud_project_objective_dependency_receipts r ON r.job_id=a.job_id WHERE a.job_id=? AND "+serviceCatalogFollowthroughAdmissionSql('a')).bind(pending.job_id).first();if(!a)return false;const cat=await serviceCatalogReference(db,a.project_id,a.project_revision,now);return cat?.sha256===a.sha;}
