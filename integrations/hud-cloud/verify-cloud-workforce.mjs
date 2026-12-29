#!/usr/bin/env node
// Read-only production proof for the EXISTING owner-private Cloudflare D1.
// No model calls, task submissions, STOP changes or review decisions.
// The ordinary-key check may renew the existing read-only readiness lease.
import {walterReviewFormat} from './walter-review-format.mjs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {CF_ROUTE,CF_FRESH_MS} from './hosted-cloudflare-proof.mjs';
import {createHash} from 'node:crypto';
import {extractApprovedHeaderOutput,parsePatch,approvedDrawerSafeArea,approvedFootnoteSafeArea,functionalPatchProjection,nativeStandingCandidate} from './github-patch-gateway.mjs';
import {workforceTimeline,verifiedHostedWorkforceReceipt,artifactPage,projectIndex,conceptPage,workspaceSearch,workspaceSearchIssue,hostedAdmissionEvidence,hostedRouteEvidence} from '../../dashboard/command-center/native-v8-9/operator-workspace.mjs';
import {recordedChatUsage} from '../../dashboard/command-center/native-v8-9/mission-atlas.mjs';
const ORIGIN='https://rovor-hud-telemetry.rovordigital.workers.dev';
// A fixed, public-safe projection for the one pre-authorized CSS objective.
// Never return arbitrary model text, titles, summary, prompt or job IDs.
// An exact valid declaration is already within the public draft scope; an
// invalid output is represented only as a fixed diagnostic category.
export function scopedHeaderPatchProjection(raw,sourceCommit){
 const found=extractApprovedHeaderOutput(raw,sourceCommit);
 if(found.state!=='exact_public_header_declaration')return {state:found.state,...(found.format?{format:found.format}:{})};
 const {decl}=found;
 return {state:found.state,format:found.format,variant:found.variant,source_commit:sourceCommit,blob_sha:found.blob_sha,before:decl.before,after:decl.after,
  ...(decl.beforeRule===null?{}:{before_rule_sha256:createHash('sha256').update(decl.beforeRule).digest('hex')})};
}
// Narrow projection of the next real public CSS objective. Do not return
// noncanonical model prose, names, summaries, prompts or arbitrary fields.
function scopedCssPatchProjection(raw,sourceCommit,approved,state){
 const path='dashboard/command-center/native-v8-9/hud-mobile.css';
 let c;try{c=parsePatch(raw,sourceCommit,{ROVOR_GITHUB_PATCH_PATHS:JSON.stringify([path])}).change;}catch{return {state:'schema_or_source_mismatch'};}
 if(!approved(c))return {state:'not_exact_safe_declaration'};
 return {state,source_commit:sourceCommit,blob_sha:c.blob_sha,before:c.before.trim(),after:c.after.trim()};
}
export function scopedDrawerPatchProjection(raw,sourceCommit){
 return scopedCssPatchProjection(raw,sourceCommit,approvedDrawerSafeArea,'exact_public_drawer_declaration');
}
export function scopedFootnotePatchProjection(raw,sourceCommit){
 return scopedCssPatchProjection(raw,sourceCommit,approvedFootnoteSafeArea,'exact_public_footnote_declaration');
}
// Only the actual known public CSS candidate, never arbitrary model output,
 // identifiers, private prompt, or summary. Verify before/after against the
 // exact deterministic source rule and expose only area and safe digest.
export function scopedNativeReadabilityPatchProjection(raw,sourceCommit){
 const path='dashboard/command-center/native-v8-9/operator-workspace.css';
 let c;try{c=parsePatch(raw,sourceCommit,{ROVOR_GITHUB_PATCH_PATHS:JSON.stringify([path])}).change;}catch{return {state:'schema_or_source_mismatch'};}
 const expected=nativeStandingCandidate(c.before);
 if(!expected||expected.after!==c.after)return {state:'not_exact_native_readability_replacement'};
 return {state:'exact_native_readability_replacement',area:expected.area,source_commit:sourceCommit,blob_sha:c.blob_sha};
}
// Expose only a fixed review format category, never the reason or arbitrary
// worker response. Distinguish substantive escalation from formatting.
export function reviewFormat(raw){
 if(typeof raw!=='string'||!raw.length||raw.length>2000)return null;
 return walterReviewFormat(raw);
}

function preservedReviewFormat(job){
 const format=job?.walter_response_format;
 return ['noncanonical','explicit_escalation','escalation_format_invalid','accept_format_invalid','exact_accept','accept_normalizable'].includes(format)?format:reviewFormat(job?.walter_reason);
}
async function inspectScopedArtifact(job,request,projection){
 try{
  const resource='/api/hud/workforce/artifact/'+job.id+'/'+job.output_sha256;
  const file=await request(resource,true);
  if(file.status!==200||file.headers.get('X-ROVOR-Output-SHA256')!==job.output_sha256||
    !file.headers.get('Content-Type')?.startsWith('text/plain')||
    !/no-store/.test(file.headers.get('Cache-Control')||''))return {state:'artifact_unavailable'};
  const chunks=[],reader=file.body?.getReader();let len=0;
  if(!reader)return {state:'artifact_unavailable'};
  try{for(;;){const next=await reader.read();if(next.done)break;len+=next.value.byteLength;if(len>12000)return {state:'artifact_size_invalid'};chunks.push(next.value);}}
  finally{await reader.cancel().catch(()=>{});}
  const bytes=Buffer.concat(chunks.map(c=>Buffer.from(c)));
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(!len||hash!==job.output_sha256)return {state:'artifact_digest_mismatch'};
  return projection(new TextDecoder('utf-8',{fatal:true}).decode(bytes),job.source_commit);
 }catch{return {state:'artifact_unavailable'};}
}


