import {validTerminalProfile,profileSql,publicProfile,CHARACTER_PROFILE} from './blender-profiles.mjs';
import {HOSTED_PRIORITY_DAILY} from './attempt-budget.mjs';
// Explicit existing-key employee tool work; one actual Groq call, followed by
// the same bounded public terminal lane. Artifact receipt is separate from the
// immutable tool-call response; no second model is needed.
import {nativeTerminalPrompt,parseNativeTerminalReceipt} from './native-terminal-tools.mjs';
import {startPublicTerminalTask,readPublicTerminalTask,PUBLIC_TERMINAL_OPERATIONS} from './public-terminal.mjs';
import {terminalArchiveFile} from './terminal-archive.mjs';
import {verifyTerminalPreview} from './terminal-preview.mjs';
import {githubAppConfigured} from './github-app.mjs';
const EMPLOYEES=['Mike','Gus','Hank','Saul','Walter'],ID=/^[a-f0-9]{32}$/,HASH=/^[a-f0-9]{64}$/,DAY=86400000;
const ret=(status,body)=>({status,body}),fail=(status,error)=>ret(status,{error});
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
const query=`SELECT n.*,${profileSql('n')} AS scene_profile,j.state AS job_state,j.error_code,j.prompt,j.output,j.output_sha256,j.finished_at,j.human_review,
 u.provider,u.requested_model,u.actual_model,u.tokens_input,u.tokens_output,u.cost_usd,u.recorded_at,u.request_id,c.authorized_at,t.id AS terminal_id,
 z.active,z.approved_at,z.expires_at AS series_expires_at,g.enabled FROM hud_native_terminal_requests_v2 n
 JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id
 LEFT JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model
 LEFT JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model
 LEFT JOIN hud_public_terminal_tasks_v4 t ON t.id=n.id AND t.operation=n.operation
 JOIN hud_cloud_workforce_series z ON z.id=1 JOIN hud_cloud_workforce_control g ON g.id=1`;
const validCall=async r=>r.job_state==='needs_review'&&r.error_code==='native_tool_call_recorded'&&r.human_review==='not_recorded'&&r.prompt===nativeTerminalPrompt(r.operation)&&
 r.provider==='groq'&&r.requested_model==='groq/openai/gpt-oss-20b'&&r.actual_model==='openai/gpt-oss-20b'&&r.cost_usd===0&&r.tokens_input>0&&r.tokens_output>0&&
 r.recorded_at===r.finished_at&&typeof r.request_id==='string'&&r.request_id.length>0&&r.authorized_at>0&&r.authorized_at<=r.finished_at&&
 HASH.test(r.output_sha256||'')&&await hash(r.output)===r.output_sha256&&!!parseNativeTerminalReceipt(r.output,r.operation);
