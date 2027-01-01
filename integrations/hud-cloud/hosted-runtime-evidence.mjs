import {supervisorReviewProofSql,supervisorQualityFindingSql} from './supervisor-receipt-proof.mjs';
import {readWorkforceLearning} from './workforce-receipt-learning.mjs';
// Accept only a numeric fixed-shape sample from the authenticated companion.
// Store one latest row and never elevate telemetry into job/route admission.
const keys=['version','rss_bytes','heap_used_bytes','uptime_seconds','cpu_millicores','cpu_interval_ms','cgroup_memory_bytes','cgroup_limit_bytes'];
const cap=2**40,number=(n,max,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const source='registered_railway_worker_process';
const exact=(v,fields)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k));
const nullable=(v,max,min=0)=>v===null||number(v,max,min);
export function validKernelPressure(v){
 const fields=['scope','swappiness','interval_ms','steal_basis_points','swap_in_pages','swap_out_pages','mem_available_kib','swap_total_kib','swap_free_kib'];
 if(!exact(v,fields)||v.scope!=='container_procfs'||!nullable(v.swappiness,200)||!nullable(v.interval_ms,180000,1000)||
  !nullable(v.steal_basis_points,10000)||!nullable(v.swap_in_pages,Number.MAX_SAFE_INTEGER)||!nullable(v.swap_out_pages,Number.MAX_SAFE_INTEGER)||
  !nullable(v.mem_available_kib,cap)||!nullable(v.swap_total_kib,cap)||!nullable(v.swap_free_kib,cap)||
  v.interval_ms===null&&[v.steal_basis_points,v.swap_in_pages,v.swap_out_pages].some(n=>n!==null)||
  v.swap_total_kib!==null&&v.swap_free_kib!==null&&v.swap_free_kib>v.swap_total_kib)return null;
 return Object.fromEntries(fields.map(k=>[k,v[k]]));
}
export function validGatewayHeartbeat(v){
 const fields=['observed_at','endpoint','http_status','latency_ms',...(v&&Object.hasOwn(v,'mode')?['mode']:[])];
 if(!exact(v,fields)||!number(v.observed_at,Number.MAX_SAFE_INTEGER,1)||!['health','models'].includes(v.endpoint)||
  !nullable(v.http_status,599,100)||!number(v.latency_ms,30000)||
  Object.hasOwn(v,'mode')&&(!['idle_probe','catalog_read'].includes(v.mode)||v.mode==='catalog_read'&&v.endpoint!=='models'))return null;
 return Object.fromEntries(fields.map(k=>[k,v[k]]));
}

export function validGatewayProcess(v){
 const fields=['observed_at','rss_bytes','heap_used_bytes','heap_total_bytes','external_bytes','uptime_seconds','event_loop_stalls','max_stall_ms'];
 if(!exact(v,fields)||!number(v.observed_at,Number.MAX_SAFE_INTEGER,1)||
  ![v.rss_bytes,v.heap_used_bytes,v.heap_total_bytes,v.external_bytes].every(n=>number(n,cap))||
  v.heap_used_bytes>v.heap_total_bytes||!number(v.uptime_seconds,315360000)||
  !nullable(v.event_loop_stalls,Number.MAX_SAFE_INTEGER)||!nullable(v.max_stall_ms,86400000)||
  (v.event_loop_stalls===null)!==(v.max_stall_ms===null))return null;
 return Object.fromEntries(fields.map(k=>[k,v[k]]));
}
export function validHostedRuntime(sample){
 if(!sample||typeof sample!=='object'||Array.isArray(sample)||Object.keys(sample).some(k=>!keys.includes(k)&&!['kernel_pressure','gateway_heartbeat','gateway_process'].includes(k))||keys.some(k=>!Object.hasOwn(sample,k))||
  sample.version!==1||!number(sample.rss_bytes,cap)||!number(sample.heap_used_bytes,cap)||!number(sample.uptime_seconds,315360000)||
  !((sample.cpu_millicores===null&&sample.cpu_interval_ms===null)||(number(sample.cpu_millicores,64000)&&number(sample.cpu_interval_ms,180000,1000)))||
  !((sample.cgroup_memory_bytes===null&&sample.cgroup_limit_bytes===null)||(number(sample.cgroup_memory_bytes,cap)&&number(sample.cgroup_limit_bytes,cap,1))))return null;
 const pressure=Object.hasOwn(sample,'kernel_pressure')?validKernelPressure(sample.kernel_pressure):null;
 const gateway=Object.hasOwn(sample,'gateway_heartbeat')?validGatewayHeartbeat(sample.gateway_heartbeat):null;
 const process=Object.hasOwn(sample,'gateway_process')?validGatewayProcess(sample.gateway_process):null;
 if(Object.hasOwn(sample,'kernel_pressure')&&!pressure||Object.hasOwn(sample,'gateway_heartbeat')&&!gateway||Object.hasOwn(sample,'gateway_process')&&!process)return null;
 return {...Object.fromEntries(keys.map(k=>[k,sample[k]])),...(pressure?{kernel_pressure:pressure}:{}),...(gateway?{gateway_heartbeat:gateway}:{}),...(process?{gateway_process:process}:{})};
}
export async function recordHostedRuntime(db,sample,now){
 const clean=validHostedRuntime(sample);if(!clean||!number(now,Number.MAX_SAFE_INTEGER,1)||(clean.gateway_heartbeat?.observed_at>now+5000||clean.gateway_process?.observed_at>now+5000))return false;
 const json=JSON.stringify(clean);
 const result=await db.prepare(`INSERT INTO hud_hosted_runtime_sample(id,observed_at,sample) VALUES(1,?,?)
   ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at,sample=excluded.sample
   WHERE observed_at<=excluded.observed_at-60000`).bind(now,json).run();
 if(result.meta?.changes!==1)return false;
 const row=await db.prepare('SELECT observed_at,sample FROM hud_hosted_runtime_sample WHERE id=1').first();
 return row?.observed_at===now&&row.sample===json;
}
export async function readHostedRuntime(db,now){
 const row=await db.prepare('SELECT observed_at,sample FROM hud_hosted_runtime_sample WHERE id=1').first();
 if(!row||!number(row.observed_at,now,1)||now-row.observed_at>180000)return null;
 const clean=validHostedRuntime(JSON.parse(row.sample));
 return clean?{source,observed_at:row.observed_at,...clean}:null;
}

