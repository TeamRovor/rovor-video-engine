// A real unfinished commercial-collateral milestone can generate new
// original editorial studies from independently reviewed visual evidence.
// It never replays the previous assignment or marks rejected work accepted.
import {nativePythonPrompt,pythonBrief} from './native-python-tools.mjs';
import {readNativePython,nativePythonFile} from './native-python.mjs';
import {supervisorReviewProofSql,supervisorQualityFindingSql} from './supervisor-policy.mjs';
import {walterVerdict} from './walter-review-format.mjs';

const PROJECT='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
const MILESTONE='Commercial and delivery collateral independently verified';
const PREFIX='visual-study-',HASH=/^[a-f0-9]{64}$/,COMMIT=/^[a-f0-9]{40}$/;
const sha=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export const isVisualStudy=task=>typeof task==='string'&&/^visual-study-[a-f0-9]{40}$/.test(task);
const open=p=>`EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(${p}.milestones) THEN ${p}.milestones ELSE '[]' END) gm WHERE gm.type='object' AND json_type(CASE WHEN gm.type='object' THEN gm.value ELSE '{}' END,'$.done')='false' AND json_extract(CASE WHEN gm.type='object' THEN gm.value ELSE '{}' END,'$.title')='${MILESTONE}')`;
// Apply source deduplication before ordering or limiting the result set.
// This mirrors the atomic queue guard; source evidence is never replayed.
export const unconsumedVisualStudySourceSql=(n='n',j='j',x='x')=>`NOT EXISTS(
 SELECT 1 FROM hud_project_visual_studies old WHERE old.project_id=${n}.project_id
 AND old.project_revision=${n}.project_revision AND old.source_job_id=${j}.id
 AND old.source_sha256=${x}.artifact_sha256)`;
const visualTitle=j=>`(lower(${j}.title) LIKE '%artwork%' OR lower(${j}.title) LIKE '%editorial poster%')`;
// A known final local validation failure is not proof of quality. It can
// close that one correction's automatic attempt only; a distinct new study
// may use the independently rejected original as evidence of an open goal.
const settledLocalError=x=>`${x}.error_code IN ('sandbox_artifact_invalid','sandbox_source_rejected','sandbox_process_failed','sandbox_output_cap')`;
const correctionBinding=(sc,sr,w)=>`${sc}.reviewer_id=${sr}.reviewer_id AND ${sc}.review_sha256=${w}.output_sha256 AND ${sc}.project_id=${sr}.project_id AND ${sc}.project_revision=${sr}.project_revision AND ${sc}.series_approved_at=${sr}.series_approved_at`;
const settledCorrectionSql=(sr,w)=>`EXISTS(SELECT 1 FROM hud_supervisor_corrections sc JOIN hud_cloud_workforce_jobs cj ON cj.id=sc.job_id
 LEFT JOIN hud_native_python_requests cn ON cn.job_id=cj.id AND cn.project_id=sc.project_id AND cn.project_revision=sc.project_revision AND cn.series_approved_at=sc.series_approved_at
 LEFT JOIN hud_native_python_effective_attempts ca ON ca.id=cn.id
 WHERE ${correctionBinding('sc',sr,w)} AND
 ((cj.state='failed' AND cj.error_code IN ('chat_upstream_failed','invalid_receipt','chat_rate_limited') AND ca.id IS NULL)
 OR (cj.state='needs_review' AND cj.error_code='native_tool_call_recorded' AND cj.human_review<>'failed' AND ca.state='failed' AND ${settledLocalError('ca')})))`;
