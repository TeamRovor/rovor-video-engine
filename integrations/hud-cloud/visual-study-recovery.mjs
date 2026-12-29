// Recover one exact, approved original visual study after a definitive
// failed provider receipt. The offline artwork is separate from that failure;
// it is not an AI output, a review verdict or a published campaign.
import {isVisualStudy,visualStudyAdmissionSql,revalidateVisualStudy} from './creative-study-opportunities.mjs';
import {nativePythonPrompt} from './native-python-tools.mjs';
const PROJECT='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1',KEY='terraced-volume/ink-copper/landscape';
export const TERRACE_VERSION='visual-terraced-ink-copper-v1';
const TITLE='Original editorial artwork · Terraced volume · Ink and copper · Landscape';
const SHA=/^[a-f0-9]{64}$/;
const enc=new TextEncoder(),hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
// Original, editable vector composition. No logo reconstruction, photos,
// external assets, scripts, client claims or copyrighted reference imagery.
export const TERRACE_SVG=`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900" role="img" aria-labelledby="title desc">
<title id="title">Terraced volume — ink and copper</title><desc id="desc">A copper architectural sculpture with three ascending terraces and long shadows on a dark charcoal field.</desc>
<defs>
 <linearGradient id="background" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d1b1b"/><stop offset="1" stop-color="#09090b"/></linearGradient>
 <linearGradient id="face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e2ab86"/><stop offset=".46" stop-color="#ad6f4b"/><stop offset="1" stop-color="#74412d"/></linearGradient>
 <linearGradient id="top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2cfb2"/><stop offset="1" stop-color="#a5603c"/></linearGradient>
 <linearGradient id="side" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#613c2b"/><stop offset="1" stop-color="#2e211d"/></linearGradient>
 <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#09090b" stop-opacity=".88"/><stop offset="1" stop-color="#09090b" stop-opacity="0"/></linearGradient>
 <radialGradient id="light"><stop offset="0" stop-color="#b87755" stop-opacity=".14"/><stop offset="1" stop-color="#b87755" stop-opacity="0"/></radialGradient>
</defs>
<rect width="1600" height="900" fill="url(#background)"/>
<ellipse cx="1170" cy="380" rx="570" ry="440" fill="url(#light)"/>
<path d="M0 692H1600" stroke="#b98c6f" stroke-opacity=".21"/>
<path d="M0 693H1600V900H0Z" fill="#121112" fill-opacity=".70"/>
<path d="M722 683L1340 683L1600 839L1600 900L1010 900Z" fill="url(#shade)"/>
<path d="M755 675L1191 441L1518 616L1080 851Z" fill="#09090b" fill-opacity=".65"/>
<!-- Three ascending volumes: all edges share the same isometric axes. -->
<g stroke-linejoin="round">
 <path d="M720 649L1037 479L1400 672L1082 842Z" fill="url(#top)"/>
 <path d="M720 649L1082 842L1082 767L720 574Z" fill="#8f573b"/>
 <path d="M1082 842L1400 672L1400 597L1082 767Z" fill="url(#side)"/>
 <path d="M720 574L1037 404L1400 597L1082 767Z" fill="url(#top)"/>
 <path d="M845 522L1082 395L1348 537L1111 664Z" fill="url(#face)"/>
 <path d="M845 522L1111 664L1111 586L845 444Z" fill="url(#face)"/>
 <path d="M1111 664L1348 537L1348 459L1111 586Z" fill="url(#side)"/>
 <path d="M845 444L1082 317L1348 459L1111 586Z" fill="url(#top)"/>
 <path d="M975 392L1132 308L1302 399L1145 484Z" fill="url(#face)"/>
 <path d="M975 392L1145 484L1145 397L975 305Z" fill="url(#face)"/>
 <path d="M1145 484L1302 399L1302 312L1145 397Z" fill="url(#side)"/>
 <path d="M975 305L1132 221L1302 312L1145 397Z" fill="url(#top)"/>
 <path d="M720 574L1082 767L1400 597M845 444L1111 586L1348 459M975 305L1145 397L1302 312" stroke="#f1c9ae" stroke-opacity=".62" stroke-width="1.8" fill="none"/>
 <path d="M1082 767V842M1111 586V664M1145 397V484" stroke="#e1b29a" stroke-opacity=".35" stroke-width="1.4"/>
</g>
<g fill="#eae2d8" font-family="Arial, Helvetica, sans-serif">
 <path d="M103 130H309" stroke="#bb825f" stroke-width="1"/>
 <text x="97" y="333" font-size="90" font-weight="bold" letter-spacing="-4">ROVOR</text>
 <text x="97" y="427" font-size="90" font-weight="bold" letter-spacing="-4">DIGITAL</text>
</g>
<path d="M1497 92V135M1475 113H1518" stroke="#ce9b7b" stroke-width="1" stroke-opacity=".65"/>
<path d="M103 840H1498" stroke="#d3b5a0" stroke-opacity=".28"/>
</svg>`;
export const terraceRecoveryHtml='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Terraced volume · ROVOR Digital</title><style>*{box-sizing:border-box}body{margin:0;background:#101012;color:#eae2d8;font-family:system-ui,sans-serif}main{width:100%;max-width:1600px;margin:auto}svg{display:block;width:100%;height:auto}p{margin:0;padding:12px 24px;color:#b9aaa0;font-size:13px;line-height:1.5}</style></head><body><main>'+TERRACE_SVG+'<p>Private editable vector study • offline recovery, independent review pending • not published.</p></main></body></html>';
export function visualRecoveryRecipe(taskId,version){
 if(!isVisualStudy(taskId)||version!==TERRACE_VERSION)return null;
 return {title:'Terraced volume · Original studio artwork · review pending',artifact_type:'html',text:terraceRecoveryHtml,recipe_version:version};
}
export function exactTerracePrompt(verdict){
 if(!['walter_accepted','walter_escalated'].includes(verdict))return null;
 return nativePythonPrompt('svg','Walter: create a distinct SVG companion for ROVOR Creative Production. The independent review of a prior original studio visual '+(verdict==='walter_accepted'?'accepted that different work.':'required stronger editorial polish.')+' Make a completely new editorial visual, not a retry or copy. Compose three graduated geometric terraces, long directional shadows and a confident horizon on a 1600 by 900 landscape canvas with near-black ink, muted copper, pale ivory and deep warm charcoal. Use generous negative space, clear focal hierarchy, precise alignment, layered visual depth and at most one short typographic headline ROVOR DIGITAL. Reserve clean space for the authentic mark instead of drawing a guessed logo. No customer claims, external assets or publication. The actual artwork must be legible, intentionally composed and complete.');
}
export const TERRACE_CANDIDATE_SQL=`SELECT oa.task_id,oa.task_revision,oa.project_id,oa.project_revision,oa.series_approved_at,j.id failed_job_id,j.prompt,
 v.source_job_id,v.source_sha256,v.design_key,v.verdict
 FROM hud_project_objective_assignments oa
 JOIN hud_cloud_workforce_jobs j ON j.id=oa.job_id AND j.task_id=oa.task_id AND j.revision=oa.task_revision AND j.source_commit=oa.source_commit
 JOIN hud_project_assignment_links l ON l.project_id=oa.project_id AND l.job_id=j.id
 JOIN hud_project_visual_studies v ON v.job_id=j.id AND v.project_id=oa.project_id AND v.project_revision=oa.project_revision AND v.series_approved_at=oa.series_approved_at
 JOIN hud_native_python_requests n ON n.job_id=j.id AND n.id=substr(j.id,18) AND n.project_id=oa.project_id AND n.project_revision=oa.project_revision AND n.series_approved_at=oa.series_approved_at AND n.artifact_type='svg' AND n.employee=j.employee
 JOIN hud_hosted_workforce_claims cl ON cl.job_id=j.id
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=oa.series_approved_at
 WHERE oa.project_id='${PROJECT}' AND oa.task_revision='v2' AND oa.objective='develop-content-engine' AND oa.task_id LIKE 'visual-study-%' AND oa.canonical_job_id=j.id
 AND v.design_key='${KEY}' AND j.title='${TITLE}' AND j.employee='Saul' AND j.kind='plan' AND j.state='failed' AND j.error_code='invalid_receipt'
 AND j.human_review='not_recorded' AND j.output IS NULL AND j.output_sha256 IS NULL AND j.started_at>=n.created_at
 AND cl.authorized_at BETWEEN j.started_at AND j.finished_at AND j.finished_at<=? AND cl.expires_at<=?
 AND z.approved_at<=? AND z.expires_at>? AND n.expires_at>?
 AND ${visualStudyAdmissionSql('oa')}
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
 AND NOT EXISTS(SELECT 1 FROM hud_project_failed_artifact_recoveries r WHERE r.task_id=oa.task_id AND r.task_revision=oa.task_revision AND r.project_id=oa.project_id AND r.project_revision=oa.project_revision)
 LIMIT 1`;
