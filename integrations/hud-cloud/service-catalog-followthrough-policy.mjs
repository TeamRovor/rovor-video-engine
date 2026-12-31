import {editorialItem,editorialAdmissionSql} from './walter-editorial.mjs';
import {campaignItem,campaignAdmissionSql,campaignRepairAdmissionSql,campaignEmployeeSql} from './service-campaign-opportunities.mjs';
// Leaf policy shared by scheduling and independent review; no runtime imports.
import {serviceCoverageLabels} from './service-coverage-opportunities.mjs';
import {supervisorReviewProofSql,supervisorQualityFindingSql} from './supervisor-receipt-proof.mjs';
import {RECOVERED_SERVICE_REVIEW_PREFIX} from './recovered-service-review-policy.mjs';
import {nativePythonPrompt,PYTHON_IMAGE} from './native-python-tools.mjs';
const PROJECT='a8c81b20-2dd6-4cf6-a839-881339d22901';
export const TASK='service-catalog-fit-guide-v1',JOB='gc-native-python-c21ff655f06f6f9ca1d6d047e4b7f539',TITLE='Service fit and project discovery guide';
const BRIEF='Walter: create a distinct HTML companion for ROVOR business operations and client-ready website services. The independent accepted service catalog contains Branding, Advertising & local presence, Customer experience, and Complete digital renovation. Produce a practical client-facing service fit guide with four distinct real-world problem signals, how to choose a primary service, when services should be combined, what information to bring to discovery, and a clear decision path for the next conversation. It must be a polished standalone private HTML page, not another catalog, intake form, project plan, or generic description. Use no invented customers, rates, fixed revision counts, delivery formats, deadlines, reporting commitments or guaranteed outcomes. Do not publish, contact anyone or use external resources.';
export const prompt=nativePythonPrompt('html',BRIEF),esc=s=>"'"+s.replaceAll("'","''")+"'",HASH=/^[a-f0-9]{64}$/;
// Sibling assignments depend on the four reviewed sources, never on another
// sibling's output. Stable identities survive releases and failed attempts.
const briefs=[
 ['experience','Inquiry response message kit','Write four ready-to-adapt messages for a new inquiry, missing project details, a poor fit and a quiet prospect. Include subject lines, concise body copy and one appropriate next step per message.'],
 ['branding','Brand direction comparison board','Contrast two original visual directions for an explicitly fictional neighborhood repair shop. Show color swatches with hex values, type hierarchy, sample storefront and mobile headline copy, tradeoffs and decision criteria.'],
 ['advertising','Local campaign copy and landing page pair','Write two distinct search ads and corresponding landing page hero sections for a fictional neighborhood repair shop. Pair each headline, supporting text and call to action with the customer intent it addresses.'],
 ['renovation','Website transition and rollback worksheet','Make a printable handover worksheet. Cover old-to-new page mapping, inquiry delivery, mobile navigation, accessibility, launch blockers and rollback decisions. Include specific checks and blank fields for results and responsible roles.']
];
export const catalogAssignments=[
 {task:TASK,id:JOB,title:TITLE,prompt},
 ...briefs.map(([key,title,detail])=>{
  const label=serviceCoverageLabels.find(s=>s.key===key).label;
  return {task:'service-catalog-'+key+'-v1',id:'gc-native-python-'+({
   experience:'ab4717be4687411990517f01da20e596',branding:'bc490291555f485c9b92dd98ab2a88e1',
   advertising:'fa23c6d04dd74d83ae501585fc7425af',renovation:'ad12838922ae40dc942196d1e54bf97d'
  })[key],title,prompt:nativePythonPrompt('html','Walter: create a distinct HTML companion for the reviewed ROVOR service '+label+'. '+title+'. '+detail+' Produce the actual usable resource with a clear mobile layout and readable contrast. No generic service pitch, external assets, personal data, prices, promises, fabricated results, scripts, forms, sending or publishing.')};
 })
];
// Real ROVOR-owned sales and marketing resources precede speculative daily
// design studies. Their exact identities and prompts are immutable and depend
// on the same four independently accepted, revocable service source files.
const businessResources=[["search-ad-copy","html","ROVOR Digital search ad copy library","Write eight distinct ready-to-copy search ad headlines and descriptions, two per verified service, with a specific client problem and an honest next step. Include a landing-page match and character-count guidance; no competitor claims.","45eaf3c1ff2984227188ecbecd1f2b83"],["social-caption-library","html","ROVOR Digital service social caption library","Write twelve original ready-to-copy short and long social captions, three distinct hooks per verified service. Every caption gives a concrete business problem and a next action. No dates, fictional client results, hashtags requiring research or generic agency slogans.","92c49fac81bc36d89bfe8c6e348fdb69"],["short-video-copy","html","ROVOR Digital short-video creative scripts","Produce four usable 15\u201330 second marketing scripts, one per verified service, with timed shot instructions, concise narration, on-screen text and optional original sound-effect categories. No copied music, invented testimonials, prices or guarantees.","ccd980ac2657e268bb7dde85ce59d541"],["customer-questions","html","ROVOR Digital customer questions and objection responses","Create a customer-ready set of twelve specific questions and clear, truthful responses spanning the verified services, including what a scoping discussion should clarify. Avoid invented billing, exact deadlines, guarantees or company policies.","dd73b3b39ac61d4480538f890d644fa6"],["referral-one-sheet","html","ROVOR Digital referral partner one-sheet","Create a shareable one-page referral introduction with the four verified services, specific situations where a small business may benefit, a concise introductory note and a simple next-step invitation. Do not invent partners, commissions, contact details or send anything.","4ad3d5262170b391214e4c3515630e9c"],["website-content-handoff","html","ROVOR Digital website content preparation checklist","Create a compact ready-to-use customer handoff: exact pages to discuss, content owners, factual claim proof, logo and photography rights, contact and conversion requirements, and blank signoff fields. Never request passwords.","fa4dfd1055f98bd6b588e9e37b740a58"],["agency-intro-card","svg","ROVOR Digital service introduction visual","Draw a distinct editable square marketing card for ROVOR Digital itself, showing the four service categories through a coherent simple geometric illustration. Use no more than 14 visible words and leave a clear area for the authentic brand mark; do not invent or draw a logo.","c840dfe84a4d57fbe88f0882aa6c4b75"],["branding-service-card","svg","ROVOR Digital branding service visual","Make a square editorial service card for ROVOR Digital branding: illustrate consistent visual identity across two touchpoints with original vector shapes and a short clear headline. No more than 12 visible words; reserve room for the genuine mark; no fake logo.","72cf736a112c9e7a377e3fdd75bf41ba"],["local-campaign-card","svg","ROVOR Digital advertising and local presence visual","Make a square service card illustrating the connection between a local advertisement, landing page and inquiry using original vector geometry. Give one clear practical takeaway in no more than 14 words. Do not draw a logo; leave a signature space.","1abd69268ee87368afb9c8423e925182"],["experience-flow-card","svg","ROVOR Digital customer experience visual","Design a distinct square service card illustrating a clearer inquiry-to-booking flow using simple vector shapes and a short specific headline. Use no more than 14 visible words; leave space for the approved brand mark.","0c851fec36f527a3759e71f65b27c49b"],["renovation-service-card","svg","ROVOR Digital digital renovation visual","Design a square editorial service card contrasting a cluttered web experience with a coherent mobile hierarchy through original vector geometry. Use one succinct practical headline, up to 14 words, no invented result metrics or fake logo.","8f6e79e512abd4286111a0cc1a081828"]];
export const catalogBusinessAssignments=Object.freeze(businessResources.map(([key,kind,title,detail,id])=>Object.freeze({
 task:'service-catalog-business-'+key+'-v1',id:'gc-native-python-'+id,kind,title,
 prompt:nativePythonPrompt(kind,'Walter: create a distinct '+kind.toUpperCase()+' companion for the reviewed ROVOR service catalog covering Branding, Advertising & local presence, Customer experience, and Complete digital renovation. '+detail+' Produce the actual owner-usable original deliverable, not a plan. Use readable contrast and clean hierarchy. No external resources, private data, invented facts, scripts, real client names, sending or publishing.')
})));
export const isServiceCatalogFollowthrough=task=>catalogAssignments.some(item=>item.task===task)||catalogBusinessAssignments.some(item=>item.task===task)||!!campaignItem(task)||!!editorialItem(task);
const choose=field=>'CASE j.task_id '+catalogAssignments.map(item=>'WHEN '+esc(item.task)+' THEN '+esc(item[field])).join(' ')+' END';
const businessAdmissionSql=`EXISTS(SELECT 1 FROM json_each(${esc(JSON.stringify(catalogBusinessAssignments))}) b
 WHERE json_extract(b.value,'$.task')=j.task_id AND json_extract(b.value,'$.id')=j.id
 AND json_extract(b.value,'$.title')=j.title AND json_extract(b.value,'$.prompt')=j.prompt)`;