// Exercise the actual ordinary browser login and action authorization, with
// invalid-only action bodies. The single readiness request is the same
// read-only metadata demand as opening Ask ROVOR (never a model call or job).
// Report only fixed public-safe aggregates; no cookie, prompt or result body.
export async function verifyNormalBrowserWorkflows({token,send=fetch,clock=Date.now,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),polls=4}){
 if(typeof token!=='string'||token.length<32||/[\r\n]/.test(token))throw Error('private_reader_secret_missing');
 const post=(resource,body,headers={})=>send(ORIGIN+resource,{method:'POST',redirect:'manual',cache:'no-store',
  headers:{Origin:ORIGIN,'Content-Type':'application/json',...headers},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
 const get=(resource,headers)=>send(ORIGIN+resource,{method:'GET',redirect:'manual',cache:'no-store',headers,signal:AbortSignal.timeout(12000)});
 const login=await post('/login',{token});
 if(login.status!==204)throw Error('normal_key_login_not_verified');
 const loginCookies=login.headers.getSetCookie?.()||[];
 const reader=loginCookies.find(x=>x.startsWith('rovor_hud_reader=')&&!x.includes('Max-Age=0'))?.split(';')[0];
 if(!reader||loginCookies.some(x=>/^rovor_hud_owner=/.test(x)&&!x.includes('Max-Age=0')))throw Error('normal_key_cookie_not_verified');
 const base={'Cookie':reader,'Sec-Fetch-Site':'same-origin'};
 // An invalid action must be rejected even before readiness, for anonymous
 // and bearer service access. Never send a real confirm or source objective.
 for(const [headers,status] of [[{},401],[{Authorization:'Bearer '+token},403]]){
  const r=await post('/api/hud/chat/evolve',{},headers);if(r.status!==status)throw Error('normal_work_action_boundary_not_verified');await r.body?.cancel().catch(()=>{});
 }
 const ready=await post('/api/hud/chat/ready',{},base);
 if(ready.status!==200)throw Error('normal_key_readiness_not_verified');
 const chat=(ready.headers.getSetCookie?.()||[]).find(x=>x.startsWith('__Host-rovor_chat=')&&!x.includes('Max-Age=0'))?.split(';')[0];
 if(!chat)throw Error('normal_key_chat_session_not_verified');
 const signed={...base,Cookie:reader+'; '+chat};
 const bad=await post('/api/hud/chat/evolve',{},signed);
 if(bad.status!==400||(await bad.json()).error!=='explicit_autonomy_request_required')throw Error('normal_key_work_action_not_verified');
 const invalidRoutes=[
  ['/api/hud/owner/website-inspect',{invalid:true},'invalid_tool_request'],
  ['/api/hud/owner/website-link-check',{},'invalid_tool_request'],
  ['/api/hud/owner/search-discovery-audit',{invalid:true},'invalid_tool_request'],
  ['/api/hud/projects',{},'invalid_project'],
  ['/api/hud/ideas/archive',{},'invalid_idea']
 ];
 for(const [route,body,error] of invalidRoutes){
  const r=await post(route,body,base);if(r.status!==400||(await r.json()).error!==error)throw Error('normal_key_workspace_action_not_verified');
 }
 // Read an intentionally nonexistent session-bound receipt. This checks
 // the current D1 source-receipt/alias schema without creating an edit.
 const absentSource=await get('/api/hud/chat/source-request/'+'0'.repeat(64),signed);
 if(absentSource.status!==404||(await absentSource.json()).error!=='source_request_not_found')throw Error('normal_key_source_receipt_boundary_not_verified');
 const ideas=await get('/api/hud/ideas?view=saved&invalid=1',base);
 if(ideas.status!==400||(await ideas.json()).error!=='invalid_idea')throw Error('normal_key_saved_ideas_not_verified');
 let state=hostedRouteEvidence(await ready.json(),clock());
 if(!state)throw Error('normal_key_route_catalog_invalid');
 const currentProviders=()=>new Set(state.state==='selectable'?state.models.map(x=>x.split('/')[0]):[]);
 // Allow a cold VPS proof cycle to add routes, even when one model is
 // already selectable. Four is a historical observation, never a pass
 // requirement; report the actual catalog at the end of this bounded read.
 for(let i=0;i<Math.min(4,Math.max(0,polls))&&state.state!=='stopped'&&currentProviders().size<4;i++){
  await pause(5000);
  const reply=await get('/api/hud/chat/models',signed);
  if(reply.status!==200)throw Error('normal_key_route_catalog_not_verified');
  state=hostedRouteEvidence(await reply.json(),clock());
  if(!state)throw Error('normal_key_route_catalog_invalid');
 }
 const usagePath='/api/hud/omniroute/route-admission';
 const [browserUsage,bearerUsage]=await Promise.all([get(usagePath,base),get(usagePath,{Authorization:'Bearer '+token})]);
 if(browserUsage.status!==200||bearerUsage.status!==200)throw Error('normal_key_recorded_chat_usage_unavailable');
 const actual=recordedChatUsage((await browserUsage.json()).chat_recorded_usage,clock());
 if(!actual||Object.hasOwn(await bearerUsage.json(),'chat_recorded_usage'))throw Error('normal_key_recorded_chat_usage_boundary_not_verified');
 const labels=new Set(['groq','gemini','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface','bazaarlink']);
 const providers=state.state==='selectable'?[...new Set(state.models.map(x=>x.split('/')[0]).filter(x=>labels.has(x)))].sort():[];
 return {normal_key_source_receipt_boundary_verified:true,normal_key_recorded_chat_usage_verified:true,normal_key_recorded_chat_usage_provider_count:actual.size,normal_key_continuation_verified:true,normal_key_website_tools_verified:true,normal_key_project_ideas_verified:true,
  normal_key_catalog_state:state.state,normal_key_selectable_routes:state.state==='selectable'?state.models.length:state.state==='stopped'?0:null,
  normal_key_selectable_providers:providers,normal_key_catalog_observed_at:state.observedAt??null,normal_key_inference_sent:false};
}

export async function verifyWorkforce({token,send=fetch,now=Date.now(),verifyArtifact=false,verifyProjects=false,verifyConcepts=false,verifySearch=false,verifyAdmission=false,verifyManualArt=false,verifyNormalBrowser=false}={}){
 const startedWall=Date.now();
 if(typeof token!=='string'||token.length<32||/[\r\n]/.test(token))
  throw Error('private_reader_secret_missing');
 async function request(resource,authenticated,method='GET'){
  const response=await send(ORIGIN+resource,{method,redirect:'manual',cache:'no-store',
   headers:authenticated?{Authorization:'Bearer '+token}:{},
   signal:AbortSignal.timeout(12000)});
  return response;
 }
 let manualArtBrowserVerified=false;
 if(verifyManualArt){
  const path='/api/hud/tools/artwork-request',post=async(headers)=>send(ORIGIN+path,{method:'POST',redirect:'manual',cache:'no-store',
   headers:{Origin:ORIGIN,'Content-Type':'application/json',...headers},body:'{}',signal:AbortSignal.timeout(12000)});
  const guest=await post({});if(guest.status!==401)throw Error('anonymous_manual_artwork_not_denied');await guest.body?.cancel().catch(()=>{});
  const bearer=await post({Authorization:'Bearer '+token});if(bearer.status!==403)throw Error('bearer_manual_artwork_not_denied');await bearer.body?.cancel().catch(()=>{});
  const normal=await post({Cookie:'rovor_hud_reader='+encodeURIComponent(token)});
  if(normal.status!==400||(await normal.json()).error!=='invalid_or_sensitive_public_prompt')throw Error('normal_key_manual_artwork_not_verified');
  manualArtBrowserVerified=true;
 }
 const anon=await request('/api/hud/workforce/status',false);
 if(anon.status!==401)throw Error('anonymous_workforce_exposed');
 const anonTick=await request('/api/hud/workforce/tick',false,'POST');
 if(anonTick.status!==401)throw Error('anonymous_workforce_tick_not_denied');
 const readerTick=await request('/api/hud/workforce/tick',true,'POST');
 if(readerTick.status!==401)throw Error('reader_workforce_tick_not_denied');
 const reply=await request('/api/hud/workforce/status',true);
 if(reply.status!==200)throw Error('workforce_private_D1_unavailable_'+reply.status);
 const raw=await reply.text();
 if(raw.length>60000)throw Error('workforce_status_too_large');
 let data;try{data=JSON.parse(raw);}catch{throw Error('workforce_status_invalid');}
 if(data?.source!=='existing_cloudflare_hud_gemini_workforce'||
    data.mac_required!==false||typeof data.enabled!=='boolean'||
    data.configured_model!=='gemini-3.5-flash-lite'||
    data.site_review_ledger_synced!==false||!Array.isArray(data.items)||data.items.length>50||
    data.items.some(x=>typeof x.id!=='string'||typeof x.state!=='string'||
      !['not_recorded','passed','failed'].includes(x.human_review)||
      Object.hasOwn(x,'prompt')||Object.hasOwn(x,'output')))
  throw Error('workforce_private_D1_contract_invalid');
 const schedule=data.native_schedule;
 if(schedule?.source!=='cloudflare_scheduled_event'||!Array.isArray(schedule.recent_ticks)||
    schedule.recent_ticks.length>12)throw Error('native_schedule_readback_invalid');
 const tick=schedule.last_tick;
 const tickFields=['scheduled_at','started_at','finished_at','result_state','http_status',
  'dispatch_reported','job_id','inference_completed'];
 const validTick=t=>t&&Number.isSafeInteger(t.scheduled_at)&&t.scheduled_at>0&&
    Number.isSafeInteger(t.started_at)&&t.started_at>=t.scheduled_at&&
    Number.isSafeInteger(t.finished_at)&&t.finished_at>=t.started_at&&t.finished_at<=now+120000&&
    typeof t.result_state==='string'&&/^[a-z0-9_]{1,80}$/.test(t.result_state)&&
    Number.isInteger(t.http_status)&&t.http_status>=100&&t.http_status<=599&&
    [0,1].includes(t.inference_completed)&&[0,1].includes(t.dispatch_reported);
 if(schedule.recent_ticks.some(t=>!validTick(t))||
    (schedule.recent_ticks.length===0?tick!==null:
     !validTick(tick)||tickFields.some(k=>tick[k]!==schedule.recent_ticks[0][k])))
  throw Error('native_schedule_receipt_invalid');
 const exactItems=data.items.filter(x=>x.state==='needs_review'&&
    /^[a-z0-9][a-z0-9-]{0,149}$/.test(x.id)&&
    Number.isSafeInteger(x.started_at)&&x.started_at>0&&
    Number.isSafeInteger(x.finished_at)&&x.finished_at>=x.started_at&&
    x.finished_at<=now+120000&&x.provider==='google-gemini-cloud'&&
    x.requested_model===data.configured_model&&x.actual_model===data.configured_model&&
    typeof x.output_sha256==='string'&&/^[a-f0-9]{64}$/.test(x.output_sha256)&&
    Number.isSafeInteger(x.tokens_input)&&x.tokens_input>=0&&
    Number.isSafeInteger(x.tokens_output)&&x.tokens_output>=0);
 // Correlate scheduled receipts to the exact persisted job rather than counting
 // manual pilots or a scheduler's uncorroborated dispatch flag as autonomy.
 const nativeMatches=schedule.recent_ticks.filter(t=>t?.inference_completed===1&&
    t.dispatch_reported===1&&t.result_state==='needs_review'&&t.http_status===200&&
    Number.isSafeInteger(t.scheduled_at)&&t.scheduled_at>0&&
    Number.isSafeInteger(t.started_at)&&Number.isSafeInteger(t.finished_at)&&
    exactItems.some(j=>j.id===t.job_id&&j.state==='needs_review'&&
      Number.isSafeInteger(j.started_at)&&Number.isSafeInteger(j.finished_at)&&
      t.started_at<=j.started_at&&j.started_at<=j.finished_at&&j.finished_at<=t.finished_at));
 // The latest 50 visible jobs are NOT a complete rolling-day ledger. Trust only
 // the server-computed admission snapshot after validating its exact contract.
 // Never infer capacity, reset time, or recurring readiness from recent rows.
 const admission=data.admission;
 const nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
 const counters=['queued_jobs','running_or_uncertain','pending_reviews','rolling_day_attempts',
  'rolling_day_limit','pending_review_limit','fresh_unattempted_discoveries'];
 if(!admission||admission.source!=='read_only_private_D1'||
    admission.provider_admission_verified_by_this_read!==false||
    typeof data.recurring_execution_authorized!=='boolean'||
    !Number.isSafeInteger(admission.observed_at)||admission.observed_at>now+120000||
    now-admission.observed_at>300000||
    counters.some(k=>!nonnegative(admission[k]))||
    admission.rolling_day_limit<1||admission.pending_review_limit<1||
    !Array.isArray(admission.observed_constraints)||
    admission.observed_constraints.some(x=>typeof x!=='string')||
    new Set(admission.observed_constraints).size!==admission.observed_constraints.length)
  throw Error('workforce_admission_readback_invalid');
 const backgroundUsed=admission.background_attempts===undefined?admission.rolling_day_attempts:admission.background_attempts;
 if(!nonnegative(backgroundUsed)||backgroundUsed>admission.rolling_day_attempts)throw Error("workforce_background_count_invalid");
 if(admission.priority_queued_jobs!==undefined&&(!nonnegative(admission.priority_queued_jobs)||!nonnegative(admission.background_queued_jobs)||
    admission.priority_queued_jobs+admission.background_queued_jobs!==admission.queued_jobs||
    !nonnegative(admission.background_attempt_limit)||!nonnegative(admission.priority_attempt_limit)||admission.priority_attempt_limit!==admission.rolling_day_limit||
    admission.background_attempt_limit>admission.priority_attempt_limit||admission.priority_reserve_active!==(backgroundUsed>=admission.background_attempt_limit&&admission.rolling_day_attempts<admission.priority_attempt_limit)))
  throw Error('workforce_priority_reserve_readback_invalid');
 if(admission.earliest_background_slot_at!==undefined&&
    (!Number.isSafeInteger(admission.background_attempt_limit)||admission.background_attempt_limit<1||
     (backgroundUsed<admission.background_attempt_limit&&admission.rolling_day_attempts<admission.rolling_day_limit?admission.earliest_background_slot_at!==null:
      !Number.isSafeInteger(admission.earliest_background_slot_at)||admission.earliest_background_slot_at<=admission.observed_at||admission.earliest_background_slot_at>admission.observed_at+86400001)))
  throw Error('workforce_background_slot_readback_invalid');
 if(admission.source_requests_waiting!==undefined&&(!nonnegative(admission.source_requests_waiting)||admission.source_requests_waiting>12||
    !(admission.source_requests_waiting===0?admission.oldest_source_request_at===null:Number.isSafeInteger(admission.oldest_source_request_at)&&admission.oldest_source_request_at>0&&admission.oldest_source_request_at<=admission.observed_at)))
  throw Error('workforce_source_waiting_readback_invalid');
 const reasons=[
  !data.enabled?'stop_closed':null,
  !data.recurring_execution_authorized?'standing_authorization_inactive':null,
  admission.running_or_uncertain>0?'running_or_uncertain_claim':null,
  admission.rolling_day_attempts>=admission.rolling_day_limit?'rolling_day_attempt_limit':null,
  data.execution_transport!=='hosted_omniroute'&&admission.pending_reviews>=admission.pending_review_limit?'pending_review_limit':null,
  admission.queued_jobs===0?'no_queued_job':null,
  admission.fresh_unattempted_discoveries===0?'no_fresh_unattempted_discovery':null
 ].filter(Boolean);
 if(admission.observed_constraints.length!==reasons.length||
    reasons.some(x=>!admission.observed_constraints.includes(x)))
  throw Error('workforce_admission_readback_inconsistent');
 const slot=admission.earliest_rolling_slot_at;
 if(reasons.includes('rolling_day_attempt_limit')?
    !Number.isSafeInteger(slot)||slot<=admission.observed_at||
     slot>admission.observed_at+86400001:
    slot!==null)
  throw Error('workforce_admission_readback_inconsistent');
 const h=data.hosted_presence;
 const transport=data.execution_transport==='hosted_omniroute'?'hosted_omniroute':'direct_gemini';
 let contactAt=null,routeAt=null,contactFresh=false,routeFresh=false;
 if(transport==='hosted_omniroute'&&h!==null&&h!==undefined){
  const validAt=t=>t===null||(Number.isSafeInteger(t)&&t>0&&t<=admission.observed_at);
  const allowedRoute=h.route==='openrouter/google/gemma-4-31b-it:free'||h.route===CF_ROUTE;
  const routeFreshMs=h.route===CF_ROUTE?CF_FRESH_MS:300000;
  if(h.source!=='authenticated_private_hosted_policy'||h.inference_proven!==false||
    !validAt(h.last_contact_at)||!validAt(h.last_route_verified_at)||
    h.contact_fresh!==(h.last_contact_at!==null&&admission.observed_at-h.last_contact_at<=120000)||
    h.route_proof_fresh!==(h.last_route_verified_at!==null&&admission.observed_at-h.last_route_verified_at<=routeFreshMs)||
    (h.last_route_verified_at===null?h.route!==null:!allowedRoute))
    throw Error('hosted_contact_readback_invalid');
  contactAt=h.last_contact_at;routeAt=h.last_route_verified_at;
  contactFresh=h.contact_fresh;routeFresh=h.route_proof_fresh;
 }
 let artifactVerified=false,artifactIndexVerified=false,artifactIndexPageCount=null,searchKnownId=null;
 if(verifyArtifact){
  const anonymousIndex=await request('/api/hud/workforce/artifacts',false);
  if(anonymousIndex.status!==401)throw Error('anonymous_artifact_index_exposed');
  await anonymousIndex.body?.cancel().catch(()=>{});
  const privateIndex=await request('/api/hud/workforce/artifacts',true);
  if(privateIndex.status!==200)throw Error('private_artifact_index_unavailable');
  const rawIndex=await privateIndex.text();
  if(rawIndex.length>30000)throw Error('private_artifact_index_too_large');
  const index=JSON.parse(rawIndex),projection=artifactPage(index,'',now+Math.max(0,Date.now()-startedWall));
  if(!projection||index.items.some(x=>Object.hasOwn(x,'output')||Object.hasOwn(x,'prompt')))throw Error('private_artifact_index_invalid');
  artifactIndexVerified=true;artifactIndexPageCount=index.items.length;
  const selected=index.items[0];searchKnownId=index.items.find(x=>x.id.startsWith('gc-')&&x.id.length<=80&&!x.id.startsWith('gc-native-python-'))?.id??null;
  if(selected){
   const python=projection.files[0].python===true;
   const audio=selected.artifact_type==='audio_wav',recovered=['recovered_csv','recovered_html'].includes(selected.artifact_type),archive=['terminal_archive','blender_archive'].includes(selected.artifact_type);
   const edition=selected.artifact_type==='portfolio_html',portfolio=Boolean(selected.portfolio_preview)&&!edition;
   const resource=archive?'/api/hud/tools/terminal-file/'+selected.id+'/'+selected.output_sha256:portfolio?'/api/hud/workforce/artifact/'+selected.id+'/'+selected.output_sha256:projection.files[0].href;
   const expectedType=audio?'audio/wav':archive?'application/zip':recovered?'text/'+selected.artifact_type.slice(10):edition?'text/html':python?{csv:'text/csv',html:'text/html',svg:'image/svg+xml'}[selected.artifact_type]:'text/plain';
   const expectedFilename=audio?'rovor-original-product-soundtrack.wav':edition?'rovor-studio-motion-portfolio.html':selected.artifact_type==='blender_archive'?'rovor-blender_studio_scene.zip':recovered?'rovor-recovered-'+selected.id.slice(0,8)+'.'+selected.artifact_type.slice(10):python?'rovor-python-'+selected.id.slice(17,25)+'.'+selected.artifact_type:'rovor-'+selected.id+'.txt';
   const bound=audio?441044:edition?6291456:selected.artifact_type==='blender_archive'?2097152:archive?131072:recovered?22000:120000;
   const anonymous=await request(resource,false);if(anonymous.status!==401)throw Error('anonymous_artifact_exposed');
   await anonymous.body?.cancel().catch(()=>{});
   const file=await request(resource,true);
   const filename=file.headers.get('Content-Disposition')||'';
   const validFilename=selected.artifact_type==='terminal_archive'?/^attachment; filename="rovor-(website_starter_kit|brand_asset_kit|brand_motion_clip|brand_raster_kit)\.zip"$/.test(filename):filename==='attachment; filename="'+expectedFilename+'"';
   const validType=archive||audio?file.headers.get('Content-Type')===expectedType:file.headers.get('Content-Type')?.startsWith(expectedType+';');
   if(file.status!==200||file.headers.get(python||archive||recovered||edition||audio?'X-ROVOR-Artifact-SHA256':'X-ROVOR-Output-SHA256')!==selected.output_sha256||
      !validType||!validFilename||
      !/no-store/.test(file.headers.get('Cache-Control')||''))throw Error('saved_artifact_readback_invalid');
   const chunks=[],reader=file.body?.getReader();let len=0;
   if(!reader)throw Error('saved_artifact_readback_invalid');
   try{for(;;){const next=await reader.read();if(next.done)break;len+=next.value.byteLength;if(len>bound)throw Error('saved_artifact_readback_too_large');chunks.push(next.value);}}
   finally{await reader.cancel().catch(()=>{});}
   const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',Buffer.concat(chunks.map(c=>Buffer.from(c))))),b=>b.toString(16).padStart(2,'0')).join('');
   if(!len||len!==selected.bytes||actual!==selected.output_sha256)throw Error('saved_artifact_readback_digest_mismatch');
   artifactVerified=true;
  }
 }
 let admissionVerified=null,policyProviders=null,selectableProviders=null,independentCatalog=null,catalogObservedAt=null,cooldownProviders=null,outputProviders=null,outputCount=null,ownerPausedProviders=null,providerRouteStates=null,geminiSetup=null;
 if(verifyAdmission){
  const resource='/api/hud/omniroute/route-admission';
  const denied=await request(resource,false);if(denied.status!==401)throw Error('anonymous_hosted_admission_exposed');
  await denied.body?.cancel().catch(()=>{});
  const reply=await request(resource,true);if(reply.status!==200)throw Error('private_hosted_admission_unavailable');
  const raw=await reply.text();if(raw.length>20000)throw Error('private_hosted_admission_invalid');
  const data=JSON.parse(raw),model=hostedAdmissionEvidence(data,data.observed_at);
  if(!model||Math.abs(now+Math.max(0,Date.now()-startedWall)-model.observedAt)>120000)throw Error('private_hosted_admission_invalid');
  admissionVerified=true;policyProviders=model.rows.filter(r=>r.policy>0).length;
  independentCatalog=model.independentCatalog;catalogObservedAt=model.catalogAt;
  selectableProviders=model.catalogAt===null?null:model.rows.filter(r=>r.state==='selectable').length;
  cooldownProviders=model.rows.filter(r=>r.held>0).length;
  outputProviders=model.rows.filter(r=>r.outputCount>0).length;outputCount=model.rows.reduce((n,r)=>n+r.outputCount,0);
  ownerPausedProviders=model.rows.filter(r=>r.pausedAt!==null).length;
  providerRouteStates=model.rows.map(r=>({provider:r.provider,state:r.state,policy:r.policy,held:r.held,output_count_30d:r.outputCount,dispatch_count_24h:r.dispatchCount24h??null,last_free_check_at:r.lastFreeCheckAt??null}));
  const g=data.providers.find(x=>x.provider==='gemini')?.setup;
  const config=['model_not_enabled','inference_key_format_unconfirmed','monitor_project_unconfigured','monitor_identity_unconfirmed','monitor_credential_unconfigured','configured'];
  const stages=['connection_identity_mismatch','metadata_token_unavailable','free_status_token_unavailable','key_lookup_unavailable','key_lookup_mismatch','free_status_unavailable','project_identity_unavailable','project_identity_mismatch','project_not_unbilled','catalog_unavailable','model_not_listed','proof_unconfirmed','verified'];
  if(g&&config.includes(g.configuration))geminiSetup={configuration:g.configuration,
   last_binding_state:stages.includes(g.last_binding_state)?g.last_binding_state:null,
   last_binding_checked_at:Number.isSafeInteger(g.last_binding_checked_at)&&g.last_binding_checked_at>0&&g.last_binding_checked_at<=data.observed_at?g.last_binding_checked_at:null};
 }
 let projectLibraryVerified=false,projectCount=null;
 if(verifyProjects){
  const anonProjects=await request('/api/hud/projects',false);
  if(anonProjects.status!==401)throw Error('anonymous_project_library_exposed');
  await anonProjects.body?.cancel().catch(()=>{});
  const readerWrite=await request('/api/hud/projects',true,'POST');
  if(readerWrite.status!==403)throw Error('reader_project_write_not_denied');
  await readerWrite.body?.cancel().catch(()=>{});
  const anonLink=await request('/api/hud/projects/assignment',false,'POST');
  if(anonLink.status!==401)throw Error('anonymous_assignment_link_not_denied');
  await anonLink.body?.cancel().catch(()=>{});
  const readerLink=await request('/api/hud/projects/assignment',true,'POST');
  if(readerLink.status!==403)throw Error('reader_assignment_link_not_denied');
  await readerLink.body?.cancel().catch(()=>{});
  const anonHandoff=await request('/api/hud/projects/handoff',false);
  if(anonHandoff.status!==401)throw Error('anonymous_project_handoff_not_denied');
  await anonHandoff.body?.cancel().catch(()=>{});
  const readerKnowledge=await request('/api/hud/projects/knowledge',true,'POST');
  if(readerKnowledge.status!==403)throw Error('reader_project_knowledge_not_denied');
  await readerKnowledge.body?.cancel().catch(()=>{});
  const privateProjects=await request('/api/hud/projects',true);
  if(privateProjects.status!==200)throw Error('private_project_library_unavailable');
  const raw=await privateProjects.text();if(raw.length>128000)throw Error('project_library_too_large');
  const data=projectIndex(JSON.parse(raw),now+Math.max(0,Date.now()-startedWall));
  if(!data)throw Error('private_project_library_invalid');
  const project=data.items[0],reportPath='/api/hud/projects/reports?id='+(project?.id||'00000000-0000-4000-8000-000000000000')+'&revision='+(project?.revision||1);
  const anonReports=await request(reportPath,false);
  if(anonReports.status!==401)throw Error('anonymous_project_reports_exposed');
  await anonReports.body?.cancel().catch(()=>{});
  const readerReportWrite=await request('/api/hud/projects/reports',true,'POST');
  if(readerReportWrite.status!==403)throw Error('reader_project_reports_write_not_denied');
  await readerReportWrite.body?.cancel().catch(()=>{});
  const privateReportLinks=await request(reportPath,true);
  if(privateReportLinks.status!==(project?200:409))throw Error('private_project_reports_unavailable');
  const linked=await privateReportLinks.json();
  if(project?(linked.source!=='private_d1_project_reports'||linked.project_id!==project.id||linked.project_revision!==project.revision||!Array.isArray(linked.links)||linked.links.length>12):linked.error!=='project_revision_conflict')throw Error('private_project_reports_invalid');
  const privateDocumentPaths=['/api/hud/owner/documents','/api/hud/owner/document/00000000-0000-4000-8000-000000000000/'+'0'.repeat(64),'/api/hud/projects/documents?id=00000000-0000-4000-8000-000000000000&revision=1','/api/hud/projects/revision?id=00000000-0000-4000-8000-000000000000&revision=1&current_revision=2'];
  for(const route of privateDocumentPaths){
   const guest=await request(route,false);if(guest.status!==401)throw Error('anonymous_owner_document_exposed');
   await guest.body?.cancel().catch(()=>{});
   const viewer=await request(route,true);if(viewer.status!==403)throw Error('reader_owner_document_exposed');
   await viewer.body?.cancel().catch(()=>{});
  }
  const viewerDocWrite=await request(privateDocumentPaths[0],true,'POST');
  if(viewerDocWrite.status!==403)throw Error('reader_owner_document_mutation_exposed');
  await viewerDocWrite.body?.cancel().catch(()=>{});
  const docLinkWrite=await request('/api/hud/projects/documents',true,'POST');
  if(docLinkWrite.status!==403)throw Error('reader_project_document_mutation_exposed');
  await docLinkWrite.body?.cancel().catch(()=>{});
  const canonical='/api/hud/owner/canonical-assignments';
  for(const method of ['GET','POST']){
   const guest=await request(canonical,false,method);
   if(guest.status!==401)throw Error('anonymous_owner_assignment_exposed');
   await guest.body?.cancel().catch(()=>{});
   const viewer=await request(canonical,true,method);
   if(viewer.status!==403)throw Error('reader_owner_assignment_exposed');
   await viewer.body?.cancel().catch(()=>{});
  }
  projectLibraryVerified=true;projectCount=data.items.length;
 }
 let conceptLibraryVerified=false,conceptCount=null;
 if(verifyConcepts){
  const anonymous=await request('/api/hud/tools/concept-images',false);
  if(anonymous.status!==401)throw Error('anonymous_concept_library_exposed');
  await anonymous.body?.cancel().catch(()=>{});
  const ownerWrite=await request('/api/hud/owner/concept-image',true,'POST');
  if(ownerWrite.status!==403)throw Error('reader_concept_generation_not_denied');
  await ownerWrite.body?.cancel().catch(()=>{});
  const reply=await request('/api/hud/tools/concept-images',true);
  if(reply.status!==200)throw Error('private_concept_library_unavailable');
  const raw=await reply.text();if(raw.length>90000)throw Error('concept_library_too_large');
  const data=conceptPage(JSON.parse(raw),now+Math.max(0,Date.now()-startedWall));
  if(!data||data.items.some(x=>Object.hasOwn(x,'content')||Object.hasOwn(x,'raw_response')))throw Error('private_concept_library_invalid');
  conceptLibraryVerified=true;conceptCount=data.saved_count;
 }
 let workspaceSearchVerified=false,workspaceSearchKnownJob=null;
 if(verifySearch){
  const q=searchKnownId||'ROVOR',resource='/api/hud/search?'+new URLSearchParams({q});
  const anon=await request(resource,false);if(anon.status!==401)throw Error('anonymous_workspace_search_exposed');await anon.body?.cancel().catch(()=>{});
  let verified=null,issue='envelope';
  for(let attempt=0;attempt<3;attempt++){
   const privateSearch=await request(resource,true);if(privateSearch.status!==200)throw Error('private_workspace_search_unavailable');
   const raw=await privateSearch.text();if(raw.length>50000)throw Error('workspace_search_too_large');
   const parsed=JSON.parse(raw),at=now+Math.max(0,Date.now()-startedWall);
   if(Object.hasOwn(parsed,'documents'))throw Error('owner_document_search_reader_exposed');
   issue=workspaceSearchIssue(parsed,q,at);
   if(issue===null){verified=workspaceSearch(parsed,q,at);break;}
   // During an atomic release, edge propagation may briefly serve the previous
   // search envelope. Retry only this explicit, non-mutating compatibility case.
   if(issue!=='knowledge_missing'||attempt===2)break;
   await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));
  }
  if(!verified)throw Error('private_workspace_search_invalid_'+issue);
  workspaceSearchVerified=true;workspaceSearchKnownJob=searchKnownId===null?null:verified.jobs.items.some(x=>x.id===searchKnownId);
  if(workspaceSearchKnownJob===false)throw Error('known_saved_job_not_found');
 }
 const mobileLabelJob=data.items.find(x=>x.title==='Improve narrow-phone workload control readability'&&x.employee==='Mike');
 const scopedCount=x=>Number.isSafeInteger(x)&&x>=0&&x<=1000?x:null;
 const scopedFailed=typeof mobileLabelJob?.hosted_429_receipts==='number'?scopedCount(mobileLabelJob.hosted_429_receipts):null;
 const scopedRequeues=scopedCount(mobileLabelJob?.hosted_requeues);
 const other429s=data.items.filter(x=>x.id!==mobileLabelJob?.id&&x.error_code==='chat_rate_limited'&&scopedCount(x.hosted_429_receipts)!==null);
 const other429Count=other429s.reduce((n,x)=>n+x.hosted_429_receipts,0);
 const safe429At=x=>Number.isSafeInteger(x)&&x>0&&x<=now+Math.max(0,Date.now()-startedWall)+5000?x:null;
 const latestOther429=other429s.reduce((n,x)=>Math.max(n,safe429At(x.hosted_latest_429_at)||0),0)||null;
 const scopedMobileTaskState=mobileLabelJob&&['queued','running','needs_review','failed','uncertain'].includes(mobileLabelJob.state)?mobileLabelJob.state:null;
 const exact=exactItems.length;
 // Independently exercise the actual user-facing reducer on authenticated D1.
 // Publish counts only, even if records are malformed or incomplete.
 const timeline=workforceTimeline(data,admission.observed_at);
 const headerJob=data.items.find(x=>x.title==='Make mobile panel close control notch-safe'&&x.employee==='Mike');
 const headerState=headerJob&&['queued','running','needs_review','failed','uncertain'].includes(headerJob.state)?headerJob.state:null;
 const headerReceipt=timeline&&headerJob?verifiedHostedWorkforceReceipt(headerJob,admission.observed_at):null;
 const headerPatch=verifyArtifact&&headerReceipt?await inspectScopedArtifact(headerJob,request,scopedHeaderPatchProjection):null;
 const headerIndependentlyRepaired=!!headerReceipt&&headerJob?.superseded_reason==='independent_header_repair'&&
  /^[a-f0-9]{40}$/.test(headerJob.superseded_commit||'')&&Number.isSafeInteger(headerJob.superseded_at)&&
  headerJob.superseded_at>=headerJob.finished_at&&headerJob.superseded_at<=admission.observed_at;
 const drawerJob=data.items.find(x=>x.title==='Keep mobile detail panel content inside phone cutouts'&&x.employee==='Mike');
 const drawerState=drawerJob&&['queued','running','needs_review','failed','uncertain'].includes(drawerJob.state)?drawerJob.state:null;
 const drawerReceipt=timeline&&drawerJob?verifiedHostedWorkforceReceipt(drawerJob,admission.observed_at):null;
 const drawerPatch=verifyArtifact&&drawerReceipt?await inspectScopedArtifact(drawerJob,request,scopedDrawerPatchProjection):null;
 const drawerWalter=drawerJob&&['walter_accepted','walter_escalated'].includes(drawerJob.walter_verdict)?drawerJob.walter_verdict:null;
 const footnoteJob=data.items.find(x=>x.title==='Keep mobile status footer readable around phone cutouts'&&x.employee==='Mike');
 const footnoteState=footnoteJob&&['queued','running','needs_review','failed','uncertain'].includes(footnoteJob.state)?footnoteJob.state:null;
 const footnoteReceipt=timeline&&footnoteJob?verifiedHostedWorkforceReceipt(footnoteJob,admission.observed_at):null;
 const footnotePatch=verifyArtifact&&footnoteReceipt?await inspectScopedArtifact(footnoteJob,request,scopedFootnotePatchProjection):null;
 const footnoteWalter=footnoteJob&&['walter_accepted','walter_escalated'].includes(footnoteJob.walter_verdict)?footnoteJob.walter_verdict:null;

 const normalBrowser=verifyNormalBrowser?await verifyNormalBrowserWorkflows({token,send}):{};
 return {source:'existing_cloudflare_hud',private_auth_verified:true,...normalBrowser,
  writer_only_tick_verified:true,scoped_mobile_readability_task_state:scopedMobileTaskState,scoped_mobile_readability_429_receipts:scopedFailed,scoped_mobile_readability_requeues:scopedRequeues,scoped_mobile_readability_last_429_at:safe429At(mobileLabelJob?.hosted_latest_429_at),other_visible_last_429_at:latestOther429,other_visible_rate_limited_jobs:other429s.length,other_visible_429_receipts:other429Count,private_project_library_verified:projectLibraryVerified,private_project_report_boundary_verified:projectLibraryVerified,private_owner_document_boundary_verified:projectLibraryVerified,private_owner_canonical_assignment_boundary_verified:projectLibraryVerified,hosted_route_admission_verified:admissionVerified,hosted_independent_catalog_verified_before_browser:independentCatalog,hosted_catalog_observed_at_before_browser:catalogObservedAt,hosted_policy_provider_count:policyProviders,hosted_selectable_provider_count:selectableProviders,hosted_cooldown_provider_count:cooldownProviders,hosted_output_provider_count_30d:outputProviders,hosted_output_count_30d:outputCount,hosted_owner_paused_provider_count:ownerPausedProviders,hosted_provider_route_states:providerRouteStates,gemini_current_setup:geminiSetup,private_project_count:projectCount,private_concept_library_verified:conceptLibraryVerified,manual_artwork_normal_key_verified:manualArtBrowserVerified,private_concept_saved_count:conceptCount,private_workspace_search_verified:workspaceSearchVerified,workspace_search_known_job_found:workspaceSearchKnownJob,private_saved_artifact_verified:artifactVerified,private_artifact_index_verified:artifactIndexVerified,private_artifact_index_page_count:artifactIndexPageCount,native_activity_readback_verified:timeline!==null,native_activity_rows:timeline?.rows.length??null,
  known_functional_source_repairs:await Promise.all(data.items.filter(x=>/^gc-patch-src-[a-f0-9]{40}$/.test(x.id||'')&&
    ['Keep real HUD controls available during model discovery','Refresh provider availability after a real conversational control'].includes(x.title)).map(async x=>({
      objective:x.title,state:['queued','running','uncertain','needs_review','failed','succeeded'].includes(x.state)?x.state:'unverified',provider:typeof x.provider==='string'&&/^[a-z-]+$/.test(x.provider)?x.provider:null,
      positive_zero_cost_receipt:verifiedHostedWorkforceReceipt(x,admission.observed_at),
      patch:verifyArtifact&&verifiedHostedWorkforceReceipt(x,admission.observed_at)?await inspectScopedArtifact(x,request,functionalPatchProjection):null,
      independent_review:['walter_accepted','walter_escalated'].includes(x.walter_verdict)?x.walter_verdict:null,
      review_state:['queued','running','uncertain','needs_review','failed','succeeded'].includes(x.walter_state)?x.walter_state:null,
      review_format:preservedReviewFormat(x),
      review_failure:['chat_upstream_failed','chat_upstream_unavailable','chat_rate_limited','response_too_large','invalid_receipt','lease_expired','owner_closed_unknown_result'].includes(x.walter_verdict)?x.walter_verdict:null,
      independently_repaired_commit:x.superseded_reason==='independent_functional_repair'&&/^[a-f0-9]{40}$/.test(x.superseded_commit||'')?x.superseded_commit:null,
      applied_commit:/^[a-f0-9]{40}$/.test(x.applied_commit||'')?x.applied_commit:null}))),
  native_writer_budget:(()=>{const w=data.native_writer_budget;
   return w?.source==='read_only_native_writer'&&w.observed_at===admission.observed_at&&w.start_limit===4&&w.write_limit===3&&
    [w.starts,w.writes,w.queued,w.pending_opened].every(x=>Number.isSafeInteger(x)&&x>=0)&&w.writes<=w.starts&&
    (w.next_at===null||Number.isSafeInteger(w.next_at)&&w.next_at>w.observed_at&&w.next_at<=w.observed_at+86400001)&&
    ((w.starts>=4||w.writes>=3)===(w.next_at!==null))?
    {starts:w.starts,writes:w.writes,queued:w.queued,pending_opened:w.pending_opened,next_at:w.next_at}:null;})(),
  known_native_readability_repairs:await Promise.all(data.items.filter(x=>/^gc-patch-src-[a-f0-9]{40}$/.test(x.id||'')&&x.employee==='Mike'&&
    ['Improve tool connection status legibility','Make fallback conversation text match focused chat size','Improve fallback chat connection status legibility','Make provider allowance readings easier to read','Make provider model metadata easier to read','Improve readability of saved file metadata'].includes(x.title)).map(async x=>({
      objective:x.title,state:['queued','running','uncertain','needs_review','failed'].includes(x.state)?x.state:'unverified',
      provider:typeof x.provider==='string'&&/^[a-z-]+$/.test(x.provider)?x.provider:null,
      positive_zero_cost_receipt:verifiedHostedWorkforceReceipt(x,admission.observed_at),
      patch:verifyArtifact&&verifiedHostedWorkforceReceipt(x,admission.observed_at)?await inspectScopedArtifact(x,request,scopedNativeReadabilityPatchProjection):null,
      independent_review:['walter_accepted','walter_escalated'].includes(x.walter_verdict)?x.walter_verdict:null,
      review_state:['queued','running','uncertain','needs_review','failed'].includes(x.walter_state)?x.walter_state:null,
      review_format:preservedReviewFormat(x),
      source_resolution:['proposal_invalid','review_preflight_failed','review_attempt_failed','independent_review_escalated'].includes(x.native_source_resolution)?x.native_source_resolution:null,
      source_write_state:['queued','running','opened','failed','uncertain'].includes(x.source_write_state)?x.source_write_state:null,
      source_write_error:['patch_stopped_or_expired','patch_proposal_invalid','patch_base_stale','patch_blob_mismatch','patch_anchor_not_unique','patch_file_invalid','reviewed_patch_required','github_operation_denied','github_write_receipt_unconfirmed','patch_source_scope_mismatch','patch_execution_unconfirmed'].includes(x.source_write_error)?x.source_write_error:null,
      source_write_pr:Number.isSafeInteger(x.source_write_pr)&&x.source_write_pr>0?x.source_write_pr:null,
      source_continuation:['same_blob','retained','unconfirmed'].includes(x.source_continuation_state)?x.source_continuation_state:null,
      source_continuation_blob:/^[a-f0-9]{40}$/.test(x.source_continuation_blob||'')?x.source_continuation_blob:null,
      applied_commit:/^[a-f0-9]{40}$/.test(x.applied_commit||'')?x.applied_commit:null}))),
  hosted_visible_job_receipts_verified:timeline?.hostedOutputs.count??null,
  hosted_visible_applied_sources:timeline?.hostedOutputs.applied??null,
  scoped_mobile_header_task_state:headerState,scoped_mobile_header_receipt_verified:headerReceipt,scoped_mobile_header_public_patch:headerPatch,scoped_mobile_header_independently_repaired:headerIndependentlyRepaired,
  scoped_mobile_drawer_task_state:drawerState,scoped_mobile_drawer_receipt_verified:drawerReceipt,scoped_mobile_drawer_public_patch:drawerPatch,scoped_mobile_drawer_walter_verdict:drawerWalter,scoped_mobile_drawer_review_format:preservedReviewFormat(drawerJob),
  scoped_mobile_footnote_task_state:footnoteState,scoped_mobile_footnote_receipt_verified:footnoteReceipt,scoped_mobile_footnote_public_patch:footnotePatch,scoped_mobile_footnote_walter_verdict:footnoteWalter,scoped_mobile_footnote_review_format:preservedReviewFormat(footnoteJob),
  model:data.configured_model,
  enabled:data.enabled,recorded_jobs:data.items.length,
  execution_transport:transport,hosted_contact_fresh:contactFresh,
  hosted_last_contact_at:contactAt===null?null:new Date(contactAt).toISOString(),
  hosted_route_proof_fresh:routeFresh,hosted_last_route_verified_at:routeAt===null?null:new Date(routeAt).toISOString(),
  pending_reviews:admission.pending_reviews,
  passed_reviews:data.items.filter(x=>x.human_review==='passed').length,
  recurring_authorized:data.recurring_execution_authorized===true,
  native_tick_observed:tick!==null,last_native_tick_at:tick?new Date(tick.scheduled_at).toISOString():null,
  last_native_tick_state:tick?.result_state??null,
  last_native_inference_reported:tick?.inference_completed===1,
  last_native_inference_completed:tick!==null&&nativeMatches.includes(schedule.recent_ticks[0]),
  exact_job_token_receipts:exact,
  native_inference_receipts_matched:new Set(nativeMatches.map(t=>t.job_id)).size,
  admission_snapshot:{source:admission.source,observed_at:new Date(admission.observed_at).toISOString(),
    items_truncated:data.status_items_truncated===true||data.items.length===50,queued_jobs_observed:admission.queued_jobs,
    running_or_uncertain_observed:admission.running_or_uncertain,
    pending_reviews_observed:admission.pending_reviews,
    rolling_day_attempts_observed:admission.rolling_day_attempts,
    rolling_day_attempt_limit:admission.rolling_day_limit,
    ...(admission.priority_queued_jobs!==undefined?{priority_queued_jobs:admission.priority_queued_jobs,background_queued_jobs:admission.background_queued_jobs,background_attempt_limit:admission.background_attempt_limit,background_attempts:backgroundUsed,priority_reserve_active:admission.priority_reserve_active,...(admission.earliest_background_slot_at!==undefined?{earliest_background_slot_at:admission.earliest_background_slot_at===null?null:new Date(admission.earliest_background_slot_at).toISOString()}: {})}:{}),
    pending_review_limit:admission.pending_review_limit,...(admission.source_requests_waiting!==undefined?{source_requests_waiting:admission.source_requests_waiting}:{}),
    fresh_unattempted_discoveries_observed:admission.fresh_unattempted_discoveries,
    oldest_observed_attempt_expires_at:slot===null?null:new Date(slot).toISOString(),
    observed_constraints:admission.observed_constraints},
  inference_proven_by_this_read:false,site_review_ledger_synced:false};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 verifyWorkforce({token:process.env.ROVOR_HUD_READER_TOKEN,verifyArtifact:true,verifyProjects:true,verifyConcepts:true,verifySearch:true,verifyAdmission:true,verifyManualArt:true,verifyNormalBrowser:true}).then(r=>{
  console.log(JSON.stringify(r));
  if(process.env.GITHUB_STEP_SUMMARY){
   import('node:fs').then(({appendFileSync})=>appendFileSync(process.env.GITHUB_STEP_SUMMARY,
    '### ROVOR approved Gemini cloud workforce — authenticated D1 readback\n'+
    'Private model: '+r.model+'; STOP gate '+(r.enabled?'enabled':'disabled')+
    '; recorded job receipts '+r.recorded_jobs+'; owner-review pending '+r.pending_reviews+
    '; native clock '+(r.native_tick_observed?r.last_native_tick_at+' / '+r.last_native_tick_state:'not yet observed')+
    '; exact job token receipts '+r.exact_job_token_receipts+
    '; matching native inference receipts '+r.native_inference_receipts_matched+
    '; admission snapshot '+JSON.stringify(r.admission_snapshot)+
    '. This read makes no model request and does not sync the private ChatGPT Site.\n'));
  }
 }).catch(e=>{const reason=String(e?.message||'workforce_readback_unavailable');
  console.error('ROVOR cloud workforce readback FAILED: '+
   (/^[a-z0-9_]{3,120}$/.test(reason)?reason:'workforce_readback_unavailable'));
  process.exitCode=1;});
}
