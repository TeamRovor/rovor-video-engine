import {serviceHtmlQualityRule} from './supervisor-quality.mjs';
import {nativePythonFile} from './native-python.mjs';
import {parseNativePythonPrompt} from './native-python-tools.mjs';
// Deterministic recovery of an actual failed, source-grounded service assignment.
// No inference, result fabrication, publication, or new authorization.
import {serviceCoverageAdmissionSql,serviceCoverageLabels} from './service-coverage-opportunities.mjs';
import {renderPublicServiceContent,SERVICE_FIT_LABEL} from './service-page-renderer.mjs';
import {serviceCatalogRecoveryAdmissionSql,isServiceCatalogFollowthrough} from './service-catalog-followthrough-policy.mjs';
import {revalidateServiceCatalogFollowthrough} from './service-catalog-followthrough.mjs';
import {PYTHON_IMAGE} from './native-python-tools.mjs';
import {supervisorReviewProofSql,supervisorRequiresCorrectionSql} from './supervisor-policy.mjs';

export const SERVICE_RECOVERY_VERSION='public-service-page-recovery-v1';
const COPY={
 branding:['A brand people can recognize and remember','Give your business a distinct visual identity, with a coherent system that works across your website, campaigns and everyday customer touchpoints.',
  [['Discover the difference','Clarify your audience, positioning, existing identity and the specific impression your business needs to make. Review the current assets and agree on the design direction.'],
   ['Define the visual system','Develop an agreed visual direction for logo usage, type, color and imagery. Show how these elements work together rather than delivering disconnected design files.'],
   ['Apply it where it matters','Explore use across the website, social content, business materials and relevant customer touchpoints. Prioritize the applications that fit your actual business.'],
   ['Prepare an editable handoff','Agree the final file formats, brand guidance, revision checkpoints and acceptance criteria before delivery. Keep source assets organized for future updates.']],
  'Share your business goals, audience and current brand materials. Together we can define the scope and the identity applications that matter most.'],
 advertising:['Make it easier for local customers to find you','Build a coherent local presence around the places customers actually discover, compare and contact your business, with a clear path from message to inquiry.',
  [['Review the current presence','Identify where your business appears, how consistently it is presented and what information a customer needs to make a confident inquiry.'],
   ['Choose the right channels','Prioritize campaign and local discovery channels based on your audience, service area and business goals. Define the message and creative requirements for each selected placement.'],
   ['Build the inquiry journey','Prepare compatible campaign assets and a focused landing experience with clear service information, an appropriate contact action and mobile-friendly layout.'],
   ['Measure and improve','Agree what counts as a qualified inquiry, establish a baseline and identify which results can be measured. Use that evidence to guide revisions rather than assuming campaign performance.']],
  'Tell us where your customers currently find you and what local demand you want to reach. We can establish a practical scope and measurement approach.'],
 experience:['Make every step from inquiry to delivery feel clear','Create a smoother customer experience by connecting the moments that matter: finding information, reaching your business, understanding next steps and receiving the promised work.',
  [['Map the actual journey','Trace the customer path from initial discovery to inquiry, quote, project delivery and follow-up. Identify handoff gaps and points where information becomes confusing.'],
   ['Simplify communication','Define concise service information, sensible contact options, confirmation messages and next-step guidance so customers know what to expect after reaching out.'],
   ['Prototype connected touchpoints','Prepare a coherent experience across the relevant website, forms, follow-up messages and delivery interface. Review the transitions on mobile and desktop.'],
   ['Agree what good looks like','Define acceptance criteria for clarity, accessibility, successful inquiry handling and feedback. Review the working experience before any changes are released.']],
  'Describe the customer journey today and the points that feel difficult or disconnected. We can prioritize improvements together.'],
 renovation:['Bring your digital presence together','A complete digital renovation connects the identity, website, content and inquiry experience into one coherent business presence, with a phased approach to change.',
  [['Diagnose before redesigning','Review the existing identity, website, content and customer journey. Identify what is working, which gaps affect real users and which existing materials should be preserved.'],
   ['Prioritize the renovation','Agree the audiences, desired outcomes and the order of work. Separate essential repairs from design improvements and new capabilities so the project remains practical.'],
   ['Build a connected experience','Develop coordinated identity applications, website pages, content and inquiry touchpoints. Establish consistent visual direction and review the experience across devices.'],
   ['Verify and prepare handoff','Use the approved scope to check navigation, accessibility, content, customer actions and editable deliverables. Agree revisions, acceptance criteria and release responsibilities before publishing.']],
  'Share your existing website, brand materials and biggest business frustrations. We can define which changes should come first and what a completed renovation should include.']
};
const FIT_COPY=[
 'Start with the business problem, not the service name',
 'Choose the primary obstacle your business needs to address, then combine services when fixing one customer touchpoint depends on another. Use the questions below to prepare for a focused discovery conversation.',
 [['Branding','Start here when your identity is inconsistent, outdated or difficult to recognize across your website and content. Bring current brand materials, audience and intended impression. Combine with renovation when the website needs the same coherent identity.'],
 ['Advertising & local presence','Start here when the right customers struggle to find or understand your local services. Bring current listings, service area, campaign assets and inquiry baseline. Combine with customer experience if customers find you but struggle to take the next step.'],
 ['Customer experience','Start here when people hesitate, get confused or drop out between discovery, inquiry, quote and delivery. Bring examples of confusing handoffs, forms and common customer questions. Combine with branding if the experience communicates inconsistent identity.'],
 ['Complete digital renovation','Choose renovation when the website, identity, content and inquiry journey need coordinated improvement. Bring the existing website and working assets, list the essential repairs and agree which changes can happen in phases. Combine the relevant services in a single scoped plan.']],
 'Bring your main business problem, audience, existing materials and desired outcome to discovery. Choose a primary service first; agree any companion services, scope and acceptance criteria together.'
];
export function servicePageRecoveryRecipe(taskId,version){
 if(version!==SERVICE_RECOVERY_VERSION)return null;
 if(isServiceCatalogFollowthrough(taskId)){const text=renderPublicServiceContent(JSON.stringify(FIT_COPY),SERVICE_FIT_LABEL);return text?{title:"Service fit and project discovery guide · review pending",artifact_type:"html",text,recipe_version:version}:null;}
 const service=serviceCoverageLabels.find(({key})=>taskId==='service-coverage-'+key+'-v1');
 if(!service)return null;
 const text=renderPublicServiceContent(JSON.stringify(COPY[service.key]),service.label);
 return text?{title:service.label+' service page · review pending',artifact_type:'html',text,recipe_version:version}:null;
}
const enc=new TextEncoder();
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
const candidate=now=>`SELECT a.task_id,a.task_revision,a.project_id,a.project_revision,a.series_approved_at,j.id AS failed_job_id
 FROM hud_project_objective_assignments a
 JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.task_id=a.task_id AND j.revision=a.task_revision AND j.source_commit=a.source_commit
 JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=a.project_id
 JOIN hud_project_revisions p ON p.id=a.project_id AND p.revision=a.project_revision AND p.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at
 JOIN hud_native_python_requests n ON n.job_id=j.id AND n.id=substr(j.id,18) AND n.project_id=a.project_id AND n.project_revision=a.project_revision AND n.series_approved_at=a.series_approved_at AND n.artifact_type='html' AND n.employee=j.employee
 JOIN hud_hosted_workforce_claims cl ON cl.job_id=j.id
 WHERE ((a.task_id LIKE 'service-coverage-%' AND ${serviceCoverageAdmissionSql('a',now)}) OR ${serviceCatalogRecoveryAdmissionSql('a')})
 AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
 AND z.approved_at<=${now} AND z.expires_at>${now} AND n.expires_at>${now}
 AND j.state='failed' AND j.error_code IN ('invalid_receipt','chat_upstream_failed','chat_rate_limited')
 AND j.human_review='not_recorded' AND j.output IS NULL AND j.output_sha256 IS NULL
 AND j.started_at>=n.created_at AND cl.authorized_at BETWEEN j.started_at AND j.finished_at AND j.finished_at<=${now} AND cl.expires_at<=${now}
 AND (j.error_code<>'chat_rate_limited' OR EXISTS(SELECT 1 FROM hud_hosted_rate_limit_evidence e WHERE e.job_id=j.id AND e.lease_digest=cl.lease_digest))
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ${now-120000} AND ${now})
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_effective_attempts x WHERE x.id=n.id)
 AND NOT EXISTS(SELECT 1 FROM hud_supervisor_reviews sr WHERE sr.parent_job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_project_recovered_templates r WHERE r.task_id=a.task_id AND r.task_revision=a.task_revision AND r.project_id=a.project_id AND r.project_revision=a.project_revision)
 AND NOT EXISTS(SELECT 1 FROM hud_project_failed_artifact_recoveries r WHERE r.task_id=a.task_id AND r.task_revision=a.task_revision AND r.project_id=a.project_id AND r.project_revision=a.project_revision)`;
