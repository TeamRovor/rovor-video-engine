// Fixed public terminal lane. Existing GitHub App scope and workflow, no
// private task text, arbitrary commands, model calls, Mac or paid fallback.
// Reservation is atomic and a lost dispatch receipt is never replayed.
import {validTerminalProfile,profileSql,publicProfile,COMPOSITE_PROFILE,MOTION_PROFILE,PORTRAIT_PROFILE,CHARACTER_PROFILE} from './blender-profiles.mjs';
import {githubAppConfigured,mintGithubPublicTerminalToken,mintGithubTerminalReadToken} from './github-app.mjs';

const REPO='TeamRovor/rovor-video-engine',API='https://api.github.com/repos/'+REPO;
const WORKFLOW='.github/workflows/business-ops.yml',BOT='rovor-cloud-workforce[bot]';
const BLENDER='blender_studio_scene';
const maxArtifact=op=>op===BLENDER?2*1024*1024:1024*1024;
export const PUBLIC_TERMINAL_OPERATIONS=Object.freeze(['website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene']);
const ID=/^[a-f0-9]{32}$/,SHA=/^[a-f0-9]{40}$/,DIGEST=/^sha256:[a-f0-9]{64}$/;
const DAY=86400000,READ_INTERVAL=10000,MAX_BYTES=1024*1024;
const result=(status,body)=>({status,body}),fail=(status,error)=>result(status,{error});
const validId=id=>typeof id==='string'&&ID.test(id);
const validOperation=value=>PUBLIC_TERMINAL_OPERATIONS.includes(value);
const isPositive=id=>Number.isSafeInteger(id)&&id>0;
const validNow=now=>isPositive(now);
const title=(operation,id)=>'ROVOR terminal / '+operation+' / '+id;
const artifactName=(operation,id)=>'rovor-terminal-'+operation+'-'+id;
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
const headers=token=>({Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
 'X-GitHub-Api-Version':'2022-11-28','User-Agent':'ROVOR-Public-Terminal'});
const gate=async db=>(await db.prepare('SELECT enabled FROM hud_cloud_workforce_control WHERE id=1').first())?.enabled===1;
const configured=env=>env?.ROVOR_GITHUB_PATCH_ENABLED==='true'&&githubAppConfigured(env);
const activeBusinessProjectSql=`EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at>?)
 AND EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id='a8c81b20-2dd6-4cf6-a839-881339d22901'
 AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed')`;