// A read-only observation of the actual hosted worker and scheduler. Missing
// contact minutes are never synthesized; independent approvals are distinct
// from model receipts and from final proof of uninterrupted productivity.
export async function readWorkerContinuity(db,now=Date.now()){
 if(!number(now,Number.MAX_SAFE_INTEGER,1))return {status:400,body:{error:'invalid_continuity_time'}};
 try{
  const first=await db.prepare('SELECT MIN(observed_at) AS first FROM hud_hosted_worker_heartbeat_minutes').first();
  if(!number(first?.first,now,1))return {status:503,body:{error:'continuity_not_yet_observed'}};
  const start=Math.max(now-86400000,first.first);
  const [heartbeat,ticks,work,quality,control,modelLearning,deployed]=await Promise.all([
   db.prepare('SELECT observed_at FROM hud_hosted_worker_heartbeat_minutes WHERE observed_at BETWEEN ? AND ? ORDER BY observed_at LIMIT 1441').bind(start,now).all(),
   db.prepare('SELECT started_at,result_state,http_status FROM hud_cloud_workforce_native_ticks WHERE started_at BETWEEN ? AND ? ORDER BY started_at LIMIT 2000').bind(start,now).all(),
   db.prepare(`WITH exact_receipts AS (SELECT DISTINCT u.job_id,u.recorded_at FROM hud_hosted_workforce_usage u
     JOIN hud_cloud_workforce_jobs j ON j.id=u.job_id AND j.output_sha256=u.output_sha256 AND j.actual_model=u.actual_model AND j.finished_at=u.recorded_at
     JOIN hud_hosted_workforce_claims k ON k.job_id=u.job_id AND k.provider=u.provider AND k.route=u.requested_model AND k.actual_model=u.actual_model AND k.authorized_at BETWEEN 1 AND u.recorded_at
     WHERE u.recorded_at BETWEEN ? AND ? AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0),
     ordered AS (SELECT recorded_at,LAG(recorded_at,1,?) OVER(ORDER BY recorded_at,job_id) previous FROM exact_receipts)
     SELECT COUNT(*) AS free_receipts,MAX(recorded_at) AS last_free_receipt_at,MAX(recorded_at-previous) AS receipt_gap FROM ordered`).bind(start,now,start).first(),
   db.prepare(`SELECT SUM(CASE WHEN w.error_code='walter_accepted' AND NOT ${supervisorQualityFindingSql('sr')} THEN 1 ELSE 0 END) AS accepted,
     SUM(CASE WHEN w.error_code='walter_escalated' OR ${supervisorQualityFindingSql('sr')} THEN 1 ELSE 0 END) AS revisions,
     MAX(CASE WHEN w.error_code='walter_accepted' AND NOT ${supervisorQualityFindingSql('sr')} THEN w.finished_at END) AS last_independent_approval_at
     FROM hud_supervisor_reviews sr JOIN hud_cloud_workforce_jobs w ON w.id=sr.reviewer_id
     WHERE w.finished_at BETWEEN ? AND ? AND ${supervisorReviewProofSql('sr')}`).bind(start,now).first(),
   db.prepare(`SELECT (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1) AS enabled,
     (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='queued') AS queued,
     (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='running') AS running,
     (SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE state='uncertain') AS uncertain`).first(),
   readWorkforceLearning(db,now),
   // Protected release evidence, not GitHub draft creation or a model's
   // self-reported completion. Count only the actual employee source output.
   db.prepare(`WITH exact_deployments AS (SELECT DISTINCT n.job_id,n.deployed_at
    FROM hud_github_native_releases n JOIN hud_github_patch_jobs p ON p.job_id=n.job_id AND p.pr_number=n.pr_number AND p.commit_sha=n.head_sha
    JOIN hud_cloud_workforce_jobs j ON j.id=p.job_id AND j.output_sha256=p.output_sha256 AND j.state='needs_review'
    JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at
    JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
    WHERE n.state='merged' AND length(n.merge_sha)=40 AND n.deployment_run_id>0 AND n.deployed_at BETWEEN ? AND ?
     AND n.finished_at<=n.deployed_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0),
     ordered AS (SELECT deployed_at,LAG(deployed_at,1,?) OVER(ORDER BY deployed_at,job_id) previous FROM exact_deployments)
     SELECT COUNT(*) AS deployed,MAX(deployed_at) AS last_deployed,MAX(deployed_at-previous) AS deployment_gap FROM ordered`).bind(start,now,start).first().catch(()=>null)
  ]);
  const contacts=(heartbeat.results||[]).map(r=>r.observed_at),checks=(ticks.results||[]).map(r=>r.started_at);
  if(!contacts.length||contacts.length>1441||checks.length>2000||![...contacts,...checks].every(x=>number(x,now,start)))throw Error('continuity_unverified');
  const gap=xs=>{let prev=start,max=0;for(const x of xs){max=Math.max(max,x-prev);prev=x;}return Math.max(max,now-prev);};
  const last=contacts.at(-1),workerGap=gap(contacts),schedulerGap=gap(checks);
  const stopped=(ticks.results||[]).filter(r=>r.result_state==='stopped').length;
  const unhealthy=(ticks.results||[]).filter(r=>r.http_status>=500||r.result_state==='runtime_or_store_unavailable').length;
  const duration=now-start,enabled=control?.enabled===1;
  if(![work?.free_receipts,quality?.accepted??0,quality?.revisions??0,control?.queued,control?.running,control?.uncertain].every(x=>number(x,Number.MAX_SAFE_INTEGER)))throw Error('continuity_unverified');
  const lastFree=work.last_free_receipt_at??null,lastApproval=quality?.last_independent_approval_at??null;
  const receiptGap=work.free_receipts?Math.max(work.receipt_gap??0,now-(lastFree??start)):duration;
  const deploymentCount=deployed&&number(deployed.deployed,Number.MAX_SAFE_INTEGER)?deployed.deployed:null,lastDeployment=deployed?.last_deployed??null;
  if((work.free_receipts>0?!number(lastFree,now,start):lastFree!==null)||(quality?.accepted>0?!number(lastApproval,now,start):lastApproval!==null))throw Error('continuity_unverified');
  if(!number(receiptGap,duration)||work.free_receipts>0&&!number(work.receipt_gap,duration))throw Error('continuity_unverified');
  const deploymentEvidence=deploymentCount!==null&&(deploymentCount>0?number(lastDeployment,now,start)&&number(deployed.deployment_gap,duration):lastDeployment===null)?{
   verified_source_deployments:deploymentCount,last_source_deployed_at:lastDeployment,
   largest_source_deployment_gap_ms:deploymentCount?Math.max(deployed.deployment_gap,now-lastDeployment):duration}:{};
  return {status:200,body:{source:'private_worker_continuity',observed_at:now,tracking_started_at:first.first,window_started_at:start,tracked_ms:duration,
   observed_minutes:contacts.length,last_contact_at:last,worker_online:now-last<=120000,largest_worker_gap_ms:workerGap,
   scheduler_checks:checks.length,largest_scheduler_gap_ms:schedulerGap,stopped_checks:stopped,unhealthy_checks:unhealthy,
   verified_24h_contact:enabled&&now-last<=120000&&duration>=86400000&&workerGap<=180000&&schedulerGap<=600000&&stopped===0&&unhealthy===0,
   free_receipts:work.free_receipts,last_free_receipt_at:lastFree,largest_free_result_gap_ms:receiptGap,...deploymentEvidence,independent_approvals:quality.accepted??0,last_independent_approval_at:lastApproval,independent_revisions:quality.revisions??0,
   enabled,queued:control.queued,running:control.running,uncertain:control.uncertain,mac_required:false,model_learning:modelLearning}};
 }catch{return {status:503,body:{error:'continuity_unverified'}};}
}