const live=(r,now)=>r.enabled===1&&r.active===1&&r.series_approved_at===r.approved_at&&r.series_expires_at>now&&r.expires_at>now;
async function receipt(env,r,now,send){
 const verified=await validCall(r),base={source:'github_employee_terminal',task_id:r.id,operation:r.operation,employee:r.employee,job_id:r.job_id,
  inference_used:verified,external_publication:false,...(publicProfile(r.scene_profile)?{profile:r.scene_profile}:{}),...(verified?{provider:r.provider,tokens_input:r.tokens_input,tokens_output:r.tokens_output,cost_usd:0,tool_call_sha256:r.output_sha256}:{})};
 if(!r.terminal_id)return {...base,state:r.job_state==='uncertain'||r.job_state==='needs_review'&&!verified?'uncertain':r.job_state==='failed'||!live(r,now)?'failed':verified?'running':r.job_state==='running'?'running':'submitted'};
 if(!verified)return {...base,state:'uncertain'};
 const task=await readPublicTerminalTask(env,r.id,now,send);
 if(task.status!==200||task.body.operation!==r.operation||(task.body.profile||'orbital')!==r.scene_profile)return {...base,state:'uncertain'};
 const t=task.body;
 // Do not hand a purported output to the employee merely because Actions
 // listed a remote archive. The durable exact ZIP must pass the real parser.
 if(t.state==='complete'){
  if(!HASH.test(t.artifact_sha256||'')||!t.archive_url)return {...base,state:'running',run_url:t.run_url};
  const file=await terminalArchiveFile(env.DB,r.id,t.artifact_sha256);
  try{if(!file)throw Error('not_saved');await verifyTerminalPreview(new Uint8Array(await file.arrayBuffer()),{id:r.id,sha:t.artifact_sha256,operation:r.operation,commit:t.source_commit,profile:publicProfile(r.scene_profile)});}
  catch{return {...base,state:'uncertain',run_url:t.run_url};}
 }
 return {...t,...base};
}
export async function queueNativeTerminal(env,body,now=Date.now(),send=fetch){
 if(!body||!['employee,operation','employee,operation,profile'].includes(Object.keys(body).sort().join(','))||!validTerminalProfile(body)||!(EMPLOYEES.includes(body.employee)||body.employee==='Gale'&&body.operation==='blender_studio_scene')||!PUBLIC_TERMINAL_OPERATIONS.includes(body.operation))return fail(400,'terminal_invalid_operation');
 if(env.ROVOR_GITHUB_PATCH_ENABLED!=='true'||!githubAppConfigured(env))return fail(503,'terminal_github_not_configured');
 const db=env.DB,id=nonce(),job='gc-native-terminal-'+id,operation=body.operation,profile=body.profile||'orbital';
 try{
  const previous=await db.prepare(query+' WHERE n.operation=? AND n.employee=? AND '+profileSql('n')+'=? AND n.created_at>=? ORDER BY n.created_at DESC LIMIT 1').bind(operation,body.employee,profile,now-DAY).first();
  if(previous)return ret(200,await receipt(env,previous,now,send));
  const x=await db.batch([db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
   SELECT ?,?,?,'plan','Create authorized public terminal deliverable',?,z.source_commit,'v2',?,'queued','not_recorded'
   FROM hud_cloud_workforce_series z WHERE z.id=1 AND z.active=1 AND z.expires_at>? AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
    AND EXISTS(SELECT 1 FROM hud_native_terminal_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
    AND NOT EXISTS(SELECT 1 FROM hud_native_terminal_requests_v2 n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id WHERE n.expires_at>? AND (j.state IN ('queued','running','uncertain') OR j.state='needs_review' AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 t WHERE t.id=n.id)))
    AND NOT EXISTS(SELECT 1 FROM hud_native_terminal_requests_v2 n WHERE n.operation=? AND ${profileSql('n')}=? AND n.created_at>=?)
    AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 t WHERE t.created_at>=? AND ((t.operation=? AND ${profileSql('t')}=?) OR t.state IN ('dispatching','submitted','running','uncertain')))
    AND (SELECT COUNT(*) FROM hud_public_terminal_tasks_v4 WHERE created_at>=?)<3
    AND ((SELECT COUNT(*) FROM hud_public_terminal_tasks_v4 WHERE created_at>=?)<2 OR NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 t JOIN hud_native_terminal_requests_v2 n ON n.id=t.id WHERE t.created_at>=?))
    AND ((SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE started_at>=?)+(SELECT COUNT(*) FROM (SELECT rejected_at FROM hud_hosted_workforce_rejections WHERE rerouted=1 UNION ALL SELECT rejected_at FROM hud_hosted_retry_history) WHERE rejected_at>=?))<${HOSTED_PRIORITY_DAILY}`)
   .bind(job,job,body.employee,nativeTerminalPrompt(operation),now,now,now-120000,now,now,operation,profile,now-DAY,now-DAY,operation,profile,now-DAY,now-DAY,now-DAY,now-DAY,now-DAY),
   db.prepare(`INSERT INTO hud_native_terminal_requests_v2(id,job_id,operation,employee,created_at,series_approved_at,expires_at)
    SELECT ?,?,?,?,?,z.approved_at,MIN(z.expires_at,?) FROM hud_cloud_workforce_series z WHERE z.id=1 AND changes()=1 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j WHERE j.id=? AND j.state='queued')`).bind(id,job,operation,body.employee,now,now+DAY,job),...(publicProfile(profile)?[profile===CHARACTER_PROFILE?db.prepare(`INSERT INTO hud_blender_character_profiles(id)
    SELECT ? WHERE changes()=1 AND EXISTS(SELECT 1 FROM hud_native_terminal_requests_v2 WHERE id=?)`).bind(id,id):db.prepare(`INSERT INTO hud_blender_scene_profiles(id,profile)
    SELECT ?,? WHERE changes()=1 AND EXISTS(SELECT 1 FROM hud_native_terminal_requests_v2 WHERE id=?)`).bind(id,profile,id)]:[])]);
  if(x.some(v=>v.meta?.changes!==1))return fail(409,'terminal_employee_unavailable_or_cap');
  return ret(202,{source:'github_employee_terminal',task_id:id,operation,employee:body.employee,job_id:job,...(publicProfile(profile)?{profile}:{}),state:'submitted',inference_used:false,external_publication:false});
 }catch{return fail(503,'terminal_employee_unconfirmed');}
}
export async function readNativeTerminal(env,id,now=Date.now(),send=fetch){
 if(!ID.test(id||''))return null;
 try{const r=await env.DB.prepare(query+' WHERE n.id=?').bind(id).first();return r?ret(200,await receipt(env,r,now,send)):null;}
 catch{return fail(503,'terminal_employee_unconfirmed');}
}
export async function maintainNativeTerminal(env,now=Date.now(),send=fetch){
 const r=await env.DB.prepare(query+" WHERE t.id IS NULL AND g.enabled=1 AND z.active=1 AND n.series_approved_at=z.approved_at AND n.expires_at>? AND z.expires_at>? AND j.state='needs_review' ORDER BY n.created_at LIMIT 1").bind(now,now).first();
 if(!r||!live(r,now)||!await validCall(r))return null;
 return startPublicTerminalTask(env,{operation:r.operation,...(publicProfile(r.scene_profile)?{profile:r.scene_profile}:{})},now,send,false,{id:r.id,hash:r.output_sha256});
}
export async function listNativeTerminal(env,now=Date.now(),send=fetch){
 const {results}=await env.DB.prepare(query+' ORDER BY n.created_at DESC LIMIT 2').all();
 return Promise.all((results||[]).map(r=>receipt(env,r,now,send)));
}