// A second independently rejected service page (the original and its
// single authorized correction) is also exhausted. Recover the same public
// scope without overriding either review or calling another model.
const positiveArtifact=(job,review)=>`EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u JOIN hud_hosted_workforce_claims cl ON cl.job_id=u.job_id AND cl.provider=u.provider AND cl.route=u.requested_model AND cl.actual_model=u.actual_model AND cl.authorized_at BETWEEN 1 AND u.recorded_at
 WHERE u.job_id=${job}.id AND u.output_sha256=${job}.output_sha256 AND u.actual_model=${job}.actual_model AND u.recorded_at=${job}.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND u.provider=${review}.parent_provider)`;
const rejectedCandidate=now=>`SELECT a.task_id,a.task_revision,a.project_id,a.project_revision,a.series_approved_at,j.id AS failed_job_id,cj.id AS correction_id,x.artifact_sha256 AS parent_sha,cx.artifact_sha256 AS correction_sha
 FROM hud_project_objective_assignments a
 JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.task_id=a.task_id AND j.revision=a.task_revision AND j.source_commit=a.source_commit
 JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=a.project_id
 JOIN hud_project_revisions p ON p.id=a.project_id AND p.revision=a.project_revision AND p.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at
 JOIN hud_native_python_requests n ON n.job_id=j.id AND n.id=substr(j.id,18) AND n.project_id=a.project_id AND n.project_revision=a.project_revision AND n.series_approved_at=a.series_approved_at AND n.artifact_type='html'
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete' AND x.image='${PYTHON_IMAGE}'
 JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256 AND sr.project_id=a.project_id AND sr.project_revision=a.project_revision AND sr.series_approved_at=a.series_approved_at
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
 JOIN hud_supervisor_corrections sc ON sc.reviewer_id=sr.reviewer_id AND sc.review_sha256=w.output_sha256 AND sc.project_id=sr.project_id AND sc.project_revision=sr.project_revision AND sc.series_approved_at=sr.series_approved_at
 JOIN hud_cloud_workforce_jobs cj ON cj.id=sc.job_id AND cj.employee=j.employee AND cj.kind='plan' AND cj.revision='v2' AND cj.task_id='supervisor-correction-'||substr(cj.id,18)
 JOIN hud_project_assignment_links l2 ON l2.job_id=cj.id AND l2.project_id=a.project_id
 JOIN hud_native_python_requests cn ON cn.job_id=cj.id AND cn.id=substr(cj.id,18) AND cn.project_id=a.project_id AND cn.project_revision=a.project_revision AND cn.series_approved_at=a.series_approved_at AND cn.artifact_type='html'
 JOIN hud_native_python_effective_attempts cx ON cx.id=cn.id AND cx.state='complete' AND cx.image='${PYTHON_IMAGE}'
 JOIN hud_supervisor_reviews cr ON cr.parent_job_id=cj.id AND cr.parent_output_sha256=cj.output_sha256 AND cr.artifact_sha256=cx.artifact_sha256 AND cr.project_id=a.project_id AND cr.project_revision=a.project_revision AND cr.series_approved_at=a.series_approved_at
 JOIN hud_cloud_workforce_jobs cw ON cw.id=cr.reviewer_id
 WHERE a.task_id LIKE 'service-coverage-%' AND ${serviceCoverageAdmissionSql('a',now)}
 AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
 AND z.approved_at<=${now} AND z.expires_at>${now} AND n.expires_at>${now} AND cn.expires_at>${now}
 AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND j.human_review='not_recorded'
 AND cj.state='needs_review' AND cj.error_code='native_tool_call_recorded' AND cj.human_review='not_recorded'
 AND ${positiveArtifact('j','sr')} AND ${positiveArtifact('cj','cr')}
 AND ${supervisorReviewProofSql('sr')} AND ${supervisorRequiresCorrectionSql('sr','w')}
 AND ${supervisorReviewProofSql('cr')} AND ${supervisorRequiresCorrectionSql('cr','cw')}
 AND NOT EXISTS(SELECT 1 FROM hud_supervisor_corrections newer WHERE newer.reviewer_id=cr.reviewer_id)
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ${now-120000} AND ${now})
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_project_recovered_templates r WHERE r.task_id=a.task_id AND r.task_revision=a.task_revision AND r.project_id=a.project_id AND r.project_revision=a.project_revision)
 AND NOT EXISTS(SELECT 1 FROM hud_project_failed_artifact_recoveries r WHERE r.task_id=a.task_id AND r.task_revision=a.task_revision AND r.project_id=a.project_id AND r.project_revision=a.project_revision)`;