const brandCompleteSql="EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE operation='brand_asset_kit' AND state='complete' AND run_id>0 AND artifact_id>0 AND artifact_bytes>0 AND length(artifact_digest)=71)";
const motionCompleteSql="EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 t JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id AND a.artifact_id=t.artifact_id AND a.sha256=substr(t.artifact_digest,8) AND a.bytes=t.artifact_bytes AND a.state='saved' WHERE t.operation='brand_motion_clip' AND t.state='complete' AND t.run_id>0 AND t.artifact_id>0 AND t.artifact_bytes>0 AND length(t.artifact_digest)=71)";
// The project already has independently reviewed website copy. Its next
// missing tool deliverable is editable, offline client-site source, not another
// written plan. Reuse the existing zero-inference terminal recipe; require
// exact source/reviewer links and positive hosted receipts from distinct routes.
const websiteStarterReadySql=`EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs p
 JOIN hud_project_assignment_links l ON l.job_id=p.id AND l.project_id='a8c81b20-2dd6-4cf6-a839-881339d22901'
 JOIN hud_hosted_workforce_usage u ON u.job_id=p.id AND u.output_sha256=p.output_sha256 AND u.actual_model=p.actual_model AND u.recorded_at=p.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0
 JOIN hud_hosted_workforce_claims c ON c.job_id=p.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at BETWEEN 1 AND u.recorded_at
 JOIN hud_cloud_workforce_jobs w ON w.id='wr-'||p.id AND w.task_id=p.id AND w.revision=p.output_sha256 AND w.employee='Walter' AND w.kind='checklist' AND w.state='needs_review' AND w.error_code='walter_accepted' AND w.human_review<>'failed'
 JOIN hud_hosted_workforce_usage v ON v.job_id=w.id AND v.output_sha256=w.output_sha256 AND v.actual_model=w.actual_model AND v.recorded_at=w.finished_at AND v.cost_usd=0 AND v.tokens_input>0 AND v.tokens_output>0 AND v.provider<>u.provider AND length(v.request_id)>0
 JOIN hud_hosted_workforce_claims d ON d.job_id=w.id AND d.provider=v.provider AND d.route=v.requested_model AND d.actual_model=v.actual_model AND d.authorized_at BETWEEN 1 AND v.recorded_at
 WHERE p.id IN ('gc-biz-client-website-copy-v1','gc-biz-client-website-copy-schema-v1','gc-biz-social-content-copy-v1') AND p.employee='Jane' AND p.kind='plan' AND p.state='needs_review' AND p.human_review<>'failed' AND length(p.output_sha256)=64 AND length(w.output_sha256)=64)
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))`;
// Bounded missing-artifact registry, not a repeating inference backlog. Each
// recipe has a verified predecessor or actual project scope, then one durable
// reservation for its operation. A failed/uncertain reservation is retained.
const businessRecipes=Object.freeze([
 {operation:'website_starter_kit',ready:websiteStarterReadySql},
 {operation:'brand_asset_kit',ready:'1'},
 {operation:'brand_motion_clip',ready:brandCompleteSql},
 {operation:'brand_raster_kit',ready:motionCompleteSql}
]);
// An independently verified creative project gap: two genuinely generated
// scene packages already exist. A third distinct editorial environment is
// useful for future title cards and product work. This is a closed, one-time
// deterministic build, not a repeating provider prompt.
const creativeProjectId='7a9e381b-35bd-45f9-9cce-2b0e3eebf5a1';
const creativeSaved=profile=>`EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 t
 JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id AND a.artifact_id=t.artifact_id AND a.sha256=substr(t.artifact_digest,8) AND a.bytes=t.artifact_bytes AND a.state='saved'
 JOIN hud_project_terminal_links_v4 l ON l.task_id=t.id AND l.sha256=a.sha256 AND l.project_id='${creativeProjectId}'
 WHERE t.operation='blender_studio_scene' AND t.state='complete' AND t.run_id>0 AND t.artifact_id>0 AND t.artifact_bytes>10000
 AND ${profileSql('t')}='${profile}')`;
const creativeScopeSql=`EXISTS(SELECT 1 FROM hud_cloud_workforce_series WHERE id=1 AND active=1 AND expires_at>?)
 AND EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id='${creativeProjectId}' AND p.stage='active' AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id))
 AND ${creativeSaved('orbital')} AND ${creativeSaved('product_pedestal')}
 AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_jobs WHERE state IN ('queued','running','uncertain'))
 AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting')
 AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting')`;
const creativeMissingSql="NOT EXISTS(SELECT 1 FROM hud_blender_scene_profiles WHERE profile='editorial_tunnel')";
const compositeScopeSql=creativeScopeSql+' AND '+creativeSaved('editorial_tunnel');
const compositeMissingSql='NOT EXISTS(SELECT 1 FROM hud_blender_composite_profiles)';
const motionScopeSql=compositeScopeSql+' AND '+creativeSaved(COMPOSITE_PROFILE);
const motionMissingSql='NOT EXISTS(SELECT 1 FROM hud_blender_motion_profiles)';
const portraitScopeSql=motionScopeSql+' AND '+creativeSaved(MOTION_PROFILE);
const portraitMissingSql='NOT EXISTS(SELECT 1 FROM hud_blender_portrait_profiles)';
const creativeScope=async(db,now,composite=false,motion=false,portrait=false)=>!!await db.prepare('SELECT 1 WHERE '+(portrait?portraitScopeSql:motion?motionScopeSql:composite?compositeScopeSql:creativeScopeSql)).bind(now).first();
const predecessorSql=operation=>' AND '+(businessRecipes.find(r=>r.operation===operation)?.ready||'0');
const activeBusinessProject=async(db,now,operation)=>!!await db.prepare('SELECT 1 WHERE '+activeBusinessProjectSql+predecessorSql(operation)).bind(now).first();
const withArchive=`SELECT t.*,${profileSql('t')} AS scene_profile,a.saved_at AS archive_saved_at,a.attempts AS archive_attempts,a.state AS archive_state,d.stage AS archive_stage FROM hud_public_terminal_tasks_v4 t
 LEFT JOIN hud_public_terminal_archives_v4 a ON a.task_id=t.id AND a.artifact_id=t.artifact_id AND a.sha256=substr(t.artifact_digest,8) AND a.bytes=t.artifact_bytes LEFT JOIN hud_public_terminal_archive_diagnostics_v4 d ON d.task_id=t.id`;
