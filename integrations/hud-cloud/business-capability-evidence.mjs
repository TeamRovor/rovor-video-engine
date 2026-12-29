// Derive the operating system's existing toolchain checkpoint from actual
// saved work. No new inference, network fetch, file mutation, project revision,
// approval, or tool grant is performed by this read-only evidence check.
import {terminalArchiveFile} from './terminal-archive.mjs';
import {nativePythonFile,readNativePython} from './native-python.mjs';
import {publicResearchPrompt} from './public-research.mjs';
import {supervisorReviewProofSql,supervisorRequiresCorrectionSql,ownerArtifactRejectedSql} from './supervisor-policy.mjs';

export const BUSINESS_CAPABILITY_PROJECT='a8c81b20-2dd6-4cf6-a839-881339d22901';
const SHA=/^[a-f0-9]{64}$/;
const safeTime=(v,now)=>Number.isSafeInteger(v)&&v>0&&v<=now;
const proof=v=>typeof v==='string'&&SHA.test(v);
export function businessCapabilityProgress({terminal,reference,document,projectLink,site}={}){
 const missing=[];
 for(const [label,digest] of [['terminal build',terminal],['public research',reference],['editable document',document],['project link',projectLink]])if(!proof(digest))missing.push(label);
 if(missing.length)return {state:'blocked',next:'Still need verified evidence: '+missing.join(', ')+'.',sha:null};
 return {state:'verified',next:'Terminal build, public reference research, editable document and project link verified.'+(site?' Latest public site check passed.':'')+' Private app access is separate.',sha:document};
}
export async function businessCapabilityEvidence(db,p,now){
 if(p?.id!==BUSINESS_CAPABILITY_PROJECT||p.stage!=='active'||!Number.isSafeInteger(p.revision)||p.revision<1||!safeTime(now,now))return businessCapabilityProgress();
 const evidence={};
 // Exact archived website starter from a real completed public workflow.
 const terminal=await db.prepare(`SELECT t.id,a.sha256 FROM hud_public_terminal_tasks_v4 t JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id AND a.artifact_id=t.artifact_id AND a.sha256=substr(t.artifact_digest,8) AND a.bytes=t.artifact_bytes
  WHERE t.operation='website_starter_kit' AND t.state='complete' AND t.run_id>0 AND t.artifact_id>0 AND length(t.commit_sha)=40 AND a.state='saved' AND a.saved_at BETWEEN 1 AND ? ORDER BY a.saved_at DESC LIMIT 1`).bind(now).first();
 if(terminal&&proof(terminal.sha256)){
  const f=await terminalArchiveFile(db,terminal.id,terminal.sha256);
  if(f?.headers.get('X-ROVOR-Artifact-SHA256')===terminal.sha256)evidence.terminal=terminal.sha256;
 }
 // Reuse the existing fixed-source fact validator. A saved verified source
 // reference is factual evidence of that tool, not current unrestricted web access.
 const research=(await db.prepare("SELECT id,topic,started_at,finished_at,report FROM hud_public_research_receipts WHERE finished_at BETWEEN 1 AND ? ORDER BY finished_at DESC LIMIT 8").bind(now).all()).results||[];
 for(const row of research){try{
  const r=JSON.parse(row.report);
  if(r.topic===row.topic&&safeTime(row.started_at,now)&&r.observed_at>=row.started_at&&r.observed_at<=row.finished_at&&publicResearchPrompt({...r,id:row.id})&&proof(r.sha256)){evidence.reference=r.sha256;break;}
 }catch{}}
 // The exact independently accepted native deliverable also proves the
 // associated current project link. Recheck both receipts and actual file.
 const docs=(await db.prepare(`SELECT n.id,n.job_id,x.artifact_sha256
  FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete'
  JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id AND j.state='needs_review' AND j.human_review<>'failed'
  JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=n.project_id
  JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256 AND sr.project_id=n.project_id AND sr.project_revision=n.project_revision AND sr.series_approved_at=n.series_approved_at
  JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted'
  WHERE n.project_id=? AND n.project_revision=? AND n.artifact_type IN ('csv','html')
  AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorRequiresCorrectionSql('sr','w')}
  AND NOT ${ownerArtifactRejectedSql('j','x.artifact_sha256')}
  ORDER BY x.finished_at DESC LIMIT 8`).bind(p.id,p.revision).all()).results||[];
 for(const row of docs){
  if(!proof(row.artifact_sha256))continue;
  const receipt=await readNativePython({DB:db},row.id,now),r=receipt.body;
  if(receipt.status!==200||r?.state!=='complete'||r.inference_used!==true||r.cost_usd!==0||r.job_id!==row.job_id||r.artifact_sha256!==row.artifact_sha256)continue;
  const f=await nativePythonFile(db,row.id,row.artifact_sha256,false,now);
  if(f?.headers.get('X-ROVOR-Artifact-SHA256')===row.artifact_sha256){evidence.document=row.artifact_sha256;evidence.projectLink=row.artifact_sha256;break;}
 }
 // Existing scheduled public website observation, never fetch again just
 // to display progress. A prefix or stale report does not prove full status.
 const row=await db.prepare(`SELECT started_at,finished_at,report FROM hud_website_tool_receipts WHERE actor='worker' AND finished_at BETWEEN ? AND ?
  AND CASE WHEN json_valid(report) THEN json_extract(report,'$.tool')='website.inspect_home' ELSE 0 END ORDER BY finished_at DESC LIMIT 1`).bind(now-86400000,now).first();
 if(row)try{
  const r=JSON.parse(row.report);
  evidence.site=r.source==='rovor_public_website_tool'&&r.tool==='website.inspect_home'&&r.state==='inspected'&&r.http_status===200&&r.head_complete===true&&['https://rovordigital.com/','https://www.rovordigital.com/'].includes(r.final_url)&&safeTime(row.started_at,now)&&r.observed_at>=row.started_at&&r.observed_at<=row.finished_at&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&proof(r.sha256);
 }catch{}
 return businessCapabilityProgress(evidence);
}