// A positive independent review can still contain an objectively unapproved
// fixed commercial commitment. Preserve that review, require the exact saved
// native artifact and recorded deterministic finding, and recover the same
// public service from the existing safe recipe instead of burning another
// producer call. The new file receives its own independent review.
const qualityCandidate=now=>`SELECT a.task_id,a.task_revision,a.project_id,a.project_revision,a.series_approved_at,j.id AS failed_job_id,n.id AS native_id,x.artifact_sha256 AS quality_sha,j.prompt AS original_prompt
 FROM hud_project_objective_assignments a
 JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.task_id=a.task_id AND j.revision=a.task_revision AND j.source_commit=a.source_commit
 JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=a.project_id
 JOIN hud_project_revisions p ON p.id=a.project_id AND p.revision=a.project_revision AND p.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=a.series_approved_at
 JOIN hud_native_python_requests n ON n.job_id=j.id AND n.id=substr(j.id,18) AND n.project_id=a.project_id AND n.project_revision=a.project_revision AND n.series_approved_at=a.series_approved_at AND n.artifact_type='html'
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete' AND x.image='${PYTHON_IMAGE}'
 JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256 AND sr.project_id=a.project_id AND sr.project_revision=a.project_revision AND sr.series_approved_at=a.series_approved_at
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted'
 JOIN hud_supervisor_quality_findings q ON q.reviewer_id=sr.reviewer_id AND q.artifact_sha256=x.artifact_sha256 AND q.rule='template_structure'
 WHERE a.task_id LIKE 'service-coverage-%' AND ${serviceCoverageAdmissionSql('a',now)}
 AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND z.approved_at<=${now} AND z.expires_at>${now}
 AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND j.human_review='not_recorded' AND ${positiveArtifact('j','sr')} AND ${supervisorReviewProofSql('sr')}
 AND q.observed_at BETWEEN w.finished_at AND ${now}
 AND NOT EXISTS(SELECT 1 FROM hud_supervisor_corrections sc WHERE sc.reviewer_id=sr.reviewer_id)
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ${now-120000} AND ${now})
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_project_recovered_templates r WHERE r.task_id=a.task_id AND r.task_revision=a.task_revision AND r.project_id=a.project_id AND r.project_revision=a.project_revision)
 AND NOT EXISTS(SELECT 1 FROM hud_project_failed_artifact_recoveries r WHERE r.task_id=a.task_id AND r.task_revision=a.task_revision AND r.project_id=a.project_id AND r.project_revision=a.project_revision)`;
