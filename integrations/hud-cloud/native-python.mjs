import {HOSTED_BACKGROUND_DAILY,HOSTED_PRIORITY_DAILY} from './attempt-budget.mjs';
// Exact existing employee receipt -> one separately authorized execution
// lease -> verified private editable bytes. Never a second model turn.
import {PYTHON_SANDBOX_FORMAT,PYTHON_IMAGE,PYTHON_KINDS,nativePythonPrompt,parseNativePythonPrompt,parseNativePythonReceipt,pythonBrief,nativeOwnerTitle,nativeOwnerTitleSql,artifactDownloadName,repairRejectedArtifactSource,repairNativeSvgHatch,nativeExecutedCode,nativeCorrectionLabel,CROSSWALK_TASK,BUSINESS_LANDING_ID,BUSINESS_LANDING_JOB,BUSINESS_LANDING_PROJECT,activeNativeRequestsSql,nativePythonReceiptRouteAllowed,nativePythonRouteSql} from './native-python-tools.mjs';
import {projectCapacityLinksSql} from './project-link-capacity.mjs';
import {nativeSupervisorAdmissionSql,supervisorCorrectionJobSql,ownerArtifactRejectedSql} from './supervisor-policy.mjs';
const ID=/^[a-f0-9]{32}$/,HASH=/^[a-f0-9]{64}$/,UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,DAY=86400000,MAX=22000,CAP=512;
const EMPLOYEES=['Mike','Gus','Hank','Saul','Walter','Jane','Jesse','Gale'];
const ret=(status,body)=>({status,body}),fail=(status,error)=>ret(status,{error});
const nonce=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
const hash=async s=>digest(new TextEncoder().encode(s));
const keys=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===k;
const objectiveScope=`(NOT EXISTS(SELECT 1 FROM hud_project_objective_assignments a WHERE a.job_id=n.job_id) OR EXISTS(SELECT 1 FROM hud_project_objective_assignments a JOIN hud_project_revisions op ON op.id=a.project_id AND op.revision=a.project_revision AND op.stage='active' WHERE a.job_id=n.job_id AND a.project_id=n.project_id AND a.project_revision=n.project_revision AND a.series_approved_at=n.series_approved_at AND op.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=op.id)))`;
const query=`SELECT n.*,j.state AS job_state,j.error_code,j.task_id AS source_task_id,${nativeOwnerTitleSql('j','n')} AS owner_title,j.prompt,j.output,j.output_sha256,j.finished_at,j.human_review,
 u.provider,u.requested_model,u.actual_model,u.tokens_input,u.tokens_output,u.cost_usd,u.recorded_at,u.request_id,c.authorized_at,
 a.state AS attempt_state,a.bytes,a.artifact_sha256,a.error_code AS attempt_error,a.expires_at AS attempt_expires_at,a.image,a.code_sha256,a.content_b64,a.corrected,a.prior_code_sha256,a.runner_id,
 d.stage AS claim_failure_stage,d.code AS claim_failure_code,d.observed_at AS claim_failure_at,
 z.active,z.approved_at,z.expires_at AS series_expires_at,g.enabled,
 CASE WHEN ${objectiveScope} AND (n.id<>'${BUSINESS_LANDING_ID}' OR EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id=n.project_id AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed')) THEN 1 ELSE 0 END AS project_open
 FROM hud_native_python_requests n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id
 LEFT JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model
 LEFT JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model
 LEFT JOIN hud_native_python_effective_attempts a ON a.id=n.id
 LEFT JOIN hud_native_python_claim_diagnostics d ON d.id=n.id
 JOIN hud_cloud_workforce_series z ON z.id=1 JOIN hud_cloud_workforce_control g ON g.id=1`;