const resolved=(j,w,sr)=>`(${w}.error_code='walter_accepted' OR ${j}.task_id LIKE 'supervisor-correction-%' OR ${settledCorrectionSql(sr,w)})`;
const proof=v=>`EXISTS(SELECT 1 FROM hud_native_python_requests n
 JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id AND j.state='needs_review' AND j.human_review<>'failed'
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete' AND x.artifact_sha256=${v}.source_sha256
 JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.output_sha256=${v}.review_sha256 AND w.error_code=${v}.verdict
 JOIN hud_project_revisions p ON p.id=n.project_id AND p.revision=n.project_revision AND p.stage='active'
 JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=n.project_id
 JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND u.provider=sr.parent_provider
 JOIN hud_hosted_workforce_claims cl ON cl.job_id=j.id AND cl.provider=u.provider AND cl.route=u.requested_model AND cl.actual_model=u.actual_model AND cl.authorized_at BETWEEN 1 AND u.recorded_at
 WHERE n.job_id=${v}.source_job_id AND n.artifact_type='svg' AND n.project_id=${v}.project_id AND n.project_revision=${v}.project_revision AND n.series_approved_at=${v}.series_approved_at
 AND sr.reviewer_id=${v}.reviewer_id AND sr.project_id=n.project_id AND sr.project_revision=n.project_revision AND sr.series_approved_at=n.series_approved_at
 AND p.id='${PROJECT}' AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND ${open('p')}
 AND ${visualTitle('j')} AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')} AND ${resolved('j','w','sr')})`;
export const visualStudyAdmissionSql=a=>`(${a}.task_id NOT LIKE '${PREFIX}%' OR EXISTS(SELECT 1 FROM hud_project_visual_studies v
 WHERE v.job_id=${a}.job_id AND v.project_id=${a}.project_id AND v.project_revision=${a}.project_revision AND v.series_approved_at=${a}.series_approved_at AND ${proof('v')}))`;
export const visualStudyChangedSql=`EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_supervisor_reviews sr ON sr.parent_job_id=n.job_id JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
 WHERE n.project_id='${PROJECT}' AND n.artifact_type='svg' AND w.error_code IN ('walter_accepted','walter_escalated') AND w.finished_at>=?)`;

