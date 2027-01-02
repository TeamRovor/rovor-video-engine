import {mountNativeAppLibrary} from './native-app-preview.mjs';
import {renderOwnerExecutionStep,mountPremiumChatStyle} from './chat-autonomy.mjs';
import {mountProjectTerminalFiles,projectZipIntent,bindMotionPreview,projectProgress,projectListLabel,mountProjectLayout,focusProjectHeading,markProjectSelection} from './project-terminal-files.mjs';
/** Native private operator workspace. No secondary scheduler, inference trigger,
 *  credentials, arbitrary destinations, or simulated status. Existing private
 *  actions and validated authenticated readbacks are injected by the host. */
import {providerCards,providerLabels,deriveHostedAtlas,mountAtlas,mountHomeRouteReadiness,hostedRouteEvidence,groupLiveProviderRoutes,measuredHostedLimits,directOpenRouterAllowance,boundGeminiProjectLimits,boundGeminiProjectSampleInfo,hostedRefreshSummary,showCount,hostedAdmissionEvidence,appendEmployeeUsage} from './mission-atlas.mjs';
import {runWebsitePathTool,mountWebsiteLinkChecker,websiteMaintenanceLabel,mountToolReportLibrary,toolReportTitle,toolReportPage} from './studio-web-links.mjs';
import {mountChatActions,mountWorkforceJobInspector,savedResultProof,sourceWriteEvidence,workforceEvidence,runtimeEvidence,workforceNext,ownerWorkforceNext,workforceAutonomyText,workforceBadgeText,confirmedWorkforceControl,ownerJobTitle,ownerJobState,ownerRoleMark,ownerJobOrder} from './workforce-job-detail.mjs';
import {mountLazyMedia} from './studio-media-loader.mjs';
import {drawOfficialMark,conceptExportGeometry} from './creative-brand-frame.mjs';
import {mountProjectDocumentLinks,validOwnerDocument,conversationArchiveFilename,conversationArchiveTranscript,mountArchiveDraft} from './project-documents.mjs';
import {mountProjectMilestones,mountProjectAgenda,validMilestoneDate} from './project-milestones.mjs';
import {mountProjectRevisions,ideaProjectFields} from './project-revisions.mjs';
import {buildAssignmentDialog,canonicalAssignmentEvidence,assignmentReadinessMessage,matchingAssignmentPreview} from './assignment-readiness.mjs';
import {buildPublicWebsitePrompt,summarizePublicWebTool} from './chat-web-tool-summary.mjs';
import {engineeringEvidence,engineeringMission,engineeringHandoff,publicMissionPrompt} from './engineering-mission.mjs';
export {engineeringEvidence,engineeringMission,engineeringHandoff,publicMissionPrompt};
const providerLink=id=>'/usage?view=cloud#provider-'+(id==='cloudflare'?'cloudflare-ai':id);
const numeric=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9;
export {workforceEvidence,runtimeEvidence,workforceNext,workforceAutonomyText,confirmedWorkforceControl};


export {hostedAdmissionEvidence,hostedRouteEvidence};

export const SOURCE_REVIEW_FILES=Object.freeze([
 ['dashboard/command-center/native-v8-9/hud-mobile.css','Mobile HUD styling'],
 ['dashboard/command-center/native-v8-9/operator-workspace.mjs','Native HUD workspace'],
 ['dashboard/command-center/native-v8-9/hud-chat.js','AI conversation interface'],
 ['integrations/hud-cloud/worker.mjs','Cloudflare control plane'],
 ['coordination/TASK-INTAKE.md','Engineering intake rules']
]);
export function publicWebsitePrompt(kind,value,now=Date.now()){
 return buildPublicWebsitePrompt(kind,value,now,searchDiscoveryEvidence);
}
export function publicWebToolSummary(kind,value,now=Date.now()){
 return summarizePublicWebTool(kind,value,now,{publicWebsitePrompt,searchDiscoveryEvidence});
}
export const sourceReviewByteLimit=path=>path==='dashboard/command-center/native-v8-9/hud-chat.js'?400000:300000;
export function sourceComparison(deployed,current,path,sha){
 const valid=/^[a-f0-9]{40}$/;
 const fingerprint=x=>x&&/^[a-f0-9]{64}$/.test(x.sha256||'')&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&x.bytes<=sourceReviewByteLimit(path)&&
  typeof x.text==='string'&&x.text.length>0&&x.text.length<=1800&&typeof x.truncated==='boolean';
 if(!SOURCE_REVIEW_FILES.some(x=>x[0]===path)||!valid.test(sha||'')||
  deployed?.source!=='reviewed_github_checkout'||deployed.repo!=='TeamRovor/rovor-video-engine'||deployed.path!==path||
  !valid.test(deployed.commit||'')||deployed.fetched_live!==false||deployed.can_write!==false||deployed.mac_required!==false||
  current?.source!=='public_pinned_github_file'||current.path!==path||current.commit!==sha||
  !fingerprint(deployed)||!fingerprint(current))return null;
 const same=deployed.sha256===current.sha256;
 if(same&&(deployed.bytes!==current.bytes||deployed.text!==current.text||deployed.truncated!==current.truncated))return null;
 return {same,path,deployed,current,source:'https://github.com/TeamRovor/rovor-video-engine/blob/'};
}

export function searchDiscoveryEvidence(data,now=Date.now()){
 if(data?.source!=='rovor_search_discovery_receipts'||typeof data.in_progress!=='boolean')return null;
 if(data.receipt===null)return {receipt:null,inProgress:data.in_progress};
 const r=data.receipt,v=r?.result;
 if(typeof r?.id!=='string'||!r.id||r.id.length>100||!Number.isSafeInteger(r.started_at)||!Number.isSafeInteger(r.finished_at)||
  r.started_at>r.finished_at||r.finished_at>now+5000||v?.source!=='rovor_public_search_discovery'||
  !Number.isSafeInteger(v.observed_at)||v.observed_at<r.started_at||v.observed_at>r.finished_at||
  !Array.isArray(v.files)||v.files.length!==2)return null;
 const errors=new Set(['redirect_rejected','http_error','unexpected_content_type','size_limit','unavailable','invalid_text','empty','unexpected_document','unrecognized_robots','unrecognized_sitemap']);
 const rows=[];
 for(const kind of ['robots','sitemap']){
  const f=v.files.filter(x=>x?.kind===kind);if(f.length!==1)return null;const x=f[0],path=kind==='robots'?'/robots.txt':'/sitemap.xml';
  if(!['https://rovordigital.com'+path,'https://www.rovordigital.com'+path].includes(x.url)||
   !(x.http_status===null||Number.isInteger(x.http_status)&&x.http_status>=100&&x.http_status<=599))return null;
  const hasDigest=Object.hasOwn(x,'sha256')||Object.hasOwn(x,'bytes');
  if(hasDigest&&(!/^[a-f0-9]{64}$/.test(x.sha256||'')||!Number.isSafeInteger(x.bytes)||x.bytes<0||x.bytes>65536))return null;
  const result={kind,url:x.url,state:x.state,http_status:x.http_status,...(hasDigest?{sha256:x.sha256,bytes:x.bytes}:{})};
  if(x.state==='observed_robots'&&kind==='robots'){
   if(!hasDigest||![x.wildcard_agent,x.root_disallow_directive,x.declares_site_sitemap].every(y=>typeof y==='boolean')||
    !Number.isSafeInteger(x.sitemap_directives)||x.sitemap_directives<0||x.sitemap_directives>65536)return null;
   Object.assign(result,{wildcard_agent:x.wildcard_agent,root_disallow_directive:x.root_disallow_directive,declares_site_sitemap:x.declares_site_sitemap,sitemap_directives:x.sitemap_directives});
  }else if(x.state==='observed_sitemap'&&kind==='sitemap'){
   if(!hasDigest||!['urlset','sitemapindex'].includes(x.document_type)||!Number.isSafeInteger(x.location_elements)||x.location_elements<0||x.location_elements>65536||
    (x.document_type==='urlset'?typeof x.homepage_listed!=='boolean':x.homepage_listed!==null))return null;
   Object.assign(result,{document_type:x.document_type,location_elements:x.location_elements,homepage_listed:x.homepage_listed});
  }else if(!errors.has(x.state))return null;
  rows.push(result);
 }
 return {receipt:{observedAt:v.observed_at,files:rows,actor:r.actor==='worker'&&v.actor==='worker'?'worker':'owner'},inProgress:data.in_progress};
}
/** Availability is about the exact action, never a blanket claim that an
 * integration or an employee can execute. Missing evidence stays unknown.
 * Planned integrations have no action target until real APIs are connected.
 */
export function workspaceCapabilities({workforce=null,usage=null,engineering=null}={}){
 const ledger=workforce&&Number.isSafeInteger(workforce.observedAt)&&typeof workforce.enabled==='boolean'&&[workforce.queued,workforce.running,workforce.reviews].every(numeric)?workforce:null;
 const catalog=usage?.source==='hosted_omniroute_saved_usage'&&Number.isSafeInteger(usage.observedAt)&&numeric(usage.reported)&&usage.reported>0&&usage.reported<=9&&typeof usage.fresh==='boolean'?usage:null;
 const source=engineering&&/^[a-f0-9]{7,8}$/i.test(engineering.sha||'')?engineering:null;
 return [
  {id:'ai',name:'AI & conversations',group:'owner',state:catalog?(catalog.fresh?'usage_reported':'usage_dated'):'unverified',detail:'Open the inline composer and private idea inbox; live private chat needs a verified hosted route.',action:'chat'},
  {id:'assign',name:'Describe workforce work',group:'owner',state:ledger?'ledger_observed':'unverified',detail:'Tell Ask ROVOR what you need. Actual intake checks the current workforce authorization and capacity.',action:'assign'},
  {id:'review',name:'Internal quality records',group:'developer',state:ledger?'ledger_observed':'unverified',detail:'Technical review history belongs to the internal workforce; no owner review is required here.',action:'review'},
  {id:'projects',name:'Projects & engineering',group:'owner',state:'tool_installed',detail:'Private plans, milestones and linked saved deliverables.',action:'projects'},
  {id:'workforce',name:'Employees & scheduling',group:'management',state:ledger?'ledger_observed':'unverified',detail:ledger?(ledger.enabled?'Dispatch enabled; provider and approval gates apply.':'STOP active. New claims prevented.'):'No current ledger evidence.',action:'workforce'},
  {id:'drive',name:'Private Files',group:'management',state:'tool_installed',detail:'Search saved outputs and open original verified files; external storage is separate.',action:'files'},
  {id:'google',name:'Google / mail / calendar',group:'management',state:'unverified',detail:'Persistent company authorization and scoped tool execution are not verified.',action:null},
  {id:'creative',name:'Creative Studio',group:'management',state:'tool_installed',detail:'Free concept images and local photo/audio/video tools; cloud rendering availability is checked for each request.',action:'creative'},
  {id:'website',name:'Web Studio',group:'management',state:'tool_installed',detail:'Live read-only website inspection is available. Direct publishing is not verified.',action:'website'},
  {id:'intelligence',name:'Intelligence',group:'developer',state:catalog?(catalog.fresh?'usage_reported':'usage_dated'):'unverified',detail:catalog?catalog.reported+'/9 providers with saved usage reports; not free-route proof.':'Awaiting hosted usage evidence.',action:'network'},
  {id:'gateway',name:'Cloud gateway',group:'developer',state:ledger?.contact==='fresh'?'contact_observed':'unverified',detail:'Private hosted contact is not a successful inference receipt.',action:'gateway'},
  {id:'git',name:'Repository diagnostics',group:'developer',state:source?'source_verified':'unverified',detail:'Inspect verified revision and API capacity.',action:'diagnostics'}
 ];
}
const capabilityLabels={tool_installed:'Open tool',usage_reported:'Report available',usage_dated:'Dated report',owner_gate:'Owner approval required',ledger_observed:'Ledger available',source_verified:'Source verified',contact_observed:'Hosted contact',unverified:'Not verified'};


const activityId=/^[a-z0-9][a-z0-9-]{0,149}$/;
const activityHash=/^[a-f0-9]{64}$/;
const observedTime=(v,now)=>Number.isSafeInteger(v)&&v>0&&v<=now+5000;
const activityStates=new Set(['queued','running','uncertain','failed','needs_review']);
// Keep technical and supervisor evidence out of owner Files, without erasing it.
export function ownerTechnicalRecord(r){
 return !!r&&(/^(?:wr-|gc-(?:patch-src-|native-src-|native-terminal-|agent-code-tool(?:-|$)|rec-))/.test(r.id||'')||
  r.kind==='code_review'||r.kind==='patch'||r.error_code==='native_tool_call_recorded'||r.toolStage===true);
}
function ownerResultLabel(r){
 if(r.category==='review')return 'Internal quality check pending';
 if(r.label==='Owner rejected')return 'Not accepted';
 if(r.label==='Owner accepted')return 'Accepted result';
 if(r.label==='Saved draft')return 'Saved result · not yet confirmed finished';
 return r.label;
}
function ownerTimelineRow(r){
 const technical=ownerTechnicalRecord(r);
 return {...r,label:technical&&r.category==='review'?'Internal quality check pending':ownerResultLabel(r),ownerTechnical:technical};
}
const exactHostedProviders=new Set(['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface','bazaarlink','kilo','requesty','clodfree','orcafree']);

// model. Its underlying hosted receipt table enforces cost_usd = 0; a provider
// catalog or mere worker heartbeat cannot qualify.
export function verifiedHostedWorkforceReceipt(row,now=Date.now()){
 return !!row&&row.state==='needs_review'&&row.transport==='hosted_omniroute'&&
  typeof row.id==='string'&&activityId.test(row.id)&&exactHostedProviders.has(row.provider)&&
  typeof row.actual_model==='string'&&/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(row.actual_model)&&
  row.requested_model===row.provider+'/'+row.actual_model&&row.requested_model.length<=200&&
  typeof row.output_sha256==='string'&&activityHash.test(row.output_sha256)&&
  numeric(row.tokens_input)&&row.tokens_input>0&&numeric(row.tokens_output)&&row.tokens_output>0&&
  observedTime(row.created_at,now)&&observedTime(row.started_at,now)&&observedTime(row.finished_at,now)&&
  row.created_at<=row.started_at&&row.started_at<=row.finished_at;
}
function nativeToolStage(x){return x?.state==='needs_review'&&x.error_code==='native_tool_call_recorded'&&activityHash.test(x.output_sha256||'')&&(x.id==='gc-agent-code-tool-v1'||/^gc-native-src-[a-f0-9]{40}$/.test(x.id)||/^gc-native-(?:terminal|python)-[a-f0-9]{32}$/.test(x.id));}
export function workforceTimeline(doc,now=Date.now()){
 if(!workforceEvidence(doc,now)||!observedTime(doc.admission.observed_at,now)||!Array.isArray(doc.items)||doc.items.length>50)return null;
 const seen=new Set(),rows=[],linkedWalter=new Set();let hostedCount=0,hostedApplied=0;
 for(const x of doc.items){
  if(!x||typeof x.id!=='string'||!activityId.test(x.id)||seen.has(x.id)||typeof x.title!=='string'||!x.title.trim()||x.title.length>180||
   typeof x.employee!=='string'||!x.employee.trim()||x.employee.length>50||!activityStates.has(x.state)||
   !['not_recorded','passed','failed'].includes(x.human_review)||!observedTime(x.created_at,now)||
   ['started_at','finished_at','reviewed_at'].some(k=>x[k]!=null&&!observedTime(x[k],now)))return null;
  if(['started_at','finished_at','reviewed_at'].some(k=>x[k]!=null&&x[k]<x.created_at))return null;
  if(x.started_at!=null&&x.finished_at!=null&&x.finished_at<x.started_at)return null;
  if(x.reviewed_at!=null&&x.finished_at!=null&&x.reviewed_at<x.finished_at)return null;
  seen.add(x.id);
  const saved=x.state==='needs_review'&&typeof x.output_sha256==='string'&&activityHash.test(x.output_sha256);
  const sourceApplied=saved&&/^[a-f0-9]{40}$/.test(x.applied_commit||'')&&observedTime(x.applied_at,now)&&
   observedTime(x.finished_at,now)&&x.applied_at>=x.finished_at;
  const sourceSuperseded=saved&&['independent_header_repair','independent_functional_repair'].includes(x.superseded_reason)&&/^[a-f0-9]{40}$/.test(x.superseded_commit||'')&&observedTime(x.superseded_at,now)&&
   observedTime(x.finished_at,now)&&x.superseded_at>=x.finished_at;
  const verifiedHosted=verifiedHostedWorkforceReceipt(x,now),toolStage=verifiedHosted&&nativeToolStage(x);
  if(verifiedHosted){hostedCount++;if(sourceApplied)hostedApplied++;}
  // Completed Walter jobs are deliberately omitted from the bounded ledger,
  // but the exact linked review and positive token receipt remain on each author.
  if(verifiedHosted&&x.employee!=='Walter'&&x.walter_id==='wr-'+x.id&&activityId.test(x.walter_id)&&
   x.walter_state==='needs_review'&&['walter_accepted','walter_escalated'].includes(x.walter_verdict)&&
   typeof x.walter_model==='string'&&/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(x.walter_model)&&
   numeric(x.walter_input)&&x.walter_input>0&&numeric(x.walter_output)&&x.walter_output>0)linkedWalter.add(x.walter_id);
  const functionalRejected=verifiedHosted&&saved&&['unsupported_proposal','unsafe_metadata'].includes(x.functional_rejection)&&observedTime(x.functional_rejected_at,now)&&x.functional_rejected_at>=x.finished_at&&!sourceApplied&&!sourceSuperseded;
  const correction=functionalRejected&&/^gc-patch-src-[a-f0-9]{40}$/.test(x.functional_corrective_job_id||'')?x.functional_corrective_job_id:null;
  const nativeResolved=verifiedHosted&&saved&&['proposal_invalid','review_preflight_failed','review_attempt_failed','independent_review_escalated','protected_ci_failed','closed_unmerged'].includes(x.native_source_resolution)&&observedTime(x.native_source_resolved_at,now)&&x.native_source_resolved_at>=x.finished_at&&!sourceApplied&&!sourceSuperseded;
  const sourceWrite=saved&&verifiedHosted&&!sourceApplied&&!sourceSuperseded&&!functionalRejected&&!nativeResolved?sourceWriteEvidence(x,now):null;
  const disposition=/^(?:archived_plan|walter_pending|walter_accepted|walter_escalated|quality_gate_rejected)$/.test(x.supervisor_disposition||'')?x.supervisor_disposition:null;
  const needsDecision=saved&&!disposition&&!toolStage&&!sourceApplied&&!sourceSuperseded&&!functionalRejected&&!nativeResolved&&!sourceWrite&&x.human_review==='not_recorded'&&x.walter_verdict!=='walter_accepted'&&!['queued','running'].includes(x.walter_state);
  const ownerVerdict=saved&&observedTime(x.reviewed_at,now)&&['passed','failed'].includes(x.human_review);
  const unavailable=x.state==='uncertain'||['owner_closed_unknown_result','walter_closed_unknown_result'].includes(x.error_code);
  let category='problem',label='Not completed';
  if(unavailable)label=x.state==='uncertain'?'Outcome unknown':'Closed · outcome unknown';
  else if(x.state==='queued'){category='active';label='Queued';}
  else if(x.state==='running'){category='active';label='In progress';}
  else if(sourceApplied){category='result';label='Applied on main';}
  else if(sourceSuperseded){category='result';label='Independent fix · model output not applied';}
  else if(functionalRejected){category='problem';label=correction?'Source proposal rejected · correction queued':'Source proposal rejected · no release';}
  else if(nativeResolved){category='problem';label='Source not applied · worker can continue';}
  else if(sourceWrite){category=['failed','uncertain'].includes(sourceWrite.state)?'problem':sourceWrite.state==='opened'?'result':'active';label=sourceWrite.label;}
  else if(saved&&disposition){category='result';label={archived_plan:'Historical plan · no decision',walter_pending:'With Walter',walter_accepted:'Walter accepted',walter_escalated:'Walter requires correction',quality_gate_rejected:'Quality check requires correction'}[disposition];}
  else if(toolStage){category='result';label='Native tool stage · no owner decision';}
  else if(needsDecision){category='review';label='Needs your decision';}
  else if(saved&&ownerVerdict){category='result';label=x.human_review==='passed'?'Owner accepted':'Owner rejected';}
  else if(saved&&x.walter_verdict==='walter_accepted'){category='result';label='Walter reviewed';}
  else if(saved&&['queued','running'].includes(x.walter_state)){category='active';label='Walter review pending';}
  else if(saved){category='result';label='Saved draft';}
  else if(x.state==='needs_review')label='Result receipt unavailable';
  else if(x.error_code==='owner_cancelled_before_claim')label='Cancelled by owner';
  else if(x.error_code==='chat_rate_limited')label='Rate limited'+(numeric(x.hosted_429_receipts)&&x.hosted_429_receipts>0?' · '+x.hosted_429_receipts+' recorded refusal'+(x.hosted_429_receipts===1?'':'s'):'');
  else if(x.error_code==='discovery_no_longer_actionable'&&x.started_at==null)label='Skipped · outdated before inference';
  const usage=saved&&typeof x.actual_model==='string'&&x.actual_model.length<=200&&typeof x.provider==='string'&&x.provider.length<=60&&
   numeric(x.tokens_input)&&x.tokens_input>0&&numeric(x.tokens_output)&&x.tokens_output>0?
   {model:x.actual_model,provider:x.provider,input:x.tokens_input,output:x.tokens_output}:null;
  rows.push({id:x.id,title:x.title,employee:x.employee,...(typeof x.kind==='string'?{kind:x.kind}:{}),category,label,supervised:!!disposition&&disposition!=='archived_plan',saved:saved&&!toolStage,usage,verifiedHosted,...(toolStage?{toolStage:true}:{}),...(functionalRejected?{functionalRejected:true,correction}:{}),digest:saved&&!toolStage?x.output_sha256:null,queueCancellable:x.state==='queued'&&x.owner_queue_cancel_ready===1,
   at:Math.max(x.created_at,x.started_at||0,x.finished_at||0,x.reviewed_at||0)});
 }
 const supervisor=doc.supervisor?.source==='walter_internal_supervisor'&&['accepted','needs_revision','reviewing','unconfirmed'].every(k=>numeric(doc.supervisor[k]))?doc.supervisor:null;
 return {supervisor,observedAt:doc.admission.observed_at,hostedOutputs:{count:hostedCount,applied:hostedApplied,visibleJobs:rows.length},linkedWalterChecks:linkedWalter.size,truncated:doc.status_items_truncated===true,rows:rows.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id))};
}

// Validate authenticated index and exact immutable file paths.
export function artifactPage(data,query,now=Date.now(),view=null){
 if(data?.source!=='private_d1_artifact_index'||data.query!==query||view!==null&&data.view!==view||!observedTime(data.observed_at,now)||
   now-data.observed_at>120000||!Array.isArray(data.items)||data.items.length>24)return null;
 const seen=new Set(),files=[];
 for(const x of data.items){
  if(!x||typeof x.id!=='string'||!activityId.test(x.id)||seen.has(x.id)||typeof x.output_sha256!=='string'||!activityHash.test(x.output_sha256)||
    typeof x.title!=='string'||!x.title.trim()||x.title.length>180||typeof x.employee!=='string'||!x.employee.trim()||x.employee.length>50||
    !observedTime(x.finished_at,now)||x.finished_at>data.observed_at||!numeric(x.bytes)||x.bytes<1||x.bytes>(x.artifact_type==='blender_archive'?2097152:x.artifact_type==='terminal_archive'?131072:x.artifact_type==='portfolio_html'?6291456:x.artifact_type==='audio_wav'?1152044:x.artifact_type==='voice_wav'?576044:x.artifact_type==='media_mp4'?1572864:120000)||
    !['not_recorded','passed','failed'].includes(x.human_review))return null;
  seen.add(x.id);
  const terminal=['blender_archive','terminal_archive'].includes(x.artifact_type),recovered=['recovered_csv','recovered_html'].includes(x.artifact_type),edition=x.artifact_type==='portfolio_html',audio=['audio_wav','voice_wav'].includes(x.artifact_type),voice=x.artifact_type==='voice_wav',media=x.artifact_type==='media_mp4',python=x.artifact_type!==undefined&&!terminal&&!recovered&&!edition&&!audio&&!media;
  const portfolio=x.portfolio_preview!==undefined;
  if(x.review_state!==undefined&&x.review_state!=='accepted'||view==='ready'&&!terminal&&!recovered&&!python&&!portfolio&&!audio&&!media&&x.human_review!=='passed'&&x.review_state!=='accepted')return null;
  if(edition&&(x.bytes<1000||!portfolio)||portfolio&&(terminal||python||recovered||audio||!(edition?/^motion-edition-[a-f0-9]{32}$/.test(x.id):x.id==='gc-objective-2e6f5d222b6f0a7eb91a7dbb5f8b2a96d81c54d9')||x.portfolio_preview!=='/api/hud/projects/website-preview/a8c81b20-2dd6-4cf6-a839-881339d22901/'+x.id+'/'+x.output_sha256))return null;
  if(media&&(!/^[a-f0-9]{32}$/.test(x.id)||x.bytes<4096||!['Original product animation with soundtrack','Original ROVOR studio motion ident','Revised ROVOR studio motion ident','ROVOR Digital connected presence commercial'].includes(x.title)))return null;
  if(terminal&&(!/^[a-f0-9]{32}$/.test(x.id)||x.bytes<22))return null;
  if(recovered&&(!/^[a-f0-9]{32}$/.test(x.id)||x.bytes>22000))return null;
  if(audio&&(!/^[a-f0-9]{32}$/.test(x.id)||(voice?x.bytes<4844||x.bytes>576044:!(x.title==='Original background music'?[384044,768044,1152044].includes(x.bytes):x.title==='Original soundtrack for Blender product motion'&&x.bytes===441044))))return null;
  if(python&&(!['csv','html','svg'].includes(x.artifact_type)||!/^gc-native-python-[a-f0-9]{32}$/.test(x.id)||x.bytes>22000))return null;
  files.push({id:x.id,title:x.title,employee:x.employee,...(typeof x.kind==='string'?{kind:x.kind}:{}),at:x.finished_at,bytes:x.bytes,digest:x.output_sha256,
   status:media?'Verified MP4 with original audio':voice?'Verified local narration':audio?'Verified original audio':recovered?(x.review_state==='accepted'?'Independently reviewed':x.artifact_type==='recovered_html'?'Editable delivery page':'Validated recovered CSV'):portfolio?(edition?'Verified motion portfolio':'Verified portfolio preview'):terminal?(x.artifact_type==='blender_archive'?'Verified creative archive':'Verified project archive'):python?'Verified editable file':x.human_review==='passed'?'Owner accepted':x.review_state==='accepted'?'Independently reviewed':x.human_review==='failed'?'Owner rejected':'Saved draft',
   href:media?'/api/hud/tools/media-file/'+x.id+'/'+x.output_sha256:audio?'/api/hud/tools/'+(voice?'voice':'original-audio')+'-file/'+x.id+'/'+x.output_sha256:recovered?'/api/hud/tools/recovered-file/'+x.id+'/'+x.output_sha256:portfolio?x.portfolio_preview+'?download=1':terminal?'/api/hud/tools/terminal-package/'+x.id+'/'+x.output_sha256:python?'/api/hud/tools/python-file/'+x.id.slice(17)+'/'+x.output_sha256:'/api/hud/workforce/artifact/'+x.id+'/'+x.output_sha256,...(media?{media:true,previewHref:'/api/hud/tools/media-preview/'+x.id+'/'+x.output_sha256}:audio?{audio:true,previewHref:'/api/hud/tools/'+(voice?'voice':'original-audio')+'-preview/'+x.id+'/'+x.output_sha256}:recovered&&x.artifact_type==='recovered_html'?{previewHref:'/api/hud/tools/recovered-preview/'+x.id+'/'+x.output_sha256}:portfolio?{portfolio:true,edition,previewHref:x.portfolio_preview}:terminal?{terminal:true,previewHref:'/api/hud/tools/terminal-preview/'+x.id+'/'+x.output_sha256}:python?{python:true,...(x.artifact_type==='svg'?{image:true}:{}),...(x.artifact_type==='html'?{previewHref:'/api/hud/tools/python-preview/'+x.id.slice(17)+'/'+x.output_sha256}:{})}:{})});
 }
 const last=files.at(-1),next=data.next;
 if(next!==null&&(!last||files.length!==24||next?.before_at!==last.at||next?.before_id!==last.id))return null;
 return {observedAt:data.observed_at,files,next};
}
// Existing role roster; roles are not separate live-process claims.
export const workforceRoles=Object.freeze([
 ['Walter','Supervisor'],['Mike','Systems engineering'],['Jane','Video editing'],
 ['Jesse','Moho 2D'],['Gale','Blender 3D'],['Gus','Business operations'],
 ['Saul','Marketing'],['Hank','Quality assurance']
].map(([name,role])=>Object.freeze({name,role})));
export function roleWorkSummary(model,name){
 if(!model)return 'Recent activity unavailable';
 const jobs=model.rows.filter(x=>x.employee===name);
 const active=jobs.filter(x=>x.category==='active').length,review=jobs.filter(x=>x.category==='review').length;
 if(active)return active+' active or queued';
 if(review)return review+' in internal checks';
 if(name==='Walter'&&numeric(model.linkedWalterChecks)&&model.linkedWalterChecks>0)return model.linkedWalterChecks+' check'+(model.linkedWalterChecks===1?'':'s')+' linked to visible work';
 if(!jobs.length)return name==='Walter'?'No checks shown in this view':model.truncated?'Not shown in current activity':'No recent work recorded';
 return ownerJobState(ownerResultLabel(jobs[0]));
}
const navItems=[
 ['overview','Overview','M3 10 12 3l9 7v10h-6v-6H9v6H3z','Workspace'],
 ['ai','AI','M12 2 14.5 9.5 22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z','Workspace'],
 ['projects','Projects','M3 7h7l2 3h9v10H3z','Workspace'],
 ['work','Workforce','M4 7h16v13H4zM8 7V4h8v3M9 12l2 2 4-4','Workspace'],
 ['files','Files','M3 5h7l2 3h9v12H3z','Workspace'],
 ['activity','Activity','M3 12h4l3-7 4 14 3-7h4','Workspace'],
 ['creative','Creative Studio','M3 5h18v14H3zm0 10 5-5 4 4 3-3 6 6','Tools'],
 ['website','Web Studio','M3 4h18v16H3zM3 8h18m-10 4-3 3 3 3m2-6 3 3-3 3','Tools'],
 ['google','Google Workspace','M4 4h16v16H4zm0 4 8 5 8-5','Tools'],
 ['network','AI network','M12 5v14M5 12h14M8 8l8 8M16 8l-8 8','Infrastructure'],
 ['system','System','M4 7h16M4 12h16M4 17h16M8 4v6m7-1v6m-5-1v6','Infrastructure']
];
const dockDefaults=Object.freeze(['ai','projects','files']);
const mobileTabLabels=Object.freeze({overview:'Home',ai:'AI',projects:'Projects',work:'Work',files:'Files',activity:'Activity',creative:'Studio',website:'Web',google:'Google',network:'Models',system:'More'});
export function workspaceDockPreference(value){
 const selectable=new Set(navItems.filter(x=>x[0]!=='overview'&&x[0]!=='system').map(x=>x[0]));
 return Array.isArray(value)&&value.length===3&&value.every(x=>selectable.has(x))&&new Set(value).size===3?value.slice():dockDefaults.slice();
}
 // conversation, model, task ID, search query or credential.
export function workspaceViewFromHash(hash){
 const match=typeof hash==='string'&&/^#workspace=([a-z]+)$/.exec(hash);
 return match&&navItems.some(x=>x[0]===match[1])?match[1]:'overview';
}
function make(doc,tag,cls='',text=''){
 const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;
}
function icon(doc,path){
 const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const p=doc.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);return svg;
}
function linked(doc,label,href,cls='rw-button'){
 const a=make(doc,'a',cls,label);a.href=href;return a;
}
function button(doc,label,fn,cls='rw-button'){
 const b=make(doc,'button',cls,label);b.type='button';b.addEventListener('click',fn);return b;
}
function group(doc,kicker,title,description){
 const section=make(doc,'section','rw-card');section.append(make(doc,'p','rw-kicker',kicker),make(doc,'h2','',title));
 if(description)section.append(make(doc,'p','rw-muted',description));return section;
}
function metric(doc,label){
 const root=make(doc,'div','rw-metric'),value=make(doc,'strong','','—');
 root.append(make(doc,'span','',label),value);return {root,value};
}
function time(value){return new Date(value).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}

/** Only approved host controls can be supplied. Mount does GET readbacks on
 *  visible pages, with one bounded per-source read and no automatic gateway
 *  wake. Destroy cancels polls and pending requests. */
const PROJECT_STAGES={draft:'Draft',active:'Active',quality:'Quality check',review:'Owner feedback',closed:'Closed by owner'};
const PROJECT_PRIORITIES={high:'High',normal:'Normal',low:'Low'};
const projectId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
const projectText=(v,max)=>typeof v==='string'&&v.length<=max;
const projectSummary=r=>r&&projectId(r.id)&&Number.isSafeInteger(r.revision)&&r.revision>0&&
 projectText(r.title,120)&&r.title.trim()&&Object.hasOwn(PROJECT_STAGES,r.stage)&&Object.hasOwn(PROJECT_PRIORITIES,r.priority)&&Number.isSafeInteger(r.updated_at)&&r.updated_at>0&&Number.isSafeInteger(r.milestones_total)&&r.milestones_total>=0&&r.milestones_total<=8&&Number.isSafeInteger(r.milestones_done)&&r.milestones_done>=0&&r.milestones_done<=r.milestones_total;
export function projectIndex(data,now=Date.now()){
 if(data?.source!=='private_d1_project_library'||!observedTime(data.observed_at,now)||data.capacity!==100||
 !Array.isArray(data.items)||data.items.length>100||data.items.some(x=>!projectSummary(x)||Object.keys(x).sort().join(',')!=='id,milestones_done,milestones_total,priority,revision,stage,title,updated_at'||x.updated_at>data.observed_at)||
 new Set(data.items.map(x=>x.id)).size!==data.items.length)return null;
 return projectProgress(data);
}
function projectDetails(p){
 return projectSummary(p)&&projectText(p.objective,1200)&&p.objective.trim()&&projectText(p.next_action,400)&&
 Array.isArray(p.milestones)&&p.milestones.length<=8&&p.milestones.every(m=>projectText(m?.title,180)&&m.title.trim()&&typeof m.done==='boolean'&&(!Object.hasOwn(m,'due_date')||validMilestoneDate(m.due_date)))&&
 (p.artifact===null||(p.artifact&&typeof p.artifact.id==='string'&&/^[a-z0-9][a-z0-9-]{0,149}$/.test(p.artifact.id)&&typeof p.artifact.sha256==='string'&&/^[a-f0-9]{64}$/.test(p.artifact.sha256)));
}
export function projectAssignments(rows,now=Date.now()){
 if(!Array.isArray(rows)||rows.length>12||new Set(rows.map(x=>x?.id)).size!==rows.length||
 rows.some(x=>!x||typeof x.id!=='string'||!activityId.test(x.id)||!projectText(x.title,180)||!x.title.trim()||
 !projectText(x.employee,50)||!x.employee.trim()||!activityStates.has(x.state)||!['not_recorded','passed','failed'].includes(x.human_review)||
 !observedTime(x.linked_at,now)||(x.error_code!==null&&!projectText(x.error_code,100))||
 (x.output_sha256!==null&&!activityHash.test(x.output_sha256))))return null;
 return rows;
}
const KNOWLEDGE_KINDS={decision:'Decision',requirement:'Requirement',context:'Context',risk:'Risk'};
export function projectKnowledge(rows,now=Date.now()){
 if(!Array.isArray(rows)||rows.length>24||new Set(rows.map(x=>x?.id)).size!==rows.length||
 rows.some(x=>!x||!projectId(x.id)||!Number.isSafeInteger(x.revision)||x.revision<1||
 !Object.hasOwn(KNOWLEDGE_KINDS,x.kind)||!projectText(x.title,100)||!x.title.trim()||
 !projectText(x.body,1200)||!x.body.trim()||!observedTime(x.updated_at,now)))return null;
 return rows;
}
function assignmentStatus(x){
 if(nativeToolStage(x))return 'Native tool stage · no owner decision';
 if(x.error_code==='owner_cancelled_before_claim')return 'Cancelled by owner';
 if(x.native_source_resolution)return 'Not applied';
 return x.state==='failed'?(x.error_code==='chat_rate_limited'?'Provider rate limited':'Not completed'):
 x.state==='uncertain'?'Outcome unknown':x.state==='queued'?'Queued':x.state==='running'?'In progress':
 x.human_review==='passed'?'Accepted result':x.human_review==='failed'?'Not accepted':'Internal quality check pending';
}
const CONCEPT_STATUS={running:'In progress',saved:'Saved',failed:'Failed',uncertain:'Unconfirmed'};
const CONCEPT_ASPECT={square:'Square',landscape:'Landscape',portrait:'Portrait'};
export {conceptExportGeometry};

