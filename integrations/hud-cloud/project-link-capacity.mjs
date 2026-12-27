// Historical terminal failures have no project file to occupy a delivery slot.
// Keep their immutable job, objective and project-link rows; a retryable 429
// or any recorded output/usage still reserves the original slot.
export const archivedObjectiveLinkSql=(l='l')=>`EXISTS(
 SELECT 1 FROM hud_project_objective_assignments a
 JOIN hud_cloud_workforce_jobs failed ON failed.id=a.job_id
 WHERE a.project_id=${l}.project_id AND a.job_id=${l}.job_id
 AND failed.state='failed' AND COALESCE(failed.error_code,'')<>'chat_rate_limited'
 AND failed.output IS NULL AND failed.output_sha256 IS NULL
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=failed.id))`;
export const projectCapacityLinksSql=`SELECT COUNT(*) FROM hud_project_assignment_links l WHERE l.project_id=? AND NOT ${archivedObjectiveLinkSql()}`;