const themes=[
 ['architectural-lightwell','Architectural lightwell','an asymmetrical cutout lightwell, layered architectural panes and a precise long cast shadow'],
 ['folded-sculpture','Folded sculpture','overlapping sculptural planes, a diagonal fold and one bold off-center silhouette'],
 ['orbital-lens','Orbital lens','a large cropped elliptical lens, two offset arcs and elegant optical depth'],
 ['modular-monolith','Modular monolith','an off-center monumental stack of geometric volumes and deliberate narrow gutters'],
 ['prism-study','Prism study','an abstract faceted prism with a restrained highlight and layered translucent planes'],
 ['ribbon-form','Ribbon form','one continuous broad sculptural ribbon, clean tension, negative space and a single focal point'],
 ['editorial-aperture','Editorial aperture','a tall stepped doorway, layered contours and controlled asymmetry'],
 ['terraced-volume','Terraced volume','three graduated geometric terraces, long directional shadows and a confident horizon']
];
const palettes=[
 ['graphite-ice','Graphite and ice blue','deep charcoal, ice-blue light, steel grey and a crisp ivory highlight'],
 ['ink-copper','Ink and copper','near-black ink, muted copper, pale ivory and deep warm charcoal'],
 ['petrol-silver','Petrol and silver','deep petrol blue, cool silver, muted teal and soft white'],
 ['sand-cobalt','Sand and cobalt','warm sand, sharp cobalt, midnight ink and soft cream'],
 ['wine-ivory','Wine and ivory','dark burgundy, muted rose, parchment ivory and graphite'],
 ['moss-cream','Moss and cream','deep moss, warm cream, dark slate and muted gold'],
 ['lavender-ink','Lavender and ink','muted lavender, ink black, pale grey and a restrained blue accent']
];
const formats=[
 ['portrait','4:5 portrait','a 1080 by 1350 portrait canvas'],
 ['square','Square','a 1080 by 1080 square canvas'],
 ['landscape','Landscape','a 1600 by 900 landscape canvas']
];
export function creativeStudyDesign(seed,used){
 if(!HASH.test(seed||'')||!(used instanceof Set))return null;
 // Different verified source evidence selects a distinct semantic composition,
 // palette and format. Never cycle a consumed composition combination.
 const choices=themes.flatMap(t=>palettes.flatMap(p=>formats.map(f=>({key:[t[0],p[0],f[0]].join('/'),title:t[1]+' · '+p[1]+' · '+f[1],composition:t[2],palette:p[2],format:f[2]}))));
 const start=parseInt(seed.slice(0,8),16)%choices.length;
 for(let n=0;n<choices.length;n++){const c=choices[(start+n)%choices.length];if(!used.has(c.key))return c;}
 return null;
}
async function actualSource(env,id,shaValue,now){
 const receipt=await readNativePython(env,id,now),r=receipt.body;
 return receipt.status===200&&r.state==='complete'&&r.inference_used===true&&r.cost_usd===0&&r.artifact_type==='svg'&&r.artifact_sha256===shaValue&&!!await nativePythonFile(env.DB,id,shaValue,false,now);
}
// A malformed or unavailable newest record must not block a different,
// independently verified source. No candidate is returned without exact proof.
export async function pickVerifiedVisualStudySource(rows,verify){
 for(const source of rows){
  if(!HASH.test(source.source_sha256||'')||!HASH.test(source.review_sha256||'')||typeof source.review_output!=='string'||
    await sha(source.review_output)!==source.review_sha256||walterVerdict(source.review_output)!==source.verdict)continue;
  try{if(await verify(source))return source;}catch{} // Unreadable evidence never authorizes work.
 }
 return null;
}
// The SQL guard alone cannot distinguish a repairable literal from a
// terminally rejected one. The existing exact receipt function returns
// submitted while a deterministic sandbox-only correction is still possible.
async function settledVisualSource(env,source,now){
 if(source.verdict==='walter_accepted'||String(source.parent_task_id||'').startsWith('supervisor-correction-'))return true;
 const r=await env.DB.prepare(`SELECT cj.id job_id,cj.state job_state,cj.error_code,cn.id native_id,ca.state attempt_state,
  CASE WHEN ${settledLocalError('ca')} THEN 1 ELSE 0 END AS terminal_local
  FROM hud_supervisor_corrections sc JOIN hud_cloud_workforce_jobs cj ON cj.id=sc.job_id
  LEFT JOIN hud_native_python_requests cn ON cn.job_id=cj.id AND cn.project_id=sc.project_id AND cn.project_revision=sc.project_revision AND cn.series_approved_at=sc.series_approved_at
  LEFT JOIN hud_native_python_effective_attempts ca ON ca.id=cn.id
  WHERE sc.reviewer_id=? AND sc.review_sha256=? AND sc.project_id=? AND sc.project_revision=? AND sc.series_approved_at=?`).bind(source.reviewer_id,source.review_sha256,source.project_id,source.project_revision,source.series_approved_at).first();
 if(!r)return false;
 if(r.job_state==='failed'&&['chat_upstream_failed','invalid_receipt','chat_rate_limited'].includes(r.error_code)&&!r.attempt_state)return true;
 if(r.job_state!=='needs_review'||r.attempt_state!=='failed'||r.terminal_local!==1||!r.native_id)return false;
 const checked=await readNativePython(env,r.native_id,now),v=checked.body;
 return checked.status===200&&v.job_id===r.job_id&&v.state==='failed'&&v.execution_state==='failed'&&v.inference_used===true&&v.cost_usd===0;
}
export async function visualStudyCandidate(env,projects,series,commit,now){
 const p=projects.get(PROJECT);if(!p||p.links.n>=11||p.p.stage!=='active'||!COMMIT.test(commit||''))return null;
 const db=env.DB,revision=p.p.revision;
 if(!await db.prepare(`SELECT 1 FROM hud_project_revisions p WHERE p.id=? AND p.revision=? AND ${open('p')}`).bind(PROJECT,revision).first())return null;
 if(await db.prepare("SELECT 1 FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id WHERE n.project_id=? AND n.project_revision=? AND x.state='uncertain' LIMIT 1").bind(PROJECT,revision).first())return null;
 const {results=[]}=await db.prepare(`SELECT n.id native_id,n.project_id,n.project_revision,n.series_approved_at,j.id source_job_id,j.task_id parent_task_id,x.artifact_sha256 source_sha256,sr.reviewer_id,w.output review_output,w.output_sha256 review_sha256,w.error_code verdict
 FROM hud_native_python_requests n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id AND j.state='needs_review' AND j.human_review<>'failed'
 JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete'
 JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256
 JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
 WHERE n.project_id=? AND n.project_revision=? AND n.series_approved_at=? AND n.artifact_type='svg' AND ${visualTitle('j')}
 AND sr.project_id=n.project_id AND sr.project_revision=n.project_revision AND sr.series_approved_at=n.series_approved_at
 AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorQualityFindingSql('sr')} AND ${resolved('j','w','sr')}
 AND ${unconsumedVisualStudySourceSql('n','j','x')}
 ORDER BY w.finished_at DESC,j.id LIMIT 8`).bind(PROJECT,revision,series.approved_at).all();
 // Bound archive verification per wake. A concurrent reservation is skipped;
 // visualStudyQueueGuard checks both the immutable proof and uniqueness again.
 const source=await pickVerifiedVisualStudySource(results,async candidate=>
  !await db.prepare('SELECT 1 FROM hud_project_visual_studies WHERE project_id=? AND project_revision=? AND source_job_id=? AND source_sha256=?').bind(PROJECT,revision,candidate.source_job_id,candidate.source_sha256).first()
  &&await actualSource(env,candidate.native_id,candidate.source_sha256,now)&&await settledVisualSource(env,candidate,now));
 if(!source)return null;
 const prior=await db.prepare('SELECT design_key FROM hud_project_visual_studies WHERE project_id=? AND project_revision=?').bind(PROJECT,revision).all();
 const design=creativeStudyDesign(await sha(source.source_sha256+source.review_sha256),new Set((prior.results||[]).map(r=>r.design_key)));if(!design)return null;
 const brief='Walter: create a distinct SVG companion for ROVOR Creative Production. The independent review of a prior original studio visual '+(source.verdict==='walter_accepted'?'accepted that different work.':'required stronger editorial polish.')+' Make a completely new editorial visual, not a retry or copy. Compose '+design.composition+' on '+design.format+' with '+design.palette+'. Use generous negative space, clear focal hierarchy, precise alignment, layered visual depth and at most one short typographic headline ROVOR DIGITAL. Reserve clean space for the authentic mark instead of drawing a guessed logo. No customer claims, external assets or publication. The actual artwork must be legible, intentionally composed and complete.';
 if(!pythonBrief(brief))return null;
 const digest=await sha(JSON.stringify([PROJECT,revision,source.source_job_id,source.source_sha256,design.key]));
 const jobId='gc-native-python-'+digest.slice(0,32);
 const record={source_job_id:source.source_job_id,source_sha256:source.source_sha256,reviewer_id:source.reviewer_id,review_sha256:source.review_sha256,verdict:source.verdict,design_key:design.key};
 return {job:{id:jobId,task_id:PREFIX+digest.slice(0,40),employee:'Saul',kind:'plan',title:'Original editorial artwork · '+design.title,prompt:nativePythonPrompt('svg',brief),source_commit:commit},project:PROJECT,revision:'v2',canonical_job_id:jobId,objective:'develop-content-engine',artifact_type:'svg',visualStudy:record};
}
export function visualStudyQueueGuard(c,project,revision,series){
 const v=c.visualStudy;
 return {sql:`EXISTS(SELECT 1 FROM (SELECT ? project_id,? project_revision,? series_approved_at,? source_job_id,? source_sha256,? reviewer_id,? review_sha256,? verdict,? design_key) v
 WHERE ${proof('v')} AND NOT EXISTS(SELECT 1 FROM hud_project_visual_studies old WHERE old.project_id=v.project_id AND old.project_revision=v.project_revision AND (old.design_key=v.design_key OR old.source_job_id=v.source_job_id AND old.source_sha256=v.source_sha256)))`,
 args:[project,revision,series.approved_at,v.source_job_id,v.source_sha256,v.reviewer_id,v.review_sha256,v.verdict,v.design_key]};
}
export async function revalidateVisualStudy(env,pending,now){
 const row=await env.DB.prepare(`SELECT n.id native_id,v.source_sha256,v.verdict,v.reviewer_id,v.review_sha256,v.project_id,v.project_revision,v.series_approved_at,j.task_id parent_task_id FROM hud_project_objective_assignments a JOIN hud_project_visual_studies v ON v.job_id=a.job_id JOIN hud_native_python_requests n ON n.job_id=v.source_job_id JOIN hud_cloud_workforce_jobs j ON j.id=v.source_job_id WHERE a.job_id=? AND ${visualStudyAdmissionSql('a')}`).bind(pending.job_id).first();
 return !!row&&await actualSource(env,row.native_id,row.source_sha256,now)&&await settledVisualSource(env,row,now);
}