const ART_GENERATOR='@cf/black-forest-labs/flux-2-klein-4b',ART_REVIEWER='@cf/moondream/moondream3.1-9B-A2B',ART_REVIEWER_ALT='@cf/google/gemma-4-26b-a4b-it',ART_REVIEWER_DECISION='@cf/cloudflare/clef-2';
const ART_STATES={pending:'Vision review pending',running:'Vision review running',shortlisted:'AI shortlisted',rejected:'AI rejected',unconfirmed:'Review unconfirmed'};
const ART_HASH=/^[a-f0-9]{64}$/;
const ART_FEEDBACK={logo_fidelity:'More faithful logo geometry',unwanted_text:'Remove stray lettering',composition:'Cleaner composition',contrast:'Improved contrast',sharpness:'Sharper visual detail'};
const artText=(s,min,max)=>typeof s==='string'&&s.length>=min&&s.length<=max&&s===s.trim()&&!/[\x00-\x1f\x7f]/.test(s);
export function validArtworkProvenance(a){
 if(!a||a.feedback_category!==undefined&&!Object.hasOwn(ART_FEEDBACK,a.feedback_category)||a.generator!==ART_GENERATOR||![ART_REVIEWER,ART_REVIEWER_ALT,ART_REVIEWER_DECISION].includes(a.review_model)||!['image/png','image/jpeg'].includes(a.mime)||
    !/^[a-f0-9]{40}$/.test(a.source_blob||'')||!ART_HASH.test(a.reference_sha256||'')||!Object.hasOwn(ART_STATES,a.review_state))return false;
 const reviewed=['shortlisted','rejected'].includes(a.review_state);
 if(!reviewed)return a.score===null&&a.recommendation===null&&a.review_sha256===null&&(a.reason===null||artText(a.reason,1,240));
 return Number.isSafeInteger(a.score)&&a.score>=0&&a.score<=100&&
   (a.review_state==='shortlisted')===(a.score>=80)&&ART_HASH.test(a.review_sha256||'')&&
   artText(a.reason,8,400)&&artText(a.recommendation,1,400)&&
   (a.review_state!=='shortlisted'||a.recommendation.length>=4&&/\p{L}/u.test(a.recommendation)&&!/^(?:none|no|n\/?a|not applicable|unknown|nil|null|tbd|not suitable)[.!]?$\s*$/i.test(a.recommendation));
}
export function artworkStatus(a){
 if(!validArtworkProvenance(a))return null;
 return ART_STATES[a.review_state]+(a.score===null?'':' · '+a.score+'/100');
}
function conceptItem(x,now){
 if(!x||!projectId(x.id)||typeof x.prompt!=='string'||x.prompt.length<8||x.prompt.length>480||
  !Object.hasOwn(CONCEPT_ASPECT,x.aspect)||!Object.hasOwn(CONCEPT_STATUS,x.state)||!observedTime(x.started_at,now)||
  (x.finished_at!==null&&(!observedTime(x.finished_at,now)||x.finished_at<x.started_at)))return false;
 if(x.state==='saved')return x.finished_at!==null&&(['MISS','HIT'].includes(x.cache)&&x.artwork===undefined||x.cache===null&&validArtworkProvenance(x.artwork))&&Number.isSafeInteger(x.width)&&x.width>=32&&x.width<=768&&Number.isSafeInteger(x.height)&&x.height>=32&&x.height<=768&&Number.isSafeInteger(x.bytes)&&x.bytes>=32&&x.bytes<=512000&&typeof x.sha256==='string'&&/^[a-f0-9]{64}$/.test(x.sha256);
 return (x.reason===null||typeof x.reason==='string')&&x.sha256===null&&x.bytes===null;
}
export function conceptPage(d,now=Date.now()){
 if(d?.source!=='private_d1_concept_images'||!observedTime(d.observed_at,now)||!Array.isArray(d.items)||d.items.length>24||d.items.some(x=>!conceptItem(x,now))||
  new Set(d.items.map(x=>x.id)).size!==d.items.length||d.saved_limit!==100||d.attempt_limit!==12||
  !Number.isSafeInteger(d.saved_count)||d.saved_count<0||d.saved_count>100||!Number.isSafeInteger(d.attempts_rolling_day)||d.attempts_rolling_day<0||d.attempts_rolling_day>12||
  !Number.isSafeInteger(d.hold_until)||d.hold_until<0||typeof d.stop_open!=='boolean')return null;
 const last=d.items.at(-1);
 if(d.next!==null&&(!last||d.items.length!==24||d.next?.before_at!==last.started_at||d.next?.before_id!==last.id))return null;
 return d;
}
const SEARCH_PROVIDERS=new Set(Object.keys(providerLabels));
export function workspaceSearchIssue(data,query,now=Date.now(),allowLegacy=false){
 if(data?.source!=='private_d1_workspace_search'||data.query!==query)return 'envelope';
 if(!observedTime(data.observed_at,now)||now-data.observed_at>120000)return 'observed_time';
 if(data.model_observed_at!==null&&!observedTime(data.model_observed_at,now))return 'model_time';
 const checks={
  projects:x=>projectId(x?.id)&&projectText(x.title,120)&&x.title.trim()&&Object.hasOwn(PROJECT_STAGES,x.stage)&&observedTime(x.updated_at,now),
  knowledge:x=>x&&Object.keys(x).sort().join(',')==='id,kind,project_id,project_title,title,updated_at'&&
   projectId(x.id)&&projectId(x.project_id)&&Object.hasOwn(KNOWLEDGE_KINDS,x.kind)&&
   projectText(x.title,100)&&x.title.trim()&&projectText(x.project_title,120)&&x.project_title.trim()&&observedTime(x.updated_at,now),
  jobs:x=>x&&typeof x.id==='string'&&activityId.test(x.id)&&projectText(x.title,180)&&x.title.trim()&&projectText(x.employee,50)&&x.employee.trim()&&['queued','running','uncertain','failed','needs_review'].includes(x.state)&&['not_recorded','passed','failed'].includes(x.human_review)&&observedTime(x.at,now)&&((x.file_sha===null&&x.file_bytes===null)||typeof x.file_sha==='string'&&activityHash.test(x.file_sha)&&Number.isSafeInteger(x.file_bytes)&&x.file_bytes>0&&x.file_bytes<=120000),
  documents:x=>validOwnerDocument(x)&&Object.keys(x).sort().join(',')==='bytes,created_at,href,id,name,sha256'&&observedTime(x.created_at,now),
  employees:x=>projectText(x?.name,50)&&x.name.trim()&&numeric(x.recorded_jobs),
  images:x=>conceptItem(x,now)&&x.state==='saved',
  models:x=>x&&SEARCH_PROVIDERS.has(x.provider)&&typeof x.model==='string'&&/^[A-Za-z0-9@._:/+~-]{1,180}$/.test(x.model)&&['catalog','logged'].includes(x.source)&&data.model_observed_at!==null
 };
 for(const [name,check] of Object.entries(checks)){
  if(name==='documents'&&!Object.hasOwn(data,name))continue;
  if(name==='knowledge'&&!Object.hasOwn(data,name)){if(allowLegacy)continue;return 'knowledge_missing';}
  const group=data[name];if(!group||typeof group.more!=='boolean'||!Array.isArray(group.items)||group.items.length>8||
    (group.more&&group.items.length!==8)||group.items.some(x=>!check(x)||Object.hasOwn(x,'output')||Object.hasOwn(x,'content')||(name!=='images'&&Object.hasOwn(x,'prompt'))))return name;
 }
 return null;
}
export function workspaceSearch(data,query,now=Date.now()){
 if(workspaceSearchIssue(data,query,now,true)!==null)return null;
 if(!Object.hasOwn(data,'knowledge'))return {...data,knowledge:{items:[],more:false},knowledge_available:false};
 return {...data,knowledge_available:true};
}

// no inference when opening/previewing the picker.
export {canonicalAssignmentEvidence};

export function recoveredCanonicalAssignments(doc,selected,submittedAt,now=Date.now()){
 const timeline=workforceTimeline(doc,now);
 if(!timeline||!Number.isSafeInteger(submittedAt)||timeline.observedAt<submittedAt-5000||
    now-timeline.observedAt>60000||!Array.isArray(selected)||selected.length<1||selected.length>3||
    new Set(selected.map(x=>x?.job_id)).size!==selected.length)return null;
 const matches=[];
 for(const item of selected){
  if(!item||!/^gc-[a-f0-9]{48}$/.test(item.job_id||'')||!/^[a-f0-9]{40}$/.test(item.source_commit||'')||
     !/^[a-f0-9]{64}$/.test(item.packet_sha256||''))return null;
  const row=doc.items.find(x=>x.id===item.job_id&&x.task_id===item.task_id&&x.employee===item.employee&&
    x.kind===item.kind&&x.title===item.title&&x.source_commit===item.source_commit);
  if(row)matches.push({id:row.id,state:row.state});
 }
 return matches;
}

