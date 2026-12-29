import {reviewedServiceDependencyProofSql} from './service-catalog-followthrough.mjs';
// Immutable typed dependency receipts bound to exact current project scope.
// Never promote a rejected native output or treat a deterministic recovery as inference.
import {ownerArtifactRejectedSql} from './supervisor-policy.mjs';
import {PYTHON_IMAGE} from './native-python-tools.mjs';
import {RECOVERY_RECIPE_VERSION} from './recovered-template-recipes.mjs';
const field=(alias,name)=>`json_extract(CASE WHEN ${alias}.type='object' THEN ${alias}.value ELSE '{}' END,'$.${name}')`;
export function objectiveDependencyProofSql(alias,project,revision,series){
 const f=n=>field(alias,n);
 return `COALESCE((${alias}.type='object' AND ${f('project')}=${project}
 AND ((${f('kind')}='native' AND EXISTS(
   SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id
   JOIN hud_cloud_workforce_jobs q ON q.id=n.job_id
   JOIN hud_project_assignment_links l ON l.job_id=q.id AND l.project_id=n.project_id
   WHERE n.id=${f('id')} AND n.job_id=${f('job_id')} AND q.task_id=${f('task_id')}
    AND n.project_id=${project} AND n.project_revision=${revision} AND n.series_approved_at=${series}
    AND x.state='complete' AND x.image='${PYTHON_IMAGE}' AND x.artifact_sha256=${f('sha')}
    AND q.state='needs_review' AND q.error_code='native_tool_call_recorded' AND q.human_review<>'failed'
    AND NOT ${ownerArtifactRejectedSql('q','x.artifact_sha256')}))
 OR (${f('kind')}='recovered' AND EXISTS(
   SELECT 1 FROM hud_project_recovered_templates r JOIN hud_cloud_workforce_jobs q ON q.id=r.parent_job_id
   JOIN hud_project_assignment_links l ON l.job_id=q.id AND l.project_id=r.project_id
   JOIN hud_supervisor_corrections sc ON sc.job_id=r.correction_job_id AND sc.reviewer_id=r.reviewer_id
   WHERE r.id=${f('id')} AND r.parent_job_id=${f('job_id')} AND r.task_id=${f('task_id')} AND r.sha256=${f('sha')}
    AND r.recipe_version='${RECOVERY_RECIPE_VERSION}' AND r.project_id=${project} AND r.project_revision=${revision} AND r.series_approved_at=${series}
    AND q.task_id=r.task_id AND q.revision=r.task_revision AND q.state='needs_review' AND q.human_review<>'failed'
    AND sc.project_id=r.project_id AND sc.project_revision=r.project_revision AND sc.series_approved_at=r.series_approved_at
    AND ${ownerArtifactRejectedSql('q','r.rejected_sha256')})) OR ${reviewedServiceDependencyProofSql(alias,project,revision,series)})),0)`;
}
export const objectiveDependencyAdmissionSql=a=>`NOT EXISTS(
 SELECT 1 FROM hud_project_objective_dependency_receipts r,json_each(r.evidence) dep WHERE r.job_id=${a}.job_id AND NOT ${objectiveDependencyProofSql('dep',a+'.project_id',a+'.project_revision',a+'.series_approved_at')})`;
