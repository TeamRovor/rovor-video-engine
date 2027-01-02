import {renderServiceCatalog} from '../integrations/hud-cloud/project-service-catalog.mjs';
import {buildClientMediaWorkbook,CLIENT_MEDIA_WORKBOOK_PATH,CLIENT_MEDIA_WORKBOOK_KIND} from '../integrations/hud-cloud/client-media-workbook.mjs';
import {recoveredTemplate} from '../integrations/hud-cloud/recovered-template-recipes.mjs';
import {failedArtifactRecipe} from '../integrations/hud-cloud/failed-artifact-recovery.mjs';
import {HANDOFF_JOB,HANDOFF_PATH,handoffForm} from '../integrations/hud-cloud/project-delivery-packet.mjs';
import {renderProjectPacketIndex} from '../integrations/hud-cloud/project-packet-index.mjs';
import {creativeWorksheetSpec,createCreativeWorksheet,CREATIVE_WORKSHEET_PROJECT} from '../integrations/hud-cloud/creative-worksheets.mjs';
import {CLIENT_QUOTE_PROJECT,CLIENT_QUOTE_JOB,CLIENT_QUOTE_PATH,CLIENT_QUOTE_SHA256,CLIENT_QUOTE_BYTES,clientQuoteWorkbookBytes} from '../integrations/hud-cloud/client-quote-workbook.mjs';
import {WEBSITE_PREVIEW_JOB,WEBSITE_PREVIEW_REPAIR_JOB,parseWebsiteCopy,renderWebsitePreview,SOCIAL_CONTENT_COPY_JOB} from '../integrations/hud-cloud/project-website-preview.mjs';
import {BUSINESS_LANDING_ID,BUSINESS_LANDING_JOB} from '../integrations/hud-cloud/native-python-tools.mjs';
// A bounded GET-only observer of the one existing private production HUD.
// No worker tick, model call, provider credential, GitHub write or deploy.
import {createHash} from 'node:crypto';
import {readTerminalZip} from '../integrations/hud-cloud/terminal-preview.mjs';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {workforceTimeline,workforceEvidence,verifiedHostedWorkforceReceipt,validArtworkProvenance,searchDiscoveryEvidence} from '../dashboard/command-center/native-v8-9/operator-workspace.mjs';
import {hostedAdmissionEvidence,deriveHostedAtlas,measuredHostedLimits,boundGeminiProjectLimits,boundGeminiProjectSampleInfo} from '../dashboard/command-center/native-v8-9/mission-atlas.mjs';
import {websiteLinkEvidence,websitePageEvidence} from '../dashboard/command-center/native-v8-9/studio-web-links.mjs';
import {artworkFeedbackCategory,ARTWORK_ENVELOPE_CODES} from '../integrations/hud-cloud/artwork-lane.mjs';
import {isStandingProductPath,standingFindingOutcomeEvidence} from '../integrations/hud-cloud/github-patch-gateway.mjs';
import {validKernelPressure,validGatewayHeartbeat,validGatewayProcess} from '../integrations/hud-cloud/hosted-runtime-evidence.mjs';
const ORIGIN='https://rovor-hud-telemetry.rovordigital.workers.dev';
const SHA=/^[a-f0-9]{40}$/,DIGEST=/^[a-f0-9]{64}$/;
const num=x=>Number.isSafeInteger(x)&&x>=0&&x<=1e9;
const at=(x,now)=>Number.isSafeInteger(x)&&x>0&&x<=now+5000;
// Project only fixed scheduler outcomes, not private job IDs, raw errors,
// prompts or payloads. A missing/expired observation is not proof of idle.
const standingDiscoveryStates=new Set(['disabled_or_stopped','standing_inactive','uncertain_work','earlier_source_request','source_author_fenced',
 'github_read_token_unavailable','github_read_token_auth_denied','github_read_token_rate_limited','github_read_token_scope_invalid',
 'github_public_read_unavailable','github_main_ref_unavailable','github_main_commit_unavailable','github_main_tree_unavailable',
 'github_snapshot_unavailable','assignment_queued','request_blocked','request_waiting','request_not_admitted',
 'source_read_unavailable','trusted_source_prerequisite_required','no_matching_source','all_rules_attempted','discovery_unavailable']);
const orphanedWriterStates=new Set(['local_receipt','local_writer_identity','local_event_prefix','local_event_time','independent_review','registry_scope','remote_pr','remote_branch','remote_source','remote_diff','live_ancestry','protected_run','live_source','current_source','final_snapshot','atomic_disposition','settled']);
const nativeReleaseStates=new Set(['disabled_or_stopped','standing_inactive','release_reconciliation_required','no_eligible_draft',
 'exact_review_required','exact_native_scope_required','pr_not_exact_or_mergeable','exact_ci_not_green','source_changed','source_repin_queued',
 'source_scope_invalidated','source_pr_closed_unmerged','pr_file_scope_invalid','pr_blob_invalid','pr_blob_mismatch','pr_head_invalid',
 'pr_tree_invalid','stopped_or_expired','release_already_claimed','merged_pending_protected_deploy','release_not_completed','publisher_unconfirmed']);
function orphanedWriterReading(value,now){
 const reading=laneObservation(value,orphanedWriterStates,now);
 if(!reading)return null;
 const e=value.receipt_evidence,identity=['commit_valid','deterministic_branch','writer_times_valid'],events=['tree_valid','commit_matches','branch_recorded','branch_matches','pr_recorded','event_times_valid'];
 if(e&&identity.every(k=>typeof e[k]==='boolean')){
  reading.receipt_evidence=Object.fromEntries(identity.map(k=>[k,e[k]]));
  if(num(e.event_count)&&e.event_count<=4&&events.every(k=>typeof e[k]==='boolean'))Object.assign(reading.receipt_evidence,{event_count:e.event_count},Object.fromEntries(events.map(k=>[k,e[k]])));
 }
 return reading;
}
function laneObservation(value,states,now){
 if(!value||!states.has(value.state)||!at(value.observed_at,now))return null;
 const evidence=value.source_author_fence,fields=['file_blocked','author_blocked','outstanding','active','current_review','prior_or_expired_review','other_review'];
 const fence=value.state==='source_author_fenced'&&evidence&&fields.every(k=>num(evidence[k]))&&evidence.outstanding===evidence.active+evidence.current_review+evidence.prior_or_expired_review+evidence.other_review?Object.fromEntries(fields.map(k=>[k,evidence[k]])):null;
 if(fence&&Array.isArray(evidence.file_details)&&evidence.file_details.length<=4){
  const patchStates=new Set(['queued','running','opened','failed','uncertain','no_writer']),releaseStates=new Set(['claimed','uncertain',null]);
  const errors=new Set(['patch_stopped_or_expired','patch_base_stale','patch_blob_mismatch','patch_anchor_not_unique','patch_file_invalid','reviewed_patch_required','patch_source_scope_mismatch','patch_duplicate_or_superseded','patch_proposal_invalid','patch_execution_unconfirmed','github_operation_denied','github_write_receipt_unconfirmed','source_repin_required','source_scope_invalidated',null]);
  const details=evidence.file_details.filter(d=>d&&isStandingProductPath(d.path)&&patchStates.has(d.patch_state)&&
   (d.patch_expired===null||typeof d.patch_expired==='boolean')&&(d.pr_number===null||num(d.pr_number)&&d.pr_number>0)&&
   errors.has(d.patch_error)&&releaseStates.has(d.release_state)&&typeof d.has_events==='boolean').map(d=>({
    path:d.path,patch_state:d.patch_state,patch_expired:d.patch_expired,pr_number:d.pr_number,patch_error:d.patch_error,release_state:d.release_state,has_events:d.has_events}));
  if(details.length)fence.file_details=details;
 }
 return {state:value.state,observed_at:value.observed_at,fresh:now-value.observed_at<=360000,...(fence?{source_author_fence:fence}:{})};
}

// Recent writer rows are already delivered by the authenticated GET. Keep
// only public registered paths, fixed error codes and evidence booleans.
// The 30-row history is not a global claim count, and absence is unknown.
function recentWriterEvidence(items,now){
 if(!Array.isArray(items)||items.length>30)return null;
 const states=new Set(['queued','running','uncertain','opened','failed']);
 const errors=new Set(['patch_stopped_or_expired','patch_base_stale','patch_blob_mismatch','patch_anchor_not_unique','patch_file_invalid','reviewed_patch_required','patch_source_scope_mismatch','patch_duplicate_or_superseded','patch_proposal_invalid','patch_execution_unconfirmed','github_operation_denied','github_write_receipt_unconfirmed','source_scope_invalidated',null]);
 const visible=items.filter(x=>x&&states.has(x.state));
 const blocked=visible.filter(x=>['queued','running','uncertain'].includes(x.state));
 const known=visible.filter(x=>isStandingProductPath(x.path)&&at(x.authorized_at,now)&&Number.isSafeInteger(x.expires_at)&&x.expires_at>=x.authorized_at);
 const rows=known.sort((a,b)=>b.authorized_at-a.authorized_at).slice(0,8).map(x=>({
  path:x.path,state:x.state,error:errors.has(x.error_code)?x.error_code:null,
  authorized_at:x.authorized_at,started_at:at(x.started_at,now)?x.started_at:null,
  finished_at:at(x.finished_at,now)?x.finished_at:null,expired:x.expires_at<=now,
  has_commit:SHA.test(x.commit_sha||''),pr_number:num(x.pr_number)&&x.pr_number>0?x.pr_number:null
 }));
 return {window:'recent_30_not_total',visible_rows:visible.length,queued:blocked.filter(x=>x.state==='queued').length,running:blocked.filter(x=>x.state==='running').length,uncertain:blocked.filter(x=>x.state==='uncertain').length,registered_paths:rows};
}