const tasks=serviceCoverageLabels.map(({key})=>'service-coverage-'+key+'-v1');
const taskList=tasks.map(esc).join(',');
const field=(alias,name)=>`json_extract(CASE WHEN ${alias}.type='object' THEN ${alias}.value ELSE '{}' END,'$.${name}')`;
const reviewInput=w=>`CASE WHEN json_valid(substr(${w}.prompt,${RECOVERED_SERVICE_REVIEW_PREFIX.length+1})) THEN substr(${w}.prompt,${RECOVERED_SERVICE_REVIEW_PREFIX.length+1}) ELSE '{}' END`;
// Only a concrete exact accepted file can become a source, not the earlier
// failed producer or an independently rejected source.
export function reviewedServiceDependencyProofSql(alias,project,revision,series){
 const f=n=>field(alias,n);
 const usage=(job,u,c)=>`JOIN hud_hosted_workforce_usage ${u} ON ${u}.job_id=${job}.id AND ${u}.output_sha256=${job}.output_sha256 AND ${u}.actual_model=${job}.actual_model AND ${u}.recorded_at=${job}.finished_at AND ${u}.cost_usd=0 AND ${u}.tokens_input>0 AND ${u}.tokens_output>0 JOIN hud_hosted_workforce_claims ${c} ON ${c}.job_id=${job}.id AND ${c}.provider=${u}.provider AND ${c}.route=${u}.requested_model AND ${c}.actual_model=${u}.actual_model AND ${c}.authorized_at BETWEEN 1 AND ${u}.recorded_at`;
 return `(${f('kind')}='reviewed_service' AND ${f('project')}=${project} AND ${project}='${PROJECT}' AND ${f('task_id')} IN (${taskList}) AND EXISTS(
  SELECT 1 FROM hud_project_objective_assignments a JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.task_id=a.task_id AND j.revision=a.task_revision AND j.source_commit=a.source_commit
  JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=a.project_id
  WHERE a.project_id=${project} AND a.project_revision=${revision} AND a.series_approved_at=${series} AND a.task_id=${f('task_id')} AND a.job_id=${f('job_id')} AND a.canonical_job_id=a.job_id AND a.objective='win-qualified-clients' AND a.task_revision='v2' AND j.human_review<>'failed'
  AND ((${f('source')}='native' AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND EXISTS(
   SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete' AND x.image='${PYTHON_IMAGE}'
   JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256 AND sr.project_id=a.project_id AND sr.project_revision=a.project_revision AND sr.series_approved_at=a.series_approved_at
   JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted' ${usage('j','u','cl')}
   WHERE n.id=${f('id')} AND n.job_id=j.id AND n.project_id=a.project_id AND n.project_revision=a.project_revision AND n.series_approved_at=a.series_approved_at AND n.artifact_type='html' AND x.artifact_sha256=${f('sha')} AND u.provider=sr.parent_provider AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')}) )
 OR (${f('source')}='recovered' AND j.state IN ('failed','needs_review') AND EXISTS(
   SELECT 1 FROM hud_project_failed_artifact_recoveries r JOIN hud_cloud_workforce_jobs w ON w.id='wr-service-recovery-'||r.id AND w.task_id=r.id AND w.revision=r.sha256 AND w.employee='Walter' AND w.kind='checklist' AND w.state='needs_review' AND w.error_code='walter_accepted' AND w.human_review<>'failed' ${usage('w','u','cl')}
   WHERE r.id=${f('id')} AND r.failed_job_id=j.id AND r.task_id=a.task_id AND r.task_revision=a.task_revision AND r.project_id=a.project_id AND r.project_revision=a.project_revision AND r.series_approved_at=a.series_approved_at AND r.recipe_version='public-service-page-recovery-v1' AND r.artifact_type='html' AND r.sha256=${f('sha')}
    AND substr(w.prompt,1,${RECOVERED_SERVICE_REVIEW_PREFIX.length})=${esc(RECOVERED_SERVICE_REVIEW_PREFIX)} AND json_extract(${reviewInput('w')},'$.objective')=json_extract(j.prompt,'$.brief') AND json_extract(${reviewInput('w')},'$.artifact_sha256')=r.sha256 AND json_extract(${reviewInput('w')},'$.artifact')=r.content)))))`;
}
export const catalogGuard=(project,revision,series,hash)=>`EXISTS(SELECT 1 FROM hud_project_actions p WHERE p.project_id=${project} AND p.revision=${revision} AND p.action='service-catalog' AND p.state='verified' AND p.artifact_sha256=${hash}) AND EXISTS(SELECT 1 FROM hud_cloud_workforce_series z WHERE z.id=1 AND z.active=1 AND z.approved_at=${series})`;
export const serviceCatalogFollowthroughAdmissionSql=a=>`(${a}.task_id NOT LIKE 'service-catalog-%' OR ( ${a}.canonical_job_id=${a}.job_id AND ${a}.project_id='${PROJECT}' AND ${a}.task_revision='v2' AND ${a}.objective='win-qualified-clients'
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.id=${a}.job_id AND j.task_id=${a}.task_id AND j.kind='plan' AND ((j.employee='Saul' AND ((j.id=${choose('id')} AND j.title=${choose('title')} AND j.prompt=${choose('prompt')}) OR ${businessAdmissionSql} OR ${editorialAdmissionSql})) OR (${campaignEmployeeSql('j')} AND (${campaignAdmissionSql} OR ${campaignRepairAdmissionSql}))))
 AND EXISTS(SELECT 1 FROM hud_project_objective_dependency_receipts r WHERE r.job_id=${a}.job_id AND json_array_length(r.evidence)=4 AND (SELECT COUNT(DISTINCT json_extract(value,'$.task_id')) FROM json_each(r.evidence) WHERE json_extract(value,'$.task_id') IN (${taskList}))=4 AND NOT EXISTS(SELECT 1 FROM json_each(r.evidence) dep WHERE json_extract(dep.value,'$.kind')<>'reviewed_service' OR json_extract(dep.value,'$.catalog_sha')<>json_extract(r.evidence,'$[0].catalog_sha'))
 AND length(json_extract(r.evidence,'$[0].catalog_sha'))=64)))`;
