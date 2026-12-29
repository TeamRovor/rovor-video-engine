// Read-only checks of existing approved creative deliverables. No inference,
// new assignment, milestone mutation or client approval is produced here.
import {readNativePython,nativePythonFile} from './native-python.mjs';
import {recoveredTemplateFile} from './recovered-templates.mjs';
import {terminalArchiveFile} from './terminal-archive.mjs';
import {profileSql} from './blender-profiles.mjs';
import {ownerArtifactRejectedSql,supervisorReviewProofSql,supervisorRequiresCorrectionSql} from './supervisor-policy.mjs';
export const CREATIVE_PROJECT='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
const ID=/^[a-f0-9]{32}$/,SHA=/^[a-f0-9]{64}$/;
const tasks=Object.freeze({
 scope:'rovor-creative-scope-intake-20261228',
 decision:'rovor-creative-decision-matrix-20261228',
 revision:'rovor-creative-video-revision-tracker-20261228',
 campaign:'rovor-creative-campaign-brief-20261228',
 page:'rovor-creative-delivery-interface-20261228',
 chart:'rovor-composite-registration-20261228',
 roundtrip:'rovor-composite-roundtrip-20261228',
 inspection:'rovor-creative-delivery-inspection-20261228'
});
const nativeKinds={scope:'csv',decision:'csv',revision:'csv',chart:'svg',inspection:'csv'};
const recoveredKinds={campaign:'csv',page:'html',roundtrip:'csv',inspection:'csv'};
const status=(state,next,sha=null)=>({state,next,sha});
const present=x=>x&&SHA.test(x.sha||'');
// Independently check the saved checklist's contract. Deterministic recovery
// is not a model verdict, and blank fields are not a completed inspection.
export function validateCreativeAcceptanceChecklist(text){
 if(typeof text!=='string'||!text||text.length>22000)return false;
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){
  const ch=text[i];if(quoted){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else quoted=false;}else cell+=ch;continue;}
  if(ch==='"'){if(cell)return false;quoted=true;continue;}
  if(ch===','){row.push(cell);cell='';continue;}
  if(ch==='\r'&&text[i+1]==='\n'){i++;row.push(cell);rows.push(row);row=[];cell='';continue;}
  if(ch==='\n'||ch==='\r')return false;cell+=ch;
 }
 if(quoted||row.length||cell)return false;
 const header='check_id,deliverable_type,check,expected_from_approved_brief,evidence,outcome,reviewer';
 if(rows.length<10||rows.length>30||rows.shift().join(',')!==header)return false;
 const types=new Set(['All deliverables','Video','2D animation','3D production','2D and 3D production']);
 if(rows.some(r=>r.length!==7||!/^(?:QC-)[0-9]{2}$/.test(r[0])||!types.has(r[1])||r[2].length<12||r.slice(3).some(v=>v!==''))||new Set(rows.map(r=>r[0])).size!==rows.length)return false;
 const checks=rows.map(r=>r[2]).join(' ').toLowerCase();
 return ['Video','2D animation','3D production'].every(t=>rows.some(r=>r[1]===t))&&[/play|preview|playback/,/accuracy|factual/,/rights/,/accessibility/,/integrity/,/editable/,/missing|dependencies/,/version/,/delivery/].every(r=>r.test(checks));
}
export function creativeProgressFromEvidence(proof={}){
 const has=(...keys)=>keys.every(k=>present(proof[k]));
 const templates=has('scope','decision','revision','campaign','page');
 const handoff=has('chart','roundtrip','composite','motion');
 const independentlyAccepted=templates&&has('inspection')&&['scope','decision','revision'].every(k=>proof[k].reviewed===true)&&(proof.inspection.reviewed===true||proof.inspection.validatedTemplate===true);
 return [
 templates?status('verified','Scope, campaign brief, revision tracker and delivery page are ready to edit.',proof.page.sha):status('blocked','Missing planning files remain in internal production.'),
 handoff?status('verified','Registration chart, round-trip worksheet, Blender source and motion are saved. Moho rendering is not confirmed.',proof.composite.sha):status('blocked','The remaining animation handoff assets need internal verification.'),
 independentlyAccepted?status('verified',proof.inspection.validatedTemplate?'Acceptance checklist validated as an editable blank template. No actual delivery, client approval or publication is implied.':'The delivery checklist and planning materials have verified internal evidence. No client approval or publication is implied.',proof.inspection.sha):has('inspection')?status('waiting_for_review','Editable acceptance checklist saved. Internal commercial review remains before real delivery.',proof.inspection.sha):status('blocked','The delivery acceptance checklist still needs independent verification.')
 ];
}
export async function creativeProjectEvidence(db,p,now){
 if(p?.id!==CREATIVE_PROJECT||p.stage!=='active'||!Number.isSafeInteger(p.revision)||p.revision<=0)return creativeProgressFromEvidence();
 const proof={};
 for(const [key,artifactType] of Object.entries(nativeKinds)){
  const rows=(await db.prepare(`SELECT n.id,n.job_id,x.artifact_sha256,
    EXISTS(SELECT 1 FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
      WHERE sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256
       AND sr.project_id=a.project_id AND sr.project_revision=a.project_revision AND sr.series_approved_at=a.series_approved_at
       AND w.error_code='walter_accepted' AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorRequiresCorrectionSql('sr','w')}) AS reviewed
    FROM hud_project_objective_assignments a JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.task_id=a.task_id AND j.revision=a.task_revision AND j.source_commit=a.source_commit
    JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=a.project_id
    JOIN hud_native_python_requests n ON n.job_id=j.id AND n.project_id=a.project_id AND n.project_revision=a.project_revision AND n.series_approved_at=a.series_approved_at
    JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete'
    WHERE a.project_id=? AND a.project_revision=? AND a.task_id=? AND a.task_revision='v2' AND n.artifact_type=?
     AND j.state='needs_review' AND j.human_review<>'failed' AND j.error_code='native_tool_call_recorded'
     AND NOT ${ownerArtifactRejectedSql('j','x.artifact_sha256')} LIMIT 2`).bind(p.id,p.revision,tasks[key],artifactType).all()).results||[];
  if(rows.length!==1||!ID.test(rows[0].id||'')||!SHA.test(rows[0].artifact_sha256||''))continue;
  const r=rows[0],receipt=(await readNativePython({DB:db},r.id,now)).body;
  if(receipt?.state!=='complete'||receipt.inference_used!==true||receipt.cost_usd!==0||receipt.job_id!==r.job_id||receipt.artifact_sha256!==r.artifact_sha256)continue;
  const file=await nativePythonFile(db,r.id,r.artifact_sha256,false,now);
  if(file?.headers.get('X-ROVOR-Artifact-SHA256')===r.artifact_sha256)proof[key]={sha:r.artifact_sha256,reviewed:r.reviewed===1};
 }
 for(const [key,artifactType] of Object.entries(recoveredKinds)){
  if(present(proof[key]))continue;
  const rows=(await db.prepare(`SELECT id,sha256,'csv' AS artifact_type FROM hud_project_recovered_templates WHERE project_id=? AND project_revision=? AND task_id=? AND task_revision='v2'
    UNION ALL SELECT id,sha256,artifact_type FROM hud_project_failed_artifact_recoveries WHERE project_id=? AND project_revision=? AND task_id=? AND task_revision='v2' LIMIT 2`).bind(p.id,p.revision,tasks[key],p.id,p.revision,tasks[key]).all()).results||[];
  if(rows.length!==1||rows[0].artifact_type!==artifactType||!ID.test(rows[0].id||'')||!SHA.test(rows[0].sha256||''))continue;
  const r=rows[0],file=await recoveredTemplateFile(db,r.id,r.sha256);
  if(file?.headers.get('X-ROVOR-Artifact-SHA256')===r.sha256){
   if(key==='inspection'){const template=await file.text();if(validateCreativeAcceptanceChecklist(template))proof[key]={sha:r.sha256,reviewed:false,validatedTemplate:true};}
   else proof[key]={sha:r.sha256,reviewed:false};
  }
 }
 for(const [key,profile] of [['composite','product_composite_handoff'],['motion','product_motion']]){
  const rows=(await db.prepare(`SELECT t.id,a.sha256 FROM hud_project_terminal_links_v4 l
      JOIN hud_public_terminal_tasks_v4 t ON t.id=l.task_id AND t.state='complete' AND t.operation='blender_studio_scene'
      JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id AND a.artifact_id=t.artifact_id AND a.sha256=l.sha256 AND t.artifact_digest='sha256:'||a.sha256 AND a.state='saved'
      WHERE l.project_id=? AND ${profileSql('t')}=? AND a.saved_at BETWEEN 1 AND ? ORDER BY a.saved_at DESC LIMIT 1`).bind(p.id,profile,now).all()).results||[];
  if(rows.length!==1||!ID.test(rows[0].id||'')||!SHA.test(rows[0].sha256||''))continue;
  const r=rows[0],file=await terminalArchiveFile(db,r.id,r.sha256);
  if(file?.headers.get('X-ROVOR-Artifact-SHA256')===r.sha256)proof[key]={sha:r.sha256,reviewed:false};
 }
 return creativeProgressFromEvidence(proof);
}
