// Hosted work is now governed by actual verified free provider availability,
// explicit owner intent, STOP, cooldowns and the existing serial execution
// gates. These largest safe integer wire bounds are not operational daily
// quotas; preserve separate classifications for legacy bounded callers.
export const HOSTED_PROVIDER_LIMITED=true;
export const HOSTED_PRIORITY_DAILY=2147483647;
export const HOSTED_BACKGROUND_DAILY=HOSTED_PRIORITY_DAILY-24;
// Only durable, explicit request records exempt attempts from the background cap.
// An unknown, missing or expired classification always counts against both caps.
export const events = `SELECT job_id, at FROM (
 SELECT id AS job_id, started_at AS at FROM hud_cloud_workforce_jobs WHERE started_at>=?
 UNION ALL SELECT job_id,rejected_at FROM (
 SELECT job_id,rejected_at FROM hud_hosted_workforce_rejections WHERE rerouted=1
 UNION ALL SELECT job_id,rejected_at FROM hud_hosted_retry_history
 ) WHERE rejected_at>=?
)`;
const background = `NOT EXISTS(SELECT 1 FROM hud_chat_work_assignments a WHERE a.job_id=ev.job_id)
 AND NOT EXISTS(SELECT 1 FROM hud_owner_canonical_assignments a WHERE a.job_id=ev.job_id)
 AND NOT EXISTS(SELECT 1 FROM hud_github_patch_task_sources a WHERE a.job_id=ev.job_id OR (ev.job_id LIKE 'wr-gc-patch-src-%' AND a.job_id=substr(ev.job_id,4)))
 AND NOT EXISTS(SELECT 1 FROM hud_native_direct_source_stages a WHERE a.stage_job_id=ev.job_id)`;
export const backgroundEvents = `SELECT at FROM (${events}) ev WHERE ${background}`;
// Legacy bounded callers retain the separate background/overall accounting.
// For live hosted provider-governed work the wire bounds cannot practically
// constrain an assignment; provider authorization and rate holds still do.
export const attemptCount = (priority='0') => `(SELECT CASE WHEN ${priority} THEN COUNT(*)
 ELSE MAX(COUNT(*)-24, COUNT(CASE WHEN ${background} THEN 1 END)) END
 FROM (${events}) ev)`;
