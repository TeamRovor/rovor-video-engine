// The client handoff checkpoint only reflects actual current-project files.
// It cannot authorize, inspect or fabricate a client's private assets.
import {CROSSWALK_TASK} from './native-python-tools.mjs';
import {nativePythonFile,readNativePython} from './native-python.mjs';
import {recoveredTemplateFile} from './recovered-templates.mjs';
import {objectiveDependencyAdmissionSql} from './objective-dependencies.mjs';
import {supervisorQualityRule} from './supervisor-quality.mjs';
import {supervisorReviewProofSql,supervisorRequiresCorrectionSql,ownerArtifactRejectedSql} from './supervisor-policy.mjs';
export const CLIENT_MEDIA_PROJECT='1cefd927-4346-4b7e-8fe0-0c84b77a51a1';
const sources=new Set(['rovor-video-asset-manifest-20261228','rovor-video-export-qc-20261228']);
const sha=/^[a-f0-9]{64}$/;
const missing=()=>({state:'blocked',next:'Verify the media manifest, export checklist and independently reviewed handoff crosswalk.',sha:null});
export async function verifiedClientMediaHandoffFiles(db,p,now){
 if(p?.id!==CLIENT_MEDIA_PROJECT||p.stage!=='active'||!Number.isSafeInteger(p.revision)||p.revision<1||!Number.isSafeInteger(now)||now<1)return null;
 const rows=(await db.prepare(`SELECT n.id,n.job_id,x.artifact_sha256,d.evidence,a.series_approved_at
  FROM hud_project_objective_assignments a
  JOIN hud_project_revisions pr ON pr.id=a.project_id AND pr.revision=a.project_revision AND pr.stage='active' AND pr.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=pr.id)
  JOIN hud_native_python_requests n ON n.job_id=a.job_id AND n.project_id=a.project_id AND n.project_revision=a.project_revision AND n.series_approved_at=a.series_approved_at
  JOIN hud_native_python_effective_attempts x ON x.id=n.id AND x.state='complete' AND x.finished_at BETWEEN 1 AND ?
  JOIN hud_cloud_workforce_jobs j ON j.id=a.job_id AND j.task_id=a.task_id AND j.revision=a.task_revision AND j.source_commit=a.source_commit AND j.state='needs_review' AND j.human_review<>'failed'
  JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=a.project_id
  JOIN hud_project_objective_dependency_receipts d ON d.job_id=a.job_id
  JOIN hud_supervisor_reviews sr ON sr.parent_job_id=j.id AND sr.parent_output_sha256=j.output_sha256 AND sr.artifact_sha256=x.artifact_sha256 AND sr.project_id=a.project_id AND sr.project_revision=a.project_revision AND sr.series_approved_at=a.series_approved_at
  JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id AND w.error_code='walter_accepted'
  WHERE a.project_id=? AND a.project_revision=? AND a.task_id=? AND n.artifact_type='csv'
  AND json_array_length(d.evidence)=2 AND ${objectiveDependencyAdmissionSql('a')}
  AND ${supervisorReviewProofSql('sr')} AND NOT ${supervisorRequiresCorrectionSql('sr','w')} AND NOT ${ownerArtifactRejectedSql('j','x.artifact_sha256')}
  ORDER BY x.finished_at DESC LIMIT 4`).bind(now,p.id,p.revision,CROSSWALK_TASK).all()).results||[];
 for(const row of rows){
  try{
   const deps=JSON.parse(row.evidence);
   if(!sha.test(row.artifact_sha256)||!Array.isArray(deps)||deps.length!==2||new Set(deps.map(x=>x.task_id)).size!==2||deps.some(x=>!sources.has(x.task_id)||x.project!==p.id||!sha.test(x.sha)))continue;
   let valid=true;const verified=[];
   for(const dep of deps){
    const file=dep.kind==='recovered'?await recoveredTemplateFile(db,dep.id,dep.sha):dep.kind==='native'?await nativePythonFile(db,dep.id,dep.sha,false,now):null;
    if(file?.headers.get('X-ROVOR-Artifact-SHA256')!==dep.sha){valid=false;break;}
    const text=await file.text();if(supervisorQualityRule(dep.task_id,text)){valid=false;break;}
    verified.push({task_id:dep.task_id,id:dep.id,job_id:dep.job_id,sha:dep.sha,path:(dep.kind==='recovered'?'recovered/':'python/')+dep.id+'.csv',text});
   }
   if(!valid)continue;
   const receipt=await readNativePython({DB:db},row.id,now),r=receipt.body;
   if(receipt.status!==200||r?.state!=='complete'||r.job_id!==row.job_id||r.artifact_sha256!==row.artifact_sha256||r.inference_used!==true||r.cost_usd!==0)continue;
   const file=await nativePythonFile(db,row.id,row.artifact_sha256,false,now);
   if(file?.headers.get('X-ROVOR-Artifact-SHA256')!==row.artifact_sha256)continue;
   const text=await file.text();if(supervisorQualityRule(CROSSWALK_TASK,text))continue;
   return {series_approved_at:row.series_approved_at,dependencies:verified,crosswalk:{task_id:CROSSWALK_TASK,id:row.id,job_id:row.job_id,sha:row.artifact_sha256,path:'python/'+row.id+'.csv',text}};
  }catch{}
 }
 return null;
}
export async function clientMediaHandoffEvidence(db,p,now){
 const proof=await verifiedClientMediaHandoffFiles(db,p,now);
 return proof?{state:'verified',next:'Use the manifest, export checklist and crosswalk together. Actual client media and approvals remain unverified.',sha:proof.crosswalk.sha}:missing();
}
