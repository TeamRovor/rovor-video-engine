// Immutable independent review and quality-finding proof shared by admission policies.
export const supervisorReviewProofSql=r=>`EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs w
 JOIN hud_hosted_workforce_usage u ON u.job_id=w.id AND u.output_sha256=w.output_sha256 AND u.actual_model=w.actual_model AND u.recorded_at=w.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
 JOIN hud_hosted_workforce_claims c ON c.job_id=w.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 WHERE w.id=${r}.reviewer_id AND w.task_id=${r}.parent_job_id AND w.revision=${r}.parent_output_sha256
 AND w.employee='Walter' AND w.state='needs_review' AND w.error_code IN ('walter_accepted','walter_escalated') AND w.human_review<>'failed'
 AND u.provider<>${r}.parent_provider AND length(w.output_sha256)=64)`;
export const supervisorQualityFindingSql=r=>`EXISTS(SELECT 1 FROM hud_supervisor_quality_findings q WHERE q.reviewer_id=${r}.reviewer_id AND q.artifact_sha256=${r}.artifact_sha256 AND q.rule IN ('manifest_unverified_fields','qc_unverified_specs','qc_recorded_decision','template_structure'))`;
