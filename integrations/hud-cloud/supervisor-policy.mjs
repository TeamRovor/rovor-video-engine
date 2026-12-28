// Walter's private business review is not human approval or publication.
// These gates bind the exact delegated review and any single native correction.
const liveAt=n=>Number.isSafeInteger(n)&&n>0?n:0;
export const supervisorReviewJobSql=id=>`EXISTS(SELECT 1 FROM hud_supervisor_reviews sr WHERE sr.reviewer_id=${id})`;
export const supervisorCorrectionJobSql=id=>`EXISTS(SELECT 1 FROM hud_supervisor_corrections sc WHERE sc.job_id=${id})`;
export const supervisorManagedSql=id=>`EXISTS(SELECT 1 FROM hud_supervisor_reviews sr WHERE sr.parent_job_id=${id})`;
export const supervisorReviewProofSql=r=>`EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs w
 JOIN hud_hosted_workforce_usage u ON u.job_id=w.id AND u.output_sha256=w.output_sha256 AND u.actual_model=w.actual_model AND u.recorded_at=w.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
 JOIN hud_hosted_workforce_claims c ON c.job_id=w.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 WHERE w.id=${r}.reviewer_id AND w.task_id=${r}.parent_job_id AND w.revision=${r}.parent_output_sha256
 AND w.employee='Walter' AND w.state='needs_review' AND w.error_code IN ('walter_accepted','walter_escalated') AND w.human_review<>'failed'
 AND u.provider<>${r}.parent_provider AND length(w.output_sha256)=64)`;
export const supervisorQualityFindingSql=r=>`EXISTS(SELECT 1 FROM hud_supervisor_quality_findings q WHERE q.reviewer_id=${r}.reviewer_id AND q.artifact_sha256=${r}.artifact_sha256 AND q.rule IN ('manifest_unverified_fields','qc_unverified_specs','qc_recorded_decision','template_structure'))`;
export const supervisorRequiresCorrectionSql=(r,w)=>`(${w}.error_code='walter_escalated' OR ${supervisorQualityFindingSql(r)})`;
const parentScope=(r,now)=>`EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs p
 JOIN hud_project_assignment_links l ON l.job_id=p.id AND l.project_id=${r}.project_id
 JOIN hud_project_revisions pr ON pr.id=l.project_id AND pr.revision=${r}.project_revision AND pr.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=${r}.series_approved_at AND z.expires_at>${liveAt(now)}
 JOIN hud_hosted_workforce_usage u ON u.job_id=p.id AND u.output_sha256=p.output_sha256 AND u.actual_model=p.actual_model AND u.recorded_at=p.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
 JOIN hud_hosted_workforce_claims c ON c.job_id=p.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 WHERE p.id=${r}.parent_job_id AND p.state='needs_review' AND p.output_sha256=${r}.parent_output_sha256
 AND p.human_review='not_recorded' AND u.provider=${r}.parent_provider AND pr.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=pr.id)
 AND (${r}.artifact_sha256 IS NULL OR EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id WHERE n.job_id=p.id AND n.project_id=pr.id AND n.project_revision=pr.revision AND x.state='complete' AND x.artifact_sha256=${r}.artifact_sha256)))`;
const correctionAdmissionSql=(id,now)=>`(NOT ${supervisorCorrectionJobSql(id)} OR EXISTS(SELECT 1 FROM hud_supervisor_corrections sc JOIN hud_supervisor_reviews sr ON sr.reviewer_id=sc.reviewer_id JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
 WHERE sc.job_id=${id} AND sc.review_sha256=w.output_sha256 AND ${supervisorRequiresCorrectionSql('sr','w')}
 AND sr.project_id=sc.project_id AND sr.project_revision=sc.project_revision AND sr.series_approved_at=sc.series_approved_at AND ${parentScope('sr',now)} AND ${supervisorReviewProofSql('sr')}))`;
export const supervisorAdmissionSql=(id,now)=>`((NOT ${supervisorReviewJobSql(id)} OR EXISTS(SELECT 1 FROM hud_supervisor_reviews sr WHERE sr.reviewer_id=${id} AND ${parentScope('sr',now)}))
 AND ${correctionAdmissionSql(id,now)})`;
// Native jobs create artifacts; a supervisor decision must never enter the execution lane.
export const nativeSupervisorAdmissionSql=(id,now)=>`(NOT ${supervisorReviewJobSql(id)} AND ${correctionAdmissionSql(id,now)})`;
export const supervisorIndependentSql=(id,provider)=>`(NOT ${supervisorReviewJobSql(id)} OR EXISTS(SELECT 1 FROM hud_supervisor_reviews sr WHERE sr.reviewer_id=${id} AND sr.parent_provider<>${provider}))`;
export const supervisorDecisionSql=id=>`(SELECT CASE WHEN ${supervisorReviewProofSql('sr')} THEN CASE WHEN ${supervisorQualityFindingSql('sr')} THEN 'quality_gate_rejected' ELSE (SELECT error_code FROM hud_cloud_workforce_jobs WHERE id=sr.reviewer_id) END ELSE 'walter_pending' END FROM hud_supervisor_reviews sr WHERE sr.parent_job_id=${id})`;
// New explicit owner tasks go first; review and correction remain durable.
export const supervisorDispatchSql=(id,now)=>`((NOT ${supervisorReviewJobSql(id)} AND NOT ${supervisorCorrectionJobSql(id)}) OR (
 NOT EXISTS(SELECT 1 FROM hud_pending_typed_work a WHERE a.state='waiting' AND a.expires_at>${liveAt(now)})
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests a WHERE a.state='waiting' AND a.expires_at>${liveAt(now)})
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id AND j.state='queued'
  WHERE n.expires_at>${liveAt(now)} AND NOT EXISTS(SELECT 1 FROM hud_project_objective_assignments oa WHERE oa.job_id=n.job_id)
  AND NOT ${supervisorCorrectionJobSql('n.job_id')} AND j.id<>'gc-native-python-bdb40955d08c0a8f6acc804e64449e1e')))`;
