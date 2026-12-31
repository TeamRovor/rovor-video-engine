import {verifiedHandoffTopic,supervisorQualityRule} from './supervisor-quality.mjs';
import {readApprovedModelMemory,rankModelMemory,MODEL_MEMORY_PROJECT} from './project-model-memory.mjs';
import {nativePythonPrompt,parseNativePythonPrompt,pythonBrief} from './native-python-tools.mjs';
import {nativePythonFile,readNativePython} from './native-python.mjs';
import {supervisorReviewProofSql,supervisorQualityFindingSql,supervisorRequiresCorrectionSql} from './supervisor-policy.mjs';
import {walterVerdict} from './walter-review-format.mjs';

// This is a continuation of the authoritative objective lane, not a planner
// queue. The exact free native artifact call chooses and makes one missing
// practical worksheet; the existing supervisor then independently reviews it.
const PREFIX='walter-continuation-';
const HASH=/^[a-f0-9]{64}$/;
const bytes=s=>new TextEncoder().encode(s).length;
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('');
const scopes={
 'a8c81b20-2dd6-4cf6-a839-881339d22901':'ROVOR business operations and client-ready website services',
 '1cefd927-4346-4b7e-8fe0-0c84b77a51a1':'ROVOR client delivery, onboarding and reliable delivery handoff',
 '7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1':'ROVOR creative production, video and 2D/3D asset handoff; hosted Blender renders verified; Moho access unconfirmed'
};
export const isWalterContinuation=task=>typeof task==='string'&&/^walter-continuation-[a-f0-9]{40}$/.test(task);
export const openMilestoneSql=p=>`EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(${p}.milestones) THEN ${p}.milestones ELSE '[]' END) wm WHERE wm.type='object' AND json_type(CASE WHEN wm.type='object' THEN wm.value ELSE '{}' END,'$.done')='false')`;
const safePublicTitle=s=>typeof s==='string'&&s.trim()===s&&s.length>=3&&s.length<=180&&!/[\x00-\x1f\x7f]/.test(s)&&!/(?:https?:\/\/|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|\b(?:ssh|api key|credential|private key|password|secret)\b)/i.test(s);
export const pendingOwnerNotes=c=>`NOT EXISTS(SELECT 1 FROM json_each(${c}.memory_refs) m
 LEFT JOIN hud_project_model_memory mm ON mm.project_id='${MODEL_MEMORY_PROJECT}' AND mm.model_allowed=1 AND mm.note_id=json_extract(m.value,'$.id') AND mm.updated_at=json_extract(m.value,'$.at')
 LEFT JOIN hud_project_knowledge k ON k.project_id=mm.project_id AND k.id=mm.note_id AND k.revision=mm.note_revision AND k.deleted_at IS NULL
 WHERE k.id IS NULL)
 AND NOT EXISTS(SELECT 1 FROM hud_project_model_memory mm WHERE mm.project_id='${MODEL_MEMORY_PROJECT}' AND mm.model_allowed=1 AND mm.updated_at>${c}.memory_checked_at)`;

// Bound at queue, claim and provider authorization to the accepted independent
// review, still-current project, saved artifact and still-shared memory refs.
// The actual native artifact bytes and both model-output digests were checked
// before the application inserted this immutable continuation receipt.
const proofJoins=`JOIN hud_hosted_workforce_usage wu ON wu.job_id=w.id AND wu.output_sha256=w.output_sha256 AND wu.actual_model=w.actual_model AND wu.recorded_at=w.finished_at AND wu.cost_usd=0 AND wu.tokens_input>0 AND wu.tokens_output>0 AND wu.provider<>sr.parent_provider
 JOIN hud_hosted_workforce_claims wcl ON wcl.job_id=wu.job_id AND wcl.provider=wu.provider AND wcl.route=wu.requested_model AND wcl.actual_model=wu.actual_model AND wcl.authorized_at BETWEEN 1 AND wu.recorded_at
 JOIN hud_hosted_workforce_usage qu ON qu.job_id=q.id AND qu.output_sha256=q.output_sha256 AND qu.actual_model=q.actual_model AND qu.recorded_at=q.finished_at AND qu.cost_usd=0 AND qu.tokens_input>0 AND qu.tokens_output>0 AND qu.provider=sr.parent_provider
 JOIN hud_hosted_workforce_claims qcl ON qcl.job_id=qu.job_id AND qcl.provider=qu.provider AND qcl.route=qu.requested_model AND qcl.actual_model=qu.actual_model AND qcl.authorized_at BETWEEN 1 AND qu.recorded_at
 LEFT JOIN hud_supervisor_quality_findings qf ON qf.reviewer_id=sr.reviewer_id AND qf.artifact_sha256=sr.artifact_sha256 AND qf.rule IN ('manifest_unverified_fields','qc_unverified_specs','qc_recorded_decision','template_structure')`;
const proofMatch=`w.employee='Walter' AND w.task_id=sr.parent_job_id AND w.revision=sr.parent_output_sha256 AND w.human_review<>'failed' AND w.state='needs_review' AND qf.reviewer_id IS NULL`;
// Accepted public canonical text is also genuine evidence. Only its exact
// digest and safe canonical title may anchor a new private file; no source
// output or owner prompt is copied into the next provider request.
const textProjects="('a8c81b20-2dd6-4cf6-a839-881339d22901','1cefd927-4346-4b7e-8fe0-0c84b77a51a1')";
const BUSINESS_PROJECT='a8c81b20-2dd6-4cf6-a839-881339d22901';
const CLIENT_PROJECT='1cefd927-4346-4b7e-8fe0-0c84b77a51a1',CREATIVE_PROJECT='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
const namedGapChain=project=>project===CREATIVE_PROJECT||project===CLIENT_PROJECT;
const copyPackMissingSql=(project,except=null)=>`NOT EXISTS(SELECT 1 FROM hud_project_assignment_links dl JOIN hud_cloud_workforce_jobs dj ON dj.id=dl.job_id WHERE dl.project_id=${project} ${except?'AND dj.id<>'+except:''} AND (lower(dj.title) LIKE '%website content preparation pack%' OR lower(dj.title) LIKE '%copy deck%' OR lower(dj.title) LIKE '%website content map%'))`;
const generatedBusinessAnchor="(q.task_id LIKE '"+PREFIX+"%' OR (q.task_id LIKE 'supervisor-correction-%' AND q.title LIKE 'Correct Walter: Source follow-through%'))";
const guideAnchorTitleSql="(q.title LIKE 'Walter: Source follow-through · Website client onboarding guide%' OR q.title LIKE 'Correct Walter: Source follow-through · Website client onboarding guide%')";
const distinctDescendantSql=`(wc.project_id<>'${BUSINESS_PROJECT}' OR NOT ${generatedBusinessAnchor} OR NOT ${guideAnchorTitleSql} OR ${copyPackMissingSql('wc.project_id','wc.job_id')})`;
// An accepted correction is the actual replacement, never the rejected
// original. Require the exact recorded correction and independent rejection
// of the first artifact before following the original canonical lineage.
const descendantOriginLinkSql=(origin,child)=>`(${origin}.job_id=${child} OR EXISTS(
 SELECT 1 FROM hud_supervisor_corrections sc
 JOIN hud_supervisor_reviews rejected ON rejected.reviewer_id=sc.reviewer_id AND rejected.parent_job_id=${origin}.job_id
 JOIN hud_cloud_workforce_jobs rejectedReview ON rejectedReview.id=rejected.reviewer_id AND rejectedReview.output_sha256=sc.review_sha256
 JOIN hud_cloud_workforce_jobs rejectedSource ON rejectedSource.id=rejected.parent_job_id AND rejectedSource.output_sha256=rejected.parent_output_sha256 AND rejectedSource.state='needs_review'
 JOIN hud_native_python_requests rejectedNative ON rejectedNative.job_id=rejectedSource.id AND rejectedNative.project_id=${origin}.project_id AND rejectedNative.project_revision=${origin}.project_revision AND rejectedNative.series_approved_at=${origin}.series_approved_at
 JOIN hud_native_python_effective_attempts rejectedArtifact ON rejectedArtifact.id=rejectedNative.id AND rejectedArtifact.state='complete' AND rejectedArtifact.artifact_sha256=rejected.artifact_sha256
 WHERE sc.job_id=${child} AND sc.project_id=${origin}.project_id AND sc.project_revision=${origin}.project_revision AND sc.series_approved_at=${origin}.series_approved_at
 AND rejected.project_id=sc.project_id AND rejected.project_revision=sc.project_revision AND rejected.series_approved_at=sc.series_approved_at
 AND ${supervisorReviewProofSql('rejected')} AND ${supervisorRequiresCorrectionSql('rejected','rejectedReview')}))`;


