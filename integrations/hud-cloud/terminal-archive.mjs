// Retain exact, already completed public terminal ZIPs in the existing private
// D1. No new runs, inference, paid storage, upload of private files or arbitrary
// URL. GitHub artifact API returns a short-lived storage redirect; never send
// the installation token to the redirected host.
// https://docs.github.com/en/rest/actions/artifacts#download-an-artifact
// https://docs.github.com/en/actions/reference/runners/github-hosted-runners
import {profileSql,publicProfile} from './blender-profiles.mjs';
import {mintGithubTerminalReadToken} from './github-app.mjs';
const API='https://api.github.com/repos/TeamRovor/rovor-video-engine/actions/artifacts/';
const ID=/^[a-f0-9]{32}$/,HASH=/^[a-f0-9]{64}$/,MAX=131072,BLENDER_MAX=2097152,CAP=128,RETRY=300000;
const maxFor=op=>op==='blender_studio_scene'?BLENDER_MAX:MAX;
const digest=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),x=>x.toString(16).padStart(2,'0')).join('');
const positive=n=>Number.isSafeInteger(n)&&n>0;
export function safeArtifactLocation(raw){
 try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&u.href.length<=4096&&
 (u.hostname==='results-receiver.actions.githubusercontent.com'||/^productionresultssa[a-z0-9-]*\.blob\.core\.windows\.net$/.test(u.hostname))?u.href:null;}catch{return null;}
}
async function exactBytes(response,n,max=MAX){
 if(response.status!==200||!response.body||!positive(n)||n>max)throw Error('archive_unavailable');
 const length=response.headers.get('Content-Length');if(length!==null&&Number(length)!==n){await response.body.cancel();throw Error('archive_length');}
 const reader=response.body.getReader(),out=new Uint8Array(n);let at=0;
 try{for(;;){const part=await reader.read();if(part.done)break;if(at+part.value.length>n)throw Error('archive_length');out.set(part.value,at);at+=part.value.length;}}
 finally{await reader.cancel().catch(()=>{});}
 if(at!==n||n<22||out[0]!==0x50||out[1]!==0x4b||out[2]!==3||out[3]!==4)throw Error('archive_bytes');
 return out;
}
const encode=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
const decode=s=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
export async function archiveTerminalArtifact(env,now=Date.now(),send=fetch,taskId=null){
 if(!positive(now)||taskId!==null&&!ID.test(taskId))return false;
 const db=env.DB;
 const scan=state=>db.prepare("INSERT INTO hud_public_terminal_archive_scan(id,observed_at,state) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET observed_at=excluded.observed_at,state=excluded.state WHERE observed_at<=excluded.observed_at").bind(now,state).run();
 let candidate,claim;
 try{
 await scan('scanning');
 // One attempt per wake, bounded total lifetime storage, no deletion of
 // distinct saved outputs. A definitive failure is not retried indefinitely.
 candidate=await db.prepare(`SELECT t.id,t.operation,t.commit_sha,t.artifact_id,t.artifact_bytes,t.artifact_digest,${profileSql('t')} AS scene_profile
  FROM hud_public_terminal_tasks_v4 t LEFT JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id
  LEFT JOIN hud_public_terminal_archive_diagnostics_v4 d ON d.task_id=t.id
  WHERE t.state='complete' AND (? IS NULL OR t.id=?) AND t.artifact_expires_at>? AND t.artifact_bytes BETWEEN 22 AND CASE WHEN t.operation='blender_studio_scene' THEN ? ELSE 131072 END
   AND (a.task_id IS NULL OR (a.state='pending' AND a.attempts<3 AND (a.next_at<=? OR d.task_id IS NULL AND a.next_at BETWEEN ? AND ?)))
  ORDER BY t.updated_at,t.id LIMIT 1`).bind(taskId,taskId,now,BLENDER_MAX,now,now+600000,now+1500000).first();
 if(!candidate||!ID.test(candidate.id||'')||!positive(candidate.artifact_id)||!/^sha256:[a-f0-9]{64}$/.test(candidate.artifact_digest||'')){await scan('no_candidate');return false;}
 const sha=candidate.artifact_digest.slice(7);
 await db.prepare(`INSERT OR IGNORE INTO hud_public_terminal_archives_v4(task_id,artifact_id,sha256,bytes,attempts,next_at,state)
  SELECT ?,?,?,?,0,?,'pending' WHERE (SELECT COUNT(*) FROM hud_public_terminal_archives_v4)<?`).bind(candidate.id,candidate.artifact_id,sha,candidate.artifact_bytes,now,CAP).run();
 claim=await db.prepare(`UPDATE hud_public_terminal_archives_v4 SET attempts=attempts+1,next_at=?
 WHERE task_id=? AND artifact_id=? AND sha256=? AND bytes=? AND state='pending' AND attempts<3 AND (next_at<=? OR next_at BETWEEN ? AND ? AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_archive_diagnostics_v4 d WHERE d.task_id=hud_public_terminal_archives_v4.task_id)) RETURNING task_id`)
 .bind(now+RETRY,candidate.id,candidate.artifact_id,sha,candidate.artifact_bytes,now,now+600000,now+1500000).first();
 if(!claim){await scan('reservation_blocked');return false;}
 await scan('attempted');
 }catch{try{await scan('failed_before_reservation');}catch{}return false;}
 const sha=candidate.artifact_digest.slice(7);
 const mark=stage=>db.prepare(`INSERT INTO hud_public_terminal_archive_diagnostics_v4(task_id,stage,observed_at) VALUES(?,?,?) ON CONFLICT(task_id) DO UPDATE SET stage=excluded.stage,observed_at=excluded.observed_at WHERE observed_at<=excluded.observed_at`).bind(candidate.id,stage,now).run();
 let stage='app_token';
 try{
  const token=await mintGithubTerminalReadToken(env,now,send);
  stage='github_redirect';const response=await send(API+candidate.artifact_id+'/zip',{method:'GET',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'ROVOR-Terminal-Archive'}});
  if(response.status!==302){await response.body?.cancel();throw Error('archive_redirect_unverified');}
  stage='storage_location';const target=safeArtifactLocation(response.headers.get('Location'));await response.body?.cancel();
  if(!target)throw Error('archive_redirect_unverified');
  stage='storage_fetch';const bytes=await exactBytes(await send(target,{method:'GET',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{Accept:'application/zip'}}),candidate.artifact_bytes,maxFor(candidate.operation));
  stage='archive_digest';if(await digest(bytes)!==sha)throw Error('archive_digest');
  if(candidate.operation==='blender_studio_scene'){const {verifyTerminalPreview}=await import('./terminal-preview.mjs');await verifyTerminalPreview(bytes,{id:candidate.id,operation:candidate.operation,commit:candidate.commit_sha,sha,profile:publicProfile(candidate.scene_profile)});}
  stage='private_write';const r=await db.prepare(`UPDATE hud_public_terminal_archives_v4 SET state='saved',saved_at=?,content_b64=?
   WHERE task_id=? AND state='pending' AND artifact_id=? AND sha256=? AND bytes=?`).bind(now,encode(bytes),candidate.id,candidate.artifact_id,sha,bytes.length).run();
  if(r.meta?.changes!==1)throw Error('archive_write');
  if(candidate.operation==='blender_studio_scene')await db.prepare(`INSERT OR IGNORE INTO hud_project_terminal_links_v4(project_id,task_id,sha256,project_revision,linked_at)
   SELECT p.id,?,?,p.revision,? FROM hud_project_revisions p WHERE p.id='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1' AND p.stage='active' AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id)`).bind(candidate.id,sha,now).run();
  await mark('saved');await scan('saved');return true;
 }catch(error){try{await mark(['archive_length','archive_bytes'].includes(error?.message)?error.message:stage);}catch{}return false;}
}
export async function terminalArchiveFile(db,id,sha){
 if(!ID.test(id||'')||!HASH.test(sha||''))return null;
 const row=await db.prepare("SELECT a.bytes,a.content_b64,t.operation FROM hud_public_terminal_archives_v4 a JOIN hud_public_terminal_tasks_v4 t ON t.id=a.task_id AND t.artifact_id=a.artifact_id AND t.artifact_digest='sha256:'||a.sha256 WHERE a.task_id=? AND a.sha256=? AND a.state='saved'").bind(id,sha).first();
 if(!row||!positive(row.bytes)||row.bytes>maxFor(row.operation)||typeof row.content_b64!=='string'||row.content_b64.length>Math.ceil(maxFor(row.operation)/3)*4)return null;
 try{const bytes=decode(row.content_b64);if(bytes.length!==row.bytes||await digest(bytes)!==sha||!['website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene'].includes(row.operation))return null;
 return new Response(bytes,{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="rovor-'+row.operation+'.zip"','X-ROVOR-Artifact-SHA256':sha,'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'}});
 }catch{return null;}
}

// Begin the same bounded, digest-checked archive when a signed-in browser
// discovers a finished Blender or logo-motion job. No new job, model, or second dispatch;
// periodic maintenance still owns retries and unattended recovery.
const expeditedArchives=new Set();
export function deferCompletedBlenderArchive(env,result,now,send,defer){
 const r=result?.body,id=r?.task_id;
 const ready=r?.operation==='blender_studio_scene'&&r.state==='running'||r?.operation==='brand_motion_clip'&&r.state==='complete';
 if(typeof defer!=='function'||result?.status!==200||!ready||
  !['github_public_terminal','github_employee_terminal'].includes(r.source)||
  !ID.test(id||'')||!HASH.test(r.artifact_sha256||'')||!positive(r.artifact_bytes)||r.artifact_bytes>maxFor(r.operation)||
  r.archive_url||(r.archive_attempts??0)!==0||expeditedArchives.has(id))return false;
 expeditedArchives.add(id);
 const promise=archiveTerminalArtifact(env,now,send,id).catch(()=>false).finally(()=>expeditedArchives.delete(id));
 try{defer(promise);}catch{}
 return true;
}