export async function maintainVisualStudyRecovery(env,now){
 const db=env.DB,commit=env.ROVOR_HUD_RELEASE_SHA,params=[now,now,now,now,now,now-120000,now];
 const row=await db.prepare(TERRACE_CANDIDATE_SQL).bind(...params).first();
 if(!row||!SHA.test(row.source_sha256||'')||row.prompt!==exactTerracePrompt(row.verdict))return {state:'no_recovery_due',saved:false};
 const identity=await hash(JSON.stringify([row.project_id,row.project_revision,row.source_job_id,row.source_sha256,row.design_key]));
 if(row.task_id!=='visual-study-'+identity.slice(0,40)||row.failed_job_id!=='gc-native-python-'+identity.slice(0,32)||!await revalidateVisualStudy(env,{job_id:row.failed_job_id},now))return {state:'no_recovery_due',saved:false};
 const recipe=visualRecoveryRecipe(row.task_id,TERRACE_VERSION),sha=await hash(recipe.text),bytes=enc.encode(recipe.text).length;
 const id=(await hash(JSON.stringify([row.task_id,row.task_revision,row.project_id,row.project_revision,row.failed_job_id,TERRACE_VERSION]))).slice(0,32);
 const result=await db.prepare(`INSERT OR IGNORE INTO hud_project_failed_artifact_recoveries(id,task_id,task_revision,project_id,project_revision,series_approved_at,failed_job_id,recipe_version,source_commit,artifact_type,title,content,sha256,bytes,saved_at)
 SELECT ?,g.task_id,g.task_revision,g.project_id,g.project_revision,g.series_approved_at,g.failed_job_id,?,?,?,?,?,?,?,? FROM (${TERRACE_CANDIDATE_SQL}) g
 WHERE g.failed_job_id=? AND g.task_id=? AND g.project_revision=? AND g.series_approved_at=? AND g.prompt=? AND g.source_job_id=? AND g.source_sha256=?`)
 .bind(id,TERRACE_VERSION,commit,recipe.artifact_type,recipe.title,recipe.text,sha,bytes,now,...params,row.failed_job_id,row.task_id,row.project_revision,row.series_approved_at,row.prompt,row.source_job_id,row.source_sha256).run();
 return {state:result.meta?.changes===1?'recovered':'unchanged',saved:result.meta?.changes===1};
}
