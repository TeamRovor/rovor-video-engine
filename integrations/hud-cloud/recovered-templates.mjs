import {artifactDownloadName} from './native-python-tools.mjs';
import {maintainFailedArtifactRecovery,failedArtifactRecoveryFile,projectFailedArtifactRecoveries} from './failed-artifact-recovery.mjs';
import {bootstrapMode} from './hosted-bootstrap.mjs';
import {nativePythonPrompt,PYTHON_IMAGE} from './native-python-tools.mjs';
import {ownerArtifactRejectedSql} from './supervisor-policy.mjs';
import {recoveredTemplate,RECOVERABLE_TASKS,RECOVERY_RECIPE_VERSION} from './recovered-template-recipes.mjs';
// Exact public canonical task v2 briefs. The original admitted job must
// match its immutable public source, not a private prompt or fuzzy title.
const PROMPTS=Object.freeze({
 "rovor-video-asset-manifest-20261228": "Create a reusable editable video production asset and delivery manifest CSV for ROVOR Digital. Output useful columns for asset ID, asset role, filename, format, aspect ratio, duration, rights status, version, delivery location and notes. Include clearly labeled blank template rows for source footage, audio, brand artwork, caption file, master video export, and social cut; use Pending or empty cells for unverified fields. No actual customer data, links, commitments, prices, or publication. The result must be a usable spreadsheet-readable CSV, not a checklist of instructions or a Markdown explanation.",
 "rovor-video-export-qc-20261228": "Create a directly usable video export quality-control worksheet CSV for ROVOR Digital. Columns: check_id, asset_id, category, inspection, evidence, result, notes, reviewer. Include concise concrete checks for correct aspect ratio and frame size, frame rate, duration, master codec and version, audio peaks and intelligibility, captions spelling and sync, title-safe layout, branding consistency, source rights confirmation, final playback, and delivery filename. Leave evidence, result and reviewer blank for real inspection. Do not claim a review or customer acceptance occurred. No real client details, links, prices, or publication. Return an editable spreadsheet-readable CSV, not instructions.",
 "rovor-composite-roundtrip-20261228": "Make the editable CSV for future Blender and Moho registration chart import and export tests. Columns application,check,expected_reference,measurement_method,observed,result,evidence. For each application give distinct rows for canvas aspect 1920 by 1080, center cross at 960 by 540, 100 unit square proportions, corner orientation, concentric circle distortion and 5 and 10 percent insets. Describe how to measure each at native resolution. The reference is the planned test design. Require comparing the source chart first. Leave observed, result and evidence blank. Do not assert that any application ran."
});
const ID=/^[a-f0-9]{32}$/,SHA=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/;
const enc=new TextEncoder(),hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
// Only an actual exhausted, independently rejected canonical artifact and its
// exact correction can trigger this separate deterministic recovery receipt.
// The failed upstream correction has no output or usage and is not replayed.
const candidate=`SELECT oa.task_id,oa.task_revision,oa.project_id,oa.project_revision,oa.series_approved_at,j.id AS parent_job_id,
 x.artifact_sha256 AS rejected_sha256,sr.reviewer_id,sc.job_id AS correction_job_id
 FROM hud_project_objective_assignments oa
 JOIN hud_cloud_workforce_jobs j ON j.id=oa.job_id AND j.task_id=oa.task_id AND j.revision=oa.task_revision AND j.source_commit=oa.source_commit
 JOIN hud_project_assignment_links l ON l.project_id=oa.project_id AND l.job_id=j.id
 JOIN hud_project_revisions p ON p.id=oa.project_id AND p.revision=oa.project_revision AND p.stage='active'
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=oa.series_approved_at
 JOIN hud_native_python_requests n ON n.job_id=j.id AND n.project_id=oa.project_id AND n.project_revision=oa.project_revision AND n.series_approved_at=oa.series_approved_at AND n.artifact_type='csv'
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete' AND x.image='${PYTHON_IMAGE}'
 JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256 AND sr.project_id=oa.project_id AND sr.project_revision=oa.project_revision AND sr.series_approved_at=oa.series_approved_at
 JOIN hud_supervisor_corrections sc ON sc.reviewer_id=sr.reviewer_id AND sc.project_id=oa.project_id AND sc.project_revision=oa.project_revision AND sc.series_approved_at=oa.series_approved_at
 JOIN hud_cloud_workforce_jobs reviewer ON reviewer.id=sr.reviewer_id AND reviewer.output_sha256=sc.review_sha256
 JOIN hud_cloud_workforce_jobs cj ON cj.id=sc.job_id AND cj.human_review<>'failed'
 LEFT JOIN hud_native_python_requests cn ON cn.job_id=cj.id AND cn.project_id=oa.project_id AND cn.project_revision=oa.project_revision AND cn.series_approved_at=oa.series_approved_at
 LEFT JOIN hud_native_python_effective_attempts cx ON cx.id=cn.id
 WHERE oa.task_id=? AND oa.task_revision='v2' AND j.prompt=? AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND j.human_review<>'failed'
 AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)
 AND z.approved_at<=? AND z.expires_at>?
 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
 AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
 AND EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u JOIN hud_hosted_workforce_claims c ON c.job_id=u.job_id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
   WHERE u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0)
 AND ${ownerArtifactRejectedSql('j','x.artifact_sha256')}
 AND ((cj.state='needs_review' AND cx.state='complete' AND cx.image='${PYTHON_IMAGE}' AND ${ownerArtifactRejectedSql('cj','cx.artifact_sha256')})
  OR (cj.state='failed' AND cj.error_code='chat_upstream_failed' AND cj.output IS NULL AND cj.output_sha256 IS NULL AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage u WHERE u.job_id=cj.id)))
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_project_recovered_templates r WHERE r.task_id=oa.task_id AND r.task_revision=oa.task_revision AND r.project_id=oa.project_id AND r.project_revision=oa.project_revision)
 LIMIT 1`;