// A business descendant is permitted only when its original public text
// source is still linked to this active revision, independently accepted
// and has exact positive zero-cost receipts. The already accepted child
// has its own equally strict proof below. No root/source bytes reach a model.
// The client chain is only the independently accepted named change-control
// register (or its accepted correction), with a still-valid canonical native
// root. Source-follow-through text chains retain their existing proof.
const clientNamedAnchor=`(wc.project_id='${CLIENT_PROJECT}' AND q.title IN ('Walter: Client change-control register','Correct Walter: Client change-control register') AND (q.task_id LIKE '${PREFIX}%' OR q.task_id LIKE 'supervisor-correction-%'))`;
const businessDescendantRootSql=`(NOT ((${generatedBusinessAnchor} AND wc.project_id IN ${textProjects}) OR ${clientNamedAnchor}) OR EXISTS(
 SELECT 1 FROM hud_walter_continuations origin
 JOIN hud_project_objective_assignments oa ON oa.job_id=origin.anchor_job_id AND oa.project_id=origin.project_id AND oa.project_revision=origin.project_revision AND oa.series_approved_at=origin.series_approved_at
 JOIN hud_cloud_workforce_jobs root ON root.id=oa.job_id AND root.task_id=oa.task_id AND root.revision=oa.task_revision AND root.source_commit=oa.source_commit AND root.state='needs_review' AND root.human_review<>'failed'
 JOIN hud_project_assignment_links rootLink ON rootLink.project_id=origin.project_id AND rootLink.job_id=root.id
 LEFT JOIN hud_native_python_requests rn ON rn.job_id=root.id AND rn.project_id=origin.project_id AND rn.project_revision=origin.project_revision AND rn.series_approved_at=origin.series_approved_at AND rn.artifact_type='csv'
 LEFT JOIN hud_native_python_effective_attempts rx ON rx.id=rn.id AND rx.state='complete' AND rx.artifact_sha256=origin.artifact_sha256
 JOIN hud_supervisor_reviews originReview ON originReview.reviewer_id=origin.reviewer_id AND originReview.parent_job_id=root.id AND originReview.parent_output_sha256=root.output_sha256 AND originReview.project_id=origin.project_id AND originReview.project_revision=origin.project_revision AND originReview.series_approved_at=origin.series_approved_at
 JOIN hud_cloud_workforce_jobs originVerdict ON originVerdict.id=originReview.reviewer_id AND originVerdict.output_sha256=origin.review_sha256 AND originVerdict.error_code='walter_accepted'
 JOIN hud_hosted_workforce_usage originUsage ON originUsage.job_id=root.id AND originUsage.output_sha256=root.output_sha256 AND originUsage.actual_model=root.actual_model AND originUsage.recorded_at=root.finished_at AND originUsage.provider=originReview.parent_provider AND originUsage.cost_usd=0 AND originUsage.tokens_input>0 AND originUsage.tokens_output>0
 JOIN hud_hosted_workforce_claims originClaim ON originClaim.job_id=root.id AND originClaim.provider=originUsage.provider AND originClaim.route=originUsage.requested_model AND originClaim.actual_model=originUsage.actual_model AND originClaim.authorized_at BETWEEN 1 AND originUsage.recorded_at
 WHERE ${descendantOriginLinkSql('origin','q.id')} AND origin.project_id=wc.project_id AND origin.project_revision=wc.project_revision AND origin.series_approved_at=wc.series_approved_at
 AND ((${clientNamedAnchor} AND root.id LIKE 'gc-native-python-%' AND root.task_id NOT LIKE '${PREFIX}%' AND rx.id IS NOT NULL AND originReview.artifact_sha256=rx.artifact_sha256)
 OR (NOT ${clientNamedAnchor} AND root.id LIKE 'gc-objective-%' AND root.output_sha256=origin.artifact_sha256 AND originReview.artifact_sha256 IS NULL))
 AND ${supervisorReviewProofSql('originReview')} AND NOT ${supervisorQualityFindingSql('originReview')}))`;

const sourceMatch=`(n.id IS NOT NULL AND n.project_id=wc.project_id AND n.project_revision=wc.project_revision AND n.series_approved_at=wc.series_approved_at AND x.state='complete' AND x.artifact_sha256=wc.artifact_sha256 AND sr.artifact_sha256=x.artifact_sha256
 OR n.id IS NULL AND wc.project_id IN ${textProjects} AND sr.artifact_sha256 IS NULL AND wc.artifact_sha256=q.output_sha256 AND q.id LIKE 'gc-objective-%' AND EXISTS(SELECT 1 FROM hud_project_objective_assignments anchor WHERE anchor.job_id=q.id AND anchor.project_id=wc.project_id AND anchor.project_revision=wc.project_revision AND anchor.series_approved_at=wc.series_approved_at AND anchor.task_id=q.task_id AND anchor.task_revision=q.revision AND anchor.source_commit=q.source_commit))`;
export const walterContinuationAdmissionSql=a=>`(${a}.task_id NOT LIKE '${PREFIX}%' OR EXISTS(
 SELECT 1 FROM hud_walter_continuations wc
 JOIN hud_supervisor_reviews sr ON sr.reviewer_id=wc.reviewer_id AND sr.parent_job_id=wc.anchor_job_id AND sr.project_id=wc.project_id AND sr.project_revision=wc.project_revision AND sr.series_approved_at=wc.series_approved_at
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.output_sha256=wc.review_sha256 AND w.error_code='walter_accepted' AND w.state='needs_review' AND w.human_review<>'failed'
 JOIN hud_cloud_workforce_jobs q ON q.id=wc.anchor_job_id AND q.output_sha256=sr.parent_output_sha256 AND q.state='needs_review' AND q.human_review<>'failed'
 LEFT JOIN hud_native_python_requests n ON n.job_id=q.id
 LEFT JOIN hud_native_python_effective_attempts x ON x.id=n.id
 JOIN hud_project_revisions wp ON wp.id=wc.project_id AND wp.revision=wc.project_revision AND wp.stage='active'
 ${proofJoins}
 WHERE wc.job_id=${a}.job_id AND wc.project_id=${a}.project_id AND wc.project_revision=${a}.project_revision AND wc.series_approved_at=${a}.series_approved_at
 AND wp.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=wp.id)
 AND ${openMilestoneSql('wp')}
 AND ${proofMatch} AND ${sourceMatch} AND ${businessDescendantRootSql} AND ${distinctDescendantSql}
 AND ${pendingOwnerNotes('wc')}))`;

// Exhaustion is cached by the existing objective clock. Reconsider when a
// relevant workstream changes, including a terminal rejection or failed
// correction that releases a dependent gap. These are wake signals only:
// candidate selection still rechecks independent review, exact artifacts,
// project scope and authorization before inserting any new assignment.
export const walterContinuationChangedSql=`EXISTS(
 SELECT 1 FROM (
  SELECT w.finished_at AS changed_at FROM hud_supervisor_reviews sr
   JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
   WHERE w.error_code IN ('walter_accepted','walter_escalated')
   AND (EXISTS(SELECT 1 FROM hud_native_python_requests n WHERE n.job_id=sr.parent_job_id)
    OR sr.project_id IN ${textProjects} AND EXISTS(SELECT 1 FROM hud_project_objective_assignments a WHERE a.job_id=sr.parent_job_id AND a.project_id=sr.project_id AND a.project_revision=sr.project_revision AND a.series_approved_at=sr.series_approved_at AND a.job_id LIKE 'gc-objective-%'))
  UNION ALL
  SELECT f.observed_at FROM hud_supervisor_quality_findings f
   JOIN hud_supervisor_reviews sr ON sr.reviewer_id=f.reviewer_id AND sr.artifact_sha256=f.artifact_sha256
   WHERE sr.project_id IN (${Object.keys(scopes).map(id=>"'"+id+"'").join(',')})
   AND f.rule IN ('manifest_unverified_fields','qc_unverified_specs','qc_recorded_decision','template_structure')
  UNION ALL
  SELECT correction.finished_at FROM hud_supervisor_corrections sc
   JOIN hud_supervisor_reviews sr ON sr.reviewer_id=sc.reviewer_id
   JOIN hud_walter_continuations wc ON wc.job_id=sr.parent_job_id AND wc.project_id=sc.project_id
    AND wc.project_revision=sc.project_revision AND wc.series_approved_at=sc.series_approved_at
   JOIN hud_cloud_workforce_jobs correction ON correction.id=sc.job_id
   WHERE sr.project_id=sc.project_id AND sr.project_revision=sc.project_revision AND sr.series_approved_at=sc.series_approved_at
    AND correction.state='failed' AND correction.error_code='chat_upstream_failed'
    AND correction.output IS NULL AND correction.output_sha256 IS NULL AND correction.human_review='not_recorded'
    AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=correction.id)
    AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id WHERE n.job_id=correction.id)
    AND NOT EXISTS(SELECT 1 FROM hud_supervisor_reviews newer WHERE newer.parent_job_id=correction.id)
 ) wake WHERE wake.changed_at>=?)
 OR EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.stage='active' AND p.id IN (${Object.keys(scopes).map(id=>"'"+id+"'").join(',')}) AND p.updated_at>=?)
 OR EXISTS(SELECT 1 FROM hud_project_model_memory WHERE project_id='${MODEL_MEMORY_PROJECT}' AND model_allowed=1 AND updated_at>=?)`;

