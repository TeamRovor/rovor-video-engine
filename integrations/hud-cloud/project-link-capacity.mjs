import {supervisorReviewProofSql,supervisorRequiresCorrectionSql,supervisorQualityFindingSql} from './supervisor-policy.mjs';
// Count active/unresolved work, not a lifetime number of deliverables. Older
// successful and rejected decisions and their exact links remain immutable.
// The existing Files index keeps accepted artifacts discoverable.
// Settled no-output failures from any linked lane, including supervisor corrections,
// must not reserve a live project slot forever. Preserve unknown/uncertain or receipted work.
const unusableLinkSql=(l='l')=>`(EXISTS(
 SELECT 1 FROM hud_project_objective_assignments a
 JOIN hud_cloud_workforce_jobs failed ON failed.id=a.job_id
 WHERE a.project_id=${l}.project_id AND a.job_id=${l}.job_id
 AND failed.state='failed' AND COALESCE(failed.error_code,'')<>'chat_rate_limited'
 AND failed.output IS NULL AND failed.output_sha256 IS NULL
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=failed.id))
 OR EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs failed
 WHERE failed.id=${l}.job_id AND failed.state='failed'
 AND (failed.error_code IN ('chat_upstream_failed','invalid_receipt') OR failed.error_code='walter_closed_unknown_result' AND EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures r WHERE r.job_id=failed.id AND r.original_state='uncertain' AND r.closed_at>=failed.finished_at))
 AND failed.output IS NULL AND failed.output_sha256 IS NULL
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=failed.id)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_usage u WHERE u.job_id=failed.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id WHERE n.job_id=failed.id AND x.state IN ('running','uncertain','complete')))
 OR EXISTS(SELECT 1 FROM hud_native_python_requests n
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='failed' AND x.error_code='sandbox_artifact_invalid'
 JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id AND j.state='needs_review' AND j.error_code='native_tool_call_recorded'
 WHERE n.project_id=${l}.project_id AND n.job_id=${l}.job_id AND x.artifact_sha256 IS NULL AND x.content_b64 IS NULL))`;
const reviewedLinkSql=(l,condition)=>`EXISTS(SELECT 1 FROM hud_supervisor_reviews sr
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
 JOIN hud_cloud_workforce_jobs j ON j.id=sr.parent_job_id AND j.output_sha256=sr.parent_output_sha256
 WHERE sr.project_id=${l}.project_id AND sr.parent_job_id=${l}.job_id
 AND j.state='needs_review' AND ${supervisorReviewProofSql('sr')} AND (${condition}))`;
const humanDecisionLinkSql=(l,condition)=>`EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j
 JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 WHERE j.id=${l}.job_id AND j.state='needs_review' AND (${condition}) AND length(j.output_sha256)=64)`;
const humanAcceptedLinkSql=l=>humanDecisionLinkSql(l,"j.human_review='passed'");
// A rejection is terminal for slot accounting, not an approval or a replay.
// Require the same exact free result proof and a decision made after completion.
const ownerRejectionCondition="j.human_review='failed' AND j.finished_at>0 AND j.reviewed_at>=j.finished_at";
const humanRejectedLinkSql=l=>humanDecisionLinkSql(l,ownerRejectionCondition);
const humanDecidedLinkSql=l=>humanDecisionLinkSql(l,"j.human_review='passed' OR ("+ownerRejectionCondition+")");
// A real reviewed code assignment can be fully deployed without a separate
// human PASS. Release its project slot only with immutable source usage,
// exact opened patch and independently verified protected deployment.
const deployedSourceLinkSql=l=>`EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j
 JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 JOIN hud_github_patch_jobs p ON p.job_id=j.id AND p.output_sha256=j.output_sha256 AND p.base_commit=j.source_commit AND p.state='opened' AND length(p.commit_sha)=40 AND p.pr_number>0
 WHERE j.id=${l}.job_id AND j.id LIKE 'gc-patch-src-%' AND j.state='needs_review' AND j.human_review<>'failed'
 AND (EXISTS(SELECT 1 FROM hud_github_native_releases r WHERE r.job_id=p.job_id AND r.state='merged' AND r.head_sha=p.commit_sha AND r.pr_number=p.pr_number AND length(r.merge_sha)=40 AND r.deployed_at>0 AND r.deployment_run_id>0)
 OR EXISTS(SELECT 1 FROM hud_github_direct_release_observations r WHERE r.job_id=p.job_id AND r.head_sha=p.commit_sha AND r.pr_number=p.pr_number AND length(r.merge_sha)=40 AND r.deployed_at>0 AND r.deployment_run_id>0)))`;
// The rejected/invalid predicate is separately used by previews and history.
export const archivedObjectiveLinkSql=(l='l')=>`(${unusableLinkSql(l)} OR ${humanRejectedLinkSql(l)} OR ${reviewedLinkSql(l,supervisorRequiresCorrectionSql('sr','w'))})`;
export const settledObjectiveLinkSql=(l='l')=>`(${reviewedLinkSql(l,"j.human_review<>'failed' AND w.error_code='walter_accepted' AND NOT "+supervisorQualityFindingSql('sr'))} OR ${humanAcceptedLinkSql(l)} OR ${deployedSourceLinkSql(l)})`;
// An exact independent ACCEPT or ESCALATE is a settled decision, even if
// the rejected file needs one existing supervisor correction. Do not spend
// another live slot on the already handled parent. The correction is a
// separate current link and reserves a normal slot until its own decision.
// Actual catalog artifacts with a definitive *failed* internal supervisor
// attempt are not approved files. Keep their content and failed review
// history, but do not let a settled invalid response take a live slot forever.
const failedCatalogReviewSql=l=>`EXISTS(SELECT 1 FROM hud_supervisor_reviews sr
 JOIN hud_cloud_workforce_jobs j ON j.id=sr.parent_job_id AND j.output_sha256=sr.parent_output_sha256
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
 JOIN hud_native_python_requests n ON n.job_id=j.id AND n.project_id=sr.project_id AND n.project_revision=sr.project_revision
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete' AND x.artifact_sha256=sr.artifact_sha256
 WHERE sr.project_id=${l}.project_id AND sr.parent_job_id=${l}.job_id AND j.state='needs_review'
 AND w.state='failed' AND (w.error_code IN ('invalid_receipt','chat_upstream_failed') OR w.error_code='walter_closed_unknown_result' AND EXISTS(SELECT 1 FROM hud_hosted_uncertain_closures r WHERE r.job_id=w.id AND r.original_state='uncertain' AND r.closed_at>=w.finished_at)) AND w.output IS NULL AND w.output_sha256 IS NULL
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=w.id)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_usage u WHERE u.job_id=w.id)
 AND (EXISTS(SELECT 1 FROM hud_project_objective_assignments a WHERE a.job_id=j.id AND a.task_id LIKE 'service-catalog-%')
  OR EXISTS(SELECT 1 FROM hud_supervisor_corrections sc JOIN hud_supervisor_reviews prior ON prior.reviewer_id=sc.reviewer_id JOIN hud_project_objective_assignments a ON a.job_id=prior.parent_job_id AND a.task_id LIKE 'service-catalog-%' WHERE sc.job_id=j.id)))`;
export const projectCapacityLinksSql=`SELECT COUNT(*) FROM hud_project_assignment_links l WHERE l.project_id=? AND NOT ${unusableLinkSql('l')}
 AND NOT ${failedCatalogReviewSql('l')} AND NOT ${reviewedLinkSql('l','1')} AND NOT ${humanDecidedLinkSql('l')} AND NOT ${deployedSourceLinkSql('l')}`;