const nativeAreas=new Map([['Improve tool connection status legibility','app_status'],['Make fallback conversation text match focused chat size','chat_messages'],['Improve fallback chat connection status legibility','chat_status'],['Make provider allowance readings easier to read','provider_allowance'],['Make provider model metadata easier to read','provider_model_metadata'],['Improve readability of saved file metadata','file_metadata']]);
const artStates=['artwork_disabled_or_account_unbound','artwork_entitlement_or_stop_hold','artwork_storage_or_preflight_unavailable','recipe_invalid','brand_reference_invalid','idle_or_safety_limited','artwork_claim_unconfirmed','artwork_generated','failed','uncertain','artwork_result_unconfirmed','review_image_unconfirmed','review_safety_limited','shortlisted','rejected','unconfirmed','review_result_unconfirmed','review_recovered','artwork_tick_unconfirmed'];
const diagnostics=['accepted','missing_text','empty','review_too_long','label_line_count','duplicate_or_embedded_label','duplicate_label','embedded_label','unexpected_label_or_line','unexpected_intro','unlabeled_after_score_or_verdict','score_missing_or_invalid','reason_missing','verdict_conflict','positive_use_missing','review_schema','score_or_verdict_invalid','reason_length_or_type','use_length_or_type','text_control_characters','response_digest_unconfirmed'];
const paths=new Set(['/api/hud/release','/api/hud/workforce/status','/api/hud/omniroute/route-admission','/api/hud/workforce/github-patch','/api/hud/tools/artwork','/api/hud/tools/website-link','/api/hud/tools/search-discovery','/api/hud/omniroute/hosted-usage?view=summary','/api/hud/provider-catalogs','/api/hud/projects','/api/hud/tools/terminal-summary']);
const projectWebsitePath=/^\/api\/hud\/projects\/website-preview\/a8c81b20-2dd6-4cf6-a839-881339d22901\/(?:gc-biz-client-website-copy-(?:v1|schema-v1)|gc-biz-social-content-copy-v1)\/[a-f0-9]{64}$/;
const previewPath=/^\/api\/hud\/tools\/terminal-preview\/[a-f0-9]{32}\/[a-f0-9]{64}$/;
const packagePath=/^\/api\/hud\/tools\/terminal-package\/[a-f0-9]{32}\/[a-f0-9]{64}$/;
const archivePath=/^\/api\/hud\/tools\/terminal-file\/[a-f0-9]{32}\/[a-f0-9]{64}$/;
const docxPath=/^\/api\/hud\/workforce\/artifact\/[a-z0-9][a-z0-9-]{0,149}\/[a-f0-9]{64}\/docx$/;
const projectDetail='/api/hud/projects?id=a8c81b20-2dd6-4cf6-a839-881339d22901';
const clientProject='1cefd927-4346-4b7e-8fe0-0c84b77a51a1',clientDetail='/api/hud/projects?id='+clientProject;
const landingReceiptPath='/api/hud/tools/python/'+BUSINESS_LANDING_ID;
const landingPreviewPath=new RegExp('^/api/hud/tools/python-preview/'+BUSINESS_LANDING_ID+'/[a-f0-9]{64}$');
const packetPath=/^\/api\/hud\/projects\/delivery-packet\?id=(?:a8c81b20-2dd6-4cf6-a839-881339d22901|1cefd927-4346-4b7e-8fe0-0c84b77a51a1)&revision=[1-9][0-9]{0,4}$/;
// Validate actual private STORE ZIP member bytes without printing any content.
export function verifyProjectPacket(bytes,detail){
 const fail=()=>{throw Error('private_project_packet_unverified');};
 if(!Buffer.isBuffer(bytes)||bytes.length<100||bytes.length>20*1024*1024)return fail();
 const members=new Map();let off=0;
 while(off+30<=bytes.length&&bytes.readUInt32LE(off)===0x04034b50){
  if(members.size>=52||bytes.readUInt16LE(off+6)!==0||bytes.readUInt16LE(off+8)!==0)return fail();
  const size=bytes.readUInt32LE(off+18),n=bytes.readUInt16LE(off+26),extra=bytes.readUInt16LE(off+28),start=off+30+n+extra;
  if(size!==bytes.readUInt32LE(off+22)||n<1||n>200||extra!==0||start+size>bytes.length)return fail();
  const name=bytes.subarray(off+30,off+30+n).toString('utf8');
  if(!/^(?:README\.txt|MANIFEST\.json|START-HERE\.html|PROJECT-BRIEF\.txt|website\/(?:social-content|services|services-repaired|service-catalog)\.html|client\/(?:quote-and-asset-intake\.xlsx|media-handoff-workbook\.xlsx|delivery-and-acceptance\.md)|employee\/[a-z0-9-]{1,150}\.txt|terminal\/[a-f0-9]{32}\.zip|python\/[a-f0-9]{32}\.(?:csv|html|svg)|recovered\/[a-f0-9]{32}\.(?:csv|html)|creative\/(?:video-shot-continuity|moho-rig-handoff|blender-scene-manifest)\.csv|portfolio\/motion-edition-[a-f0-9]{32}\.html)$/.test(name)||members.has(name))return fail();
  members.set(name,bytes.subarray(start,start+size));off=start+size;
 }
 if(off+4>bytes.length||bytes.readUInt32LE(off)!==0x02014b50||!members.has('README.txt')||!members.has('PROJECT-BRIEF.txt')||!members.has('MANIFEST.json'))return fail();
 let manifest;try{manifest=JSON.parse(members.get('MANIFEST.json').toString('utf8'));}catch{return fail();}
 if(manifest?.schema!=='rovor.private_delivery_packet.v1'||manifest.private!==true||manifest.owner_document_access!==false||manifest.project_id!==detail.project.id||manifest.revision!==detail.project.revision||!Array.isArray(manifest.entries)||manifest.entries.length!==members.size-2)return fail();
 const seen=new Set();let employees=0,terminals=0,python=0,recovered=0,creativeWorksheets=0,motionPortfolios=0,inquiryKit=null,landingPage=false,servicesPage=false,socialPage=false,handoff=false,quoteWorkbook=false,blankQuote=false,mediaWorkbook=false,websiteCopyReference=false;const objectiveDeliverables=[];
 for(const entry of manifest.entries){
  const b=members.get(entry.path);if(!b||seen.has(entry.path)||entry.bytes!==b.length||createHash('sha256').update(b).digest('hex')!==entry.sha256)return fail();seen.add(entry.path);
  if(entry.kind==='project_file_index'){if(entry.path!=='START-HERE.html'||!b.equals(Buffer.from(renderProjectPacketIndex(manifest.entries.filter(e=>e.kind!=='project_file_index')))))return fail();}
  else if(entry.kind==='owner_project_brief'){if(entry.path!=='PROJECT-BRIEF.txt'||entry.revision!==detail.project.revision)return fail();}
  else if(entry.kind==='verified_employee_result'){
   if(entry.path!=='employee/'+entry.job_id+'.txt'||entry.output_sha256!==entry.sha256||entry.hosted_receipt?.cost_usd!==0||!num(entry.hosted_receipt.tokens_input)||entry.hosted_receipt.tokens_input<1||!num(entry.hosted_receipt.tokens_output)||entry.hosted_receipt.tokens_output<1||(!detail.assignments.some(j=>j.id===entry.job_id&&j.output_sha256===entry.sha256&&j.state==='needs_review')&&!(detail.project.artifact?.id===entry.job_id&&detail.project.artifact?.sha256===entry.sha256)))return fail();employees++;
   if(['gc-biz-client-website-copy-v1','gc-biz-client-website-copy-schema-v1'].includes(entry.job_id)&&detail.website_preview?.job_id===entry.job_id&&detail.website_preview?.sha256===entry.sha256)websiteCopyReference=true;
   if(/^gc-objective-[a-f0-9]{40}$/.test(entry.job_id))objectiveDeliverables.push({job_id:entry.job_id,verified:true,bytes:b.length,tokens_input:entry.hosted_receipt.tokens_input,tokens_output:entry.hosted_receipt.tokens_output,cost_usd:0});
   if(entry.job_id==='gc-biz-inquiry-response-kit-v1'){const t=b.toString('utf8').toLowerCase();inquiryKit={verified:true,complete_categories:['website','branding','social','advertising','customer experience','complete digital renovation','not sure yet'].every(c=>t.includes(c))};}
  }else if(entry.kind==='project_terminal_archive'){
   if(!['website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene'].includes(entry.operation)||b.length<22||b.length>(entry.operation==='blender_studio_scene'?2097152:131072)||entry.path!=='terminal/'+entry.task_id+'.zip'||entry.archive_sha256!==entry.sha256||!detail.terminal_files?.some(t=>t.id===entry.task_id&&t.sha256===entry.sha256&&t.bytes===entry.bytes))return fail();terminals++;
  }else if(entry.kind==='project_python_artifact'){
   if(!['csv','html','svg'].includes(entry.artifact_type)||entry.path!=='python/'+entry.task_id+'.'+entry.artifact_type||entry.job_id!=='gc-native-python-'+entry.task_id||entry.artifact_sha256!==entry.sha256||entry.hosted_receipt?.cost_usd!==0||!num(entry.hosted_receipt.tokens_input)||entry.hosted_receipt.tokens_input<1||!num(entry.hosted_receipt.tokens_output)||entry.hosted_receipt.tokens_output<1||!detail.python_files?.some(t=>t.id===entry.task_id&&t.artifact_sha256===entry.sha256&&t.bytes===entry.bytes&&t.artifact_type===entry.artifact_type))return fail();python++;
   if(entry.task_id===BUSINESS_LANDING_ID&&entry.artifact_type==='html')landingPage=true;
  }else if(entry.kind==='project_recovered_template'){
   const recipe=recoveredTemplate(entry.task_id)||failedArtifactRecipe(entry.task_id,entry.recipe_version);
   if(!recipe||entry.recipe_version!==recipe.recipe_version||entry.inference_used!==false||entry.path!=='recovered/'+entry.recovery_id+'.'+(recipe.artifact_type==='html'?'html':'csv')||entry.artifact_sha256!==entry.sha256||!b.equals(Buffer.from(recipe.text))||!detail.recovered_files?.some(t=>t.id===entry.recovery_id&&t.sha256===entry.sha256&&t.bytes===entry.bytes&&t.task_id===entry.task_id&&t.recipe_version===entry.recipe_version))return fail();recovered++;
  }else if(entry.kind==='project_creative_worksheet'){
   const spec=creativeWorksheetSpec(entry.task_id),ref=detail.creative_worksheets?.find(f=>f.id===entry.job_id&&f.sha256===entry.sha256),source=members.get('employee/'+entry.job_id+'.txt');
   if(!spec||detail.project.id!==CREATIVE_WORKSHEET_PROJECT||entry.path!=='creative/'+spec.filename||entry.inference_used!==false||!ref||ref.task_id!==entry.task_id||ref.mode!==entry.mode||ref.source_sha256!==entry.source_sha256||ref.bytes!==entry.bytes||entry.project_revision!==detail.project.revision||ref.project_revision!==entry.project_revision)return fail();
   if(entry.mode==='reviewed_csv'&&(!source||createHash('sha256').update(source).digest('hex')!==entry.source_sha256))return fail();
   const derived=createCreativeWorksheet(entry.task_id,source?.toString('utf8'),entry.mode==='reviewed_csv');
   if(!derived||derived.mode!==entry.mode||!b.equals(Buffer.from(derived.content)))return fail();creativeWorksheets++;
  }else if(entry.kind==='reviewed_service_catalog'){
   const c=detail.service_catalog,refs=entry.sources;
   if(!c||entry.path!=='website/service-catalog.html'||entry.rendering!=='verified_service_catalog_v1'||entry.source_count!==4||c.source_count!==4||c.sha256!==entry.sha256||c.bytes!==entry.bytes||c.revision!==detail.project.revision||!Array.isArray(refs)||refs.length!==4||JSON.stringify(refs)!==JSON.stringify(c.source_refs))return fail();
   const sources=refs.map(r=>{const e=manifest.entries.find(x=>x.sha256===r.sha256&&['project_python_artifact','project_recovered_template'].includes(x.kind));return e&&{key:r.key,sha256:r.sha256,html:members.get(e.path)?.toString('utf8')};});
   if(sources.some(s=>!s)||!b.equals(Buffer.from(renderServiceCatalog(sources)||'')))return fail();
  }else if(entry.kind==='project_motion_portfolio'){
   const m=detail.motion_portfolio;
   if(!m||entry.edition_id!==m.id||entry.path!=='portfolio/'+m.id+'.html'||entry.artifact_sha256!==entry.sha256||entry.sha256!==m.sha256||entry.bytes!==m.bytes||entry.copy_sha256!==m.copy_sha256||entry.review_sha256!==m.review_sha256||JSON.stringify(entry.source_refs)!==JSON.stringify(m.source_refs)||entry.inference_used!==false||m.inference_used!==false)return fail();motionPortfolios++;
  }else if(entry.kind==='rendered_employee_website'){
   const expected=new Map([[SOCIAL_CONTENT_COPY_JOB,'website/social-content.html'],[WEBSITE_PREVIEW_JOB,'website/services.html'],[WEBSITE_PREVIEW_REPAIR_JOB,'website/services-repaired.html']]);
   const sourcePath='employee/'+entry.job_id+'.txt',source=members.get(sourcePath);
   if(!expected.has(entry.job_id)||expected.get(entry.job_id)!==entry.path||entry.rendering!=='deterministic_website_copy_v1'||!source||!SHA.test(entry.source_commit||'')||createHash('sha256').update(source).digest('hex')!==entry.output_sha256||
    !manifest.entries.some(v=>v.kind==='verified_employee_result'&&v.path===sourcePath&&v.job_id===entry.job_id&&v.output_sha256===entry.output_sha256&&v.source_commit===entry.source_commit))return fail();
   const copy=parseWebsiteCopy(source.toString('utf8'));if(!copy)return fail();
   let rendered;try{rendered=Buffer.from(renderWebsitePreview(copy,{job_id:entry.job_id,output_sha256:entry.output_sha256,source_commit:entry.source_commit}));}catch{return fail();}
   if(!b.equals(rendered))return fail();
   if(entry.job_id===SOCIAL_CONTENT_COPY_JOB)socialPage=true;
   else if(detail.website_preview?.job_id===entry.job_id&&detail.website_preview.sha256===entry.output_sha256)servicesPage=true;
  }else if(entry.kind==='derived_client_handoff'){
   const sourcePath='employee/'+HANDOFF_JOB+'.txt',source=members.get(sourcePath);
   if(detail.project.id!==CLIENT_QUOTE_PROJECT||entry.path!==HANDOFF_PATH||entry.job_id!==HANDOFF_JOB||
    entry.rendering!=='blank_handoff_v1'||!b.equals(Buffer.from(handoffForm))||
    !source||createHash('sha256').update(source).digest('hex')!==entry.output_sha256||
    !manifest.entries.some(v=>v.kind==='verified_employee_result'&&v.path===sourcePath&&v.job_id===HANDOFF_JOB&&v.employee==='Jane'&&v.output_sha256===entry.output_sha256&&v.source_commit===entry.source_commit))return fail();
   handoff=true;
  }else if(entry.kind==='blank_client_quote_template'){
   const ref=detail.quote;
   if(detail.project.id!==CLIENT_QUOTE_PROJECT||entry.path!==CLIENT_QUOTE_PATH||entry.authorized_job_id!==CLIENT_QUOTE_JOB||
    entry.rendering!=='blank_quote_workbook_v1'||entry.sha256!==CLIENT_QUOTE_SHA256||b.length!==CLIENT_QUOTE_BYTES||!b.equals(Buffer.from(clientQuoteWorkbookBytes()))||
    ref?.kind!=='blank_client_quote_template'||ref.project_id!==detail.project.id||ref.revision!==detail.project.revision||ref.sha256!==entry.sha256||ref.bytes!==entry.bytes||
    ref.href!=='/api/hud/projects/client-quote-template?id='+detail.project.id+'&revision='+detail.project.revision||members.has('employee/'+CLIENT_QUOTE_JOB+'.txt'))return fail();
   blankQuote=true;
  }else if(entry.kind===CLIENT_MEDIA_WORKBOOK_KIND){
   const ref=detail.media_workbook;
   if(detail.project.id!==CLIENT_QUOTE_PROJECT||entry.path!==CLIENT_MEDIA_WORKBOOK_PATH||entry.rendering!=='verified_media_workbook_v1'||entry.source_count!==5||!Array.isArray(entry.sources)||entry.sources.length!==5||ref?.kind!==CLIENT_MEDIA_WORKBOOK_KIND||ref.project_id!==detail.project.id||ref.revision!==detail.project.revision||ref.sha256!==entry.sha256||ref.bytes!==entry.bytes||ref.source_count!==5||ref.href!=='/api/hud/projects/client-media-workbook?id='+detail.project.id+'&revision='+detail.project.revision+'&sha256='+entry.sha256||JSON.stringify(ref.sources)!==JSON.stringify(entry.sources))return fail();
   const sources=[];
   for(const source of entry.sources){
    const original=members.get(source.path);
    if(!original||createHash('sha256').update(original).digest('hex')!==source.sha256||!manifest.entries.some(e=>e.path===source.path&&e.sha256===source.sha256&&['project_python_artifact','project_recovered_template'].includes(e.kind)))return fail();
    sources.push({key:source.key,text:original.toString('utf8')});
   }
   const rebuilt=buildClientMediaWorkbook(sources);if(!rebuilt||!b.equals(Buffer.from(rebuilt)))return fail();
   mediaWorkbook=true;
  }else if(entry.kind==='derived_client_quote_workbook'){
   const sourcePath='employee/'+CLIENT_QUOTE_JOB+'.txt',source=members.get(sourcePath);
   if(detail.project.id!==CLIENT_QUOTE_PROJECT||entry.path!==CLIENT_QUOTE_PATH||entry.job_id!==CLIENT_QUOTE_JOB||
    entry.rendering!=='blank_quote_workbook_v1'||entry.sha256!==CLIENT_QUOTE_SHA256||b.length!==CLIENT_QUOTE_BYTES||
    !source||createHash('sha256').update(source).digest('hex')!==entry.output_sha256||
    !manifest.entries.some(v=>v.kind==='verified_employee_result'&&v.path===sourcePath&&v.job_id===CLIENT_QUOTE_JOB&&v.employee==='Gus'&&v.output_sha256===entry.output_sha256&&v.source_commit===entry.source_commit)||
    !b.equals(Buffer.from(clientQuoteWorkbookBytes())))return fail();
   quoteWorkbook=true;
  }else return fail();
 }
 if(employees>13||terminals>8||python>12||recovered>8||creativeWorksheets>3||(manifest.verified_creative_worksheets??0)!==creativeWorksheets||motionPortfolios>1||(manifest.verified_motion_portfolios??0)!==motionPortfolios||manifest.verified_employee_results!==employees||(manifest.verified_python_files??0)!==python||(manifest.verified_recovered_files??0)!==recovered||employees+python+recovered+Number(blankQuote)<1)return fail();
 return {verified:true,employee_files:employees,terminal_files:terminals,...(python?{python_files:python}:{}),...(recovered?{recovered_files:recovered}:{}),...(creativeWorksheets?{creative_worksheets:creativeWorksheets}:{}),...(motionPortfolios?{motion_portfolio_verified:true}:{}),...(inquiryKit?{inquiry_kit:inquiryKit}:{}),...(landingPage?{landing_page_verified:true}:{}),...(servicesPage?{services_page_verified:true}:{}),...(socialPage?{social_content_page_verified:true}:{}),...(handoff?{client_handoff_verified:true}:{}),...(quoteWorkbook||blankQuote?{client_quote_workbook_verified:true,...(blankQuote?{client_quote_template_only:true}:{})}:{}),...(mediaWorkbook?{client_media_workbook_verified:true}:{}),...(objectiveDeliverables.length?{objective_deliverables:objectiveDeliverables}:{}),...(websiteCopyReference?{website_copy_reference_verified:true}:{}),bytes:bytes.length};
}