export {providerCards};
export function mountOperatorWorkspace(host,{readHostedUsage,refreshHostedUsage,readDirectCatalog,readWorkforce,readWorkforceOwner,writeWorkforceControl,readWorkforceDraft,saveWorkforceDecision,readCanonicalAssignments,queueCanonicalAssignment,readChatRoutes,requestChatRoutes,readRouteAdmission,changeProviderPause,readFiles,readArtifact,readOwnerDocuments,readOwnerDocument,changeOwnerDocument,readProjects,saveProject,changeProjectAssignment,changeProjectKnowledge,readProjectReports,changeProjectReport,readConcepts,generateConcept,readArtworkRequest,readConceptImage,readSearch,readToolReports,readToolReport,readWebsite,inspectWebsite,readWebsiteLink,checkWebsiteLink,readDiscovery,auditDiscovery,openAsk,openNative,getEngineering,refreshEngineering,readDeployedSource,readPublicSource,mountChat,unmountChat,stageChatContext,isConversationArchive,restoreConversation,now=()=>Date.now(),
  intervalMs=60000}={}){
 if(!host?.ownerDocument||![readHostedUsage,readWorkforce,openAsk,openNative,getEngineering].every(fn=>typeof fn==='function'))
  throw Error('workspace requires authenticated host adapters');
 const doc=host.ownerDocument,win=doc.defaultView;mountPremiumChatStyle(doc);
 const root=make(doc,'div','rw');root.dataset.rwView='overview';root.classList.add('rd-desktop');
 const sidebar=make(doc,'aside','rw-sidebar'),brand=make(doc,'div','rw-brand');
 brand.append(make(doc,'span','rw-mark'),make(doc,'div','rw-brand-text','ROVOR DIGITAL'));brand.lastChild.append(make(doc,'small','','Business operating system'));
 const nav=make(doc,'nav','rw-nav');nav.setAttribute('aria-label','Workspace navigation');
 const navButtons=new Map(),views=new Map();
 const dockKey='rovor.workspace.dock.v1';let dockPins=workspaceDockPreference(null);
 try{dockPins=workspaceDockPreference(JSON.parse(win.localStorage.getItem(dockKey)));}catch{}
 function paintDock(){
  const dock=['overview',...dockPins,'system'],active=root.dataset.rwView;
  for(const [id,b] of navButtons){
   const index=dock.indexOf(id);b.dataset.dock=index<0?'false':'true';b.style.setProperty('--rw-dock-order',String(index));
   b.classList.toggle('rw-dock-nested',id==='system'&&index>=0&&!dock.includes(active));
  }
 }

 const sidebarFoot=make(doc,'div','rw-sidebar-foot');
 sidebarFoot.append(make(doc,'i','rw-dot'),make(doc,'span','','Private cloud workspace'));
 sidebar.append(brand,nav,sidebarFoot);
 const main=make(doc,'main','rw-main');main.id='rw-main';
 const toolbar=make(doc,'header','rw-toolbar'),breadcrumb=make(doc,'div','rw-breadcrumb'),place=make(doc,'strong','','Overview');breadcrumb.append(place);
 const ask=button(doc,'Ask ROVOR',()=>mountChat?navigate('ai'):openAsk(),'rw-ask');ask.prepend(icon(doc,'M12 2 14.5 9.5 22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z'));
 const statusWrap=make(doc,'div','rw-toolbar-status'),status=make(doc,'span','','Usage reports loading');status.setAttribute('role','status');
 const reviewBadge=linked(doc,'Workforce / STOP','/#workspace=work','rw-review-mini');statusWrap.append(status,reviewBadge);
 const appFinder=button(doc,'Apps',()=>navigate('system'),'rw-app-finder');appFinder.prepend(icon(doc,'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'));
 const findButton=button(doc,'Find',()=>openSearch(),'rw-find');findButton.setAttribute('aria-label','Find in ROVOR');findButton.prepend(icon(doc,'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 6 6'));findButton.append(make(doc,'kbd','rw-find-shortcut','⌘K'));const homeMark=button(doc,'',()=>navigate('overview'),'rw-home-mark');homeMark.setAttribute('aria-label','ROVOR Digital home');homeMark.append(make(doc,'span','rw-mark'));toolbar.append(homeMark,breadcrumb,statusWrap,appFinder,findButton,ask);main.append(toolbar);
 const content=make(doc,'div','rw-content');
 const titles={overview:['Command Center',''],
  ai:['Ask ROVOR',''],
  projects:['Projects','Plan the work, track milestones and connect saved deliverables.'],
  files:['Files','Saved work, videos and private documents.'],
  creative:['Creative Studio','Image, audio, video and rendering tools.'],
  website:['Web Studio','Repository changes and website delivery.'],
  google:['Google Workspace','Company mail, documents, calendar and storage.'],
  network:['Connection Center','Manage existing hosted OmniRoute connections, browse model catalogs, and inspect recorded usage.'],
  work:['Workforce','Review actual private job state. Repository claims are separate.'],
  activity:['Activity','Read the source-verified changes and recorded workforce outputs.'],
  system:['System','Manage business integrations and inspect developer resources separately.']};
 const hero=make(doc,'header','rw-heading'),h1=make(doc,'h1','','Command Center'),sub=make(doc,'p','rw-muted',titles.overview[1]);
 hero.append(make(doc,'p','rw-kicker','ROVOR DIGITAL'),h1,sub);content.append(hero);
 let lastGroup='';
 for(const [id,label,path,category] of navItems){
  if(category!==lastGroup){nav.append(make(doc,'p','rw-nav-group',category));lastGroup=category;}
  const b=button(doc,label,()=>{if(id==='files'&&/^gc-native-python-[a-f0-9]{32}$/.test(fileSearch.value)){fileSearch.value='';setFileView('ready',false);}navigate(id);},'rw-nav-button');b.dataset.nav=id;b.setAttribute('aria-label',label);
  b.replaceChildren(icon(doc,path),make(doc,'span','rw-nav-desktop-label',label),make(doc,'span','rw-nav-mobile-label',mobileTabLabels[id]));nav.append(b);navButtons.set(id,b);
  const view=make(doc,'section','rw-view');view.dataset.viewSection=id;view.hidden=id!=='overview';views.set(id,view);content.append(view);
 }
 main.append(content);root.append(sidebar,main);host.replaceChildren(root);paintDock();
 let controlsOwner=false,ownerSessionKnown=false,ownerAccessConfigured=false,controlBusy=false,controlArmed=false,controlNote='',controlConfirmed=null,controlEpoch=0,controlCtl=null;
 const controlSurfaces=[];
 const accessState=make(doc,'span','rw-source','Checking access…');
 const customize=button(doc,'Customize HUD',()=>{navigate('system');appearance.open=true;appearance.scrollIntoView({block:'start'});appearanceSummary.focus({preventScroll:true});});
 const accessRow=make(doc,'div','rw-actions rw-home-access'),signInAgain=linked(doc,'Sign in with your existing access key','/login');signInAgain.hidden=true;
 accessRow.append(accessState,signInAgain,customize);views.get('overview').append(accessRow);


 function followInWorkspace(link,action){
  link.addEventListener('click',event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
   if(action()===true)event.preventDefault();
  });return link;
 }
 function openWorkforceInbox(category='summary'){
  if(typeof readWorkforceDraft!=='function')return false;
  filter.value=category;navigate('activity');updateTimeline();filter.focus({preventScroll:true});return true;
 }
 function followPriority(){
  const action=ownerWorkforceNext(latestLedger).action;
  if(action==='Open files'){navigate('files');return true;}
  if(action==='Open workforce'){navigate('work');return true;}
  if(action==='Inspect job status'||action==='Inspect queue')return openWorkforceInbox('active');
  if(action==='Open Ask ROVOR'){navigate('ai');return true;}
  return false;
 }
 function addWorkforceControls(){
  const box=make(doc,'div','rw-workforce-controls'),row=make(doc,'div','rw-workforce-action-row');
  const start=button(doc,'Start workforce',()=>void changeWorkforce('start'),'rw-button rw-start-workforce');
  const stop=button(doc,'STOP workforce',()=>void changeWorkforce('stop'),'rw-button rw-stop-workforce');
  const cancel=button(doc,'Cancel',()=>{controlArmed=false;controlNote='';paintControls();});
  const note=make(doc,'small','rw-control-note');note.setAttribute('role','status');
  start.disabled=true;stop.disabled=true;cancel.hidden=true;row.append(start,stop,cancel,button(doc,'Refresh status',()=>void refresh(),'rw-button'));box.append(row,note);
  box.hidden=typeof writeWorkforceControl!=='function'||typeof readWorkforceOwner!=='function';
  controlSurfaces.push({box,start,stop,cancel,note});return box;
 }
 function canStartWorkforce(){
  return latestLedger?.enabled===false&&Math.abs(now()-latestLedger.observedAt)<=300000&&latestLedger.readiness&&
   ['prior_owner_pass','standing_inactive','queue_clear','attempt_slot_available','review_slot_available'].every(k=>latestLedger.readiness[k]===true);
 }
 function paintControls(){
  accessState.textContent=ledgerAuthLost?'Private access expired · sign in again':'Signed in';signInAgain.hidden=!ledgerAuthLost;
  
  gatewaySettingsLink.hidden=!controlsOwner;
  const canStart=canStartWorkforce();
  if(!canStart&&controlArmed){controlArmed=false;controlNote='';}
  for(const {start,stop,cancel,note} of controlSurfaces){
   start.hidden=latestLedger?.enabled===true;start.disabled=controlBusy||!canStart;
   stop.hidden=latestLedger?.enabled===false;stop.disabled=controlBusy||latestLedger?.enabled!==true;
   start.textContent=controlArmed?'Confirm continuous operation':'Start workforce';cancel.hidden=!controlArmed;cancel.disabled=controlBusy;
   note.textContent=controlNote||(latestLedger?
    latestLedger?.enabled===true?'STOP prevents new claims; requests already submitted may finish.':
    canStart?'Ready for free-only operation until STOP.':
    'Start requires verified readiness and free-route checks.':
    ledgerAuthLost?'Your access expired. Sign in with the existing access key.':'Workforce status unavailable. Refresh to confirm current controls.');
  }
 }
 async function changeWorkforce(action){
  if(controlBusy||typeof writeWorkforceControl!=='function')return;
  if(action==='start'){
   if(!canStartWorkforce())return;
   if(!controlArmed){controlArmed=true;controlNote='Authorize continuous $0-only work until STOP?';paintControls();return;}
  }else if(action!=='stop'||latestLedger?.enabled!==true)return;
  controlBusy=true;controlArmed=false;controlConfirmed=null;controlEpoch++;controlNote='Saving private control…';paintControls();
  controlCtl=new AbortController();const signal=controlCtl.signal,timer=win.setTimeout(()=>controlCtl?.abort(),12000);
  try{
   const saved=await writeWorkforceControl(action==='start'?{action,confirm:'authorize_continuous_until_stop'}:{action},signal);
   const check=await readWorkforce(signal);
   if(destroyed)return;
   if(!confirmedWorkforceControl(action,saved,check,now())||(action==='start'&&(saved.continuous_until_stop!==true||check.standing_plan?.continuous_until_stop!==true)))throw Error('readback_mismatch');
   controlConfirmed=action==='start';controlNote=action==='stop'?'STOP confirmed · no new job claims.':'Continuous operation authorized until STOP.';
   updateLedger(workforceEvidence(check,now()));renderRuntime(runtimeEvidence(check,now()));updateTimeline(workforceTimeline(check,now()));
  }catch(error){
   if(!destroyed){
    controlNote='Control not confirmed. Refresh current state before trying again.';updateLedger(null);}
  }finally{win.clearTimeout(timer);controlCtl=null;controlBusy=false;if(!destroyed){paintControls();void refresh();}}
 }
 // Stage the task prefix only in an empty chat draft.


 function openTaskComposer(role=''){
  if(!mountChat){openAsk();return true;}
  navigate('ai');
  const input=aiMount.querySelector('#rvc form textarea');
  if(!input){openAsk();return true;}
  if(!input.disabled&&!input.value.trim()){
   input.value=workforceRoles.some(person=>person.name===role)?'Have '+role+' ':'Task: ';
   input.dispatchEvent(new win.Event('input',{bubbles:true}));
  }
  if(!input.disabled)input.focus({preventScroll:true});
  return true;
 }
 const overview=views.get('overview');
 const command=group(doc,'QUICK ACTIONS','Run your business','');
 command.classList.add('rw-command');const askMain=button(doc,'Ask ROVOR',()=>mountChat?navigate('ai'):openAsk(),'rw-button rw-primary');
 const commandActions=make(doc,'div','rw-actions');const quickItems=[
  [askMain,'M12 2 14.5 9.5 22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z','Open model conversations'],
  [button(doc,'Describe work',()=>openTaskComposer()),'M12 4v16M4 12h16','Give the workforce a task in chat'],
  [button(doc,'View results',()=>navigate('files')),'M4 7h16v13H4zM8 7V4h8v3M9 12l2 2 4-4','Open finished deliverables'],
  [button(doc,'AI providers',()=>navigate('network')),'M12 5v14M5 12h14M8 8l8 8M16 8l-8 8','Browse models and usage'],
  [button(doc,'Projects',()=>navigate('projects')),'M4 4h16v16H4zM8 8h8M8 12h8M8 16h5','Open saved projects'],
  [button(doc,'Files',()=>navigate('files')),'M3 5h7l2 3h9v12H3z','Find saved deliverables'],
  ...(mountChat?[[button(doc,'Edit HUD',()=>openHudEditor()),'M4 17v3h3L20 7l-3-3L4 17zM14 7l3 3','Request a live design change']]:[])
 ];
 for(const [action,path,label] of quickItems){action.classList.add('rw-quick');const name=make(doc,'strong','',action.textContent);action.replaceChildren(icon(doc,path),name,make(doc,'small','',label));commandActions.append(action);}
 // Reuse the live chat and draft.

 const stage=make(doc,'section','rd-stage');
 stage.setAttribute('aria-label','Ask ROVOR and live work');
 const wordmark=make(doc,'div','rd-wordmark','ROVOR');
 wordmark.append(make(doc,'span','','DIGITAL'));
 const homeLaunch=make(doc,'div','rd-launch');
 const homePrompt=make(doc,'span','rd-question','What’s next?');
 askMain.classList.add('rd-ask');
 askMain.append(icon(doc,'M4 12h16m-7-7 7 7-7 7'));
 askMain.addEventListener('click',()=>{if(current==='ai')aiMount.querySelector('#rvc form textarea')?.focus({preventScroll:true});});
 homeLaunch.append(wordmark,homePrompt,askMain);
 const pulse=make(doc,'div','rd-pulse');
 const counters=['Queued','In flight','Recent outputs'].map((label,i)=>{
  const b=button(doc,'',()=>i===2?navigate('files'):navigate('work'),'rd-counter');
  const value=make(doc,'strong','','—'),caption=make(doc,'span','',label);
  b.append(value,caption);pulse.append(b);return {value,caption};
 });
 stage.append(homeLaunch,pulse);overview.prepend(stage);
 command.querySelector('h2').textContent='Shortcuts';
 commandActions.prepend(quickItems[4][0],quickItems[5][0],quickItems[2][0]);
 command.append(commandActions);
 const attention=group(doc,'WORKFORCE','Checking workforce');attention.classList.add('rw-attention');
 const overviewTitle=attention.querySelector('h2'),overviewDetail=make(doc,'p','rw-muted'),overviewLedger=make(doc,'div','rw-ledger');
 const overviewReview=followInWorkspace(linked(doc,'Open workforce →','/#workspace=work','rw-button rw-primary'),followPriority);
 const globe=make(doc,'div','rw-orbit');globe.setAttribute('aria-hidden','true');globe.append(make(doc,'div','rw-earth'));attention.append(globe);
 const actionPanel=make(doc,'div','rw-priority'),head=make(doc,'div','rw-priority-copy');
 const statusPill=make(doc,'span','rw-priority-status','Checking status');statusPill.setAttribute('role','status');
 head.append(attention.querySelector('.rw-kicker'),statusPill,overviewTitle,overviewDetail,overviewReview,linked(doc,'Worker details →','/#workspace=work','rw-button rw-alternative'));
 const evidence=make(doc,'details','rd-evidence');
 evidence.append(make(doc,'summary','','Worker details'),overviewLedger,head.querySelector('.rw-alternative'));
 actionPanel.append(head,evidence);attention.append(actionPanel);
 const homeControls=addWorkforceControls();homeControls.classList.add('rw-home-controls');homeControls.setAttribute('role','group');homeControls.setAttribute('aria-label','Workforce controls');overview.append(homeControls,command,attention);
 const readout=make(doc,'section','rw-readout');readout.setAttribute('aria-label','At a glance');
 const readContact=metric(doc,'Cloud worker'),readAI=metric(doc,'Ask ROVOR chat models'),readSuccess=metric(doc,'Hosted employee outputs');
 const readContactSub=make(doc,'small','rw-readout-note','Checking…'),readAISub=make(doc,'small','rw-readout-note','Checking…'),readSuccessSub=make(doc,'small','rw-readout-note','Checking…');
 readContact.root.append(readContactSub);readAI.root.append(readAISub);readSuccess.root.append(readSuccessSub);
 let homeRouteLastDemandAt=null;
 const homeModels=mountHomeRouteReadiness({doc,win,now,active:()=>!destroyed&&current==='overview',ledger:()=>latestLedger,
  readRoutes:readChatRoutes,requestRoutes:requestChatRoutes,parseRoutes:hostedRouteEvidence,value:readAI.value,note:readAISub,onDemand:at=>{homeRouteLastDemandAt=at;}});
 readout.append(readContact.root,readAI.root,readSuccess.root);overview.append(readout);
 const usageCard=group(doc,'HOSTED USAGE','Model activity','Connection checks excluded. Retained calls are not remaining free quota or confirmed job execution.');
 const totals=make(doc,'div','rw-metrics'),calls=metric(doc,'Logged calls'),ok=metric(doc,'Logged successes'),coverage=metric(doc,'Reported providers');
 totals.append(calls.root,ok.root,coverage.root);usageCard.append(totals);
 const usageMeta=make(doc,'p','rw-source','No saved cloud reading yet.');
 const usageActions=make(doc,'div','rw-actions');
 usageActions.append(button(doc,'Inspect AI network →',()=>navigate('network')),linked(doc,'Cloud usage & refresh','/usage?view=cloud'));
 usageCard.append(usageMeta,usageActions);
 const engineering=group(doc,'ENGINEERING','Project queue','GitHub work records do not attest that an AI employee is running.');
 const engineeringRows=make(doc,'div','rw-metrics'),engKeys=[['ready','Ready'],['active','Claimed'],['blocked','Blocked'],['done','Done']];
 const engMetrics=engKeys.map(([key,label])=>[key,metric(doc,label)]);
 for(const [,m] of engMetrics)engineeringRows.append(m.root);
 engineering.append(engineeringRows,button(doc,'Open engineering tasks →',()=>openNative('tasks')));
 const network=views.get('network'),allowancePanel=group(doc,'ACCOUNT CAPACITY','Verified usage','Only recent and consistent provider-reported allowances. No estimates or blank gauges.'),
 allowanceRows=make(doc,'div','rw-measured-list'),allowanceMeta=make(doc,'p','rw-source','No current hosted allowance.');
 const directAllowanceRows=make(doc,'div','rw-measured-list rw-direct-allowance');directAllowanceRows.hidden=true;
 let measuredSignature=null,directDoc=null,directCtl=null,directTimer=null,hostedOpenRouterRead=false;
 allowancePanel.append(allowanceRows,directAllowanceRows,allowanceMeta);
 network.append(allowancePanel);
 function paintDirectAllowance(){
  win.clearTimeout(directTimer);directTimer=null;let expiry=Infinity;
  const q=directOpenRouterAllowance(directDoc,now()),gemini=boundGeminiProjectLimits(directDoc,now()),sample=boundGeminiProjectSampleInfo(directDoc,now());directAllowanceRows.replaceChildren();directAllowanceRows.hidden=(!q||hostedOpenRouterRead)&&!gemini&&!sample;
  if(q&&!hostedOpenRouterRead){
   const tile=make(doc,'article','rw-measured'),value=make(doc,'strong','rw-measured-value',q.left.toLocaleString()+' / '+q.total.toLocaleString()+' free requests left');
   const meter=make(doc,'meter','rw-direct-meter');meter.min=0;meter.max=q.total;meter.value=q.left;meter.setAttribute('aria-label','OpenRouter direct account free requests remaining');
   tile.append(make(doc,'h3','','OpenRouter · direct account'),value,meter,make(doc,'small','rw-source',q.used+' used · Reset '+time(q.reset)+' · Read '+time(q.observedAt)+' · Separate account reading; not proof of hosted model access.'));
   directAllowanceRows.append(tile);
   expiry=Math.min(expiry,q.reset,q.observedAt+900001);
  }
  if(gemini){
   const tile=make(doc,'article','rw-measured');tile.append(make(doc,'h3','','Gemini · bound project limits'));
   for(const x of gemini.rows)tile.append(make(doc,'p','rw-source',x.limit.toLocaleString()+' '+(x.unit==='requests'?'requests':'input tokens')+' / '+x.window+(x.location?' · '+x.location:'')));
   tile.append(make(doc,'small','rw-source','Google project ceilings · Read '+time(gemini.observedAt)+' · Remaining allowance unknown. Not new model permission.'));
   directAllowanceRows.append(tile);
   expiry=Math.min(expiry,gemini.observedAt+3600001);
  }
  if(sample){
   const tile=make(doc,'article','rw-measured');tile.append(make(doc,'h3','','Gemini · quota metadata'),make(doc,'small','rw-source',sample.status+' Remaining allowance unknown.'));
   for(const r of sample.rows)tile.append(make(doc,'p','rw-source',r.usage.toLocaleString()+' '+r.unit.replace('_',' ')+' in reported sample · Limit gauge '+r.limit.toLocaleString()+' · '+time(r.endedAt)));
   if(sample.monitoringState&&!sample.rows.length)tile.append(make(doc,'small','rw-source','No verified Monitoring sample.'));
   directAllowanceRows.append(tile);expiry=Math.min(expiry,...sample.rows.map(r=>r.endedAt+900001));
  }
  if(Number.isFinite(expiry))directTimer=win.setTimeout(()=>paintDirectAllowance(),Math.max(100,expiry-now()));
 }
 function clearDirectAllowance(){directCtl?.abort();directCtl=null;win.clearTimeout(directTimer);directTimer=null;directDoc=null;directAllowanceRows.hidden=true;directAllowanceRows.replaceChildren();}
 async function loadDirectAllowance(force=false){
  if(destroyed||current!=='network'||typeof readDirectCatalog!=='function'||directCtl&&!force)return;
  if(force)directCtl?.abort();
  const ctl=new AbortController();directCtl=ctl;const timer=win.setTimeout(()=>ctl.abort(),10000);
  try{const report=await readDirectCatalog(ctl.signal);if(!destroyed&&directCtl===ctl&&current==='network'){directDoc=report;paintDirectAllowance();}}
  catch{if(!destroyed&&directCtl===ctl&&current==='network'){directDoc=null;paintDirectAllowance();}}
  finally{win.clearTimeout(timer);if(directCtl===ctl)directCtl=null;}
 }

 const atlasLayout=make(doc,'div','rw-atlas-layout'),atlasRoot=make(doc,'section','rw-card rw-atlas'),inspector=make(doc,'aside','rw-card rw-inspector');
 const networkSummary=make(doc,'div','rw-net-summary'),networkCalls=metric(doc,'Logged calls'),networkSuccess=metric(doc,'Logged successes'),networkCoverage=metric(doc,'Reported providers');
 networkSummary.append(networkCalls.root,networkSuccess.root,networkCoverage.root);
 const atlas=mountAtlas(atlasRoot,{inspector,hostedOnly:true,onSelect(){if(win?.matchMedia('(max-width:620px)').matches)inspector.scrollIntoView({block:'start'});},
  onInspect(id){win.location.assign(providerLink(id));},onUseModel(model){if(routeView?.state==='selectable'&&now()-routeView.observedAt<=45000&&routeView.models.includes(model)){navigate('ai',model);return true;}return false;},now});
 const connectionHub=group(doc,'HOSTED OMNIROUTE','Manage your AI providers','Choose a verified free model, pause or resume providers, and refresh usage here.');
 const connectionMeta=make(doc,'p','rw-source');connectionMeta.hidden=true;connectionMeta.setAttribute('role','status');connectionHub.append(connectionMeta);
 const hubActions=make(doc,'div','rw-actions'),usageRefreshStatus=make(doc,'p','rw-source');usageRefreshStatus.setAttribute('role','status');usageRefreshStatus.hidden=true;
 const refreshProviderButton=button(doc,'Refresh provider readings',()=>void refreshProviderReadings(),'rw-button');
 const gatewaySettingsLink=linked(doc,'Advanced gateway settings','/api/hud/owner/omniroute','rw-button'),reauthNetwork=linked(doc,'Sign in again with existing access key','/login','rw-button');gatewaySettingsLink.hidden=true;reauthNetwork.hidden=true;
 hubActions.append(button(doc,'Open AI conversations',()=>mountChat?navigate('ai'):openAsk(),'rw-button rw-primary'),gatewaySettingsLink,reauthNetwork,
  typeof refreshHostedUsage==='function'?refreshProviderButton:linked(doc,'Refresh cloud readings','/usage?view=cloud'));connectionHub.append(hubActions,usageRefreshStatus);
 let usageRefreshCtl=null,usageEpoch=0;
 async function refreshProviderReadings(){
  if(typeof refreshHostedUsage!=='function'||usageRefreshCtl||destroyed||current!=='network')return;
  const ctl=new AbortController();usageRefreshCtl=ctl;usageEpoch++;refreshProviderButton.disabled=true;usageRefreshStatus.hidden=false;usageRefreshStatus.textContent='Reading the hosted gateway… No model call.';
  const deadline=win.setTimeout(()=>ctl.abort(),65000);
  try{
   const r=await refreshHostedUsage(ctl.signal);
   if(r?.source!=='hosted_omniroute_owner_refresh'||!['refreshed','reused'].includes(r.state)||r.model_call_started!==false||!Number.isSafeInteger(r.observed_at)||r.observed_at<=0||Math.abs(now()-r.observed_at)>120000)throw Error('hosted_reading_unconfirmed');
   const report=await readHostedUsage(ctl.signal);
   if(destroyed||usageRefreshCtl!==ctl||current!=='network')return;

   if(report?.source!=='hosted_omniroute_saved_usage'||!Number.isSafeInteger(report.observed_at)||report.observed_at<r.observed_at||report.observed_at>now()+60000)throw Error('hosted_reading_unconfirmed');
   const rendered=updateUsage(report);void loadDirectAllowance(true);void loadAdmission(true);
   if(rendered?.observedAt!==report.observed_at)throw Error('hosted_reading_unconfirmed');
   usageRefreshStatus.textContent=(r.state==='reused'&&report.observed_at===r.observed_at?'Recent reading reused':'Provider readings updated')+' · '+time(report.observed_at)+'. No inference.';
  }catch(e){if(!destroyed&&usageRefreshCtl===ctl&&current==='network')usageRefreshStatus.textContent=e?.message==='browser_access_required'?'Your HUD session expired. Sign in with your existing access key. Saved readings remain available.':'Could not confirm a fresh reading. Saved readings remain available.';}
  finally{win.clearTimeout(deadline);if(usageRefreshCtl===ctl){usageRefreshCtl=null;refreshProviderButton.disabled=false;usageEpoch++;}}
 }

 const routeStatus=make(doc,'p','rw-source','Open Ask ROVOR to check currently selectable models.');
 routeStatus.setAttribute('role','status');
 const routeRows=make(doc,'div','rw-actions'),routeCheck=button(doc,'Check live models',()=>void loadLiveRoutes(true),'rw-button');
 const admissionDetails=make(doc,'details','rw-connection-admission'),admissionSummary=make(doc,'summary','','Provider availability'),admissionRows=make(doc,'div','rw-tool-list'),admissionMeta=make(doc,'p','rw-source');
 const providerPauseStatus=make(doc,'p','rw-source');providerPauseStatus.setAttribute('role','status');providerPauseStatus.hidden=true;
 admissionDetails.append(admissionSummary,admissionMeta,providerPauseStatus,admissionRows);admissionMeta.setAttribute('role','status');
 let admissionCtl=null,admissionTimer=null,admissionView=null,lastAdmissionView=null,providerPauseArmed=null,providerPauseCtl=null;

 
 function clearAdmission(){
  admissionCtl?.abort();admissionCtl=null;win.clearTimeout(admissionTimer);admissionTimer=null;admissionRows.replaceChildren();admissionSummary.textContent='Provider availability';admissionMeta.textContent='';admissionView=null;providerPauseArmed=null;providerPauseStatus.hidden=true;
 }
 const providerNames=providerLabels;
 const fleetTotals=make(doc,'div','rw-fleet'),fleetStats=['Enabled','Selectable providers','With limits','Employee outputs · 30d'].map(label=>metric(doc,label));
 fleetTotals.append(...fleetStats.map(s=>s.root));connectionHub.insertBefore(fleetTotals,connectionMeta);
 admissionDetails.open=true;
 const fleetFilters=make(doc,'div','rw-filters');
 let fleetFilter='All',providerSearchIntent=null;
 const choices=['All','Selectable','Employee outputs','Paused'];
 const filterButtons=choices.map(name=>button(doc,name,()=>{
  fleetFilter=name;providerPauseArmed=null;providerPauseStatus.hidden=true;paintAdmission(admissionView);
 },'rw-button'));
 fleetFilters.append(...filterButtons);admissionDetails.insertBefore(fleetFilters,admissionRows);
 function paintAdmission(model){
  win.clearTimeout(admissionTimer);admissionTimer=null;
  let cards=providerCards(latestUsage,model,now());
  if(cards.valid){lastAdmissionView=model;}else {model=null;cards=providerCards(latestUsage,lastAdmissionView,now(),{historical:true});if(providerPauseArmed&&!providerPauseCtl){providerPauseArmed=null;providerPauseStatus.hidden=true;}}
  [cards.enabled,cards.selectable,cards.measured,cards.outputs].forEach((n,i)=>fleetStats[i].value.textContent=n==null?'—':String(n));
  filterButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(choices[i]===fleetFilter)));
  const focused=doc.activeElement?.dataset?.providerPause;
  const expanded=new Set([...admissionRows.querySelectorAll(".rw-employee-model-usage[open]")].map(x=>x.dataset.provider));admissionView=model;admissionRows.replaceChildren();admissionSummary.textContent=!model?'Provider availability · not verified':!model.stopOpen?'Provider availability · paused':model.catalogAt===null?'Provider availability · live check pending':'Provider availability · '+cards.selectable+' selectable now · '+(cards.selectableModels===null?'workforce model count unknown':cards.selectableModels+' free workforce model'+(cards.selectableModels===1?'':'s'));
  admissionMeta.textContent=model?'Routes checked '+time(model.observedAt)+' · Workforce models include public-task-only routes; Ask ROVOR chat availability is separate.':lastAdmissionView?'Current route check unavailable · last checked '+time(lastAdmissionView.observedAt)+' · '+(lastAdmissionView.catalogAt===null?'readiness was unknown':lastAdmissionView.rows.filter(r=>r.state==='selectable').length+' providers were selectable')+' · historical only; refresh to use controls.':'Route status unavailable. Saved connections are shown separately.';
  const labels={unknown:'Route check unavailable',stopped:'Paused by STOP',owner_paused:'Paused by you',no_current_free_policy:'No current verified $0 route',cooldown:'Temporarily on cooldown',
   selectable:'Selectable hosted route',awaiting_live_check:'Waiting for a fresh gateway check',not_advertised:'Approved route not currently advertised'};
  for(const r of cards.rows){
   if(fleetFilter==='Selectable'&&r.state!=='selectable'||fleetFilter==='Employee outputs'&&!r.outputCount||fleetFilter==='Paused'&&r.pausedAt===null&&r.state!=='stopped')continue;
   const row=make(doc,'div','rw-tool-row'),detail=(r.state==='no_current_free_policy'&&r.lastFreeCheckAt?'Previous free check · fresh proof required':labels[r.state])+(r.pausedAt!==null&&r.state==='stopped'?' · Individually paused':'')+(r.state==='selectable'?' · '+r.selectable+' model'+(r.selectable===1?'':'s'):'')+
    (r.retry!==null?' · cooldown until '+time(r.retry):'');
   row.append(make(doc,'strong','',providerNames[r.provider]),make(doc,'div','rw-saved-state',r.connection),make(doc,'span','',!model&&lastAdmissionView?'Last checked · '+detail:detail));
   if(r.lastFreeCheckAt)row.append(make(doc,'small','rw-source','Last verified free check '+time(r.lastFreeCheckAt)+' · not a quota or current authorization'));
   for(const q of r.limits){
    const limit=make(doc,'div','rw-card-limit',q.label+' · '+q.left.toLocaleString('en-US',{maximumFractionDigits:4})+' / '+q.total.toLocaleString('en-US',{maximumFractionDigits:4})+(q.currency?' '+q.currency:'')+' left');
    limit.append(make(doc,'div','',q.reset===null?'Reset unknown':'Resets '+time(q.reset)));row.append(limit);
   }
   appendEmployeeUsage(doc,make,row,r,time,expanded.has(r.provider));
   if(model&&typeof changeProviderPause==='function'){
    const action=r.pausedAt===null?'pause':'resume',word=action==='pause'?'Pause':'Resume';
    const armed=providerPauseArmed?.provider===r.provider&&providerPauseArmed.pausedAt===r.pausedAt;
    const actionButton=button(doc,armed?'Confirm '+word.toLowerCase():word,()=>{
     if(providerPauseCtl)return;
     if(!armed){providerPauseArmed={provider:r.provider,pausedAt:r.pausedAt};providerPauseStatus.hidden=false;
      providerPauseStatus.textContent=(action==='pause'?'Pause '+providerNames[r.provider]+' for future hosted employee and Ask AI jobs? Active or queued work on this provider prevents the change.':'Resume '+providerNames[r.provider]+' eligibility checks? STOP, verified free-route policy and cooldowns still apply.');
      paintAdmission(admissionView);admissionRows.querySelector('[data-provider-pause="'+r.provider+'"]')?.focus({preventScroll:true});return;}
     void confirmProviderPause(r);
    },'rw-button rw-provider-control');actionButton.dataset.providerPause=r.provider;actionButton.disabled=!!providerPauseCtl;
    const actions=make(doc,'div','rw-provider-actions');actions.append(actionButton);
    if(armed)row.append(make(doc,'div','rw-source',providerPauseStatus.textContent));
    if(armed)actions.append(button(doc,'Cancel',()=>{providerPauseArmed=null;providerPauseStatus.hidden=true;paintAdmission(admissionView);},'rw-button'));
    row.append(actions);
   }
   const workforceOnly=['kilo','requesty','clodfree','orcafree'].includes(r.provider),usageDetails=workforceOnly?row.querySelector('.rw-employee-model-usage'):null;
   const inspectLabel=usageDetails?'View model usage':workforceOnly?'View work':r.provider==='bazaarlink'?'Open Ask AI':'View models';
   const inspect=button(doc,inspectLabel,()=>{if(usageDetails){usageDetails.open=true;usageDetails.scrollIntoView({block:'nearest'});return;}if(workforceOnly){navigate('work');return;}if(r.provider==='bazaarlink'){navigate('ai');return;}directory.open=true;atlas.select(r.id);inspector.scrollIntoView({block:'start'});},'rw-button rw-inspect');
   inspect.setAttribute('aria-label',inspectLabel+' for '+providerNames[r.provider]);
   const actions=row.querySelector('.rw-provider-actions')||make(doc,'div','rw-provider-actions');
   actions.prepend(inspect);row.append(actions);
   row.dataset.providerState=r.state;row.dataset.providerId=r.provider;admissionRows.append(row);
  }
  if(!admissionRows.childElementCount)admissionRows.append(make(doc,'p','rw-source',model?'No matching providers.':'Route data unavailable. Choose All to see connections.'));
  if(Object.hasOwn(providerNames,focused))admissionRows.querySelector('[data-provider-pause="'+focused+'"]')?.focus({preventScroll:true});
  if(providerSearchIntent&&current==='network'){
   const row=admissionRows.querySelector('[data-provider-id="'+providerSearchIntent+'"]');
   if(row){const details=row.querySelector('.rw-employee-model-usage');if(details)details.open=true;row.scrollIntoView({block:'nearest'});providerSearchIntent=null;}
  }
  if(!model)return;
  const next=[model.observedAt+120001,model.catalogAt===null?null:model.catalogAt+45001,...model.rows.map(r=>r.retry)].filter(t=>Number.isSafeInteger(t)&&t>now()).sort((a,b)=>a-b)[0];
  if(next)admissionTimer=win.setTimeout(()=>{if(current==='network'){paintAdmission(admissionView);void loadAdmission();}},Math.max(100,next-now()));
 }
 async function confirmProviderPause(r){
  if(providerPauseCtl||providerPauseArmed?.provider!==r.provider||providerPauseArmed.pausedAt!==r.pausedAt||current!=='network')return;
  const ctl=new AbortController(),action=r.pausedAt===null?'pause':'resume';providerPauseCtl=ctl;providerPauseArmed=null;
  admissionCtl?.abort();admissionCtl=null;providerPauseStatus.hidden=false;providerPauseStatus.textContent='Saving the hosted provider control…';paintAdmission(admissionView);
  const timer=win.setTimeout(()=>ctl.abort(),18000);
  try{
   const value=await changeProviderPause({provider:r.provider,action,expected_paused_at:r.pausedAt,confirm:action==='pause'?'pause_one_hosted_provider':'resume_one_hosted_provider'},ctl.signal);
   if(value?.source!=='private_hosted_provider_pause'||value.provider!==r.provider||value.model_call_started!==false||value.global_stop_changed!==false||value.connection_changed!==false||
      (action==='pause'?!Number.isSafeInteger(value.paused_at)||value.paused_at<=0:value.paused_at!==null))throw Error('provider_state_unconfirmed');
   const actual=hostedAdmissionEvidence(await readRouteAdmission(ctl.signal),now());
   if(!actual||actual.rows.find(x=>x.provider===r.provider)?.pausedAt!==value.paused_at)throw Error('provider_state_unconfirmed');
   if(!destroyed&&current==='network'&&providerPauseCtl===ctl){paintAdmission(actual);providerPauseStatus.hidden=false;providerPauseStatus.textContent=providerNames[r.provider]+(action==='pause'?' paused for future hosted jobs.':' resumed eligibility checks.');clearLiveRoutes();void loadLiveRoutes(false);}
  }catch(e){if(!destroyed&&current==='network'&&providerPauseCtl===ctl){providerPauseStatus.hidden=false;providerPauseStatus.textContent=e?.message==='provider_busy_or_state_changed'?'Provider is busy or changed elsewhere. No pause is confirmed; refresh first.':e?.message==='browser_access_required'?'Your HUD session expired. Sign in with your existing access key.':'Provider control could not be confirmed. Refresh before retrying.';}}
  finally{win.clearTimeout(timer);if(providerPauseCtl===ctl){providerPauseCtl=null;if(!destroyed&&current==='network'){paintAdmission(admissionView);void loadAdmission(true);}}}
 }
 async function loadAdmission(force=false){
  if(destroyed||current!=='network'||typeof readRouteAdmission!=='function'||providerPauseCtl||admissionCtl&&!force)return;
  if(force)admissionCtl?.abort();
  const ctl=new AbortController();admissionCtl=ctl;const timer=win.setTimeout(()=>ctl.abort(),10000);
  try{const value=await readRouteAdmission(ctl.signal);if(!destroyed&&current==='network'&&admissionCtl===ctl){reauthNetwork.hidden=true;paintAdmission(hostedAdmissionEvidence(value,now()));}}
  catch(e){if(!destroyed&&current==='network'&&admissionCtl===ctl){if(e?.message==='browser_access_required'){lastAdmissionView=null;reauthNetwork.hidden=false;}paintAdmission(null);}}
  finally{win.clearTimeout(timer);if(admissionCtl===ctl)admissionCtl=null;}
 }

 let routeCtl=null,routeTimer=null,routeDeadline=null,routeView=null,lastRouteView=null,routeMisses=0;
 const visibleRouteFocus=()=>!doc.hidden&&(doc.hasFocus?.()!==false||win.matchMedia?.('(pointer:coarse)').matches===true);routeRows.hidden=true;
 if(typeof readChatRoutes==='function'&&typeof requestChatRoutes==='function'){
  connectionHub.append(routeStatus,routeRows,routeCheck);
 }
 if(typeof readRouteAdmission==='function')connectionHub.append(admissionDetails);
 function clearLiveRoutes(){
  routeCtl?.abort();routeCtl=null;win.clearTimeout(routeTimer);win.clearTimeout(routeDeadline);routeTimer=null;routeDeadline=null;routeView=null;routeRows.replaceChildren();routeRows.hidden=true;routeCheck.disabled=false;atlas.setLiveRoutes(null);
 }
 // Visible readiness demand never submits inference.

 function scheduleVisibleRouteRefresh(ms){
  win.clearTimeout(routeTimer);
  routeTimer=win.setTimeout(()=>{routeTimer=null;if(current==='network'&&visibleRouteFocus()&&!destroyed&&latestLedger?.enabled!==false&&!routeCtl)void loadLiveRoutes(false);},ms);
 }
 function paintLiveRoutes(result){
  const sameModels=result?.state==='selectable'&&routeView?.state==='selectable'&&
   result.models.length===routeView.models.length&&result.models.every((m,i)=>m===routeView.models[i])&&routeRows.childElementCount>0;
  routeView=result;if(result?.state==='selectable')lastRouteView=result;if(result?.state==='stopped')lastRouteView=null;if(!sameModels){routeRows.replaceChildren();routeRows.hidden=true;}
  win.clearTimeout(routeTimer);atlas.setLiveRoutes(result);
  if(result?.state==='stopped'){routeMisses=0;routeStatus.textContent='STOP is active. No models can be selected.';return;}
  if(result?.state!=='selectable'){routeStatus.textContent=lastRouteView?'Current model readiness unavailable · '+lastRouteView.models.length+' were selectable at '+time(lastRouteView.observedAt)+'. Check live models before selecting.':'Waiting for a verified model list · refreshes while this page is open.';routeMisses=Math.min(3,routeMisses+1);scheduleVisibleRouteRefresh(30000*routeMisses);return;}
  routeMisses=0;
  const groups=groupLiveProviderRoutes(result,now());
  routeStatus.textContent=result.models.length+' selectable '+(result.models.length===1?'model':'models')+(groups?' across '+groups.providers+' provider'+(groups.providers===1?'':'s'):'')+' · checked '+time(result.observedAt)+' · quota not confirmed';
  routeRows.hidden=false;
  if(!sameModels){
   for(const model of result.models.slice(0,12))routeRows.append(button(doc,model,()=>{
    if(routeView?.state!=='selectable'||!routeView.models.includes(model)||now()-routeView.observedAt>45000){paintLiveRoutes(null);routeStatus.textContent='Model availability expired. Check live models before selecting.';if(latestLedger?.enabled===true&&!routeCtl)void loadLiveRoutes(true);return;}
    navigate('ai',model);
   },'rw-button rw-live-route'));
   if(result.models.length>12)routeRows.append(button(doc,'Browse all selectable models',()=>navigate('ai'),'rw-button'));
  }
  // Renew read-only readiness before its 100-second idle lease expires.
  scheduleVisibleRouteRefresh(Math.min(30000,Math.max(1000,45001-(now()-result.observedAt))));
 }
 async function loadLiveRoutes(explicit=false){
  if(typeof readChatRoutes!=='function'||typeof requestChatRoutes!=='function')return;

  if(explicit||!routeView||routeView.state!=='selectable'||now()-routeView.observedAt>45000)clearLiveRoutes();
  else {routeCtl?.abort();win.clearTimeout(routeTimer);win.clearTimeout(routeDeadline);}
  const ctl=new AbortController();routeCtl=ctl;routeCheck.disabled=true;
  const currentCheck=()=>!ctl.signal.aborted&&routeCtl===ctl&&current==='network'&&!destroyed;
  const setDeadline=ms=>{win.clearTimeout(routeDeadline);routeDeadline=win.setTimeout(()=>{if(routeCtl===ctl){ctl.abort();if(routeView?.state!=='selectable'||now()-routeView.observedAt>45000)paintLiveRoutes(null);routeCheck.disabled=false;}},ms);};
  setDeadline(explicit?55000:8000);
  routeStatus.textContent=(explicit?'Checking live models…':'Reading last cloud route check…')+(lastRouteView?' · Last verified '+lastRouteView.models.length+' at '+time(lastRouteView.observedAt):'');
  try{
   if(!explicit){
 // Renew stale routes on entry unless stopped.


    let saved=null;try{saved=hostedRouteEvidence(await readChatRoutes(ctl.signal),now());}catch{}
    if(!currentCheck())return;
    if(saved?.state==='stopped'){
     paintLiveRoutes(saved);void loadAdmission(false);return;
    }
    if(saved?.state==='selectable'){
     paintLiveRoutes(saved);void loadAdmission(false);




     const fromHome=homeRouteLastDemandAt!==null&&now()-homeRouteLastDemandAt<10000;
     if(fromHome)homeRouteLastDemandAt=null;
     if(!fromHome&&visibleRouteFocus()&&latestLedger?.enabled!==false){
      try{const renewed=hostedRouteEvidence(await requestChatRoutes(ctl.signal),now());if(currentCheck()&&renewed)paintLiveRoutes(renewed);}catch{}
     }
     return;
    }
    if(routeView?.state==='selectable')paintLiveRoutes(null);
 // Explicit mobile entry can precede document focus.


    if(doc.hidden)return;
    if(latestLedger?.enabled===false){paintLiveRoutes({state:'stopped',models:[]});void loadAdmission(false);return;}
    routeStatus.textContent='Checking live models…';setDeadline(55000);
   }
 // Wake once on demand without inference.

   const initial=hostedRouteEvidence(await requestChatRoutes(ctl.signal),now());
   if(!currentCheck())return;
   if(initial?.state==='selectable'||initial?.state==='stopped'){paintLiveRoutes(initial);void loadAdmission(true);return;}
   for(let i=0;i<24;i++){
    if(!currentCheck())return;
    const result=hostedRouteEvidence(await readChatRoutes(ctl.signal),now());
    if(!currentCheck())return;
    if(result?.state==='selectable'||result?.state==='stopped'||i===23){paintLiveRoutes(result);void loadAdmission(true);return;}
    await new Promise(resolve=>win.setTimeout(resolve,1800));
   }
  }catch(e){if(currentCheck()){if(e?.message==='browser_access_required'){lastRouteView=null;reauthNetwork.hidden=false;}paintLiveRoutes(null);}}
  finally{if(routeCtl===ctl){win.clearTimeout(routeDeadline);routeDeadline=null;routeCtl=null;routeCheck.disabled=false;
   if(current==='network'&&routeView?.state==='selectable'&&!doc.hidden&&!destroyed)scheduleVisibleRouteRefresh(Math.min(30000,Math.max(1000,45001-(now()-routeView.observedAt))));
  }}
 }

 network.insertBefore(connectionHub,allowancePanel);
 const modes=make(doc,'div','rw-atlas-modes');modes.setAttribute('role','group');modes.setAttribute('aria-label','Provider view');
 const modeMap=button(doc,'Network',()=>setMode('map'),'rw-mode'),modeList=button(doc,'List',()=>setMode('list'),'rw-mode');
 modes.append(modeMap,modeList);function setMode(mode){atlasRoot.dataset.mode=mode;modeMap.setAttribute('aria-pressed',String(mode==='map'));modeList.setAttribute('aria-pressed',String(mode==='list'));}
 setMode('list');atlasRoot.prepend(modes);
 atlasLayout.append(atlasRoot,inspector);const directory=make(doc,'details','rw-connection-directory'),directorySummary=make(doc,'summary','','Connections & model catalog · 9 planned');directory.append(directorySummary,networkSummary,atlasLayout);directory.open=true;network.append(directory);const networkActions=make(doc,'div','rw-actions');networkActions.append(linked(doc,'Full hosted usage & refresh →','/usage?view=cloud'),button(doc,'Search hosted model catalog →',()=>atlas.openModels()),linked(doc,'Manage hosted OmniRoute →','/api/hud/owner/omniroute'),button(doc,'Additional model reports',()=>openNative('workload')),button(doc,'Ask a model →',()=>mountChat?navigate('ai'):openAsk(),'rw-button rw-primary'));directory.append(networkActions,usageCard);
 const ai=views.get('ai'),aiShell=make(doc,'div','rw-ai-shell'),aiMount=make(doc,'div','rw-ai-mount');
 const aiResources=make(doc,'div','rw-ai-resources');
 aiResources.append(button(doc,'Describe a task in chat',()=>openTaskComposer()),button(doc,'Projects & shared plan',()=>navigate('projects')),
  button(doc,'Private Files',()=>navigate('files')),button(doc,'Model directory',()=>{navigate('network');directory.open=true;atlas.openModels();}),button(doc,'Provider controls',()=>navigate('network')));

 const aiFallback=make(doc,'div','rw-ai-fallback'),aiFallbackCopy=make(doc,'div','');
 aiFallbackCopy.append(make(doc,'h2','','Ask ROVOR'),make(doc,'p','rw-muted','The conversation workspace is unavailable.'));
 aiFallback.append(aiFallbackCopy,button(doc,'Open existing composer',()=>openAsk(),'rw-button rw-primary'));
 aiMount.append(aiFallback);const aiPromptNotice=make(doc,'p','rw-context-notice');aiPromptNotice.setAttribute('role','status');aiPromptNotice.hidden=true;aiShell.append(aiPromptNotice,aiMount);ai.append(aiShell);
 function openPublicContext(prompt,kind='plan'){
  if(!prompt||typeof stageChatContext!=='function')return;
  navigate('ai');const staged=stageChatContext(prompt,kind);aiPromptNotice.hidden=staged;
  if(!staged)aiPromptNotice.textContent='Your existing conversation draft was preserved. Finish it before opening another source in Ask AI.';
  else aiPromptNotice.textContent='';
 }




 let aiFocusCleanup=null;
 function focusMountedChat(){
  if(aiFocusCleanup)return;
  const panel=aiMount.querySelector('#rvc[data-workspace=true]'),q=selector=>panel?.querySelector(selector);
  const header=q('header'),sidebar=q('.rvc-sidebar'),menu=q('.rvc-mobile-menu'),advanced=q('.rvc-workspace-options'),
   summary=advanced?.querySelector('summary'),state=q('.rvc-state'),source=q('#rvc-source'),form=q('form'),
   feedback=q('.rvc-idea-feedback'),context=q('.rvc-context-note'),clear=q('button[title="Clear this conversation"]');
  if(!panel||!header||!sidebar||!menu||!advanced||!summary||!state||!source||!form||!feedback||!context||!clear)return;
  const restores=[];
  const move=(node,target,before=null)=>{
   if(!node||!target)return;
   const parent=node.parentNode,next=node.nextSibling;target.insertBefore(node,before);
   restores.push(()=>{if(parent)parent.insertBefore(node,next?.parentNode===parent?next:null);else node.remove();});
  };
  const relabel=(node,value)=>{const previous=node.textContent;node.textContent=value;restores.push(()=>{node.textContent=previous;});};
  const attr=(node,name,value)=>{const old=node.getAttribute(name);node.setAttribute(name,value);
   restores.push(()=>old===null?node.removeAttribute(name):node.setAttribute(name,old));};
  panel.classList.add('rw-chat-focused');
  restores.push(()=>panel.classList.remove('rw-chat-focused'));
  relabel(menu,'Menu');attr(menu,'aria-label','Chats and tools');attr(menu,'title','Open chats and tools');
  attr(sidebar,'id','rw-chat-history');attr(menu,'aria-controls','rw-chat-history');
  const historyHeading=make(doc,'div','rw-chat-history-head');
  historyHeading.append(make(doc,'strong','','Conversations'),button(doc,'Done',()=>{panel.dataset.sideOpen='false';},'rw-chat-history-done'));
  sidebar.prepend(historyHeading);restores.push(()=>historyHeading.remove());
  move(clear,sidebar,q('.rvc-export')?.nextSibling||null);
  relabel(summary,'Tools & saved ideas');
  const composer=form.querySelector('textarea');
  if(composer)attr(composer,'placeholder','Message ROVOR…');
  const syncFocus=e=>{root.dataset.chatComposing=String(win.matchMedia('(max-width:880px)').matches&&(e?.type==='focus'||e?.type!=='blur'&&doc.activeElement===composer));};
  composer?.addEventListener('focus',syncFocus);composer?.addEventListener('blur',syncFocus);
  win.addEventListener('resize',syncFocus);syncFocus();
  restores.push(()=>{composer?.removeEventListener('focus',syncFocus);composer?.removeEventListener('blur',syncFocus);win.removeEventListener('resize',syncFocus);delete root.dataset.chatComposing;});
  move(advanced,sidebar,q('.rvc-sessions')||null);
  const tray=make(doc,'div','rw-composer-tray');
  form.append(tray);restores.push(()=>tray.remove());
  move(q('.rvc-model-slot'),header,q('.rvc-quick-new'));
  move(q('.rvc-model-browse'),advanced);
  move(form.querySelector('button[type=submit]'),tray);
  move(form.querySelector('.rvc-stop'),tray);
  move(q('.rvc-edit-hud'),advanced);
  move(context,advanced);
  const integrateContext=()=>{
   const tools=q('.ask-tools'),attach=q('.ask-image'),preview=q('.ask-image-preview');
   if(attach&&attach.parentNode!==tray)move(attach,tray,tray.firstChild);
   if(tools&&tools.parentNode!==advanced)move(tools,advanced);
   if(preview&&preview.parentNode!==form)move(preview,form,composer);
  };
  const contextObserver=new win.MutationObserver(integrateContext);
  contextObserver.observe(panel,{childList:true,subtree:true});
  integrateContext();restores.push(()=>contextObserver.disconnect());
  const defaultFeedback=feedback.textContent;
  if(defaultFeedback.startsWith('Ideas are private and need owner approval')){
   advanced.append(make(doc,'p','rw-chat-safety rw-chat-inbox-note',defaultFeedback));
   feedback.textContent='';
   restores.push(()=>{if(!feedback.textContent)feedback.textContent=defaultFeedback;advanced.querySelector('.rw-chat-inbox-note')?.remove();});
  }
  if(source.options.length===1){
   const sourceLabel=make(doc,'label','rw-chat-source-label','Inference source');
   sourceLabel.htmlFor=source.id;advanced.append(sourceLabel);restores.push(()=>sourceLabel.remove());
   move(source,sourceLabel);
  }
  const provider=q('.rvc-provider-inspect');if(provider){provider.open=false;move(provider,advanced);}
  const reviewLink=q('.rvc-review-link');move(reviewLink,advanced);
  move(q('.rvc-connection-bar'),advanced);
  if(reviewLink){const inWorkspace=event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
   navigate('files');event.preventDefault();
  };reviewLink.addEventListener('click',inWorkspace);restores.push(()=>reviewLink.removeEventListener('click',inWorkspace));}
  move(q('.rvc-routing-note'),advanced);move(aiResources,advanced);
  advanced.open=false;
  panel.dataset.sideOpen='false';
  const oldInert=sidebar.inert;
  const syncHistory=()=>{
   const opened=panel.dataset.sideOpen==='true',wasOpen=menu.getAttribute('aria-expanded')==='true',focusedInside=sidebar.contains(doc.activeElement);
   sidebar.inert=!opened;menu.setAttribute('aria-expanded',String(opened));
   if(opened&&!wasOpen)historyHeading.querySelector('button')?.focus({preventScroll:true});
   if(!opened){advanced.open=false;if(wasOpen&&focusedInside)menu.focus({preventScroll:true});}
  };
  const closeForTask=()=>{panel.dataset.sideOpen='false';};
  aiResources.addEventListener('click',closeForTask);form.addEventListener('focusin',closeForTask);
  restores.push(()=>{aiResources.removeEventListener('click',closeForTask);form.removeEventListener('focusin',closeForTask);});
  const observer=new win.MutationObserver(syncHistory);observer.observe(panel,{attributes:true,attributeFilter:['data-side-open']});syncHistory();
  aiFocusCleanup=()=>{
   observer.disconnect();sidebar.inert=oldInert;menu.removeAttribute('aria-expanded');
   panel.dataset.sideOpen='false';advanced.open=false;
   for(const restore of restores.reverse())restore();
   aiFocusCleanup=null;
  };
 }
 function leaveFocusedChat(){aiFocusCleanup?.();unmountChat?.();}
 function openHudEditor(){
  navigate('ai');
  // editor remains under advanced tools; never overwrite an unsent draft.
  const input=aiMount.querySelector('#rvc form textarea');
  if(!input||input.disabled)return;
  if(!input.value.trim()){input.value='Edit the HUD: ';input.dispatchEvent(new win.Event('input',{bubbles:true}));}
  input.focus({preventScroll:true});
 }
 const projects=views.get('projects'),projectStart=group(doc,'EXECUTION','Autonomous work','Walter finds meaningful next assignments, prioritizes them and reviews results. You can redirect priorities, but do not need to supply jobs.');
 projectStart.append(button(doc,'Redirect priorities in chat',()=>openTaskComposer(),'rw-button rw-primary'),button(doc,'View saved results',()=>navigate('files')));
 const projectLibrary=group(doc,'PRIVATE WORKSPACE','Project library','Open a project to see its saved work. Change plans or milestones only when you need to.');
 const projectStatus=make(doc,'p','rw-source','Open Projects to load saved plans.');projectStatus.setAttribute('role','status');
 const projectActions=make(doc,'div','rw-actions'),projectRows=make(doc,'div','rw-project-rows'),projectEdit=make(doc,'section','rw-project-editor');
 const projectEditorTitle=make(doc,'h3','','Project brief'),projectForm=make(doc,'form','rw-project-form');
 const projectOverview=make(doc,'div','rw-project-overview'),projectOverviewText=make(doc,'p','rw-source'),projectOverviewActions=make(doc,'div','rw-actions');
 projectOverview.append(projectOverviewText,projectOverviewActions);
 const projectPlanDetails=make(doc,'details','rw-project-disclosure'),projectAssignmentsDetails=make(doc,'details','rw-project-disclosure'),projectReferenceDetails=make(doc,'details','rw-project-disclosure');
 projectPlanDetails.append(make(doc,'summary','','Edit project plan'));projectAssignmentsDetails.append(make(doc,'summary','','Linked assignments & history'));projectReferenceDetails.append(make(doc,'summary','','Knowledge & supporting files'));
 const projectNotice=make(doc,'p','rw-source');projectNotice.setAttribute('role','status');
 const projectHistory=make(doc,'div','rw-source'),projectArtifact=make(doc,'div','rw-actions');
 const projectFields=make(doc,'div','rw-project-fields');
 function field(label,tag,max){
  const wrap=make(doc,'label','rw-project-field',label),input=make(doc,tag,'rw-project-input');input.maxLength=max;input.setAttribute('aria-label',label);wrap.append(input);projectFields.append(wrap);return input;
 }
 const projectTitle=field('Project name','input',120);projectTitle.required=true;
 const projectObjective=field('Objective','textarea',1200);projectObjective.required=true;projectObjective.rows=4;
 const projectNext=field('Next action','textarea',400);projectNext.rows=2;
 function projectSelect(label,entries){
  const wrap=make(doc,'label','rw-project-field',label),input=make(doc,'select','rw-project-input');input.setAttribute('aria-label',label);
  for(const [value,name] of Object.entries(entries)){const o=make(doc,'option','',name);o.value=value;input.append(o);}wrap.append(input);projectFields.append(wrap);return input;
 }
 const projectPriority=projectSelect('Priority',PROJECT_PRIORITIES),projectStage=projectSelect('Stage',PROJECT_STAGES);
 let projectHistoryRows=[],projectCurrent=null,projectDirty=false,projectBusy=false,projectRead=null,projectArtifactRead=null,projectRequest=null;
 const milestones=mountProjectMilestones({doc,make,button,now,dirty:()=>{projectDirty=true;}});
 const {box:milestonesBox,list:milestonesList,add:milestoneAdd}=milestones;
 let artifactDisplay=null;
 const artifactLabel=make(doc,'p','rw-source','No saved deliverable linked.'),artifactPicker=make(doc,'select','rw-project-input');artifactPicker.setAttribute('aria-label','Choose saved deliverable');
 artifactPicker.hidden=true;
 const artifactSearch=make(doc,'input','rw-project-input');artifactSearch.type='search';artifactSearch.maxLength=80;artifactSearch.placeholder='Search saved deliverables';artifactSearch.setAttribute('aria-label','Find project deliverable');artifactSearch.hidden=true;
 const artifactFind=button(doc,'Find deliverable',()=>{artifactSearch.hidden=false;void getProjectArtifacts();});
 const artifactRemove=button(doc,'Unlink',()=>{projectCurrent.artifact=null;artifactDisplay=null;projectDirty=true;paintProjectArtifact();});
 const artifactDownload=linked(doc,'Download linked file','#');artifactDownload.download='';
 function paintProjectArtifact(){
  const a=projectCurrent?.artifact,linked=a&&assignmentLinks.find(x=>x.id===a.id&&x.output_sha256===a.sha256);
  const title=linked?.title||(a&&artifactDisplay?.id===a.id&&artifactDisplay.sha256===a.sha256?artifactDisplay.title:null);
  artifactLabel.textContent=a?'Linked saved output'+(title?': '+title:' (exact file reference)'):'No saved deliverable linked.';
  artifactLabel.title=a?a.id:'';
  artifactRemove.hidden=!a;artifactDownload.hidden=!a;if(a)artifactDownload.href='/api/hud/workforce/artifact/'+a.id+'/'+a.sha256;
 }
 async function getProjectArtifacts(){
  projectArtifactRead?.abort();const ctl=new AbortController();projectArtifactRead=ctl;
  const timer=win.setTimeout(()=>ctl.abort(),10000),query=artifactSearch.value.trim();
  try{
   const data=artifactPage(await readFiles(new URLSearchParams(query?{q:query}:{}),ctl.signal),query,now());
   if(projectArtifactRead!==ctl||destroyed)return;
   if(!data)throw Error('index unavailable');
   artifactPicker.replaceChildren();const blank=make(doc,'option','','Select a saved result');blank.value='';artifactPicker.append(blank);
   for(const f of data.files.filter(x=>!x.python&&!x.terminal&&!x.portfolio&&x.href==='/api/hud/workforce/artifact/'+x.id+'/'+x.digest)){const o=make(doc,'option','',f.title+' · '+f.employee);o.value=f.id+'/'+f.digest;o.dataset.title=f.title;artifactPicker.append(o);}
   artifactPicker.hidden=false;projectNotice.textContent=data.files.length?(data.next?'Showing first 24 results. Narrow your search.':'Choose a saved deliverable.'):'No matching saved deliverables.';
  }catch{if(projectArtifactRead===ctl&&!destroyed)projectNotice.textContent='Saved deliverables are unavailable.';}
  finally{win.clearTimeout(timer);}
 }
 artifactSearch.addEventListener('change',()=>void getProjectArtifacts());
 artifactPicker.addEventListener('change',()=>{const [id,sha256]=artifactPicker.value.split('/');if(id&&sha256&&projectCurrent){projectCurrent.artifact={id,sha256};artifactDisplay={id,sha256,title:artifactPicker.selectedOptions[0]?.dataset.title||''};projectDirty=true;paintProjectArtifact();}});
 projectArtifact.append(artifactFind,artifactSearch,artifactPicker,artifactRemove,artifactDownload);
 const assignmentsBox=make(doc,'section','rw-project-assignments'),assignmentRows=make(doc,'div','rw-project-rows');
 const assignmentNotice=make(doc,'p','rw-source');assignmentNotice.setAttribute('role','status');
 const assignmentQuery=make(doc,'input','rw-project-input');assignmentQuery.type='search';assignmentQuery.maxLength=80;
 assignmentQuery.placeholder='Find by task name or employee';assignmentQuery.setAttribute('aria-label','Find existing assignment');
 const assignmentPicker=make(doc,'select','rw-project-input');assignmentPicker.setAttribute('aria-label','Choose existing assignment');assignmentPicker.hidden=true;
 let assignmentCtl=null,assignmentBusy=false,assignmentLinks=[];
 function paintAssignments(rows){
  assignmentLinks=rows;assignmentRows.replaceChildren();
  for(const x of rows){
   const row=make(doc,'div','rw-assignment-row'),name=make(doc,'span','rw-project-name');
   name.append(make(doc,'strong','',x.title),make(doc,'small','',x.employee+' · '+assignmentStatus(x)));
   const actions=make(doc,'span','rw-actions'),inspect=button(doc,'Open result',()=>{});
   const saved=x.state==='needs_review'&&!nativeToolStage(x)&&!ownerTechnicalRecord(x)&&x.human_review!=='failed'&&activityHash.test(x.output_sha256||'');
   inspect.addEventListener('click',event=>{
    if(typeof readWorkforceDraft!=='function')return;
    const live=lastTimeline?.rows.find(j=>j.id===x.id);
    const current=live?.queueCancellable?live:saved?(live?.saved&&live.digest===x.output_sha256?live:
     {id:x.id,title:x.title,employee:x.employee,label:assignmentStatus(x),category:'result',saved:true,digest:x.output_sha256,queueCancellable:false}):null;
    if(current){event.preventDefault();void openNativeResult(current,inspect);}
   });
   if(saved)actions.append(inspect);
   if(saved){
    const download=linked(doc,'Download','/api/hud/workforce/artifact/'+x.id+'/'+x.output_sha256);download.download='';
    const projectId=projectCurrent?.id;
    const use=button(doc,'Use as project file',()=>{
     if(projectBusy||assignmentBusy||!projectCurrent?.revision||projectCurrent.id!==projectId||projectCurrent.stage==='closed')return;
     if(projectCurrent.artifact?.id===x.id&&projectCurrent.artifact.sha256===x.output_sha256){
      assignmentNotice.textContent='This exact result is already selected as the project file.';return;
     }
     // Stage the exact file reference in the owner's editable project only.
     projectCurrent.artifact={id:x.id,sha256:x.output_sha256};artifactDisplay={...projectCurrent.artifact,title:x.title};
     projectDirty=true;projectPlanDetails.open=true;paintProjectArtifact();assignmentNotice.textContent='Selected '+x.title+'. Save the project revision to keep this file reference. Its review state is unchanged.';
    });
    use.disabled=projectCurrent?.stage==='closed';actions.append(download,use);
   }
   actions.append(button(doc,'Unlink',()=>void updateAssignment('unlink',x.id)));row.append(name,actions);assignmentRows.append(row);
  }
  if(!rows.length)assignmentRows.append(make(doc,'p','rw-muted','No assignments linked.'));
  paintProjectArtifact();
 }
 async function searchAssignments(){
  const q=assignmentQuery.value.trim();if(!q||!projectCurrent?.revision||assignmentBusy||projectRead)return;
  const id=projectCurrent.id;assignmentCtl?.abort();const ctl=new AbortController();assignmentCtl=ctl;
  const timer=win.setTimeout(()=>ctl.abort(),10000);assignmentNotice.textContent='Finding recorded assignments…';
  try{
   const data=workspaceSearch(await readSearch(q,ctl.signal),q,now());
   if(destroyed||assignmentCtl!==ctl||projectCurrent?.id!==id)return;
   if(!data)throw Error('search unavailable');
   assignmentPicker.replaceChildren();const blank=make(doc,'option','','Select an existing assignment');blank.value='';assignmentPicker.append(blank);
   const unlinked=data.jobs.items.filter(x=>!assignmentLinks.some(y=>y.id===x.id));
   for(const x of unlinked){const option=make(doc,'option','',x.title+' · '+x.employee+' · '+assignmentStatus(x));option.value=x.id;assignmentPicker.append(option);}
   assignmentPicker.hidden=false;assignmentNotice.textContent=unlinked.length?'Choose a recorded assignment to link.':'No unlinked matching assignments.';
  }catch{if(!destroyed&&assignmentCtl===ctl)assignmentNotice.textContent='Assignment search unavailable.';}
  finally{win.clearTimeout(timer);}
 }
 async function updateAssignment(action,job_id){
  if(assignmentBusy||projectBusy||projectRead||!projectCurrent?.revision||!activityId.test(job_id||'')||typeof changeProjectAssignment!=='function')return;
  if(projectDirty){assignmentNotice.textContent='Save your project changes first.';return;}
  const id=projectCurrent.id,revision=projectCurrent.revision;
  assignmentCtl?.abort();const ctl=new AbortController();assignmentCtl=ctl;assignmentBusy=true;
  const timer=win.setTimeout(()=>ctl.abort(),10000);assignmentNotice.textContent='Saving assignment link…';
  try{
   const data=await changeProjectAssignment({action,job_id,project_id:id,base_revision:revision},ctl.signal);
   if(destroyed||assignmentCtl!==ctl||projectCurrent?.id!==id)return;
   const rows=projectAssignments(data?.assignments,now());
   if(data?.source!=='private_d1_project_library'||data.project_id!==id||!rows||rows.some(x=>x.id===job_id)!==(action==='link'))throw Error('link_unconfirmed');
   paintAssignments(rows);assignmentPicker.hidden=true;assignmentNotice.textContent=action==='link'?'Assignment linked. No job dispatched.':'Link removed. The actual job is unchanged.';
  }catch(err){
   if(!destroyed&&assignmentCtl===ctl)assignmentNotice.textContent=err?.message==='browser_access_required'?'Use your existing HUD access key to continue.':err?.message==='project_revision_conflict'?'Project changed in another session. Reopen it.':'Link change not confirmed. Reopen the project.';
  }finally{win.clearTimeout(timer);assignmentBusy=false;}
 }
 async function refreshAssignments(){
  if(assignmentBusy||!projectCurrent?.revision||typeof readProjects!=='function')return;
  const id=projectCurrent.id,revision=projectCurrent.revision;
  assignmentCtl?.abort();const ctl=new AbortController();assignmentCtl=ctl;
  const timer=win.setTimeout(()=>ctl.abort(),10000);assignmentNotice.textContent='Reading current job states…';
  try{
   const d=await readProjects(new URLSearchParams({id}),ctl.signal);
   if(destroyed||assignmentCtl!==ctl||projectCurrent?.id!==id)return;
   const rows=projectAssignments(d?.assignments,now());
   if(d?.source!=='private_d1_project_library'||d.project?.id!==id||!rows||!observedTime(d.observed_at,now))throw Error('unconfirmed');
   if(d.project.revision!==revision){assignmentNotice.textContent='Project changed in another session. Reopen it.';return;}
   paintAssignments(rows);assignmentPicker.hidden=true;assignmentNotice.textContent='Job states checked '+time(d.observed_at)+'.';
  }catch{if(!destroyed&&assignmentCtl===ctl)assignmentNotice.textContent='Could not refresh linked job states.';}
  finally{win.clearTimeout(timer);}
 }
 const assignReviewedProject=button(doc,'Advanced reviewed task link',()=>{
  if(!projectCurrent?.revision||projectBusy||assignmentBusy||knowledgeBusy||projectCurrent.stage==='closed')return;
  if(knowledgeDirty||projectDirty){assignmentNotice.textContent='Save the project and any edited notes first.';return;}
  if(assignmentLinks.length>=12){assignmentNotice.textContent='This project has reached its assignment link limit.';return;}
  openAssignment('',{id:projectCurrent.id,revision:projectCurrent.revision,title:projectCurrent.title});
 },'rw-button rw-primary');
 const prepareLinkedAssignment=button(doc,'Describe a new assignment',()=>{
  if(!projectCurrent?.revision||projectBusy||assignmentBusy||knowledgeBusy||projectCurrent.stage==='closed')return;
  if(knowledgeDirty){knowledgeNotice.textContent='Save or discard the note before preparing an assignment.';return;}
  if(projectDirty){assignmentNotice.textContent='Save the current project before preparing an assignment.';return;}
  if(!mountChat){openAsk();return;}
  const title=projectCurrent.title;navigate('ai');const input=aiMount.querySelector('#rvc form textarea');
  if(input&&!input.disabled&&!input.value.trim()){
   input.value='Task:  in project "'+title+'"';input.dispatchEvent(new win.Event('input',{bubbles:true}));input.focus({preventScroll:true});input.setSelectionRange?.(6,6);
  }
 },'rw-button rw-primary');
 const assignmentFind=button(doc,'Find assignment',()=>void searchAssignments());
 const assignmentAdd=button(doc,'Link selected',()=>void updateAssignment('link',assignmentPicker.value));
 assignmentsBox.append(make(doc,'h3','','Linked assignments'),make(doc,'p','rw-source','Link finished results or give the workforce a new outcome. Technical review is internal.'),assignmentRows,prepareLinkedAssignment,button(doc,'Refresh job states',()=>void refreshAssignments()),assignmentQuery,assignmentFind,assignmentPicker,assignmentAdd,assignmentNotice);
 assignmentFind.disabled=typeof readSearch!=='function';assignmentAdd.disabled=typeof changeProjectAssignment!=='function';
 assignmentQuery.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void searchAssignments();}});
 const reportBox=make(doc,'section','rw-project-assignments rw-project-reports');
 const reportRows=make(doc,'div','rw-project-rows'),reportNotice=make(doc,'p','rw-source'),reportPicker=make(doc,'select','rw-project-input');
 reportNotice.setAttribute('role','status');reportPicker.setAttribute('aria-label','Choose saved website report');reportPicker.hidden=true;
 let reportCtl=null,reportBusy=false,reportLinks=[],reportCandidates=[],reportNext=null;
 const reportId=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/,reportHash=/^[a-f0-9]{64}$/;
 const reportTitle=kind=>kind==='website'?'Website inspection':'Search discovery audit';
 const validReport=x=>['website','search-discovery'].includes(x.kind)&&reportId.test(x.report_id)&&reportHash.test(x.sha256)&&Number.isSafeInteger(x.finished_at);
 const reportPath=x=>'/api/hud/tools/report/'+x.kind+'/'+x.report_id+'/'+x.sha256;
 function paintReportLinks(data,id,revision){
  if(data?.source!=='private_d1_project_reports'||data.project_id!==id||data.project_revision!==revision||!Array.isArray(data.links)||data.links.length>12||!data.links.every(validReport))throw Error('invalid report links');
  reportLinks=data.links;reportRows.replaceChildren();
  for(const x of reportLinks){
   const row=make(doc,'div','rw-assignment-row'),name=make(doc,'span','rw-project-name'),actions=make(doc,'span','rw-actions');
   name.append(make(doc,'strong','',reportTitle(x.kind)),make(doc,'small','',time(x.finished_at)+' · exact saved report'));
   const file=linked(doc,'Download JSON',reportPath(x));file.download='';
   actions.append(file,button(doc,'Unlink report',()=>void updateReport('unlink',x)));row.append(name,actions);reportRows.append(row);
  }
  if(!reportLinks.length)reportRows.append(make(doc,'p','rw-muted','No reports linked.'));
 }
 async function loadReportLinks(){
  if(!projectCurrent?.revision||typeof readProjectReports!=='function'||reportBusy)return;
  const id=projectCurrent.id,revision=projectCurrent.revision;reportCtl?.abort();const ctl=new AbortController();reportCtl=ctl;
  const timer=win.setTimeout(()=>ctl.abort(),10000);reportChoose.disabled=true;reportNotice.textContent='Reading linked reports…';
  try{const data=await readProjectReports(id,revision,ctl.signal);if(destroyed||reportCtl!==ctl||projectCurrent?.id!==id||projectCurrent.revision!==revision)return;paintReportLinks(data,id,revision);reportNotice.textContent='';}
  catch{if(!destroyed&&reportCtl===ctl)reportNotice.textContent='Report links unavailable. Reopen this project.';}
  finally{win.clearTimeout(timer);if(reportCtl===ctl)reportChoose.disabled=typeof readToolReports!=='function';}
 }
 async function chooseReports(cursor=null){
  if(!projectCurrent?.revision||reportBusy||typeof readToolReports!=='function')return;
  const id=projectCurrent.id,revision=projectCurrent.revision;reportCtl?.abort();const ctl=new AbortController();reportCtl=ctl;
  const timer=win.setTimeout(()=>ctl.abort(),10000);reportNext=null;reportOlder.hidden=true;reportPicker.hidden=true;reportCandidates=[];reportNotice.textContent='Reading saved reports…';
  try{
   const data=await readToolReports(ctl.signal,cursor);
   if(destroyed||reportCtl!==ctl||projectCurrent?.id!==id||projectCurrent.revision!==revision)return;
   const page=toolReportPage(data);reportNext=page.next;reportOlder.hidden=!reportNext;
   reportCandidates=page.items.map(x=>({kind:x.kind,report_id:x.id,sha256:x.sha256,finished_at:x.finished_at,title:toolReportTitle(x)})).filter(validReport).filter(x=>!reportLinks.some(y=>y.kind===x.kind&&y.report_id===x.report_id));
   reportPicker.replaceChildren();const blank=make(doc,'option','','Choose a saved report');blank.value='';reportPicker.append(blank);
   reportCandidates.forEach((x,i)=>{const o=make(doc,'option','',(x.title||reportTitle(x.kind))+' · '+time(x.finished_at));o.value=String(i);reportPicker.append(o);});
   reportPicker.hidden=false;reportNotice.textContent=reportCandidates.length?'Choose a report, then attach it.':reportNext?'No unlinked reports on this page. Open older reports.':'No unlinked reports on this page.';
  }catch{if(!destroyed&&reportCtl===ctl)reportNotice.textContent='Saved reports unavailable.';}
  finally{win.clearTimeout(timer);}
 }
 async function updateReport(action,x){
  if(reportBusy||projectBusy||assignmentBusy||knowledgeBusy||!projectCurrent?.revision||!x||!validReport(x)||typeof changeProjectReport!=='function')return;
  if(projectDirty||knowledgeDirty){reportNotice.textContent='Save or discard pending edits before linking reports.';return;}
  const id=projectCurrent.id,revision=projectCurrent.revision;reportCtl?.abort();const ctl=new AbortController();reportCtl=ctl;reportBusy=true;
  const timer=win.setTimeout(()=>ctl.abort(),10000);reportNotice.textContent='Saving report reference…';
  try{
   const data=await changeProjectReport({action,project_id:id,project_revision:revision,kind:x.kind,report_id:x.report_id,sha256:x.sha256},ctl.signal);
   if(destroyed||reportCtl!==ctl||projectCurrent?.id!==id||projectCurrent.revision!==revision)return;
   paintReportLinks(data,id,revision);reportPicker.hidden=true;reportNext=null;reportOlder.hidden=true;reportNotice.textContent=action==='link'?'Report attached. No model or scan was run.':'Reference removed. The saved report remains in Files.';
  }catch(err){if(!destroyed&&reportCtl===ctl)reportNotice.textContent=err?.message==='browser_access_required'?'Use your existing HUD access key to continue.':'Link not confirmed. Reopen the project or refresh reports.';}
  finally{win.clearTimeout(timer);reportBusy=false;}
 }
 const reportChoose=button(doc,'Find saved reports',()=>void chooseReports()),reportOlder=button(doc,'Older reports',()=>{if(reportNext)void chooseReports(reportNext);}),reportAdd=button(doc,'Attach selected report',()=>{if(!reportPicker.hidden&&reportPicker.value!=='')void updateReport('link',reportCandidates[Number(reportPicker.value)]);});
 reportOlder.hidden=true;reportChoose.disabled=typeof readToolReports!=='function';reportAdd.disabled=typeof changeProjectReport!=='function';
 reportBox.append(make(doc,'h3','','Website evidence'),make(doc,'p','rw-source','Attach exact saved reports to this project for review or export. No external upload or model access.'),reportRows,reportChoose,reportOlder,reportPicker,reportAdd,reportNotice);
 const knowledgeBox=make(doc,'section','rw-project-assignments rw-project-knowledge');
 const knowledgeRows=make(doc,'div','rw-project-rows'),knowledgeNotice=make(doc,'p','rw-source');
 knowledgeNotice.setAttribute('role','status');
 const knowledgeForm=make(doc,'form','rw-project-form');knowledgeForm.hidden=true;
 const knowledgeKind=make(doc,'select','rw-project-input');knowledgeKind.setAttribute('aria-label','Knowledge type');
 for(const [v,name] of Object.entries(KNOWLEDGE_KINDS)){const option=make(doc,'option','',name);option.value=v;knowledgeKind.append(option);}
 const knowledgeTitle=make(doc,'input','rw-project-input');knowledgeTitle.maxLength=100;knowledgeTitle.required=true;knowledgeTitle.setAttribute('aria-label','Knowledge title');
 const knowledgeBody=make(doc,'textarea','rw-project-input');knowledgeBody.rows=4;knowledgeBody.maxLength=1200;knowledgeBody.required=true;knowledgeBody.setAttribute('aria-label','Knowledge note');
 const knowledgeSave=make(doc,'button','rw-button rw-primary','Save knowledge');knowledgeSave.type='submit';
 const knowledgeCancel=button(doc,'Discard note edits',()=>{if(!knowledgeBusy){knowledgeDirty=false;knowledgeForm.hidden=true;knowledgeCurrent=null;knowledgeNotice.textContent='';}});
 const knowledgeRemove=button(doc,'Remove note',()=>{if(knowledgeBusy||!knowledgeCurrent?.revision)return;
  if(!knowledgeDeleteArmed){knowledgeDeleteArmed=true;knowledgeRemove.textContent='Confirm removal';knowledgeNotice.textContent='Remove this note from the private knowledge and future handoffs?';return;}
  void mutateKnowledge('delete');
 });
 const knowledgeActions=make(doc,'div','rw-actions');knowledgeActions.append(knowledgeSave,knowledgeRemove,knowledgeCancel);
 for(const [label,input] of [['Kind',knowledgeKind],['Title',knowledgeTitle],['Private note',knowledgeBody]]){const wrap=make(doc,'label','rw-project-field',label);wrap.append(input);knowledgeForm.append(wrap);}
 knowledgeForm.append(knowledgeActions);
 let knowledgeCurrent=null,knowledgeDirty=false,knowledgeBusy=false,knowledgeCtl=null,knowledgeDeleteArmed=false;
 function editKnowledge(note){
  if(knowledgeBusy||projectBusy)return;projectReferenceDetails.open=true;
  if(knowledgeDirty){knowledgeNotice.textContent='Save or discard the current note first.';return;}
  knowledgeCurrent=note?structuredClone(note):{id:win.crypto.randomUUID(),revision:0,kind:'decision',title:'',body:''};
  knowledgeKind.value=knowledgeCurrent.kind;knowledgeTitle.value=knowledgeCurrent.title;knowledgeBody.value=knowledgeCurrent.body;
  knowledgeForm.hidden=false;knowledgeDirty=!note;knowledgeDeleteArmed=false;knowledgeRemove.hidden=!knowledgeCurrent.revision;knowledgeRemove.textContent='Remove note';knowledgeTitle.focus();
 }
 function paintKnowledge(notes){
  newKnowledge.disabled=typeof changeProjectKnowledge!=='function'||notes.length>=24;
  knowledgeRows.replaceChildren();for(const note of notes){
   const row=make(doc,'div','rw-assignment-row'),name=make(doc,'span','rw-project-name');
   name.append(make(doc,'strong','',note.title),make(doc,'small','',KNOWLEDGE_KINDS[note.kind]+' · '+time(note.updated_at)));
   row.append(name,button(doc,'Read / edit',()=>editKnowledge(note)));knowledgeRows.append(row);
  }
  if(!notes.length)knowledgeRows.append(make(doc,'p','rw-muted','No knowledge entries saved.'));
 }
 async function mutateKnowledge(action){
  if(knowledgeBusy||projectBusy||assignmentBusy||!projectCurrent?.revision||!knowledgeCurrent||typeof changeProjectKnowledge!=='function')return;
  if(projectDirty){knowledgeNotice.textContent='Save the project plan before editing its knowledge.';return;}
  const id=projectCurrent.id,revision=projectCurrent.revision,noteId=knowledgeCurrent.id;
  const body={action,id:noteId,project_id:id,project_revision:revision,base_revision:knowledgeCurrent.revision,...(action==='save'?{kind:knowledgeKind.value,title:knowledgeTitle.value.trim(),body:knowledgeBody.value.trim()}:{})};
  if(action==='save'&&(!body.title||!body.body)){knowledgeNotice.textContent='Enter a title and note.';return;}
  knowledgeCtl?.abort();const ctl=new AbortController();knowledgeCtl=ctl;knowledgeBusy=true;
  const controls=[...knowledgeForm.elements].map(x=>[x,x.disabled]);for(const [x] of controls)x.disabled=true;
  const timer=win.setTimeout(()=>ctl.abort(),10000);knowledgeNotice.textContent='Saving private knowledge…';
  try{
   const d=await changeProjectKnowledge(body,ctl.signal);
   if(destroyed||knowledgeCtl!==ctl||projectCurrent?.id!==id)return;
   const notes=projectKnowledge(d?.notes,now()),saved=notes?.find(x=>x.id===noteId);
   if(d?.source!=='private_d1_project_knowledge'||d.project_id!==id||d.project_revision!==revision||!notes||
    (action==='delete'?!!saved:!saved||saved.revision!==body.base_revision+1||saved.kind!==body.kind||saved.title!==body.title||saved.body!==body.body))throw Error('knowledge_unconfirmed');
   paintKnowledge(notes);knowledgeCurrent=null;knowledgeDirty=false;knowledgeForm.hidden=true;knowledgeDeleteArmed=false;
   knowledgeNotice.textContent=action==='delete'?'Note removed.':'Private knowledge saved. No model or external service was contacted.';
  }catch(err){if(!destroyed&&knowledgeCtl===ctl)knowledgeNotice.textContent=err?.message==='browser_access_required'?'Use your existing HUD access key to continue.':'Knowledge change not confirmed. Your edits remain; reopen if another session changed it.';}
  finally{win.clearTimeout(timer);knowledgeBusy=false;for(const [x,disabled] of controls)x.disabled=disabled;}
 }
 knowledgeForm.addEventListener('input',()=>{knowledgeDirty=true;knowledgeDeleteArmed=false;knowledgeRemove.textContent='Remove note';});
 knowledgeForm.addEventListener('submit',e=>{e.preventDefault();void mutateKnowledge('save');});
 const newKnowledge=button(doc,'New knowledge entry',()=>editKnowledge(null),'rw-button rw-primary');
 newKnowledge.disabled=typeof changeProjectKnowledge!=='function';
 const handoffDownload=linked(doc,'Download current private handoff','#');handoffDownload.download='';
 const packetDownload=linked(doc,'Download project files (ZIP)','#');packetDownload.download='';
 knowledgeBox.append(make(doc,'h3','','Project knowledge'),make(doc,'p','rw-source','Save up to 24 decisions, requirements, context and risks. Do not store passwords or API keys. Nothing is sent to AI. The private handoff contains the latest saved plan, notes and recorded job states.'),knowledgeRows,newKnowledge,handoffDownload,knowledgeForm,knowledgeNotice);
 const projectSave=make(doc,'button','rw-button rw-primary','Save project');projectSave.type='submit';
 const projectDiscard=button(doc,'Discard unsaved edits',()=>{if(projectBusy||knowledgeBusy)return;if(knowledgeDirty){knowledgeNotice.textContent='Save or discard the note before reopening the project.';return;}if(projectCurrent?.revision)void showProject(projectCurrent.id,true);else{projectDirty=false;projectEdit.hidden=true;projectCurrent=null;}});
 const editorActions=make(doc,'div','rw-actions');editorActions.append(projectSave,projectDiscard);
 projectForm.append(projectFields,milestonesBox,make(doc,'h3','','Linked deliverable'),artifactLabel,projectArtifact,editorActions,projectNotice,projectHistory);
 const terminalFiles=mountProjectTerminalFiles({doc,make,linked,icon});
 projectOverviewActions.append(packetDownload);
 const docLinks=mountProjectDocumentLinks({doc,win,make,button,linked,readOwnerDocuments,canWrite:()=>!projectDirty&&!projectBusy&&!assignmentBusy&&!knowledgeDirty&&!knowledgeBusy&&!reportBusy});
 const fillPlan=p=>{projectTitle.value=p.title;projectObjective.value=p.objective;projectNext.value=p.next_action;projectStage.value=p.stage;projectPriority.value=p.priority;milestones.load(p.milestones);};
 const revisions=mountProjectRevisions({doc,win,make,button,canStage:p=>projectCurrent?.id===p.id&&projectCurrent.revision===p.revision&&!projectDirty&&!projectBusy&&!knowledgeDirty&&!knowledgeBusy&&!assignmentBusy&&!reportBusy&&!docLinks.isBusy(),stagePlan:p=>{projectPlanDetails.open=true;fillPlan(p);projectDirty=true;projectNotice.textContent='Earlier plan staged. Save as a new revision.';projectTitle.focus({preventScroll:true});}});
 projectPlanDetails.append(projectForm,revisions.box);projectAssignmentsDetails.append(assignmentsBox);projectReferenceDetails.append(knowledgeBox,reportBox,docLinks.box);
 projectEdit.append(projectEditorTitle,projectOverview,terminalFiles.box,projectPlanDetails,projectAssignmentsDetails,projectReferenceDetails);projectEdit.hidden=true;
 projectForm.addEventListener('input',()=>{projectDirty=true;});
 function renderProject(p,history=[],assignments=null,notes=[]){
  terminalFiles.clear();projectCurrent=structuredClone(p);projectHistoryRows=history;projectDirty=false;projectRequest=null;artifactDisplay=null;projectEdit.hidden=false;projectEdit.inert=false;projectEdit.removeAttribute('aria-busy');
  projectEditorTitle.textContent=p.revision?p.title:'Create project';projectEditorTitle.dataset.rev=p.revision;markProjectSelection(projectRows,p.id);
  projectOverview.hidden=!p.revision;projectOverviewText.textContent=p.revision?p.objective:'';projectPlanDetails.open=!p.revision;projectAssignmentsDetails.open=false;projectReferenceDetails.open=false;projectAssignmentsDetails.hidden=projectReferenceDetails.hidden=!p.revision;
  fillPlan(p);projectStage.disabled=p.revision===0;revisions.load(p,history);
  projectArtifactRead?.abort();artifactPicker.hidden=true;artifactSearch.hidden=true;artifactSearch.value='';paintProjectArtifact();
  projectHistory.textContent=history.length?'Recent saved revisions: '+history.map(x=>'#'+x.revision+' · '+PROJECT_STAGES[x.stage]+' · '+time(x.updated_at)).join('  /  '):'First save begins the version history.';
  assignmentCtl?.abort();assignmentCtl=null;assignmentPicker.hidden=true;assignmentQuery.value='';
  assignmentsBox.hidden=!p.revision;prepareLinkedAssignment.disabled=assignReviewedProject.disabled=p.stage==='closed';assignmentNotice.textContent='';
  if(assignments!==null)paintAssignments(assignments);
  else{paintAssignments([]);if(p.revision)assignmentNotice.textContent='Reopen the project to refresh its linked assignments.';}
  knowledgeCtl?.abort();knowledgeCtl=null;knowledgeForm.hidden=true;knowledgeCurrent=null;knowledgeDirty=false;knowledgeDeleteArmed=false;
  knowledgeBox.hidden=!p.revision;knowledgeNotice.textContent='';handoffDownload.href='/api/hud/projects/handoff?'+new URLSearchParams({id:p.id});packetDownload.href='/api/hud/projects/delivery-packet?'+new URLSearchParams({id:p.id,revision:p.revision});paintKnowledge(notes);
  reportCtl?.abort();reportCtl=null;reportRows.replaceChildren();reportLinks=[];reportCandidates=[];reportNext=null;reportOlder.hidden=true;reportPicker.hidden=true;reportNotice.textContent='';reportBox.hidden=!p.revision;if(p.revision)void loadReportLinks();
  void docLinks.load(p);projectNotice.textContent='';projectSave.disabled=typeof saveProject!=='function';
 }
 function canSwitch(){if(projectBusy||assignmentBusy||knowledgeBusy||reportBusy||docLinks.isBusy())return false;if(knowledgeDirty){projectReferenceDetails.open=true;knowledgeNotice.textContent='Save or discard the knowledge note before switching projects.';return false;}if(projectDirty){projectPlanDetails.open=true;projectNotice.textContent='Save or discard your unsaved edits before opening another project.';return false;}return true;}
 function newProject(){
  if(!canSwitch())return;projectRead?.abort();projectRead=null;
  renderProject({id:win.crypto.randomUUID(),revision:0,title:'',objective:'',next_action:'',stage:'draft',priority:'normal',milestones:[],artifact:null});projectDirty=true;projectTitle.focus();
 }
 function stageSavedIdea(entry,action){
  const idea=ideaProjectFields(entry);if(!idea||!controlsOwner)return false;
  if(action==='file')return preparePrivateTextFromChat(idea.text,'idea');
  if(action!=='project'||!idea.project||typeof saveProject!=='function'||!canSwitch())return false;
  projectRead?.abort();projectRead=null;
  renderProject({id:win.crypto.randomUUID(),revision:0,...idea.project,next_action:'',stage:'draft',priority:'normal',milestones:[],artifact:null});
  projectDirty=true;navigate('projects');projectNotice.textContent='Saved idea copied into this project. Save the project to keep it; no task or AI request started.';projectTitle.focus({preventScroll:true});return true;
 }
 async function showProject(id,force=false,noteId=null){
  if(!force&&!canSwitch())return;projectRead?.abort();const ctl=new AbortController();projectRead=ctl;projectEdit.inert=true;projectEdit.setAttribute('aria-busy','true');
  reportCtl?.abort();reportCtl=null;reportBox.hidden=true;
  projectStatus.textContent='Reading project…';const timer=win.setTimeout(()=>ctl.abort(),10000);
  try{
   const d=await readProjects(new URLSearchParams({id}),ctl.signal);
   if(projectRead!==ctl||destroyed)return;
   if(d?.source!=='private_d1_project_library'||!projectDetails(d.project)||d.project.id!==id||!Array.isArray(d.history)||d.history.length>12||d.history.some(x=>!Number.isSafeInteger(x.revision)||!Object.hasOwn(PROJECT_STAGES,x.stage)||!Number.isSafeInteger(x.updated_at)))throw Error('invalid project');
   const rows=projectAssignments(d.assignments,now()),notes=projectKnowledge(d.knowledge,now());if(!rows||!notes)throw Error('invalid project context');
   renderProject(d.project,d.history,rows,notes);terminalFiles.load(d.terminal_files,d.website_preview,d.python_files,d.social_content_preview,d.actions,d.project.revision,d.portfolio_preview,d.recovered_files,d.motion_portfolio,d.reviewed_business_files,d.quote,d.creative_worksheets,d.media_workbook,d.service_catalog);projectStatus.textContent='Project loaded from private cloud.';
   if(noteId){const note=notes.find(n=>n.id===noteId);if(note){editKnowledge(note);knowledgeBox.scrollIntoView({block:'start'});}
    else{projectReferenceDetails.open=true;knowledgeNotice.textContent='This note is no longer in the current project.';knowledgeBox.scrollIntoView({block:'start'});}}
   else if(!force)focusProjectHeading(projectEditorTitle,win);
   return true;
  }catch{if(projectRead===ctl&&!destroyed){projectStatus.textContent='Project unavailable. Try opening it again.';reportBox.hidden=!projectCurrent?.revision;if(projectCurrent?.revision)void loadReportLinks();}}
  finally{win.clearTimeout(timer);if(projectRead===ctl){projectRead=null;projectEdit.inert=false;projectEdit.removeAttribute('aria-busy');}}
 }
 const agenda=mountProjectAgenda({doc,make,button,now,openProject:showProject});
 let projectListController=null;
 async function loadProjects(){
  if(destroyed||typeof readProjects!=='function')return;projectListController?.abort();
  const ctl=new AbortController();projectListController=ctl;const timer=win.setTimeout(()=>ctl.abort(),10000);
  agenda.clear();projectStatus.textContent='Reading private project library…';
  try{
   const d=projectIndex(await readProjects(new URLSearchParams(),ctl.signal),now());
   if(projectListController!==ctl||destroyed)return;if(!d)throw Error('invalid list');
   agenda.load(d);projectStatus.textContent=d.items.length?'Your saved projects':'No projects saved';
   projectRows.replaceChildren(...(d.items.length?d.items.map(p=>{
    const b=button(doc,'',()=>void showProject(p.id),'rw-project-row');b.dataset.projectId=p.id;
    const name=make(doc,'span','rw-project-name');name.append(make(doc,'strong','',p.title),make(doc,'small','',projectListLabel(d,p)));
    b.append(name,make(doc,'span','rw-project-stage',PROJECT_STAGES[p.stage]),make(doc,'span','rw-project-chevron','›'));return b;
   }):[make(doc,'p','rw-muted','No projects yet. Create one to begin.')]));markProjectSelection(projectRows,projectCurrent?.id);
  }catch{if(projectListController===ctl&&!destroyed){if(projectRows.querySelector?.('[data-project-id]')){projectStatus.textContent='Private project library refresh unavailable; showing last known projects.';}else{projectStatus.textContent='Private project library unavailable.';projectRows.replaceChildren();}}}
  finally{win.clearTimeout(timer);}
 }
 projectForm.addEventListener('submit',async event=>{
  event.preventDefault();if(projectBusy||projectRead||assignmentBusy||knowledgeBusy||reportBusy||!projectCurrent||typeof saveProject!=='function')return;
  if(knowledgeDirty){knowledgeNotice.textContent='Save or discard the note before saving the project.';return;}
  const data={id:projectCurrent.id,base_revision:projectCurrent.revision,title:projectTitle.value.trim(),objective:projectObjective.value.trim(),next_action:projectNext.value.trim(),priority:projectPriority.value,stage:projectStage.value,
   milestones:milestones.read(),artifact:projectCurrent.artifact};
  const signature=JSON.stringify(data);
  if(projectRequest?.signature!==signature)projectRequest={signature,id:win.crypto.randomUUID()};
  projectBusy=true;const controls=[...projectForm.elements].map(x=>[x,x.disabled]);for(const [x] of controls)x.disabled=true;
  projectNotice.textContent='Saving private project revision…';const ctl=new AbortController(),timer=win.setTimeout(()=>ctl.abort(),10000);
  try{
   const r=await saveProject({...data,request_id:projectRequest.id},ctl.signal);
   if(r?.source!=='private_d1_project_library'||!projectDetails(r.project)||r.project.id!==data.id||r.project.revision!==data.base_revision+1||JSON.stringify(r.project.milestones)!==JSON.stringify(data.milestones))throw Error('save_unconfirmed');
   const rows=projectAssignments(r.assignments,now()),notes=projectKnowledge(r.knowledge,now());if(!rows||!notes)throw Error('save_unconfirmed');
   if(!destroyed){const reopened=await showProject(r.project.id,true);if(!destroyed){if(!reopened)renderProject(r.project,[{revision:r.project.revision,stage:r.project.stage,updated_at:r.project.updated_at},...projectHistoryRows.filter(x=>x.revision<r.project.revision)].slice(0,12),rows,notes);if(projectCurrent?.id===r.project.id){projectPlanDetails.open=true;projectNotice.textContent='Saved revision '+r.project.revision+'. No job dispatched.';}void loadProjects();}}
  }catch(err){if(!destroyed)projectNotice.textContent=err?.message==='browser_access_required'?'Use your existing HUD access key to save this project.':err?.message==='project_revision_conflict'?'Another session changed this project. Your edits are still here. Copy them before discarding and reopening.':err?.message==='artifact_unverified'?'The linked deliverable could not be verified. Choose another or unlink it.':'Save not confirmed. Retry the same edit or reopen the project.';}
  finally{win.clearTimeout(timer);projectBusy=false;for(const [x,disabled] of controls)x.disabled=disabled;projectStage.disabled=projectCurrent?.revision===0;milestoneAdd.disabled=milestonesList.children.length>=8;}
 });
 const newProjectButton=button(doc,'New project',newProject,'rw-button rw-primary');newProjectButton.disabled=typeof saveProject!=='function';
 projectActions.append(newProjectButton,button(doc,'Refresh',()=>void loadProjects()));
 projectLibrary.append(projectActions,projectStatus,agenda.box,mountProjectLayout(doc,make,projectRows,projectEdit));
 const sharedMission=group(doc,'SHARED ROVOR PLAN','Current engineering mission','The same repository task used by engineering agents. The recorded roadmap is not proof of workforce execution.');
 sharedMission.classList.add('rw-shared-mission');
 const missionStatus=make(doc,'p','rw-source','Loading the pinned repository plan…');missionStatus.setAttribute('role','status');
 const missionBody=make(doc,'div','rw-shared-mission-body'),missionRefresh=button(doc,'Refresh shared plan',async()=>{
  missionRefresh.disabled=true;try{await refreshEngineering?.();}finally{missionRefresh.disabled=false;renderEngineering();}
 });
 missionRefresh.disabled=typeof refreshEngineering!=='function';
 const missionTools=make(doc,'div','rw-actions');missionTools.append(missionRefresh);
 sharedMission.append(missionStatus,missionBody,missionTools);
 const sourceReview=group(doc,'SOURCE REVIEW','Compare deployed source','Read the reviewed deployment snapshot and current pinned public GitHub source. Whole-file SHA-256 comparison, with bounded text excerpts. No model or repository write.');
 const sourceSelect=make(doc,'select','rw-project-input');sourceSelect.setAttribute('aria-label','Source file to compare');
 for(const [file,label] of SOURCE_REVIEW_FILES){const option=make(doc,'option','',label);option.value=file;sourceSelect.append(option);}
 const sourceStatus=make(doc,'p','rw-source','Choose a file and compare.');sourceStatus.setAttribute('role','status');
 const sourceResult=make(doc,'div','rw-source-compare-results');let sourceCtl=null;
 function resetSource(){sourceCtl?.abort();sourceCtl=null;sourceResult.replaceChildren();sourceStatus.textContent='Choose a file and compare.';sourceButton.disabled=typeof readDeployedSource!=='function'||typeof readPublicSource!=='function';}
 const sourceButton=button(doc,'Compare source revisions',async()=>{
  const state=getEngineering(),sha=state?.sha,file=sourceSelect.value;
  if(state?.mode!=='verified'||!/^[a-f0-9]{40}$/.test(sha||'')||!Number.isSafeInteger(state.updated)||now()-state.updated>600000){
   sourceResult.replaceChildren();sourceStatus.textContent='Refresh the shared plan to verify current main first.';return;
  }
  sourceCtl?.abort();const ctl=new AbortController();sourceCtl=ctl;sourceButton.disabled=true;
  sourceResult.replaceChildren();sourceStatus.textContent='Comparing the two pinned files…';
  const timeout=win.setTimeout(()=>ctl.abort(),15000);
  try{
   const [deployed,current]=await Promise.all([readDeployedSource(file,ctl.signal),readPublicSource(file,sha,ctl.signal)]);
   if(sourceCtl!==ctl||destroyed)return;
   const comparison=sourceComparison(deployed,current,file,sha);if(!comparison)throw Error('source_unverified');
   sourceStatus.textContent=comparison.same?'Identical full-file digest at both checked revisions.':'Different full-file digests; review the exact GitHub revisions before changing anything.';
   if(deployed.commit===current.commit&&!comparison.same)sourceStatus.textContent='Integrity mismatch at the same commit. Do not trust this comparison.';
   for(const [label,item] of [['Deployed checkout',deployed],['Pinned public main',current]]){
    const tile=make(doc,'section','rw-source-compare-file'),link=linked(doc,'Open full pinned file ↗',comparison.source+item.commit+'/'+file);
    link.target='_blank';link.rel='noopener noreferrer';
    tile.append(make(doc,'h3','',label),make(doc,'p','rw-source',item.commit.slice(0,12)+' · '+item.bytes.toLocaleString()+' bytes'),make(doc,'code','rw-source-digest',item.sha256),
      make(doc,'p','rw-source',item.truncated?'First 1,800 characters only':'Complete text'),make(doc,'pre','rw-source-excerpt',item.text),link);sourceResult.append(tile);
   }
  }catch{if(sourceCtl===ctl&&!destroyed)sourceStatus.textContent='Comparison unavailable. Both pinned fingerprints are required; no result is assumed.';}
  finally{win.clearTimeout(timeout);if(sourceCtl===ctl){sourceCtl=null;sourceButton.disabled=false;}}
 },'rw-button rw-primary');sourceButton.disabled=typeof readDeployedSource!=='function'||typeof readPublicSource!=='function';
 sourceSelect.addEventListener('change',resetSource);
 const sourceControls=make(doc,'div','rw-actions');sourceControls.append(sourceButton,linked(doc,'Prepare approved CSS task','/workforce-review.html#first-pr'));
 const sourceDetails=make(doc,'details','rw-source-review');sourceDetails.append(make(doc,'summary','','Inspect repository source'),sourceReview);
 sourceReview.append(sourceSelect,sourceControls,sourceStatus,sourceResult);
 projects.append(projectLibrary,projectStart);
 let currentMission=null;
 function renderMission(m){
  if(!m){
   currentMission=null;missionBody.replaceChildren();missionStatus.textContent='Pinned plan unavailable. Refresh to verify the current source; no cached goal is assumed.';return;
  }
  if(currentMission?.sha===m.sha)return;
  currentMission=m;missionBody.replaceChildren();
  missionStatus.textContent='GitHub revision '+m.sha.slice(0,10)+' · ledger updated '+time(Date.parse(m.updatedAt))+' · '+m.status;
  const objective=make(doc,'h3','rw-shared-goal',m.title),next=make(doc,'section','rw-shared-next');
  next.append(make(doc,'p','rw-kicker','NEXT UNFINISHED ACTION'),make(doc,'p','',m.nextAction));
  const acceptance=make(doc,'details','rw-shared-acceptance'),acceptSummary=make(doc,'summary','','What must be true before this is complete');
  acceptance.append(acceptSummary,make(doc,'p','rw-muted',m.acceptance));
  const actions=make(doc,'div','rw-actions'),source=linked(doc,'Open exact source ↗',m.source);
  source.target='_blank';source.rel='noopener noreferrer';
  const handoff=make(doc,'details','rw-shared-handoff'),handoffField=make(doc,'textarea','rw-project-input');
  handoffField.readOnly=true;handoffField.rows=9;handoffField.value=engineeringHandoff(m);handoffField.setAttribute('aria-label','Public engineering handoff');
  const copyState=make(doc,'p','rw-source');copyState.setAttribute('role','status');
  const copy=button(doc,'Copy handoff',async()=>{
   if(currentMission?.sha!==m.sha)return;
   handoff.open=true;
   try{await win.navigator.clipboard.writeText(handoffField.value);copyState.textContent='Copied the exact public plan. Paste it into your other engineering chat.';}
   catch{handoffField.focus();handoffField.select();copyState.textContent='Select and copy the handoff text below.';}
  },'rw-button rw-primary');
  actions.append(copy);
  if(typeof stageChatContext==='function'){
   const askPlan=button(doc,'Ask AI about this plan',()=>{
    if(currentMission?.sha!==m.sha)return;
    const prompt=publicMissionPrompt(m);
    if(!prompt){copyState.textContent='The pinned plan could not be verified.';return;}
    openPublicContext(prompt);
   },'rw-button rw-primary');
   actions.append(askPlan);
  }
  actions.append(source);
  handoff.append(make(doc,'summary','','Read or select shared handoff'),make(doc,'p','rw-muted','Public repository plan only. No private project notes, chat or credentials. Nothing is sent automatically.'),handoffField,copyState);
  const register=make(doc,'details','rw-shared-register');
  const total=m.roadmap.reduce((n,g)=>n+g.features.length,0);
  register.append(make(doc,'summary','','Product roadmap · '+total+' acceptance criteria'),make(doc,'p','rw-muted',m.scope),make(doc,'p','rw-source','Recorded source plan '+m.revision+'; check live evidence separately.'));
  for(const g of m.roadmap){
   const phase=make(doc,'details','rw-shared-phase');phase.append(make(doc,'summary','',g.gate+' · '+g.features.length));
   for(const f of g.features){
    const entry=make(doc,'article','rw-shared-feature');
    entry.append(make(doc,'h4','',f.goal),make(doc,'p','rw-source','Recorded state: '+f.recordedState),make(doc,'p','rw-muted','Acceptance: '+f.acceptance));phase.append(entry);
   }register.append(phase);
  }
  missionBody.append(objective,next,acceptance,actions,handoff,register);
 }

 const work=views.get('work'),workCard=group(doc,'LIVE STATUS','Job status'),workLedger=make(doc,'div','rw-ledger');
 const workReview=followInWorkspace(linked(doc,'Open results →','/#workspace=files','rw-button'),followPriority);
 const workActions=make(doc,'div','rw-actions');workActions.append(button(doc,'Redirect priorities in chat',()=>openTaskComposer(),'rw-button rw-primary'),workReview);workCard.append(workLedger,addWorkforceControls(),workActions);
 const taskCard=group(doc,'ENGINEERING','Repository task queue','Find the next verified source task without confusing claims with execution.');
 taskCard.append(button(doc,'Open task queue →',()=>openNative('tasks')),button(doc,'Search commands →',()=>openNative('command')));
 const assignmentDigest=async text=>Array.from(new Uint8Array(await win.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join('');
 const autonomousWork=group(doc,'AUTONOMOUS WORK','Autonomous assignments','Walter prioritizes and assigns work from your projects without needing you to supply tasks.');
 const autonomousState=make(doc,'p','rw-source','Reading current workforce state…');autonomousState.setAttribute('role','status');
 autonomousWork.append(autonomousState,button(doc,'Request a result or redirect',()=>openTaskComposer(),'rw-button rw-primary'));
 // Advanced exact packet tools stay optional.
 const advancedSource=make(doc,'details','rw-advanced-source');
 advancedSource.append(make(doc,'summary','','Advanced source task controls'),make(doc,'p','rw-muted','Inspect or queue exact reviewed repository packets only when this specific workflow is needed.'),
  button(doc,'Review exact repository tasks',()=>openAssignment(),'rw-button'));
 taskCard.append(advancedSource);
 work.append(workCard,autonomousWork);
 const activity=views.get('activity'),activityCard=group(doc,'SOURCE EVIDENCE','Engineering activity','View the existing GitHub-backed revision history and task updates.');
 const recent=group(doc,'UPDATES','Latest workforce activity'),recentRows=make(doc,'div','rw-job-list');
 const recentMeta=make(doc,'p','rw-source');recent.append(recentMeta,recentRows,button(doc,'See all workforce activity',()=>navigate('activity')));
 recent.classList.add('rd-recent');
 overview.append(recent);
 overview.append(accessRow);
 const jobFeed=group(doc,'SUPERVISOR','Workforce activity','Walter handles internal reviews. Full history is available below.');
 const filter=make(doc,'select','rw-job-filter');filter.setAttribute('aria-label','Filter workforce activity');
 for(const [id,label] of [['summary','Walter summary'],['all','Work history'],['active','Queued or in progress'],['result','Saved results'],['problem','Failed or uncertain']]){
  const option=make(doc,'option','',label);option.value=id;filter.append(option);
 }
 filter.value='summary';
 const jobRows=make(doc,'div','rw-job-list'),jobMeta=make(doc,'p','rw-source'),inboxBoundary=make(doc,'p','rw-source');inboxBoundary.setAttribute('role','status');inboxBoundary.hidden=true;jobFeed.append(filter,jobMeta,jobRows,button(doc,'Open files',()=>navigate('files')));
 let lastTimeline=null;const paintedJobLists=new WeakMap();
 const files=views.get('files'),filePanel=group(doc,'RESULTS','Saved deliverables','Finished work first. Earlier drafts are under All saved work.');
 const fileFilters=make(doc,'div','rw-file-filter'),readyFiles=button(doc,'Ready to open',()=>setFileView('ready')),allFiles=button(doc,'All saved work',()=>setFileView('all'));readyFiles.setAttribute('aria-pressed','true');allFiles.setAttribute('aria-pressed','false');fileFilters.setAttribute('role','group');fileFilters.setAttribute('aria-label','Saved work view');fileFilters.append(readyFiles,allFiles);
 const fileSearch=make(doc,'input','rw-search');fileSearch.type='search';fileSearch.maxLength=80;fileSearch.placeholder='Search files';fileSearch.setAttribute('aria-label','Search saved deliverables');
 const fileMeta=make(doc,'p','rw-source'),fileRows=make(doc,'div','rw-file-list');fileMeta.setAttribute('role','status');
 const fileNav=make(doc,'div','rw-actions'),previousFilePage=button(doc,'Previous',()=>{if(fileStack.length>1){fileStack.pop();void loadFiles();}}),nextFilePage=button(doc,'Next',()=>{if(filePage?.next){fileStack.push(filePage.next);void loadFiles();}}),refreshFiles=button(doc,'Refresh',()=>{fileStack=[null];void loadFiles();});
 fileNav.append(previousFilePage,nextFilePage,refreshFiles);previousFilePage.disabled=true;nextFilePage.disabled=true;
 const preview=group(doc,'SAVED ORIGINAL','Preview'),previewName=make(doc,'p','rw-source'),previewBody=make(doc,'pre','rw-file-preview'),previewImage=make(doc,'img','rw-file-artwork'),previewClose=button(doc,'Close preview',()=>closePreview(true));
 const previewCopy=button(doc,'Edit private copy',()=>{if(!previewCopy.disabled&&ownerReady&&ownerCapacity&&preparePrivateTextFromChat(previewBody.textContent,'deliverable',previewCopy.dataset.job))ownerCreate.scrollIntoView({block:'nearest'});else previewName.textContent='Finish your current document or refresh private storage.';},'rw-button rw-primary');previewCopy.disabled=true;
 previewBody.setAttribute('tabindex','0');previewImage.hidden=true;previewImage.alt='';preview.append(previewName,previewImage,previewBody,previewCopy,previewClose);preview.hidden=true;
 filePanel.append(fileFilters,fileSearch,fileMeta,fileRows,fileNav,preview);
 const storage=group(doc,'CLOUD STORAGE','External file storage','These records are stored in the private ROVOR ledger. Drive and TeraBox storage are not verified; no storage capacity is reported.');
 storage.append(button(doc,'Open saved image library',()=>navigate('creative')));files.append(filePanel,storage);
 const toolFiles=mountToolReportLibrary({doc,win,group,make,button,linked,icon,time,readToolReports,readToolReport,isActive:()=>current==='files',isDestroyed:()=>destroyed,openWebsite:()=>navigate('website')});
 files.insertBefore(toolFiles.root,storage);
 const appFilePanel=group(doc,'APPS','Saved apps','Open a working private app or download its standalone HTML. App entries remain on this device.'),appFiles=mountNativeAppLibrary({host:appFilePanel,isActive:()=>!destroyed&&current==='files'});
 // Keep Saved apps inside the Library group; the Files switcher owns four base sections.
 appFilePanel.classList.add('rw-saved-apps');filePanel.append(appFilePanel);
 const ownerFiles=group(doc,'OWNER DOCUMENTS','Private text files','Save small UTF-8 text documents to this existing private cloud workspace. Only the owner can create, read, upload or remove them. No model receives them.');ownerFiles.classList.add('rw-owner-documents');
 const ownerMeta=make(doc,'p','rw-source'),ownerNotice=make(doc,'p','rw-source'),ownerRows=make(doc,'div','rw-file-list');
 let ownerArchiveMode=false;
 const ownerArchiveToggle=button(doc,'Show only saved chats',()=>{if(ownerMutation)return;ownerArchiveMode=!ownerArchiveMode;closeOwnerPreview();void loadOwnerFiles();});
 ownerMeta.setAttribute('role','status');ownerNotice.setAttribute('role','status');
 const pickFile=make(doc,'input','rw-project-input');pickFile.type='file';pickFile.accept='.txt,.md,.json';pickFile.setAttribute('aria-label','Choose private text document');
 const ownerForm=make(doc,'form','rw-project-form');ownerForm.hidden=true;
 const saveOwnerFile=make(doc,'button','rw-button rw-primary','Save selected document');saveOwnerFile.type='submit';saveOwnerFile.disabled=true;
 const ownerRefresh=button(doc,'Refresh private documents',()=>void loadOwnerFiles());
 const ownerCreate=make(doc,'details','rw-owner-create'),ownerCreateForm=make(doc,'form','rw-project-form');
 const ownerTitle=make(doc,'input','rw-project-input');ownerTitle.type='text';ownerTitle.maxLength=84;ownerTitle.placeholder='plan.txt';ownerTitle.setAttribute('aria-label','New private document filename');
 const ownerText=make(doc,'textarea','rw-project-input');ownerText.rows=6;ownerText.maxLength=16384;ownerText.placeholder='Type or paste text…';ownerText.setAttribute('aria-label','New private document text');
 const ownerTextSize=make(doc,'small','rw-source');ownerTextSize.setAttribute('role','status');
 const ownerSaveText=make(doc,'button','rw-button rw-primary','Save private text');ownerSaveText.type='submit';ownerSaveText.disabled=true;
 const ownerCreateDesc=make(doc,'p','rw-muted','Create a new text file directly. No upload, model or external service is involved.'),ownerCreateSummary=make(doc,'summary','','Create a text document');
 let archiveDraft=false;
 const archiveUI=mountArchiveDraft({doc,make,button,field:ownerText,submit:ownerSaveText,description:ownerCreateDesc,summary:ownerCreateSummary,onDiscard:()=>{if(ownerMutation)return;archiveDraft=false;ownerTitle.value=ownerText.value='';pendingOwnerText=null;ownerFormState();}});
 ownerCreateForm.append(ownerCreateDesc,ownerTitle,ownerText,archiveUI.box,ownerTextSize,ownerSaveText);
 ownerCreate.append(ownerCreateSummary,ownerCreateForm);ownerCreate.hidden=true;
 const ownerPreview=group(doc,'PRIVATE ORIGINAL','Document preview'),ownerPreviewName=make(doc,'p','rw-source'),ownerPreviewBody=make(doc,'pre','rw-file-preview'),ownerAppPreview=make(doc,'div','rw-app-preview');ownerAppPreview.hidden=true;
 const copyOwnerDocument=button(doc,'Edit a copy',()=>stageOwnerDocumentCopy(),'rw-button rw-primary');copyOwnerDocument.disabled=true;
 const resumeOwnerChat=button(doc,'Resume in Ask AI',()=>resumeArchivedChat(),'rw-button rw-primary');resumeOwnerChat.hidden=true;
 const resumeNotice=make(doc,'p','rw-source','Restores text into a new local chat. No model call until you choose Send; recent restored messages may be included.');resumeNotice.hidden=true;
 function resumeArchivedChat(){
  if(resumeOwnerChat.hidden||!ownerReady||ownerMutation||!ownerPreviewOriginal||!isConversationArchive?.(ownerPreviewOriginal.text))return;
  if(!restoreConversation?.(ownerPreviewOriginal.text)){ownerNotice.textContent='Finish any unsent chat draft, or clear an unused conversation to free a slot. Nothing was replaced.';return;}
  navigate('ai');
 }
 ownerPreviewBody.setAttribute('tabindex','0');ownerPreview.append(ownerPreviewName,ownerPreviewBody,ownerAppPreview,copyOwnerDocument,resumeOwnerChat,resumeNotice,button(doc,'Close document preview',()=>closeOwnerPreview(true)));ownerPreview.hidden=true;
 ownerForm.append(pickFile,saveOwnerFile);ownerFiles.append(ownerMeta,ownerArchiveToggle,ownerRows,ownerPreview,ownerCreate,ownerForm,ownerRefresh,ownerNotice);files.insertBefore(ownerFiles,storage);
 let ownerCtl=null,ownerMutation=null,ownerReady=false,ownerCapacity=false,pendingOwnerFile=null,pendingOwnerText=null,removeArmed=null,ownerPreviewCtl=null,ownerPreviewTrigger=null,ownerPreviewId=null,ownerPreviewOriginal=null,ownerDocumentIntent=null;
 const docName=/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}\.(?:txt|md|json)$/i;
 const validDoc=validOwnerDocument;
 function preparePrivateTextFromChat(text,kind='response',job=''){
  // User selected one completed response. Stage it in the existing private
  // document composer, but do not save or send anything automatically.
  if(typeof text!=='string'||!text.length||new TextEncoder().encode(text).length>16384||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)||
    ownerMutation||ownerTitle.value||ownerText.value)return false;
  const stamp=new Date(now()).toISOString().replace(/[^0-9]/g,'').slice(0,14);
  ownerTitle.value=kind==='conversation'?conversationArchiveFilename(text,stamp):'rovor-'+(kind==='deliverable'?'deliverable-'+(activityId.test(job)?job.slice(0,38):'result'):kind==='idea'?'idea':'response')+'-'+stamp+'.txt';ownerText.value=text;archiveDraft=kind==='conversation';pendingOwnerText=null;
  ownerCreate.open=true;if(current!=='files')navigate('files');ownerFormState();
  ownerNotice.textContent=kind==='conversation'?'Resumable chat archive ready to save. Open the saved file on another device and choose Resume in Ask AI.':(kind==='deliverable'?'Employee result':kind==='idea'?'Saved idea':'Response')+' ready to edit and save as a separate document. Original unchanged.';
  return true;
 }
 function ownerFormState(){
  ownerForm.hidden=ownerCreate.hidden=!ownerReady;pickFile.disabled=ownerTitle.disabled=ownerText.disabled=!!ownerMutation;
  archiveUI.paint(archiveDraft,!!ownerMutation);const bytes=new TextEncoder().encode(ownerText.value).length;
  ownerTextSize.textContent=bytes.toLocaleString()+' / 16,384 UTF-8 bytes'+(!ownerCapacity&&ownerReady?' · Storage limit reached':'');
  saveOwnerFile.disabled=!ownerReady||!ownerCapacity||!!ownerMutation||!pickFile.files?.[0]||typeof changeOwnerDocument!=='function';
  copyOwnerDocument.disabled=!ownerReady||!ownerCapacity||!!ownerMutation||!ownerPreviewOriginal||typeof changeOwnerDocument!=='function';
  ownerSaveText.disabled=!ownerReady||!ownerCapacity||!!ownerMutation||!docName.test(ownerTitle.value)||bytes<1||bytes>16384||
   /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(ownerText.value)||typeof changeOwnerDocument!=='function';
 }
 for(const field of [ownerTitle,ownerText])field.addEventListener('input',()=>{pendingOwnerText=null;ownerNotice.textContent='';ownerFormState();});
 function stageOwnerDocumentCopy(){
  if(copyOwnerDocument.disabled||!ownerPreviewOriginal||ownerMutation)return;
  if(ownerTitle.value||ownerText.value){ownerNotice.textContent='Finish or clear the current private document before editing a copy.';return;}
  const {file,text}=ownerPreviewOriginal,ext=file.name.match(/\.(?:txt|md|json)$/i)?.[0];
  if(!ext||new TextEncoder().encode(text).length!==file.bytes)return;
  ownerTitle.value=file.name.slice(0,-ext.length).slice(0,65)+'-copy'+ext;ownerText.value=text;archiveDraft=false;pendingOwnerText=null;
  ownerCreate.open=true;ownerFormState();ownerNotice.textContent='Editable copy of '+file.name+'. The original stays unchanged; nothing is saved until you choose Save private text.';
  ownerTitle.focus({preventScroll:true});ownerCreate.scrollIntoView({block:'nearest'});
 }
 function closeOwnerPreview(focus=false){
  ownerPreviewCtl?.abort();ownerPreviewCtl=null;ownerPreviewId=null;ownerPreviewOriginal=null;copyOwnerDocument.disabled=true;resumeOwnerChat.hidden=resumeNotice.hidden=true;ownerPreviewBody.textContent='';ownerAppPreview.replaceChildren();ownerAppPreview.hidden=true;ownerPreviewBody.hidden=false;ownerPreviewName.textContent='';ownerPreview.hidden=true;
  if(focus&&ownerPreviewTrigger?.isConnected)ownerPreviewTrigger.focus({preventScroll:true});ownerPreviewTrigger=null;
 }
 async function openOwnerPreview(x,trigger,resume=false){
  if(!ownerReady||ownerMutation||!validDoc(x)||typeof readOwnerDocument!=='function')return;
  closeOwnerPreview();ownerPreviewId=x.id;ownerPreviewTrigger=trigger;ownerPreview.hidden=false;ownerPreviewName.textContent=x.name+' · '+x.bytes+' bytes';
  ownerPreviewBody.textContent='Reading verified original…';
  const ctl=new AbortController();ownerPreviewCtl=ctl;const timer=win.setTimeout(()=>ctl.abort(),10000);
  try{
   const text=await readOwnerDocument(x.href,x.sha256,ctl.signal);
   if(!destroyed&&ownerPreviewCtl===ctl&&current==='files'&&ownerReady){ownerPreviewOriginal={file:x,text};resumeOwnerChat.hidden=resumeNotice.hidden=!(typeof restoreConversation==='function'&&isConversationArchive?.(text));ownerPreviewBody.textContent=resumeOwnerChat.hidden?text:conversationArchiveTranscript(text)||text;if(!resume&&/^rovor-app-/.test(x.name||'')){const m=await import('./native-app-preview.mjs'),ref=m.nativeAppReceiptFromDocument(x);if(ref&&ownerPreviewCtl===ctl&&current==='files'){const child=make(doc,'div','rw-app-preview-content');ownerAppPreview.replaceChildren(child);ownerPreviewBody.hidden=true;ownerAppPreview.hidden=false;try{await m.mountNativeAppPreview(child,ref);}catch{if(ownerPreviewCtl===ctl){ownerAppPreview.hidden=true;ownerPreviewBody.hidden=false;ownerNotice.textContent='App preview could not be verified.';}}}}ownerFormState();ownerPreviewBody.focus({preventScroll:true});ownerPreview.scrollIntoView({block:'nearest'});if(resume){if(resumeOwnerChat.hidden)ownerNotice.textContent='This file could not be verified as a saved conversation. Nothing was restored.';else resumeArchivedChat();}}
  }catch{if(!destroyed&&ownerPreviewCtl===ctl)ownerPreviewBody.textContent='The original could not be verified.';}
  finally{win.clearTimeout(timer);}
 }
 pickFile.addEventListener('change',()=>{pendingOwnerFile=null;ownerNotice.textContent='';ownerFormState();});
 function paintOwnerDocs(data){
  if(data?.source!=='private_d1_owner_documents'||!Array.isArray(data.items)||data.items.length>20||!data.items.every(validDoc)||data.active_limit!==20||data.file_byte_limit!==16384||data.lifetime_id_limit!==1000||!Number.isSafeInteger(data.used_ids)||data.used_ids<data.items.length||data.used_ids>1000||data.total_saved_bytes!==data.items.reduce((n,x)=>n+x.bytes,0))throw Error('document_library_invalid');
  ownerRows.replaceChildren();removeArmed=null;
  if(ownerPreviewId&&!data.items.some(x=>x.id===ownerPreviewId))closeOwnerPreview();
  const shown=ownerArchiveMode?data.items.filter(x=>/^rovor-conversation-(?:[A-Za-z0-9-]{1,40}-)?[0-9]{14}\.json$/.test(x.name)):data.items;
  ownerArchiveToggle.textContent=ownerArchiveMode?'Show all private documents':'Show only saved chats';
  for(const x of shown){
   const row=make(doc,'article','rw-file-row'),mark=make(doc,'span','rw-file-icon'),label=make(doc,'div','rw-file-name'),actions=make(doc,'div','rw-file-actions');
   row.dataset.ownerDocument=x.id;mark.append(icon(doc,'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6'));
   label.append(make(doc,'strong','',x.name),make(doc,'small','',time(x.created_at)+' · '+x.bytes.toLocaleString()+' B'));
   const download=linked(doc,'Download',x.href,'rw-button rw-primary');download.download='';
   const open=button(doc,ownerArchiveMode?'Resume saved chat':'Preview',()=>void openOwnerPreview(x,open,ownerArchiveMode));open.disabled=typeof readOwnerDocument!=='function';
   const remove=button(doc,'Remove',()=>{if(removeArmed===x.id){void removeOwnerFile(x);return;}removeArmed=x.id;for(const b of ownerRows.querySelectorAll('[data-remove-document]'))b.textContent='Remove';remove.textContent='Confirm removal';});remove.dataset.removeDocument='true';
   actions.append(open,download,remove);row.append(mark,label,actions);ownerRows.append(row);
  }
  ownerMeta.textContent=(ownerArchiveMode?shown.length+' saved chat filenames · ':'')+data.items.length+'/20 documents · '+data.total_saved_bytes.toLocaleString()+' bytes saved · 16 KiB/file'+(data.used_ids>=1000?' · lifetime file ID limit reached':'');
  if(!shown.length)ownerRows.append(make(doc,'p','rw-muted',ownerArchiveMode?'No named saved chat archives. Save a chat to Files, or show all documents for renamed archives.':'No private text files saved.'));
  ownerReady=true;ownerCapacity=data.items.length<data.active_limit&&data.used_ids<data.lifetime_id_limit;ownerFormState();
 }
 async function loadOwnerFiles(){
  if(destroyed||current!=='files'||ownerMutation)return;
  ownerCtl?.abort();ownerRows.replaceChildren();ownerReady=false;ownerFormState();ownerMeta.textContent='Reading owner documents…';
  if(typeof readOwnerDocuments!=='function'){ownerDocumentIntent=null;ownerMeta.textContent='Private document library unavailable.';return;}
  const ctl=new AbortController();ownerCtl=ctl;const timer=win.setTimeout(()=>ctl.abort(),10000);
  try{const data=await readOwnerDocuments(ctl.signal);if(!destroyed&&ownerCtl===ctl&&current==='files'){paintOwnerDocs(data);if(ownerDocumentIntent){const target=ownerDocumentIntent;ownerDocumentIntent=null;const match=data.items.find(x=>x.id===target.id&&x.sha256===target.sha256);if(match)void openOwnerPreview(match,null);else ownerNotice.textContent='This saved document is no longer available.';}}}
  catch(err){if(!destroyed&&ownerCtl===ctl&&current==='files'){ownerDocumentIntent=null;closeOwnerPreview();ownerMeta.textContent=ownerArchiveMode?'Saved chats are unavailable in this signed-in session. Nothing was restored.':err?.message==='owner_access_required'?'Existing owner access is required for these documents.':'Private document library unavailable.';}}
  finally{win.clearTimeout(timer);if(ownerCtl===ctl)ownerCtl=null;}
 }
 ownerForm.addEventListener('submit',async e=>{
  e.preventDefault();const f=pickFile.files?.[0];if(!ownerReady||ownerMutation||!f||typeof changeOwnerDocument!=='function')return;
  if(!docName.test(f.name)||f.size<1||f.size>16384){ownerNotice.textContent='Choose a .txt, .md or .json file under 16 KiB with a simple filename.';return;}
  const ctl=new AbortController();ownerMutation=ctl;ownerFormState();const timer=win.setTimeout(()=>ctl.abort(),15000);
  ownerNotice.textContent='Saving original file…';
  try{
   if(pendingOwnerFile?.file!==f){
    const bytes=new Uint8Array(await f.arrayBuffer());if(bytes.length!==f.size)throw Error('invalid_file');
    const sha256=Array.from(new Uint8Array(await win.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    pendingOwnerFile={file:f,data:{action:'save',id:win.crypto.randomUUID(),name:f.name,content_b64:win.btoa(String.fromCharCode(...bytes)),sha256}};
   }
   const data=pendingOwnerFile.data,r=await changeOwnerDocument(data,ctl.signal);
   if(r?.source!=='private_d1_owner_documents'||!validDoc(r.item)||r.item.id!==data.id||r.item.name!==data.name||r.item.sha256!==data.sha256||r.item.bytes!==f.size)throw Error('document_save_unconfirmed');
   pendingOwnerFile=null;pickFile.value='';ownerNotice.textContent='Saved exact original. No model call or external sharing.';
  }catch(err){if(!destroyed)ownerNotice.textContent=err?.message==='owner_access_required'?'Existing owner access is required.':err?.message==='invalid_document_bytes'?'File is not valid supported UTF-8 text.':'Save not confirmed. Retry the same selection or refresh documents.';}
  finally{win.clearTimeout(timer);ownerMutation=null;ownerFormState();if(!destroyed&&current==='files')void loadOwnerFiles();}
 });
 ownerCreateForm.addEventListener('submit',async e=>{
  e.preventDefault();if(ownerSaveText.disabled||ownerMutation)return;
  const name=ownerTitle.value,text=ownerText.value,bytes=new TextEncoder().encode(text);
  const ctl=new AbortController();ownerMutation=ctl;ownerFormState();const timer=win.setTimeout(()=>ctl.abort(),15000);
  ownerNotice.textContent='Saving exact private text…';
  try{
   if(pendingOwnerText?.name!==name||pendingOwnerText?.text!==text){
    const sha256=Array.from(new Uint8Array(await win.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
    pendingOwnerText={name,text,data:{action:'save',id:win.crypto.randomUUID(),name,content_b64:win.btoa(String.fromCharCode(...bytes)),sha256}};
   }
   const data=pendingOwnerText.data,r=await changeOwnerDocument(data,ctl.signal);
   if(r?.source!=='private_d1_owner_documents'||!validDoc(r.item)||r.item.id!==data.id||r.item.name!==name||r.item.sha256!==data.sha256||r.item.bytes!==bytes.length)throw Error('document_save_unconfirmed');
   if(destroyed)return;
   pendingOwnerText=null;archiveDraft=false;ownerTitle.value='';ownerText.value='';ownerCreate.open=false;ownerNotice.textContent='Private text saved. No model call or external sharing.';
  }catch(err){if(!destroyed)ownerNotice.textContent=err?.message==='owner_access_required'?'Existing owner access is required.':'Save not confirmed. Refresh documents or retry the same text.';}
  finally{win.clearTimeout(timer);ownerMutation=null;if(!destroyed){ownerFormState();if(current==='files')void loadOwnerFiles();}}
 });
 async function removeOwnerFile(x){
  if(!ownerReady||ownerMutation||removeArmed!==x.id||typeof changeOwnerDocument!=='function')return;
  const ctl=new AbortController();ownerMutation=ctl;ownerFormState();const timer=win.setTimeout(()=>ctl.abort(),10000);
  ownerNotice.textContent='Removing saved document…';
  try{const r=await changeOwnerDocument({action:'remove',id:x.id,sha256:x.sha256},ctl.signal);if(r?.source!=='private_d1_owner_documents'||r.id!==x.id||r.removed!==true)throw Error('removal_unconfirmed');if(ownerPreviewId===x.id)closeOwnerPreview();ownerNotice.textContent='Removed from active storage. This does not erase historical backups.';}
  catch{if(!destroyed)ownerNotice.textContent='Removal not confirmed. Refresh documents.';}
  finally{win.clearTimeout(timer);ownerMutation=null;removeArmed=null;ownerFormState();if(!destroyed&&current==='files')void loadOwnerFiles();}
 }
 let fileView='ready',fileStack=[null],filePage=null,lastVerifiedFilesKey=null,fileController=null,previewController=null,fileTimer=null,previewTrigger=null,previewImageUrl=null;
 function setFileView(view,load=true){if(view===fileView)return;fileView=view;readyFiles.setAttribute('aria-pressed',String(view==='ready'));allFiles.setAttribute('aria-pressed',String(view==='all'));win.clearTimeout(fileTimer);fileStack=[null];if(load)void loadFiles();}
 function closePreview(focus=false){
  previewController?.abort();previewController=null;previewCopy.disabled=true;delete previewCopy.dataset.job;preview.hidden=true;previewBody.hidden=false;previewBody.textContent='';previewName.textContent='';previewCopy.hidden=false;previewImage.hidden=true;previewImage.removeAttribute('src');previewImage.alt='';if(previewImageUrl){win.URL.revokeObjectURL(previewImageUrl);previewImageUrl=null;}
  if(focus&&previewTrigger?.isConnected)previewTrigger.focus({preventScroll:true});
  previewTrigger=null;
 }
 async function openPreview(file,trigger){
  closePreview();previewTrigger=trigger;preview.hidden=false;previewName.textContent=file.title+' · '+file.bytes.toLocaleString()+' bytes';
  previewBody.textContent='Loading verified original…';
  const controller=new AbortController();previewController=controller;
  const timer=win.setTimeout(()=>controller.abort(),10000);
  try{
   const text=await readArtifact(file.href,file.digest,controller.signal);
   if(previewController!==controller||destroyed)return;
   if(file.image){
    // Only exact verified native SVG bytes go into an image context. Never
    // inject markup into the page or expose an active SVG document.
    previewImageUrl=win.URL.createObjectURL(new win.Blob([text],{type:'image/svg+xml'}));
    previewImage.alt=file.title;previewImage.src=previewImageUrl;await previewImage.decode();
    if(previewController!==controller||destroyed)return;
    previewBody.hidden=true;previewBody.textContent='';previewCopy.hidden=true;previewImage.hidden=false;previewClose.focus({preventScroll:true});
   }else{previewBody.textContent=text;previewCopy.dataset.job=file.id;previewCopy.disabled=new TextEncoder().encode(text).length>16384||!text.length;previewBody.focus({preventScroll:true});}
   preview.scrollIntoView({block:'nearest'});
  }catch{if(previewController===controller&&!destroyed){if(previewImageUrl){win.URL.revokeObjectURL(previewImageUrl);previewImageUrl=null;}previewImage.removeAttribute('src');previewImage.hidden=true;previewBody.hidden=false;previewBody.textContent='The saved original could not be verified or displayed. Try again from the file list.';}}
  finally{win.clearTimeout(timer);}
 }
 function paintFiles(model,loading=false){
  filePage=model;if(!model)lastVerifiedFilesKey=null;const rows=(model?.files||[]).filter(f=>!ownerTechnicalRecord(f)&&f.status!=='Owner rejected');
  fileMeta.textContent=loading?'Reading private file index…':model?'Page '+fileStack.length+' · '+rows.length+(fileView==='ready'?' ready deliverables':' saved deliverables')+(model.next?' · more available':'')+' · '+time(model.observedAt):'Private file listing unavailable.';
  previousFilePage.disabled=loading||fileStack.length<=1;nextFilePage.disabled=loading||!model?.next;
  const entries=rows.map(f=>{
   const row=make(doc,'article','rw-file-row');row.dataset.fileId=f.id;
   const fileIcon=make(doc,'span','rw-file-icon');fileIcon.append(icon(doc,'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6'));
   const name=make(doc,'div','rw-file-name');name.append(make(doc,'strong','',f.title),make(doc,'small','',f.employee+' · '+(f.terminal||f.portfolio?'Ready':f.status)+' · '+time(f.at)));
   const actions=make(doc,'div','rw-file-actions'),open=f.previewHref?linked(doc,'Preview',f.previewHref,'rw-button'):button(doc,'Preview',()=>void openPreview(f,open)),download=linked(doc,'Download',f.href,'rw-button rw-primary');
   open.dataset.fileAction='preview';if(f.previewHref){open.target='_blank';open.rel='noopener noreferrer';}else open.disabled=typeof readArtifact!=='function';bindMotionPreview(open,(f.terminal||f.media)&&f.title);download.dataset.fileAction='download';download.download=f.edition?'rovor-studio-motion-portfolio.html':f.portfolio?'rovor-original-studio-portfolio.html':'';actions.append(open,download);row.append(fileIcon,name,actions);return row;
  });
  fileRows.replaceChildren(...(entries.length?entries:[make(doc,'p','rw-muted',loading?'Loading files…':model?(fileSearch.value.trim()?'No matching deliverables.':fileView==='ready'?'No ready files yet. All saved work includes drafts.':'No saved outputs on this page.'):'File index unavailable. Use Refresh to try again.')]));
 }
 async function loadFiles(){
  if(destroyed||current!=='files')return;
  fileController?.abort();
  const controller=new AbortController();fileController=controller;
  const timer=win.setTimeout(()=>controller.abort(),10000),query=fileSearch.value.trim(),view=fileView;
  const params=new URLSearchParams({view,...(query?{q:query}:{})});
  const cursor=fileStack.at(-1);if(cursor){params.set('before_at',String(cursor.before_at));params.set('before_id',cursor.before_id);}
  const key=params.toString(),retain=!!filePage&&lastVerifiedFilesKey===key;
  if(retain)fileMeta.textContent='Refreshing previously verified files…';else{closePreview();paintFiles(null,true);}
  try{
   const data=await readFiles(params,controller.signal);
   if(fileController===controller&&!destroyed&&current==='files'){
    const model=artifactPage(data,query,now(),view);if(!model)closePreview();paintFiles(model);if(model)lastVerifiedFilesKey=key;
    const artwork=query.startsWith('gc-native-python-')&&model?.files.find(f=>f.id===query&&f.image===true);
    if(artwork)void openPreview(artwork,null);
   }
  }catch(error){if(fileController===controller&&!destroyed&&current==='files'){
   // Only a transient transport or service outage may preserve exact
   // previously verified rows for the same query, view and cursor.
   if(retain&&filePage&&lastVerifiedFilesKey===key&&([502,503,504].includes(error?.status)||error?.name==='TypeError'||error?.name==='AbortError')){
    fileMeta.textContent='Refresh unavailable. Showing previously verified files.';
   }else{closePreview();paintFiles(null);}
  }}
  finally{win.clearTimeout(timer);if(fileController===controller)fileController=null;}
 }
 fileSearch.addEventListener('input',()=>{
  fileController?.abort();fileController=null;closePreview();fileStack=[null];paintFiles(null,true);
  win.clearTimeout(fileTimer);fileTimer=win.setTimeout(()=>void loadFiles(),250);
 });
 const roster=group(doc,'ROVOR TEAM','Your team','Select an employee to see their work.');
 const rosterGrid=make(doc,'div','rw-role-grid');roster.append(rosterGrid);work.insertBefore(roster,autonomousWork);
 const workerJobs=group(doc,'ASSIGNMENTS','Work and results','Useful work first. Technical checks stay internal.');
 const employeeSelect=make(doc,'select','rw-job-filter');employeeSelect.setAttribute('aria-label','Filter by employee');
 const allEmployees=make(doc,'option','','All employees');allEmployees.value='';employeeSelect.append(allEmployees);
 const workerRows=make(doc,'div','rw-job-list'),roleAssign=button(doc,'Message selected role',()=>openTaskComposer(employeeSelect.value),'rw-button rw-primary');roleAssign.hidden=true;
 const rosterButtons=new Map();
 for(const {name,role} of workforceRoles){
  const b=button(doc,'',()=>{employeeSelect.value=employeeSelect.value===name?'':name;updateTimeline();},'rw-role-button');
  b.dataset.employeeRole=name;b.setAttribute('aria-pressed','false');
  const label=make(doc,'div','rw-role-name'),avatar=ownerRoleMark(doc,make,icon,name),copy=make(doc,'span','');
  copy.append(make(doc,'strong','',name),make(doc,'small','',role));label.append(avatar,copy);
  const state=make(doc,'small','rw-role-evidence');b.append(label,state);rosterGrid.append(b);rosterButtons.set(name,{b,state});
 }
 workerJobs.append(employeeSelect,roleAssign,workerRows);work.append(workerJobs);
 employeeSelect.addEventListener('change',()=>updateTimeline());
 
 const jobInspector=mountWorkforceJobInspector({doc,win,root,make,button,linked,readWorkforce,now,validateTimeline:workforceTimeline,isDestroyed:()=>destroyed,openResult:openNativeResult});
 function paintJobList(target,rows,empty){
  const signature=JSON.stringify(rows??null)+empty;
  if(paintedJobLists.get(target)===signature)return;
  paintedJobLists.set(target,signature);
  const active=doc.activeElement,focusedId=target.contains(active)?active?.closest?.('[data-job-id]')?.dataset.jobId:null;
  const children=(rows||[]).map(j=>{
   const link=button(doc,'',()=>{},'rw-job-row');link.dataset.jobId=j.id;
   link.addEventListener('click',event=>{
    if(j.queueCancellable&&typeof readWorkforceDraft==='function'){event.preventDefault();void openNativeResult(j,link);}
    else if(j.saved&&!j.ownerTechnical&&j.category==='result'&&typeof readWorkforceDraft==='function'){event.preventDefault();void openNativeResult(j,link);}
    else if(j.category==='problem'&&typeof readWorkforce==='function'){event.preventDefault();jobInspector.open(j,link);}
   });
   const desc=make(doc,'div','rw-job-desc'),header=make(doc,'strong','',ownerJobTitle(j));
   desc.append(header,make(doc,'small','',j.employee+' · '+time(j.at)));
   if(j.verifiedHosted)desc.append(make(doc,'small','rw-job-usage','Verified · $0'));
   const state=make(doc,'span','rw-job-state',ownerJobState(j.label));state.dataset.category=j.category;link.disabled=!j.queueCancellable&&j.category!=='problem'&&!(j.saved&&!j.ownerTechnical&&j.category==='result');link.append(desc,state);return link;
  });
  target.replaceChildren(...(children.length?children:[make(doc,'p','rw-muted',empty)]));
  if(focusedId){const candidate=[...target.children].find(n=>n.dataset.jobId===focusedId);candidate?.focus({preventScroll:true});}
 }
 function updateTimeline(model=lastTimeline){
  lastTimeline=model;if(model)lastVerifiedTimeline=model;if(current==='ai'){paintInbox();return;}
  const outputs=(model||lastVerifiedTimeline)?.hostedOutputs;
  readSuccess.value.textContent=showCount(outputs?.count??null);
  readSuccessSub.textContent=outputs?(model?'':'Last verified '+time(lastVerifiedTimeline.observedAt)+' · ')+outputs.applied+' applied on main · latest '+outputs.visibleJobs+' jobs':'Workforce evidence unavailable';
  const rows=(model?.rows||[]).map(ownerTimelineRow),sup=model?.supervisor;
  counters[2].value.textContent=showCount(outputs?.count??null);
  if(sup&&!filter.dataset.supervisorReady){filter.dataset.supervisorReady='1';filter.value='summary';}
  const selected=filter.value;
  recentMeta.textContent=model?'Updated '+time(model.observedAt):'Activity unavailable';
  jobMeta.textContent=sup?'Walter: '+sup.accepted+' accepted · '+sup.reviewing+' reviewing · '+sup.needs_revision+' need correction · '+sup.unconfirmed+' unconfirmed.':model?'Showing the latest '+rows.length+' recorded jobs · '+time(model.observedAt):'Private workforce activity unavailable';
  inboxBoundary.hidden=true;
  const empty=model?'No recorded jobs in this snapshot.':'No verified job activity available.';
  paintJobList(recentRows,rows.filter(r=>!r.ownerTechnical&&(/^(Queued|In progress)$/.test(r.label)||r.saved&&/^(Walter accepted|Walter reviewed|Accepted result)$/.test(r.label))).slice(0,3).map(r=>({...r,usage:null})),model?'No new updates.':empty);
  paintJobList(jobRows,selected==='summary'?(sup?rows.filter(r=>r.supervised||['active','review','problem'].includes(r.category)).slice(0,5):rows):selected==='all'?rows:rows.filter(r=>r.category===selected),model&&selected!=='all'?'No jobs match this filter.':empty);
  const employees=[...new Set([...workforceRoles.map(r=>r.name),...rows.map(r=>r.employee)])];
  const currentEmployee=employeeSelect.value;
  if(JSON.stringify([...employeeSelect.options].slice(1).map(o=>o.value))!==JSON.stringify(employees)){
   employeeSelect.replaceChildren(allEmployees,...employees.map(name=>{const o=make(doc,'option','',name);o.value=name;return o;}));
   employeeSelect.value=employees.includes(currentEmployee)?currentEmployee:'';
  }
  for(const [name,{b,state}] of rosterButtons){b.setAttribute('aria-pressed',String(employeeSelect.value===name));state.textContent=roleWorkSummary(model,name);}
  roleAssign.hidden=!workforceRoles.some(x=>x.name===employeeSelect.value);roleAssign.textContent=employeeSelect.value?'Give '+employeeSelect.value+' a task':'Message selected role';
  paintJobList(workerRows,rows.filter(r=>!employeeSelect.value||r.employee===employeeSelect.value).sort(ownerJobOrder),employeeSelect.value&&model?'No recent assignments match this role.':empty);
 }
 filter.addEventListener('change',()=>updateTimeline());

 activity.append(jobFeed);
 const system=views.get('system'),systemCard=group(doc,'INFRASTRUCTURE','Private cloud controls','Manage private infrastructure and access.');
 const ownerApps=group(doc,'','Explore the workspace');ownerApps.classList.add('rw-secondary-apps');
 const appList=make(doc,'div','rw-app-grid'),more=make(doc,'details','rd-evidence');more.append(make(doc,'summary','','More tools'),appList,button(doc,'Manage integrations & resources',()=>navigate('system')));ownerApps.append(more);overview.append(ownerApps);
 const management=group(doc,'MANAGEMENT','Business integrations','Unavailable integrations are listed here with their specific missing proof. No setup or permission changes occur from browsing.');
 const mgmtList=make(doc,'div','rw-app-grid');management.append(mgmtList);
 const developer=group(doc,'DEVELOPER','System resources','Technical quality review and corrections are performed by the workforce, not the owner.');
 const devList=make(doc,'div','rw-app-grid');developer.append(devList);
 const modeStrip=make(doc,'div','rw-workspace-switch');modeStrip.setAttribute('role','group');modeStrip.setAttribute('aria-label','Workspace level');
 const ownerMode=button(doc,'Owner',()=>navigate('overview'),'rw-mode');
 const managerMode=button(doc,'Management',()=>showSystem('management'),'rw-mode');
 const developerMode=button(doc,'Developer',()=>showSystem('developer'),'rw-mode');
 modeStrip.append(ownerMode,managerMode,developerMode);
 const resources=group(doc,'LIVE RESOURCE METER','Cloud workforce runtime','Actual registered worker process measurements. Does not include OmniRoute or other services, and is not a hosting bill.');
 const resourceValues=make(doc,'div','rw-resource-grid'),resourceStamp=make(doc,'p','rw-source');
 resources.append(resourceValues,resourceStamp);
 const devSection=make(doc,'div','rw-system-section');devSection.append(resources,developer,systemCard);
 let latestRuntime=null;
 function renderRuntime(model){
  latestRuntime=model;if(current==='ai')return;
  resourceValues.replaceChildren();
  if(!model){resourceStamp.textContent='No recent authenticated worker sample. Readings remain hidden.';return;}
  const num=(v,dec=0)=>v.toLocaleString('en-US',{maximumFractionDigits:dec});
  const mib=v=>num(v/1048576,1)+' MiB';
  const uptime=model.uptime>=3600?num(model.uptime/3600,1)+' h':model.uptime>=60?num(model.uptime/60,1)+' min':model.uptime+' s';
  const add=(name,value,detail)=>{
   const card=make(doc,'article','rw-resource-tile');
   card.append(make(doc,'h3','',name),make(doc,'strong','rw-resource-value',value),make(doc,'p','rw-source',detail));
   resourceValues.append(card);return card;
  };
  add('Worker uptime',uptime,'Current process only; resets when the hosted process restarts.');
  add('Process memory',mib(model.rss),'Resident memory; JS heap '+mib(model.heap)+'.');
  if(model.cpu!==null)add('Worker CPU',num(model.cpu/1000,3)+' cores','Average over '+num(model.interval/1000,1)+' seconds.');
  if(model.container!==null){
   const memory=add('Container memory',mib(model.container)+' / '+mib(model.containerLimit),'Linux cgroup reported live use and cap.');
   const meter=make(doc,'meter','rw-resource-meter');
   meter.min=0;meter.max=model.containerLimit;meter.value=Math.min(model.container,model.containerLimit);
   meter.setAttribute('aria-label','Container memory in use');memory.append(meter);
  }
  resourceStamp.textContent='Registered cloud worker · sampled '+time(model.observedAt)+' · no inferred budget or cost.';
 }

 
 const launch=group(doc,'APPLICATIONS','All workspaces');
 const launchList=make(doc,'div','rw-launch-list');
 for(const [id,label,path,category] of navItems.filter(x=>x[0]!=='system')){
  const item=button(doc,label,()=>navigate(id),'rw-launch');item.prepend(icon(doc,path));item.append(make(doc,'small','',category));launchList.append(item);
 }
 launch.append(launchList);
 const dockSettings=make(doc,'details','rw-dock-settings'),dockSummary=make(doc,'summary','','Customize phone navigation'),dockFields=make(doc,'div','rw-dock-settings-fields'),dockStatus=make(doc,'p','rw-source');
 dockStatus.setAttribute('role','status');
 const dockSelects=dockPins.map((selected,i)=>{
  const label=make(doc,'label','rw-project-field','Shortcut '+(i+1)),select=make(doc,'select','rw-project-input');
  for(const [id,name] of navItems.filter(x=>x[0]!=='overview'&&x[0]!=='system')){const option=make(doc,'option','',name);option.value=id;select.append(option);}
  select.value=selected;label.append(select);dockFields.append(label);return select;
 });
 const saveDock=button(doc,'Save shortcuts',()=>{
  const value=dockSelects.map(x=>x.value);if(new Set(value).size!==3){dockStatus.textContent='Choose three different workspaces.';return;}
  dockPins=workspaceDockPreference(value);paintDock();
  try{win.localStorage.setItem(dockKey,JSON.stringify(dockPins));dockStatus.textContent='Saved for this browser. Home and More always remain available.';}
  catch{dockStatus.textContent='Shortcuts updated for this session; browser storage is unavailable.';}
 },'rw-button rw-primary');
 const resetDock=button(doc,'Reset defaults',()=>{dockSelects.forEach((x,i)=>x.value=dockDefaults[i]);saveDock.click();});
 const dockActions=make(doc,'div','rw-actions');dockActions.append(saveDock,resetDock);
 dockSettings.append(dockSummary,make(doc,'p','rw-muted','Pin three tools you use most. Home and More stay available. This changes navigation only.'),dockFields,dockActions,dockStatus);
 const appearance=make(doc,'details','rw-appearance'),appearanceSummary=make(doc,'summary','','Customize HUD');
 const appearanceStatus=make(doc,'p','rw-source','Changes apply to this browser.');appearanceStatus.setAttribute('role','status');
 const appearanceChoices=make(doc,'div','rw-actions'),layoutKey='rovor.hud.layout.v1';
 const options=[
  ['quiet','Reduce motion and blur'],
  ['globe','Hide Earth artwork'],
  ['stats','Hide overview metrics'],
  ['recent','Hide recent activity panel'],
  ['tools','Hide more tools panel']
 ];
 const overviewPanels={recent,tools:ownerApps},panelLabels={quiet:'Motion and blur',globe:'Earth artwork',stats:'Overview metrics',recent:'Recent activity',tools:'More tools'};
 const defaultPanelOrder=['recent','tools'];
 function normalizedPanelOrder(value){return Array.isArray(value)&&value.length===2&&new Set(value).size===2&&value.every(x=>defaultPanelOrder.includes(x))?value.slice():defaultPanelOrder.slice();}

 function syncLayout(){
  for(const [id] of options)root.dataset[id]=String(layout[id]===true);
  for(const [id,panel] of Object.entries(overviewPanels))panel.hidden=layout[id]===true;
  const order=normalizedPanelOrder(layout.overview_order);
  for(const id of order)if(layout.overview_pinned===id)overview.insertBefore(overviewPanels[id],readout);else overview.append(overviewPanels[id]);
  for(const b of appearanceChoices.querySelectorAll('button'))b.setAttribute('aria-pressed',String(layout[b.dataset.setting]===true));
 }
 let layout={};
 try{const saved=JSON.parse(win.localStorage.getItem(layoutKey));for(const [id] of options)layout[id]=saved?.[id]===true;layout.overview_order=normalizedPanelOrder(saved?.overview_order);layout.overview_pinned=defaultPanelOrder.includes(saved?.overview_pinned)?saved.overview_pinned:null;}catch{}
 function saveLayout(){
  syncLayout();
  try{const written=JSON.stringify(layout);win.localStorage.setItem(layoutKey,written);if(win.localStorage.getItem(layoutKey)!==written)throw Error('layout_unconfirmed');appearanceStatus.textContent='Saved in this browser.';return true;}
  catch{appearanceStatus.textContent='Applied for this session only. Browser storage is unavailable.';return false;}
 }
 for(const [id,label] of options){
  const toggle=button(doc,label,()=>{layout[id]=!layout[id];saveLayout();});
  toggle.dataset.setting=id;appearanceChoices.append(toggle);
 }
 syncLayout();
 appearance.append(appearanceSummary,appearanceChoices,appearanceStatus,button(doc,'Reset appearance',()=>{layout={};saveLayout();}),button(doc,'View Home',()=>navigate('overview')));
 launch.prepend(appearance);launch.append(dockSettings);
 function setAppearance(intent){
  if(destroyed||current!=='ai'||intent?.kind!=='layout'||!options.some(([id])=>id===intent.key))throw Error('layout_unavailable');
  const {key,value,position}=intent;
  if(typeof value==='boolean'&&position===undefined){
   layout[key]=value;const persisted=saveLayout();
   if(root.dataset[key]!==String(value)||Object.hasOwn(overviewPanels,key)&&overviewPanels[key].hidden!==value)throw Error('layout_unconfirmed');
   const result=key==='quiet'?(value?'Reduced motion and blur.':'Restored motion and blur.'):(value?'Hid ':'Restored ')+panelLabels[key].toLowerCase()+'.';
   return {text:result+(persisted?' Saved on this device.':' Applied for this session only.'),persisted};
  }
  if(!Object.hasOwn(overviewPanels,key)||!['top','bottom'].includes(position)||value!==undefined)throw Error('layout_unavailable');
  const order=normalizedPanelOrder(layout.overview_order).filter(x=>x!==key);
  if(position==='top'){order.unshift(key);layout.overview_pinned=key;}else{order.push(key);if(layout.overview_pinned===key)layout.overview_pinned=null;}
  layout.overview_order=order;const persisted=saveLayout(),panel=overviewPanels[key];
  if(position==='top'?panel.nextElementSibling!==readout:overview.lastElementChild!==panel)throw Error('layout_unconfirmed');
  return {text:'Moved '+panelLabels[key].toLowerCase()+' '+(position==='top'?'above the overview metrics.':'to the bottom of Home.')+(persisted?' Saved on this device.':' Applied for this session only.'),persisted};
 }
 function readAppearance(intent){
  if(destroyed||current!=='ai'||intent?.kind!=='layout'||!options.some(([id])=>id===intent.key))throw Error('layout_unavailable');
  const {key,position}=intent;
  if(typeof intent.value==='boolean'){
   const observed=root.dataset[key]==='true';
   if(Object.hasOwn(overviewPanels,key)&&overviewPanels[key].hidden!==observed)throw Error('layout_unconfirmed');
   return {text:key==='quiet'?(observed?'Motion and blur are reduced.':'Motion and blur are restored.'):(panelLabels[key]+' is '+(observed?'hidden.':'visible.')),unavailable:false};
  }
  if(!Object.hasOwn(overviewPanels,key)||!['top','bottom'].includes(position))throw Error('layout_unavailable');
  const panel=overviewPanels[key],atPosition=position==='top'?panel.nextElementSibling===readout:overview.lastElementChild===panel;
  return {text:panelLabels[key]+(atPosition?' is ':' is not ')+(position==='top'?'above the overview metrics.':'at the bottom of Home.'),unavailable:false};
 }
 const creative=views.get('creative');
 const concept=group(doc,'CONCEPT STUDIO','Generate ROVOR artwork','Cloudflare FLUX.2 · existing Workers Free account, approved logo reference and independent AI review. No paid fallback.');
 const conceptLayout=make(doc,'div','rw-concept-layout'),conceptForm=make(doc,'form','rw-concept-form'),conceptPreview=make(doc,'div','rw-concept-preview');
 const promptLabel=make(doc,'label','rw-project-field','Public image prompt'),conceptPrompt=make(doc,'textarea','rw-project-input');conceptPrompt.rows=5;conceptPrompt.required=true;conceptPrompt.minLength=8;conceptPrompt.maxLength=260;conceptPrompt.placeholder='Describe the subject, lighting, composition and style…';conceptPrompt.setAttribute('aria-label','Public image prompt');promptLabel.append(conceptPrompt);
 const aspectRow=make(doc,'fieldset','rw-concept-aspects'),legend=make(doc,'legend','','Canvas');aspectRow.append(legend);
 for(const [id,label,detail] of [['square','Square','448 × 448'],['landscape','Landscape','512 × 384'],['portrait','Portrait','384 × 512']]){
  const l=make(doc,'label','rw-concept-aspect'),radio=make(doc,'input');radio.type='radio';radio.name='concept-aspect';radio.value=id;radio.checked=id==='square';
  l.append(radio,make(doc,'span','',label),make(doc,'small','',detail));aspectRow.append(l);
 }
 const consent=make(doc,'p','rw-muted','Generate sends only this public-safe prompt and the approved ROVOR mark to Cloudflare. Do not include credentials or client information.');
 const conceptSend=make(doc,'button','rw-button rw-primary','Generate artwork');conceptSend.type='submit';conceptSend.disabled=true;
 const conceptAvailability=make(doc,'p','rw-source','Reading private availability…'),conceptNotice=make(doc,'p','rw-source');conceptNotice.setAttribute('role','status');
 const conceptTitle=make(doc,'strong','','Saved preview'),conceptImage=make(doc,'img','rw-concept-image');conceptImage.alt='Generated concept';conceptImage.hidden=true;
 const conceptEmpty=make(doc,'p','rw-muted','Select a saved image or create a new concept.'),conceptInfo=make(doc,'p','rw-source'),conceptReview=make(doc,'div','rw-concept-review');
 conceptReview.hidden=true;
 const conceptDownload=linked(doc,'Download original','#','rw-button rw-primary');conceptDownload.download='';conceptDownload.hidden=true;
 const conceptExport=make(doc,'details','rw-concept-export'),exportSummary=make(doc,'summary','','Resize & export copy');
 conceptExport.hidden=true;
 const exportLabel=make(doc,'label','rw-project-field','Output size'),exportFrame=make(doc,'select','rw-project-input');
 exportFrame.setAttribute('aria-label','Concept export size');
 for(const [id,label] of [['square','Square · 1080 × 1080'],['portrait','Story / vertical · 1080 × 1920'],['landscape','Landscape · 1920 × 1080']]){
  const option=make(doc,'option','',label);option.value=id;exportFrame.append(option);
 }
 exportLabel.append(exportFrame);
 const brandLabel=make(doc,'label','rw-project-field','Optional brand frame'),exportBrand=make(doc,'input');exportBrand.type='checkbox';exportBrand.setAttribute('aria-label','Add official ROVOR brand frame');
 brandLabel.append(exportBrand,make(doc,'span','','Add exact ROVOR mark and wordmark below the original.'));
 const exportCanvas=make(doc,'canvas','rw-concept-export-preview');exportCanvas.hidden=true;exportCanvas.setAttribute('role','img');
 exportCanvas.style.cssText='max-width:100%;max-height:260px;width:auto;height:auto;object-fit:contain';
 const exportStatus=make(doc,'p','rw-source');exportStatus.setAttribute('role','status');
 const exportButton=button(doc,'Prepare PNG',()=>prepareConceptExport(),'rw-button rw-primary');exportButton.disabled=true;
 const exportDownload=linked(doc,'Download PNG','#','rw-button');exportDownload.download='';exportDownload.hidden=true;
 conceptExport.append(exportSummary,make(doc,'p','rw-muted','A private browser-only copy. Fits the entire original with a neutral background; preserves the full original, including any existing watermark. No new image detail or provider request.'),exportLabel,brandLabel,exportCanvas,exportStatus,exportButton,exportDownload);

 conceptForm.append(promptLabel,aspectRow,consent,conceptAvailability,conceptSend,conceptNotice);
 conceptPreview.append(conceptTitle,conceptImage,conceptEmpty,conceptInfo,conceptReview,conceptDownload,conceptExport);conceptLayout.append(conceptForm,conceptPreview);concept.append(conceptLayout);
 const conceptGallery=group(doc,'PRIVATE IMAGE LIBRARY','Saved concepts & attempts','Originals stay private. Cloudflare brand artwork has an independent visual review; shortlists are suggestions, never publishing or logo approval.');
 const conceptRows=make(doc,'div','rw-project-rows'),conceptMeta=make(doc,'p','rw-source');conceptMeta.setAttribute('role','status');
 const conceptNav=make(doc,'div','rw-actions'),conceptPrev=button(doc,'Previous',()=>{if(conceptStack.length>1){conceptStack.pop();void loadConcepts();}}),conceptNext=button(doc,'Next',()=>{if(conceptDoc?.next){conceptStack.push(conceptDoc.next);void loadConcepts();}}),conceptRefresh=button(doc,'Refresh',()=>{conceptStack=[null];void loadConcepts();});
 conceptNav.append(conceptPrev,conceptNext,conceptRefresh);conceptGallery.append(conceptMeta,conceptRows,conceptNav);creative.append(concept,conceptGallery);
 let conceptDoc=null,conceptBusy=false,conceptCtl=null,conceptImageCtl=null,conceptObjectUrl=null,conceptTimer=null,conceptRequestTimer=null,conceptStack=[null],conceptRequest=null,selectedConcept=null;
 const conceptPath=x=>'/api/hud/tools/concept-image/'+x.id+'/'+x.sha256;
 let exportUrl=null,exportEpoch=0,exportItem=null,exportBusy=false;
 function clearExportCopy(){
  exportEpoch++;exportBusy=false;
  if(exportUrl){win.URL.revokeObjectURL(exportUrl);exportUrl=null;}
  exportDownload.hidden=true;exportDownload.href='#';exportDownload.download='';
 }
 function clearConceptExport(){
  clearExportCopy();exportItem=null;conceptExport.open=false;conceptExport.hidden=true;
  exportCanvas.width=exportCanvas.height=1;exportCanvas.hidden=true;exportButton.disabled=true;exportStatus.textContent='';
 }
 function renderConceptExport(){
  clearExportCopy();exportCanvas.hidden=true;exportButton.disabled=true;
  if(!conceptExport.open||!exportItem||conceptImage.hidden)return;
  const g=conceptExportGeometry(exportItem.width,exportItem.height,exportFrame.value,exportBrand.checked);
  if(!g)return;
  try{
   exportCanvas.width=g.width;exportCanvas.height=g.height;
   const ctx=exportCanvas.getContext('2d');if(!ctx)throw Error('canvas unavailable');
   ctx.fillStyle='#101820';ctx.fillRect(0,0,g.width,g.height);
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
   ctx.drawImage(conceptImage,g.x,g.y,g.drawWidth,g.drawHeight);
   if(g.brand){
    const b=g.brand;ctx.fillStyle='#0b1621';ctx.fillRect(0,b.y,g.width,b.height);
    ctx.fillStyle='#32495a';ctx.fillRect(0,b.y,g.width,1);drawOfficialMark(ctx,win.Path2D,b.mark);
    ctx.fillStyle='#ecf6ff';ctx.font='700 '+b.fontSize+'px system-ui, sans-serif';ctx.textBaseline='middle';ctx.fillText('ROVOR DIGITAL',b.labelX,b.labelY,g.width-b.labelX-b.mark.x);
   }
   exportCanvas.setAttribute('aria-label','Export preview, '+g.width+' by '+g.height+' pixels, entire original visible'+(g.brand?', official ROVOR brand frame':''));
   exportCanvas.hidden=false;exportButton.disabled=false;exportStatus.textContent=g.width+' × '+g.height+' PNG · original fully visible.'+(g.brand?' Official brand mark in a separate footer.':'');
  }catch{exportStatus.textContent='This browser could not prepare an image preview. The original download remains available.';}
 }
 function prepareConceptExport(){
  if(exportBusy||exportButton.disabled||!exportItem||exportCanvas.hidden)return;
  clearExportCopy();const epoch=exportEpoch,item=exportItem,frame=exportFrame.value,branded=exportBrand.checked;
  exportBusy=true;exportButton.disabled=true;exportStatus.textContent='Preparing PNG locally…';
  try{exportCanvas.toBlob(blob=>{
   if(destroyed||exportEpoch!==epoch||exportItem!==item||exportFrame.value!==frame||exportBrand.checked!==branded)return;
   exportBusy=false;exportButton.disabled=false;
   if(!blob||blob.type!=='image/png'||blob.size<=0||blob.size>16*1024*1024){exportStatus.textContent='PNG conversion unavailable. Use the verified original download.';return;}
   exportUrl=win.URL.createObjectURL(blob);exportDownload.href=exportUrl;exportDownload.download='rovor-concept-'+frame+(branded?'-brand':'')+'.png';exportDownload.hidden=false;
   exportStatus.textContent='PNG ready · '+exportCanvas.width+' × '+exportCanvas.height+' · '+blob.size.toLocaleString()+' bytes. Original unchanged.';
  },'image/png');}catch{exportBusy=false;exportButton.disabled=false;exportStatus.textContent='PNG conversion unavailable. Use the verified original download.';}
 }
 exportFrame.addEventListener('change',renderConceptExport);exportBrand.addEventListener('change',renderConceptExport);
 conceptExport.addEventListener('toggle',()=>{if(conceptExport.open)renderConceptExport();else{clearExportCopy();exportCanvas.width=exportCanvas.height=1;exportCanvas.hidden=true;exportButton.disabled=true;}});

 function clearConceptPreview(){
  clearConceptExport();conceptImageCtl?.abort();conceptImageCtl=null;
  if(conceptObjectUrl){win.URL.revokeObjectURL(conceptObjectUrl);conceptObjectUrl=null;}
  conceptImage.hidden=true;conceptImage.removeAttribute('src');conceptDownload.hidden=true;conceptInfo.textContent='';conceptReview.hidden=true;conceptReview.replaceChildren();conceptEmpty.hidden=false;
 }
 function paintConceptProvenance(item){
  const a=item.artwork,art=validArtworkProvenance(a);
  conceptInfo.textContent=item.width+' × '+item.height+' · '+item.bytes.toLocaleString()+' bytes · '+(art?'Cloudflare Workers AI · FLUX.2 Klein 4B · exact ROVOR reference':(item.cache==='MISS'?'Provider recorded fresh generation':'Retrieved from provider cache')+' · watermark retained');
  conceptReview.hidden=!art;conceptReview.replaceChildren();
  if(art){
   conceptReview.append(make(doc,'strong','',artworkStatus(a)),make(doc,'p','rw-muted','Independent visual inspection · '+(a.review_model===ART_REVIEWER_DECISION?'Clef 2 · candidate compared with actual logo':a.review_model===ART_REVIEWER_ALT?'Gemma 4':'Moondream 3.1')+'. Concept only; no publication or logo approval.'));
   if(a.feedback_category)conceptReview.append(make(doc,'p','rw-source','Refined from prior rejected concept: '+ART_FEEDBACK[a.feedback_category]));
   if(a.score!==null){conceptReview.append(make(doc,'p','rw-source',a.reason),make(doc,'p','rw-source','Suggested use: '+a.recommendation));}
   else if(a.review_state==='unconfirmed')conceptReview.append(make(doc,'p','rw-muted','No reliable review decision was returned. The original is retained.'));
  }
 }
 async function showConcept(item){
  clearConceptPreview();selectedConcept=item.id;conceptTitle.textContent='Saved image';conceptEmpty.textContent='Verifying original…';
  const ctl=new AbortController();conceptImageCtl=ctl;const timer=win.setTimeout(()=>ctl.abort(),12000);
  try{
   const blob=await readConceptImage(conceptPath(item),item.sha256,ctl.signal);
   if(conceptImageCtl!==ctl||destroyed)return;
   if(blob.type!==(item.artwork?.mime||'image/jpeg'))throw Error('image type mismatch');
   conceptObjectUrl=win.URL.createObjectURL(blob);conceptImage.src=conceptObjectUrl;await conceptImage.decode();
   if(conceptImageCtl!==ctl||destroyed)return;
   if(conceptImage.naturalWidth!==item.width||conceptImage.naturalHeight!==item.height)throw Error('image size mismatch');
   conceptImage.hidden=false;conceptEmpty.hidden=true;conceptImage.alt=item.prompt;
   paintConceptProvenance(item);
   conceptDownload.href=conceptPath(item);conceptDownload.hidden=false;exportItem=item;conceptExport.hidden=false;
  }catch{if(conceptImageCtl===ctl&&!destroyed){clearConceptPreview();conceptEmpty.textContent='The image could not be verified. Try reopening it.';}}
  finally{win.clearTimeout(timer);}
 }
 function conceptControl(){
  win.clearTimeout(conceptTimer);
  const d=conceptDoc,remaining=d?Math.max(0,d.hold_until-now()):0;
  const blocked=!d||!d.stop_open||d.saved_count>=d.saved_limit||d.attempts_rolling_day>=d.attempt_limit||remaining>0;
  conceptSend.disabled=conceptBusy||blocked||typeof generateConcept!=='function';
  conceptAvailability.textContent=!d?'Private availability unknown. Refresh the library.':!d.stop_open?'STOP is active. No image request will be sent.':d.saved_count>=d.saved_limit?'Saved image library is at its safety limit.':d.attempts_rolling_day>=d.attempt_limit?'ROVOR daily concept attempt limit reached.':remaining>0?'Please wait '+Math.ceil(remaining/1000)+'s before a new request.':'Ready for a public artwork prompt. · '+d.attempts_rolling_day+'/'+d.attempt_limit+' ROVOR attempts in 24h';
  if(remaining>0&&remaining<=86400000&&current==='creative')conceptTimer=win.setTimeout(()=>void loadConcepts(),Math.min(remaining+100,2147483647));
 }
 const conceptReasons={provider_rate_limit:'Provider limit reached',classic_route_unavailable:'Classic route unavailable',unverified_provider_response:'Unverified provider response',invalid_or_oversized_image:'Invalid or oversized image',provider_result_unknown:'Provider result unconfirmed',provider_unavailable:'Provider unavailable',stopped_before_fetch:'STOP blocked request'};
 function paintConcepts(d){
  conceptDoc=d;conceptMeta.textContent=d?d.saved_count+' saved images · page '+conceptStack.length:'Private image library unavailable.';conceptControl();
  conceptPrev.disabled=conceptStack.length<=1;conceptNext.disabled=!d?.next;
  const items=d?.items||[];
  conceptRows.replaceChildren(...(items.length?items.map(x=>{
   const row=button(doc,'',()=>{if(x.state==='saved')void showConcept(x);},'rw-project-row');row.dataset.conceptId=x.id;row.disabled=x.state!=='saved';
   const name=make(doc,'span','rw-project-name');name.append(make(doc,'strong','',x.prompt),make(doc,'small','',time(x.started_at)+' · '+CONCEPT_ASPECT[x.aspect]+(x.state==='saved'?' · '+x.width+' × '+x.height+' · '+(x.artwork?artworkStatus(x.artwork):(x.cache==='MISS'?'fresh':'cached')):x.reason?' · '+(conceptReasons[x.reason]||'No confirmed image'):'')));
   row.append(name,make(doc,'span','rw-project-stage',CONCEPT_STATUS[x.state]),make(doc,'span','rw-project-chevron',x.state==='saved'?'›':''));return row;
  }):[make(doc,'p','rw-muted',d?'No saved concept attempts yet.':'Try refreshing this private library.')]));
  if(d&&!selectedConcept){const saved=items.find(x=>x.state==='saved');if(saved)void showConcept(saved);}
  else if(d&&exportItem&&!conceptImage.hidden){const updated=items.find(x=>x.id===selectedConcept&&x.sha256===exportItem.sha256&&x.state==='saved');if(updated){exportItem=updated;paintConceptProvenance(updated);}}
 }
 async function loadConcepts(){
  if(destroyed||current!=='creative'||typeof readConcepts!=='function')return;
  conceptCtl?.abort();const ctl=new AbortController();conceptCtl=ctl;const timer=win.setTimeout(()=>ctl.abort(),12000);
  conceptMeta.textContent='Reading private image library…';
  const params=new URLSearchParams(),cursor=conceptStack.at(-1);if(cursor){params.set('before_at',String(cursor.before_at));params.set('before_id',cursor.before_id);}
  try{const d=conceptPage(await readConcepts(params,ctl.signal),now());if(conceptCtl===ctl&&!destroyed&&current==='creative')paintConcepts(d);}
  catch{if(conceptCtl===ctl&&!destroyed&&current==='creative')paintConcepts(null);}
  finally{win.clearTimeout(timer);}
 }
 function paintArtworkRequest(value,id){
  if(value?.source!=='private_d1_cloudflare_artwork_request'||value.id!==id||!['waiting','claimed','running','saved','failed','uncertain','cancelled','expired'].includes(value.state))throw Error('unconfirmed');
  const x=value.item;
  if(x!==null&&(!conceptItem(x,now())||x.id!==id||x.state!==value.state||x.state==='saved'&&!validArtworkProvenance(x.artwork)))throw Error('unconfirmed');
  const pending=['waiting','claimed','running'].includes(value.state);
  conceptNotice.textContent=value.state==='saved'?'Cloudflare image saved privately. Independent review follows.':pending?'Your Cloudflare image request is saved. It will run when the verified Free account is ready.':value.state==='cancelled'?'STOP cancelled this queued request.':value.state==='expired'?'The request expired without a verified image.':x&&conceptReasons[x.reason]||'No confirmed saved image. No automatic retry.';
  if(!pending){conceptRequest=null;if(x?.state==='saved'&&!destroyed&&current==='creative')void showConcept(x);}
  return pending;
 }
 function followArtworkRequest(){
  win.clearTimeout(conceptRequestTimer);
  if(!conceptRequest||typeof readArtworkRequest!=='function'||destroyed)return;
  if(now()-conceptRequest.startedAt>16*60000){conceptRequest=null;conceptNotice.textContent='No confirmed image yet. Refresh your private library; no automatic generation retry.';return;}
  const id=conceptRequest.id;
  conceptRequestTimer=win.setTimeout(async()=>{
   if(destroyed||conceptRequest?.id!==id)return;
   if(current!=='creative'||doc.hidden){followArtworkRequest();return;}
   const ctl=new AbortController(),timer=win.setTimeout(()=>ctl.abort(),8000);
   try{
    const value=await readArtworkRequest(id,ctl.signal);
    if(conceptRequest?.id!==id)return;
    if(paintArtworkRequest(value,id))followArtworkRequest();else{conceptStack=[null];void loadConcepts();}
   }catch{if(conceptRequest?.id===id)followArtworkRequest();}
   finally{win.clearTimeout(timer);}
  },5000);
 }
 conceptForm.addEventListener('submit',async event=>{
  event.preventDefault();if(conceptBusy||conceptSend.disabled)return;
  const prompt=conceptPrompt.value.trim(),aspect=aspectRow.querySelector('input:checked')?.value,signature=prompt+'/'+aspect;
  if(conceptRequest?.signature!==signature)conceptRequest={signature,id:win.crypto.randomUUID(),startedAt:now()};
  const request={id:conceptRequest.id,prompt,aspect,confirm_public_prompt:'cloudflare_free_brand_artwork_v1'};
  conceptBusy=true;conceptControl();const controls=[...conceptForm.elements].map(x=>[x,x.disabled]);for(const [x] of controls)x.disabled=true;
  conceptNotice.textContent='Submitting to your Cloudflare Free artwork queue…';const ctl=new AbortController(),timer=win.setTimeout(()=>ctl.abort(),65000);
  try{
   const value=await generateConcept(request,ctl.signal);
   if(paintArtworkRequest(value,request.id))followArtworkRequest();
  }catch(err){if(!destroyed)conceptNotice.textContent=err?.message==='browser_session_required'?'Use your existing HUD access key.':err?.message==='concept_hold_or_limit'?'The free artwork queue is busy, paused or at its safety limit.':err?.message==='invalid_or_sensitive_public_prompt'?'Use a public description with no credentials or personal details.':'Request outcome unconfirmed. No automatic generation retry; checking the saved request.';
   if(err?.message==='concept_hold_or_limit'||err?.message==='invalid_or_sensitive_public_prompt'||err?.message==='browser_session_required')conceptRequest=null;else followArtworkRequest();}
  finally{win.clearTimeout(timer);conceptBusy=false;for(const [x,disabled] of controls)x.disabled=disabled;conceptDoc=null;conceptControl();conceptStack=[null];void loadConcepts();}
 });
 const mediaTools=mountLazyMedia({doc,win,creative,group,make,button,linked,isActive:()=>current==='creative',isDestroyed:()=>destroyed});
 const creativeTools=group(doc,'OTHER MEDIA','Video, audio and rendering','These still require verified cloud tools. No paid providers or simulated generation.');
 const toolRows=make(doc,'div','rw-tool-list');
 for(const [label,detail] of [['Video Studio','Generation, FFmpeg editing and exports'],['Cloud audio automation','Voice and unattended audio production'],['3D & Render','Cloud Blender and render jobs']]){
  const row=make(doc,'div','rw-tool-row');row.append(make(doc,'strong','',label),make(doc,'span','',detail),make(doc,'small','','Not connected'));toolRows.append(row);
 }
 creativeTools.append(toolRows);creative.append(creativeTools);

 const website=views.get('website'),webTools=group(doc,'SOURCE & REVIEW','Website changes','Prepare scoped changes for review; production publishing remains unverified.');
 const websiteTool=group(doc,'CLOUD WEB TOOL','Inspect public website','Read the ROVOR Digital home page from the cloud. No model call, no publishing, no Mac required.');
 const websiteState=make(doc,'p','rw-source','No saved inspection loaded.'),websiteFacts=make(doc,'div','rw-tool-list');
 const websiteSchedule=make(doc,'p','rw-source');websiteSchedule.hidden=true;
 const websiteNavigation=make(doc,'details','rw-website-navigation');websiteNavigation.hidden=true;
 const websiteLink=mountWebsiteLinkChecker({doc,win,make,button,readWebsiteLink,checkWebsiteLink,now,isActive:()=>current==='website',isDestroyed:()=>destroyed});
 websiteState.setAttribute('role','status');
 let websitePrompt=null,discoveryPrompt=null;
 const askWebsite=button(doc,'Ask AI about this inspection',()=>openPublicContext(websitePrompt,'website'),'rw-button');
 const askDiscovery=button(doc,'Ask AI about these results',()=>openPublicContext(discoveryPrompt,'search-discovery'),'rw-button');
 askWebsite.hidden=askDiscovery.hidden=true;
 function renderWebsiteReceipt(doc){
  websiteSchedule.textContent=websiteMaintenanceLabel(doc,now(),time);websiteSchedule.hidden=!websiteSchedule.textContent;
  websiteNavigation.hidden=true;websiteNavigation.replaceChildren();websiteLink.setPaths([]);
  websitePrompt=publicWebsitePrompt('website',doc,now());askWebsite.hidden=!websitePrompt||typeof stageChatContext!=='function';
  const receipt=doc?.source==='rovor_website_receipts'?doc.receipt:null;
  const r=receipt?.result;
  if(r?.source!=='rovor_public_website_tool'||r.tool!=='website.inspect_home'||
    !['https://rovordigital.com/','https://www.rovordigital.com/'].includes(r.final_url)||
    !Number.isSafeInteger(r.observed_at)||r.observed_at>now()+5000){
    websiteFacts.replaceChildren();websiteState.textContent=doc?.in_progress?'Inspection in progress.':'No verified website inspection recorded.';return;
  }
  const descriptions={inspected:'Public HTML retrieved',inspected_prefix:'Website reached · partial HTML inspection',http_error:'Website returned an HTTP error',redirect_rejected:'Unexpected redirect rejected',not_html:'Response was not an HTML page',body_too_large:'Page exceeds inspection size limit',unavailable:'Website could not be reached',stopped_before_fetch:'STOP blocked the automated inspection'};
  if(!Object.hasOwn(descriptions,r.state)){websiteState.textContent='Inspection receipt unavailable.';return;}
  websiteState.textContent=descriptions[r.state]+' · '+time(r.observed_at)+(doc.reused?' · recent receipt reused':'');
  const rows=[['Checked URL',r.final_url],['HTTP status',Number.isInteger(r.http_status)?String(r.http_status):'No response']];
  if(['owner','worker'].includes(receipt.actor))rows.push(['Inspected by',receipt.actor==='worker'?'Cloud worker':'Owner-requested inspection']);
  const comparison=doc.comparison,changes={same_full:'Same complete response bytes',changed_full:'Complete response bytes changed',same_prefix:'Same sampled prefix (not whole site)',changed_prefix:'Sampled prefix changed',uncomparable:'Response contents not comparable'};
  if(comparison?.source==='private_saved_website_comparison'&&Object.hasOwn(changes,comparison.content)&&Number.isSafeInteger(comparison.previous_observed_at)&&comparison.previous_observed_at>0&&comparison.previous_observed_at<r.observed_at)
   rows.push(['Previous inspection',time(comparison.previous_observed_at)+' · '+(Number.isInteger(comparison.previous_http_status)&&comparison.previous_http_status>=100&&comparison.previous_http_status<=599?'HTTP '+comparison.previous_http_status:'No response')+' · '+changes[comparison.content]]);

  if(r.state==='inspected'||r.state==='inspected_prefix'){
    const partial=r.state==='inspected_prefix';
    if(typeof r.title==='string'&&r.title)rows.push(['Page title',r.title]);
    for(const [key,label] of [['description_tag','Description tag'],['viewport_tag','Mobile viewport tag'],['canonical_tag','Canonical link']])if(typeof r[key]==='boolean')rows.push([label,r[key]?'Present':'Not found']);
    const language={declared:'Language declared · check it matches the content',missing:'Missing · add the primary language to the HTML element',empty:'Empty · set the primary language',ambiguous:'Ambiguous markup · inspect the HTML element',unobserved:'Not observed in sampled header'};
    const zoom={restriction_declared:'Review needed · viewport declares a zoom limit below 200% or disables scaling',no_restriction_observed:'No restriction observed in static viewport declaration',missing:'No viewport declaration observed in the completed head',ambiguous:'Ambiguous viewport metadata · inspect the declaration',unobserved:'Not observed in sampled header'};
    const access=r.static_accessibility;
    if(access&&Object.hasOwn(language,access.language)&&Object.hasOwn(zoom,access.viewport_zoom)){
      rows.push(['Page language (static)',language[access.language]],['Mobile zoom (static)',zoom[access.viewport_zoom]]);
    }else rows.push(['Accessibility checks','Run a fresh website inspection to collect static language and zoom evidence.']);
    if(partial&&Number.isSafeInteger(r.sample_bytes))rows.push(['HTML sampled',r.sample_bytes.toLocaleString()+' bytes · not whole page']);
    if(partial&&typeof r.sample_sha256==='string'&&/^[a-f0-9]{64}$/.test(r.sample_sha256))rows.push(['Sample fingerprint',r.sample_sha256]);
    if(!partial&&Number.isSafeInteger(r.anchor_elements))rows.push(['Link elements',String(r.anchor_elements)+' · not link validation']);
    const nav=r.navigation;
    const safePath=p=>typeof p==='string'&&p.length<=120&&/^\/(?:[a-z0-9_-]{1,32}\/)*(?:[a-z0-9_-]{1,32}(?:\.html)?\/?)?$/i.test(p)&&
      !p.split('/').some(x=>/^(?:api|admin|auth|oauth|account|login|logout|signin|signout|checkout|cart|reset|private|dashboard|billing|token|secret|password)$/i.test(x.replace(/\.html$/i,'')));
    if(nav?.source==='sampled_html_navigation'&&nav.coverage===(partial?'prefix':'complete')&&Array.isArray(nav.paths)&&nav.paths.length<=12&&
       nav.paths.every(safePath)&&new Set(nav.paths).size===nav.paths.length&&typeof nav.more==='boolean'&&typeof nav.relative_suppressed==='boolean'&&numeric(nav.fragment_refs)){
      const summary=make(docNode,'summary','','Observed site navigation · '+nav.paths.length+(nav.more?'+':'')+' paths');
      websiteNavigation.hidden=false;websiteNavigation.append(summary,make(docNode,'p','rw-muted',(partial?'Sampled HTML prefix':'Complete HTML response')+' · observed page paths only, not a link-health check. '+nav.fragment_refs+' page anchor reference'+(nav.fragment_refs===1?'':'s')+' observed.'+(nav.relative_suppressed?' Relative links omitted because a base tag was present.':'')));
      const links=make(docNode,'div','rw-actions');
      for(const path of nav.paths){const a=linked(docNode,path,'https://rovordigital.com'+path);a.target='_blank';a.rel='noopener noreferrer';links.append(a);}
      if(nav.paths.length){websiteLink.setPaths(nav.paths);websiteNavigation.append(links,websiteLink.root);}else websiteNavigation.append(make(docNode,'p','rw-source','No simple public page paths observed in this reading.'));
    }

    if(!partial&&Number.isSafeInteger(r.bytes))rows.push(['HTML bytes',r.bytes.toLocaleString()]);
    if(!partial&&typeof r.sha256==='string'&&/^[a-f0-9]{64}$/.test(r.sha256))rows.push(['Content fingerprint',r.sha256]);
  }
  websiteFacts.replaceChildren(...rows.map(([label,value])=>{
   const row=make(docNode,'div','rw-tool-row'),detail=make(docNode,'span','',value);detail.style.overflowWrap='anywhere';row.append(make(docNode,'strong','',label),detail);return row;
  }));
 }
 const docNode=doc;
 let websitePending=false,websiteController=null;
 async function loadWebsite(run=false){
  if(websitePending||destroyed||typeof (run?inspectWebsite:readWebsite)!=='function')return;
  websitePending=true;websiteButton.disabled=true;websiteController=new AbortController();
  const timer=win.setTimeout(()=>websiteController?.abort(),22000);
  if(run)websiteState.textContent='Inspecting the public site…';
  try{const result=await (run?inspectWebsite:readWebsite)(websiteController.signal);if(!destroyed)renderWebsiteReceipt(result);}
  catch(err){websiteSchedule.hidden=true;if(!destroyed)websiteState.textContent=err?.message==='browser_access_required'?'Use your existing HUD access key to continue. Saved results remain available.':'Website tool is unavailable. No result is assumed.';}
  finally{win.clearTimeout(timer);websitePending=false;websiteController=null;websiteButton.disabled=typeof inspectWebsite!=='function';}
 }
 const websiteButton=button(doc,'Inspect live website',()=>void loadWebsite(true),'rw-button rw-primary');websiteButton.disabled=typeof inspectWebsite!=='function';
 websiteTool.append(websiteButton,websiteState,websiteSchedule,websiteFacts,websiteNavigation,askWebsite,make(doc,'small','rw-source','Checks sampled HTML, including language, zoom declarations and simple same-site navigation paths. Not a rendered accessibility or WCAG conformance audit, link crawl or deployment verification.'));
 website.append(websiteTool);
 const discoveryTool=group(doc,'SEARCH DISCOVERY','Check robots & sitemap','Read the two public discovery files, with exact response evidence. Does not submit URLs, crawl pages, or prove Google indexing.');
 const discoveryState=make(doc,'p','rw-source','No saved audit yet.'),discoveryRows=make(doc,'div','rw-discovery-results');discoveryState.setAttribute('role','status');
 let discoveryCtl=null;
 function paintDiscovery(value){
  const report=searchDiscoveryEvidence(value,now());discoveryPrompt=publicWebsitePrompt('search-discovery',value,now());askDiscovery.hidden=!discoveryPrompt||typeof stageChatContext!=='function';discoveryRows.replaceChildren();
  if(!report){discoveryState.textContent='Audit unavailable. No result is assumed.';return;}
  if(!report.receipt){discoveryState.textContent=report.inProgress?'Audit in progress.':'No audit saved. Run a check when needed.';return;}
  discoveryState.textContent='Observed '+time(report.receipt.observedAt)+(report.receipt.actor==='worker'?' · automatic worker audit':'')+(value.reused?' · recent receipt reused':'')+(report.inProgress?' · newer audit in progress':'');
  const descriptions={observed_robots:'Robots directives observed',observed_sitemap:'Sitemap structure observed',redirect_rejected:'Unexpected redirect rejected',http_error:'HTTP error',unexpected_content_type:'Unexpected content type',size_limit:'File exceeded the 64 KiB limit',unavailable:'Unable to read',invalid_text:'Invalid UTF-8',empty:'Empty file',unexpected_document:'Unexpected document',unrecognized_robots:'No recognizable robots directives',unrecognized_sitemap:'Unrecognized sitemap structure'};
  for(const f of report.receipt.files){
   const block=make(doc,'article','rw-discovery-file'),link=linked(doc,f.kind==='robots'?'robots.txt ↗':'sitemap.xml ↗',f.url);
   link.target='_blank';link.rel='noopener noreferrer';
   block.append(link,make(doc,'strong','',(f.http_status===null?'No response':String(f.http_status))+' · '+descriptions[f.state]));
   const facts=[];
   if(f.state==='observed_robots')facts.push('Wildcard user-agent: '+(f.wildcard_agent?'observed':'not found'),'Root disallow directive: '+(f.root_disallow_directive?'observed · review rules':'not found'),'Site sitemap declaration: '+(f.declares_site_sitemap?'observed':'not found'));
   if(f.state==='observed_sitemap')facts.push((f.document_type==='urlset'?'URL set':'Sitemap index')+' · '+f.location_elements+' location elements',...(f.homepage_listed===null?['Child sitemaps not fetched']:['Homepage entry: '+(f.homepage_listed?'observed':'not found')]));
   if(f.sha256)facts.push(f.bytes.toLocaleString()+' bytes · SHA-256 '+f.sha256);
   for(const fact of facts)block.append(make(doc,'p','rw-source',fact));discoveryRows.append(block);
  }
 }
 async function loadDiscovery(run=false){
  if(discoveryCtl||destroyed||typeof(run?auditDiscovery:readDiscovery)!=='function')return;
  const ctl=new AbortController();discoveryCtl=ctl;discoveryButton.disabled=true;const timer=win.setTimeout(()=>ctl.abort(),20000);
  if(run)discoveryState.textContent='Checking two public discovery files…';
  try{const value=await (run?auditDiscovery:readDiscovery)(ctl.signal);if(discoveryCtl===ctl&&!destroyed)paintDiscovery(value);}
  catch(err){if(discoveryCtl===ctl&&!destroyed)discoveryState.textContent=err?.message==='browser_access_required'?'Use your existing HUD access key to continue.':'Audit unavailable. No result is assumed.';}
  finally{win.clearTimeout(timer);if(discoveryCtl===ctl){discoveryCtl=null;discoveryButton.disabled=typeof auditDiscovery!=='function';}}
 }
 const discoveryButton=button(doc,'Audit search discovery',()=>void loadDiscovery(true),'rw-button rw-primary');discoveryButton.disabled=typeof auditDiscovery!=='function';
 discoveryTool.append(discoveryButton,discoveryState,discoveryRows,askDiscovery,make(doc,'small','rw-source','Observed directives, not a full robots policy evaluator or XML schema validator. One owner-initiated audit per 15 minutes.'));
 website.append(discoveryTool);
 website.append(button(doc,'Open saved website reports',()=>navigate('files')));
 webTools.append(button(doc,'Request website change',()=>{navigate('ai');const input=aiMount.querySelector('#rvc form textarea');if(input&&!input.disabled&&!input.value.trim()){input.value='Update the ROVOR website: ';input.dispatchEvent(new win.Event('input',{bubbles:true}));input.focus({preventScroll:true});}},'rw-button rw-primary'));
 website.append(webTools,group(doc,'PUBLISH','Netlify','Preview and publish access have not been verified. No deployment action is exposed.'));
 const google=views.get('google'),googleTools=group(doc,'COMPANY ACCOUNT','Google Workspace','Private, read-only connections to ROVOR business services. No email or file contents are copied into AI.');
 const googleRows=make(doc,'div','rw-tool-list'),googleState=make(doc,'p','rw-source','Connection not checked.'),googleNodes=new Map();
 googleState.setAttribute('role','status');
 const googleLabels={authorization_required:'Google authorization required',authorization_unconfirmed:'Authorization unconfirmed',authorization_scope_invalid:'Authorization scope invalid',account_mismatch:'Account not verified',access_denied:'Access denied',temporarily_limited:'Temporarily limited',unavailable:'Unavailable',scope_required:'Additional read-only permission required',property_required:'Property configuration required',unconfirmed_response:'Service response unconfirmed',verified_readonly:'Verified read-only',partial:'Some services verified'};
 const googleServices={gmail:'Gmail',drive:'Drive',docs:'Docs',sheets:'Sheets',calendar:'Calendar',people:'Contacts',analytics:'Analytics',search_console:'Search Console'};
 for(const [key,label] of Object.entries(googleServices)){
  const row=make(doc,'div','rw-tool-row'),state=make(doc,'small','','Not checked');row.append(make(doc,'strong','',label),state);googleRows.append(row);googleNodes.set(key,state);
 }
 let googleCtl=null;
 function clearGoogleBusiness(){
  googleCtl?.abort();googleCtl=null;googleState.textContent='Connection not checked.';
  for(const node of googleNodes.values())node.textContent='Not checked';
  googleCheck.disabled=false;
 }
 const googleNumber=n=>Number.isSafeInteger(n)&&n>=0?n.toLocaleString():null;
 function paintGoogleBusiness(value){
  if(value?.source!=='rovor_google_business_readonly'||!Array.isArray(value.services))throw Error('invalid_response');
  googleState.textContent=googleLabels[value.state]||'Connection unconfirmed';
  for(const node of googleNodes.values())node.textContent='Not confirmed';
  for(const entry of value.services){
   const node=googleNodes.get(entry?.service);if(!node)continue;
   let label=googleLabels[entry.state]||'Not confirmed';
   if(entry.state==='verified_readonly'){
    if(value.account_verified!==true){node.textContent='Account not verified';continue;}
    if(entry.service==='gmail'&&googleNumber(entry.unread)!==null)label+=' · '+googleNumber(entry.unread)+' unread';
    if(entry.service==='people'&&googleNumber(entry.contacts)!==null)label+=' · '+googleNumber(entry.contacts)+' contacts';
    if(entry.service==='analytics'&&entry.window_days===7&&[entry.active_users,entry.views,entry.sessions].every(n=>googleNumber(n)!==null))label+=' · 7 days: '+googleNumber(entry.active_users)+' users, '+googleNumber(entry.views)+' views, '+googleNumber(entry.sessions)+' sessions';
    if(['drive','docs','sheets'].includes(entry.service))label+=' · metadata only';
   }
   node.textContent=label;
  }
 }
 async function loadGoogleBusiness(){
  if(googleCtl||destroyed||current!=='google'||typeof win.fetch!=='function')return;
  const ctl=new AbortController();googleCtl=ctl;googleCheck.disabled=true;googleState.textContent='Checking company account…';
  const timer=win.setTimeout(()=>ctl.abort(),45000);
  try{
   const response=await win.fetch('/api/hud/owner/google-business/status',{method:'GET',credentials:'same-origin',cache:'no-store',signal:ctl.signal});
   if(googleCtl!==ctl||destroyed||current!=='google')return;
   if(response.status===401||response.status===403){googleState.textContent='Activate owner access to view business services.';for(const node of googleNodes.values())node.textContent='Owner access required';return;}
   if(!response.ok)throw Error('unavailable');
   const value=await response.json();if(googleCtl===ctl&&!destroyed&&current==='google')paintGoogleBusiness(value);
  }catch{if(googleCtl===ctl&&!destroyed&&current==='google'){googleState.textContent='Connection unavailable. No access is assumed.';for(const node of googleNodes.values())node.textContent='Not confirmed';}}
  finally{win.clearTimeout(timer);if(googleCtl===ctl){googleCtl=null;googleCheck.disabled=false;}}
 }
 const googleCheck=button(doc,'Check connections',()=>void loadGoogleBusiness(),'rw-button rw-primary');
 googleTools.append(googleCheck,googleState,googleRows);google.append(googleTools);
 function showSystem(level){
  management.hidden=level!=='management';devSection.hidden=level!=='developer';
  managerMode.setAttribute('aria-pressed',String(level==='management'));developerMode.setAttribute('aria-pressed',String(level==='developer'));
  system.dataset.level=level;
 }
 let latestLedger=null,lastVerifiedLedger=null,lastVerifiedTimeline=null,lastUsageReport=null,ledgerAuthLost=false,latestUsage=null,latestEngineering=null,deferredUsage;
 const appNodes=new Map();
 const actions={chat:()=>mountChat?navigate('ai'):openAsk(),assign:()=>openTaskComposer(),tasks:()=>openNative('tasks'),projects:()=>navigate('projects'),files:()=>navigate('files'),creative:()=>navigate('creative'),workforce:()=>navigate('work'),network:()=>navigate('network'),diagnostics:()=>openNative('systems'),website:()=>navigate('website')};
 const links={review:'/workforce-review.html',gateway:'/api/hud/owner/omniroute'};
 const actionTitles={chat:'Open AI',assign:'Describe work',review:'Open internal records',tasks:'Open task queue',projects:'Open projects',files:'Find files',creative:'Open studio',workforce:'Open workforce',network:'Open intelligence',diagnostics:'Inspect system',gateway:'Open gateway',website:'Open inspection'};
 function renderCapabilities(){
  if(current==='ai')return;
  for(const app of workspaceCapabilities({workforce:latestLedger,usage:latestUsage,engineering:latestEngineering})){
    if(app.id==='review'||app.id==='git')continue;
   let row=appNodes.get(app.id);
   if(!row){
    const card=make(doc,'article','rw-app'),title=make(doc,'h3','',app.name),badge=make(doc,'span','rw-app-status'),detail=make(doc,'p','rw-app-detail');
    card.dataset.app=app.id;card.append(title,badge,detail);
    if(app.action){const action=links[app.action]?linked(doc,actionTitles[app.action],links[app.action]):button(doc,actionTitles[app.action],actions[app.action]);
     // The developer-only review link intentionally retains its authenticated route.
     card.append(action);}
    (app.group==='owner'?appList:app.group==='management'?mgmtList:devList).append(card);
    row={card,badge,detail};appNodes.set(app.id,row);
   }
   row.card.dataset.state=app.state;row.badge.textContent=capabilityLabels[app.state];row.detail.textContent=app.detail;
  }
 }

 systemCard.append(linked(doc,'OmniRoute management →','/api/hud/owner/omniroute'),linked(doc,'Provider usage & limits →','/usage?view=cloud'),button(doc,'Live workforce status →',()=>navigate('work')),button(doc,'Repository API capacity →',()=>openNative('quota')));
 system.append(launch,modeStrip,management,devSection);showSystem('management');
 const {assignDialog,assignTitle,assignClose,assignIntro,assignProjectNote,assignStatus,assignList,assignDetail,assignName,assignMeta,assignPrompt,assignConsent,assignConsentText,assignSubmit,assignAddBatch,assignBatch,assignBatchTitle,assignBatchRows,assignBatchConsent,assignBatchSubmit,assignReview,assignReload,assignRecovery,recoverOwnerAccess}=
  buildAssignmentDialog({doc,make,button,linked,root,closeAssignment,submitAssignment,addReviewedTask,submitAssignmentBatch,loadAssignments,mountChat,navigate,openAsk,customize});
 let assignCtrl=null,assignBusy=false,assignSubmitting=false,assignModel=null,assignSelected=null,assignReturn=null,assignRole='',assignProject=null,assignPreferred=null;const reviewedBatch=new Map();
 function assignmentControls(){
  const projectValid=!assignProject||projectCurrent?.id===assignProject.id&&projectCurrent?.revision===assignProject.revision&&projectCurrent.stage!=='closed'&&!projectDirty&&!knowledgeDirty;
  const ready=!assignBusy&&assignModel?.ready===true&&latestLedger?.enabled===true&&projectValid;
  assignSubmit.disabled=!ready||!assignSelected||!assignConsent.checked||reviewedBatch.size>0;
  assignAddBatch.hidden=!(assignModel?.batchLimit>=2);
  assignAddBatch.disabled=!ready||!assignSelected||!assignConsent.checked||reviewedBatch.has(assignSelected?.job_id)||reviewedBatch.size>=assignModel?.batchLimit;
  assignBatchSubmit.disabled=!ready||reviewedBatch.size<2||reviewedBatch.size>assignModel?.batchLimit||!assignBatchConsent.checked;
  assignBatchConsent.disabled=assignBusy;assignReload.disabled=assignBusy;assignClose.disabled=assignSubmitting;assignConsent.disabled=assignBusy;
 }
 function paintReviewedBatch(){
  assignBatch.hidden=reviewedBatch.size===0;assignBatchTitle.textContent=reviewedBatch.size+' reviewed tasks · capacity '+(assignModel?.batchLimit??0);
  assignBatchRows.replaceChildren(...[...reviewedBatch.values()].map(item=>{
   const row=make(doc,'div','rw-tool-row');row.append(make(doc,'strong','',item.title),make(doc,'small','',item.employee),button(doc,'Remove',()=>{if(assignBusy)return;reviewedBatch.delete(item.job_id);assignBatchConsent.checked=false;paintReviewedBatch();assignmentControls();},'rw-button'));return row;
  }));
 }
 function addReviewedTask(){
  if(assignAddBatch.disabled||!assignSelected)return;
  reviewedBatch.set(assignSelected.job_id,assignSelected);assignBatchConsent.checked=false;assignConsent.checked=false;
  paintReviewedBatch();assignmentControls();
 }
 assignConsent.addEventListener('change',assignmentControls);assignBatchConsent.addEventListener('change',assignmentControls);
 function selectAssignment(item){
  assignSelected=item;assignConsent.checked=false;assignDetail.hidden=!item;
  assignName.textContent=item?.title||'';assignMeta.textContent=item?item.employee+' · '+item.kind+' · Source '+item.source_commit.slice(0,12):'';
  assignPrompt.textContent=item?.prompt||'';
  for(const b of assignList.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.jobId===item?.job_id));
  assignmentControls();if(item)assignDetail.scrollIntoView({block:'nearest'});
 }
 async function loadAssignments(){
  if(assignBusy||!assignDialog.open)return;
  assignCtrl?.abort();assignCtrl=new AbortController();const ctl=assignCtrl,timer=win.setTimeout(()=>ctl.abort(),12000);
  assignBusy=true;assignModel=null;reviewedBatch.clear();assignBatchConsent.checked=false;paintReviewedBatch();assignList.replaceChildren();selectAssignment(null);assignReview.hidden=true;assignmentControls();
  assignIntro.hidden=false;assignRecovery.hidden=true;assignReload.textContent='Reload tasks';
  assignStatus.textContent='Reading current reviewed public assignments…';
  try{
   const value=await readCanonicalAssignments(ctl.signal,assignRole);
   if(assignRole&&value?.employee_filter!==assignRole)throw Error('assignment_role_unconfirmed');
   const checked=await canonicalAssignmentEvidence(value,assignmentDigest);
   if(destroyed||assignCtrl!==ctl||!assignDialog.open)return;
   if(!checked)throw Error('assignment_packet_unconfirmed');
   assignModel=checked;
   const eligibleItems=checked.items.filter(item=>!assignRole||item.employee===assignRole);
   for(const item of eligibleItems){
    const b=button(doc,'',()=>selectAssignment(item),'rw-assign-choice');
    b.dataset.jobId=item.job_id;b.setAttribute('aria-pressed','false');
    b.append(make(doc,'small','',item.employee+' · '+item.kind),make(doc,'strong','',item.title));assignList.append(b);
   }
   assignStatus.textContent=!eligibleItems.length?(assignRole?'No reviewed public assignments are currently available for '+assignRole+'.':'No new reviewed canonical tasks are available.'):
    checked.ready?(checked.batchLimit>=2?'Choose a task, or review up to '+checked.batchLimit+' tasks for a single approved batch.':'Choose an assignment to see its exact instructions.'):assignmentReadinessMessage(checked);
   if(assignPreferred){
    const selected=matchingAssignmentPreview(eligibleItems,assignPreferred);assignPreferred=null;
    if(selected)selectAssignment(selected);
    else assignStatus.textContent='That task changed or is no longer available. Review the current choices; no approval was carried over.';
   }
  }catch(err){
   if(!destroyed&&assignDialog.open&&assignCtrl===ctl){
    if(['owner_access_required','owner_session_required'].includes(err?.message)){
     recoverOwnerAccess();
    }else assignStatus.textContent='Tasks could not be verified. None were queued.';
   }
  }
  finally{win.clearTimeout(timer);if(assignCtrl===ctl){assignCtrl=null;assignBusy=false;assignmentControls();}}
 }
 async function recoverAssignmentReceipt(selected,project,submittedAt,originalCtrl){
  const readCtrl=new AbortController(),readTimer=win.setTimeout(()=>readCtrl.abort(),9000);
  let matches=null,projectLinked=false;
  assignStatus.textContent='Queue response interrupted. Checking the durable ledger; no retry is being sent…';
  try{
   matches=recoveredCanonicalAssignments(await readWorkforce(readCtrl.signal),selected,submittedAt,now());
   if(matches?.length===selected.length&&project){
    const d=await readProjects(new URLSearchParams({id:project.id}),readCtrl.signal),rows=projectAssignments(d?.assignments,now());
    projectLinked=!!(d?.source==='private_d1_project_library'&&d.project?.id===project.id&&d.project.revision===project.revision&&
     rows&&selected.every(x=>rows.some(j=>j.id===x.job_id)));
    if(projectLinked&&!destroyed&&assignCtrl===originalCtrl&&projectCurrent?.id===project.id&&projectCurrent.revision===project.revision){paintAssignments(rows);assignmentNotice.textContent='Existing recorded assignments and project links confirmed. No retry sent.';}
   }
  }catch{}finally{win.clearTimeout(readTimer);}
  if(destroyed||assignCtrl!==originalCtrl)return;
  const count=matches?.length??0,all=count===selected.length;
  if(all)assignStatus.textContent=count+' exact recorded assignment'+(count===1?'':'s')+' found in the durable ledger. No retry sent.'+(project?(projectLinked?' Project link confirmed.':' Project link not confirmed; check the project.'):'');
  else assignStatus.textContent=count?'Only '+count+' of '+selected.length+' exact assignments were visible. Check the durable queue before retrying.':'Queue intake remains unconfirmed. Check the durable queue before retrying.';
  assignReview.href=selected.length===1&&all?'/workforce-review.html#job-'+selected[0].job_id:'/workforce-review.html';assignReview.hidden=false;
  void refresh();
 }
 async function submitAssignment(){
  if(assignSubmit.disabled||!assignSelected)return;
  const item=assignSelected,project=assignProject,submittedAt=now(),ctl=new AbortController();assignCtrl=ctl;const timer=win.setTimeout(()=>ctl.abort(),15000);
  assignBusy=true;assignSubmitting=true;assignmentControls();assignStatus.textContent='Queueing the exact selected assignment…';
  try{
   const value=await queueCanonicalAssignment({confirm:'queue_one_public_canonical_assignment',task_id:item.task_id,revision:item.revision,source_commit:item.source_commit,packet_sha256:item.packet_sha256,...(project?{project:{id:project.id,revision:project.revision}}:{})},ctl.signal);
   if(value?.id!==item.job_id||value.queued!==true||value.execution_started!==false||value.owner_review_required!==true)throw Error('assignment_intake_unconfirmed');
   if(destroyed||assignCtrl!==ctl)return;
   assignModel=null;assignList.replaceChildren();selectAssignment(null);assignStatus.textContent=item.employee+' · '+item.title+' queued. The cloud worker will check available free routes.';
   assignReview.href='/workforce-review.html#job-'+item.job_id;assignReview.hidden=false;
   if(project){
    // An accepted queue acknowledgment is not enough to claim a project
    // link. Independently read the exact saved project and job reference.
    if(value.project_link?.id!==project.id||value.project_link.revision!==project.revision)
     assignStatus.textContent='Task queued; project link not confirmed. Check the project before retrying.';
    else try{
     const d=await readProjects(new URLSearchParams({id:project.id}),ctl.signal),rows=projectAssignments(d?.assignments,now());
     if(destroyed||assignCtrl!==ctl)return;
     if(d?.source!=='private_d1_project_library'||d.project?.id!==project.id||d.project.revision!==project.revision||!rows?.some(x=>x.id===item.job_id))
      throw Error('project_link_readback_unconfirmed');
     if(projectCurrent?.id===project.id&&projectCurrent.revision===project.revision){paintAssignments(rows);assignmentNotice.textContent='Task queued and linked. No private project context sent.';}
     assignStatus.textContent=item.employee+' · '+item.title+' queued and linked to '+project.title+'. The cloud worker will check free routes.';
    }catch{if(!destroyed&&assignCtrl===ctl)assignStatus.textContent='Task queued; project link readback unavailable. Check the project before retrying.';}
   }
   void refresh();
  }catch(err){if(!destroyed&&assignCtrl===ctl){assignModel=null;assignList.replaceChildren();selectAssignment(null);if(err?.message==='canonical_assignment_source_changed'||err?.message==='canonical_assignment_candidate_changed'){assignStatus.textContent='The task source changed. Reload the tasks and review the current instructions before starting.';}else await recoverAssignmentReceipt([item],project,submittedAt,ctl);}}
  finally{win.clearTimeout(timer);if(assignCtrl===ctl){assignCtrl=null;assignBusy=false;assignSubmitting=false;assignmentControls();}}
 }
 async function submitAssignmentBatch(){
  if(assignBatchSubmit.disabled||!assignModel)return;
  const selected=[...reviewedBatch.values()],project=assignProject,submittedAt=now(),ctl=new AbortController();assignCtrl=ctl;const timer=win.setTimeout(()=>ctl.abort(),20000);
  assignBusy=true;assignSubmitting=true;assignmentControls();assignStatus.textContent='Queueing '+selected.length+' exact reviewed public assignments…';
  try{
   const value=await queueCanonicalAssignment({confirm:'queue_selected_public_canonical_batch',source_commit:assignModel.sourceCommit,
    items:selected.map(x=>({task_id:x.task_id,revision:x.revision,packet_sha256:x.packet_sha256})),...(project?{project:{id:project.id,revision:project.revision}}:{})},ctl.signal);
   if(value?.queued!==true||value.execution_started!==false||value.owner_review_required!==true||value.mac_required!==false||
      !Array.isArray(value.ids)||JSON.stringify(value.ids)!==JSON.stringify(selected.map(x=>x.job_id)))throw Error('assignment_intake_unconfirmed');
   if(destroyed||assignCtrl!==ctl)return;
   reviewedBatch.clear();assignBatchConsent.checked=false;assignModel=null;paintReviewedBatch();assignList.replaceChildren();selectAssignment(null);
   assignStatus.textContent=selected.length+' public tasks queued. The hosted worker will verify free routes and run eligible assignments one at a time.';
   assignReview.href='/workforce-review.html';assignReview.hidden=false;
   if(project){
    if(value.project_link?.id!==project.id||value.project_link.revision!==project.revision)assignStatus.textContent='Batch queued; project links unconfirmed. Check the project before retrying.';
    else try{
     const d=await readProjects(new URLSearchParams({id:project.id}),ctl.signal),rows=projectAssignments(d?.assignments,now());
     if(destroyed||assignCtrl!==ctl)return;
     if(d?.source!=='private_d1_project_library'||d.project?.id!==project.id||d.project.revision!==project.revision||!selected.every(x=>rows?.some(j=>j.id===x.job_id)))throw Error('project_link_readback_unconfirmed');
     if(projectCurrent?.id===project.id&&projectCurrent.revision===project.revision){paintAssignments(rows);assignmentNotice.textContent='Batch queued and linked. No private project context sent.';}
     assignStatus.textContent=selected.length+' tasks queued and linked to '+project.title+'. Free-route verification still applies.';
    }catch{if(!destroyed&&assignCtrl===ctl)assignStatus.textContent='Batch queued; project links could not be verified. Check the project before retrying.';}
   }
   void refresh();
  }catch(err){if(!destroyed&&assignCtrl===ctl){reviewedBatch.clear();assignBatchConsent.checked=false;assignModel=null;paintReviewedBatch();assignList.replaceChildren();selectAssignment(null);
    if(err?.message==='canonical_assignment_source_changed'||err?.message==='canonical_assignment_candidate_changed')assignStatus.textContent='The task source changed. Reload and review each current task before starting.';else await recoverAssignmentReceipt(selected,project,submittedAt,ctl);}}
  finally{win.clearTimeout(timer);if(assignCtrl===ctl){assignCtrl=null;assignBusy=false;assignSubmitting=false;assignmentControls();}}
 }
 function openAssignment(role='',project=null,preferred=null){
  if(typeof readCanonicalAssignments!=='function'||typeof queueCanonicalAssignment!=='function'){win.location.assign('/workforce-review.html#canonical-assignment');return;}
  if(assignDialog.open)return;assignPreferred=preferred;assignRole=typeof role==='string'&&role.length<=50?role:'';
  assignProject=project&&projectId(project.id)&&Number.isSafeInteger(project.revision)&&project.revision>0&&typeof project.title==='string'?{...project}:null;
  assignTitle.textContent=assignProject?'Assign to project':assignRole?'Assign '+assignRole:'Assign a task';
  assignProjectNote.hidden=!assignProject;assignProjectNote.textContent=assignProject?'Project: '+assignProject.title+' · The link stays private; no project notes or context are sent to the model.':'';
  assignConsentText.textContent=assignProject?'I reviewed this exact public task. Queue it and link it to this saved project.':'I reviewed this exact public task. Queue it through the free hosted workforce.';
  assignSubmit.textContent=assignProject?'Queue and link task':'Queue task';
  assignReturn=doc.activeElement;assignDialog.showModal();
  void loadAssignments();
 }
 function closeAssignment(){
  if(assignSubmitting)return;assignCtrl?.abort();assignCtrl=null;assignBusy=false;assignModel=null;reviewedBatch.clear();assignBatchConsent.checked=false;paintReviewedBatch();selectAssignment(null);
  if(assignDialog.open)assignDialog.close();assignProject=null;assignPreferred=null;
  if(assignReturn?.isConnected)assignReturn.focus({preventScroll:true});assignReturn=null;
 }
 assignDialog.addEventListener('cancel',event=>{event.preventDefault();closeAssignment();});
 const resultDialog=make(doc,'dialog','rw-result-dialog');resultDialog.setAttribute('aria-label','Employee result');
 const resultHeader=make(doc,'header','rw-assign-head'),resultTitle=make(doc,'h2','','Employee result'),resultClose=button(doc,'Close',()=>closeNativeResult());
 resultHeader.append(resultTitle,resultClose);
 const resultMeta=make(doc,'p','rw-source'),resultBody=make(doc,'pre','rw-source-excerpt'),resultNote=make(doc,'p','rw-source');resultNote.setAttribute('role','status');
 const resultActions=make(doc,'div','rw-actions'),resultSource=linked(doc,'Open applied source commit','#','rw-button'),resultUsage=make(doc,'p','rw-source');resultSource.hidden=resultUsage.hidden=true;resultSource.target='_blank';resultSource.rel='noopener noreferrer';
 const resultKeep=button(doc,'Keep work',()=>void decideNativeResult('passed'),'rw-button rw-primary'),resultReject=button(doc,'Reject work',()=>void decideNativeResult('failed'),'rw-button rw-stop-workforce'),resultCancel=button(doc,'Cancel queued task',()=>void cancelNativeQueued(),'rw-button rw-stop-workforce');
 const resultLater=button(doc,'Close result',()=>closeNativeResult()),resultDownload=linked(doc,'Download exact result','#','rw-button'),resultWord=linked(doc,'Download Word (.docx)','#','rw-button'),resultDesk=linked(doc,'Full review details','/workforce-review.html','rw-button');
 const resultEdit=button(doc,'Edit private copy',()=>{
  if(resultEdit.disabled||!resultJob?.saved)return;
  if(!preparePrivateTextFromChat(resultBody.textContent,'deliverable',resultJob.id)){
   resultNote.textContent='Finish or clear your existing document draft, or download this result if it exceeds the private text limit.';return;
  }
  closeNativeResult();
 },'rw-button');
 resultBody.setAttribute('tabindex','0');resultDownload.download=resultWord.download='';resultActions.append(resultCancel,resultLater,resultDownload,resultWord,resultEdit,button(doc,'Give feedback in Ask ROVOR',()=>{const title=resultJob?.title||'the result';closeNativeResult();navigate('ai');const input=aiMount.querySelector('#rvc form textarea');if(input&&!input.disabled&&!input.value.trim()){input.value='Feedback on '+title+': ';input.dispatchEvent(new win.Event('input',{bubbles:true}));input.focus({preventScroll:true});}}));
 resultDialog.append(resultHeader,resultMeta,resultUsage,resultBody,resultNote,resultActions);root.append(resultDialog);
 let resultJob=null,resultLoaded=false,resultBusy=false,resultWriting=false,resultArmed=null,resultCtrl=null,resultReturn=null;
 const resultCanDecide=()=>false;
 const resultCanCancel=()=>resultLoaded&&!resultBusy&&typeof writeWorkforceControl==='function'&&resultJob?.queueCancellable===true;
 function resultControls(){
  const can=resultCanDecide();
  resultKeep.hidden=resultReject.hidden=!resultJob||resultJob.category!=='review';
  resultKeep.disabled=resultReject.disabled=!can;
  resultKeep.textContent=resultArmed==='passed'?'Confirm keep':'Keep work';
  resultReject.textContent=resultArmed==='failed'?'Confirm reject':'Reject work';
  resultCancel.hidden=resultJob?.queueCancellable!==true;resultCancel.disabled=!resultCanCancel();
  resultCancel.textContent=resultArmed==='cancel'?'Confirm cancellation':'Cancel queued task';
  resultBody.hidden=!resultJob?.saved;resultEdit.hidden=!resultLoaded||!resultJob?.saved||!controlsOwner;resultEdit.disabled=resultEdit.hidden||resultBusy;resultDownload.hidden=resultWord.hidden=!resultLoaded||!resultJob?.saved;resultLater.hidden=!resultJob?.saved;resultClose.disabled=resultLater.disabled=resultWriting;
 }
 async function verifiedResult(job,signal){
  const d=await readWorkforceDraft(job.id,signal);
  if(d?.id!==job.id||d.state!=='needs_review'||d.output_sha256!==job.digest||typeof d.output!=='string'||!d.output.trim()||d.output.length>30000)
   throw Error('result_unconfirmed');
  const hash=Array.from(new Uint8Array(await win.crypto.subtle.digest('SHA-256',new TextEncoder().encode(d.output))),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!==job.digest)throw Error('result_digest_mismatch');
  return d;
 }
 async function currentQueuedResult(job,signal){
  const d=await readWorkforceDraft(job.id,signal);
  if(d?.id!==job.id||d.title!==job.title||d.employee!==job.employee||d.state!=='queued'||
     d.owner_queue_cancel_ready!==1||d.human_review!=='not_recorded'||d.output!==null||d.output_sha256!==null)throw Error('queue_changed');
  return d;
 }
 async function openNativeResult(job,trigger){
  if(resultDialog.open||!activityId.test(job.id)||(!job.saved&&!job.queueCancellable)||(job.saved&&(ownerTechnicalRecord(job)||job.ownerTechnical||!activityHash.test(job.digest||''))))return;
  resultJob=job;resultReturn=trigger;resultLoaded=false;resultBusy=true;resultArmed=null;resultSource.hidden=resultUsage.hidden=true;resultSource.href='#';resultUsage.textContent='';
  resultDialog.setAttribute('aria-label',job.saved?'Employee result':'Queued employee assignment');
  resultTitle.textContent=job.title;resultMeta.textContent=job.employee+' · '+job.label;resultBody.textContent='';resultNote.textContent=job.saved?'Reading the exact saved result…':'Checking whether this assignment is still queued…';
  resultDesk.href='/workforce-review.html#job-'+job.id;resultDownload.href=job.saved?'/api/hud/workforce/artifact/'+job.id+'/'+job.digest:'#';resultWord.href=job.saved?'/api/hud/workforce/artifact/'+job.id+'/'+job.digest+'/docx':'#';
  resultDialog.showModal();resultControls();
  const ctl=new AbortController();resultCtrl=ctl;const timer=win.setTimeout(()=>ctl.abort(),12000);
  try{
   if(job.queueCancellable){
    await currentQueuedResult(job,ctl.signal);
    if(destroyed||resultCtrl!==ctl||!resultDialog.open)return;
    resultLoaded=true;resultNote.textContent='Still queued. You can cancel this assignment without changing STOP or any other job.';
   }else{
    const d=await verifiedResult(job,ctl.signal);
    if(destroyed||resultCtrl!==ctl||!resultDialog.open)return;
    resultBody.textContent=d.output;resultLoaded=true;
    if(d.human_review!=='not_recorded'||d.applied_commit||d.superseded_commit||['unsupported_proposal','unsafe_metadata'].includes(d.functional_rejection)||['proposal_invalid','review_preflight_failed','review_attempt_failed','independent_review_escalated','protected_ci_failed','closed_unmerged'].includes(d.native_source_resolution)||sourceWriteEvidence(d,now()))resultJob={...job,category:'result'};
    const proof=savedResultProof(d,job,now());
    if(proof?.usage){const u=proof.usage;resultUsage.textContent=u.label+' · '+u.input.toLocaleString()+' input / '+u.output.toLocaleString()+' output tokens · recorded hosted receipt';resultUsage.hidden=false;}
    if(proof?.source){resultSource.href=proof.source.href;resultSource.textContent=proof.source.label;resultSource.hidden=false;}
    resultNote.textContent=proof?.rejected||'Exact saved result verified. Technical review and publication checks remain the workforce’s responsibility.';
   }
  }catch{if(!destroyed&&resultCtrl===ctl)resultNote.textContent=job.queueCancellable?'This assignment is no longer confirmed queued. Close and refresh to inspect its current state.':'The saved result could not be verified. No decision is available.';}
  finally{win.clearTimeout(timer);if(resultCtrl===ctl){resultCtrl=null;resultBusy=false;resultControls();}}
 }
 async function decideNativeResult(verdict){
  if(!resultCanDecide()||!['passed','failed'].includes(verdict))return;
  if(resultArmed!==verdict){
   resultArmed=verdict;resultNote.textContent=verdict==='passed'?'Keep this exact result? This permanent decision may queue a scoped repository change for separate review.':'Reject this exact result? This permanent decision does not start a retry.';
   resultControls();return;
  }
  const job=resultJob,ctl=new AbortController();resultCtrl=ctl;resultBusy=resultWriting=true;resultControls();resultNote.textContent='Checking current result and saving your decision…';
  const timer=win.setTimeout(()=>ctl.abort(),15000);
  try{
   const currentLedger=await readWorkforce(ctl.signal),current=workforceTimeline(currentLedger,now())?.rows.find(x=>x.id===job.id);
   if(current?.category!=='review'||current.digest!==job.digest)throw Error('review_changed');
   const original=await verifiedResult(job,ctl.signal);
   if(original.human_review!=='not_recorded'||original.applied_commit||original.superseded_commit)throw Error('review_changed');
   const saved=await saveWorkforceDecision({job_id:job.id,verdict,output_sha256:job.digest},ctl.signal);
   const check=await verifiedResult(job,ctl.signal);
   if(saved?.id!==job.id||saved.human_review!==verdict||saved.output_sha256!==job.digest||check.human_review!==verdict)throw Error('review_unconfirmed');
   if(destroyed||resultCtrl!==ctl)return;
   resultJob={...job,category:'result'};resultMeta.textContent=job.employee+' · '+(verdict==='passed'?'Owner accepted':'Owner rejected');
   resultNote.textContent=verdict==='passed'?'Keep confirmed in D1. Any scoped patch still requires its separate release checks.':'Reject confirmed in D1. No retry was started.';
   void refresh();
  }catch{if(!destroyed&&resultCtrl===ctl){resultLoaded=false;resultNote.textContent='Decision not confirmed. Close and reopen the current result before trying again.';void refresh();}}
  finally{win.clearTimeout(timer);if(resultCtrl===ctl){resultCtrl=null;resultBusy=resultWriting=false;resultArmed=null;resultControls();}}
 }
 async function cancelNativeQueued(){
  if(!resultCanCancel())return;
  if(resultArmed!=='cancel'){
   resultArmed='cancel';resultNote.textContent='Cancel only this queued assignment? No further claim will be allowed for it. Other assignments and STOP stay unchanged.';resultControls();return;
  }
  const job=resultJob,ctl=new AbortController();resultCtrl=ctl;resultBusy=resultWriting=true;resultControls();resultNote.textContent='Checking the current queue and cancelling…';
  const timer=win.setTimeout(()=>ctl.abort(),15000);
  try{
   await currentQueuedResult(job,ctl.signal);
   const saved=await writeWorkforceControl({action:'cancel_queued',job_id:job.id,confirm:'cancel_one_queued_assignment'},ctl.signal);
   const check=await readWorkforceDraft(job.id,ctl.signal);
   if(saved?.job_id!==job.id||saved.state!=='failed'||saved.error_code!=='owner_cancelled_before_claim'||saved.no_new_claim!==true||saved.replayed!==false||
    !Number.isSafeInteger(saved.cancelled_at)||saved.cancelled_at<=0||check?.id!==job.id||check.state!=='failed'||
    check.finished_at!==saved.cancelled_at||check.error_code!=='owner_cancelled_before_claim'||check.owner_queue_cancel_ready!==0||check.human_review!=='not_recorded'||check.output!==null)
    throw Error('cancel_unconfirmed');
   if(destroyed||resultCtrl!==ctl)return;
   resultJob={...job,queueCancellable:false,category:'problem'};resultMeta.textContent=job.employee+' · Cancelled by owner';
   resultNote.textContent='Cancellation confirmed in D1. No further claim or replay. Other assignments are unchanged.';
   void refresh();
  }catch{if(!destroyed&&resultCtrl===ctl){resultLoaded=false;resultNote.textContent='Cancellation not confirmed. The job may have been claimed. Close and refresh before trying again.';void refresh();}}
  finally{win.clearTimeout(timer);if(resultCtrl===ctl){resultCtrl=null;resultBusy=resultWriting=false;resultArmed=null;resultControls();}}
 }
 function closeNativeResult(){
  if(resultWriting)return;
  resultCtrl?.abort();resultCtrl=null;resultLoaded=resultBusy=false;resultArmed=null;resultJob=null;resultBody.textContent='';resultSource.hidden=resultUsage.hidden=true;resultSource.href='#';resultUsage.textContent='';
  if(resultDialog.open)resultDialog.close();
  if(resultReturn?.isConnected)resultReturn.focus({preventScroll:true});resultReturn=null;
 }
 resultDialog.addEventListener('cancel',event=>{event.preventDefault();closeNativeResult();});
 const findDialog=make(doc,'dialog','rw-spotlight');findDialog.setAttribute('aria-label','Find in ROVOR');
 const findHeader=make(doc,'div','rw-spot-head'),findInput=make(doc,'input','rw-spot-input');findInput.type='search';findInput.placeholder='Search ROVOR…';findInput.maxLength=80;findInput.setAttribute('aria-label','Search ROVOR records');
 const findClose=button(doc,'Close',()=>closeSearch(),'rw-button');findHeader.append(icon(doc,'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 6 6'),findInput,findClose);
 const findHelp=make(doc,'p','rw-spot-help','Find projects, notes, file names, jobs, images and models. File contents and chat history are not searched.');
 const findStatus=make(doc,'p','rw-source');findStatus.setAttribute('role','status');const findRows=make(doc,'div','rw-spot-results');
 findDialog.append(findHeader,findHelp,findStatus,findRows);root.append(findDialog);
 let findCtrl=null,findTimer=null,findReturn=null;
 function closeSearch(){
  findCtrl?.abort();findCtrl=null;win.clearTimeout(findTimer);
  if(findDialog.open)findDialog.close();
  if(findReturn?.isConnected)findReturn.focus({preventScroll:true});findReturn=null;
 }
 function openSearch(){
  if(findDialog.open)return;findReturn=doc.activeElement;findInput.value='';findStatus.textContent='Type at least two characters for private records.';paintSearch(null,'');
  findDialog.showModal();findInput.focus();
 }
 findDialog.addEventListener('cancel',event=>{event.preventDefault();closeSearch();});
 const shortcut=event=>{
  if((event.metaKey||event.ctrlKey)&&!event.altKey&&event.key.toLowerCase()==='k'){event.preventDefault();openSearch();}
 };
 doc.addEventListener('keydown',shortcut);
 function searchResult(title,info,action,secondary=null){
  const row=make(doc,'div','rw-spot-row'),primary=button(doc,'',()=>{closeSearch();action();},'rw-spot-result');primary.dataset.searchAction='primary';
  const label=make(doc,'span','rw-spot-label');label.append(make(doc,'strong','',title),make(doc,'small','',info));primary.append(label,make(doc,'span','rw-spot-chevron','›'));row.append(primary);
  if(secondary){const b=button(doc,secondary.label,()=>{closeSearch();secondary.action();},'rw-button');row.append(b);}return row;
 }
 function searchSection(name,rows,more=false){if(!rows.length)return null;const g=make(doc,'section','rw-spot-group');g.append(make(doc,'h3','',name+(more?' · top matches':'')),...rows);return g;}
 function paintSearch(data,query){
  const lower=query.toLowerCase(),sections=[];
  const add=(name,rows,more)=>{const section=searchSection(name,rows,more);if(section)sections.push(section);};
  add('Workspaces',navItems.filter(([id,label])=>!query||id.includes(lower)||label.toLowerCase().includes(lower)).map(([id,label])=>searchResult(label,'Open workspace',()=>navigate(id))));
  if(data){
   add('Projects',data.projects.items.map(p=>searchResult(p.title,PROJECT_STAGES[p.stage]+' · '+time(p.updated_at),()=>{navigate('projects');void showProject(p.id);})),data.projects.more);
   add('Project knowledge',data.knowledge.items.map(n=>searchResult(n.title,KNOWLEDGE_KINDS[n.kind]+' · '+n.project_title+' · '+time(n.updated_at),()=>{navigate('projects');void showProject(n.project_id,false,n.id);})),data.knowledge.more);
   if(data.documents)add('Private documents',data.documents.items.map(x=>searchResult(x.name,x.bytes.toLocaleString()+' B · '+time(x.created_at),()=>{if(ownerMutation){navigate('files');ownerNotice.textContent='Finish the current document operation first.';return;}ownerDocumentIntent=x;navigate('files');})),data.documents.more);
   add('Jobs & saved deliverables',data.jobs.items.filter(j=>!ownerTechnicalRecord(j)&&j.human_review!=='failed').map(j=>searchResult(j.title,j.employee+' · '+(j.state==='needs_review'?(j.human_review==='passed'?'Accepted':'Saved result'):j.state)+' · '+time(j.at),
     ()=>{if(j.file_sha){fileSearch.value=j.id.slice(0,80);setFileView('all',false);navigate('files');}else navigate('work');},j.file_sha?{label:'File',action:()=>{fileSearch.value=j.id.slice(0,80);setFileView('all',false);navigate('files');if(j.id.startsWith('gc-native-python-'))return;void openPreview({id:j.id,title:j.title,bytes:j.file_bytes,digest:j.file_sha,href:'/api/hud/workforce/artifact/'+j.id+'/'+j.file_sha},null);}}:null)),data.jobs.more);
   add('Employee records',data.employees.items.map(e=>searchResult(e.name,e.recorded_jobs+' recorded jobs · not active status',()=>{navigate('work');if(![...employeeSelect.options].some(x=>x.value===e.name)){const option=make(doc,'option','',e.name);option.value=e.name;employeeSelect.append(option);}employeeSelect.value=e.name;updateTimeline();})),data.employees.more);
   add('Saved images',data.images.items.map(x=>searchResult(x.prompt,x.width+' × '+x.height+' · '+time(x.finished_at),()=>{selectedConcept=x.id;navigate('creative');void showConcept(x);})),data.images.more);
   add('Hosted model records',data.models.items.map(x=>searchResult(x.model,providerLabels[x.provider]+' · '+(x.source==='catalog'?'Saved catalog':'Recorded usage')+' · not eligibility',()=>{
    navigate('network');
    if(['bazaarlink','kilo','requesty','clodfree','orcafree'].includes(x.provider)){
     // These routes live in the workforce provider panel, not the old
     // nine-provider catalog or the private Ask ROVOR model picker.
     fleetFilter='All';providerSearchIntent=x.provider;paintAdmission(admissionView);void refresh();return;
    }
    providerSearchIntent=null;directory.open=true;atlas.select(x.provider==='cloudflare-ai'?'cloudflare':x.provider);atlas.openModels(x.model,x.source==='logged'?'logged':'catalog');void refresh();
   })),data.models.more);
   const total=['projects','knowledge','documents','jobs','employees','images','models'].reduce((n,k)=>n+(data[k]?.items.length??0),0);
   findStatus.textContent=(total?total+' private matches'+(data.model_observed_at?' · model records read '+time(data.model_observed_at):' · no hosted model reading'):'No matching private records'+(data.model_observed_at===null?' · no hosted model reading':'')+'.')+(data.knowledge_available===false?' · Project knowledge search unavailable':'');
  }
  findRows.replaceChildren(...(sections.length?sections:[make(doc,'p','rw-muted',query?'No matching workspace or record.':'Type to find records.')]));
 }
 function startSearch(){
  findCtrl?.abort();findCtrl=null;win.clearTimeout(findTimer);const query=findInput.value.trim();
  paintSearch(null,query);
  if(query.length<2){findStatus.textContent='Type at least two characters for private records.';return;}
  if(typeof readSearch!=='function'){findStatus.textContent='Private search unavailable.';return;}
  findStatus.textContent='Searching private records…';
  findTimer=win.setTimeout(async()=>{
   const ctl=new AbortController();findCtrl=ctl;const timer=win.setTimeout(()=>ctl.abort(),10000);
   try{const data=workspaceSearch(await readSearch(query,ctl.signal),query,now());
    if(findCtrl!==ctl||!findDialog.open||destroyed)return;
    if(data)paintSearch(data,query);else{findStatus.textContent='Private search unavailable. Workspace shortcuts still work.';paintSearch(null,query);}
   }catch{if(findCtrl===ctl&&findDialog.open&&!destroyed)findStatus.textContent='Private search unavailable. Workspace shortcuts still work.';}
   finally{win.clearTimeout(timer);}
  },280);
 }
 findInput.addEventListener('input',startSearch);
 findDialog.addEventListener('keydown',event=>{
  const rows=[...findRows.querySelectorAll('[data-search-action]')],index=rows.indexOf(doc.activeElement);
  if(event.key==='ArrowDown'&&rows.length&&(doc.activeElement===findInput||index>=0)){event.preventDefault();rows[Math.min(index+1,rows.length-1)].focus();}
  if(event.key==='ArrowUp'&&index>=0){event.preventDefault();(rows[index-1]||findInput).focus();}
  if(event.key==='Enter'&&doc.activeElement===findInput&&rows.length){event.preventDefault();rows[0].click();}
 });
 let current='overview',pending=null,destroyed=false,refreshAgain=false;
 function setWorkspaceLocation(id,replace=false){
  const hash='#workspace='+id;if(win.location.hash===hash)return;
  try{const url=new URL(win.location.href);url.hash=hash;win.history[replace?'replaceState':'pushState'](null,'',url.href);}catch{}
 }
 // additional records when navigating a long workspace.
 const jumps=make(doc,'div','rd-jumps');jumps.setAttribute('role','group');
 jumps.setAttribute('aria-label','Jump to section');hero.after(jumps);
 function paintJumps(id){
  jumps.replaceChildren();jumps.hidden=true;
  if(id==='ai'||id==='overview')return;
  const sections=Array.from(views.get(id).children).filter(n=>!n.hidden&&n.matches('section,article,div')).map(n=>n.querySelector(':scope > h2')).filter(Boolean);
  if(sections.length<2)return;
  for(const heading of sections){
   const item=button(doc,heading.textContent,()=>{
    heading.tabIndex=-1;heading.focus({preventScroll:true});
    heading.scrollIntoView({block:'start',behavior:'instant'});
   },'rd-jump');
   jumps.append(item);
  }
  jumps.hidden=false;
 }
 jumps.hidden=true;
 function navigate(id,preferredRoute=null,rememberLocation=true){
  if(!views.has(id))return;
  const changingView=current!==id;
  const leavingChat=current==='ai'&&id!=='ai';
  if(rememberLocation&&current!==id)setWorkspaceLocation(id);

  if(current==='overview'&&id!=='overview')homeModels.clear();
  if(current==='network'&&id!=='network'){providerSearchIntent=null;clearLiveRoutes();clearAdmission();clearDirectAllowance();if(usageRefreshCtl){usageRefreshCtl.abort();usageRefreshCtl=null;usageEpoch++;refreshProviderButton.disabled=false;}usageRefreshStatus.hidden=true;}
  if(current==='ai'&&id!=='ai'){leaveFocusedChat();aiPromptNotice.hidden=true;aiPromptNotice.textContent='';}
  if(current==='projects'&&id!=='projects'&&sourceCtl)resetSource();
  if(current==='website'&&id!=='website')websiteLink.clear();
  if(current==='google'&&id!=='google')clearGoogleBusiness();
  if(current==='creative'&&id!=='creative'){conceptCtl?.abort();win.clearTimeout(conceptTimer);clearConceptPreview();selectedConcept=null;mediaTools.clear();}
  if(current==='files'&&id!=='files'){ownerArchiveMode=false;ownerDocumentIntent=null;ownerCtl?.abort();ownerCtl=null;ownerRows.replaceChildren();ownerReady=false;closeOwnerPreview();ownerFormState();toolFiles.clear();appFiles.clear();fileController?.abort();fileController=null;win.clearTimeout(fileTimer);closePreview();}
  current=id;root.dataset.rwView=id;for(const [name,section] of views)section.hidden=name!==id;
  if(leavingChat){renderLedger(overviewLedger,latestLedger||lastVerifiedLedger,!latestLedger&&!!lastVerifiedLedger);renderLedger(workLedger,latestLedger||lastVerifiedLedger,!latestLedger&&!!lastVerifiedLedger);renderRuntime(latestRuntime);updateTimeline();if(deferredUsage!==undefined)updateUsage(deferredUsage.report,deferredUsage.retained);renderEngineering();}
  for(const [name,b] of navButtons){b.setAttribute('aria-current',name===id?'page':'false');b.classList.toggle('selected',name===id);}paintDock();
  place.textContent=titles[id][0];h1.textContent=titles[id][0];sub.textContent=titles[id][1];sub.hidden=!titles[id][1];
  hero.querySelector('.studio-emblem')?.remove();
  if(id!=='overview'&&id!=='ai'){
   const emblem=navButtons.get(id).querySelector('svg')?.cloneNode(true);
   if(emblem){emblem.classList.add('studio-emblem');h1.prepend(emblem);}
  }
  paintJumps(id);
  if(changingView&&doc.scrollingElement?.scrollTop>0)doc.scrollingElement.scrollTop=0;
  if(main.scrollTop>0)main.scrollTo({top:0,behavior:'auto'});
  if(id==='ai'){
   let mounted=false;try{mounted=mountChat?.(aiMount,preferredRoute,preparePrivateTextFromChat,stageSavedIdea)===true;}catch{}
   aiFallback.hidden=mounted;if(mounted)focusMountedChat();
  }
  if(id==='overview'){homeModels.paint();void homeModels.refresh();}
  if(id==='network'){paintAdmission(admissionView);void loadLiveRoutes();void loadAdmission();void loadDirectAllowance();void refresh();}
  if(id==='website'){void loadWebsite();void loadDiscovery();void websiteLink.load();}
  if(id==='google')void loadGoogleBusiness();
  if(id==='projects'){renderEngineering();void loadProjects();}
  if(id==='creative'){
   mediaTools.load();conceptStack=[null];void loadConcepts();
     if(!doc.hidden&&doc.hasFocus?.()!==false&&typeof requestChatRoutes==='function'){
    const warm=new AbortController(),timer=win.setTimeout(()=>warm.abort(),8000);
    void Promise.resolve().then(()=>current==='creative'&&!doc.hidden?requestChatRoutes(warm.signal):null).catch(()=>{}).finally(()=>win.clearTimeout(timer));
   }
  }
  if(id==='files'){fileStack=[null];void loadFiles();void toolFiles.load();void appFiles.load();void loadOwnerFiles();}
 }
 function renderLedger(box,model,historical=false){
  box.replaceChildren();const compact=box===workLedger;
  const live=make(doc,'p','rw-ledger-state',historical?'Last known workforce reading · '+time(model.observedAt)+' · current status unavailable':model?model.enabled?'Dispatch enabled · provider checks apply':'STOP active · no new claims':'Workforce status unavailable');
  live.dataset.state=model&&!historical?model.enabled?'enabled':'stopped':'unknown';box.append(live);
  const values=make(doc,'div','rw-metrics');
  const unknown=model?.unknownJobs?.length||0;
  for(const [key,label] of [['queued','Queued'],['running',unknown?(unknown===model.running?'Unknown outcome':'Active / unknown'):model?.unknownJobs?'Running':'In flight*'],['reviews', model?.reviewsRecent === 0 && model?.reviewsOlder > 0 ? 'Older internal checks' : 'Internal checks']]){
   const m=metric(doc,(historical?'Last ':'')+label);m.value.textContent=showCount(model?.[key]??null);values.append(m.root);
  }
  box.append(values);
  if(model?.sourceWaiting>0)box.append(make(doc,'p','rw-source',model.sourceWaiting+' saved source requests waiting automatically.'));
  if(model?.typedWaiting>0)box.append(make(doc,'p','rw-source',model.typedWaiting+' saved written assignments waiting automatically.'));
  if(model?.pendingPublications>0)box.append(make(doc,'p','rw-source',model.pendingPublications+' saved change'+(model.pendingPublications===1?'':'s')+' awaiting publication confirmation.'));
  if(!compact&&model?.attempts){const a=model.attempts;box.append(make(doc,'p','rw-source',a.providerLimited?a.used+' workforce attempts in the last 24 hours · governed by verified free provider availability, not an application daily cap.':a.used+' / '+a.limit+' workforce attempts in the last 24 hours'+(a.nextAt!==null?' · earliest eligible '+time(a.nextAt):'')+(a.backgroundLimit?' · '+a.backgroundLimit+' background limit; additional reserve for real requested/source work':'')+' · separate from provider quota.'));}
  if(model?.transport==='hosted_omniroute'){
   const contact=make(doc,'p','rw-contact',historical?'Last hosted worker contact · current connection unknown':model.contact==='fresh'?'Hosted worker connected':
    model.contact==='stale'?'Hosted worker contact stale':'Hosted worker contact unknown');
   contact.dataset.state=historical?'unknown':model.contact;contact.prepend(make(doc,'i','rw-dot'));box.append(contact);
   if(!compact&&model.contactAt!==null)box.append(make(doc,'p','rw-source','Private contact '+time(model.contactAt)+' · not proof of inference.'));
  }else if(model?.transport==='direct_gemini')box.append(make(doc,'p','rw-contact','Direct Cloudflare execution'));
  if((!compact||model?.recurring===false)&&model?.recurring!=null)box.append(make(doc,'p','rw-source',(historical?'Last recorded: ':'')+(model.recurring?'Recurring work authorized':'Recurring work not authorized')));
  box.append(make(doc,'p','rw-source',model?'Updated '+time(model.observedAt)+(model.unknownJobs?'':' · *includes uncertain jobs.'):'No inferred job counts.'));
 }
 function updateLedger(ledger){
  if(controlConfirmed!==null&&ledger?.enabled!==controlConfirmed){controlConfirmed=null;controlNote='';}
  if(ledger){lastVerifiedLedger=ledger;ledgerAuthLost=false;}
  if(current!=='ai'){const model=ledger||lastVerifiedLedger;renderLedger(overviewLedger,model,!ledger&&!!model);renderLedger(workLedger,model,!ledger&&!!model);}
  const totalsNow=[ledger?.queued,ledger?.running,lastTimeline?.hostedOutputs?.count];
  counters.forEach(({value},i)=>{value.textContent=showCount(totalsNow[i]??null);});
  counters[1].caption.textContent=ledger?.running&&(!ledger.unknownJobs||ledger.unknownJobs.length)?'Active / unknown':'In flight';
  const next=ownerWorkforceNext(ledger);overviewTitle.textContent=next.title;overviewDetail.textContent=next.detail;
  autonomousState.textContent=workforceAutonomyText(ledger,next);
  overviewReview.textContent=workReview.textContent=next.action+' →';overviewReview.href=workReview.href=next.href||'/#workspace=work';
  statusPill.textContent=ledger?(ledger.enabled?'Dispatch enabled':'STOP active'):'Status unavailable';
  statusPill.dataset.state=ledger?ledger.enabled?'enabled':'stopped':'unknown';
  readContact.value.textContent=ledger?.contact==='fresh'?'Connected':ledger?.contact==='stale'?'Stale':ledger?.transport==='direct_gemini'?'Cloud':!ledger&&lastVerifiedLedger?.contactAt?'Last seen':'Unknown';
  readContactSub.textContent=ledger?.contact==='fresh'?(ledger.running>0?'In-flight / uncertain jobs · contact verified':ledger.queued>0?'Connected · queued work':ledger.pendingPublications>0?'Connected · publication pending':'Connected · no jobs running'):ledger?.contact==='stale'?'Last contact '+time(ledger.contactAt)+' · not current':!ledger&&lastVerifiedLedger?.contactAt?'Private contact '+time(lastVerifiedLedger.contactAt)+' · current state unknown':'No confirmed hosted contact';
  attention.dataset.state=ledger?ledger.enabled?'enabled':'stopped':'unknown';
  reviewBadge.hidden=false;reviewBadge.textContent=workforceBadgeText(ledger,ledgerAuthLost);latestLedger=ledger;if(current==='overview'){if(ledger?.enabled===false||ledgerAuthLost)homeModels.clear(true);homeModels.paint();if(ledger?.enabled!==false&&!ledgerAuthLost)void homeModels.refresh();}assignmentControls();paintControls();renderCapabilities();
 }
 function renderEngineering(){
  if(current==='ai')return;
  let e=null,m=null;try{const state=getEngineering();e=engineeringEvidence(state);m=engineeringMission(state,now());}catch{}
  renderMission(m);
  for(const [key,m] of engMetrics)m.value.textContent=showCount(e?.counts[key]??null);latestEngineering=e;renderCapabilities();
 }
 function updateUsage(report,retained=false){
  // Invalid or delayed responses cannot erase a previous authenticated reading.
  const checked=deriveHostedAtlas(report,now()),prior=deriveHostedAtlas(lastUsageReport,now());
  if(checked.observedAt&&(prior.observedAt===null||checked.observedAt>=prior.observedAt)){if(!retained)lastUsageReport=report;}
  else if(prior.observedAt){report=lastUsageReport;retained=true;}
  // Defer hidden usage painting, not reads or STOP.
  const m=atlas.update(report,current!=='ai',retained);latestUsage=m;
  status.textContent=m.observedAt?(m.fresh?'Usage reports':'Dated usage reports')+' · '+m.reported+'/9':'Usage reports unavailable';
  if(current==='ai'){deferredUsage={report:report??null,retained};return m;}
  deferredUsage=undefined;
  const inventory=m.connectionInventory;
  connectionMeta.hidden=!inventory;
  connectionMeta.textContent=inventory?inventory.configured+'/9 providers configured · '+inventory.enabled+' with enabled connections'+
    (inventory.enabledUnknown?' · '+inventory.enabledUnknown+' enabled states unknown':'')+' · '+(retained?'Last verified ':'Last checked ')+time(inventory.observedAt)+(retained?' · current inventory read unavailable.':' · Separate from live model eligibility.'):'';
  directorySummary.textContent=inventory?'Connections & model catalog · '+inventory.configured+'/9 configured':'Connections & model catalog · 9 planned';
  calls.value.textContent=showCount(m.attempts);ok.value.textContent=showCount(m.successes);
  coverage.value.textContent=m.observedAt?m.reported+'/9':'—';
  const measured=measuredHostedLimits(m,now());hostedOpenRouterRead=measured.some(q=>q.provider==='openrouter'&&q.label==='Requests / day');paintDirectAllowance();
  homeModels.measured(m.observedAt&&m.fresh?measured.length:null);
  const signature=JSON.stringify(measured);
  if(measuredSignature!==signature){measuredSignature=signature;allowanceRows.replaceChildren(...measured.map(q=>{
   const tile=make(doc,'article','rw-measured'),title=make(doc,'h3','',q.name+' · '+q.label);
   const value=make(doc,'strong','rw-measured-value',q.left.toLocaleString('en-US',{maximumFractionDigits:2})+' / '+q.total.toLocaleString('en-US',{maximumFractionDigits:2})+(q.currency?' '+q.currency:'')+' left');
   const meter=make(doc,'meter','rw-measured-meter');meter.min=0;meter.max=q.total;meter.value=q.left;meter.setAttribute('aria-label',q.name+' '+q.label+' remaining');
   tile.append(title,value,meter,make(doc,'small','rw-source',q.used.toLocaleString('en-US',{maximumFractionDigits:2})+' used · '+(q.reset===null?'Reset not reported':'Reset '+time(q.reset))+' · Read '+time(q.observedAt)));return tile;
  }));}
  allowanceMeta.textContent=(measured.length?'Verified account readings only; availability for a particular model remains separate.':'No current exact hosted allowance reported.')+' '+(hostedRefreshSummary(report,now(),time)||'Automatic refresh timing unavailable.');
  networkSummary.hidden=m.attempts===null;
  networkCalls.value.textContent=calls.value.textContent;networkSuccess.value.textContent=ok.value.textContent;networkCoverage.value.textContent=coverage.value.textContent;
  usageMeta.textContent=m.observedAt?(m.fresh?'Hosted log · ':'Saved hosted log · dated · ')+time(m.observedAt)+' · '+m.coverage+' coverage':'No hosted reading. Open Cloud usage to request a refresh.';
  if(current==='network')paintAdmission(admissionView);renderCapabilities();return m;
 }
 async function refresh(){
  if(destroyed||doc.hidden)return;if(pending){refreshAgain=true;return;}refreshAgain=false;
  pending=new AbortController();const signal=pending.signal,epoch=controlEpoch,readingEpoch=usageEpoch,detail=current==='network';
  const timer=win.setTimeout(()=>pending?.abort(),10000);
  try{
   // Workforce controls must not wait for a slower usage catalog.
   await Promise.allSettled([
    Promise.resolve().then(()=>readWorkforce(signal)).then(
     value=>{if(!destroyed&&!controlBusy&&epoch===controlEpoch){updateLedger(workforceEvidence(value,now()));renderRuntime(runtimeEvidence(value,now()));updateTimeline(workforceTimeline(value,now()));}},
     error=>{if(!destroyed&&!controlBusy&&epoch===controlEpoch){if(error?.message==='browser_access_required'){lastVerifiedLedger=null;lastVerifiedTimeline=null;ledgerAuthLost=true;}updateLedger(null);renderRuntime(null);updateTimeline(null);}}),
    typeof readWorkforceOwner==='function'?Promise.resolve().then(()=>readWorkforceOwner(signal)).then(value=>{if(!destroyed&&!controlBusy&&epoch===controlEpoch){controlsOwner=value?.owner_authenticated===true;ownerSessionKnown=typeof value?.owner_authenticated==='boolean'&&typeof value?.configured==='boolean';ownerAccessConfigured=value?.configured===true;paintControls();resultControls();}},()=>{if(!destroyed&&!controlBusy&&epoch===controlEpoch){controlsOwner=false;ownerSessionKnown=false;ownerAccessConfigured=false;paintControls();resultControls();}}):Promise.resolve(),
    Promise.resolve().then(()=>readHostedUsage(signal,detail)).then(
     value=>{if(!destroyed&&!usageRefreshCtl&&readingEpoch===usageEpoch&&(detail||current!=='network'))updateUsage(value);},
     error=>{if(!destroyed&&!usageRefreshCtl&&readingEpoch===usageEpoch&&(detail||current!=='network')){if(error?.message==='browser_access_required'){lastUsageReport=null;reauthNetwork.hidden=false;}updateUsage(null);}})
   ]);
   if(!destroyed){renderEngineering();if(current==='network'){void loadAdmission();void loadDirectAllowance();}}
  }finally{win.clearTimeout(timer);pending=null;if(!destroyed&&(refreshAgain||!detail&&current==='network'))void refresh();}
 }
 updateLedger(null);renderRuntime(null);updateTimeline(null);renderEngineering();updateUsage(null);
 navigate(workspaceViewFromHash(win.location.hash),null,false);
 // Browser history preserves drafts and active modals; never submits work.
 const followWorkspaceLocation=()=>{
  const id=workspaceViewFromHash(win.location.hash);if(id===current)return;
  if(root.querySelector('dialog[open]')||doc.querySelector('#screen:not([hidden])')){setWorkspaceLocation(current,true);return;}
  navigate(id,null,false);
 };
 win.addEventListener('popstate',followWorkspaceLocation);win.addEventListener('hashchange',followWorkspaceLocation);
 const openModelDirectory=()=>{if(destroyed||current!=='ai')return;navigate('network');directory.open=true;atlas.openModels();void refresh();};
 win.addEventListener('rovor:open-model-directory',openModelDirectory);
 const visible=()=>{if(doc.hidden&&current==='overview'){homeModels.clear();return;}if(!doc.hidden){void refresh();if(current==='overview')void homeModels.refresh();if(current==='network'&&!routeCtl&&latestLedger?.enabled!==false&&visibleRouteFocus())void loadLiveRoutes(false);}};
 win.addEventListener('focus',visible);
 doc.addEventListener('visibilitychange',visible);
 const poll=win.setInterval(()=>void refresh(),intervalMs);void refresh();
 const {chatAction:baseChatAction,destroy:closeActions}=mountChatActions({doc,win,root,make,button,time,readWorkforce,renderLedger,now,navigate,showSystem,openAssignment:openTaskComposer,active:()=>!destroyed&&current==='ai',roles:workforceRoles.map(person=>person.name)});
 function chatAction(action,role){
  if(action!=='saved-chats')return baseChatAction(action,role);
  if(destroyed||current!=='ai'||ownerMutation)return false;
  ownerArchiveMode=true;navigate('files');
  ownerFiles.scrollIntoView({block:'start'});
  return true;
 }
 async function runPublicWebsiteTool(kind,intent){
  if(destroyed||current!=='ai'||!['website','search-discovery','website-link'].includes(kind))throw Error('website_tool_unavailable');
  const tool=kind==='website-link'?checkWebsiteLink:kind==='website'?inspectWebsite:auditDiscovery;if(typeof tool!=='function')throw Error('website_tool_unavailable');
  const ctl=new AbortController(),timer=win.setTimeout(()=>ctl.abort(),22000);
  try{if(kind==='website-link')return await runWebsitePathTool({checkWebsiteLink,inspectWebsite,path:intent?.path,mode:intent?.mode,signal:ctl.signal,now});const result=publicWebToolSummary(kind,await tool(ctl.signal),now());if(!result)throw Error('website_read_unconfirmed');return result;}
  finally{win.clearTimeout(timer);}
 }
 function paintInbox(target=root.querySelector('.ask-inbox')){
  if(!target)return;
  const rows=(lastTimeline?.rows||[]).map(ownerTimelineRow).filter(j=>j.saved&&j.category==='result'&&!j.ownerTechnical&&activityHash.test(j.digest||'')).slice(0,2);
  const signature=JSON.stringify(rows.map(j=>[j.id,j.digest,j.label]));
  if(target.dataset.rows===signature)return;
  target.dataset.rows=signature;
  target.replaceChildren();
  for(const j of rows){
   const b=button(doc,'',()=>void openNativeResult(j,b),'ask-file');
   const copy=make(doc,'span','');
   copy.append(make(doc,'strong','',ownerJobTitle(j)),make(doc,'small','',j.employee+' · '+ownerJobState(j.label)+' · '+time(j.at)));
   b.append(icon(doc,'M5 3h9l5 5v13H5z M14 3v6h5 M9 13h6 M9 17h4'),copy,icon(doc,'M10 7l5 5-5 5'));target.append(b);
  }
 }
 function conversationStart(launch,shortcuts,threads=[]){
  const box=make(doc,'div','rvc-welcome rvc-action-welcome');
  const crown=make(doc,'div','ask-crown');
  const ns='http://www.w3.org/2000/svg',art=doc.createElementNS(ns,'svg');
  art.setAttribute('viewBox','0 0 440 120');art.setAttribute('aria-hidden','true');
  for(let i=0;i<31;i++){
   const path=doc.createElementNS(ns,'path');
   path.setAttribute('d','M-5 '+(48+i*.6)+' C85 '+(148-i*4)+' 132 '+(-54+i*6)+' 222 59 S350 '+(158-i*6)+' 445 '+(49+i*.8));
   path.setAttribute('opacity',String(.14+.5*Math.sin(i*Math.PI/31)));art.append(path);
  }
  crown.append(art,make(doc,'div','ask-insignia'));
  const row=make(doc,'div','ask-pills'),tray=make(doc,'div','ask-palette'),inbox=make(doc,'div','ask-inbox');
  const options=[
   ['Create','M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',[
    ['Landing page','Build a landing page for '],['Client intake','Create a client intake sheet'],['Launch checklist','Build a website launch checklist'],['Lead tracker','Create a lead tracker']]],
   ['Inspect','M10 3a7 7 0 1 0 0 14 7 7 0 1 0 0-14 M15 15l6 6',[
    ['Check our website','Check our website'],['Check search visibility','Audit our search discovery'],['Read workforce status','Why are my workers not working?']]],
   ['Work','M3 6h7l2 2h9v12H3z',[
    ['Your projects',()=>navigate('projects')],['All files',()=>{setFileView('all',false);navigate('files');}],['Workforce',()=>navigate('work')],['Website studio',()=>navigate('website')]]]
  ];
  tray.hidden=true;
  for(const [label,path,choices] of options){
   const tab=button(doc,label,()=>{
    const open=tab.getAttribute('aria-expanded')!=='true';
    for(const item of row.children)item.setAttribute('aria-expanded','false');
    tab.setAttribute('aria-expanded',String(open));tray.hidden=!open;inbox.hidden=open;historyLinks.hidden=open;
    tray.replaceChildren();
    if(open)for(const [name,act] of choices)tray.append(button(doc,name,typeof act==='function'?act:()=>launch(act),'ask-command'));
   },'ask-pill');
   tab.prepend(icon(doc,path));tab.setAttribute('aria-expanded','false');row.append(tab);
  }
  const historyLinks=make(doc,'div','ask-resume');
  for(const thread of threads){
   const link=button(doc,'',thread.open,'ask-file');
   link.append(icon(doc,'M21 11a9 9 0 0 1-12 9l-6 1 1-6a9 9 0 1 1 17-4z'),make(doc,'strong','',thread.title),icon(doc,'M10 7l5 5-5 5'));historyLinks.append(link);
  }
  paintInbox(inbox);
  box.append(crown,make(doc,'h2','','How can ROVOR help?'),row,tray,inbox,historyLinks,shortcuts);
  return box;
 }
 const showStep=renderOwnerExecutionStep;
 return {navigate,chatAction,showStep,conversationStart,projectZipIntent,setAppearance,readAppearance,runPublicWebsiteTool,refresh,updateUsage,getView:()=>current,canReloadForUpdate:()=>current==='files'&&!projectDirty&&!ownerMutation&&!pendingOwnerFile&&!ownerTitle.value&&!ownerText.value&&!ownerPreviewId&&preview.hidden,destroy(){
   destroyed=true;clearGoogleBusiness();homeModels.clear();closeActions();revisions.clear();docLinks.clear();jobInspector.clear();resultCtrl?.abort();controlCtl?.abort();assignCtrl?.abort();assignCtrl=null;clearLiveRoutes();clearAdmission();clearDirectAllowance();providerPauseCtl?.abort();usageRefreshCtl?.abort();ownerCtl?.abort();ownerMutation?.abort();closeOwnerPreview();pendingOwnerFile=null;pendingOwnerText=null;reportCtl?.abort();toolFiles.clear();appFiles.clear();discoveryCtl?.abort();sourceCtl?.abort();leaveFocusedChat();pending?.abort();websiteController?.abort();websiteLink.clear();closeSearch();doc.removeEventListener('keydown',shortcut);projectRead?.abort();projectListController?.abort();projectArtifactRead?.abort();assignmentCtl?.abort();knowledgeCtl?.abort();conceptCtl?.abort();win.clearTimeout(conceptTimer);win.clearTimeout(conceptRequestTimer);clearConceptPreview();mediaTools.clear();fileController?.abort();closePreview();win.clearTimeout(fileTimer);win.clearInterval(poll);doc.removeEventListener('visibilitychange',visible);win.removeEventListener('focus',visible);win.removeEventListener('popstate',followWorkspaceLocation);win.removeEventListener('hashchange',followWorkspaceLocation);win.removeEventListener('rovor:open-model-directory',openModelDirectory);root.remove();
 }};
}