const getRow=(db,id)=>db.prepare(withArchive+' WHERE t.id=?').bind(id).first();

async function boundedJson(response,max=MAX_BYTES){
 if(response.status!==200||!response.body){await response.body?.cancel();throw Error('terminal_github_read_denied');}
 const reader=response.body.getReader();let size=0;const parts=[];
 try{for(;;){const item=await reader.read();if(item.done)break;size+=item.value.byteLength;
   if(size>max)throw Error('terminal_github_response_too_large');parts.push(item.value);}}
 finally{await reader.cancel().catch(()=>{});}
 const all=new Uint8Array(size);let offset=0;for(const part of parts){all.set(part,offset);offset+=part.length;}
 return JSON.parse(new TextDecoder().decode(all));
}
const get=(token,path,send)=>send(API+path,{method:'GET',headers:headers(token),redirect:'manual',signal:AbortSignal.timeout(10000)}).then(boundedJson);
function receipt(row,now){
 if(!row||!validId(row.id)||!validOperation(row.operation)||!validNow(row.created_at)||!validNow(row.updated_at))throw Error('terminal_invalid_receipt');
 const artifactValid=isPositive(row.artifact_id)&&isPositive(row.run_id)&&isPositive(row.artifact_bytes)&&row.artifact_bytes<=maxArtifact(row.operation)&&
  DIGEST.test(row.artifact_digest||'')&&SHA.test(row.commit_sha||'')&&validNow(row.artifact_expires_at);
 const archived=artifactValid&&validNow(row.archive_saved_at);
 const state=row.operation===BLENDER&&row.state==='complete'&&!archived?(row.archive_attempts>=3||row.artifact_expires_at<=now?'uncertain':'running'):row.state==='complete'?(artifactValid?(row.artifact_expires_at>now||archived?'complete':'expired'):'uncertain'):row.state;
 const body={source:'github_public_terminal',task_id:row.id,operation:row.operation,state,
  created_at:row.created_at,updated_at:row.updated_at,inference_used:false,external_publication:false,...(row.operation===BLENDER&&publicProfile(row.scene_profile)?{profile:row.scene_profile}:{})};
 if(row.run_id&&isPositive(row.run_id))body.run_url='https://github.com/'+REPO+'/actions/runs/'+row.run_id;
 if(SHA.test(row.commit_sha||''))body.source_commit=row.commit_sha;
 if(artifactValid){body.artifact_sha256=row.artifact_digest.slice(7);body.artifact_bytes=row.artifact_bytes;body.expires_at=row.artifact_expires_at;}
 if(state==='complete'&&row.artifact_expires_at>now)body.artifact_url=body.run_url+'/artifacts/'+row.artifact_id;
 if(Number.isSafeInteger(row.archive_attempts)&&row.archive_attempts>=0&&row.archive_attempts<=3)body.archive_attempts=row.archive_attempts;
 if(['pending','saved'].includes(row.archive_state))body.archive_state=row.archive_state;
 if(['app_token','github_redirect','storage_location','storage_fetch','archive_length','archive_bytes','archive_digest','private_write','saved'].includes(row.archive_stage))body.archive_stage=row.archive_stage;
 if(archived){body.archive_url='/api/hud/tools/terminal-file/'+row.id+'/'+row.artifact_digest.slice(7);body.preview_url='/api/hud/tools/terminal-preview/'+row.id+'/'+row.artifact_digest.slice(7);}
 if(typeof row.error_code==='string'&&/^terminal_[a-z0-9_]{1,80}$/.test(row.error_code))body.error_code=row.error_code;
 return body;
}
async function recent(db,operation,now,profile='orbital'){
 return db.prepare(withArchive+' WHERE t.operation=? AND '+profileSql('t')+'=? AND t.created_at>=? ORDER BY t.created_at DESC LIMIT 1').bind(operation,profile,now-DAY).first();
}
async function updateClaim(db,id,state,now,error=null){
 await db.prepare("UPDATE hud_public_terminal_tasks_v4 SET state=?,updated_at=?,error_code=? WHERE id=? AND state='dispatching'").bind(state,now,error,id).run();
}