// A definitively failed guide can be recovered without replaying inference.
// Bind the recovery and its separate review to the same four current exact
// accepted sources, not merely an earlier successful catalog timestamp.
export function serviceCatalogRecoveryAdmissionSql(a){
 return `(${a}.task_id='${TASK}' AND ${serviceCatalogFollowthroughAdmissionSql(a)}
 AND EXISTS(SELECT 1 FROM hud_project_objective_dependency_receipts r WHERE r.job_id=${a}.job_id
 AND NOT EXISTS(SELECT 1 FROM json_each(r.evidence) dep WHERE NOT ${reviewedServiceDependencyProofSql('dep',a+'.project_id',a+'.project_revision',a+'.series_approved_at')})))`;
}

// Owner-mandated HUD/skills focus: autonomous catalog collateral is not work
// authorization. Preserve old evidence, but default to no further inference.
export const catalogAutonomyEnabled=env=>env?.ROVOR_AUTONOMOUS_CATALOG_ENABLED==='true';
export const catalogWorkLineageSql=id=>`(
 EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs cj WHERE cj.id=${id} AND cj.task_id LIKE 'service-catalog-%') OR
 EXISTS(SELECT 1 FROM hud_supervisor_reviews cr JOIN hud_cloud_workforce_jobs cp ON cp.id=cr.parent_job_id
  WHERE cr.reviewer_id=${id} AND (cp.task_id LIKE 'service-catalog-%' OR EXISTS(SELECT 1 FROM hud_supervisor_corrections cc JOIN hud_supervisor_reviews prior ON prior.reviewer_id=cc.reviewer_id JOIN hud_cloud_workforce_jobs orig ON orig.id=prior.parent_job_id WHERE cc.job_id=cp.id AND orig.task_id LIKE 'service-catalog-%'))) OR
 EXISTS(SELECT 1 FROM hud_supervisor_corrections cc JOIN hud_supervisor_reviews cr ON cr.reviewer_id=cc.reviewer_id JOIN hud_cloud_workforce_jobs cp ON cp.id=cr.parent_job_id WHERE cc.job_id=${id} AND cp.task_id LIKE 'service-catalog-%'))`;
export const catalogFocusAdmissionSql=(env,id)=>catalogAutonomyEnabled(env)?'1':'NOT '+catalogWorkLineageSql(id);
export async function retireQueuedCatalogWork(env,now){
 if(catalogAutonomyEnabled(env))return;
 return env.DB.prepare(`UPDATE hud_cloud_workforce_jobs SET state='failed',finished_at=?,error_code='owner_focus_paused'
  WHERE state='queued' AND started_at IS NULL AND ${catalogWorkLineageSql('hud_cloud_workforce_jobs.id')}
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c WHERE c.job_id=hud_cloud_workforce_jobs.id AND c.authorized_at IS NOT NULL)
  AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=hud_cloud_workforce_jobs.id)`).bind(now).run();
}