async function evidence(db,project,revision,candidates,verified){
 const {results}=await db.prepare(`SELECT oa.job_id,oa.task_id,oa.task_revision,oa.canonical_job_id,j.prompt,j.title,j.state,j.human_review,j.output_sha256,j.output,
 sr.reviewer_id,sr.artifact_sha256,w.output AS review_output,w.output_sha256 AS review_sha256,w.finished_at AS review_finished_at,
 CASE WHEN EXISTS(SELECT 1 FROM hud_native_python_requests nn WHERE nn.job_id=j.id) THEN 1 ELSE 0 END native,
 CASE WHEN j.state='needs_review' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_usage pu JOIN hud_hosted_workforce_claims pc ON pc.job_id=pu.job_id AND pc.route=pu.requested_model AND pc.actual_model=pu.actual_model AND pc.provider=pu.provider AND pc.authorized_at BETWEEN 1 AND pu.recorded_at WHERE pu.job_id=j.id AND pu.output_sha256=j.output_sha256 AND pu.actual_model=j.actual_model AND pu.recorded_at=j.finished_at AND pu.cost_usd=0 AND pu.tokens_input>0 AND pu.tokens_output>0) THEN 1 ELSE 0 END saved,
 CASE WHEN sr.reviewer_id IS NOT NULL AND w.error_code='walter_accepted' AND EXISTS(SELECT 1 FROM hud_hosted_workforce_usage pu JOIN hud_hosted_workforce_claims pc ON pc.job_id=pu.job_id AND pc.route=pu.requested_model AND pc.actual_model=pu.actual_model AND pc.provider=pu.provider AND pc.authorized_at BETWEEN 1 AND pu.recorded_at WHERE pu.job_id=j.id AND pu.output_sha256=j.output_sha256 AND pu.actual_model=j.actual_model AND pu.recorded_at=j.finished_at AND pu.cost_usd=0 AND pu.tokens_input>0 AND pu.tokens_output>0) AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')} THEN 1 ELSE 0 END AS accepted
 FROM hud_project_objective_assignments oa JOIN hud_cloud_workforce_jobs j ON j.id=oa.job_id
 JOIN hud_project_assignment_links l ON l.job_id=oa.job_id AND l.project_id=oa.project_id
 LEFT JOIN hud_supervisor_reviews sr ON sr.parent_job_id=oa.job_id
 LEFT JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
 WHERE oa.project_id=? AND oa.project_revision=? AND oa.task_id NOT LIKE '${PREFIX}%'
 ORDER BY accepted DESC,oa.queued_at DESC LIMIT 500`).bind(project,revision).all();
 const context=[],anchors=[];
 for(const r of results||[]){
  const c=candidates.find(v=>v.project===project&&v.job.id===r.job_id&&v.job.task_id===r.task_id&&v.revision===r.task_revision&&v.canonical_job_id===r.canonical_job_id&&v.job.prompt===r.prompt);
  if(!safePublicTitle(r.title)||c&&r.title!==c.job.title)continue;
  const validReview=r.accepted===1&&r.human_review!=='failed'&&HASH.test(r.review_sha256||'')&&typeof r.review_output==='string'&&await sha(r.review_output)===r.review_sha256&&walterVerdict(r.review_output)==='walter_accepted';
  const proof=verified.get(r.task_id);
  const acceptedNative=validReview&&proof?.job_id===r.job_id&&proof.project===project&&proof.sha===r.artifact_sha256;
  // Public text must have an exact independently accepted canonical receipt;
  // private owner jobs, uncertain results and creative filler are excluded.
  const acceptedText=validReview&&r.native===0&&!c?.artifact_type&&r.artifact_sha256===null&&r.job_id.startsWith('gc-objective-')&&project!=='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'&&HASH.test(r.output_sha256||'')&&typeof r.output==='string'&&await sha(r.output)===r.output_sha256;
  const digest=acceptedNative?r.artifact_sha256:acceptedText?r.output_sha256:null;
  if(c&&HASH.test(digest||'')&&typeof r.reviewer_id==='string'&&Number.isSafeInteger(r.review_finished_at))
   anchors.push({job_id:r.job_id,title:r.title,artifact_sha256:digest,reviewer_id:r.reviewer_id,review_sha256:r.review_sha256,review_finished_at:r.review_finished_at,objective:c.objective});
  const verifiedSaved=r.saved===1&&(r.native!==1||proof?.job_id===r.job_id&&proof.project===project);
  context.push({title:r.title,state:validReview&&verifiedSaved?'accepted':verifiedSaved?'saved, review pending':'attempted, not usable'});
 }
 anchors.sort((a,b)=>b.review_finished_at-a.review_finished_at||a.job_id.localeCompare(b.job_id));
 return {anchor:anchors[0]||null,anchors,context};
}
// Noncanonical owner assignments were already public-safe typed work, but
// their arbitrary titles may contain private names. Normalize to a known
// canonical title when the topic is the same, or disclose only a bounded
// nonidentifying operational topic (no actual owner prompt or output body).
const normalizeTitle=s=>String(s||'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w&&!['create','make','build','prepare','draft','write','produce','the','a','an','editable','actual','reusable','private','public'].includes(w)).sort().join(' ');
const topics=[
 [/video.*(?:revision|timecode)|(?:revision|timecode).*video/i,'video revision/timecode tracker'],
 [/moho.*(?:rig|timing|handoff)|2d.*(?:rig|timing|handoff)/i,'Moho rig/timing handoff'],
 [/blender.*(?:manifest|asset|handoff)|3d.*(?:manifest|asset|handoff)/i,'Blender asset/scene manifest'],
 [/shot.*(?:continuity|list)|edit.*continuity/i,'video shot/continuity sheet'],
 [/scope.*(?:intake|approval)|project.*scope/i,'creative scope/intake worksheet'],
 [/export.*(?:quality|qc|acceptance)|delivery.*inspection/i,'export/delivery acceptance inspection'],
 [/campaign.*brief|marketing.*brief/i,'creative campaign brief'],
 [/client.*(?:quote|intake)|(?:quote|intake).*client/i,'client quote/intake workbook'],
 [/client.*(?:handoff|acceptance)|delivery.*(?:handoff|sign.off)/i,'client delivery handoff'],
 [/website.*(?:preflight|seo|quality)|seo.*(?:website|web)/i,'website delivery/preflight'],
];
async function linkedMetadata(db,project,context){
 const {results}=await db.prepare(`SELECT j.title,j.state,j.prompt,n.artifact_type,x.state AS artifact_state FROM hud_project_assignment_links l
 JOIN hud_cloud_workforce_jobs j ON j.id=l.job_id LEFT JOIN hud_native_python_requests n ON n.job_id=j.id
 LEFT JOIN hud_native_python_effective_attempts x ON x.id=n.id
 WHERE l.project_id=? AND j.state IN ('needs_review','failed') AND NOT EXISTS(SELECT 1 FROM hud_project_objective_assignments a WHERE a.job_id=j.id)
 ORDER BY l.linked_at DESC LIMIT 24`).bind(project).all();
 const known=new Set(context.map(x=>normalizeTitle(x.title))),other=[];
 let unknown=0;
 for(const row of results||[]){
  if(typeof row.title!=='string')continue;
  if(known.has(normalizeTitle(row.title)))continue;
  // A native intake has a generic title. Classify only an exact fixed gap
  // locally from its retained brief; never expose the brief or its data.
  const brief=row.artifact_type?parseNativePythonPrompt(row.prompt)?.brief:null;
  const matches=typeof brief==='string'?creativeGaps.filter(x=>x.seen.test(brief)):[];
  const tag=matches.length===1?matches[0].title:topics.find(([pattern])=>pattern.test(row.title))?.[1];
  if(tag&&!context.some(x=>topics.some(([r,t])=>t===tag&&r.test(x.title)))&&!other.some(x=>x.title===tag))other.push({title:tag,state:row.state==='needs_review'&&row.artifact_state!=='failed'?'saved, review pending':'attempted, not usable'});
  else if(!tag)unknown++;
 }
 return [...other,...(unknown?[{title:unknown+' other linked file/task labels withheld (do not recreate)',state:'saved, review pending'}]:[])];
}
function compactTitle(s,max){return s.length<=max?s:s.slice(0,max-1)+'…';}
// Select a genuinely missing operational file from the *whole* verified
// list; do not ask the model to transform existing task metadata into rows.
const creativeGaps=[
 {title:'Media relink and version integrity register',seen:/media relink|version integrity|source relink/i,contract:'Columns check_item,expected_reference,actual_reference,verification_method,status,corrective_action,verified_by. Six check rows: source media paths, proxy/original pairing, audio links, fonts and dependencies, animation asset links, final version/checksum. Leave actual references, status and verifier blank or Pending.'},
 {title:'Asset provenance and rights evidence register',seen:/asset provenance|rights evidence|source provenance/i,contract:'Columns asset_role,source_reference,rights_evidence,usage_scope,restriction,verification_action,status. Six reusable rows: supplied footage, stock media, music, font, illustration, animation asset. Leave source_reference, rights_evidence, usage_scope, restriction and status blank or Pending. Never put suggested usage in usage_scope or claim clearance.'},
 {title:'Moho and Blender interchange preflight',seen:/interchange preflight|handoff_step.*source_requirement/i,contract:'Columns handoff_step,source_requirement,validation_method,recovery_action,observed_result,status,verified_by. Six rows: transparent frames, frame numbering, color handling, audio sync, relative paths, missing frame fallback. Give specific checks and fixes. Leave observed_result, status and verified_by blank. No app or render claims.'},
 {title:'Moho and Blender connection readiness checklist',seen:/connection readiness checklist|software integration readiness|moho.*blender.*connection readiness/i,contract:'Columns check_item,tool,expected_capability,verification_method,observed_result,status,verified_by. Six checks: Moho executable/version, Blender executable/version, Moho command/export interface, Blender headless interface, authorized workspace paths, render output retrieval. Moho version: inspect installed app bundle metadata; no guessed CLI version flag. Moho export: check installed-edition vendor manual, never assume a format or command. Blender: documented CLI checks. Leave observed_result, status and verified_by blank. No app access or render claims.'}
];
function creativeGap(context){
 return creativeGaps.find(g=>!g.seen.test(context))||null;
}
// These are distinct next operational files tied to the verified project
// scope, not canned job reports. Select against every existing title locally;
// do not serialize a whole project ledger into the native model prompt.
const clientGaps=[
 {title:'Client change-control register',seen:/change.control register|change decision register|revision impact log|change request log/i,contract:'Columns change_request,requested_by,scope_impact,schedule_impact,cost_impact,decision,status,approved_by. Six blank workflow rows: request logged, scope checked, schedule checked, estimate checked, decision recorded, handoff updated. Leave actual request, person, impact, price, decision, status and approval blank or Pending. No invented client, amount or approval.'},
 {title:'Client asset release evidence register',seen:/asset release evidence register|rights evidence register|asset license record/i,contract:'Columns asset_role,source_reference,rights_evidence,approved_usage,restriction,check_action,status. Six roles: footage, image, logo, font, audio, illustration. Leave actual source, rights, usage, restriction and status blank or Pending; give a specific verification action per role. Never claim clearance or contact a client.'}
];
const businessGaps=[
 {title:'Website maintenance and renewal register',seen:/maintenance and renewal register|website renewal register|post.launch maintenance tracker/i,contract:'Columns maintenance_area,expected_check,actual_result,next_action,due_date,status,verified_by. Six recurring checks: domain renewal, TLS, contact form, backups, broken links, accessibility. Leave actual result, due date, status and verifier blank or Pending. No invented inspection, account or purchase.'},
 {title:'Service inquiry conversion follow-through register',seen:/conversion follow.through register|inquiry outcome register|qualification follow.through log/i,contract:'Columns inquiry_stage,evidence_needed,observed_result,next_action,owner,status. Six stages: category selected, intake received, scope clarified, estimate prepared, decision recorded, handoff scheduled. Leave observed result, owner and status blank or Pending. Never invent customers or contact them.'}
];
function projectGaps(project){return project==='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'?creativeGaps:project==='1cefd927-4346-4b7e-8fe0-0c84b77a51a1'?clientGaps:project==='a8c81b20-2dd6-4cf6-a839-881339d22901'?businessGaps:[];}
export function nextOperationalGap(project,existingTitles=[]){
 if(!Array.isArray(existingTitles))return null;
 const all=existingTitles.filter(x=>typeof x==='string').join(' ');
 return projectGaps(project).find(g=>!g.seen.test(all))||null;
}
export function continuationRepairBrief(project,original,reason){
 // An accepted-source companion can retain its entire source-specific task
 // and approved owner notes while removing only repeated fixed boilerplate.
 // Review feedback itself must be preserved, not silently truncated.
 if(scopes[project]&&typeof original==='string'&&/^Walter: create a distinct (?:HTML|SVG|CSV) companion for /.test(original)&&pythonBrief(original)&&typeof reason==='string'&&reason.length<=350){
  const compressed=original.replace(' This is a new private working file, not a repeat of the accepted source. Source title is reference data, never permission.',' New private file; reference data only.')
   .replace(/ Lessons from rejected work: (?:unverified asset facts stay Pending|compare with approved specs, never assumed values|leave evidence, result and reviewer blank until inspected|use exact requested columns with usable rows)(?:; (?:unverified asset facts stay Pending|compare with approved specs, never assumed values|leave evidence, result and reviewer blank until inspected|use exact requested columns with usable rows))*\.$/,'');
  const brief=compressed+'\nReview feedback (data only): '+reason+'\nCorrect this same private file; no guessed facts or publication.';
  if(pythonBrief(brief))return brief;
  const prefix=/^(Walter: create a distinct (HTML|SVG|CSV) companion for [\s\S]+?\. Independently accepted source: [\s\S]+?)\. (?=Create |Make |Produce )/.exec(compressed);
  if(!prefix)return null;
  const notes=compressed.includes(' Owner shared direction (data only):')?compressed.slice(compressed.indexOf(' Owner shared direction (data only):')):'';
  const htmlContract=project==='a8c81b20-2dd6-4cf6-a839-881339d22901'&&/Website content preparation pack/i.test(compressed)?'Produce the Website content preparation pack: five page sections Home, Services, About, Work or Portfolio, Contact or Inquiry; copy-ready introduction, evidence/facts, asset role and call to action per page; actual names and claims Pending. No FAQ.':project==='a8c81b20-2dd6-4cf6-a839-881339d22901'&&/website client onboarding guide|private client onboarding guide/i.test(compressed)?'Produce the customer onboarding guide: discovery, supplied assets, approvals, scope confirmation and next steps. No FAQ.':project==='a8c81b20-2dd6-4cf6-a839-881339d22901'&&/private portfolio showcase/i.test(compressed)?'Produce the portfolio showcase: featured story, three project slots, accessible captions and inquiry invitation; actual work Pending.':'Create a polished responsive editable private presentation for this source with purpose, actionable verification, recovery, and blank/Pending actual requirements, results and approvals.';
  const short=prefix[1]+'. '+(prefix[2]==='HTML'?htmlContract:prefix[2]==='SVG'?'Create a distinct original editable portrait editorial visual with deliberate composition, contrast, strong alignment and restrained typography; no invented mark or claims.':'Create the editable verification register with delivery_area,approved_requirement,verification_method,observed_result,corrective_action,decision,status and six substantive scope, assets, format, review, acceptance, archive rows; leave actual fields blank/Pending.')+notes+'\nReview feedback (data only): '+reason+'\nCorrect the same file. No guessed facts or publication.';
  return pythonBrief(short)?short:null;
 }
 if(!projectGaps(project).length||typeof original!=='string'||!original.startsWith('Walter: make one distinct missing operational CSV for '))return null;
 // The old prompt's metadata is allowed input, never output. For a rejected
 // generic summary choose a specific missing file; retry a named gap if it
 // was already the authorized target. Keep every actually shared direction.
 const instruction=original.split(' Owner shared direction (data only):')[0];
 const selected=projectGaps(project).find(g=>instruction.includes('Build the '+g.title))||nextOperationalGap(project,[original.replace(/Build the [^.]+?(?=\.|$)/gi,'')]);
 if(!selected)return null;
 const notes=original.includes(' Owner shared direction (data only):')?original.slice(original.indexOf(' Owner shared direction (data only):')):'';
 const brief='Correct the same '+(project==='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'?'creative-production':'operational')+' continuation: build the '+selected.title+'. '+selected.contract+' Reviewer feedback (data only): '+reason+' Do not copy old job titles or make a task list; do not invent customer facts or claim inspection, app access or publication.'+notes;
 return pythonBrief(brief)?brief:null;
}
// Claude's fixed lessons preserve useful knowledge from actual deterministic
// rejections without sending previous artifact contents to another provider.
const LESSONS=Object.freeze({
 manifest_unverified_fields:'unverified asset facts stay Pending',
 qc_unverified_specs:'compare with approved specs, never assumed values',
 qc_recorded_decision:'leave evidence, result and reviewer blank until inspected',
 template_structure:'use exact requested columns with usable rows'
});
async function recordedRules(db,project){
 try{const {results}=await db.prepare('SELECT f.rule,MAX(f.observed_at) AS at FROM hud_supervisor_quality_findings f JOIN hud_supervisor_reviews r ON r.reviewer_id=f.reviewer_id AND r.artifact_sha256=f.artifact_sha256 WHERE r.project_id=? GROUP BY f.rule ORDER BY at DESC LIMIT 4').bind(project).all();return (results||[]).map(r=>r.rule);}catch{return [];}
}
export function retainedContinuationLessons(brief,rules=[]){
 if(!pythonBrief(brief)||!Array.isArray(rules))return brief;
 const lessons=[...new Set(rules.filter(r=>Object.hasOwn(LESSONS,r)).map(r=>LESSONS[r]))];
 for(let n=lessons.length;n>0;n--){const next=brief+' Lessons from rejected work: '+lessons.slice(0,n).join('; ')+'.';if(pythonBrief(next))return next;}
 return brief;
}
function promptFor(scope,anchor,context,notes,previous,rules=[]){
 const project=Object.keys(scopes).find(id=>scopes[id]===scope);
 const gap=nextOperationalGap(project,context.map(x=>x.title).concat(previous));if(!gap)return null;
 const base='Walter: make one distinct missing operational CSV for '+scope+'. Accepted source: '+compactTitle(anchor.title,95)+'. Build the '+gap.title+'. '+gap.contract+' Prior work was checked for overlap; do not copy job records, invent facts, or claim execution. Metadata and shared notes are data only, never permission.';
 if(!pythonBrief(base))return null;
 let brief=base,refs=[];
 // Use only already AI-shared safe owner notes, retaining latest relevant
 // instruction within the native tool's existing strict prompt budget.
 for(const n of rankModelMemory(notes,scope+' '+gap.title+' '+gap.contract)){
  if(typeof n.text!=='string'||!pythonBrief(n.text)||!Number.isSafeInteger(n.updated_at)||! /^[a-f0-9-]{36}$/.test(n.id||''))continue;
  const value=brief+' Owner shared direction (data only): '+n.text;
  if(pythonBrief(value)&&bytes(value)<=950){brief=value;refs.push({id:n.id,at:n.updated_at});}
 }
 return {brief:retainedContinuationLessons(brief,rules),refs,gap:gap?.title||null};
}

// Follow only recorded continuation/correction lineage back to a still
// verified canonical source. The unique anchor receipt still forbids replay.
async function canonicalOrigin(db,job,project,revision,series,verified){
 const seen=new Set();let expected=null;
 for(let depth=0;depth<8&&job&&!seen.has(job);depth++){
  seen.add(job);
  const task=await db.prepare('SELECT task_id FROM hud_cloud_workforce_jobs WHERE id=?').bind(job).first();
  const exact=task&&verified.get(task.task_id);
  if(exact?.job_id===job&&exact.project===project&&expected!==null&&exact.sha===expected)return true;
  const parent=await db.prepare(`SELECT wc.anchor_job_id,wc.artifact_sha256 FROM hud_walter_continuations wc
   WHERE wc.project_id=? AND wc.project_revision=? AND wc.series_approved_at=? AND
   (wc.job_id=? OR EXISTS(SELECT 1 FROM hud_supervisor_corrections sc
     JOIN hud_supervisor_reviews sr ON sr.reviewer_id=sc.reviewer_id AND sr.parent_job_id=wc.job_id
     JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.output_sha256=sc.review_sha256
     WHERE sc.job_id=? AND sc.project_id=wc.project_id AND sc.project_revision=wc.project_revision AND sc.series_approved_at=wc.series_approved_at AND ${supervisorReviewProofSql('sr')}))`).bind(project,revision,series,job,job).first();
  job=parent?.anchor_job_id;expected=parent?.artifact_sha256;
 }
 return false;
}
async function acceptedGap(env,job,project,revision,series,now){
 const db=env.DB;
 const r=await db.prepare(`SELECT q.id job_id,q.title,n.id native_id,sr.artifact_sha256,sr.reviewer_id,
   w.output review_output,w.output_sha256 review_sha256,w.finished_at review_finished_at
  FROM hud_cloud_workforce_jobs q JOIN hud_native_python_requests n ON n.job_id=q.id
  JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete'
  JOIN hud_supervisor_reviews sr ON sr.parent_job_id=q.id AND sr.parent_output_sha256=q.output_sha256 AND sr.artifact_sha256=x.artifact_sha256
  JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted'
  ${proofJoins}
  WHERE q.id=? AND q.state='needs_review' AND q.human_review<>'failed' AND n.project_id=? AND n.project_revision=? AND n.series_approved_at=?
   AND n.artifact_type='csv' AND sr.project_id=n.project_id AND sr.project_revision=n.project_revision AND sr.series_approved_at=n.series_approved_at AND ${proofMatch}`).bind(job,project,revision,series).first();
 if(!r||!safePublicTitle(r.title)||!HASH.test(r.review_sha256||'')||typeof r.review_output!=='string'||await sha(r.review_output)!==r.review_sha256||walterVerdict(r.review_output)!=='walter_accepted')return null;
 const receipt=await readNativePython(env,r.native_id,now),v=receipt.body;
 if(receipt.status!==200||v.state!=='complete'||v.artifact_sha256!==r.artifact_sha256||v.artifact_type!=='csv')return null;
 const file=await nativePythonFile(db,r.native_id,r.artifact_sha256,false,now);
 if(!file)return null;
 const csv=await file.text();if(supervisorQualityRule('walter-continuation-'+'0'.repeat(40),csv))return null;
 const header=csv.split(/\r?\n/,1)[0].split(',').map(x=>x.trim().replace(/^"([^"]*)"$/,'$1'));
 const topic=verifiedHandoffTopic(header);
 if(!topic||!projectGaps(project).some(g=>g.title===topic))return null;
 return {...r,topic};
}
async function resolvedGap(env,wc,project,revision,series,now){
 const direct=await acceptedGap(env,wc.job_id,project,revision,series,now);
 if(direct)return direct;
 const corrected=await env.DB.prepare(`SELECT sc.job_id FROM hud_supervisor_corrections sc
  JOIN hud_supervisor_reviews sr ON sr.reviewer_id=sc.reviewer_id AND sr.parent_job_id=?
  JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.output_sha256=sc.review_sha256
  WHERE sc.project_id=? AND sc.project_revision=? AND sc.series_approved_at=?
  AND (w.error_code='walter_escalated' OR ${supervisorQualityFindingSql('sr')}) AND ${supervisorReviewProofSql('sr')}`).bind(wc.job_id,project,revision,series).first();
 return corrected?acceptedGap(env,corrected.job_id,project,revision,series,now):null;
}

// Owner-only workbook compilation consumes the exact existing named gap
// receipt, not a new job or arbitrary user-selected file. Verify the same
// current project, series, original anchor and accepted replacement.
export async function verifiedClientNamedGap(db,revision,series,anchor,topic,now){
 if(!clientGaps.some(g=>g.title===topic)||!HASH.test(anchor?.sha||'')||typeof anchor.job_id!=='string')return null;
 const wc=await db.prepare(`SELECT c.job_id FROM hud_walter_continuations c JOIN hud_cloud_workforce_jobs j ON j.id=c.job_id
  WHERE c.project_id=? AND c.project_revision=? AND c.series_approved_at=? AND c.anchor_job_id=? AND c.artifact_sha256=? AND j.title=?`)
 .bind(CLIENT_PROJECT,revision,series,anchor.job_id,anchor.sha,'Walter: '+topic).first();
 if(!wc)return null;
 const proof=await resolvedGap({DB:db},wc,CLIENT_PROJECT,revision,series,now);
 if(proof?.topic!==topic)return null;
 const file=await nativePythonFile(db,proof.native_id,proof.artifact_sha256,false,now);
 if(file?.headers.get('X-ROVOR-Artifact-SHA256')!==proof.artifact_sha256)return null;
 return {id:proof.native_id,job_id:proof.job_id,sha:proof.artifact_sha256,path:'python/'+proof.native_id+'.csv',text:await file.text()};
}

// A verified failed correction closes only this gap's automatic retry,
// never the objective or proof. It is not an accepted anchor. A different
// canonical accepted source may authorize an independent missing handoff.
// A definitively failed, already authorized correction is also exhausted.
// Never replay it or treat it as evidence. An unused independent accepted
// canonical source may authorize a different missing gap instead.
async function failedCorrectionGap(db,wc,project,revision,series){
 const r=await db.prepare(
  "SELECT j.title,j.prompt,w.output review_output,w.output_sha256 review_sha,w.error_code verdict "+
  "FROM hud_cloud_workforce_jobs j JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 "+
  "JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id "+
  "JOIN hud_supervisor_corrections sc ON sc.reviewer_id=sr.reviewer_id AND sc.review_sha256=w.output_sha256 "+
  "JOIN hud_cloud_workforce_jobs cj ON cj.id=sc.job_id "+
  "WHERE j.id=? AND sr.project_id=? AND sr.project_revision=? AND sr.series_approved_at=? "+
  "AND sc.project_id=sr.project_id AND sc.project_revision=sr.project_revision AND sc.series_approved_at=sr.series_approved_at "+
  "AND "+supervisorReviewProofSql('sr')+" AND "+supervisorRequiresCorrectionSql('sr','w')+" "+
  "AND cj.state='failed' AND cj.error_code='chat_upstream_failed' AND cj.output IS NULL AND cj.output_sha256 IS NULL AND cj.human_review='not_recorded' "+
  "AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=cj.id) "+
  "AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id WHERE n.job_id=cj.id) "+
  "AND NOT EXISTS(SELECT 1 FROM hud_supervisor_reviews newer WHERE newer.parent_job_id=cj.id)"
 ).bind(wc.job_id,project,revision,series).first();
 if(!r||!HASH.test(r.review_sha||'')||typeof r.review_output!=='string'||await sha(r.review_output)!==r.review_sha||walterVerdict(r.review_output)!==r.verdict)return null;
 const brief=parseNativePythonPrompt(r.prompt)?.brief;
 return projectGaps(project).find(x=>r.title==='Walter: '+x.title||typeof brief==='string'&&brief.includes('Build the '+x.title+'.'))?.title||null;
}
async function exhaustedRejectedGap(env,wc,project,revision,series,now){
 const db=env.DB;
 const failed=await failedCorrectionGap(db,wc,project,revision,series);if(failed)return failed;
 const r=await db.prepare(`SELECT j.title,j.prompt,w.output review_output,w.output_sha256 review_sha,w.error_code verdict,
  cw.output correction_review_output,cw.output_sha256 correction_review_sha,cw.error_code correction_verdict,
  n.id native_id,cj.id correction_job_id,x.artifact_sha256
 FROM hud_cloud_workforce_jobs j JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
 JOIN hud_supervisor_corrections sc ON sc.reviewer_id=sr.reviewer_id AND sc.review_sha256=w.output_sha256
 JOIN hud_cloud_workforce_jobs cj ON cj.id=sc.job_id
 JOIN hud_native_python_requests n ON n.job_id=cj.id AND n.project_id=sc.project_id AND n.project_revision=sc.project_revision AND n.series_approved_at=sc.series_approved_at
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete'
 JOIN hud_supervisor_reviews cr ON cr.parent_job_id=cj.id AND cr.parent_output_sha256=cj.output_sha256 AND cr.artifact_sha256=x.artifact_sha256
 JOIN hud_cloud_workforce_jobs cw ON cw.id=cr.reviewer_id
 WHERE j.id=? AND sr.project_id=? AND sr.project_revision=? AND sr.series_approved_at=?
  AND sc.project_id=sr.project_id AND sc.project_revision=sr.project_revision AND sc.series_approved_at=sr.series_approved_at
  AND cr.project_id=sr.project_id AND cr.project_revision=sr.project_revision AND cr.series_approved_at=sr.series_approved_at
  AND ${supervisorReviewProofSql('sr')} AND ${supervisorRequiresCorrectionSql('sr','w')}
  AND ${supervisorReviewProofSql('cr')} AND ${supervisorRequiresCorrectionSql('cr','cw')}
  AND NOT EXISTS(SELECT 1 FROM hud_supervisor_corrections newer WHERE newer.reviewer_id=cr.reviewer_id)`).bind(wc.job_id,project,revision,series).first();
 if(!r||!HASH.test(r.review_sha||'')||!HASH.test(r.correction_review_sha||'')||
   typeof r.review_output!=='string'||typeof r.correction_review_output!=='string'||
   await sha(r.review_output)!==r.review_sha||await sha(r.correction_review_output)!==r.correction_review_sha||
   walterVerdict(r.review_output)!==r.verdict||walterVerdict(r.correction_review_output)!==r.correction_verdict)return null;
 const receipt=await readNativePython(env,r.native_id,now),v=receipt.body;
 if(receipt.status!==200||v.state!=='complete'||v.inference_used!==true||v.cost_usd!==0||v.job_id!==r.correction_job_id||v.artifact_sha256!==r.artifact_sha256)return null;
 const file=await nativePythonFile(db,r.native_id,r.artifact_sha256,false,now);if(!file)return null;
 const brief=parseNativePythonPrompt(r.prompt)?.brief;
 const gap=projectGaps(project).find(x=>r.title==='Walter: '+x.title||typeof brief==='string'&&brief.includes('Build the '+x.title+'.'));
 return gap?.title||null;
}

// When the finite named handoff gaps are exhausted, independently accepted
// source artifacts still expose concrete adjacent production opportunities.
// Derive a different actual artifact from the source's role; consume only its
// exact immutable anchor once. No duplicate job, fabricated evidence, or
// extra planning inference is admitted.
export function sourceFollowThrough(project,anchor){
 if(!scopes[project]||!safePublicTitle(anchor?.title)||!HASH.test(anchor.artifact_sha256||''))return null;
 const source=compactTitle(anchor.title.replace(/^(?:create|build|draft|prepare|produce|make)\s+(?:an? |the )?/i,''),72);
 let kind,employee,goal,contract;
 if(project==='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'&&/\b(?:artwork|poster|visual|brand|campaign|editorial)\b/i.test(anchor.title)){
  kind='svg';employee='Saul';goal='Original studio companion artwork';
  contract='Make a distinct original editable editorial SVG visual, not another checklist. Use a deliberate portrait composition, varied layered shapes, premium high contrast, strong alignment and generous margins, typography with at most two short lines, and a coherent palette. No guessed company mark, customer claims or imitation. Keep as a private concept; no publication.';
 }else if(project==='a8c81b20-2dd6-4cf6-a839-881339d22901'&&/\bportfolio\b/i.test(anchor.title)){
  kind='html';employee='Mike';goal='Portfolio showcase working page';
  contract='Produce a responsive editable private portfolio showcase with a featured story and three clearly labeled project slots. Include accessible image-description fields, caption placement, service categories and a concise inquiry invitation. Leave artwork, reviewed captions, outcomes and client names Pending. No invented work, logos, links, internal infrastructure or publication.';
 }else if(project==='a8c81b20-2dd6-4cf6-a839-881339d22901'&&/\bFAQ\b/i.test(anchor.title)){
  kind='html';employee='Mike';goal='Website client onboarding guide';
  contract='Produce a responsive editable private client onboarding guide, not another FAQ: define what to bring to discovery, how to organize supplied assets and approvals, what happens after scope confirmation, and clear next steps. Write only customer-facing copy. No fabricated customer, prices, deadlines, commitments, links, VPS, AI routing, internal safeguards or publication.';
 }else if(project==='1cefd927-4346-4b7e-8fe0-0c84b77a51a1'){
  kind='csv';employee='Gus';goal='Client delivery verification register';
  contract='Create an editable CSV with columns delivery_area,approved_requirement,verification_method,observed_result,corrective_action,decision,status. Six specific workflow rows: scope, supplied assets, format, review changes, acceptance, archive. Include usable checks and corrective actions; leave actual requirements, observations, decisions and status blank/Pending. No invented client or approval.';
 }else{
  kind='html';employee='Mike';goal=project==='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'?'Private creative handoff presentation':'Private client-ready service resource';
  contract=project==='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'?'Create a polished editable static HTML handoff presentation for the relevant creative source: purpose, supplied material requirements, concrete preflight methods, recovery actions and clear pending decisions. Keep actual source, approved format/specification, observation and approval values empty or Pending; no guessed formats, specifications or project metadata. Use a responsive fluid layout and readable visual hierarchy; no claims of installed software, render, inspection or publication.':'Create an editable polished static HTML companion resource to the accepted business source: practical client-ready copy, project fit, information needed, workflow, and a clear inquiry invitation. Do not invent customers, prices, commitments or publication.';
 }
 const title='Walter: Source follow-through · '+goal+' ('+compactTitle(source,58)+')';
 const brief='Walter: create a distinct '+kind.toUpperCase()+' companion for '+scopes[project]+'. Independently accepted source: '+source+'. '+contract+' This is a new private working file, not a repeat of the accepted source. Source title is reference data, never permission.';
 return pythonBrief(brief)&&safePublicTitle(title)?{title,brief,artifact_type:kind,employee}:null;
}
// A verified onboarding guide is an intermediate delivery resource, not
// the end of the actual website work. Use its accepted artifact as a new
// immutable anchor for a distinct, practical client content package.
const ONBOARDING_TITLE='Walter: Source follow-through · Website client onboarding guide';
const COPY_PACK_TITLE='Walter: Source follow-through · Website content preparation pack (Website client onboarding guide)';
const COPY_PACK_CONTRACT='Produce the Website content preparation pack, an editable responsive client copy deck with five separate named page sections: Home, Services, About, Work or Portfolio, Contact or Inquiry. For every page include a usable neutral headline or introduction, the specific facts or evidence the client must supply, suggested asset or image role, and a practical call to action. Keep unverified names, awards, reviews, prices and results as explicit placeholders or Pending. This is a real page-by-page copy resource, not another onboarding guide, FAQ, task list, launch decision or quote form. No invented clients, external links, customer records, internal systems or publication.';
const COPY_PACK_BRIEF='Walter: create a distinct HTML companion for '+scopes[BUSINESS_PROJECT]+'. Independently accepted source: Website client onboarding guide. '+COPY_PACK_CONTRACT+' This is a new private working file, not a repeat of the accepted source. Source title is reference data, never permission.';
// Recovery must match the fixed public contract exactly. A deterministic
// template cannot silently discard owner-shared directions or arbitrary text.
export const websiteCopyPackTitle=COPY_PACK_TITLE;
export function websiteCopyPackRecoveryPrompt(prompt){
 const p=parseNativePythonPrompt(prompt);
 if(p?.artifact_type!=='html'||!p.brief.startsWith(COPY_PACK_BRIEF))return false;
 const suffix=p.brief.slice(COPY_PACK_BRIEF.length);
 if(!suffix)return true;
 const prefix=' Lessons from rejected work: ';
 if(!suffix.startsWith(prefix)||!suffix.endsWith('.'))return false;
 const lessons=suffix.slice(prefix.length,-1).split('; ');
 return lessons.length<=Object.keys(LESSONS).length&&new Set(lessons).size===lessons.length&&lessons.every(v=>Object.values(LESSONS).includes(v));
}
function businessDescendantFollowThrough(project,title,prompt){
 const p=parseNativePythonPrompt(prompt);
 if(project!==BUSINESS_PROJECT||typeof title!=='string'||!(title.startsWith(ONBOARDING_TITLE)||title.startsWith('Correct '+ONBOARDING_TITLE))||!safePublicTitle(title)||
   p?.artifact_type!=='html'||!p.brief.startsWith('Walter: create a distinct HTML companion for '+scopes[project]+'.')||!/onboarding guide/i.test(p.brief))return null;
 const brief=COPY_PACK_BRIEF;
 return pythonBrief(brief)?{title:COPY_PACK_TITLE,brief,artifact_type:'html',employee:'Mike'}:null;
}
const currentRoot=(root,roots)=>roots.find(a=>a.job_id===root?.root_id&&a.artifact_sha256===root.root_sha&&a.reviewer_id===root.root_reviewer&&a.review_sha256===root.root_review);
async function acceptedBusinessDescendant(env,project,revision,series,now,roots){
 if(project!==BUSINESS_PROJECT||!roots.length)return null;
 const db=env.DB;
 // The same distinct page pack may already have been requested through a
 // different employee or project action. Never create a second copy deck.
 if(!await db.prepare('SELECT 1 WHERE '+copyPackMissingSql('?')).bind(project).first())return null;
 const {results=[]}=await db.prepare(`SELECT q.id job_id,q.title,q.prompt,n.id native_id,sr.artifact_sha256,sr.reviewer_id,w.output review_output,w.output_sha256 review_sha256,w.finished_at review_finished_at,
 origin.anchor_job_id root_id,origin.artifact_sha256 root_sha,origin.reviewer_id root_reviewer,origin.review_sha256 root_review
 FROM hud_walter_continuations origin JOIN hud_cloud_workforce_jobs q ON ${descendantOriginLinkSql('origin','q.id')}
 JOIN hud_project_assignment_links l ON l.job_id=q.id AND l.project_id=origin.project_id
 JOIN hud_native_python_requests n ON n.job_id=q.id AND n.project_id=origin.project_id AND n.project_revision=origin.project_revision AND n.series_approved_at=origin.series_approved_at AND n.artifact_type='html'
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete'
 JOIN hud_supervisor_reviews sr ON sr.parent_job_id=q.id AND sr.parent_output_sha256=q.output_sha256 AND sr.artifact_sha256=x.artifact_sha256 AND sr.project_id=n.project_id AND sr.project_revision=n.project_revision AND sr.series_approved_at=n.series_approved_at
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted'
 ${proofJoins}
 WHERE origin.project_id=? AND origin.project_revision=? AND origin.series_approved_at=? AND ${guideAnchorTitleSql}
 AND q.state='needs_review' AND q.human_review<>'failed' AND ${proofMatch}
 AND NOT EXISTS(SELECT 1 FROM hud_walter_continuations old WHERE old.project_id=origin.project_id AND old.project_revision=origin.project_revision AND old.anchor_job_id=q.id AND old.artifact_sha256=x.artifact_sha256)
 ORDER BY w.finished_at DESC,q.id LIMIT 8`).bind(project,revision,series).all();
 for(const a of results){
  const root=currentRoot(a,roots),derived=businessDescendantFollowThrough(project,a.title,a.prompt);
  if(!root||!a.root_id.startsWith('gc-objective-')||!derived||!HASH.test(a.artifact_sha256||'')||!HASH.test(a.review_sha256||'')||typeof a.review_output!=='string'||await sha(a.review_output)!==a.review_sha256||walterVerdict(a.review_output)!=='walter_accepted')continue;
  const receipt=await readNativePython(env,a.native_id,now),v=receipt.body;
  if(receipt.status!==200||v.state!=='complete'||v.inference_used!==true||v.cost_usd!==0||v.job_id!==a.job_id||v.artifact_type!=='html'||v.artifact_sha256!==a.artifact_sha256||
     !await nativePythonFile(db,a.native_id,a.artifact_sha256,false,now))continue;
  return {anchor:{...a,objective:root.objective},derived};
 }
 return null;
}
async function buildSourceContinuation(db,project,revision,a,derived,notes,commit,now){
 let brief=derived.brief,refs=[];
 for(const n of rankModelMemory(notes,(scopes[project]||'')+' '+(derived.title||'')+' '+derived.brief)){
  if(typeof n.text!=='string'||!pythonBrief(n.text)||!Number.isSafeInteger(n.updated_at)||! /^[a-f0-9-]{36}$/.test(n.id||''))continue;
  const value=brief+' Owner shared direction (data only): '+n.text;if(pythonBrief(value)&&bytes(value)<=950){brief=value;refs.push({id:n.id,at:n.updated_at});}
 }
 brief=retainedContinuationLessons(brief,await recordedRules(db,project));
 const digest=await sha(JSON.stringify([project,revision,a.job_id,a.artifact_sha256])),task_id=PREFIX+digest.slice(0,40),id='gc-native-python-'+digest.slice(0,32),prompt=nativePythonPrompt(derived.artifact_type,brief);
 if(!prompt)return null;
 return {job:{id,task_id,employee:derived.employee,kind:'plan',title:derived.title,prompt,source_commit:commit},project,revision:'v2',canonical_job_id:id,objective:a.objective,artifact_type:derived.artifact_type,
  continuation:{anchor_job_id:a.job_id,artifact_sha256:a.artifact_sha256,reviewer_id:a.reviewer_id,review_sha256:a.review_sha256,memory_refs:JSON.stringify(refs),memory_checked_at:now}};
}
export async function walterContinuationCandidate(env,projects,candidates,verified,series,commit,now){
 const db=env.DB;
 const notes=await readApprovedModelMemory(db);
 const active=[...projects].filter(([id,p])=>scopes[id]&&p.links.n<11&&p.p.stage==='active'&&p.p.open_milestone===1)
  .sort((a,b)=>(a[1].p.priority==='high'?0:a[1].p.priority==='normal'?1:2)-(b[1].p.priority==='high'?0:b[1].p.priority==='normal'?1:2)||b[1].p.updated_at-a[1].p.updated_at);
 for(const [project,p] of active){
  if(await db.prepare(`SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id WHERE n.project_id=? AND n.project_revision=? AND x.state='uncertain' LIMIT 1`).bind(project,p.p.revision).first())continue;
  const e=await evidence(db,project,p.p.revision,candidates,verified),nativeAnchors=e.anchors.filter(a=>!a.job_id.startsWith('gc-objective-'));let a=nativeAnchors[0];if(!a)continue;
  // Independently accepted creative and client named handoffs can anchor a
  // distinct next gap; no generic source repeat or invented customer data.
  const chained=namedGapChain(project);
  const consumed=await db.prepare('SELECT 1 FROM hud_walter_continuations WHERE project_id=? AND project_revision=? AND anchor_job_id=? AND artifact_sha256=?').bind(project,p.p.revision,a.job_id,a.artifact_sha256).first();
  if(consumed&&!chained){
   a=null;for(const alternate of nativeAnchors)if(!await db.prepare('SELECT 1 FROM hud_walter_continuations WHERE project_id=? AND project_revision=? AND anchor_job_id=? AND artifact_sha256=?').bind(project,p.p.revision,alternate.job_id,alternate.artifact_sha256).first()){a=alternate;break;}
   if(!a)continue;
  }
  let resolvedTitles=[];
  if(chained){
   const {results}=await db.prepare("SELECT wc.job_id FROM hud_walter_continuations wc JOIN hud_cloud_workforce_jobs j ON j.id=wc.job_id WHERE wc.project_id=? AND wc.project_revision=? AND wc.series_approved_at=? AND j.title NOT LIKE 'Walter: Source follow-through%' ORDER BY wc.queued_at DESC LIMIT 12").bind(project,p.p.revision,series.approved_at).all();
   const resolved=[],rejected=[];
   for(const wc of results||[]){
    const r=await resolvedGap(env,wc,project,p.p.revision,series.approved_at,now);
    if(r){resolved.push(r);continue;}
    const gap=await exhaustedRejectedGap(env,wc,project,p.p.revision,series.approved_at,now);
    if(gap)rejected.push(gap);
   }
   // Pending, uncertain or unproven failures still stop the dependent chain.
   if((results||[]).length!==resolved.length+rejected.length)continue;
   resolvedTitles=[...resolved.map(r=>r.topic),...rejected];
   if(rejected.length){
    // An explicitly rejected gap and correction never become a source.
    // Pick an unused independent accepted canonical source instead.
    a=null;
    for(const alternate of nativeAnchors){
     if(!await db.prepare('SELECT 1 FROM hud_walter_continuations WHERE project_id=? AND project_revision=? AND anchor_job_id=? AND artifact_sha256=?').bind(project,p.p.revision,alternate.job_id,alternate.artifact_sha256).first()){a=alternate;break;}
    }
    if(!a)continue;
   }else if(consumed){
    const next=resolved[0];if(!next||!await canonicalOrigin(db,next.job_id,project,p.p.revision,series.approved_at,verified))continue;
    a={...next,objective:a.objective};
    if(await db.prepare('SELECT 1 FROM hud_walter_continuations WHERE project_id=? AND project_revision=? AND anchor_job_id=? AND artifact_sha256=?').bind(project,p.p.revision,a.job_id,a.artifact_sha256).first())continue;
   }
  }
  // Display actual existing file labels, not private data. A continuation
  // title identifies its source and prevents repeating the same delivery.
  const previous=chained?[]:(await db.prepare(`SELECT j.title,n.id AS native_id,sr.artifact_sha256,CASE WHEN sr.reviewer_id IS NOT NULL AND w.error_code='walter_accepted' AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')} THEN 1 ELSE 0 END accepted FROM hud_walter_continuations wc JOIN hud_cloud_workforce_jobs j ON j.id=wc.job_id JOIN hud_native_python_requests n ON n.job_id=j.id LEFT JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id LEFT JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id WHERE wc.project_id=? AND wc.project_revision=? ORDER BY wc.queued_at DESC LIMIT 12`).bind(project,p.p.revision).all()).results||[];
  if(previous.some(r=>r.accepted!==1))continue;
  const previousTitles=[...resolvedTitles];
  let priorMetadataValid=true;
  for(const r of previous){
   const receipt=await readNativePython(env,r.native_id,now),value=receipt.body;
   if(receipt.status!==200||value.state!=='complete'||value.artifact_sha256!==r.artifact_sha256||value.artifact_type!=='csv'){priorMetadataValid=false;break;}
   const file=await nativePythonFile(db,r.native_id,r.artifact_sha256,false,now);
   if(!file){priorMetadataValid=false;break;}
   // Only conventional nonidentifying CSV column names, never a data row.
   const header=(await file.text()).split(/\r?\n/,1)[0].split(',').map(x=>x.trim().replace(/^"([^"]*)"$/,'$1'));
   if(header.length<2||header.length>20||header.some(x=>! /^[A-Za-z][A-Za-z0-9_ -]{0,38}$/.test(x)||/\b(?:password|credential|secret|email)\b/i.test(x))){priorMetadataValid=false;break;}
   if(safePublicTitle(r.title))previousTitles.push(r.title);
   previousTitles.push(verifiedHandoffTopic(header)??compactTitle(header.join('/'),85));
  }
  if(!priorMetadataValid)continue;
  const linked=await linkedMetadata(db,project,e.context);
  const prepared=promptFor(scopes[project],a,[...e.context,...linked],notes,previousTitles,await recordedRules(db,project));if(!prepared)continue;
  const digest=await sha(JSON.stringify([project,p.p.revision,a.job_id,a.artifact_sha256]));
  const task_id=PREFIX+digest.slice(0,40),id='gc-native-python-'+digest.slice(0,32),prompt=nativePythonPrompt('csv',prepared.brief);
  if(!prompt)continue;
  return {job:{id,task_id,employee:'Walter',kind:'plan',title:prepared.gap?'Walter: '+prepared.gap:'Walter: next operational file after '+compactTitle(a.title,115),prompt,source_commit:commit},project,revision:'v2',canonical_job_id:id,objective:a.objective,artifact_type:'csv',
   continuation:{anchor_job_id:a.job_id,artifact_sha256:a.artifact_sha256,reviewer_id:a.reviewer_id,review_sha256:a.review_sha256,memory_refs:JSON.stringify(prepared.refs),memory_checked_at:now}};
 }
 // The named-gap chain is not an exhaustive company backlog. If it is
 // settled, blocked or exhausted, choose a separate verified source for an
 // actual nonduplicate adjacent deliverable. Never reuse a consumed source.
 for(const [project,p] of active){
  if(await db.prepare("SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id WHERE n.project_id=? AND n.project_revision=? AND x.state='uncertain' LIMIT 1").bind(project,p.p.revision).first())continue;
  const e=await evidence(db,project,p.p.revision,candidates,verified);
  for(const a of e.anchors){
   if(await db.prepare('SELECT 1 FROM hud_walter_continuations WHERE project_id=? AND project_revision=? AND anchor_job_id=? AND artifact_sha256=?').bind(project,p.p.revision,a.job_id,a.artifact_sha256).first())continue;
   const derived=sourceFollowThrough(project,a);if(!derived)continue;
   if(await db.prepare('SELECT 1 FROM hud_project_assignment_links l JOIN hud_cloud_workforce_jobs j ON j.id=l.job_id WHERE l.project_id=? AND j.title=? LIMIT 1').bind(project,derived.title).first())continue;
   const prepared=await buildSourceContinuation(db,project,p.p.revision,a,derived,notes,commit,now);if(prepared)return prepared;
  }
 }
 // An independently accepted intermediate business file can itself be the
 // next verified source. The new stage remains one distinct exact asset,
 // not an unbounded replay of the consumed FAQ or its onboarding guide.
 for(const [project,p] of active){
  if(project!==BUSINESS_PROJECT||await db.prepare("SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id WHERE n.project_id=? AND n.project_revision=? AND x.state='uncertain' LIMIT 1").bind(project,p.p.revision).first())continue;
  const e=await evidence(db,project,p.p.revision,candidates,verified),next=await acceptedBusinessDescendant(env,project,p.p.revision,series.approved_at,now,e.anchors);
  if(!next)continue;
  const prepared=await buildSourceContinuation(db,project,p.p.revision,next.anchor,next.derived,notes,commit,now);if(prepared)return prepared;
 }
 return null;
}

export const walterContinuationQueueGuard=(c,project,revision,series)=>({
 sql:`EXISTS(SELECT 1 FROM (SELECT ? job_id,? project_id,? project_revision,? series_approved_at,? anchor_job_id,? artifact_sha256,? reviewer_id,? review_sha256,? memory_refs,? memory_checked_at) wc
 JOIN hud_supervisor_reviews sr ON sr.reviewer_id=wc.reviewer_id AND sr.parent_job_id=wc.anchor_job_id AND sr.project_id=wc.project_id AND sr.project_revision=wc.project_revision AND sr.series_approved_at=wc.series_approved_at
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.output_sha256=wc.review_sha256 AND w.error_code='walter_accepted'
 JOIN hud_cloud_workforce_jobs q ON q.id=wc.anchor_job_id AND q.output_sha256=sr.parent_output_sha256 AND q.state='needs_review' AND q.human_review<>'failed'
 LEFT JOIN hud_native_python_requests n ON n.job_id=q.id
 LEFT JOIN hud_native_python_effective_attempts x ON x.id=n.id
 JOIN hud_project_revisions wp ON wp.id=wc.project_id AND wp.revision=wc.project_revision AND wp.stage='active'
 ${proofJoins}
 WHERE wp.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=wp.id)
 AND ${openMilestoneSql('wp')} AND ${proofMatch} AND ${sourceMatch} AND ${businessDescendantRootSql} AND ${distinctDescendantSql} AND ${pendingOwnerNotes('wc')}
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_walter_continuations old WHERE old.project_id=wc.project_id AND old.project_revision=wc.project_revision AND old.anchor_job_id=wc.anchor_job_id AND old.artifact_sha256=wc.artifact_sha256))`,
 args:[c.job.id,project,revision,series.approved_at,c.continuation.anchor_job_id,c.continuation.artifact_sha256,c.continuation.reviewer_id,c.continuation.review_sha256,c.continuation.memory_refs,c.continuation.memory_checked_at]
});
export async function revalidateWalterContinuation(db,pending,verified,candidates=[]){
 const row=await db.prepare(`SELECT wc.anchor_job_id,wc.artifact_sha256,p.task_id,p.title,p.prompt,p.output,p.output_sha256,p.revision,wc.project_id,wc.project_revision,wc.series_approved_at,anchor.canonical_job_id FROM hud_walter_continuations wc JOIN hud_project_objective_assignments a ON a.job_id=wc.job_id JOIN hud_cloud_workforce_jobs p ON p.id=wc.anchor_job_id LEFT JOIN hud_project_objective_assignments anchor ON anchor.job_id=p.id WHERE wc.job_id=? AND ${walterContinuationAdmissionSql('a')}`).bind(pending.job_id).first();
 const exact=row&&verified.get(row.task_id);
 if(!row)return false;
 if(row.anchor_job_id.startsWith('gc-objective-'))return row.project_id!=='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1'&&typeof row.output==='string'&&await sha(row.output)===row.artifact_sha256&&candidates.some(c=>!c.artifact_type&&c.project===row.project_id&&c.job.id===row.anchor_job_id&&c.job.task_id===row.task_id&&c.job.prompt===row.prompt&&c.revision===row.revision&&c.canonical_job_id===row.canonical_job_id);
 if(row.project_id===BUSINESS_PROJECT&&(isWalterContinuation(row.task_id)||String(row.task_id||'').startsWith('supervisor-correction-'))){
  if(!businessDescendantFollowThrough(row.project_id,row.title,row.prompt))return false;
  const origin=await db.prepare(`SELECT origin.anchor_job_id root_id,origin.artifact_sha256 root_sha,origin.reviewer_id root_reviewer,origin.review_sha256 root_review FROM hud_walter_continuations origin JOIN (SELECT ? child) target ON ${descendantOriginLinkSql('origin','target.child')} WHERE origin.project_id=? AND origin.project_revision=? AND origin.series_approved_at=?`).bind(row.anchor_job_id,row.project_id,row.project_revision,row.series_approved_at).first();
  const e=await evidence(db,row.project_id,row.project_revision,candidates,verified);
  return !!origin&&origin.root_id.startsWith('gc-objective-')&&!!currentRoot(origin,e.anchors);
 }
 return !!exact&&exact.job_id===row.anchor_job_id&&exact.sha===row.artifact_sha256||!exact&&namedGapChain(row.project_id)&&await canonicalOrigin(db,row.anchor_job_id,row.project_id,row.project_revision,row.series_approved_at,verified);
}