// Caller MUST apply the normal authenticated HUD write/origin policy. The
// model itself never supplies the raw request, GitHub token or event data.
// The optional linked receipt is supplied only by the trusted employee
// reconciler. Its exact job and immutable usage join are rechecked in the
// reservation and before the public dispatch, never accepted from a browser.
const linkedTerminalSql=`EXISTS(SELECT 1 FROM hud_native_terminal_requests_v2 n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id
 JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model
 JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model
 JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=n.series_approved_at
 WHERE n.id=? AND n.operation=? AND ${profileSql('n')}=? AND j.output_sha256=? AND n.expires_at>? AND z.expires_at>? AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND j.human_review='not_recorded'
 AND u.provider='groq' AND u.requested_model='groq/openai/gpt-oss-20b' AND u.actual_model='openai/gpt-oss-20b' AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND u.recorded_at=j.finished_at AND c.authorized_at>0 AND c.authorized_at<=j.finished_at)`;
export async function startPublicTerminalTask(env,body,now=Date.now(),send=fetch,autonomous=false,linked=null){
 const composite=autonomous&&body?.operation===BLENDER&&body?.profile===COMPOSITE_PROFILE;
 const motion=autonomous&&body?.operation===BLENDER&&body?.profile===MOTION_PROFILE;
 const portrait=autonomous&&body?.operation===BLENDER&&body?.profile===PORTRAIT_PROFILE;
 const creative=portrait||motion||composite||autonomous&&body?.operation===BLENDER&&body?.profile==='editorial_tunnel';
 if(autonomous&&!creative&&!businessRecipes.some(r=>r.operation===body?.operation))return fail(400,'terminal_invalid_operation');
 if(!validNow(now)||!body||typeof body!=='object'||Array.isArray(body)||
   !['operation','operation,profile'].includes(Object.keys(body).sort().join(','))||!validOperation(body.operation)||(!portrait&&!motion&&!composite&&!validTerminalProfile(body)))return fail(400,'terminal_invalid_operation');
 if(!configured(env))return fail(503,'terminal_github_not_configured');
 const db=env.DB,operation=body.operation,id=linked?.id??nonce(),profile=body.profile||'orbital';
 if(linked&&(autonomous||!validId(id)||! /^[a-f0-9]{64}$/.test(linked.hash||'')))return fail(400,'terminal_invalid_operation');
 const linkArgs=linked?[id,operation,profile,linked.hash,now,now]:[];
 try{
  if(!await gate(db))return fail(409,'terminal_stopped');
  const existing=linked?await getRow(db,id):await recent(db,operation,now,profile);if(existing)return existing.operation===operation&&existing.scene_profile===profile?result(200,receipt(existing,now)):fail(409,'terminal_invalid_operation');
  // Four fixed no-inference recipes, two regular attempts per rolling day
  // plus one explicitly requested, independently verified native employee
  // execution when regular capacity is spent. One in flight. Public-repo
  // proof, STOP and exact linked receipt remain mandatory.
  const reservationStatement=db.prepare(`INSERT INTO hud_public_terminal_tasks_v4(id,operation,state,created_at,updated_at)
   SELECT ?,?,'dispatching',?,? WHERE EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)
   AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 t WHERE operation=? AND ${profileSql('t')}=? AND created_at>=?)
   AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE state IN ('dispatching','submitted','running','uncertain') AND created_at>=?)
   ${creative?'':`AND (SELECT COUNT(*) FROM hud_public_terminal_tasks_v4 WHERE created_at>=?)<${linked?3:2}`}
   ${linked?" AND ((SELECT COUNT(*) FROM hud_public_terminal_tasks_v4 WHERE created_at>=?)<2 OR NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 t JOIN hud_native_terminal_requests_v2 n ON n.id=t.id WHERE t.created_at>=?)) AND "+linkedTerminalSql:''}
   ${creative?' AND '+(portrait?portraitScopeSql+' AND '+portraitMissingSql:motion?motionScopeSql+' AND '+motionMissingSql:composite?compositeScopeSql+' AND '+compositeMissingSql:creativeScopeSql+' AND '+creativeMissingSql):autonomous?' AND '+activeBusinessProjectSql+" AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE operation=?)"+predecessorSql(operation):''} RETURNING id`)
   .bind(id,operation,now,now,operation,profile,now-DAY,now-DAY,...(creative?[]:[now-DAY]),...(linked?[now-DAY,now-DAY]:[]),...linkArgs,...(creative?[now]:autonomous?[now,operation]:[]));
  let reserved;
  if(publicProfile(profile)&&!linked){
   const profileInsert=profile===CHARACTER_PROFILE?db.prepare(`INSERT INTO hud_blender_character_profiles(id)
    SELECT ? WHERE changes()=1 AND EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=? AND state='dispatching')`).bind(id,id):portrait?db.prepare(`INSERT INTO hud_blender_portrait_profiles(id)
    SELECT ? WHERE changes()=1 AND EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=? AND state='dispatching')`).bind(id,id):motion?db.prepare(`INSERT INTO hud_blender_motion_profiles(id)
    SELECT ? WHERE changes()=1 AND EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=? AND state='dispatching')`).bind(id,id):composite?db.prepare(`INSERT INTO hud_blender_composite_profiles(id)
    SELECT ? WHERE changes()=1 AND EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=? AND state='dispatching')`).bind(id,id):db.prepare(`INSERT INTO hud_blender_scene_profiles(id,profile)
    SELECT ?,? WHERE changes()=1 AND EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=? AND state='dispatching')`).bind(id,profile,id);
   const result=await db.batch([reservationStatement,profileInsert]);
   reserved=result.every(x=>x.meta?.changes===1);
  }else reserved=(await reservationStatement.first())?.id===id;
  if(!reserved){
   const same=linked?await getRow(db,id):await recent(db,operation,now,profile);if(same)return same.operation===operation&&same.scene_profile===profile?result(200,receipt(same,now)):fail(409,'terminal_invalid_operation');
   return fail(409,await gate(db)?'terminal_attempt_in_progress_or_cap':'terminal_stopped');
  }
 }catch{return fail(503,'terminal_ledger_unavailable');}

 let mayHaveDispatched=false;
 try{
  const token=await mintGithubPublicTerminalToken(env,now,send);
  // Fail closed if the owner changes the repo to private: no paid runner
  // usage, even if this module is later invoked on an authenticated HUD.
  const repo=await get(token,'',send);
  if(repo.full_name!==REPO||repo.private!==false||repo.default_branch!=='main'||repo.archived!==false||repo.disabled!==false){
   await updateClaim(db,id,'failed',now,'terminal_repository_not_public_ready');
   return result(409,receipt(await getRow(db,id),now));
  }
  if(!await gate(db)||creative&&!await creativeScope(db,now,composite,motion,portrait)||autonomous&&!creative&&!await activeBusinessProject(db,now,operation)||linked&&!await db.prepare('SELECT 1 WHERE '+linkedTerminalSql).bind(...linkArgs).first()){
   await updateClaim(db,id,'failed',now,'terminal_stopped_before_dispatch');
   return result(409,receipt(await getRow(db,id),now));
  }
  mayHaveDispatched=true;
  const response=await send(API+'/dispatches',{method:'POST',redirect:'manual',
   headers:{...headers(token),'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),
   body:JSON.stringify({event_type:'rovor-public-terminal-v1',client_payload:{operation,request_id:id,...(publicProfile(profile)?{profile}:{})}})});
  await response.body?.cancel();
  // HTTP 204 proves request acceptance, never execution or a completed asset.
  // Non-204 or network failure is nonreplayable, even with no run visible yet.
  await updateClaim(db,id,response.status===204?'submitted':'uncertain',now,response.status===204?null:'terminal_dispatch_unconfirmed');
  return result(response.status===204?202:503,receipt(await getRow(db,id),now));
 }catch{
  try{await updateClaim(db,id,mayHaveDispatched?'uncertain':'failed',now,mayHaveDispatched?'terminal_dispatch_unconfirmed':'terminal_dispatch_preflight_failed');
   return result(503,receipt(await getRow(db,id),now));}
  catch{return fail(503,'terminal_reservation_readback_unavailable');}
 }
}

export function validTerminalRun(run,row){
 return !!run&&isPositive(run.id)&&run.run_attempt===1&&run.event==='repository_dispatch'&&run.head_branch==='main'&&
  (run.path===WORKFLOW||run.path===WORKFLOW+'@refs/heads/main')&&run.display_title===title(row.operation,row.id)&&
  run.repository?.full_name===REPO&&run.head_repository?.full_name===REPO&&run.repository?.private===false&&
  run.actor?.login===BOT&&SHA.test(run.head_sha||'')&&
  Number.isFinite(Date.parse(run.created_at))&&Date.parse(run.created_at)>=row.created_at-1000&&
  (!row.run_id||run.id===row.run_id)&&(!row.commit_sha||run.head_sha===row.commit_sha);
}
export function validTerminalArtifact(a,row,run,now){
 const expires=Date.parse(a?.expires_at);
 return !!a&&isPositive(a.id)&&a.name===artifactName(row.operation,row.id)&&a.expired===false&&
  isPositive(a.size_in_bytes)&&a.size_in_bytes<=maxArtifact(row.operation)&&DIGEST.test(a.digest||'')&&
  Number.isSafeInteger(expires)&&expires>now&&expires<=now+8*DAY&&
  a.workflow_run?.id===run.id&&a.workflow_run?.head_branch==='main'&&a.workflow_run?.head_sha===run.head_sha;
}
const wait=(db,id,now,error)=>db.prepare(`UPDATE hud_public_terminal_tasks_v4 SET updated_at=?,error_code=?
 WHERE id=? AND state IN ('dispatching','submitted','running','uncertain')`).bind(now,error,id).run();
async function saveRun(db,row,run,now,state,error=null){
 await db.prepare(`UPDATE hud_public_terminal_tasks_v4 SET state=?,run_id=?,commit_sha=?,updated_at=?,error_code=?
 WHERE id=? AND state IN ('dispatching','submitted','running','uncertain') AND (run_id IS NULL OR run_id=?)`)
 .bind(state,run.id,run.head_sha,now,error,row.id,run.id).run();
}
async function readRun(token,row,send){
 if(row.run_id)return get(token,'/actions/runs/'+row.run_id,send);
 const data=await get(token,'/actions/workflows/business-ops.yml/runs?event=repository_dispatch&branch=main&per_page=20&created='+encodeURIComponent('>='+new Date(row.created_at-1000).toISOString()),send);
 if(!Array.isArray(data?.workflow_runs)||data.workflow_runs.length>20)throw Error('terminal_run_list_invalid');
 const matches=data.workflow_runs.filter(r=>r.display_title===title(row.operation,row.id));
 if(matches.length===0)return null;
 if(matches.length!==1)throw Error('terminal_run_identity_ambiguous');
 return matches[0];
}

// Readback is safe while STOP is on: it starts no tasks and uses an Actions-
// read-only installation token. A submitted task is not marked complete until
// the exact once-run workflow AND its unexpired digest-bearing artifact exist.
export async function readPublicTerminalTask(env,id,now=Date.now(),send=fetch){
 if(!validId(id)||!validNow(now))return fail(400,'terminal_invalid_task_id');
 const db=env.DB;let row;
 try{
  row=await getRow(db,id);if(!row)return fail(404,'terminal_task_not_found');
  if(!['dispatching','submitted','running','uncertain'].includes(row.state)||now-row.updated_at<READ_INTERVAL)return result(200,receipt(row,now));
  // Coalesce repeated browser reads; no overlapping provider or remote work.
  const claim=await db.prepare(`UPDATE hud_public_terminal_tasks_v4 SET updated_at=? WHERE id=?
   AND updated_at<=? AND state IN ('dispatching','submitted','running','uncertain') RETURNING *`).bind(now,id,now-READ_INTERVAL).first();
  if(!claim)return result(200,receipt(await getRow(db,id),now));
  row=claim;
 }catch{return fail(503,'terminal_ledger_unavailable');}
 try{
  const token=await mintGithubTerminalReadToken(env,now,send),run=await readRun(token,row,send);
  if(!run){await wait(db,id,now,'terminal_run_not_yet_verified');return result(200,receipt(await getRow(db,id),now));}
  if(!validTerminalRun(run,row))throw Error('terminal_run_identity_invalid');
  if(run.status!=='completed'){
   if(!['queued','in_progress','waiting','pending','requested'].includes(run.status))throw Error('terminal_run_state_invalid');
   await saveRun(db,row,run,now,'running');
  }else if(run.conclusion!=='success'){
   await saveRun(db,row,run,now,'failed','terminal_run_not_successful');
  }else{
   const data=await get(token,'/actions/runs/'+run.id+'/artifacts?per_page=10',send);
   if(!Array.isArray(data?.artifacts)||data.artifacts.length>10)throw Error('terminal_artifact_list_invalid');
   const matching=data.artifacts.filter(a=>a.name===artifactName(row.operation,row.id));
   if(matching.length!==1||!validTerminalArtifact(matching[0],row,run,now)){
    await saveRun(db,row,run,now,'running','terminal_artifact_not_yet_verified');
   }else{
    const a=matching[0];
    await db.prepare(`UPDATE hud_public_terminal_tasks_v4 SET state='complete',run_id=?,commit_sha=?,artifact_id=?,artifact_bytes=?,
     artifact_digest=?,artifact_expires_at=?,updated_at=?,error_code=NULL WHERE id=? AND state IN ('dispatching','submitted','running','uncertain')
     AND (run_id IS NULL OR run_id=?)`).bind(run.id,run.head_sha,a.id,a.size_in_bytes,a.digest,Date.parse(a.expires_at),now,id,run.id).run();
   }
  }
  return result(200,receipt(await getRow(db,id),now));
 }catch{
  try{await wait(db,id,now,'terminal_github_readback_unavailable');return result(200,receipt(await getRow(db,id),now));}
  catch{return fail(503,'terminal_ledger_unavailable');}
 }
}
export async function listPublicTerminalTasks(env,now=Date.now()){
 if(!validNow(now))return fail(400,'terminal_invalid_time');
 try{const {results}=await env.DB.prepare(withArchive+' ORDER BY t.created_at DESC LIMIT 12').all();
  return result(200,{source:'github_public_terminal_ledger',items:results.map(row=>receipt(row,now))});}
 catch{return fail(503,'terminal_ledger_unavailable');}
}

// The existing scheduler reconciles actual submitted work without an open
// browser, then chooses a missing, authorized project artifact from evidence.
export async function maintainPublicTerminalTasks(env,now=Date.now(),send=fetch){
 if(!validNow(now)||!configured(env))return;
 const db=env.DB;
 const pending=await db.prepare("SELECT id FROM hud_public_terminal_tasks_v4 WHERE state IN ('dispatching','submitted','running','uncertain') AND created_at>=? ORDER BY created_at LIMIT 1").bind(now-DAY).first();
 if(pending){await readPublicTerminalTask(env,pending.id,now,send);return;}
 if(!await gate(db))return;
 const candidates=businessRecipes.map(r=>"WHEN ("+r.ready+") AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE operation='"+r.operation+"') THEN '"+r.operation+"'").join('\n');
 const next=await db.prepare("SELECT CASE "+candidates+" ELSE NULL END AS operation WHERE "+activeBusinessProjectSql).bind(now).first();
 if(next?.operation){await startPublicTerminalTask(env,{operation:next.operation},now,send,true);return;}
 // Standard public runner and manifest-only data, no inference. Prior
 // attempts are retained, including uncertain or failed ones; never replay.
 const gap=await db.prepare('SELECT 1 WHERE '+creativeScopeSql+' AND '+creativeMissingSql).bind(now).first();
 if(gap){await startPublicTerminalTask(env,{operation:BLENDER,profile:'editorial_tunnel'},now,send,true);return;}
 const handoff=await db.prepare('SELECT 1 WHERE '+compositeScopeSql+' AND '+compositeMissingSql).bind(now).first();
 if(handoff){await startPublicTerminalTask(env,{operation:BLENDER,profile:COMPOSITE_PROFILE},now,send,true);return;}
 const motion=await db.prepare('SELECT 1 WHERE '+motionScopeSql+' AND '+motionMissingSql).bind(now).first();
 if(motion){await startPublicTerminalTask(env,{operation:BLENDER,profile:MOTION_PROFILE},now,send,true);return;}
 const portrait=await db.prepare('SELECT 1 WHERE '+portraitScopeSql+' AND '+portraitMissingSql).bind(now).first();
 if(portrait)await startPublicTerminalTask(env,{operation:BLENDER,profile:PORTRAIT_PROFILE},now,send,true);
}
