import {recoveryReviewId,recoveryReviewPrompt} from './recovered-service-review-policy.mjs';
import {walterVerdict,walterReviewFormat,walterReviewReason} from './walter-review-format.mjs';
import {maintainServicePageRecovery,servicePageRecoveryRecipe} from './service-page-recovery.mjs';
import {visualRecoveryRecipe,maintainVisualStudyRecovery} from './visual-study-recovery.mjs';
import {CREATIVE_DELIVERY_HTML} from './creative-delivery-template.mjs';
import {CLIENT_SCOPE_HTML} from './client-scope-template.mjs';
import {QUOTE_FEEDBACK_HTML} from './quote-feedback-template.mjs';
import {LAUNCH_DECISION_HTML} from './launch-decision-template.mjs';
import {QUOTE_MESSAGE_HTML} from './quote-message-template.mjs';
import {WEBSITE_CONTENT_PACK_HTML} from './website-content-pack-template.mjs';
import {STUDIO_SERVICE_PAGE_HTML} from './studio-service-page-recovery.mjs';
import {ownerArtifactRejectedSql,supervisorReviewProofSql} from './supervisor-policy.mjs';
import {isWalterContinuation,websiteCopyPackTitle,websiteCopyPackRecoveryPrompt,walterContinuationAdmissionSql,revalidateWalterContinuation} from './walter-continuation.mjs';
import {fetchCanonicalQueue} from '../ghost-cloud/approved-feed.mjs';
import {objectiveCandidates} from './objective-work.mjs';
import {bootstrapMode} from './hosted-bootstrap.mjs';
import {nativePythonPrompt,artifactDownloadName,PYTHON_IMAGE} from './native-python-tools.mjs';
import {JESSE_RIG_TASK,JESSE_RIG_PROMPT,JESSE_RIG_RECOVERY} from './jesse-expression-matrix-recovery.mjs';
// Fixed, public, already-approved creative objective. This does not retry
// inference or turn a failed model receipt into a successful model receipt.
const TASK='rovor-creative-campaign-brief-20261228',PROJECT='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',VERSION='v1';
const SCOPE_TASK='rovor-client-project-scope-agreement-20261229',CLIENT_PROJECT='1cefd927-4346-4b7e-8fe0-0c84b77a51a1';
const QUOTE_TASK='rovor-quote-feedback-component-20261227',SYSTEM_PROJECT='a8c81b20-2dd6-4cf6-a839-881339d22901';
const LAUNCH_TASK="rovor-launch-handoff-20261227",LAUNCH_PROMPT="Write two ready-to-edit plain-text emails for a service-business website project. First ask the client to review a preview and choose approve this version or hold for changes. Second acknowledge a hold, list the open items with owners and explain the retest step. Use placeholders for client, business, preview URL, version, fixes and contact. Match our launch sheet checks for phone layout, desktop navigation, contact action, test quote delivery and content rights. Give each a subject and a concise body under 130 words. Never imply a launch occurred. Draft only. No outreach, publishing, external actions, real client data, invented deadlines, prices or guarantees.";
const COPY_PACK_VERSION='website-copy-pack-v1';
const STUDIO_TASK='rovor-original-3d-creative-service-page-20261229',STUDIO_VERSION='studio-service-page-recovery-v1';
const STUDIO_PROMPT="Create one complete standalone responsive HTML service page for ROVOR Digital's original studio work: concept product visualization, video creative and 3D presentation. This is a private draft, not a publication. Use truthful public portfolio concepts only: orbital plinth with cyan rings, warm limestone product pedestal, petrol editorial tunnel and 2D/3D compositing handoff. Make a premium restrained editorial layout with concise services, project fit, what clients supply, a concept-only portfolio note and clear inquiry action text, editable copy blocks, semantic responsive layout and accessible contrast. Do not use external assets, links, scripts, forms, guessed logos, prices, fake clients, endorsements or guaranteed outcomes. Do not claim Moho access or paid client work. Return a real complete HTML artifact, not a strategy or code explanation.";