export async function maintainServicePageRecovery(env,now){
 const db=env.DB,commit=env.ROVOR_HUD_RELEASE_SHA;
 if(!Number.isSafeInteger(now)||now<=0||!/^[a-f0-9]{40}$/.test(commit||''))return {state:'unavailable',saved:false};
 let sql=candidate(now),row=await db.prepare(sql+' ORDER BY j.finished_at,j.id LIMIT 1').first();
 if(!row){sql=rejectedCandidate(now);row=await db.prepare(sql+' ORDER BY j.finished_at,j.id LIMIT 1').first();}
 if(!row){sql=qualityCandidate(now);row=await db.prepare(sql+' ORDER BY j.finished_at,j.id LIMIT 1').first();}
 if(!row)return {state:'no_recovery_due',saved:false};
 if(isServiceCatalogFollowthrough(row.task_id)&&!await revalidateServiceCatalogFollowthrough(db,{job_id:row.failed_job_id},now))return {state:'no_recovery_due',saved:false};
 if(row.quality_sha){const original=await nativePythonFile(db,row.native_id,row.quality_sha,true,now);if(!original||serviceHtmlQualityRule(row.task_id,parseNativePythonPrompt(row.original_prompt)?.brief,await original.text())!=='template_structure')return {state:'no_recovery_due',saved:false};}
 const recipe=servicePageRecoveryRecipe(row.task_id,SERVICE_RECOVERY_VERSION);
 if(!recipe||row.correction_id&&(!/^[a-f0-9]{64}$/.test(row.parent_sha||'')||!/^[a-f0-9]{64}$/.test(row.correction_sha||'')))return {state:'no_recovery_due',saved:false};
 const sha=await hash(recipe.text),bytes=enc.encode(recipe.text).length;
 const id=(await hash(JSON.stringify([row.task_id,row.task_revision,row.project_id,row.project_revision,row.failed_job_id,SERVICE_RECOVERY_VERSION]))).slice(0,32);
 const result=await db.prepare(`INSERT OR IGNORE INTO hud_project_failed_artifact_recoveries(id,task_id,task_revision,project_id,project_revision,series_approved_at,failed_job_id,recipe_version,source_commit,artifact_type,title,content,sha256,bytes,saved_at)
 SELECT ?,g.task_id,g.task_revision,g.project_id,g.project_revision,g.series_approved_at,g.failed_job_id,?,?,?,?,?,?,?,? FROM (${sql}) g
 WHERE g.failed_job_id=? AND g.project_revision=? AND g.series_approved_at=? ${row.correction_id?'AND g.correction_id=? AND g.parent_sha=? AND g.correction_sha=?':''} ${row.quality_sha?'AND g.quality_sha=? AND g.original_prompt=?':''}`).bind(id,SERVICE_RECOVERY_VERSION,commit,recipe.artifact_type,recipe.title,recipe.text,sha,bytes,now,row.failed_job_id,row.project_revision,row.series_approved_at,...(row.correction_id?[row.correction_id,row.parent_sha,row.correction_sha]:[]),...(row.quality_sha?[row.quality_sha,row.original_prompt]:[])).run();
 return {state:result.meta?.changes===1?'recovered':'unchanged',saved:result.meta?.changes===1};
}
