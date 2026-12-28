import {supervisorReviewProofSql,supervisorRequiresCorrectionSql} from './supervisor-policy.mjs';
// Historical terminal failures have no project file to occupy a delivery slot.
// Keep their immutable job, objective and project-link rows; a retryable 429
// or recorded output/usage reserves the original slot unless the exact saved
// result is independently rejected or a native artifact is definitively invalid.
export const archivedObjectiveLinkSql=(l='l')=>`(EXISTS(
 SELECT 1 FROM hud_project_objective_assignments a
 JOIN hud_cloud_workforce_jobs failed ON failed.id=a.job_id
 WHERE a.project_id=${l}.project_id AND a.job_id=${l}.job_id
 AND failed.state='failed' AND COALESCE(failed.error_code,'')<>'chat_rate_limited'
 AND failed.output IS NULL AND failed.output_sha256 IS NULL
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=failed.id))
 OR EXISTS(SELECT 1 FROM hud_supervisor_reviews sr
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
 JOIN hud_cloud_workforce_jobs j ON j.id=sr.parent_job_id AND j.output_sha256=sr.parent_output_sha256
 WHERE sr.project_id=${l}.project_id AND sr.parent_job_id=${l}.job_id
 AND j.state='needs_review' AND ${supervisorReviewProofSql('sr')} AND ${supervisorRequiresCorrectionSql('sr','w')})
 OR EXISTS(SELECT 1 FROM hud_native_python_requests n
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='failed' AND x.error_code='sandbox_artifact_invalid'
 JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id AND j.state='needs_review' AND j.error_code='native_tool_call_recorded'
 WHERE n.project_id=${l}.project_id AND n.job_id=${l}.job_id AND x.artifact_sha256 IS NULL AND x.content_b64 IS NULL))`;
export const projectCapacityLinksSql=`SELECT COUNT(*) FROM hud_project_assignment_links l WHERE l.project_id=? AND NOT ${archivedObjectiveLinkSql()}`;