const QUOTE_MESSAGE_TASK="rovor-quote-confirmation-20261227",QUOTE_MESSAGE_PROMPT="Produce final interface copy for a local home-service quote form. For each state write a heading, one short sentence, and button label. Cover missing service area, invalid contact, confirmed delivery, confirmed failure, unknown delivery after timeout and duplicate request. Do not encourage a duplicate submission after timeout. Use [business phone] where appropriate. Include a plain-text acknowledgement for a confirmed submission. Distinguish a request from an accepted order. Draft only. No outreach, publishing, external actions, real client data, invented deadlines, prices or guarantees.";
const QUOTE_PROMPT='Build actual complete standalone HTML/CSS/JS for a reusable responsive service-business quote-request feedback component. Include accessible status messages and four local demo state controls: validation error, confirmed delivery, confirmed failure, and unknown delivery; do not encourage duplicate submission after timeout. Use semantic HTML, clear mobile-first styling, focus-visible and aria-live. All controls are demonstrations only, with no fetch/network, real submission, data storage, client information, or invented prices or guarantees. Return complete HTML source under 1000 output tokens, not a plan, explanation or markdown. This is a private editable draft for owner review, not publication.';
const SCOPE_PROMPT='Build a complete editable responsive standalone HTML working template for the scope agreement and delivery commitment after the separate quote workbook. Include blank client/project identifiers, objective, in-scope and out-of-scope deliverables, dependencies, delivery milestones, agreed revision/change-control process, client-provided assets and rights, acceptance criteria, and a clearly unapproved acceptance/sign-off section. Use accessible headings, editable placeholders, print-friendly layout and no sample clients, rates, dates, signatures, terms pretending to be legal advice, forms, scripts, external resources, publication or outreach. It is a blank working copy, not a signed agreement. Deliver a real usable HTML artifact.';
const PAGE_TASK='rovor-creative-delivery-interface-20261228',PAGE_PROMPT="Create a standalone responsive HTML preview for communicating creative project delivery status. Include neutral editable sections for scope, assigned next milestones, deliverable files, feedback, and delivery readiness; use blank or Pending placeholders and restrained accessible layout. No fake customer, progress, links, forms, scripts, external resources, publication or actual source deployment. Produce actual HTML file, not code explanation.";
const INSPECTION_TASK='rovor-creative-delivery-inspection-20261228',INSPECTION_PROMPT="Create a reusable spreadsheet-readable creative production acceptance checklist for video, 2D and 3D projects. Columns: check_id, deliverable_type, check, expected_from_approved_brief, evidence, outcome, reviewer. Cover playback, content accuracy, source rights, accessibility, file integrity, editable project handoff, missing assets, version and delivery. Actual expected technical specs blank pending approved brief; evidence, outcome and reviewer blank. No invented acceptance or fixed codec/resolution.";
const PROMPT="Build a reusable creative campaign brief CSV with category, decision_prompt, proposed_content, evidence, status. Include audience, objective, video concept, 2D animation use, 3D visualization use, message, call to action, channels, creative assets, and measurement. Prompts must be useful; leave customer data, claims, decisions and approved budgets blank. No outreach, publication or external links.";
const ID=/^[a-f0-9]{32}$/,SHA=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/;
const enc=new TextEncoder(),hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
const csv=rows=>rows.map(r=>r.map(v=>/[,"\r\n]/.test(v)?'"'+v.replaceAll('"','""')+'"':v).join(',')).join('\r\n')+'\r\n';
const decisions=[
 ['Audience','Who needs to act, what do they already know, and what matters to them?'],
 ['Objective','What one business outcome should this campaign support? Identify the success measure before creative work.'],
 ['Video concept','What visual premise, opening beat, central scene and final beat communicate the intended message?'],
 ['2D animation','Which concepts need illustration or character movement, and what timing and style should be approved?'],
 ['3D visualization','Which products or scenes need a 3D view, and which reference assets and camera views are required?'],
 ['Message','What single main takeaway should the audience remember? Identify the evidence needed for each claim.'],
 ['Call to action','What appropriate action should viewers take, and where should the action lead once approved?'],
 ['Channels','Which platforms and placements are approved, and what versions and delivery specifications are needed?'],
 ['Creative assets','Which brand artwork, footage, music rights, voice assets and product references must be supplied or cleared?'],
 ['Measurement','Which metrics, baseline, measurement window and source will establish the campaign outcome?']
];
const acceptanceChecks=[
 [
  "All deliverables",
  "Compare the work with the approved scope, intended message and supplied references."
 ],
 [
  "Video",
  "Play the complete exported video; check intelligible audio, timing, picture continuity and unexpected frames."
 ],
 [
  "2D animation",
  "Preview the intended animation sequence; check timing, alignment, visible artifacts and transparency when required."
 ],
 [
  "3D production",
  "Inspect the approved camera views and playback or renders; check materials, lighting and missing geometry against the brief."
 ],
 [
  "All deliverables",
  "Verify content accuracy against approved copy, reference material and factual claims."
 ],
 [
  "All deliverables",
  "Confirm source artwork, footage, fonts, audio and model rights from documented approvals."
 ],
 [
  "All deliverables",
  "Check applicable accessibility requirements, captions, text contrast and readable information."
 ],
 [
  "All deliverables",
  "Reopen the exact final files and verify integrity, completeness and approved naming."
 ],
 [
  "2D and 3D production",
  "Open the editable project or linked source bundle in the authorized workflow; check required dependencies."
 ],
 [
  "All deliverables",
  "Confirm all required linked files, source assets and references are present; document missing items."
 ],
 [
  "All deliverables",
  "Compare the final version and any required variations with the approved brief and revision log."
 ],
 [
  "All deliverables",
  "Confirm the agreed delivery method and required package contents before any authorized handoff."
 ]
];
export function failedArtifactRecipe(taskId,version=VERSION){
 const service=servicePageRecoveryRecipe(taskId,version);if(service)return service;
 const visual=visualRecoveryRecipe(taskId,version);if(visual)return visual;
 if(version===STUDIO_VERSION&&taskId===STUDIO_TASK)return {title:'Original studio service page · review pending',artifact_type:'html',text:STUDIO_SERVICE_PAGE_HTML,recipe_version:STUDIO_VERSION};
 if(version===COPY_PACK_VERSION&&isWalterContinuation(taskId))return {title:'Website content preparation pack',artifact_type:'html',text:WEBSITE_CONTENT_PACK_HTML,recipe_version:COPY_PACK_VERSION};
 if(version!==VERSION)return null;
 if(taskId===JESSE_RIG_TASK)return JESSE_RIG_RECOVERY;
 if(taskId===QUOTE_TASK)return {title:'Quote request feedback component',artifact_type:'html',text:QUOTE_FEEDBACK_HTML,recipe_version:VERSION};
 if(taskId===LAUNCH_TASK)return {title:'Website launch decision emails',artifact_type:'html',text:LAUNCH_DECISION_HTML,recipe_version:VERSION};
 if(taskId===QUOTE_MESSAGE_TASK)return {title:'Quote request message kit',artifact_type:'html',text:QUOTE_MESSAGE_HTML,recipe_version:VERSION};
 if(taskId===SCOPE_TASK)return {title:'Project scope and delivery worksheet',artifact_type:'html',text:CLIENT_SCOPE_HTML,recipe_version:VERSION};
 if(taskId===INSPECTION_TASK)return {title:'Creative delivery acceptance checklist',artifact_type:'csv',text:csv([['check_id','deliverable_type','check','expected_from_approved_brief','evidence','outcome','reviewer'],...acceptanceChecks.map(([type,check],i)=>['QC-'+String(i+1).padStart(2,'0'),type,check,'','','',''])]),recipe_version:VERSION};
 if(taskId===PAGE_TASK)return {title:'Creative delivery status page',artifact_type:'html',text:CREATIVE_DELIVERY_HTML,recipe_version:VERSION};
 if(taskId!==TASK)return null;
 return {title:'Creative campaign brief',artifact_type:'csv',text:csv([['category','decision_prompt','proposed_content','evidence','status'],...decisions.map(([category,question])=>[category,question,'','','Pending'])]),recipe_version:VERSION};
}
const candidateFor=(terminal=false,written=false,upstream=false)=>`SELECT oa.task_id,oa.task_revision,oa.project_id,oa.project_revision,oa.series_approved_at,j.id AS failed_job_id
 FROM hud_project_objective_assignments oa
 JOIN hud_cloud_workforce_jobs j ON j.id=oa.job_id AND j.task_id=oa.task_id AND j.revision=oa.task_revision AND j.source_commit=oa.source_commit
 JOIN hud_project_assignment_links l ON l.project_id=oa.project_id AND l.job_id=j.id
 JOIN hud_project_revisions p ON p.id=oa.project_id AND p.revision=oa.project_revision AND p.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=oa.series_approved_at
 ${written?'':`JOIN hud_native_python_requests n ON n.job_id=j.id AND n.project_id=oa.project_id AND n.project_revision=oa.project_revision AND n.series_approved_at=oa.series_approved_at AND n.artifact_type=? AND n.employee=?`}
 WHERE oa.task_id=? AND oa.task_revision='v2' AND oa.project_id=? AND oa.objective='${written?'win-qualified-clients':terminal?'deliver-promised-work':'develop-content-engine'}'
 AND j.id=? AND j.employee=? AND j.kind='plan' AND j.prompt=? AND j.human_review='not_recorded'
 ${written?`AND oa.canonical_job_id=? AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests n WHERE n.job_id=j.id) AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)`:''}
 AND ${terminal?`j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND length(j.output_sha256)=64 AND EXISTS(
  SELECT 1 FROM hud_native_python_effective_attempts x JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.tokens_input>0 AND u.tokens_output>0 AND u.cost_usd=0
  JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.route=u.requested_model AND c.provider=u.provider AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
  WHERE x.id=n.id AND x.state='failed' AND x.corrected IN (1,2) AND x.error_code='sandbox_artifact_invalid' AND x.artifact_sha256 IS NULL AND x.content_b64 IS NULL AND x.finished_at>=j.finished_at)`:`j.state='failed' AND j.error_code='${upstream?'chat_upstream_failed':'invalid_receipt'}' AND j.output IS NULL AND j.output_sha256 IS NULL`}
 AND j.finished_at BETWEEN ${written?'j.created_at':'n.created_at'} AND ?
 AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
 AND z.approved_at<=? AND z.expires_at>?
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
 ${written?'':`AND NOT EXISTS(SELECT 1 FROM hud_native_python_effective_attempts x WHERE x.id=n.id AND x.state IN ('complete','running','uncertain'))`}
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c WHERE c.job_id=j.id AND c.expires_at>?)
 AND NOT EXISTS(SELECT 1 FROM hud_supervisor_reviews sr WHERE sr.parent_job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_project_recovered_templates r WHERE r.task_id=oa.task_id AND r.task_revision=oa.task_revision AND r.project_id=oa.project_id AND r.project_revision=oa.project_revision)
 AND NOT EXISTS(SELECT 1 FROM hud_project_failed_artifact_recoveries r WHERE r.task_id=oa.task_id AND r.task_revision=oa.task_revision AND r.project_id=oa.project_id AND r.project_revision=oa.project_revision)
 LIMIT 1`;
// A failed model-backed continuation is not an accepted model result.
// Recover only the exact fixed public request from the still-valid, independently
// accepted source lineage, with no owner directions omitted and no active lease.
const copyPackCandidate=`SELECT oa.task_id,oa.task_revision,oa.project_id,oa.project_revision,oa.series_approved_at,
 j.id AS failed_job_id,j.prompt,wc.anchor_job_id,wc.artifact_sha256
 FROM hud_project_objective_assignments oa
 JOIN hud_cloud_workforce_jobs j ON j.id=oa.job_id AND j.task_id=oa.task_id AND j.revision=oa.task_revision AND j.source_commit=oa.source_commit
 JOIN hud_project_assignment_links l ON l.project_id=oa.project_id AND l.job_id=j.id
 JOIN hud_walter_continuations wc ON wc.job_id=j.id AND wc.project_id=oa.project_id AND wc.project_revision=oa.project_revision AND wc.series_approved_at=oa.series_approved_at
 JOIN hud_native_python_requests n ON n.job_id=j.id AND n.id=substr(j.id,18) AND n.project_id=oa.project_id AND n.project_revision=oa.project_revision AND n.series_approved_at=oa.series_approved_at AND n.artifact_type='html' AND n.employee=j.employee
 JOIN hud_hosted_workforce_claims cl ON cl.job_id=j.id
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=oa.series_approved_at
 WHERE oa.project_id=? AND oa.task_revision='v2' AND oa.objective='win-qualified-clients' AND oa.task_id LIKE 'walter-continuation-%' AND oa.canonical_job_id=j.id
 AND j.title=? AND j.employee='Mike' AND j.kind='plan' AND j.state='failed' AND j.error_code='invalid_receipt'
 AND j.human_review='not_recorded' AND j.output IS NULL AND j.output_sha256 IS NULL AND j.started_at>=n.created_at
 AND cl.authorized_at BETWEEN j.started_at AND j.finished_at AND j.finished_at<=? AND cl.expires_at<=?
 AND z.approved_at<=? AND z.expires_at>? AND n.expires_at>?
 AND wc.memory_refs='[]' AND ${walterContinuationAdmissionSql('oa')}
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_effective_attempts x WHERE x.id=n.id)
 AND NOT EXISTS(SELECT 1 FROM hud_supervisor_reviews sr WHERE sr.parent_job_id=j.id)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_project_recovered_templates r WHERE r.task_id=oa.task_id AND r.task_revision=oa.task_revision AND r.project_id=oa.project_id AND r.project_revision=oa.project_revision)
 AND NOT EXISTS(SELECT 1 FROM hud_project_failed_artifact_recoveries r WHERE r.task_id=oa.task_id AND r.task_revision=oa.task_revision AND r.project_id=oa.project_id AND r.project_revision=oa.project_revision)`;
async function maintainCopyPackRecovery(env,now,send){
 const db=env.DB,commit=env.ROVOR_HUD_RELEASE_SHA;
 const params=[SYSTEM_PROJECT,websiteCopyPackTitle,now,now,now,now,now,now-120000,now];
 const rows=(await db.prepare(copyPackCandidate).bind(...params).all()).results||[];
 for(const row of rows){
  if(!websiteCopyPackRecoveryPrompt(row.prompt)||!SHA.test(row.artifact_sha256||''))continue;
  const identity=await hash(JSON.stringify([row.project_id,row.project_revision,row.anchor_job_id,row.artifact_sha256]));
  if(row.task_id!=='walter-continuation-'+identity.slice(0,40)||row.failed_job_id!=='gc-native-python-'+identity.slice(0,32))continue;
  // Re-check the current canonical packet, not just historical approval.
  let candidates;
  try{const {tasks,routing}=await fetchCanonicalQueue(commit,send);candidates=await objectiveCandidates(tasks,routing,commit,row.series_approved_at,now);}
  catch{return {state:'unavailable',saved:false};}
  if(!await revalidateWalterContinuation(db,{job_id:row.failed_job_id},new Map(),candidates))continue;
  const recipe=failedArtifactRecipe(row.task_id,COPY_PACK_VERSION),sha=await hash(recipe.text),bytes=enc.encode(recipe.text).length;
  const id=(await hash(JSON.stringify([row.task_id,row.task_revision,row.project_id,row.project_revision,row.failed_job_id,COPY_PACK_VERSION]))).slice(0,32);
  // Repeat the live source proof, exact immutable prompt, no-overlap, STOP,
  // active project, standing authorization and expired lease atomically.
  const result=await db.prepare(`INSERT OR IGNORE INTO hud_project_failed_artifact_recoveries(id,task_id,task_revision,project_id,project_revision,series_approved_at,failed_job_id,recipe_version,source_commit,artifact_type,title,content,sha256,bytes,saved_at)
   SELECT ?,g.task_id,g.task_revision,g.project_id,g.project_revision,g.series_approved_at,g.failed_job_id,?,?,?,?,?,?,?,? FROM (${copyPackCandidate}) g
   WHERE g.failed_job_id=? AND g.task_id=? AND g.project_revision=? AND g.series_approved_at=? AND g.prompt=? AND g.anchor_job_id=? AND g.artifact_sha256=?`)
   .bind(id,COPY_PACK_VERSION,commit,recipe.artifact_type,recipe.title,recipe.text,sha,bytes,now,...params,row.failed_job_id,row.task_id,row.project_revision,row.series_approved_at,row.prompt,row.anchor_job_id,row.artifact_sha256).run();
  return {state:result.meta?.changes===1?'recovered':'unchanged',saved:result.meta?.changes===1};
 }
 return {state:'no_recovery_due',saved:false};
}
// The existing independently rejected studio page and its one authorized
// upstream-failed correction remain immutable. Provide a separate offline
// recovery for the exact public brief, not independent acceptance or a model
// output. The record references the failed correction, never fulfills the
// original objective's native receipt or independent review requirement.
const studioCandidate=`SELECT oa.task_id,oa.task_revision,oa.project_id,oa.project_revision,oa.series_approved_at,
 oa.canonical_job_id,j.id AS parent_job_id,j.prompt,sr.reviewer_id,sc.review_sha256,sc.job_id AS failed_job_id,x.artifact_sha256
 FROM hud_project_objective_assignments oa
 JOIN hud_cloud_workforce_jobs j ON j.id=oa.job_id AND j.task_id=oa.task_id AND j.revision=oa.task_revision AND j.source_commit=oa.source_commit
 JOIN hud_project_assignment_links l ON l.project_id=oa.project_id AND l.job_id=j.id
 JOIN hud_project_revisions p ON p.id=oa.project_id AND p.revision=oa.project_revision AND p.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=oa.series_approved_at
 JOIN hud_native_python_requests n ON n.job_id=j.id AND n.project_id=oa.project_id AND n.project_revision=oa.project_revision AND n.series_approved_at=oa.series_approved_at AND n.artifact_type='html' AND n.employee='Mike'
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete' AND x.image='${PYTHON_IMAGE}'
 JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256 AND sr.project_id=oa.project_id AND sr.project_revision=oa.project_revision AND sr.series_approved_at=oa.series_approved_at AND sr.reviewer_id='wr-'||j.id
 JOIN hud_supervisor_corrections sc ON sc.reviewer_id=sr.reviewer_id AND sc.project_id=oa.project_id AND sc.project_revision=oa.project_revision AND sc.series_approved_at=oa.series_approved_at
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.output_sha256=sc.review_sha256
 JOIN hud_cloud_workforce_jobs cj ON cj.id=sc.job_id AND cj.employee=j.employee AND cj.kind='plan' AND cj.revision='v2'
 JOIN hud_project_assignment_links clink ON clink.job_id=cj.id AND clink.project_id=oa.project_id
 JOIN hud_native_python_requests cn ON cn.job_id=cj.id AND cn.id=substr(cj.id,18) AND cn.project_id=oa.project_id AND cn.project_revision=oa.project_revision AND cn.series_approved_at=oa.series_approved_at AND cn.artifact_type='html' AND cn.employee='Mike'
 JOIN hud_hosted_workforce_claims cl ON cl.job_id=cj.id
 WHERE oa.task_id=? AND oa.task_revision='v2' AND oa.project_id=? AND oa.objective='win-qualified-clients'
 AND j.employee='Mike' AND j.kind='plan' AND j.prompt=? AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND j.human_review='not_recorded'
 AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
 AND z.approved_at<=? AND z.expires_at>?
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
 AND EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u JOIN hud_hosted_workforce_claims c ON c.job_id=u.job_id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
  WHERE u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND u.provider=sr.parent_provider)
 AND ${ownerArtifactRejectedSql('j','x.artifact_sha256')} AND ${supervisorReviewProofSql('sr')}
 AND cj.state='failed' AND cj.error_code='chat_upstream_failed' AND cj.human_review='not_recorded' AND cj.output IS NULL AND cj.output_sha256 IS NULL
 AND cj.started_at>=cn.created_at AND cj.created_at=sc.queued_at AND cl.authorized_at BETWEEN cj.started_at AND cj.finished_at AND cj.finished_at<=? AND cl.expires_at<=?
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=cj.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_effective_attempts f WHERE f.id=cn.id)
 AND NOT EXISTS(SELECT 1 FROM hud_supervisor_reviews r WHERE r.parent_job_id=cj.id)
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_project_recovered_templates r WHERE r.task_id=oa.task_id AND r.task_revision=oa.task_revision AND r.project_id=oa.project_id AND r.project_revision=oa.project_revision)
 AND NOT EXISTS(SELECT 1 FROM hud_project_failed_artifact_recoveries r WHERE r.task_id=oa.task_id AND r.task_revision=oa.task_revision AND r.project_id=oa.project_id AND r.project_revision=oa.project_revision)
 LIMIT 1`;
async function maintainStudioRecovery(env,now,send){
 const db=env.DB,commit=env.ROVOR_HUD_RELEASE_SHA;
 const params=[STUDIO_TASK,SYSTEM_PROJECT,nativePythonPrompt('html',STUDIO_PROMPT),now,now,now-120000,now,now,now];
 const row=await db.prepare(studioCandidate).bind(...params).first();
 if(!row)return {state:'no_recovery_due',saved:false};
 if(!SHA.test(row.artifact_sha256||'')||!SHA.test(row.review_sha256||''))return {state:'no_recovery_due',saved:false};
 const correctionId=(await hash('supervisor-correction:'+row.reviewer_id+':'+row.review_sha256)).slice(0,32);
 if(row.failed_job_id!=='gc-native-python-'+correctionId)return {state:'no_recovery_due',saved:false};
 let candidates;
 try{const {tasks,routing}=await fetchCanonicalQueue(commit,send);candidates=await objectiveCandidates(tasks,routing,commit,row.series_approved_at,now);}
 catch{return {state:'unavailable',saved:false};}
 if(!candidates.some(c=>c.job.task_id===STUDIO_TASK&&c.job.id===row.parent_job_id&&c.job.prompt===row.prompt&&c.canonical_job_id===row.canonical_job_id&&c.revision==='v2'&&c.project===SYSTEM_PROJECT&&c.artifact_type==='html'&&c.objective==='win-qualified-clients'))return {state:'no_recovery_due',saved:false};
 const recipe=failedArtifactRecipe(STUDIO_TASK,STUDIO_VERSION),sha=await hash(recipe.text),bytes=enc.encode(recipe.text).length;
 const id=(await hash(JSON.stringify([STUDIO_TASK,row.task_revision,row.project_id,row.project_revision,row.parent_job_id,row.artifact_sha256,row.failed_job_id,STUDIO_VERSION]))).slice(0,32);
 const result=await db.prepare(`INSERT OR IGNORE INTO hud_project_failed_artifact_recoveries(id,task_id,task_revision,project_id,project_revision,series_approved_at,failed_job_id,recipe_version,source_commit,artifact_type,title,content,sha256,bytes,saved_at)
  SELECT ?,g.task_id,g.task_revision,g.project_id,g.project_revision,g.series_approved_at,g.failed_job_id,?,?,?,?,?,?,?,? FROM (${studioCandidate}) g
  WHERE g.parent_job_id=? AND g.failed_job_id=? AND g.artifact_sha256=? AND g.review_sha256=? AND g.canonical_job_id=? AND g.project_revision=? AND g.series_approved_at=?`)
  .bind(id,STUDIO_VERSION,commit,recipe.artifact_type,recipe.title,recipe.text,sha,bytes,now,...params,row.parent_job_id,row.failed_job_id,row.artifact_sha256,row.review_sha256,row.canonical_job_id,row.project_revision,row.series_approved_at).run();
 return {state:result.meta?.changes===1?'recovered':'unchanged',saved:result.meta?.changes===1};
}
export async function maintainFailedArtifactRecovery(env,now=Date.now(),send=fetch){
 const db=env.DB,commit=env.ROVOR_HUD_RELEASE_SHA;
 if(!Number.isSafeInteger(now)||now<=0||!COMMIT.test(commit||'')||!await bootstrapMode(db))return {state:'unavailable',saved:false};
 for(const [task,artifactType,employee,prompt,project,terminal,written,upstream] of [[JESSE_RIG_TASK,'csv','Jesse',JESSE_RIG_PROMPT,PROJECT,false,false,false],[JESSE_RIG_TASK,'csv','Jesse',JESSE_RIG_PROMPT,PROJECT,false,false,true],[PAGE_TASK,'html','Mike',PAGE_PROMPT,PROJECT,false],[TASK,'csv','Saul',PROMPT,PROJECT,false],[INSPECTION_TASK,'csv','Hank',INSPECTION_PROMPT,PROJECT,false],[SCOPE_TASK,'html','Gus',SCOPE_PROMPT,CLIENT_PROJECT,true],[QUOTE_TASK,'html','Gus',QUOTE_PROMPT,SYSTEM_PROJECT,false,true],[LAUNCH_TASK,'html','Gus',LAUNCH_PROMPT,SYSTEM_PROJECT,false,true],[QUOTE_MESSAGE_TASK,'html','Saul',QUOTE_MESSAGE_PROMPT,SYSTEM_PROJECT,false,true,true]]){
  const candidate=candidateFor(terminal,written,upstream);
  if(await db.prepare('SELECT 1 FROM hud_project_failed_artifact_recoveries WHERE task_id=? AND task_revision=\'v2\' AND project_id=?').bind(task,project).first())continue;
  const jobId=written?'gc-objective-'+(await hash(JSON.stringify([task,'v2']))).slice(0,40):'gc-native-python-'+(await hash(JSON.stringify([task,'v2',artifactType,project]))).slice(0,32);
  const canonical=written?'gc-'+(await hash(JSON.stringify([task,'v2',employee,'plan',prompt]))).slice(0,48):null;
  const params=[...(written?[]:[artifactType,employee]),task,project,jobId,employee,written?prompt:nativePythonPrompt(artifactType,prompt),...(written?[canonical]:[]),now,now,now,now-120000,now,now];
  const row=await db.prepare(candidate).bind(...params).first();if(!row)continue;
  const recipe=failedArtifactRecipe(task),sha=await hash(recipe.text),bytes=enc.encode(recipe.text).length;
  const id=(await hash(JSON.stringify([task,row.task_revision,project,row.project_revision,row.failed_job_id,VERSION]))).slice(0,32);
  const result=await db.prepare(`INSERT OR IGNORE INTO hud_project_failed_artifact_recoveries(id,task_id,task_revision,project_id,project_revision,series_approved_at,failed_job_id,recipe_version,source_commit,artifact_type,title,content,sha256,bytes,saved_at)
   SELECT ?,g.task_id,g.task_revision,g.project_id,g.project_revision,g.series_approved_at,g.failed_job_id,?,?,?,?,?,?,?,? FROM (${candidate}) g WHERE g.failed_job_id=? AND g.project_revision=? AND g.series_approved_at=?`)
   .bind(id,VERSION,commit,recipe.artifact_type,recipe.title,recipe.text,sha,bytes,now,...params,row.failed_job_id,row.project_revision,row.series_approved_at).run();
  return {state:result.meta?.changes===1?'recovered':'unchanged',saved:result.meta?.changes===1};
 }
 const studio=await maintainStudioRecovery(env,now,send);
 if(studio.state!=='no_recovery_due')return studio;
 const copy=await maintainCopyPackRecovery(env,now,send);
 if(copy.state!=='no_recovery_due')return copy;
 const service=await maintainServicePageRecovery(env,now);
 if(service.state!=='no_recovery_due')return service;
 return maintainVisualStudyRecovery(env,now);
}
export async function failedArtifactRecoveryFile(db,id,sha,preview=false){
 if(!ID.test(id||'')||!SHA.test(sha||''))return null;
 const row=await db.prepare('SELECT task_id,recipe_version,artifact_type,title,content,bytes,sha256 FROM hud_project_failed_artifact_recoveries WHERE id=? AND sha256=?').bind(id,sha).first();
 const recipe=row&&failedArtifactRecipe(row.task_id,row.recipe_version);
 if(!recipe||preview&&recipe.artifact_type!=='html'||row.artifact_type!==recipe.artifact_type||row.content!==recipe.text||row.title!==recipe.title||enc.encode(row.content).length!==row.bytes||await hash(row.content)!==sha)return null;
 return new Response(row.content,{headers:{'Content-Type':'text/'+recipe.artifact_type+'; charset=utf-8','Content-Disposition':(preview?'inline':'attachment')+'; filename="'+artifactDownloadName(recipe.title,recipe.artifact_type)+'"','X-ROVOR-Artifact-SHA256':sha,'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':preview?"default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; sandbox":"default-src 'none'; sandbox",...(preview?{'X-Frame-Options':'DENY','Cross-Origin-Opener-Policy':'same-origin'}:{}),'Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'}});
}
// Recovered page review belongs to the exact recovered bytes, not to
// either rejected producer receipt. Owner approval remains separate.
export async function recoveredServiceReview(db,r,recipe){
 if(!servicePageRecoveryRecipe(r.task_id,r.recipe_version))return null;
 const row=await db.prepare(`SELECT w.state,w.error_code,w.output,w.output_sha256,w.prompt,j.prompt original_prompt,w.finished_at,
 CASE WHEN EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u JOIN hud_hosted_workforce_claims c ON c.job_id=u.job_id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 WHERE u.job_id=w.id AND u.output_sha256=w.output_sha256 AND u.actual_model=w.actual_model AND u.recorded_at=w.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0) THEN 1 ELSE 0 END proof
 FROM hud_project_failed_artifact_recoveries f JOIN hud_cloud_workforce_jobs j ON j.id=f.failed_job_id
 JOIN hud_cloud_workforce_jobs w ON w.id=? AND w.task_id=f.id AND w.revision=f.sha256 AND w.employee='Walter' AND w.kind='checklist' AND w.human_review<>'failed'
 WHERE f.id=? AND f.sha256=? AND f.task_id=? AND f.recipe_version=?`).bind(recoveryReviewId(r.id),r.id,r.sha256,r.task_id,r.recipe_version).first();
 if(!row)return null;
 let objective;try{objective=JSON.parse(row.original_prompt).brief;}catch{return null;}
 if(row.prompt!==recoveryReviewPrompt(objective,r.sha256,recipe.text)||await hash(recipe.text)!==r.sha256)return null;
 const out={state:row.state,verified:false,verdict:null};
 if(row.state==='needs_review'&&row.proof===1&&SHA.test(row.output_sha256||'')&&typeof row.output==='string'&&row.output.length<=1200&&await hash(row.output)===row.output_sha256&&walterVerdict(row.output)===row.error_code&&['walter_accepted','walter_escalated'].includes(row.error_code)&&['exact_accept','accept_normalizable','explicit_escalation'].includes(walterReviewFormat(row.output))){
  out.verified=true;out.verdict=row.error_code;
  const reason=walterReviewReason(row.output);if(typeof reason==='string'&&reason.length<=240&&!/[\x00-\x1f\x7f]/.test(reason))out.reason=reason;
 }
 return out;
}
export async function projectFailedArtifactRecoveries(db,project){
 const rows=(await db.prepare('SELECT id,title,sha256,bytes,saved_at,task_id,recipe_version,artifact_type FROM hud_project_failed_artifact_recoveries WHERE project_id=? ORDER BY saved_at DESC,id DESC LIMIT 8').bind(project).all()).results||[];
 return Promise.all(rows.filter(r=>{const recipe=failedArtifactRecipe(r.task_id,r.recipe_version);return recipe&&r.artifact_type===recipe.artifact_type&&ID.test(r.id||'')&&SHA.test(r.sha256||'')&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&r.bytes<=22000&&r.title===recipe.title;}).map(async({artifact_type,...r})=>{
  const review=await recoveredServiceReview(db,r,failedArtifactRecipe(r.task_id,r.recipe_version)).catch(()=>null);
  const title=review?.verified&&review.verdict==='walter_accepted'?r.title.replace(' · review pending',''):r.title;
  return {...r,title,...(review?{independent_review:review}:{}),...(artifact_type==='html'?{artifact_type}:{}),href:'/api/hud/tools/recovered-file/'+r.id+'/'+r.sha256};
 }));
}