class PrivateReadFailure extends Error {
 constructor(code,route,status,request_id){super(code);this.diagnostic={code,route,status,request_id};}
}
// Never print arbitrary exception messages, stacks, causes or response bodies.
const knownReadbackCodes=new Set(["private_project_packet_unverified","release_expectation_invalid","readback_scope_invalid","reader_missing","route_invalid","private_evidence_invalid","expected_release_not_observed","private_project_evidence_invalid","private_terminal_summary_invalid","anonymous_terminal_archive_exposed","terminal_archive_unverified","anonymous_terminal_package_exposed","terminal_package_unverified","terminal_preview_reference_invalid","anonymous_terminal_preview_exposed","terminal_preview_unverified","private_client_project_detail_invalid","anonymous_project_packet_exposed","private_client_project_packet_unverified","private_project_detail_invalid","social_website_preview_reference_invalid","anonymous_social_website_preview_exposed","social_website_preview_unverified","landing_receipt_invalid","landing_artifact_invalid","anonymous_landing_preview_exposed","landing_preview_unverified","project_website_preview_reference_invalid","anonymous_project_website_preview_exposed","project_website_preview_unverified","anonymous_document_exposed","document_export_unverified","release_changed_during_observation","private_hosted_usage_evidence_invalid","private_provider_catalog_evidence_invalid","private_hosted_refresh_evidence_invalid","patch_evidence_invalid","art_evidence_invalid","website_evidence_invalid","discovery_evidence_invalid","art_saved_evidence_invalid","anonymous_art_file_exposed","art_original_invalid","terminal_preview_invalid"]);
class PrivateObservationFailure extends Error {
 constructor(stage,error){
  super('unexpected_readback_failure');
  const kind=error instanceof TypeError?'type_error':error instanceof RangeError?'range_error':error instanceof SyntaxError?'syntax_error':'other';
  this.diagnostic={code:'unexpected_readback_failure',stage,kind};
 }
}
export function privateReadbackDiagnostic(error){
 if(error instanceof PrivateReadFailure||error instanceof PrivateObservationFailure)return error.diagnostic;
 if(knownReadbackCodes.has(error?.message))return {code:error.message};
 return new PrivateObservationFailure('output_serialization',error).diagnostic;
}
const imagePath=/^\/api\/hud\/tools\/concept-image\/[a-f0-9-]{36}\/[a-f0-9]{64}$/;
export async function observePrivateHud({token,send=fetch,clock=Date.now,expectedRelease=null,pause=delay,runtimeOnly=false}={}){
 let stage='configuration';
 try{
 if(typeof runtimeOnly!=='boolean'||runtimeOnly&&expectedRelease!==null)throw Error('readback_scope_invalid');
 if(expectedRelease!==null&&!SHA.test(expectedRelease))throw Error('release_expectation_invalid');
 if(typeof token!=='string'||token.length<32||/[\r\n]/.test(token))throw Error('reader_missing');
 const get=async(path,authorized)=>{if(!paths.has(path)&&!imagePath.test(path)&&!docxPath.test(path)&&!archivePath.test(path)&&!packagePath.test(path)&&!previewPath.test(path)&&!projectWebsitePath.test(path)&&!packetPath.test(path)&&!landingPreviewPath.test(path)&&path!==landingReceiptPath&&path!==projectDetail&&path!==clientDetail)throw Error('route_invalid');return send(ORIGIN+path,{method:'GET',redirect:'manual',cache:'no-store',headers:authorized?{Authorization:'Bearer '+token}:{},signal:AbortSignal.timeout(12000)});};
 const read=async(path,limit=60000)=>{
  // Diagnostics identify only fixed read surfaces. Never log dynamic IDs,
  // response text, request headers, URL query values, or arbitrary errors.
  const route=paths.has(path)?path.slice('/api/hud/'.length).split('?')[0].replaceAll('/','_'):path===landingReceiptPath?'landing_receipt':'project_detail';
  const reject=(code,reply=null)=>{
   const status=Number.isInteger(reply?.status)&&reply.status>=100&&reply.status<=599?reply.status:null;
   const ray=reply?.headers?.get('cf-ray');
   throw new PrivateReadFailure(code,route,status,typeof ray==='string'&&/^[a-f0-9]{16}-[A-Z]{3}$/.test(ray)?ray:null);
  };
  let denied;for(let attempt=0;attempt<3;attempt++){try{denied=await get(path,false);break;}catch{if(attempt===2)return reject('anonymous_transport_unavailable');await pause(250*(attempt+1));}}
  if(denied.status!==401)return reject('anonymous_access_not_denied',denied);await denied.body?.cancel().catch(()=>{});
  let reply;for(let attempt=0;attempt<3;attempt++){try{reply=await get(path,true);break;}catch{if(attempt===2)return reject('private_transport_unavailable');await pause(250*(attempt+1));}}
  if(reply.status!==200){await reply.body?.cancel().catch(()=>{});return reject('private_read_unavailable',reply);}
  let raw;try{raw=await reply.text();}catch{return reject('private_read_unavailable',reply);}
  if(raw.length>limit)return reject('private_read_too_large',reply);
  try{return JSON.parse(raw);}catch{return reject('private_read_invalid_json',reply);}
 };
 // Use exact current private evidence, never infer availability from counts.
 const releaseRead=async()=>{
  for(let i=0;i<(expectedRelease?9:1);i++){
   const marker=await read('/api/hud/release');
   if(marker?.source!=='private_hud_release'||!SHA.test(marker.release_sha||''))throw Error('private_evidence_invalid');
   if(!expectedRelease||marker.release_sha===expectedRelease)return marker;
   if(i<8)await pause(3000);
  }
  throw Error('expected_release_not_observed');
 };
 // Establish the release before sampling any other endpoint. A concurrent
 // old-isolate read cannot be labeled with a new deployment marker just
 // because marker propagation eventually caught up. Check again at the end.
 stage='initial_release';
 const release=await releaseRead();
 stage='fixed_status_routes';
 const [work,route,patch,art,web,discovery,usage,catalog,projects,terminal]=await Promise.all([...paths].filter(path=>path!=='/api/hud/release').map(path=>read(path,path.endsWith('/artwork')?100000:60000)));
 if(projects?.source!=='private_d1_project_library'||!Array.isArray(projects.items)||projects.items.length>100)throw Error('private_project_evidence_invalid');
 if(terminal?.source!=='private_terminal_summary'||!Array.isArray(terminal.items)||terminal.items.length>12)throw Error('private_terminal_summary_invalid');
 stage='terminal_summary';
 const terminalDeliverables=terminal.items.filter(t=>['brand_asset_kit','website_starter_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene'].includes(t.operation)&&t.state==='complete'&&typeof t.run_url==='string'&&/^https:\/\/github\.com\/TeamRovor\/rovor-video-engine\/actions\/runs\/[1-9][0-9]*$/.test(t.run_url)&&typeof t.artifact_url==='string'&&t.artifact_url.startsWith(t.run_url+'/artifacts/')&&/^[1-9][0-9]*$/.test(t.artifact_url.slice((t.run_url+'/artifacts/').length))&&num(t.artifact_bytes)&&t.artifact_bytes>0&&Number.isSafeInteger(t.expires_at)&&t.expires_at>clock()).map(t=>({operation:t.operation,artifact_url:t.artifact_url,artifact_bytes:t.artifact_bytes,expires_at:t.expires_at}));
 const savedTerminals=terminal.items.filter(t=>['brand_asset_kit','website_starter_kit','brand_motion_clip','brand_raster_kit'].includes(t.operation)&&t.state==='complete'&&archivePath.test(t.archive_url||'')&&num(t.artifact_bytes)&&t.artifact_bytes>=22&&t.artifact_bytes<=131072);
 let archiveSampleVerified=runtimeOnly?null:false,previewSampleVerified=runtimeOnly?null:false,packageSampleVerified=runtimeOnly?null:false;
 if(!runtimeOnly&&savedTerminals[0]){
  stage='terminal_archive';
  const sample=savedTerminals[0],denied=await get(sample.archive_url,false);if(denied.status!==401)throw Error('anonymous_terminal_archive_exposed');await denied.body?.cancel().catch(()=>{});
  const reply=await get(sample.archive_url,true),bytes=Buffer.from(await reply.arrayBuffer()),sha=sample.archive_url.split('/').at(-1);
  if(reply.status!==200||reply.headers.get('Content-Type')!=='application/zip'||reply.headers.get('X-ROVOR-Artifact-SHA256')!==sha||bytes.length!==sample.artifact_bytes||createHash('sha256').update(bytes).digest('hex')!==sha)throw Error('terminal_archive_unverified');
  archiveSampleVerified=true;
  // The actual saved outer receipt bounds the one-tap inner package bytes.
  stage='terminal_package';
  const packageHref=sample.archive_url.replace('/terminal-file/','/terminal-package/');
  const deniedPackage=await get(packageHref,false);if(deniedPackage.status!==401)throw Error('anonymous_terminal_package_exposed');await deniedPackage.body?.cancel().catch(()=>{});
  const kit=await get(packageHref,true),delivered=Buffer.from(await kit.arrayBuffer());
  const nested=sample.operation+'.zip',outer=await readTerminalZip(bytes,{[nested]:131072,'receipt.json':8192}),receipt=JSON.parse(Buffer.from(outer.get('receipt.json')).toString('utf8')),expected=Buffer.from(outer.get(nested)),innerSha=createHash('sha256').update(expected).digest('hex');
  if(kit.status!==200||kit.headers.get('Content-Type')!=='application/zip'||kit.headers.get('X-ROVOR-Outer-Artifact-SHA256')!==sha||kit.headers.get('X-ROVOR-Artifact-SHA256')!==innerSha||receipt.archive_sha256!==innerSha||!delivered.equals(expected))throw Error('terminal_package_unverified');
  packageSampleVerified=true;
  stage='terminal_preview';
  if(sample.preview_url!==sample.archive_url.replace('/terminal-file/','/terminal-preview/'))throw Error('terminal_preview_reference_invalid');
  const deniedPreview=await get(sample.preview_url,false);if(deniedPreview.status!==401)throw Error('anonymous_terminal_preview_exposed');await deniedPreview.body?.cancel().catch(()=>{});
  const view=await get(sample.preview_url,true),rendered=Buffer.from(await view.arrayBuffer());
  const type=view.headers.get('Content-Type'),csp=view.headers.get('Content-Security-Policy')||'';
  if(view.status!==200||view.headers.get('X-ROVOR-Artifact-SHA256')!==sha||rendered.length<1||rendered.length>131072||!csp.includes("script-src 'none'")||
    (sample.operation==='brand_motion_clip'?(type!=='video/mp4'||rendered.subarray(4,8).toString()!=='ftyp'):(!type?.startsWith('text/html')||!csp.includes("form-action 'none'")||!csp.includes('sandbox'))))throw Error('terminal_preview_unverified');
  previewSampleVerified=true;
 }
 let clientStarterPacket=null,clientQuotePacket=null;
 // Verify the actual reusable website archive is linked to the private client
 // operations packet, not merely listed as a terminal run. No private content
 // is printed, and the reader never requests owner-only attached documents.
 const starter=savedTerminals.find(t=>t.operation==='website_starter_kit');
 if(!runtimeOnly&&projects.items.some(p=>p.id===clientProject)){
  stage='client_project_packet';
  const d=await read(clientDetail);
  if(d?.source!=='private_d1_project_library'||d.project?.id!==clientProject||!Array.isArray(d.assignments))throw Error('private_client_project_detail_invalid');
  const file=starter&&d.terminal_files?.find(t=>t.operation==='website_starter_kit'&&t.href===starter.archive_url&&t.sha256===starter.archive_url.split('/').at(-1)&&t.bytes===starter.artifact_bytes);
  const intake=d.assignments.some(j=>j.id===CLIENT_QUOTE_JOB&&j.state==='needs_review'&&DIGEST.test(j.output_sha256||''));
  if(file||intake){
   const href='/api/hud/projects/delivery-packet?'+new URLSearchParams({id:clientProject,revision:d.project.revision});
   const denied=await get(href,false);if(denied.status!==401)throw Error('anonymous_project_packet_exposed');await denied.body?.cancel();
   const reply=await get(href,true),bytes=Buffer.from(await reply.arrayBuffer());
   if(reply.status!==200||reply.headers.get('Content-Type')!=='application/zip'||reply.headers.get('X-ROVOR-Packet-SHA256')!==createHash('sha256').update(bytes).digest('hex'))throw Error('private_client_project_packet_unverified');
   const proof=verifyProjectPacket(bytes,d);
   if(file){if(proof.terminal_files<1)throw Error('private_client_project_packet_unverified');clientStarterPacket=proof;}
   if(proof.client_quote_workbook_verified===true)clientQuotePacket=proof;
  }
 }
 let linkedProjectVerified=runtimeOnly?null:false,documentSampleVerified=runtimeOnly?null:false,businessProject=null,projectPacket=null,inquiryKit=null,landingDraft=null,socialContentPage=null;
 if(!runtimeOnly&&projects.items.some(p=>p.id==='a8c81b20-2dd6-4cf6-a839-881339d22901')){
  stage='business_project_packet';
  const detail=await read(projectDetail);
  if(detail?.source!=='private_d1_project_library'||!Array.isArray(detail.assignments)||detail.project?.id!=='a8c81b20-2dd6-4cf6-a839-881339d22901')throw Error('private_project_detail_invalid');
  linkedProjectVerified=detail.assignments.some(j=>j.id===detail.project.artifact?.id&&j.output_sha256===detail.project.artifact?.sha256&&j.state==='needs_review'&&DIGEST.test(j.output_sha256||''));
  if(linkedProjectVerified&&Number.isSafeInteger(detail.project.revision)&&detail.project.revision>0){
   const href='/api/hud/projects/delivery-packet?'+new URLSearchParams({id:detail.project.id,revision:detail.project.revision});
   const denied=await get(href,false);if(denied.status!==401)throw Error('anonymous_project_packet_exposed');await denied.body?.cancel().catch(()=>{});
   const packet=await get(href,true),bytes=Buffer.from(await packet.arrayBuffer());
   if(packet.status!==200||packet.headers.get('Content-Type')!=='application/zip'||packet.headers.get('X-ROVOR-Packet-SHA256')!==createHash('sha256').update(bytes).digest('hex'))throw Error('private_project_packet_unverified');
   projectPacket=verifyProjectPacket(bytes,detail);
  }

  const job=work.items.find(j=>j.id==='gc-biz-client-website-package-v1'&&j.employee==='Gus'&&['queued','running','uncertain','failed','needs_review'].includes(j.state));
  if(job&&detail.assignments.some(j=>j.id===job.id&&j.state===job.state))businessProject={state:job.state,positive_zero_cost_receipt:verifiedHostedWorkforceReceipt(job,clock())===true};
  const q=detail.business_quality;
  if(businessProject&&q&&['reviewing','independently_reviewed','needs_revision','unreviewable'].includes(q.state)&&num(q.parts)&&q.parts<=4&&num(q.accepted)&&q.accepted<=q.parts)businessProject.quality={state:q.state,parts:q.parts,accepted:q.accepted};
  const copy=work.items.find(j=>j.id==='gc-biz-client-website-copy-v1'&&j.employee==='Jane'&&['queued','running','uncertain','failed','needs_review'].includes(j.state));
  if(businessProject&&copy&&detail.assignments.some(j=>j.id===copy.id&&j.state===copy.state))businessProject.creative_followup={state:copy.state,positive_zero_cost_receipt:verifiedHostedWorkforceReceipt(copy,clock())===true,provider:verifiedHostedWorkforceReceipt(copy,clock())&&['groq','gemini','openrouter','cloudflare-ai'].includes(copy.provider)?copy.provider:null};
  const seo=work.items.find(j=>j.id==='gc-biz-local-website-seo-kit-v1'&&j.employee==='Hank'&&['queued','running','uncertain','failed','needs_review'].includes(j.state));
  if(businessProject&&seo&&detail.assignments.some(j=>j.id===seo.id&&j.state===seo.state))businessProject.research_followup={state:seo.state,positive_zero_cost_receipt:verifiedHostedWorkforceReceipt(seo,clock())===true};
  const inquiry=work.items.find(j=>j.id==='gc-biz-inquiry-response-kit-v1'&&j.employee==='Saul'&&['queued','running','uncertain','failed','needs_review'].includes(j.state));
  if(inquiry&&detail.assignments.some(j=>j.id===inquiry.id&&j.state===inquiry.state&&j.output_sha256===inquiry.output_sha256)){
   const verified=verifiedHostedWorkforceReceipt(inquiry,clock())&&inquiry.human_review!=='failed';
   inquiryKit={state:inquiry.state,positive_zero_cost_receipt:verified,packet_verified:verified&&projectPacket?.inquiry_kit?.verified===true,complete_categories:verified&&projectPacket?.inquiry_kit?.complete_categories===true,...(verified?{provider:inquiry.provider,tokens_input:inquiry.tokens_input,tokens_output:inquiry.tokens_output}: {})};
  }

  const social=work.items.find(j=>j.id===SOCIAL_CONTENT_COPY_JOB&&j.employee==='Jane'&&['queued','running','uncertain','failed','needs_review'].includes(j.state));
  if(social&&detail.assignments.some(j=>j.id===social.id&&j.state===social.state&&j.output_sha256===social.output_sha256)){
   const positive=verifiedHostedWorkforceReceipt(social,clock())===true&&social.human_review!=='failed';
   socialContentPage={state:social.state,positive_zero_cost_receipt:positive,packet_verified:positive&&projectPacket?.social_content_page_verified===true,preview_verified:false,...(positive?{provider:social.provider,tokens_input:social.tokens_input,tokens_output:social.tokens_output}:{})};
   const review=detail.social_content_preview?.independent_review;
   if(review&&['queued','running','uncertain','failed','needs_review'].includes(review.state)){
    const independent=positive&&review.verified===true&&review.provider!==social.provider&&social.walter_id==='wr-'+SOCIAL_CONTENT_COPY_JOB&&social.walter_state==='needs_review'&&['walter_accepted','walter_escalated'].includes(social.walter_verdict)&&review.verdict===social.walter_verdict&&num(review.tokens_input)&&review.tokens_input>0&&num(review.tokens_output)&&review.tokens_output>0;
    socialContentPage.independent_review={state:review.state,verified:independent,verdict:independent?social.walter_verdict:null,...(independent?{provider:review.provider,tokens_input:review.tokens_input,tokens_output:review.tokens_output}:{})};
   }
   if(socialContentPage.packet_verified){
    stage='social_website_preview';
    const href='/api/hud/projects/website-preview/'+detail.project.id+'/'+SOCIAL_CONTENT_COPY_JOB+'/'+social.output_sha256;
    const v=detail.social_content_preview;if(v?.job_id!==SOCIAL_CONTENT_COPY_JOB||v.sha256!==social.output_sha256||v.href!==href)throw Error('social_website_preview_reference_invalid');
    const denied=await get(href,false);if(denied.status!==401)throw Error('anonymous_social_website_preview_exposed');await denied.body?.cancel();
    const view=await get(href,true),html=Buffer.from(await view.arrayBuffer()),csp=view.headers.get('Content-Security-Policy')||'';
    if(view.status!==200||!view.headers.get('Content-Type')?.startsWith('text/html')||view.headers.get('X-ROVOR-Output-SHA256')!==social.output_sha256||!html.toString().includes('Social &amp; content')||!csp.includes("default-src 'none'")||!csp.includes("form-action 'none'")||!csp.includes('sandbox'))throw Error('social_website_preview_unverified');
    socialContentPage.preview_verified=true;socialContentPage.bytes=html.length;
   }
  }
  // Observe only this exact one-time project assignment. Never create an
  // inference merely to probe the website workflow or print private HTML.
  stage='landing_artifact';
  const landing=detail.assignments.find(j=>j.id===BUSINESS_LANDING_JOB),landingFile=detail.python_files?.find(f=>f.id===BUSINESS_LANDING_ID);
  if(landing||landingFile){
   const r=await read(landingReceiptPath);
   if(r?.source!=='private_python_artifact'||r.task_id!==BUSINESS_LANDING_ID||r.job_id!==BUSINESS_LANDING_JOB||r.artifact_type!=='html'||r.external_publication!==false||!['submitted','running','failed','uncertain','complete'].includes(r.state))throw Error('landing_receipt_invalid');
   const positive=r.inference_used===true&&r.provider==='groq'&&r.cost_usd===0&&num(r.tokens_input)&&r.tokens_input>0&&num(r.tokens_output)&&r.tokens_output>0&&DIGEST.test(r.tool_call_sha256||'');
   landingDraft={state:r.state,positive_zero_cost_receipt:positive,preview_verified:false,packet_verified:false,...(positive?{provider:r.provider,tokens_input:r.tokens_input,tokens_output:r.tokens_output}:{})};
    if(['failed','uncertain'].includes(r.state)){
     // Exact fixed public task only. Never publish a raw error, payload,
     // provider request ID, lease, or private job identifier.
     const j=work.items.find(item=>item.id===BUSINESS_LANDING_JOB);
     const reasons=new Set(['background_scope_changed','background_yielded_to_owner','owner_cancelled_before_claim','stopped_before_claim','stopped_before_hosted_authorization','stopped_or_admission_revoked','standing_approval_expired','hosted_claim_expired_before_authorization','hosted_claim_expired','chat_rate_limited','invalid_receipt','owner_closed_unknown_result','native_tool_call_recorded','project_closed_or_standing_expired']);
     landingDraft.failure={job_state:j&&['queued','running','failed','uncertain','needs_review'].includes(j.state)?j.state:null,
      job_started:j?(at(j.started_at,clock())?true:j.started_at===null?false:null):null,
      claim_authorized:j?(at(j.claim_authorized_at,clock())?true:j.claim_authorized_at===null?false:null):null,
      reason:j&&reasons.has(j.error_code)?j.error_code:null};
    }
   if(r.state==='complete'){
    if(!positive||!landingFile||landingFile.artifact_type!=='html'||landingFile.artifact_sha256!==r.artifact_sha256||landingFile.bytes!==r.artifact_bytes||!DIGEST.test(r.artifact_sha256||'')||!num(r.artifact_bytes)||r.artifact_bytes<1||r.artifact_bytes>22000||r.preview_url!=='/api/hud/tools/python-preview/'+BUSINESS_LANDING_ID+'/'+r.artifact_sha256)throw Error('landing_artifact_invalid');
    const denied=await get(r.preview_url,false);if(denied.status!==401)throw Error('anonymous_landing_preview_exposed');await denied.body?.cancel().catch(()=>{});
    const view=await get(r.preview_url,true),body=Buffer.from(await view.arrayBuffer()),csp=view.headers.get('Content-Security-Policy')||'';
    if(view.status!==200||!view.headers.get('Content-Type')?.startsWith('text/html')||!view.headers.get('Content-Disposition')?.startsWith('inline')||view.headers.get('X-ROVOR-Artifact-SHA256')!==r.artifact_sha256||body.length!==r.artifact_bytes||createHash('sha256').update(body).digest('hex')!==r.artifact_sha256||!csp.includes("default-src 'none'")||!csp.includes("form-action 'none'")||!csp.includes('sandbox'))throw Error('landing_preview_unverified');
    const text=body.toString('utf8').toLowerCase();Object.assign(landingDraft,{preview_verified:true,packet_verified:projectPacket?.landing_page_verified===true,category_terms_present:['rovor','social','content'].every(term=>text.includes(term)),bytes:body.length});
   }
  }

  stage='business_website_preview';
  if(businessProject?.creative_followup?.positive_zero_cost_receipt&&detail.website_preview){
   const v=detail.website_preview,previewJob=work.items.find(j=>j.id===v.job_id&&['gc-biz-client-website-copy-v1','gc-biz-client-website-copy-schema-v1'].includes(j.id)&&verifiedHostedWorkforceReceipt(j,clock()));
   // The workforce summary is deliberately bounded to recent rows. A valid
   // older preview can still be proven by its exact private packet bytes,
   // verified project association and positive-token $0 manifest receipt.
   // Never accept a missing or changed source digest from either surface.
   const copyProven=(previewJob&&v.sha256===previewJob.output_sha256)||projectPacket?.website_copy_reference_verified===true;
   if(!copyProven||!['gc-biz-client-website-copy-v1','gc-biz-client-website-copy-schema-v1'].includes(v.job_id)||!DIGEST.test(v.sha256||'')||!projectWebsitePath.test(v.href||'')||!v.href.endsWith('/'+v.sha256))throw Error('project_website_preview_reference_invalid');
   const denied=await get(v.href,false);if(denied.status!==401)throw Error('anonymous_project_website_preview_exposed');await denied.body?.cancel().catch(()=>{});
   const view=await get(v.href,true),body=await view.text(),csp=view.headers.get('Content-Security-Policy')||'';
   if(view.status!==200||view.headers.get('X-ROVOR-Output-SHA256')!==v.sha256||!view.headers.get('Content-Type')?.startsWith('text/html')||body.length>30000||!body.includes('PRIVATE DRAFT PREVIEW')||!csp.includes("default-src 'none'")||!csp.includes("form-action 'none'")||!csp.includes('sandbox'))throw Error('project_website_preview_unverified');
   businessProject.creative_followup.preview_verified=true;
  }
 }
 stage='document_export';
 if(expectedRelease){
  const sample=work.items.find(j=>verifiedHostedWorkforceReceipt(j,clock())&&/^[a-z0-9][a-z0-9-]{0,149}$/.test(j.id||'')&&DIGEST.test(j.output_sha256||''));
  if(sample){
   const path='/api/hud/workforce/artifact/'+sample.id+'/'+sample.output_sha256+'/docx';
   const denied=await get(path,false);if(denied.status!==401)throw Error('anonymous_document_exposed');await denied.body?.cancel().catch(()=>{});
   const reply=await get(path,true),bytes=Buffer.from(await reply.arrayBuffer());
   if(reply.status!==200||reply.headers.get('Content-Type')!=='application/vnd.openxmlformats-officedocument.wordprocessingml.document'||reply.headers.get('X-ROVOR-Output-SHA256')!==sample.output_sha256||bytes.length>2000000||bytes.readUInt32LE(0)!==0x04034b50||!bytes.includes(Buffer.from('word/document.xml'))||!bytes.includes(Buffer.from(sample.output_sha256)))throw Error('document_export_unverified');
   documentSampleVerified=true;
  }
 }
 stage='confirm_release';
 const confirmedRelease=await read('/api/hud/release');
 if(confirmedRelease?.source!=='private_hud_release'||confirmedRelease.release_sha!==release.release_sha)throw Error('release_changed_during_observation');
 stage='workforce_and_provider_evidence';
 const nativeCode=patch?.native_code_agent;
 const nativeCodeAgent=nativeCode&&typeof nativeCode.worker_contract_current==='boolean'&&typeof nativeCode.native_tool_call_verified==='boolean'&&typeof nativeCode.source_read_verified==='boolean'&&typeof nativeCode.tool_result_inference_verified==='boolean'&&typeof nativeCode.deployment_verified==='boolean'?{worker_contract_current:nativeCode.worker_contract_current,initial_state:['queued','running','uncertain','failed','needs_review'].includes(nativeCode.initial_state)?nativeCode.initial_state:null,native_tool_call_verified:nativeCode.native_tool_call_verified,source_read_verified:nativeCode.source_read_verified,continuation_state:['queued','running','uncertain','failed','needs_review'].includes(nativeCode.continuation_state)?nativeCode.continuation_state:null,tool_result_inference_verified:nativeCode.tool_result_inference_verified,
  proposal_projection:['exact_functional_replacement','not_exact_functional_replacement','schema_or_source_mismatch','unsafe_metadata'].includes(nativeCode.proposal_projection)?nativeCode.proposal_projection:null,
  proposal_rejection:['unsupported_proposal','unsafe_metadata'].includes(nativeCode.proposal_rejection)?nativeCode.proposal_rejection:null,
  walter_state:['queued','running','uncertain','failed','needs_review','cancelled'].includes(nativeCode.walter_state)?nativeCode.walter_state:null,
  walter_result:['walter_accepted','walter_escalated','invalid_receipt','chat_rate_limited','chat_upstream_failed','chat_upstream_unavailable','response_too_large','hosted_claim_expired','hosted_claim_expired_before_authorization','owner_review_recorded','standing_approval_expired','stopped_or_admission_revoked','owner_closed_unknown_result'].includes(nativeCode.walter_result)?nativeCode.walter_result:null,
  provider:nativeCode.provider==='groq'?'groq':null,draft_pr:num(nativeCode.draft_pr)&&nativeCode.draft_pr>0?nativeCode.draft_pr:null,deployment_verified:nativeCode.deployment_verified}:null;
 const now=clock(),timeline=workforceTimeline(work,now),model=workforceEvidence(work,now),admission=hostedAdmissionEvidence(route,now);
 // Verify actual direct registered-gateway evidence independently of model
 // availability and the former Site. Log counts/age only, never raw quotas,
 // connection IDs, or model catalog contents.
 const atlas=deriveHostedAtlas(usage,now);
 const absent=usage?.observed_at===null&&Array.isArray(usage.providers)&&usage.providers.length===0&&!usage.connection_inventory;
 if(usage?.source!=='hosted_omniroute_saved_usage'||usage.window!=='retained_current_connections'||usage.connection_checks_excluded!==true||
    usage.detail_mode!=='summary'||!Array.isArray(usage.model_details)||usage.model_details.length!==0||
    (!absent&&(atlas.source!==usage.source||Object.hasOwn(usage,'connection_inventory')&&!atlas.connectionInventory)))
   throw Error('private_hosted_usage_evidence_invalid');
 if(catalog?.source!=='cloudflare_site_catalog_bridge'||catalog.mac_required!==false)throw Error('private_provider_catalog_evidence_invalid');
 const gemini=boundGeminiProjectLimits(catalog,now),geminiState=catalog.gemini_project_limits?.state,geminiSample=boundGeminiProjectSampleInfo(catalog,now);
 const geminiStage=['binding','metadata_token','key_lookup','project_identity','service_usage','postcheck'].includes(catalog.gemini_project_limits?.stage)?catalog.gemini_project_limits.stage:null;
 const safeGeminiState=['verified_limits','no_exact_limits','binding_unverified','permission_denied','metadata_unavailable','project_mismatch','response_unavailable','stopped','not_checked'].includes(geminiState)?geminiState:null;
 const refresh=usage.refresh??null;
 if(refresh!==null&&(refresh.source!=='registered_vps_usage_refresh_lease'||
  !['stopped','not_attempted','last_refresh_confirmed','refresh_pending_or_unconfirmed','refresh_unconfirmed_backoff','unknown_lease'].includes(refresh.state)||
  !(refresh.last_attempt_at===null||Number.isSafeInteger(refresh.last_attempt_at)&&refresh.last_attempt_at>0&&refresh.last_attempt_at<=now+60000)||
  !(refresh.next_eligible_at===null||Number.isSafeInteger(refresh.next_eligible_at)&&refresh.last_attempt_at!==null&&
    [600000,1200000].includes(refresh.next_eligible_at-refresh.last_attempt_at))))throw Error('private_hosted_refresh_evidence_invalid');


 const ingress=usage.aggregate_ingress;
 const usageIngress=ingress&&Object.keys(ingress).sort().join(',')==='observed_at,state'&&at(ingress.observed_at,now)&&
   now-ingress.observed_at<=3600000&&['received','stored','retained','rejected','unconfirmed'].includes(ingress.state)?
   {observed_at:ingress.observed_at,state:ingress.state}:null;
 const rawDiagnostic=usage.refresh_diagnostic;
 const usageDiagnostic=rawDiagnostic&&refresh&&Object.keys(rawDiagnostic).sort().join(',')==='attempted_at,http_status,stage,state'&&
   rawDiagnostic.attempted_at===refresh.last_attempt_at&&['confirmed','unconfirmed'].includes(rawDiagnostic.state)&&(rawDiagnostic.state==='confirmed')===(rawDiagnostic.stage==='reading_confirmed')&&
   ['reading_confirmed','reading_not_confirmed','gateway_denied','gateway_unavailable','gateway_unexpected_status','transport_unconfirmed','native_configuration','native_health','native_login','provider_read','aggregate_publish'].includes(rawDiagnostic.stage)&&
   (rawDiagnostic.http_status===null||Number.isSafeInteger(rawDiagnostic.http_status)&&rawDiagnostic.http_status>=100&&rawDiagnostic.http_status<=599)?
    {attempted_at:rawDiagnostic.attempted_at,state:rawDiagnostic.state,stage:rawDiagnostic.stage,http_status:rawDiagnostic.http_status}:null;


 if(release?.source!=='private_hud_release'||!SHA.test(release.release_sha||'')||!timeline||!model||!admission||
    Math.abs(now-admission.observedAt)>120000||work.items.some(x=>Object.hasOwn(x,'prompt')||Object.hasOwn(x,'output')))throw Error('private_evidence_invalid');
 if(patch?.source!=='rovor_independent_github_patch'||patch.mac_required!==false||patch.merges_allowed!==false||
    !Array.isArray(patch.native_releases)||patch.native_releases.length>12)throw Error('patch_evidence_invalid');
 if(art?.source!=='private_d1_brand_artwork'||!Array.isArray(art.items)||art.items.length>24||
    !at(art.observed_at,now)||now-art.observed_at>120000||
    ![art.artwork_count,art.shortlisted_count,art.review_attempt_count,art.review_format_failures,art.review_recovered_count,art.reserved_neuron_estimate_today].every(num)||
    art.shortlisted_count>art.artwork_count||art.review_format_failures>art.review_attempt_count||art.review_recovered_count>art.review_format_failures||
    art.provider_usage_verified!==false)throw Error('art_evidence_invalid');
 if(web?.source!=='rovor_website_link_receipts'||typeof web.in_progress!=='boolean')throw Error('website_evidence_invalid');
 const link=web.receipt==null?null:websiteLinkEvidence(web,now)||websitePageEvidence(web,now);
 if(web.receipt!=null&&!link)throw Error('website_evidence_invalid');
 const search=searchDiscoveryEvidence(discovery,now);
 if(!search)throw Error('discovery_evidence_invalid');
 const saved=art.items.filter(x=>x?.state==='saved');
 if(saved.some(x=>!validArtworkProvenance({...x,mime:x.image_mime,feedback_category:x.feedback_category??undefined})||!DIGEST.test(x.image_sha256||'')||!imagePath.test(x.href||'')||!x.href.endsWith('/'+x.image_sha256)||!num(x.size)||!x.size||x.size>512000))throw Error('art_saved_evidence_invalid');
 stage='artwork_sample';
 let sampleVerified=runtimeOnly?null:false;
 const sample=saved[0];
 if(!runtimeOnly&&sample){
  const denied=await get(sample.href,false);if(denied.status!==401)throw Error('anonymous_art_file_exposed');await denied.body?.cancel().catch(()=>{});
  const image=await get(sample.href,true),bytes=await image.arrayBuffer();
  if(!image.ok||bytes.byteLength!==sample.size||createHash('sha256').update(Buffer.from(bytes)).digest('hex')!==sample.image_sha256)throw Error('art_original_invalid');
  sampleVerified=true;
 }
 // These public PR numbers and fixed public objective names are safe. Never
 // print model prose, private assignment names/IDs, image paths or digests.
 stage='evidence_projection';
 const releases=patch.native_releases.filter(r=>Number.isSafeInteger(r.pr_number)&&r.pr_number>0&&r.state==='merged'&&SHA.test(r.merge_sha||'')).map(r=>({pr_number:r.pr_number,merge_sha:r.merge_sha,deployment_verified:at(r.deployed_at,now)&&Number.isSafeInteger(r.deployment_run_id)&&r.deployment_run_id>0}));
 const native=work.items.filter(x=>nativeAreas.has(x.title)&&x.employee==='Mike'&&verifiedHostedWorkforceReceipt(x,now)).map(x=>({area:nativeAreas.get(x.title),positive_zero_cost_receipt:true,independent_review:['walter_accepted','walter_escalated'].includes(x.walter_verdict)?x.walter_verdict:null,source_write_state:['queued','running','opened','failed','uncertain'].includes(x.source_write_state)?x.source_write_state:null,source_continuation:['same_blob','retained','unconfirmed'].includes(x.source_continuation_state)?x.source_continuation_state:null,source_write_pr:Number.isSafeInteger(x.source_write_pr)&&x.source_write_pr>0?x.source_write_pr:null,applied_commit:SHA.test(x.applied_commit||'')?x.applied_commit:null}));
 // Fixed public objective, not arbitrary private assignment titles. Track
 // selection, actual execution, independent review and applied release separately.
 const functionalJob=work.items.filter(x=>x.employee==='Mike'&&x.title==='Refresh the real workforce queue immediately after autonomous assignment'&&at(x.created_at,now)&&['queued','running','uncertain','needs_review','failed'].includes(x.state)).sort((a,b)=>b.created_at-a.created_at)[0];
 const functionalReceipt=!!functionalJob&&verifiedHostedWorkforceReceipt(functionalJob,now);
 const applied=functionalReceipt&&SHA.test(functionalJob.applied_commit||'')?functionalJob.applied_commit:null;
 const functionalRepair=functionalJob?{state:functionalJob.state,created_at:functionalJob.created_at,started_at:at(functionalJob.started_at,now)?functionalJob.started_at:null,
  positive_zero_cost_receipt:functionalReceipt,independent_review:functionalReceipt&&['walter_accepted','walter_escalated'].includes(functionalJob.walter_verdict)?functionalJob.walter_verdict:null,
  source_write_state:['queued','running','opened','failed','uncertain'].includes(functionalJob.source_write_state)?functionalJob.source_write_state:null,
  source_write_pr:Number.isSafeInteger(functionalJob.source_write_pr)&&functionalJob.source_write_pr>0?functionalJob.source_write_pr:null,
  applied_commit:applied,deployment_verified:!!applied&&releases.some(r=>r.merge_sha===applied&&r.deployment_verified)}:null;
 const rejected=saved.filter(x=>x.review_state==='rejected'&&DIGEST.test(x.review_sha256||''));
 const feedbackCategories=Object.fromEntries(['logo_fidelity','unwanted_text','composition','contrast','sharpness'].map(c=>[c,rejected.filter(x=>artworkFeedbackCategory(x.reason)===c).length]));
 const mimeCounts={png:saved.filter(x=>x.image_mime==='image/png').length,jpeg:saved.filter(x=>x.image_mime==='image/jpeg').length};
 const runtime=work.hosted_runtime;
 const pressure=runtime?.source==='registered_railway_worker_process'&&at(runtime.observed_at,now)&&now-runtime.observed_at<=180000?validKernelPressure(runtime.kernel_pressure):null;
 const pulse=runtime?.source==='registered_railway_worker_process'&&at(runtime.observed_at,now)&&now-runtime.observed_at<=180000?validGatewayHeartbeat(runtime.gateway_heartbeat):null;
 const gatewayProcess=runtime?.source==='registered_railway_worker_process'&&at(runtime.observed_at,now)&&now-runtime.observed_at<=180000?validGatewayProcess(runtime.gateway_process):null;
 const n=model.nativeWriter;
 const fw=patch.functional_writer_window;
 const functionalState=fw&&typeof fw.ready==='boolean'&&['budget_unconfirmed','functional_writer_budget_full','functional_release_pending','functional_writer_available','writer_busy_or_uncertain','native_writer_available','independent_functional_slot','native_review_unconfirmed'].includes(fw.state)?fw.state:null;
 const discoveryCount=num(work.admission?.fresh_unattempted_discoveries)?work.admission.fresh_unattempted_discoveries:null;
 // Only known, public GitHub evidence keys; never print private job IDs,
 // titles, text or digests. A discovery receipt is a written review plan,
 // not an implementation or independently deployed source change.
 const publicDiscoveries=work.items.flatMap(x=>{
  const match=/^cloud-discovery-((?:issue|run|pr)-[1-9][0-9]{0,11})$/.exec(x.task_id||'');
  if(!match||!/^gc-rec-[a-f0-9]{48}$/.test(x.id||'')||x.title!=='Investigate verified GitHub discovery '+match[1]||x.employee!=='Mike'||!at(x.created_at,now)||!['queued','running','uncertain','failed','needs_review'].includes(x.state))return [];
  const confirmed=verifiedHostedWorkforceReceipt(x,now);
  return [{key:match[1],state:x.state,created_at:x.created_at,started_at:at(x.started_at,now)?x.started_at:null,
   finished_at:at(x.finished_at,now)?x.finished_at:null,positive_zero_cost_receipt:confirmed,
   deliverable_kind:'written_investigation_plan',...(confirmed?{provider:x.provider,tokens_input:x.tokens_input,tokens_output:x.tokens_output}:{})}];
 }).sort((a,b)=>b.created_at-a.created_at).slice(0,3);


 return {source:'read_only_private_production_observation',...(runtimeOnly?{observation_scope:'runtime_status',artifact_samples_checked:false}:{}),observed_at:now,live_release_sha:release.release_sha,mac_required:false,inference_sent:false,repository_written:false,
  projects:{count:projects.items.length,initial_link_verified:linkedProjectVerified,delivery_packet:projectPacket,client_starter_packet:clientStarterPacket,client_quote_packet:clientQuotePacket},document_export_sample_verified:documentSampleVerified,business_project:businessProject,inquiry_kit:inquiryKit,landing_draft:landingDraft,social_content_page:socialContentPage,terminal:{count:terminal.items.length,archive_scan:terminal.archive_scan&&at(terminal.archive_scan.observed_at,now)&&['scanning','no_candidate','reservation_blocked','attempted','saved','failed_before_reservation'].includes(terminal.archive_scan.state)?{state:terminal.archive_scan.state,observed_at:terminal.archive_scan.observed_at}:null,deliverables:terminalDeliverables,archive_evidence:terminal.items.filter(t=>['brand_asset_kit','website_starter_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene'].includes(t.operation)&&num(t.archive_attempts)&&t.archive_attempts<=3&&['pending','saved'].includes(t.archive_state)).map(t=>({operation:t.operation,attempts:t.archive_attempts,state:t.archive_state,stage:['app_token','github_redirect','storage_location','storage_fetch','archive_length','archive_bytes','archive_digest','private_write','saved'].includes(t.archive_stage)?t.archive_stage:null})),archived_count:savedTerminals.length,archive_sample_operation:archiveSampleVerified?savedTerminals[0]?.operation??null:null,archive_sample_verified:archiveSampleVerified,preview_sample_verified:previewSampleVerified,package_sample_verified:packageSampleVerified},
  objective_replenishment:work.objective_replenishment??null,
  gemini_extra_models:Array.isArray(route.gemini_extra_models)?route.gemini_extra_models:null,
  workforce:{observed_at:model.observedAt,enabled:model.enabled,contact_fresh:model.contact==='fresh',contact_at:model.contactAt,queued:model.queued,running_or_uncertain:model.running,pending_reviews:model.reviews,pending_reviews_recent:model.reviewsRecent,pending_reviews_older:model.reviewsOlder,publication_pending:model.pendingPublications,rolling_attempts:model.attempts?.used??null,rolling_attempt_limit:model.attempts?.limit??null,background_next_at:model.attempts?.backgroundNextAt??null,fresh_unattempted_discoveries:discoveryCount,source_waiting:model.sourceWaiting,typed_waiting:model.typedWaiting,outputs_30d:admission.rows.reduce((total,r)=>total+r.outputCount,0),visible_receipts:timeline.hostedOutputs.count,visible_applied:timeline.hostedOutputs.applied},
  provider_admission:{observed_at:admission.observedAt,catalog_observed_at:admission.catalogAt,independent_catalog_current:admission.independentCatalog,policy_providers:admission.rows.filter(r=>r.policy>0).length,selectable_provider_count:admission.catalogAt===null?null:admission.rows.filter(r=>r.state==='selectable').length,states:admission.rows.map(r=>{const inventory=atlas.connectionInventory?.map.get(r.provider==='cloudflare-ai'?'cloudflare':r.provider);return {provider:r.provider,state:r.state,output_count_30d:r.outputCount,...(Number.isSafeInteger(r.dispatchCount24h)?{dispatch_count_24h:r.dispatchCount24h}:{}),...(inventory?{configured_connections:inventory.connectionCount,enabled_connections:inventory.enabledCount}:{}),verified_policy_routes:r.policy,selectable_routes:r.selectable};})},
  provider_usage:{observed_at:atlas.observedAt,age_ms:atlas.observedAt!==null&&now>=atlas.observedAt?now-atlas.observedAt:null,fresh:atlas.fresh,
   reported_providers:atlas.source?atlas.reported:null,configured_providers:atlas.connectionInventory?.configured??null,
   enabled_providers:atlas.connectionInventory?.enabled??null,unknown_enabled_providers:atlas.connectionInventory?.enabledUnknown??null,
   saved_allowance_count:atlas.source?atlas.rows.reduce((sum,p)=>sum+p.limits.length,0):null,
   current_exact_allowance_count:atlas.source?measuredHostedLimits(atlas,now).length:null,refresh:refresh?{state:refresh.state,last_attempt_at:refresh.last_attempt_at,next_eligible_at:refresh.next_eligible_at}:null,...(usageDiagnostic?{refresh_diagnostic:usageDiagnostic}:{}),...(usageIngress?{aggregate_ingress:usageIngress}:{})},
  gemini_project_limits:{state:gemini?'verified_limits':safeGeminiState==='verified_limits'?'response_unavailable':safeGeminiState,observed_at:gemini?.observedAt??null,exact_ceiling_count:gemini?.rows.length??0,...(geminiStage?{stage:geminiStage}:{}),...(geminiSample?{monitoring_state:geminiSample.monitoringState,monitoring_sample_count:geminiSample.rows.length}:{})},
  functional_writer_window:functionalState?{state:functionalState,ready:fw.ready}:null,recent_writer_evidence:recentWriterEvidence(patch.items,now),functional_repair:functionalRepair,
  native_writer_budget:n?{starts:n.starts,writes:n.writes,queued:n.queued,next_at:n.next_at}:null,native_code_agent:nativeCodeAgent,native_public_release_prs:releases,native_readability_repairs:native,public_discoveries:publicDiscoveries,
  registered_worker_procfs:pressure?{observed_at:runtime.observed_at,...pressure}:null,
  omniroute_idle_heartbeat:pulse&&at(pulse.observed_at,now)?{...pulse,fresh:now-pulse.observed_at<=90000}:null,
  omniroute_process:gatewayProcess&&at(gatewayProcess.observed_at,now)?{...gatewayProcess,fresh:now-gatewayProcess.observed_at<=360000}:null,
  standing_product_discovery:laneObservation(patch.standing_product_discovery,standingDiscoveryStates,now),
  standing_finding_outcomes:standingFindingOutcomeEvidence(patch.standing_finding_outcomes),
  orphaned_writer_reconciliation:orphanedWriterReading(patch.orphaned_writer_reconciliation,now),
  first_draft_continuation:patch.first_draft_continuation&&at(patch.first_draft_continuation.claimed_at,now)&&['uncertain','opened','failed'].includes(patch.first_draft_continuation.state)?{claimed_at:patch.first_draft_continuation.claimed_at,state:patch.first_draft_continuation.state,pr_number:patch.first_draft_continuation.state==='opened'&&num(patch.first_draft_continuation.pr_number)&&patch.first_draft_continuation.pr_number>0?patch.first_draft_continuation.pr_number:null}:null,
  native_release_observation:laneObservation(patch.native_release_observation,nativeReleaseStates,now),
  website_link:{in_progress:web.in_progress,actor:link?web.receipt.actor:null,state:link?.state??null,http_status:link?.status??null,observed_at:link?.observedAt??null},
  search_discovery:{in_progress:search.inProgress,actor:search.receipt?.actor??null,observed_at:search.receipt?.observedAt??null,files:search.receipt?.files.map(f=>({kind:f.kind,state:f.state,http_status:f.http_status,...(f.kind==="robots"&&f.state==="observed_robots"?{declares_site_sitemap:f.declares_site_sitemap,root_disallow_directive:f.root_disallow_directive}:{}),...(f.kind==="sitemap"&&f.state==="observed_sitemap"?{homepage_listed:f.homepage_listed,location_elements:f.location_elements}:{})}))??[]},
  artwork:{recent_rejection_categories:feedbackCategories,recent_image_formats:mimeCounts,artwork_count:art.artwork_count,recent_saved:saved.length,recent_reviewed:saved.filter(x=>['shortlisted','rejected'].includes(x.review_state)).length,shortlisted:art.shortlisted_count,attempt_count:art.review_attempt_count,format_failures:art.review_format_failures,recovered_count:art.review_recovered_count,latest_recovered_at:at(art.latest_review_recovered_at,now)?art.latest_review_recovered_at:null,unresolved_content_diagnosis:diagnostics.includes(art.unresolved_content_review_diagnosis)?art.unresolved_content_review_diagnosis:null,latest_review_envelope_diagnosis:ARTWORK_ENVELOPE_CODES.includes(art.latest_review_envelope_diagnosis)?art.latest_review_envelope_diagnosis:null,reservation_estimate:art.reserved_neuron_estimate_today,original_sample_verified:sampleVerified,last_tick_state:artStates.includes(art.last_tick?.state)?art.last_tick.state:null,last_tick_at:at(art.last_tick?.observed_at,now)?art.last_tick.observed_at:null}};
 }catch(error){
  if(error instanceof PrivateReadFailure||knownReadbackCodes.has(error?.message))throw error;
  throw new PrivateObservationFailure(stage,error);
 }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 try{console.log(JSON.stringify(await observePrivateHud({token:process.env.ROVOR_HUD_READER_TOKEN,expectedRelease:process.env.ROVOR_EXPECTED_RELEASE_SHA||null,runtimeOnly:process.env.ROVOR_RUNTIME_ONLY==='true'})));}catch(error){console.error('private_live_readback_failed');console.error(JSON.stringify(privateReadbackDiagnostic(error)));process.exitCode=1;}
}