export async function maintainRecoveredTemplates(env,now=Date.now()){
 const db=env.DB,commit=env.ROVOR_HUD_RELEASE_SHA;
 if(!Number.isSafeInteger(now)||now<=0||!COMMIT.test(commit||'')||!await bootstrapMode(db))return {state:'unavailable',saved:false};
 const done=await db.prepare(`SELECT COUNT(DISTINCT task_id) n FROM hud_project_recovered_templates WHERE task_id IN (${RECOVERABLE_TASKS.map(()=>'?').join(',')}) AND task_revision='v2' AND recipe_version=?`).bind(...RECOVERABLE_TASKS,RECOVERY_RECIPE_VERSION).first();
 if(done?.n===RECOVERABLE_TASKS.length)return maintainFailedArtifactRecovery(env,now);
 for(const taskId of RECOVERABLE_TASKS){
  const prompt=nativePythonPrompt('csv',PROMPTS[taskId]),params=[taskId,prompt,now,now,now-120000,now];
  const row=await db.prepare(candidate).bind(...params).first();if(!row)continue;
  const recipe=recoveredTemplate(taskId);if(!recipe||!SHA.test(row.rejected_sha256||''))continue;
  const sha=await hash(recipe.text),bytes=enc.encode(recipe.text).length,id=(await hash(JSON.stringify([taskId,row.task_revision,row.project_id,row.project_revision,row.parent_job_id,row.rejected_sha256,RECOVERY_RECIPE_VERSION]))).slice(0,32);
  // Repeat all mutable evidence and exact chosen lineage in the same atomic
  // insert; no second executor, retries, provider calls or original edits.
  const result=await db.prepare(`INSERT OR IGNORE INTO hud_project_recovered_templates(id,task_id,task_revision,project_id,project_revision,series_approved_at,parent_job_id,rejected_sha256,reviewer_id,correction_job_id,recipe_version,source_commit,title,content,sha256,bytes,saved_at)
  SELECT ?,g.task_id,g.task_revision,g.project_id,g.project_revision,g.series_approved_at,g.parent_job_id,g.rejected_sha256,g.reviewer_id,g.correction_job_id,?,?,?,?,?,?,? FROM (${candidate}) g
  WHERE g.parent_job_id=? AND g.rejected_sha256=? AND g.correction_job_id=? AND g.project_id=? AND g.project_revision=?`).bind(id,RECOVERY_RECIPE_VERSION,commit,recipe.title,recipe.text,sha,bytes,now,...params,row.parent_job_id,row.rejected_sha256,row.correction_job_id,row.project_id,row.project_revision).run();
  return {state:result.meta?.changes===1?'recovered':'unchanged',saved:result.meta?.changes===1};
 }
 return maintainFailedArtifactRecovery(env,now);
}
export async function recoveredTemplateFile(db,id,sha){
 if(!ID.test(id||'')||!SHA.test(sha||''))return null;
 const row=await db.prepare('SELECT task_id,recipe_version,title,content,bytes,sha256 FROM hud_project_recovered_templates WHERE id=? AND sha256=?').bind(id,sha).first();
 if(!row)return failedArtifactRecoveryFile(db,id,sha);
 const recipe=row&&row.recipe_version===RECOVERY_RECIPE_VERSION&&recoveredTemplate(row.task_id);
 if(!recipe||row.content!==recipe.text||row.title!==recipe.title||enc.encode(row.content).length!==row.bytes||await hash(row.content)!==sha)return null;
 return new Response(row.content,{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="'+artifactDownloadName(recipe.title,'csv')+'"','X-ROVOR-Artifact-SHA256':sha,'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'}});
}
export async function projectRecoveredTemplates(db,project){
 const rows=(await db.prepare('SELECT id,title,sha256,bytes,saved_at,task_id,recipe_version FROM hud_project_recovered_templates WHERE project_id=? ORDER BY saved_at DESC,id DESC LIMIT 8').bind(project).all()).results||[];
 const prior=rows.filter(r=>RECOVERABLE_TASKS.includes(r.task_id)&&r.recipe_version===RECOVERY_RECIPE_VERSION&&ID.test(r.id||'')&&SHA.test(r.sha256||'')&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&r.bytes<=22000&&typeof r.title==='string'&&r.title.trim()&&r.title.length<=180).map(r=>({...r,href:'/api/hud/tools/recovered-file/'+r.id+'/'+r.sha256}));
 return [...prior,...await projectFailedArtifactRecoveries(db,project)].sort((a,b)=>b.saved_at-a.saved_at||b.id.localeCompare(a.id)).slice(0,8);
}