const live=(r,now)=>r.project_open===1&&r.enabled===1&&r.active===1&&r.series_approved_at===r.approved_at&&r.series_expires_at>now&&r.expires_at>now;
async function validCall(r){
 const prompt=parseNativePythonPrompt(r?.prompt),call=parseNativePythonReceipt(r?.output,r?.artifact_type);
 if(!prompt||prompt.artifact_type!==r.artifact_type||!call||r.job_state!=='needs_review'||r.error_code!=='native_tool_call_recorded'||r.human_review!=='not_recorded'||!nativePythonReceiptRouteAllowed(r.prompt,call,r.provider,r.requested_model,r.actual_model,r.request_id)||r.cost_usd!==0||!(r.tokens_input>0)||!(r.tokens_output>0)||r.recorded_at!==r.finished_at||!r.request_id||!(r.authorized_at>0&&r.authorized_at<=r.finished_at)||!HASH.test(r.output_sha256||'')||await hash(r.output)!==r.output_sha256)return null;
 return call;
}
async function correctionFor(r,call){
 if(!r||!call||r.corrected!==0||r.attempt_state!=='failed'||!(r.artifact_type==='csv'&&(r.attempt_error==='sandbox_source_rejected'||r.source_task_id===CROSSWALK_TASK&&r.attempt_error==='sandbox_artifact_invalid')||['svg','html'].includes(r.artifact_type)&&r.attempt_error==='sandbox_artifact_invalid')||await hash(call.arguments.code)!==r.code_sha256)return null;
 return repairRejectedArtifactSource(call.arguments.code,r.artifact_type,r.source_task_id);
}
async function hatchFor(r,call){
 if(!r||!call||r.artifact_type!=='svg'||![0,1].includes(r.corrected)||r.attempt_state!=='failed'||r.attempt_error!=='sandbox_artifact_invalid')return null;
 const original=call.arguments.code,originalSha=await hash(original);
 const prior=nativeExecutedCode(original,r.artifact_type,r.source_task_id,r.corrected);
 if(!prior||await hash(prior)!==r.code_sha256||r.corrected===1&&originalSha!==r.prior_code_sha256)return null;
 const code=repairNativeSvgHatch(original,r.artifact_type,r.source_task_id);
 return code&&code!==prior?code:null;
}
async function receipt(r,now){
 const call=await validCall(r),base={source:'private_python_artifact',task_id:r.id,job_id:r.job_id,employee:r.employee,artifact_type:r.artifact_type,inference_used:!!call,external_publication:false,...(call?{provider:r.provider,tokens_input:r.tokens_input,tokens_output:r.tokens_output,cost_usd:0,tool_call_sha256:r.output_sha256}:{})};
 let state=r.attempt_state||(r.job_state==='failed'||!live(r,now)?'failed':r.job_state==='uncertain'||r.job_state==='needs_review'&&!call?'uncertain':r.job_state==='running'||call?'running':'submitted');
 if(state==='failed'&&live(r,now)&&(await hatchFor(r,call)||await correctionFor(r,call)))state='submitted';
 if(state==='running'&&r.attempt_expires_at!==null&&r.attempt_expires_at<=now)state='uncertain';
 if(state==='complete')try{
  const code=call&&nativeExecutedCode(call.arguments.code,r.artifact_type,r.source_task_id,r.corrected);
  if(!call||!code||r.corrected>0&&await hash(call.arguments.code)!==r.prior_code_sha256||r.image!==PYTHON_IMAGE||!HASH.test(r.artifact_sha256||'')||!HASH.test(r.code_sha256||'')||await hash(code)!==r.code_sha256||!Number.isSafeInteger(r.bytes)||r.bytes<1||r.bytes>MAX)throw Error('invalid');
  const bytes=decode(r.content_b64);if(bytes.length!==r.bytes||await digest(bytes)!==r.artifact_sha256)throw Error('invalid');
 }catch{state='uncertain';}
 const executionState=r.attempt_state?state:call&&state==='running'?'awaiting_sandbox_lease':state==='submitted'?'awaiting_model':state;
 const claimFailure=!r.attempt_state&&call&&claimFailureStages.has(r.claim_failure_stage)&&claimFailureCodes.has(r.claim_failure_code)&&Number.isSafeInteger(r.claim_failure_at)&&r.claim_failure_at>0&&r.claim_failure_at<=now?{stage:r.claim_failure_stage,reason:r.claim_failure_code,observed_at:r.claim_failure_at}:null;
 return {...base,state,execution_state:executionState,...(r.attempt_state&&Number.isSafeInteger(r.attempt_expires_at)?{attempt_expires_at:r.attempt_expires_at}:{}),...(claimFailure?{last_claim_failure:claimFailure}:{}),...(state==='complete'?{artifact_sha256:r.artifact_sha256,code_sha256:r.code_sha256,...(r.corrected>0?{original_code_sha256:r.prior_code_sha256,correction:nativeCorrectionLabel(r.artifact_type,call.arguments.code,r.source_task_id,r.corrected)}:{}),artifact_bytes:r.bytes,artifact_url:'/api/hud/tools/python-file/'+r.id+'/'+r.artifact_sha256,...(r.artifact_type==='html'?{preview_url:'/api/hud/tools/python-preview/'+r.id+'/'+r.artifact_sha256}:{})}:{})};
}
const validProject=p=>keys(p,'id,revision')&&UUID.test(p.id||'')&&Number.isSafeInteger(p.revision)&&p.revision>0;
const INQUIRY='gc-biz-inquiry-response-kit-v1',BACKGROUND_DAILY=HOSTED_BACKGROUND_DAILY,BACKGROUND_TTL=30*60000;
const BUSINESS_PAGE_BRIEF='Create a private reusable ROVOR Digital Social & content service landing-page draft, a distinct marketing asset for the public inquiry category. ROVOR helps businesses improve websites, branding, content and customer systems. Make an elegant mobile-first static page with a concise hero, clear content-planning and creative-delivery service discussion, process, and a plain-text invitation to discuss the project. Use restrained dark graphite and cool-blue accents, strong readable typography and a fluid wrapping layout. Use balanced basic HTML and safe inline CSS or style tags; no @ rules, external assets, links, forms or scripts. Do not invent clients, testimonials, prices, results, services beyond supplied facts, or guarantees. Private editable draft only; no publication.';
const unstartedBusiness=(alias='j')=>`${alias}.id='${BUSINESS_LANDING_JOB}' AND ${alias}.state='queued' AND ${alias}.started_at IS NULL AND ${alias}.finished_at IS NULL AND ${alias}.output IS NULL AND ${alias}.output_sha256 IS NULL AND ${alias}.human_review='not_recorded' AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims k WHERE k.job_id=${alias}.id) AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_usage k WHERE k.job_id=${alias}.id) AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_usage k WHERE k.job_id=${alias}.id)`;
// Objective-native jobs may wait behind explicit native file work without
// losing their immutable assignment. Only the legacy fixed page is canceled.
const unstartedObjective=(alias='j')=>`${alias}.state='queued' AND ${alias}.started_at IS NULL AND ${alias}.finished_at IS NULL AND ${alias}.output IS NULL AND ${alias}.output_sha256 IS NULL AND (EXISTS(SELECT 1 FROM hud_project_objective_assignments a WHERE a.job_id=${alias}.id) OR ${supervisorCorrectionJobSql(alias+'.id')}) AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_claims c WHERE c.job_id=${alias}.id)`;
export async function queueNativePython(env,b,now=Date.now()){
 return enqueueNativePython(env,b,now,null);
}
async function enqueueNativePython(env,b,now,background){
 const project=b?.project??null,withProject=Object.hasOwn(b||{},'project');
 if(!keys(b,withProject?'artifact_type,brief,confirm,employee,project':'artifact_type,brief,confirm,employee')||b.confirm!=='public_safe_python_v1'||!EMPLOYEES.includes(b.employee)||!PYTHON_KINDS.includes(b.artifact_type)||!pythonBrief(b.brief)||withProject&&!validProject(project))return fail(400,'python_public_task_required');
 const db=env.DB,id=background?BUSINESS_LANDING_ID:nonce(16),job='gc-native-python-'+id,prompt=nativePythonPrompt(b.artifact_type,b.brief);
 try{
  const previous=await db.prepare(query+` WHERE n.employee=? AND n.created_at>=? AND j.prompt=? AND n.project_id IS ? AND n.project_revision IS ? AND (n.id<>'${BUSINESS_LANDING_ID}' OR a.state='complete') ORDER BY n.created_at DESC LIMIT 1`).bind(b.employee,now-DAY,prompt,project?.id??null,project?.revision??null).first();
  if(previous)return ret(200,await receipt(previous,now));
  const projectSql=project?`AND EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id=? AND p.revision=? AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed') AND (${projectCapacityLinksSql})<${background?11:12}`:'';
  // This route was independently advertised by the same singleton. Claim
  // and authorization still require their own exact live account proofs.
  const backgroundSql=background?`AND z.approved_at=? AND z.source_commit=?
   AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs j JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id='${BUSINESS_LANDING_PROJECT}'
    JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0
    JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at>0 AND c.authorized_at<=u.recorded_at
    WHERE j.id='${INQUIRY}' AND j.employee='Saul' AND j.output_sha256=? AND j.state='needs_review' AND j.human_review<>'failed')
   AND EXISTS(SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
   AND EXISTS(SELECT 1 FROM hud_hosted_chat_presence p,json_each(CASE WHEN json_valid(p.models) THEN p.models ELSE '[]' END) model WHERE p.id=1 AND p.updated_at BETWEEN ? AND ? AND model.value='groq/openai/gpt-oss-20b')
   AND NOT EXISTS(SELECT 1 FROM hud_hosted_provider_pause_state WHERE provider='groq')
   AND NOT EXISTS(SELECT 1 FROM hud_hosted_workforce_rejections WHERE route='groq/openai/gpt-oss-20b' AND cooldown_until>?)
   AND NOT EXISTS(SELECT 1 FROM hud_hosted_chat_holds WHERE route='groq/openai/gpt-oss-20b' AND cooldown_until>?)
   AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain'))
   AND NOT EXISTS(SELECT 1 FROM hud_pending_typed_work WHERE state='waiting' AND expires_at>?)
   AND NOT EXISTS(SELECT 1 FROM hud_direct_source_requests WHERE state='waiting' AND expires_at>?)`:'';
  const backgroundArgs=background?[background.approvedAt,background.sourceCommit,background.priorSha,now-120000,now,now-45000,now+5000,now,now,now,now]:[];
  const writes=[db.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
   SELECT ?,?,?,'plan',?, ?,z.source_commit,'v2',?,'queued','not_recorded'
   FROM hud_cloud_workforce_series z WHERE z.id=1 AND z.active=1 AND z.expires_at>? AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
   AND EXISTS(SELECT 1 FROM hud_native_python_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
   AND NOT EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id LEFT JOIN hud_native_python_effective_attempts a ON a.id=n.id WHERE n.expires_at>? AND (j.state IN ('queued','running','uncertain') OR j.state='needs_review' AND a.id IS NULL OR a.state='running' AND a.expires_at>?) ${background?'':`AND NOT ((${unstartedBusiness('j')} OR (${unstartedObjective('j')})) AND a.id IS NULL)`})
   AND ${activeNativeRequestsSql(now)}<?
   AND ((SELECT COUNT(*) FROM hud_cloud_workforce_jobs WHERE started_at>=?)+(SELECT COUNT(*) FROM (SELECT rejected_at FROM hud_hosted_workforce_rejections WHERE rerouted=1 UNION ALL SELECT rejected_at FROM hud_hosted_retry_history) WHERE rejected_at>=?))<?
   ${projectSql} ${backgroundSql}`).bind(job,job,b.employee,background?'Create ROVOR Social & content landing-page draft':nativeOwnerTitle(b.artifact_type,b.brief),prompt,now,now,now-120000,now,now,now,background?CAP-1:CAP,now-DAY,now-DAY,background?BACKGROUND_DAILY:HOSTED_PRIORITY_DAILY,...(project?[project.id,project.revision,project.id]:[]),...backgroundArgs),
   db.prepare(`INSERT INTO hud_native_python_requests(id,job_id,artifact_type,employee,created_at,series_approved_at,expires_at,project_id,project_revision)
    SELECT ?,?,?,?,?,z.approved_at,MIN(z.expires_at,?),?,? FROM hud_cloud_workforce_series z WHERE z.id=1 AND changes()=1 AND EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=? AND state='queued')`).bind(id,job,b.artifact_type,b.employee,now,now+(background?BACKGROUND_TTL:DAY),project?.id??null,project?.revision??null,job)];
  if(project)writes.push(db.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) SELECT ?,?,? WHERE changes()=1 AND EXISTS(SELECT 1 FROM hud_native_python_requests WHERE id=? AND project_id=?)').bind(project.id,job,now,id,project.id));
  const required=writes.length;
  // Only a successfully admitted explicit new file request may displace the
  // unstarted background draft. The entire queue/write/link/cancel is one
  // D1 batch; an invalid or over-cap intake cannot cancel it.
  if(!background)writes.push(db.prepare(`UPDATE hud_cloud_workforce_jobs AS j SET state='failed',finished_at=?,error_code='background_yielded_to_owner' WHERE ${unstartedBusiness('j')} AND EXISTS(SELECT 1 FROM hud_native_python_requests n WHERE n.id=? AND n.job_id=?)`).bind(now,id,job));
  const x=await db.batch(writes);
  if(x.slice(0,required).some(v=>v.meta?.changes!==1))return fail(409,'python_worker_unavailable_or_cap');
  return ret(202,{source:'private_python_artifact',task_id:id,job_id:job,employee:b.employee,artifact_type:b.artifact_type,state:'submitted',inference_used:false,external_publication:false});
 }catch{return fail(503,'python_request_unconfirmed');}
}
export async function queueBusinessLandingDraft(env,now=Date.now()){
 const db=env.DB;if(!Number.isSafeInteger(now)||now<=0)return false;
 if(await db.prepare('SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=?').bind(BUSINESS_LANDING_JOB).first()){
  // A queued unstarted background job may not hold up newly saved explicit
  // work or a closed/revised project. Started/ambiguous work stays immutable.
  await db.prepare(`UPDATE hud_cloud_workforce_jobs AS j SET state='failed',finished_at=?,error_code='background_scope_changed' WHERE ${unstartedBusiness('j')}
   AND (EXISTS(SELECT 1 FROM hud_pending_typed_work a WHERE a.state='waiting' AND a.expires_at>?)
    OR EXISTS(SELECT 1 FROM hud_direct_source_requests a WHERE a.state='waiting' AND a.expires_at>?)
    OR NOT EXISTS(SELECT 1 FROM hud_native_python_requests n JOIN hud_project_revisions p ON p.id=n.project_id AND p.revision=n.project_revision AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed' WHERE n.job_id=j.id AND n.expires_at>?))`).bind(now,now,now,now).run();return false;
 }
 const prior=await db.prepare(`SELECT j.output,j.output_sha256,p.revision,z.approved_at,z.source_commit
  FROM hud_cloud_workforce_jobs j JOIN hud_project_assignment_links l ON l.job_id=j.id AND l.project_id=?
  JOIN hud_project_revisions p ON p.id=l.project_id AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed'
  JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model AND u.recorded_at=j.finished_at AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND length(u.request_id)>0
  JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model AND c.authorized_at>0 AND c.authorized_at<=u.recorded_at
  JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at<=? AND z.expires_at>?
  WHERE j.id=? AND j.employee='Saul' AND j.state='needs_review' AND j.human_review<>'failed' AND EXISTS(SELECT 1 FROM hud_cloud_workforce_control WHERE id=1 AND enabled=1)`).bind(BUSINESS_LANDING_PROJECT,now,now,INQUIRY).first();
 if(!prior||typeof prior.output!=='string'||!prior.output.trim()||prior.output.length>12000||!HASH.test(prior.output_sha256||'')||await hash(prior.output)!==prior.output_sha256)return false;
 const r=await enqueueNativePython(env,{artifact_type:'html',employee:'Mike',brief:BUSINESS_PAGE_BRIEF,confirm:'public_safe_python_v1',project:{id:BUSINESS_LANDING_PROJECT,revision:prior.revision}},now,{approvedAt:prior.approved_at,sourceCommit:prior.source_commit,priorSha:prior.output_sha256});
 return r.status===202;
}
const candidateWhere=now=>` WHERE (a.id IS NULL OR a.corrected=1 AND a.state='failed' AND n.artifact_type='svg' AND a.error_code='sandbox_artifact_invalid' OR a.corrected=0 AND a.state='failed' AND (n.artifact_type='csv' AND (a.error_code='sandbox_source_rejected' OR j.task_id='${CROSSWALK_TASK}' AND a.error_code='sandbox_artifact_invalid') OR n.artifact_type IN ('svg','html') AND a.error_code='sandbox_artifact_invalid')) AND g.enabled=1 AND z.active=1 AND n.series_approved_at=z.approved_at AND n.expires_at>? AND z.expires_at>? AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND NOT EXISTS(SELECT 1 FROM hud_project_failed_artifact_recoveries f WHERE f.failed_job_id=j.id) AND ${objectiveScope} AND ${nativeSupervisorAdmissionSql('n.job_id',now)} AND (n.id<>'${BUSINESS_LANDING_ID}' OR EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id=n.project_id AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed'))`;
async function nextCandidate(db,now,allowRepair=false){
 const {results}=await db.prepare(query+candidateWhere(now)+(allowRepair?"":" AND a.id IS NULL")+" AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('running','uncertain')) AND NOT EXISTS(SELECT 1 FROM hud_native_python_effective_attempts WHERE state='running') ORDER BY n.created_at LIMIT 48").bind(now,now).all();
 for(const r of results||[]){const call=await validCall(r);if(!call||!live(r,now))continue;
  if(r.attempt_state===null)return {r,code:call.arguments.code,corrected:0};
  const hatch=allowRepair&&await hatchFor(r,call);if(hatch)return {r,code:hatch,corrected:2};
  const code=allowRepair&&await correctionFor(r,call);if(code)return {r,code,corrected:1};
 }return null;
}
export async function pythonDemand(db,now,allowRepair=false){
 try{
  for(const table of ['hud_native_python_attempts','hud_native_python_corrections','hud_native_python_hatch_repairs'])await db.prepare(`UPDATE ${table} SET state='uncertain',finished_at=?,error_code='sandbox_attempt_unconfirmed' WHERE state='running' AND expires_at<=?`).bind(now,now).run();
  return !!await nextCandidate(db,now,allowRepair);
 }catch{return false;}
}
// Fail closed without exposing D1 text, SQL, credentials, or model content.
// The original model receipt is never changed by a claim failure.
const claimFailureStages=new Set(['candidate','lease_write','lease_confirmation']);
const claimFailureCodes=new Set(['constraint_rejected','schema_unavailable','binding_mismatch','query_complexity','database_busy','sql_rejected','database_error','timeout','response_unconfirmed']);
export function nativeClaimFailureCode(error){
 const message=typeof error?.message==='string'?error.message.slice(0,800):'';
 if(/(?:constraint failed|SQLITE_CONSTRAINT)/i.test(message))return 'constraint_rejected';
 if(/(?:no such (?:table|column)|has no column named)/i.test(message))return 'schema_unavailable';
 if(/(?:bind(?:ing|ings)?(?: parameter| count| mismatch)|incorrect number of bindings|SQLITE_RANGE)/i.test(message))return 'binding_mismatch';
 if(/(?:parser stack overflow|expression tree is too large|too many SQL variables|too many terms)/i.test(message))return 'query_complexity';
 if(/(?:database is locked|SQLITE_BUSY|database unavailable|overloaded)/i.test(message))return 'database_busy';
 if(/(?:syntax error|SQLITE_ERROR)/i.test(message))return 'sql_rejected';
 if(/(?:D1_EXEC_ERROR|D1_ERROR)/i.test(message))return 'database_error';
 if(/(?:timed? out|timeout)/i.test(message)||['TimeoutError','AbortError'].includes(error?.name))return 'timeout';
 return 'response_unconfirmed';
}
async function recordNativeClaimFailure(db,id,stage,code,now){
 if(!ID.test(id||'')||!claimFailureStages.has(stage)||!claimFailureCodes.has(code))return;
 try{await db.prepare(`INSERT INTO hud_native_python_claim_diagnostics(id,stage,code,observed_at) VALUES(?,?,?,?)
  ON CONFLICT(id) DO UPDATE SET stage=excluded.stage,code=excluded.code,observed_at=excluded.observed_at WHERE excluded.observed_at>=observed_at`).bind(id,stage,code,now).run();}catch{}
}
export async function claimNativePython(env,b,now=Date.now()){
 const allowRepair=b?.correction==='csv_stdlib_v1';
 if(!keys(b,allowRepair?'correction,format,image':'format,image')||b.format!==PYTHON_SANDBOX_FORMAT||b.image!==PYTHON_IMAGE)return fail(400,'python_runner_invalid');
 const db=env.DB;let candidateId=null,stage='candidate';
 try{
  if(!await pythonDemand(db,now,allowRepair))return ret(200,{job:null});
  const candidate=await nextCandidate(db,now,allowRepair);if(!candidate)return ret(200,{job:null});
  const {r,code,corrected}=candidate;candidateId=r.id;
  const codeSha=await hash(code),lease=nonce(32),leaseSha=await hash(lease),runnerId=corrected?nonce(16):r.id;
  stage='lease_write';
  const table=corrected===2?'hud_native_python_hatch_repairs':corrected===1?'hud_native_python_corrections':'hud_native_python_attempts';
  const columns=corrected===2?'id,runner_id,prior_code_sha256,prior_attempt_code_sha256,code_sha256,lease_sha256,image,state,authorized_at,expires_at':corrected===1?'id,runner_id,prior_code_sha256,code_sha256,lease_sha256,image,state,authorized_at,expires_at':'id,code_sha256,lease_sha256,image,state,authorized_at,expires_at';
  const values=corrected===2?"?,?,?,?,?,?,?,'running',?,?":corrected===1?"?,?,?,?,?,?,'running',?,?":"?,?,?,?,'running',?,?";
  const args=corrected===2?[r.id,runnerId,r.corrected===0?r.code_sha256:r.prior_code_sha256,r.code_sha256,codeSha,leaseSha,PYTHON_IMAGE,now,now+60000]:corrected===1?[r.id,runnerId,r.code_sha256,codeSha,leaseSha,PYTHON_IMAGE,now,now+60000]:[r.id,codeSha,leaseSha,PYTHON_IMAGE,now,now+60000];
  const prior=corrected===2?"AND n.artifact_type='svg' AND EXISTS(SELECT 1 FROM hud_native_python_effective_attempts WHERE id=? AND corrected=? AND state='failed' AND error_code='sandbox_artifact_invalid' AND code_sha256=?) AND NOT EXISTS(SELECT 1 FROM hud_native_python_hatch_repairs WHERE id=?) AND NOT EXISTS(SELECT 1 FROM hud_project_failed_artifact_recoveries WHERE failed_job_id=n.job_id) AND EXISTS(SELECT 1 FROM hud_native_python_correction_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)":corrected===1?"AND EXISTS(SELECT 1 FROM hud_native_python_attempts WHERE id=? AND state='failed' AND error_code=? AND code_sha256=?) AND NOT EXISTS(SELECT 1 FROM hud_native_python_corrections WHERE id=?) AND NOT EXISTS(SELECT 1 FROM hud_native_python_hatch_repairs WHERE id=n.id) AND EXISTS(SELECT 1 FROM hud_native_python_correction_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)":"AND NOT EXISTS(SELECT 1 FROM hud_native_python_attempts WHERE id=?)";
  const priorArgs=corrected===2?[r.id,r.corrected,r.code_sha256,r.id,now-120000,now]:corrected===1?[r.id,r.attempt_error,r.code_sha256,r.id,now-120000,now]:[r.id];
  // A D1 batch writes the one guarded lease and reads back the exact
  // digest atomically. Avoid RETURNING/first on a write statement; if its
  // transport is lost, the persisted attempt is never replayed.
  const insert=db.prepare(`INSERT INTO ${table}(${columns})
   SELECT ${values} FROM hud_native_python_requests n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id
    JOIN hud_hosted_workforce_usage u ON u.job_id=j.id AND u.output_sha256=j.output_sha256 AND u.actual_model=j.actual_model
    JOIN hud_hosted_workforce_claims c ON c.job_id=j.id AND c.provider=u.provider AND c.route=u.requested_model AND c.actual_model=u.actual_model
    JOIN hud_cloud_workforce_series z ON z.id=1 AND z.active=1 AND z.approved_at=n.series_approved_at
    WHERE n.id=? AND n.expires_at>? AND z.expires_at>? AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND j.output_sha256=? AND j.human_review='not_recorded'
    AND ${objectiveScope} AND ${nativeSupervisorAdmissionSql('n.job_id',now)} AND (n.id<>'${BUSINESS_LANDING_ID}' OR EXISTS(SELECT 1 FROM hud_project_revisions p WHERE p.id=n.project_id AND p.revision=(SELECT MAX(revision) FROM hud_project_revisions WHERE id=p.id) AND p.stage<>'closed'))
    AND ${nativePythonRouteSql('j','u')} AND u.cost_usd=0 AND u.tokens_input>0 AND u.tokens_output>0 AND u.recorded_at=j.finished_at AND c.authorized_at>0 AND c.authorized_at<=j.finished_at
    AND (SELECT enabled FROM hud_cloud_workforce_control WHERE id=1)=1
    AND EXISTS(SELECT 1 FROM hud_native_python_contact WHERE id=1 AND observed_at BETWEEN ? AND ?)
    AND NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('running','uncertain'))
    AND NOT EXISTS(SELECT 1 FROM hud_native_python_effective_attempts WHERE state='running')
    ${prior} LIMIT 1 ON CONFLICT(id) DO NOTHING`)
   .bind(...args,r.id,now,now,r.output_sha256,now-120000,now,...priorArgs);
  const verify=db.prepare(`SELECT id FROM ${table} WHERE id=? AND lease_sha256=? AND code_sha256=? AND image=? AND state='running' AND expires_at=?`).bind(r.id,leaseSha,codeSha,PYTHON_IMAGE,now+60000);
  const [written,confirmed]=await db.batch([insert,verify]);
  stage='lease_confirmation';
  const count=written?.meta?.changes,rows=confirmed?.results;
  if(count===0&&Array.isArray(rows)&&rows.length===0)return ret(200,{job:null});
  if(count!==1||!Array.isArray(rows)||rows.length!==1||rows[0]?.id!==r.id)throw Error('lease_confirmation_unconfirmed');
  return ret(200,{job:{job_id:runnerId,code_sha256:codeSha,code,artifact_type:r.artifact_type,lease_token:lease,expires_at:now+60000,image:PYTHON_IMAGE}});
 }catch(error){const code=nativeClaimFailureCode(error);await recordNativeClaimFailure(db,candidateId,stage,code,now);return ret(503,{error:'python_claim_unconfirmed',stage,reason:code});}
}
const errors=new Set(['sandbox_process_failed','sandbox_timeout','sandbox_output_cap','sandbox_runtime_unavailable','sandbox_artifact_invalid','sandbox_attempt_unconfirmed','sandbox_source_rejected','sandbox_storage_cap']);
const decode=s=>{if(typeof s!=='string'||s.length>Math.ceil(MAX/3)*4||! /^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('invalid_bytes');const b=Uint8Array.from(atob(s),x=>x.charCodeAt(0));if(btoa(String.fromCharCode(...b))!==s)throw Error('invalid_bytes');return b;};
export async function finishNativePython(env,b,now=Date.now()){
 if(!keys(b,'job_id,lease_token,result')||!ID.test(b.job_id||'')||!HASH.test(b.lease_token||'')||!b.result)return fail(400,'python_result_invalid');
 const db=env.DB,r=b.result;
 try{
  const lease=await hash(b.lease_token),a=await db.prepare("SELECT a.*,n.artifact_type FROM hud_native_python_effective_attempts a JOIN hud_native_python_requests n ON n.id=a.id WHERE a.runner_id=? AND a.lease_sha256=? AND a.state='running' AND a.expires_at>?").bind(b.job_id,lease,now).first();
  if(!a)return fail(409,'python_lease_unavailable');
  if(r.format!==PYTHON_SANDBOX_FORMAT||r.job_id!==a.runner_id||r.code_sha256!==a.code_sha256||r.artifact_type!==a.artifact_type||r.image!==PYTHON_IMAGE)return fail(400,'python_result_invalid');
  let bytes=null,sha=null,content=null,error=null;
  if(r.state==='complete'&&keys(r,'artifact_type,bytes,code_sha256,content_b64,format,image,job_id,sha256,state')){
   const data=decode(r.content_b64);if(!Number.isSafeInteger(r.bytes)||r.bytes!==data.length||!data.length||data.length>MAX||!HASH.test(r.sha256||'')||await digest(data)!==r.sha256)return fail(400,'python_result_invalid');
   const text=new TextDecoder('utf-8',{fatal:true}).decode(data);
   if(!text.trim()||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text)||a.artifact_type!=='csv'&&/<\s*(?:script|iframe|object|embed|foreignObject|form)|\bon[a-z]+\s*=|javascript:|<!ENTITY/i.test(text))return fail(400,'python_result_invalid');
   bytes=data.length;sha=r.sha256;content=r.content_b64;
  }else if(['failed','uncertain'].includes(r.state)&&keys(r,'artifact_type,code_sha256,error,format,image,job_id,state')&&errors.has(r.error))error=r.error;
  else return fail(400,'python_result_invalid');
  const table=a.corrected===2?'hud_native_python_hatch_repairs':a.corrected===1?'hud_native_python_corrections':'hud_native_python_attempts';
  const x=await db.prepare(`UPDATE ${table} SET state=?,finished_at=?,bytes=?,artifact_sha256=?,content_b64=?,error_code=? WHERE id=? AND lease_sha256=? AND state='running' AND expires_at>? RETURNING id`).bind(r.state,now,bytes,sha,content,error,a.id,lease,now).first();
  return x?ret(200,{accepted:true}):fail(409,'python_lease_unavailable');
 }catch{return fail(503,'python_result_unconfirmed');}
}
export async function readNativePython(env,id,now=Date.now()){
 try{
  if(id===null){const {results}=await env.DB.prepare(query+' ORDER BY n.created_at DESC LIMIT 12').all();return ret(200,{source:'private_python_artifact_ledger',items:await Promise.all((results||[]).map(r=>receipt(r,now)))});}
  if(!ID.test(id||''))return fail(400,'python_request_invalid');
  const r=await env.DB.prepare(query+' WHERE n.id=?').bind(id).first();return r?ret(200,await receipt(r,now)):fail(404,'python_request_not_found');
 }catch{return fail(503,'python_status_unconfirmed');}
}
// Same saved bytes, two presentations. An inline preview requires the exact
// completed zero-cost tool and execution receipt, never just an output row.
export async function nativePythonFile(db,id,sha,preview=false,now=Date.now()){
 try{
  if(!ID.test(id||'')||!HASH.test(sha||'')||typeof preview!=='boolean')return null;
  let r;
  if(preview){
   r=await db.prepare(query+' WHERE n.id=?').bind(id).first();
   if(!r||r.artifact_type!=='html')return null;
   const proof=await receipt(r,now);
   if(proof.state!=='complete'||proof.inference_used!==true||proof.cost_usd!==0||proof.artifact_sha256!==sha||proof.preview_url!=='/api/hud/tools/python-preview/'+id+'/'+sha)return null;
  }else r=await db.prepare(`SELECT a.bytes,a.artifact_sha256,a.content_b64,n.artifact_type,${nativeOwnerTitleSql('j','n')} AS owner_title FROM hud_native_python_effective_attempts a JOIN hud_native_python_requests n ON n.id=a.id JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id WHERE a.id=? AND a.state='complete' AND a.artifact_sha256=? AND a.image=?`).bind(id,sha,PYTHON_IMAGE).first();
  if(!r||!PYTHON_KINDS.includes(r.artifact_type))return null;
  const data=decode(r.content_b64);if(data.length!==r.bytes||await digest(data)!==sha)return null;
  // Defense in depth: the pinned runner already validates a strict static
  // HTML subset. A rendered response may not contain navigation/resources,
  // executable markup or refresh directives, even if storage is corrupted.
  if(preview){const text=new TextDecoder('utf-8',{fatal:true}).decode(data);
   if(!/^\s*(?:<!doctype html>\s*)?<html(?:\s[^>]*)?>/i.test(text)||!/<\/html>\s*$/i.test(text)||
      /<\s*(?:script|iframe|object|embed|form|base|link|a|img|svg|math|template|audio|video|source|input|button|select|textarea)\b|<[^>]*\b(?:href|src|srcset|action|formaction|http-equiv|ping|target|on[a-z]+)\s*=|javascript:|<!ENTITY/i.test(text))return null;
  }
  const type={csv:'text/csv',html:'text/html',svg:'image/svg+xml'}[r.artifact_type];
  return new Response(data,{headers:{'Content-Type':type+'; charset=utf-8','Content-Disposition':(preview?'inline':'attachment')+'; filename="'+artifactDownloadName(r.owner_title,r.artifact_type)+'"','X-ROVOR-Artifact-SHA256':sha,'Cache-Control':'private, no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff','Content-Security-Policy':preview?"default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; sandbox":"default-src 'none'; sandbox",...(preview?{'X-Frame-Options':'DENY','Cross-Origin-Opener-Policy':'same-origin'}:{}),'Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow, noarchive'}});
 }catch{return null;}
}
export async function projectPythonFiles(db,id){
 const {results}=await db.prepare(`SELECT n.id,n.employee,n.artifact_type,a.bytes,a.artifact_sha256,${nativeOwnerTitleSql('j','n')} AS title FROM hud_native_python_requests n JOIN hud_native_python_effective_attempts a ON a.id=n.id JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id JOIN hud_project_assignment_links l ON l.job_id=n.job_id AND l.project_id=? WHERE a.state='complete' AND a.image=? AND j.state='needs_review' AND j.error_code='native_tool_call_recorded' AND j.human_review<>'failed' AND NOT ${ownerArtifactRejectedSql('j','a.artifact_sha256')} ORDER BY a.finished_at DESC LIMIT 12`).bind(id,PYTHON_IMAGE).all();
 return (results||[]).filter(r=>ID.test(r.id||'')&&HASH.test(r.artifact_sha256||'')&&PYTHON_KINDS.includes(r.artifact_type)&&Number.isSafeInteger(r.bytes)&&r.bytes>0&&r.bytes<=MAX).map(r=>({...r,href:'/api/hud/tools/python-file/'+r.id+'/'+r.artifact_sha256}));
}
