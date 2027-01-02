// Owner-only review desk for the EXISTING authenticated Cloudflare HUD.
// No inference, STOP mutation, credential exposure, public publication or replay.
(function(){
'use strict';
const byId=id=>document.getElementById(id);
const make=(tag,className,text)=>{
 const node=document.createElement(tag);
 if(className)node.className=className;
 if(text!==undefined)node.textContent=String(text);
 return node;
};
const jobs=byId('jobs'),history=byId('history'),message=byId('message'),state=byId('page-status'),guidance=byId('inbox-guidance');
const deferred=new Set();
let refreshGeneration=0,handledJobFragment=null;
const pending=byId('pending'),reviewed=byId('reviewed'),stop=byId('stop-state');
const refreshButton=byId('refresh');
const catalogSummary=byId('cloud-provider-summary'),catalogGrid=byId('cloud-provider-grid');
const catalogNames=['gemini','groq','mistral','nvidia','cohere','sambanova','cloudflare-ai','openrouter','huggingface'];
function catalogReadable(entry){
 // Current key presence takes precedence over a previously successful D1
 // catalog row, which may be stale after credentials are removed or rotated.
 if(entry?.direct_setup_blocker==='no_provider_key')
  return 'Separate Worker-local key absent'+(entry.status==='site_auth_denied'?'; legacy Site check denied':' · direct check unavailable');
 if(entry?.direct_setup_blocker==='missing_account')
  return 'Separate Worker-local account not configured · direct check unavailable';
 if(entry?.freshness!=='fresh')return 'No recent catalog verification';
 if(entry.catalog_source==='original_site'&&entry.status==='site_auth_denied')
  return 'Separate Worker-local key configured; direct catalog not yet checked';
 if(entry.catalog_source==='direct_provider'){
  if(entry.status==='catalog_received')return 'Direct provider catalog authenticated · inference unverified';
  if(entry.direct_error_category==='provider_auth_denied')return 'Direct provider authentication denied';
  if(entry.direct_error_category==='provider_rate_limited')return 'Provider catalog rate-limited';
  return 'Direct provider catalog unavailable · no inference confirmed';
 }
 if(entry.site_d1_verified===true&&entry.status==='catalog_received')return 'Catalog and Site D1 confirmed';
 if(entry.status==='site_receipt_missing')return 'Catalog found; Site D1 proof missing';
 if(entry.status==='site_readback_mismatch')return 'Site D1 receipt mismatch';
 if(entry.status==='bridge_unconfigured')return 'Private service credential unavailable';
 if(entry.status==='site_auth_denied')return 'Legacy Site check denied; hosted gateway not assessed by this check';
 return 'Not verified: '+String(entry.status||'unknown').replaceAll('_',' ');
}
// The direct Worker/Site bridge does not own Railway's provider credentials.
// Keep these distinct rather than diagnosing missing keys on the wrong host.
function hostedCatalogEvidence(data,now=Date.now()){
 const found=new Map(),known=['gemini','groq','mistral','nvidia','cohere','sambanova','cloudflare-ai','openrouter','huggingface'];
 if(data?.source!=='hosted_omniroute_saved_usage'||data.window!=='retained_current_connections'||
    data.connection_checks_excluded!==true||!Number.isSafeInteger(data.observed_at)||data.observed_at<1e12||
    data.observed_at>now||!Array.isArray(data.model_details)||data.model_details.length>9||
    !Array.isArray(data.providers)||data.providers.length>9)return found;
 const seen=new Set();
 for(const item of data.model_details){
  const provider=item?.provider,c=item?.catalog;
  if(!known.includes(provider)||seen.has(provider)||item.at!==data.observed_at||
     !data.providers.some(p=>p?.provider===provider))return new Map();
  seen.add(provider);
  if(c===null)continue; // absent means unknown, never zero.
  if(!c||!Number.isSafeInteger(c.reported)||c.reported<0||c.reported>100000||typeof c.complete!=='boolean'||
     !Array.isArray(c.models)||c.models.length>1600||c.models.length>c.reported||
     (c.complete&&c.models.length!==c.reported)||
     c.models.some(m=>typeof m?.id!=='string'||!/^[A-Za-z0-9@._:/+~-]{1,180}$/.test(m.id)||typeof m.free_tag!=='boolean')||
     new Set(c.models.map(m=>m.id)).size!==c.models.length)return new Map();
  found.set(provider,{reported:c.reported,listed:c.models.length,complete:c.complete,at:data.observed_at,fresh:now-data.observed_at<=900000});
 }
 return found;
}
async function refreshProviderCatalog(generation){
 try{
  const [data,hosted]=await Promise.all([
    privateRequest('/api/hud/provider-catalogs').catch(()=>null),
    privateRequest('/api/hud/omniroute/hosted-usage').catch(()=>null)
  ]);
  if(generation!==refreshGeneration)return;
  let directValid=!(data?.source!=='cloudflare_site_catalog_bridge'||data.mac_required!==false||
     data.provider_count!==9||data.inference_online_verified_count!==0||
     !Array.isArray(data.providers)||data.providers.length!==9||
     data.providers.some((p,i)=>p.provider!==catalogNames[i]||
      !Number.isSafeInteger(p.model_count)||p.model_count<0||p.model_count>20||
      !['direct_provider','original_site'].includes(p.catalog_source)||
      typeof p.site_d1_verified!=='boolean'||p.inference_online_verified!==false||
      p.free_billing_verified!==false||p.quota_verified!==false||p.canary_verified!==false));
  const verified=directValid?data.providers.filter(p=>p.site_d1_verified===true&&p.freshness==='fresh').length:0;
  const direct=directValid?data.providers.filter(p=>p.catalog_source==='direct_provider'&&
   p.freshness==='fresh'&&p.status==='catalog_received').length:0;
  if(directValid&&(data.site_d1_verified_count!==verified||data.direct_catalog_received_count!==direct))directValid=false;
  const gateway=hostedCatalogEvidence(hosted),fresh=[...gateway.values()].filter(x=>x.fresh).length;
  if(!directValid&&!gateway.size)throw Error('invalid_catalog_readback');
  catalogSummary.textContent=gateway.size
    ?gateway.size+' hosted catalog readings ('+fresh+' recent) · '+(directValid?direct+' separate direct checks':'separate direct check unavailable')
    :direct+' separate direct catalogs · '+verified+' legacy Site D1 checks / 9';
  catalogGrid.replaceChildren();
  for(const id of catalogNames){
   const p=directValid?data.providers.find(x=>x.provider===id):null;
   const row=make('div','catalog-card');row.setAttribute('role','listitem');
   const when=typeof p?.checked_at==='string'&&Number.isFinite(Date.parse(p.checked_at))?
    new Date(p.checked_at).toLocaleString():'No check yet';
   row.append(make('strong','',id));
   const h=gateway.get(id);
   if(h)row.append(make('small','',(h.fresh?'Hosted catalog · ':'Saved hosted catalog · ')+
     h.listed+' of '+h.reported+' routes listed'+(h.complete?'':' · partial')+' · '+new Date(h.at).toLocaleString()));
   else row.append(make('small','','No retained hosted catalog reading for this provider.'));
   const optional=make('details','catalog-secondary');
   optional.append(make('summary','','Separate direct check'));
   if(p)optional.append(make('small','',catalogReadable(p)),make('small','',p.model_count+' direct or legacy catalog models · '+when));
   else optional.append(make('small','','Separate direct check unavailable; hosted catalog remains independent.'));
   row.append(optional,make('small','','Free inference and remaining provider quota: unverified'));
   catalogGrid.append(row);
  }
 }catch{
  if(generation!==refreshGeneration)return;
  catalogSummary.textContent='Cloud catalog unavailable';
  catalogGrid.replaceChildren(make('p','metadata','No provider check confirmed. Reviews remain available.'));
 }
}

const nativeClock=byId('native-clock'),nativeDetail=byId('native-detail'),standing=byId('standing-state');
const validTokens=n=>Number.isSafeInteger(n)&&n>=0;
function admissionGuidance(admission,now=Date.now(),hosted=false){
 const unavailable='Workforce capacity details are unavailable or stale. Refresh to check why work is waiting.';
 if(!admission||admission.source!=='read_only_private_D1'||
    admission.provider_admission_verified_by_this_read!==false||
    !Number.isSafeInteger(admission.observed_at)||admission.observed_at>now||now-admission.observed_at>300000||
    !['queued_jobs','running_or_uncertain','pending_reviews','rolling_day_attempts',
      'rolling_day_limit','pending_review_limit','fresh_unattempted_discoveries'].every(k=>validTokens(admission[k]))||
    admission.rolling_day_limit<1||admission.pending_review_limit<1||
    !Array.isArray(admission.observed_constraints))return unavailable;
 const reasons={
  stop_closed:'STOP is active.',
  standing_authorization_inactive:'Recurring owner authorization is inactive.',
  running_or_uncertain_claim:'A running or uncertain job must finish or be reconciled before another starts.',
  rolling_day_attempt_limit:'The rolling 24-hour attempt limit is reached.',
  pending_review_limit:'The review queue is full; review a result to make room.',
  no_queued_job:'No job is queued.',
  no_fresh_unattempted_discovery:'No fresh, unattempted discovery is recorded.'
 };
 if(admission.observed_constraints.some(k=>!Object.hasOwn(reasons,k)))return unavailable;
 const parts=[`Latest workforce check: ${hosted&&admission.provider_limited===true?admission.rolling_day_attempts+' attempts in the last 24 hours (provider limits apply)':admission.rolling_day_attempts+' of '+admission.rolling_day_limit+' attempts in the last 24 hours'}; `+
  `${hosted?admission.pending_reviews+' reviews waiting (review target '+admission.pending_review_limit+')'+(validTokens(admission.pending_reviews_recent)&&validTokens(admission.pending_reviews_older)&&admission.pending_reviews_recent+admission.pending_reviews_older===admission.pending_reviews?' · '+admission.pending_reviews_recent+' recent (24h), '+admission.pending_reviews_older+' older':''):admission.pending_reviews+' of '+admission.pending_review_limit+' reviews waiting'}; ${admission.queued_jobs} jobs queued; `+
  `${admission.fresh_unattempted_discoveries} fresh discoveries.`];
 parts.push(...admission.observed_constraints.map(k=>reasons[k]));
 if(admission.observed_constraints.includes('rolling_day_attempt_limit')){
  const slot=admission.earliest_rolling_slot_at;
  parts.push(Number.isSafeInteger(slot)&&slot>admission.observed_at&&slot<=admission.observed_at+86400001?
   'Earliest daily slot: '+formatTime(slot)+'.':'The next daily slot is not verified.');
 }
 parts.push('These are observed queue limits. Provider checks still apply; a free slot does not guarantee execution.');
 return parts.join(' ');
}
const githubDiscoveryState=byId('github-discovery-state'),githubDiscoveryDetail=byId('github-discovery-detail');
async function refreshNativeDiscovery(){
 try{
  const data=await privateRequest('/api/hud/workforce/native-discovery');
  if(data.source!=='rovor_native_github_discovery'||typeof data.configured!=='boolean'||
     typeof data.enabled!=='boolean'||data.mac_required!==false||data.chatgpt_required!==false||
     data.github_actions_required!==false||data.storage_unavailable)throw Error('native_discovery_unavailable');
  const receipt=data.last_check;
  const verified=receipt&&['no_new_evidence_backed_work','owner_review_draft_queued','daily_draft_budget_reached','pending_draft_queue_full'].includes(receipt.result_state)&&
   Number.isSafeInteger(receipt.finished_at)&&receipt.finished_at>0;
  const fresh=verified&&Date.now()-receipt.finished_at<7200000&&Date.now()>=receipt.finished_at;
  githubDiscoveryState.textContent=!data.configured?'NOT CONFIGURED':!data.enabled?'DISABLED':
   fresh?'READ VERIFIED':receipt?.result_state==='github_read_unavailable'?'READ FAILED':
   data.standing_ready===false?'STOP / OWNER AUTHORIZATION REQUIRED':
   verified?'STALE RECEIPT':'AWAITING NATIVE CHECK';
  githubDiscoveryDetail.textContent=receipt&&Number.isSafeInteger(receipt.started_at)?
   'Native check '+formatTime(receipt.started_at)+' · '+String(receipt.result_state).slice(0,80).replaceAll('_',' '):
   'No native GitHub discovery receipt yet. No connection inferred from configuration alone.';
 }catch{githubDiscoveryState.textContent='UNAVAILABLE';githubDiscoveryDetail.textContent='Private D1 readback unavailable';}
}
const ownerSessionLabel=byId('owner-session'),ownerStart=byId('owner-start'),ownerStop=byId('owner-stop'),ownerActionStatus=byId('owner-action-status');
const githubPatchReadiness=byId('github-patch-readiness'),firstPrState=byId('first-pr-state');
let ownerActive=false,ownerConfigured=false,browserActive=false,ownerBusy=false,ownerStartArmed=false,patchConfigured=false;
function startGuidance(data,authenticated,configured,now=Date.now()){
 const r=data?.start_readiness,valid=r?.source==='read_only_private_D1'&&Number.isSafeInteger(r.observed_at)&&
  r.observed_at<=now&&now-r.observed_at<=300000&&
  ['prior_owner_pass','stopped','standing_inactive','queue_clear','review_slot_available','attempt_slot_available'].every(k=>typeof r[k]==='boolean');
 if(typeof data?.enabled!=='boolean'||!valid||r.stopped===data.enabled)return {canStart:false,note:'Refresh to verify the current workforce controls.'};
 if(data.enabled)return {canStart:false,note:r.standing_inactive?'STOP is off, but recurring work is not authorized. Stop before arming a new recurring window.':
  !r.review_slot_available&&data.execution_transport!=='hosted_omniroute'?'Authorized, but waiting for a review slot. Review one saved draft to resume.':
  !r.attempt_slot_available?'Authorized, but today’s attempt limit has been reached.':
  'New claims are authorized; route availability and task checks still apply.'};
 if(!authenticated)return {canStart:false,note:'Refresh the existing signed-in HUD to verify workforce access.'};
 if(!r.review_slot_available)return {canStart:false,note:'Review one waiting draft to make room. Then Start will be available if the other prerequisites pass.'};
 if(!r.prior_owner_pass)return {canStart:false,note:'A verified prior owner PASS is required before recurring work can be authorized.'};
 if(!r.queue_clear||!r.standing_inactive)return {canStart:false,note:'Resolve the existing queued or uncertain work first; no previous job will be replayed.'};
 if(!r.attempt_slot_available)return {canStart:false,note:'The rolling-day limit is reached. Start will become available when the next slot opens.'};
 return {canStart:true,note:'Ready for owner authorization. Start opens continuous free-only operation until STOP; work and free models are checked before dispatch.'};
}
function ownerButtons(data){
 const readiness=startGuidance(data,browserActive,ownerConfigured);
 ownerStart.disabled=ownerBusy||!readiness.canStart;
 ownerStop.disabled=ownerBusy||!browserActive||data?.enabled!==true;
 byId('owner-sign-in').hidden=true;
 byId('stop-fallback').hidden=browserActive||data?.enabled!==true;
 byId('quick-control-note').textContent=readiness.note;
 if(ownerStart.disabled)ownerStartArmed=false;
 if(!ownerStartArmed)ownerStart.textContent='Start recurring workforce';
}
let latestWorkforce=null,sourcePreview=null;
const canonicalLoad=byId('canonical-load'),canonicalChooser=byId('canonical-chooser'),canonicalSelect=byId('canonical-task'),
 canonicalMeta=byId('canonical-meta'),canonicalPrompt=byId('canonical-prompt'),canonicalPreview=byId('canonical-preview'),
 canonicalConsent=byId('canonical-consent'),canonicalSubmit=byId('canonical-submit'),canonicalStatus=byId('canonical-assignment-status');
let canonicalCandidates=[],canonicalReady=false,canonicalBusy=false,canonicalSelection=null,canonicalReviewed=false;
function canonicalControls(){
 canonicalLoad.disabled=canonicalBusy||!browserActive;
 canonicalConsent.disabled=canonicalBusy||!canonicalReviewed;
 canonicalSubmit.disabled=canonicalBusy||!browserActive||!canonicalReady||!canonicalSelection||
  !canonicalReviewed||!canonicalConsent.checked||latestWorkforce?.enabled!==true;
}
function resetCanonical(){
 canonicalCandidates=[];canonicalSelection=null;canonicalReady=false;canonicalReviewed=false;canonicalConsent.checked=false;
 canonicalChooser.hidden=true;canonicalSelect.replaceChildren();canonicalMeta.textContent='';canonicalPrompt.textContent='';
 canonicalPreview.open=false;canonicalControls();
}
function selectCanonical(){
 canonicalConsent.checked=false;canonicalReviewed=false;canonicalPreview.open=false;
 canonicalSelection=canonicalCandidates.find(x=>x.job_id===canonicalSelect.value)||null;
 canonicalPrompt.textContent=canonicalSelection?.prompt||'';
 canonicalMeta.textContent=canonicalSelection?canonicalSelection.employee+' · '+canonicalSelection.kind+
  ' · '+canonicalSelection.revision+' · checked source '+canonicalSelection.source_commit.slice(0,12):'';
 canonicalControls();
}
canonicalSelect.addEventListener('change',selectCanonical);
canonicalPreview.addEventListener('toggle',()=>{if(canonicalPreview.open&&canonicalSelection){canonicalReviewed=true;canonicalControls();}});
canonicalConsent.addEventListener('change',canonicalControls);
canonicalLoad.addEventListener('click',async()=>{
 if(canonicalLoad.disabled)return;
 resetCanonical();canonicalBusy=true;canonicalControls();
 canonicalStatus.textContent='Reading reviewed public tasks…';
 try{
  const data=await privateRequest('/api/hud/owner/canonical-assignments');
  if(!browserActive||data.source!=='pinned_public_owner_assignments'||data.mac_required!==false||data.model_call_started!==false||
    !/^[a-f0-9]{40}$/.test(data.source_commit||'')||typeof data.ready!=='boolean'||!Array.isArray(data.candidates)||data.candidates.length>8)
   throw Error('canonical_readback_unconfirmed');
  const seen=new Set();
  for(const x of data.candidates){
   if(!x||typeof x.title!=='string'||!x.title.trim()||x.title.length>200||typeof x.employee!=='string'||typeof x.kind!=='string'||
      typeof x.prompt!=='string'||!x.prompt.trim()||x.prompt.length>4000||x.source_commit!==data.source_commit||
      !/^[a-z0-9][a-z0-9-]{0,149}$/.test(x.task_id||'')||!/^v(?:[2-9]|[1-9][0-9]+)$/.test(x.revision||'')||
      !/^gc-[a-f0-9]{48}$/.test(x.job_id||'')||seen.has(x.job_id)||!SHA.test(x.packet_sha256||'')||
      await digest(JSON.stringify([x.job_id,x.task_id,x.employee,x.kind,x.title,x.prompt,x.source_commit]))!==x.packet_sha256)
    throw Error('canonical_packet_unconfirmed');
   seen.add(x.job_id);
  }
  canonicalCandidates=data.candidates;canonicalReady=data.ready;
  for(const x of canonicalCandidates){
   const option=make('option','',x.employee+' · '+x.title);option.value=x.job_id;canonicalSelect.append(option);
  }
  canonicalChooser.hidden=!canonicalCandidates.length;selectCanonical();
  canonicalStatus.textContent=!canonicalCandidates.length?'No new unapproved canonical tasks available.':
    canonicalReady?'Choose a task and review its exact instructions.':'Tasks are available to inspect; queue or workforce capacity is not ready.';
 }catch{resetCanonical();canonicalStatus.textContent='Task candidates could not be verified. No work was queued.';}
 finally{canonicalBusy=false;canonicalControls();}
});
canonicalSubmit.addEventListener('click',async()=>{
 if(canonicalSubmit.disabled||!canonicalSelection||!canonicalConsent.checked)return;
 const x=canonicalSelection;canonicalBusy=true;canonicalControls();
 canonicalStatus.textContent='Submitting the exact owner-selected assignment…';
 try{
  const value=await privateRequest('/api/hud/owner/canonical-assignments',{method:'POST',body:{
   confirm:'queue_one_public_canonical_assignment',task_id:x.task_id,revision:x.revision,source_commit:x.source_commit,packet_sha256:x.packet_sha256}});
  if(value.id!==x.job_id||value.queued!==true||value.execution_started!==false||value.owner_review_required!==true)
   throw Error('canonical_intake_unconfirmed');
  resetCanonical();canonicalStatus.textContent='Assignment queued. The cloud worker will check free routes; review the result when it completes.';
  void refresh(false);
 }catch{resetCanonical();canonicalStatus.textContent='Assignment not confirmed. Reload available tasks before another attempt.';}
 finally{canonicalBusy=false;canonicalControls();}
});

const patchPanel=byId('patch-preparation'),patchPath=byId('patch-path'),patchStart=byId('patch-start-line'),
 patchEnd=byId('patch-end-line'),patchBrief=byId('patch-brief'),patchPreviewButton=byId('patch-preview-button'),
 patchPreviewText=byId('patch-preview-text'),patchConsent=byId('patch-consent'),patchConsentLabel=byId('patch-consent-label'),
 patchTaskButton=byId('patch-task-button'),patchPreparationStatus=byId('patch-preparation-status'),
 patchPrev=byId('patch-prev'),patchNext=byId('patch-next'),patchOpenLink=byId('patch-open-link'),patchOwnerLink=byId('patch-owner-link');
let patchBusy=false,pageSize=20;
const projectFragment=location.hash.startsWith('#project-assign/');
const projectMatch=/^#project-assign\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/([1-9][0-9]{0,4})$/.exec(location.hash);
const projectContext=byId('patch-project-context');
let approvedProject=null,projectScrolled=false,patchScrolled=false,browserPaths=[];
// A draft from Ask AI remains local until this explicit preview/review.
if(location.hash==='#patch-preparation'&&!patchBrief.value){
 try{const brief=sessionStorage.getItem('rovor_github_edit_draft');
  if(brief&&brief.length<=500){patchBrief.value=brief;sessionStorage.removeItem('rovor_github_edit_draft');}
 }catch{}
}
const patchAccess=()=>browserActive&&(!projectFragment||ownerActive);
async function refreshAssignmentProject(){
 approvedProject=null;
 if(!projectFragment)return;
 projectContext.hidden=false;projectContext.textContent='Checking the saved project revision…';
 if(!projectMatch||!ownerActive){projectContext.textContent='Project context unverified. Reopen the saved project with existing owner access.';return;}
 const id=projectMatch[1],revision=Number(projectMatch[2]);
 try{
  const d=await privateRequest('/api/hud/projects?'+new URLSearchParams({id}));
  const p=d?.project;
  if(d?.source!=='private_d1_project_library'||p?.id!==id||p.revision!==revision||
    p.stage==='closed'||typeof p.title!=='string'||!p.title.trim()||p.title.length>120||
    !Array.isArray(d.assignments)||d.assignments.length>=12)throw Error('project_changed');
  approvedProject={id,revision};
  projectContext.textContent='Linked to '+p.title+' · revision '+revision+'. Only the approved public excerpt and objective below go to the model. Private project context stays here.';
  if(!projectScrolled&&!patchPanel.hidden){projectScrolled=true;patchPanel.scrollIntoView({block:'start'});}
 }catch{projectContext.textContent='Project changed, closed, or has no link capacity. Reopen Projects before queueing.';}
}

function updatePatchButtons(){
 patchPreviewButton.disabled=patchBusy||!patchAccess()||!patchConfigured||!patchPath.value;
 patchPrev.hidden=patchNext.hidden=!sourcePreview;
 patchPrev.disabled=patchBusy||!sourcePreview||sourcePreview.start_line<=1;
 patchNext.disabled=patchBusy||!sourcePreview||sourcePreview.end_line>=sourcePreview.total_lines;
 patchTaskButton.disabled=patchBusy||!patchAccess()||!patchConfigured||!sourcePreview||!patchConsent.checked||
  latestWorkforce?.enabled!==true||!patchBrief.value.trim()||(projectFragment&&!approvedProject);
}
function clearSourcePreview(){
 sourcePreview=null;patchConsent.checked=false;patchConsentLabel.hidden=true;
 patchPreviewText.hidden=true;patchPreviewText.textContent='';updatePatchButtons();
}
patchPath.addEventListener('input',()=>{patchStart.value='1';patchEnd.value='20';clearSourcePreview();});
 for(const field of [patchStart,patchEnd])field.addEventListener('input',clearSourcePreview);
 patchBrief.addEventListener('input',()=>{patchConsent.checked=false;updatePatchButtons();});
patchConsent.addEventListener('change',updatePatchButtons);
async function previewPatchSource(preservePageSize=false){
 if(patchBusy||!patchAccess())return;
 clearSourcePreview();patchBusy=true;updatePatchButtons();
 patchPreparationStatus.textContent='Reading pinned source; no inference…';
 try{
  const body={path:patchPath.value,start_line:Number(patchStart.value),end_line:Number(patchEnd.value)};
  const preview=await privateRequest('/api/hud/owner/patch-source',{method:'POST',body});
  if(preview.path!==body.path||preview.start_line!==body.start_line||!Number.isSafeInteger(preview.total_lines)||
    preview.end_line!==Math.min(body.end_line,preview.total_lines)||preview.end_line<preview.start_line||
    !/^[a-f0-9]{40}$/.test(preview.base_commit||'')||! /^[a-f0-9]{40}$/.test(preview.blob_sha||'')||
    typeof preview.snippet!=='string'||preview.snippet.split('\n').length!==preview.end_line-preview.start_line+1||!SHA.test(preview.snippet_sha256)||
    await digest(preview.snippet)!==preview.snippet_sha256||preview.provider_called!==false||
    preview.job_created!==false||preview.github_written!==false)throw Error('source_preview_unconfirmed');
  if(patchPath.value!==body.path||Number(patchStart.value)!==body.start_line||
    Number(patchEnd.value)!==body.end_line)throw Error('source_selection_changed');
  if(preservePageSize!==true)pageSize=body.end_line-body.start_line+1;patchEnd.value=String(preview.end_line);
  sourcePreview=preview;patchPreviewText.textContent=preview.snippet.split('\n').map((line,i)=>String(preview.start_line+i).padStart(5,' ')+'  '+line).join('\n');patchPreviewText.hidden=false;
  patchConsentLabel.hidden=false;patchPreparationStatus.textContent='Pinned '+preview.base_commit.slice(0,12)+
   ' · lines '+preview.start_line+'–'+preview.end_line+' of '+preview.total_lines+' · SHA-256 verified';
 }catch{patchPreparationStatus.textContent='Source preview unavailable or scope denied. Choose a smaller allowed excerpt.';}
 finally{patchBusy=false;updatePatchButtons();}
}
patchPreviewButton.addEventListener('click',previewPatchSource);
patchPrev.addEventListener('click',()=>{if(patchPrev.disabled||!sourcePreview)return;const end=sourcePreview.start_line-1;patchStart.value=String(Math.max(1,end-pageSize+1));patchEnd.value=String(end);void previewPatchSource(true);});
patchNext.addEventListener('click',()=>{if(patchNext.disabled||!sourcePreview)return;const start=sourcePreview.end_line+1;patchStart.value=String(start);patchEnd.value=String(Math.min(sourcePreview.total_lines,start+pageSize-1));void previewPatchSource(true);});
patchTaskButton.addEventListener('click',async()=>{
 if(patchTaskButton.disabled||!sourcePreview||!patchAccess()||!patchConfigured||!patchConsent.checked||latestWorkforce?.enabled!==true||(projectFragment&&!approvedProject))return;
 const p=sourcePreview,selectedProject=approvedProject;patchBusy=true;updatePatchButtons();
 patchPreparationStatus.textContent='Saving exact reviewed source task…';
 try{
  const body={path:p.path,start_line:p.start_line,end_line:p.end_line,base_commit:p.base_commit,blob_sha:p.blob_sha,
    snippet_sha256:p.snippet_sha256,brief:patchBrief.value.trim(),confirm:'authorize_public_safe_patch_inference',...(selectedProject?{project:selectedProject}:{})};
  const saved=await privateRequest('/api/hud/owner/patch-task',{method:'POST',body});
  if(saved.state!=='queued'||!ID.test(saved.job_id)||saved.snippet_sha256!==p.snippet_sha256||
     saved.provider_called!==false||saved.github_written!==false||
     (selectedProject&&(saved.project_link?.id!==selectedProject.id||saved.project_link?.revision!==selectedProject.revision)))throw Error('patch_task_unconfirmed');
  clearSourcePreview();patchPreparationStatus.textContent='D1 CONFIRMED · queued '+saved.job_id+(selectedProject?' · linked to project':'')+' · awaiting workforce admission and capacity.';
  await refresh(false);
 }catch{patchPreparationStatus.textContent='Task not confirmed. Preview again and inspect the queue before retrying.';clearSourcePreview();}
 finally{patchBusy=false;updatePatchButtons();}
});
// Report which exact step is done without confusing permission verification
// with an actual ROVOR GitHub write. Model/PR claims come only from private D1.
function firstPrProgress(patch){
 firstPrState.textContent='';
 const note=make('p');
 firstPrState.append(note);
 if(!patch||patch.source!=='rovor_independent_github_patch'){
  note.textContent='Private GitHub draft-PR status is unavailable. No write or permission is assumed.';
  return;
 }
 const applied=Array.isArray(patch.items)?patch.items.find(x=>x.state==='opened'&&Number.isSafeInteger(x.pr_number)&&x.pr_number>0&&
  /^[a-f0-9]{40}$/.test(x.applied_commit||'')&&Number.isSafeInteger(x.applied_at)&&x.applied_at>0):null;
 if(applied){
  note.textContent='An actual workforce-created PR has merged and its exact source is verified on main. Live deployment is verified separately.';
  const link=make('a','','Open merged PR #'+applied.pr_number);
  link.href='https://github.com/TeamRovor/rovor-video-engine/pull/'+applied.pr_number;
  link.rel='noreferrer';link.target='_blank';firstPrState.append(link);
  return;
 }
 const opens=Array.isArray(patch.items)?patch.items.find(x=>x.state==='opened'&&
  Number.isSafeInteger(x.pr_number)&&x.pr_number>0):null;
 if(opens){
  note.textContent='An actual ROVOR draft PR was created. Its current merge and exact source are not yet verified here.';
  const link=make('a','','Open PR #'+opens.pr_number);
  link.href='https://github.com/TeamRovor/rovor-video-engine/pull/'+opens.pr_number;
  link.rel='noreferrer';link.target='_blank';firstPrState.append(link);
  return;
 }
 if(patch.configured!==true||patch.readiness!=='write_scope_verified_at_deployment'||
  !Number.isSafeInteger(patch.write_scope_verified_at)){
  note.textContent='GitHub write scope has not been verified in the deployed Worker. The safe patch executor is not confirmed ready.';
  return;
 }
 const writes=Array.isArray(patch.items)?patch.items.find(x=>['queued','running','uncertain'].includes(x.state)):null;
 if(writes){
  note.textContent=writes.state==='uncertain'?
   'A previous GitHub write has an uncertain outcome. Investigate it: do not retry or queue another write.':
   'An approved GitHub draft-PR attempt is queued or running. No draft PR has been confirmed yet.';
  return;
 }
 const work=latestWorkforce?.items?.find(x=>typeof x.id==='string'&&x.id.startsWith('gc-patch-src-')&&
   (['queued','running'].includes(x.state)||(x.state==='needs_review'&&!sourceApplied(x)&&!sourceSuperseded(x)&&x.human_review==='not_recorded')||
    (x.state==='needs_review'&&!sourceApplied(x)&&!sourceSuperseded(x)&&x.human_review==='passed')));
 if(work){
  note.textContent=work.human_review==='passed'?
   'An engineering proposal was accepted. Inspect it in Past reviews, then separately authorize one draft PR.':
   work.walter_verdict==='walter_accepted'?'Walter checked the documentation proposal. Open Past reviews to read both receipts.':
   ['queued','running'].includes(work.walter_state)?'Walter is checking the documentation proposal. His review will appear beside Mike’s result.':
   work.state==='needs_review'?
   'An engineering proposal awaits PASS or FAIL. That decision alone cannot create a PR.':
   'The first source task is queued or running. Cloud free-model quotas and STOP still apply.';
  return;
 }
 if(!ownerActive){
  note.textContent='GitHub draft PR preparation is an advanced permission. You can still assign and review work with your normal HUD access.';
 }else if(latestWorkforce?.enabled!==true){
  note.textContent='GitHub write permissions passed. STOP is active; the workforce must be explicitly restarted before an engineering task can be queued.';
 }else{
  note.textContent='GitHub write permissions passed. Select a safe allowlisted file and approve its exact excerpt below to start the first proposal.';
  const limited=latestWorkforce?.admission?.observed_constraints?.includes('rolling_day_attempt_limit');
  if(limited)firstPrState.append(make('p','','Free-model attempts are currently at the rolling-day limit. Source review can proceed; inference must wait until capacity resets.'));
 }
}
async function refreshOwner(){
 ownerActive=false;ownerConfigured=false;browserActive=false;patchConfigured=false;browserPaths=[];let patch=null;
 try{
  const session=await privateRequest('/api/hud/owner/session');
  ownerConfigured=session.configured===true;
  ownerActive=ownerConfigured&&session.owner_authenticated===true;
  browserActive=true;ownerSessionLabel.textContent='Signed in';
  patch=await privateRequest('/api/hud/workforce/github-patch');
  browserPaths=Array.isArray(patch.browser_allowed_paths)?patch.browser_allowed_paths:[];
  const allowed=ownerActive?patch.allowed_paths:browserPaths;
  patchConfigured=patch.configured===true&&Array.isArray(allowed)&&allowed.length>0;
  const messages={
   disabled_by_owner:'GitHub draft PRs: disabled. Owner must enable ROVOR_GITHUB_PATCH_ENABLED in protected repository variables.',
   write_scope_unavailable:'GitHub draft PRs: requested, but the App lacks confirmed Contents + Pull requests write permission. The code-writing tool is locked; review and read-only discovery remain available.',
   app_credentials_missing:'GitHub draft PRs: GitHub App credentials are not configured.',
   allowlist_missing_or_invalid:'GitHub draft PRs: the owner must set an exact safe ROVOR_GITHUB_PATCH_PATHS allowlist.',
   configuration_complete_write_scope_unverified:'GitHub draft PRs: configured, but protected deployment proof is not available in the Worker.',
   write_scope_verified_at_deployment:'GitHub draft PRs: Contents and Pull requests write scope verified at the protected deployment; an actual draft PR is a separate milestone.',
   status_unavailable:'GitHub draft PRs: private status unavailable.'
  };
  githubPatchReadiness.textContent=messages[patch.readiness]||'GitHub draft PRs: configuration has not been verified.';
  if(patch.readiness==='write_scope_verified_at_deployment'&&Number.isSafeInteger(patch.write_scope_verified_at))
   githubPatchReadiness.textContent+=' Verified '+formatTime(patch.write_scope_verified_at)+'.';
  if(patch.trusted_native_release===true){
   githubPatchReadiness.textContent+=' Exact independently reviewed native CSS improvements may publish automatically after protected CI; all other code remains draft-only.';
   const last=Array.isArray(patch.native_releases)?patch.native_releases[0]:null;
   if(last&&Number.isSafeInteger(last.pr_number)&&last.pr_number>0){
    if(last.state==='merged'&&Number.isSafeInteger(last.deployed_at)&&last.deployed_at>0)githubPatchReadiness.textContent+=' Latest automatic change #'+last.pr_number+' passed live deployment '+formatTime(last.deployed_at)+'.';
    else if(last.state==='merged')githubPatchReadiness.textContent+=' Latest automatic change #'+last.pr_number+' merged; live deployment awaiting proof.';
    else if(last.state==='uncertain')githubPatchReadiness.textContent+=' An automatic release needs reconciliation; no retry will run.';
   }
  }
  const current=patchPath.value;patchPath.textContent='';
  if(patchConfigured)for(const path of allowed){
   if(typeof path!=='string')continue;
   const option=make('option','',path);option.value=path;patchPath.append(option);
  }
  if([...patchPath.options].some(x=>x.value===current))patchPath.value=current;
 }catch{ownerSessionLabel.textContent=browserActive?'Signed in':'HUD session could not be verified';
  githubPatchReadiness.textContent='GitHub draft PRs: private configuration could not be verified.';}
 patchPanel.hidden=!(patchAccess()&&patchConfigured);patchOpenLink.hidden=patchPanel.hidden;patchOwnerLink.hidden=true;
 if(!patchPanel.hidden&&!patchScrolled&&location.hash==='#patch-preparation'){patchScrolled=true;patchPanel.scrollIntoView({block:'start'});}
 firstPrProgress(patch);
 await refreshAssignmentProject();
 clearSourcePreview();ownerButtons(latestWorkforce);updatePatchButtons();
 if(!browserActive){resetCanonical();canonicalStatus.textContent='Refresh your existing signed-in HUD to load assignments.';}
 else if(canonicalStatus.textContent==='Checking HUD access…'||canonicalStatus.textContent.startsWith('Refresh your'))canonicalStatus.textContent='Load the available canonical tasks when ready.';
 canonicalControls();
}
async function ownerControl(action){
 if(!browserActive||ownerBusy||(action==='start'&&ownerStart.disabled))return;
 if(action==='start'&&!ownerStartArmed){
  ownerStartArmed=true;ownerStart.textContent='Confirm continuous operation';
  ownerActionStatus.textContent='Confirm continuous free-only work until STOP; this does not immediately invoke inference.';
  return;
 }
 ownerBusy=true;ownerStartArmed=false;ownerButtons(latestWorkforce);
 ownerActionStatus.textContent='Saving private owner control…';
 try{
  const body=action==='start'?{action,confirm:'authorize_continuous_until_stop'}:{action};
  const saved=await privateRequest('/api/hud/owner/workforce',{method:'POST',body});
  const check=await privateRequest('/api/hud/workforce/status');
  if(action==='start'&&(saved.enabled!==true||saved.recurring_authorized!==true||
     check.enabled!==true||check.recurring_execution_authorized!==true||
     check.standing_plan?.expires_at!==saved.expires_at||saved.continuous_until_stop!==true||check.standing_plan?.continuous_until_stop!==true))throw Error('owner_control_readback_mismatch');
  if(action==='stop'&&(saved.enabled!==false||check.enabled!==false||
     check.recurring_execution_authorized!==false))throw Error('owner_control_readback_mismatch');
  ownerActionStatus.textContent=action==='start'?'D1 CONFIRMED · continuous free-only operation until STOP':
   'D1 CONFIRMED · STOPPED · no new job claims';
 }catch{ownerActionStatus.textContent='Owner control not confirmed. Check current D1 state; do not assume it changed.';}
 finally{ownerBusy=false;await refresh(false);}
}
ownerStart.addEventListener('click',()=>ownerControl('start'));
ownerStop.addEventListener('click',()=>ownerControl('stop'));
const SHA=/^[a-f0-9]{64}$/;
const ID=/^[a-z0-9][a-z0-9-]{0,149}$/;
const VERDICTS=new Set(['passed','failed']);
function announce(value){state.textContent=value;}
async function privateRequest(path,{method='GET',body=null}={}){
 const headers=body===null?{}:{'Content-Type':'application/json'};
 const result=await fetch(path,{
  method,headers,credentials:'same-origin',cache:'no-store',
  ...(body===null?{}:{body:JSON.stringify(body)}),
  signal:AbortSignal.timeout(12000)
 });
 if(result.status===401)throw Error('private_login_required');
 if(result.status===403)throw Error('owner_session_required');
 if(!result.ok){
  if(result.status===409)throw Error('review_conflict_refresh_required');
  throw Error('private_request_http_'+result.status);
 }
 const value=await result.json();
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid_private_json');
 return value;
}
function errorMessage(error){
 if(error.message==='owner_session_required')return 'Owner authorization required. Sign in with the separate owner key; no decision was confirmed.';
 if(error.message==='private_login_required')return 'Private sign-in required. Return to HUD and sign in; no review was changed.';
 if(error.message==='review_conflict_refresh_required')return 'Already reviewed or draft changed. Refresh private receipts before another decision.';
 return 'Private D1 could not confirm this operation. No new review is being claimed.';
}
function formatTime(value){
 if(!Number.isSafeInteger(value)||value<1)return 'Unknown';
 const date=new Date(value);return Number.isNaN(date.getTime())?'Unknown':date.toLocaleString();
}
async function digest(text){
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)));
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
function sourceApplied(entry){return entry.state==='needs_review'&&/^[a-f0-9]{40}$/.test(entry.applied_commit||'')&&Number.isSafeInteger(entry.applied_at)&&entry.applied_at>0;}
function sourceSuperseded(entry){return entry.state==='needs_review'&&entry.superseded_reason==='independent_header_repair'&&/^[a-f0-9]{40}$/.test(entry.superseded_commit||'')&&Number.isSafeInteger(entry.superseded_at)&&entry.superseded_at>0;}
function nativeToolReceipt(entry){return entry.state==='needs_review'&&entry.error_code==='native_tool_call_recorded'&&SHA.test(entry.output_sha256||'')&&(entry.id==='gc-agent-code-tool-v1'||/^gc-native-src-[a-f0-9]{40}$/.test(entry.id)||/^gc-native-(?:terminal|python)-[a-f0-9]{32}$/.test(entry.id));}
function needsOwner(entry){
 return !entry.supervisor_disposition&&!nativeToolReceipt(entry)&&entry.state==='needs_review'&&!sourceApplied(entry)&&!sourceSuperseded(entry)&&entry.human_review==='not_recorded'&&
  entry.walter_verdict!=='walter_accepted'&&!['queued','running'].includes(entry.walter_state);
}
function safeJob(entry){
 return !!entry&&typeof entry==='object'&&ID.test(entry.id)&&
  typeof entry.title==='string'&&entry.title.length<=180&&
  typeof entry.employee==='string'&&entry.employee.length<=50&&
  ['queued','running','needs_review','failed','uncertain'].includes(entry.state)&&
  ['not_recorded','passed','failed'].includes(entry.human_review);
}
function actionButton(label,handler,extra=''){
 const b=make('button',extra,label);b.type='button';b.addEventListener('click',handler);return b;
}
// All labels are derived from the saved task kind/ID, not model claims.
// The source link is generated from the validated numeric discovery key.
function reviewContext(entry){
 if(entry.supervisor_disposition==='archived_plan')return {type:'Historical planning note',title:entry.title,why:'An earlier evidence-only discovery produced a plan, not an executable result.',completed:'Retained for history; no delivery or fix is claimed.',benefit:'Current discovery checks actual evidence before new work.',concerns:'No owner decision is required for this planning-only note.',decision:'Internal triage complete.',next:'Walter and the existing scheduler handle new work.',criteria:'Optional history only.'};
 if(nativeToolReceipt(entry)&&/^gc-native-(?:terminal|python)-/.test(entry.id))return {type:'Native artifact tool stage',title:entry.title,
  why:'The employee made an actual bounded tool request.',
  completed:'An immutable native tool-call receipt was recorded. Its separate execution and actual file require their own verification.',
  benefit:'The authorized sandbox creates an editable private file without another owner decision.',
  concerns:'The tool call alone is not a completed file.',decision:'No decision required.',next:'Check the verified artifact when available.',criteria:'No owner review is required for the intermediate call.'};
 if(nativeToolReceipt(entry))return {type:'Native repository tool',title:entry.title,
  why:'The employee made a real, bounded source-read tool call.',
  completed:'An immutable native tool request receipt was recorded; the source continuation runs automatically.',
  benefit:'The worker can inspect the relevant source without asking you to choose a file or a task category.',
  concerns:'The source read and edit are separate stages; this receipt alone does not prove a change or release.',
  decision:'No decision required.',next:'The existing authorized source workflow continues automatically.',criteria:'No owner review is required for this intermediate tool call.'};
 const evidence=/^cloud-discovery-(run|issue|pr)-([1-9][0-9]{0,11})$/.exec(entry.task_id||'');
 if(evidence){
  const [,kind,num]=evidence;
  const title=kind==='run'?'Investigate a failed automated check':kind==='issue'?'Review a reported project issue':'Review an inactive code change';
  const why=kind==='run'?'An automated GitHub check failed. ROVOR prepared an investigation plan.':
   kind==='issue'?'GitHub recorded an open issue that may need attention. ROVOR prepared a review plan.':
   'An open pull request has been inactive. ROVOR prepared a review plan.';
  return {type:'Investigation plan',title,why,
   completed:'A saved investigation brief describing checks and recommended next steps. No code, fix, independent test run, deployment or pull request was produced by this job.',
   benefit:kind==='run'?'If the checks are specific and relevant, the plan could guide debugging and make deployments more reliable. This benefit has not been demonstrated.':
    kind==='issue'?'A useful plan could help prioritize and address a reported problem. No improvement has been demonstrated.':
    'A useful plan could help move a stuck code review forward. No change has been merged or measured.',
   concerns:'The model received a GitHub record category, number, priority and URL, not the actual code, error logs, issue text or pull request diff. It cannot verify a root cause. The problem might already be resolved.',
   decision:'Is this investigation useful enough to keep? You are not approving a fix or certifying that its suggested causes are correct.',
   next:'Keeping this saves your acceptance of the plan. No investigation, code change or publication is authorized by this decision.',
   url:'https://github.com/TeamRovor/rovor-video-engine/'+(kind==='run'?'actions/runs/':kind==='issue'?'issues/':'pull/')+num,
   evidenceKey:kind+'-'+num,evidenceLabel:(kind==='run'?'GitHub check ':kind==='issue'?'GitHub issue #':'Pull request #')+num,
   criteria:'Keep a plan that gives a sensible next action and is clear about what is still unknown. Reject generic advice, invented findings or work that no longer matters.'};
 }
 if(entry.id.startsWith('gc-patch-src-'))return {type:'Proposed code change',title:entry.title,
  why:'You approved a small source excerpt for the employee to propose an improvement.',
  completed:'A saved proposed replacement for one owner-selected code excerpt. No code was changed and no independent test or pull request was produced by this inference.',
  benefit:'If the proposed replacement is correct, it could improve the selected file. No performance, security or reliability improvement has been demonstrated.',
  concerns:'The model saw only a small excerpt, not the full application. The proposal may break surrounding code or introduce regressions and requires separate technical tests and approval.',
  decision:'Is the proposed change worth retaining for technical review? Do not keep it just because it has a verified receipt.',
  next:'PASS requests a GitHub draft pull request for this exact change. It does not approve a merge.',
  criteria:'Reject if the proposal does not address your requested improvement. If the code is unclear, review later and ask for a technical explanation.'};
 const names={plan:'Work plan',checklist:'Checklist',research:'Research draft',code_review:'Engineering draft'};
 return {type:names[entry.kind]||'Employee draft',title:entry.title,
  why:'ROVOR completed the requested written task for your review.',
  completed:'A saved written draft for this task. External execution, implementation, publication and actual results have not been verified.',
  benefit:'If the draft is accurate and useful, it could help the team take the next step. No business impact has been demonstrated.',
  concerns:'The model-generated text may be incomplete, inaccurate, generic or outdated. Its claims and recommendations have not been independently validated.',
  decision:'Would you keep this result and use it for the task described?',
  next:'Keeping the draft records your approval of its usefulness. It does not publish it, execute a tool or start another model.',
  criteria:'Keep if it answers the request and is specific enough to use. Reject inaccurate, incomplete or irrelevant work.'};
}
// Explain verified job scope independently of model assertions. Do not
// infer a fix, return on investment, saved time or completed deployment.
function ownerFact(panel,label,value,kind=''){
 const item=make('section','owner-fact '+kind);
 item.append(make('h4','',label),make('p','',value));
 panel.append(item);
}
function ownerBrief(entry,context){
 const panel=make('section','owner-brief');
 panel.setAttribute('aria-label','What ROVOR did and why this review matters');
 panel.append(make('p','owner-brief-heading','YOUR REVIEW BRIEF · Based on the recorded job, not AI claims'));
 ownerFact(panel,'1. What ROVOR investigated',context.why);
 ownerFact(panel,'2. What it actually produced',context.completed);
 ownerFact(panel,'3. How it might benefit ROVOR',context.benefit,'benefit');
 ownerFact(panel,'4. Concerns and missing proof',context.concerns,'concern');
 ownerFact(panel,'5. What your PASS will do',context.next);
 return panel;
}
// Independent current source read, not an AI claim.
const evidenceMessages=Object.freeze({
 check_passed_now:'This original check now passes. The earlier failure may no longer need investigation.',
 newer_check_passed:'A newer run of the same automated check passed. The original problem may already be addressed; this does not prove its root cause was fixed.',
 check_failed:'The original check still records a failure. No later successful run was verified.',
 newer_check_failed:'A newer run of the same automated check failed too. This may still need attention.',
 check_in_progress:'GitHub reports the original check is in progress. Its outcome is not known yet.',
 check_other_outcome:'The check has a different outcome now. A successful fix is not verified.',
 issue_closed:'GitHub now reports this issue closed. It may no longer need attention.',
 issue_assigned:'This issue now has an assignee. Avoid duplicating someone else’s work.',
 issue_open:'GitHub still lists this issue as open.',
 issue_no_longer_labeled:'This issue no longer has an eligible defect label. Its earlier discovery may not be relevant.',
 pull_assigned:'This pull request now has an assignee. Do not duplicate their work.',
 pull_now_draft:'This pull request is a draft and is no longer eligible for stale-review work.',
 pull_recently_active:'This pull request was updated recently. Its earlier stale-review assignment is no longer current.',
 pull_freshness_unverified:'The pull request update time could not be verified. Treat the earlier report cautiously.',
 pull_merged:'GitHub reports this pull request merged. This review may be obsolete.',
 pull_closed:'GitHub reports this pull request closed. This review may no longer be useful.',
 pull_open:'GitHub still lists this pull request as open.',
 checking:'Checking the current GitHub record…',
 unavailable:'Could not verify the latest GitHub state. Do not assume this problem is fixed or still active.',
 not_configured:'Independent GitHub evidence is not available.'
});
async function displayEvidence(entry,context,card,generation){
 if(!context.evidenceKey)return;
 const panel=make('div','source-status');
 panel.append(make('strong','','Current GitHub status'));
 const detail=make('p','','Checking whether this work is still relevant…');panel.append(detail);
 card.append(panel);
 try{
  const data=await privateRequest('/api/hud/workforce/evidence/'+encodeURIComponent(entry.id));
  if(generation!==refreshGeneration||!card.isConnected)return;
  if(data.source!=='rovor_private_review_evidence'||data.job_id!==entry.id||data.source_key!==context.evidenceKey||
    !Object.hasOwn(evidenceMessages,data.state)||data.model_called!==false||data.github_written!==false)
   throw Error('invalid_evidence');
  if(typeof data.title==='string'&&data.title&&data.title.length<=140)panel.querySelector('strong').textContent=data.title+' · Current GitHub status';
  detail.textContent=evidenceMessages[data.state];panel.dataset.evidenceState=data.state;
  if(['newer_check_passed','check_passed_now','issue_closed','pull_merged','pull_closed'].includes(data.state)){
   panel.append(make('p','source-decision-note','Potentially outdated: the original work may no longer need action. Review the current GitHub record before keeping this plan.'));
  }else panel.append(make('p','source-decision-note','This GitHub status is evidence of the record, not proof that the employee diagnosis or recommendation is correct.'));
  if(Number.isSafeInteger(data.related_id)&&data.related_id>0&&['newer_check_passed','newer_check_failed'].includes(data.state)){
   const link=make('a','','View newer check');link.href='https://github.com/TeamRovor/rovor-video-engine/actions/runs/'+data.related_id;
   link.target='_blank';link.rel='noreferrer';panel.append(link);
  }
  if(Number.isSafeInteger(data.finished_at)&&data.finished_at>0)panel.append(make('small','','Checked '+formatTime(data.finished_at)));
 }catch{if(generation===refreshGeneration&&card.isConnected)detail.textContent=evidenceMessages.unavailable;}
}
// Plain text only. No generated HTML, links or script execution. Preserve
// the full exact receipt, even when a future employee provides a short summary.
function renderOutput(output){
 const content=make('div','draft-output');
 let list=null;
 for(const line of output.split(/\r?\n/)){
  const clean=line.trim();
  const heading=/^#{1,4}\s+(.+)$/.exec(clean);
  const bullet=/^[-*]\s+(.+)$/.exec(clean);
  if(heading){list=null;content.append(make('h4','',heading[1]));}
  else if(bullet){if(!list){list=make('ul');content.append(list);}list.append(make('li','',bullet[1]));}
  else{list=null;content.append(make('p','',line||' '));}
 }
 return content;
}
function modelSections(output){
 // These are excerpts of an AI-written report, not verified facts. Support
 // earlier four-section drafts without attempting to invent missing sections.
 const current=['Task and available evidence','Deliverable created','Potential benefit',
  'Concerns and uncertainties','Recommended next step'];
 const earlier=['Bottom line','What was done','What is still unknown','Recommended next step'];
 const aliases=new Map([...current,...earlier].map(v=>[v.toLowerCase(),v]));
 const parsed=Object.create(null);let active=null;
 for(const line of output.split(/\r?\n/)){
  const match=/^#{1,4}\s+(.+?)\s*$/.exec(line.trim());
  if(match){
   active=aliases.get(match[1].toLowerCase())||null;
   if(active){if(Object.hasOwn(parsed,active))return null;parsed[active]='';}
  }else if(active)parsed[active]+=(parsed[active]?'\n':'')+line;
 }
 const group=[current,earlier].find(names=>names.every(k=>typeof parsed[k]==='string'&&
  parsed[k].trim().length>0&&parsed[k].length<=1800));
 return group?group.map(label=>({label,content:parsed[label].trim()})):null;
}
// The review brief is verified job metadata; these are literal excerpts
// supplied by the employee. Never present unverified model claims as fact.
function reportClaims(sections){
 const panel=make('section','report-claims');
 panel.setAttribute('aria-label','Employee proposed value, limitations and next steps');
 panel.append(make('p','report-claims-heading','FROM THE EMPLOYEE REPORT · NOT INDEPENDENTLY VERIFIED'));
 const lookup=new Map((sections||[]).map(({label,content})=>[label,content]));
 const current=lookup.has('Deliverable created');
 const fields=[
  ['Employee says it produced',current?lookup.get('Deliverable created'):lookup.get('What was done'),
    'No concrete deliverable was separately described.'],
  ['Specific benefit claimed',lookup.get('Potential benefit'),
    'No specific benefit was provided. The saved report does not establish business value.'],
  ['Risks or unknowns reported',current?lookup.get('Concerns and uncertainties'):lookup.get('What is still unknown'),
    'The employee did not provide a distinct concerns section. Missing risk discussion is itself a reason to review carefully.'],
  ['Employee suggests doing next',lookup.get('Recommended next step'),
    'The employee did not identify a specific next action.']
 ];
 for(const [label,content,missing] of fields){
  const section=make('div','report-claim'+(content?'':' missing'));
  section.append(make('h5','',label),make('p','',content||missing));
  panel.append(section);
 }
 if(!sections){
  panel.append(make('p','missing-report-warning','This result lacks a complete structured report. Its deliverable, potential benefit or concerns may be unclear. Review the original text before approving.'));
 }
 return panel;
}
function receiptDetails(entry,hash=null){
 const details=make('details','receipt-details');
 details.append(make('summary','',hash?'Technical details (receipt verified)':'Technical details'));
 details.append(make('p','metadata','Employee: '+entry.employee+' · model: '+(entry.actual_model||'Not confirmed')));
 details.append(make('p','metadata','Requested '+formatTime(entry.created_at)+' · completed '+formatTime(entry.finished_at)));
 const exact=(entry.provider==='google-gemini-cloud'||entry.transport==='hosted_omniroute')&&validTokens(entry.tokens_input)&&validTokens(entry.tokens_output);
 details.append(make('p','metadata',exact?'Exact provider usage: '+entry.tokens_input.toLocaleString()+' input · '+entry.tokens_output.toLocaleString()+' output tokens':'Exact job token usage: not recorded'));
 const a=entry.hosted_attempt;
 if(a?.source==='authorized_hosted_claim'&&['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface','bazaarlink'].includes(a.provider)&&
   typeof a.requested_route==='string'&&a.requested_route.startsWith(a.provider+'/')&&/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(a.requested_route.slice(a.provider.length+1))&&
   Number.isSafeInteger(a.authorized_at)&&a.authorized_at>0&&Number.isSafeInteger(a.lease_expires_at)&&a.lease_expires_at>a.authorized_at&&a.lease_expires_at-a.authorized_at<=120000&&typeof a.lease_expired==='boolean'){
  details.append(make('p','metadata','Authorized route (not a confirmed response): '+a.requested_route),
   make('p','metadata','Claim authorized '+formatTime(a.authorized_at)+' · lease '+(a.lease_expired?'expired ':'expires ')+formatTime(a.lease_expires_at)));
 }
 details.append(make('p','metadata','Immutable job ID: '+entry.id));
 if(entry.error_code==='chat_rate_limited'){
  const reasons={openrouter_free_tier_per_minute:'OpenRouter account request window',openrouter_free_tier_daily:'OpenRouter account daily allowance',upstream_provider_shared_pool:'Upstream provider capacity'};
  const source=Object.hasOwn(reasons,entry.rate_limit_source)?reasons[entry.rate_limit_source]:'Rate limit source unreported';
  details.append(make('p','metadata',source));
  if(Number.isSafeInteger(entry.hosted_429_receipts)&&entry.hosted_429_receipts>0)
   details.append(make('p','metadata',entry.hosted_429_receipts+' definitive hosted 429 refusal'+(entry.hosted_429_receipts===1?'':'s')+' recorded. No completed output was produced.'));
  if(Number.isSafeInteger(entry.rate_retry_not_before)&&entry.rate_retry_not_before>0&&['gateway_retry_after','openrouter_reset'].includes(entry.rate_hint_kind))
   details.append(make('p','metadata','Gateway requested no retry before '+formatTime(entry.rate_retry_not_before)+'. This is not a live quota reading.'));
 }else if(entry.error_code)details.append(make('p','metadata','Execution outcome: '+entry.error_code));
 if(hash)details.append(make('p','digest','SHA-256 VERIFIED · '+hash));
 else if(SHA.test(entry.output_sha256||''))details.append(make('p','digest','Saved output receipt: '+entry.output_sha256));
 return details;
}
async function loadExactDraft(entry,expectedReview){
 const draft=await privateRequest('/api/hud/workforce/draft/'+encodeURIComponent(entry.id));
 if(draft.id!==entry.id||draft.state!=='needs_review'||draft.human_review!==expectedReview||
    typeof draft.output!=='string'||!draft.output.trim()||draft.output.length>30000||
    draft.output_sha256!==entry.output_sha256||!SHA.test(draft.output_sha256))throw Error('invalid_draft_receipt');
 const hash=await digest(draft.output);
 if(hash!==entry.output_sha256)throw Error('private_digest_mismatch');
 return {draft,hash};
}
function manualPatchReview(entry,output){
 if(entry.state!=='needs_review'||entry.human_review!=='not_recorded'||entry.kind!=='code_review'||
    !/^gc-patch-src-[a-f0-9]{40}$/.test(entry.id)||entry.walter_verdict!=='walter_accepted'||entry.walter_state!=='needs_review'||
    entry.source_write_state!=null||entry.source_write_at!=null||entry.source_write_pr!=null||entry.applied_commit||entry.superseded_commit||entry.functional_rejection||entry.native_source_resolution)return false;
 try{
  const {version,change:c}=JSON.parse(output);
  return version===1&&typeof c?.path==='string'&&browserPaths.includes(c.path)&&c.path.endsWith('.js')&&
   typeof c.before==='string'&&typeof c.after==='string'&&c.before.split('\n').length!==c.after.split('\n').length;
 }catch{return false;}
}
async function inspect(entry,card,inspectButton,generation=refreshGeneration){
 inspectButton.disabled=true;inspectButton.textContent='Checking the saved work…';
 try{
  const {draft,hash}=await loadExactDraft(entry,entry.human_review);
  if(generation!==refreshGeneration||!card.isConnected)return;
  const oldWarning=card.querySelector('.draft-load-error');if(oldWarning)oldWarning.remove();
  const context=reviewContext(entry),box=make('section','draft');
  box.append(make('h4','',nativeToolReceipt(entry)?'Verified native tool stage':'What '+entry.employee+' delivered'));
  if(nativeToolReceipt(entry)){
   box.append(make('p','metadata','This is an immutable tool-call receipt, not a deliverable or an owner-review action.'));
   const match=/^gc-native-(python|terminal)-([a-f0-9]{32})$/.exec(entry.id);
   if(match)try{
    const [,kind,id]=match,r=await privateRequest('/api/hud/tools/'+kind+'/'+id),sha=r.artifact_sha256,href=kind==='python'?r.artifact_url:r.archive_url;
    if(generation!==refreshGeneration||!card.isConnected)return;
    if(r.source===(kind==='python'?'private_python_artifact':'github_employee_terminal')&&r.job_id===entry.id&&r.task_id===id&&r.tool_call_sha256===hash&&r.state==='complete'&&r.inference_used===true&&r.cost_usd===0&&SHA.test(sha||'')&&href==='/api/hud/tools/'+kind+'-file/'+id+'/'+sha){
     if(kind==='python'&&r.artifact_type==='html'&&r.preview_url==='/api/hud/tools/python-preview/'+id+'/'+sha){const preview=make('a','download-result','Open private preview');preview.href=r.preview_url;preview.target='_blank';preview.rel='noopener noreferrer';box.append(preview);}
     const link=make('a','download-result','Download verified file');link.href=kind==='terminal'?href.replace('/terminal-file/','/terminal-package/'):href;link.download='';link.rel='noreferrer';box.append(link);
     if(kind==='terminal'){const receipt=make('a','download-result','Original receipt ZIP');receipt.href=href;receipt.download='';receipt.rel='noreferrer';box.append(receipt);}
    }else box.append(make('p','metadata','Actual artifact is not yet confirmed. No completed file is assumed.'));
   }catch{box.append(make('p','metadata','Artifact status is unavailable. No completed file is assumed.'));}
   else box.append(make('p','metadata','The authorized source continuation is separate and requires no owner decision.'));
   card.querySelector(':scope > .receipt-details')?.remove();box.append(receiptDetails(entry,hash));card.append(box);inspectButton.remove();return;
  }else{
  box.append(make('p','employee-report-caution','This is the employee’s exact AI-generated report. Its proposed benefits, diagnoses and conclusions have not been independently verified.'));
  const sections=modelSections(draft.output);
  box.append(reportClaims(sections));
  if(sections){
   const summary=make('div','draft-summary');
   for(const {label,content} of sections){
    const p=make('p');p.append(make('strong','',label),document.createTextNode(content));summary.append(p);
   }
   box.append(summary);
   const full=make('details','draft-full');
   full.append(make('summary','','Read the complete employee report'),renderOutput(draft.output));box.append(full);
  }else box.append(renderOutput(draft.output));
  }
  card.querySelector(':scope > .receipt-details')?.remove();
  box.append(receiptDetails(entry,hash));
  const choices=make('div','actions'),feedback=make('p','review-feedback');
  feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');
  const copy=actionButton('Copy full result',async()=>{
   try{await navigator.clipboard.writeText(draft.output);copy.textContent='Copied';}
   catch{copy.textContent='Copy unavailable';}
  });
  const download=make('a','download-result','Download exact result (.txt)');
  // The server repeats the digest check on every private download. No
  // credential, output content, user-provided title or URL leaves this origin.
  download.href='/api/hud/workforce/artifact/'+entry.id+'/'+hash;
  download.download='rovor-'+entry.id+'.txt';download.rel='noreferrer';
  const word=make('a','download-result','Download Word document (.docx)');
  word.href=download.getAttribute('href')+'/docx';word.download='rovor-'+entry.id+'.docx';word.rel='noreferrer';
  const patch=entry.id.startsWith('gc-patch-src-');
  const manual=browserActive&&patchConfigured&&latestWorkforce?.enabled===true&&!draft.source_write_state&&manualPatchReview(entry,draft.output);
  const awaiting=needsOwner(entry)||manual;
  if(manual)box.append(make('p','review-note','Walter accepted this proposal. It changes the number of source lines, so the automatic writer cannot open a draft. Review the exact change above before authorizing GitHub.'));
  if(awaiting){
   box.append(make('div','review-note',context.criteria+' '+context.next));
   let armedVerdict=null,submitting=false;
   const decisionButtons=[];
   const resetDecision=()=>{
    armedVerdict=null;
    for(const {button,label} of decisionButtons)button.textContent=label;
   };
   for(const verdict of ['passed','failed']){
    const human=verdict==='passed'?'PASS':'FAIL';
    const label=verdict==='passed'?(patch?'Approve and request GitHub draft (PASS)':'Keep this work (PASS)'):'Reject this work (FAIL)';
    const button=actionButton(label,async()=>{
     if(submitting)return;
     if(armedVerdict!==verdict){
      resetDecision();armedVerdict=verdict;button.textContent='Confirm '+human+' decision';
      feedback.textContent=(verdict==='passed'?(patch?'Request a GitHub draft for this exact proposal. ':'Keep this exact result. '):'Reject this exact result. ')+'Your decision is permanent. Confirm or choose Review later.';
      return;
     }
     submitting=true;
     for(const control of choices.querySelectorAll('button'))control.disabled=true;
     feedback.textContent='Saving your decision…';
     try{
      const saved=await privateRequest('/api/hud/workforce/review',{
       method:'POST',body:{job_id:entry.id,verdict,output_sha256:hash}
      });
      if(saved.id!==entry.id||saved.human_review!==verdict||saved.output_sha256!==hash)
       throw Error('private_review_readback_mismatch');
      const check=await privateRequest('/api/hud/workforce/draft/'+encodeURIComponent(entry.id));
      if(check.human_review!==verdict||check.output_sha256!==hash)
       throw Error('private_review_readback_mismatch');
      deferred.delete(entry.id);
      if(patch&&verdict==='passed')announce(saved.patch_queue?.status===202&&saved.patch_queue.job_id===entry.id&&saved.patch_queue.state==='queued'?'PASS saved. GitHub draft queued. No merge approved.':'PASS saved. GitHub draft queue not confirmed. Check the writer status before retrying.');
      else announce(verdict==='passed'?'Work kept. Your PASS is saved. Nothing was published or executed.':'Work rejected. Your FAIL is saved. No retry was started.');
      await refresh(false);
     }catch(error){
      feedback.textContent=errorMessage(error);submitting=false;resetDecision();
      for(const control of choices.querySelectorAll('button'))control.disabled=false;
     }
    },verdict==='passed'?'approve':'reject');
    decisionButtons.push({button,label});choices.append(button);
   }
   const later=actionButton('Review later',()=>{
    if(submitting)return;
    resetDecision();deferred.add(entry.id);card.dataset.deferred='true';
    feedback.textContent='Left undecided. This work stays in your inbox. No PASS or FAIL was recorded.';
    choices.hidden=true;
    const resume=actionButton('Resume review',()=>{
     deferred.delete(entry.id);delete card.dataset.deferred;choices.hidden=false;resume.remove();feedback.textContent='';
     decisionButtons[0].button.focus();
    },'defer');
    box.append(resume);resume.focus();
   },'defer');
   choices.append(later,copy,download,word);
   if(deferred.has(entry.id)){
    card.dataset.deferred='true';choices.hidden=true;
    const resume=actionButton('Resume review',()=>{
     deferred.delete(entry.id);delete card.dataset.deferred;choices.hidden=false;resume.remove();feedback.textContent='';
     decisionButtons[0].button.focus();
    },'defer');
    box.append(resume);
    feedback.textContent='Left undecided. No PASS or FAIL recorded.';
   }
  }else choices.append(copy,download,word);
  box.append(choices,feedback);card.append(box);inspectButton.remove();
 }catch(error){
  if(generation!==refreshGeneration||!card.isConnected)return;
  inspectButton.disabled=false;inspectButton.textContent='Retry loading work';
  const warning=make('p','review-feedback',errorMessage(error));warning.setAttribute('role','status');
  const previous=card.querySelector('.draft-load-error');if(previous)previous.remove();
  warning.classList.add('draft-load-error');card.append(warning);
 }
}
async function refresh(clearNotice=true){
 const generation=++refreshGeneration;
 refreshButton.disabled=true;
 if(clearNotice)announce('');
 message.textContent='Loading your review inbox…';
 try{
  const data=await privateRequest('/api/hud/workforce/status');
  if(generation!==refreshGeneration)return;
  if(data.source!=='existing_cloudflare_hud_gemini_workforce'||data.mac_required!==false||
     !Array.isArray(data.items)||data.items.length>50||
     typeof data.enabled!=='boolean'||data.site_review_ledger_synced!==false||
     data.items.some(entry=>!safeJob(entry)||Object.hasOwn(entry,'output')||Object.hasOwn(entry,'prompt')))
   throw Error('invalid_workforce_readback');
  latestWorkforce=data;
  canonicalControls();
  // One non-blocking read: never delay owner review or start a polling loop.
  void refreshProviderCatalog(generation);
  await Promise.all([refreshOwner(),refreshNativeDiscovery()]);
  if(generation!==refreshGeneration)return;
  const rows=data.items;
  const pendingCount=rows.filter(x=>needsOwner(x)).length;
  const technicalCount=rows.filter(x=>x.state==='uncertain'||x.hosted_uncertain_closable===1).length;
  const reviewedCount=rows.filter(x=>VERDICTS.has(x.human_review)).length;
  pending.textContent=String(pendingCount);
  reviewed.textContent=String(reviewedCount);
  stop.textContent=data.enabled?'ENABLED':'STOPPED';
  stop.title=data.enabled?'New job claims permitted by STOP only (all provider and review gates still apply)':
   'New model job claims stopped; saved drafts remain available for review';
  const tick=data.native_schedule?.source==='cloudflare_scheduled_event'?data.native_schedule.last_tick:null;
  const validTick=tick&&Number.isSafeInteger(tick.scheduled_at)&&tick.scheduled_at>0&&
    typeof tick.result_state==='string'&&/^[a-z0-9_]{1,80}$/.test(tick.result_state);
  nativeClock.textContent=validTick?tick.result_state.replaceAll('_',' ').toUpperCase():'NO RECEIPT';
  nativeDetail.textContent=validTick?'Native event '+formatTime(tick.scheduled_at)+
   (tick.inference_completed===1?' · completed job':' · no completed inference'):'No native cron receipt recorded';
  if(data.execution_transport==='hosted_omniroute'){
   const h=data.hosted_presence,now=Date.now();
   const observed=h?.source==='authenticated_private_hosted_policy'&&Number.isSafeInteger(h.last_contact_at)&&
     h.last_contact_at>0&&h.last_contact_at<=now&&h.inference_proven===false;
   const live=observed&&h.contact_fresh===true&&now-h.last_contact_at<=120000;
   nativeClock.textContent=live?(data.enabled?'CLOUD WORKER ONLINE':'CLOUD WORKER ONLINE · STOP'):observed?'CONTACT STALE':'WAITING FOR HOST';
   nativeDetail.textContent=observed?'Private policy contact '+formatTime(h.last_contact_at)+(live?' · worker polling':' · not current'):'No authenticated hosted contact recorded';
   const cf=h?.route==='cloudflare-ai/@cf/zai-org/glm-4.7-flash',or=h?.route==='openrouter/google/gemma-4-31b-it:free';
   if((cf||or)&&Number.isSafeInteger(h.last_route_verified_at)&&h.last_route_verified_at>0&&h.last_route_verified_at<=now)
    nativeDetail.textContent+=' · '+(cf?'Cloudflare':'OpenRouter')+' free route proof '+formatTime(h.last_route_verified_at)+(h.route_proof_fresh===true&&now-h.last_route_verified_at<=(cf?90000:300000)?'':' (refreshes when work resumes)');
   nativeDetail.textContent+=' · contact is not inference';
  }
  standing.textContent=data.recurring_execution_authorized===true?'ARMED':'NOT ARMED';
  standing.title=data.recurring_execution_authorized===true?(data.standing_plan?.continuous_until_stop===true?'Authorized until STOP':'Expires '+formatTime(data.standing_plan?.expires_at)):
   'Recurring execution requires a reviewed PASS and standing owner authorization';
  const max=data.standing_plan?.max_pending_reviews;
  const hosted=data.execution_transport==='hosted_omniroute';
  guidance.textContent=Number.isSafeInteger(max)&&max>0&&pendingCount>=max?
   hosted?'Your review inbox has reached its review target. Scoped hosted work may continue when eligible; pending decisions remain available.':
   'Your review queue is full. ROVOR pauses new recurring jobs until you review a result. You can leave any uncertain result undecided.':
   pendingCount>0?'Read the result and decide whether it is useful. Your decision does not run code or publish anything.':
   'You have no outstanding decisions. New work will appear here as it is completed.';
  if(technicalCount)guidance.textContent+=' '+technicalCount+' interrupted job(s) need a technical decision.';
  guidance.textContent+=' '+admissionGuidance(data.admission,Date.now(),hosted);
  jobs.textContent='';history.textContent='';
  const pendingLoads=[],evidenceLoads=[];
  const requested=/^#job-([a-z0-9][a-z0-9-]{0,149})$/.exec(location.hash)?.[1]||null;
  const follow=requested&&handledJobFragment!==requested;let chosen=null,chosenLoad=null;
  const ordered=rows.slice().sort((a,b)=>{
   const ap=a.state==='uncertain'||a.hosted_uncertain_closable===1?2:needsOwner(a)?1:0;
   const bp=b.state==='uncertain'||b.hosted_uncertain_closable===1?2:needsOwner(b)?1:0;
   return bp-ap||((b.created_at||0)-(a.created_at||0));
  });
  if(!pendingCount&&!technicalCount)jobs.append(make('div','job','You’re all caught up. No work needs a decision right now.'));
  if(!rows.some(x=>!(needsOwner(x))))
   history.append(make('p','history-summary','No past reviews or other jobs yet.'));
  for(const entry of ordered){
   const card=make('article','job');card.id='job-'+entry.id;
   if(follow&&entry.id===requested){chosen=card;card.tabIndex=-1;}
   const header=make('div','job-header');
   const heading=make('div'),context=reviewContext(entry);
   const awaiting=needsOwner(entry);
   heading.append(make('p','task-type',context.type+' · '+entry.employee));
   heading.append(make('h3','',context.title));
   if(context.evidenceLabel){
    const link=make('a','metadata',context.evidenceLabel);link.href=context.url;link.rel='noreferrer';link.target='_blank';heading.append(link);
   }
   const superseded=entry.state==='failed'&&entry.error_code==='discovery_no_longer_actionable'&&
    entry.started_at==null&&entry.actual_model==null;
   const unknownClosed=entry.error_code==='owner_closed_unknown_result'&&Number.isSafeInteger(entry.unknown_closed_at);
   const ownerCancelled=entry.state==='failed'&&entry.error_code==='owner_cancelled_before_claim';
   const technical=entry.state==='uncertain'||entry.hosted_uncertain_closable===1;
   const humanState=sourceApplied(entry)?'APPLIED ON MAIN':sourceSuperseded(entry)?'INDEPENDENT FIX · NOT MODEL APPLIED':unknownClosed?'CLOSED · OUTCOME UNKNOWN':ownerCancelled?'CANCELLED BY OWNER':technical?'NEEDS TECHNICAL CHECK':entry.supervisor_disposition==='archived_plan'?'HISTORICAL PLAN · NO DECISION':entry.supervisor_disposition==='walter_accepted'?'WALTER ACCEPTED':entry.supervisor_disposition==='walter_escalated'?'WALTER REQUESTED REVISION':entry.supervisor_disposition==='walter_pending'?'WITH WALTER':nativeToolReceipt(entry)?'NATIVE TOOL CALL RECORDED':awaiting?'NEEDS DECISION':entry.human_review==='passed'?'KEPT · PASS':
    entry.human_review==='failed'?'REJECTED · FAIL':entry.walter_verdict==='walter_accepted'?'REVIEWED BY WALTER':
    ['queued','running'].includes(entry.walter_state)?'WALTER REVIEW PENDING':superseded?'SKIPPED · OUTDATED':
    entry.state==='running'?'IN PROGRESS':
    entry.state==='queued'?'WAITING TO START':entry.state==='uncertain'?'NEEDS TECHNICAL CHECK':'NOT COMPLETED';
   const tag=make('span','state '+(awaiting?'wait':(sourceApplied(entry)||VERDICTS.has(entry.human_review))?'ok':''),humanState);
   header.append(heading,tag);card.append(header);
   if(sourceApplied(entry))card.append(make('p','metadata','Exact source change verified on main. This is not a human PASS or deployment receipt.'));
   if(sourceSuperseded(entry))card.append(make('p','explanation','The model returned an incompatible patch. The exact objective was independently repaired on main, so this result is retained without blocking new tasks. It is not an accepted or deployed model change.'));
   if(entry.walter_id){
    card.append(make('p','metadata','Walter review receipt: '+entry.walter_id));
    if(entry.walter_model&&validTokens(entry.walter_input)&&validTokens(entry.walter_output))
     card.append(make('p','metadata',entry.walter_model+' · '+entry.walter_input+' input · '+entry.walter_output+' output tokens'));
    if(entry.walter_reason)card.append(make('p','explanation',entry.walter_reason));
   }
   if(superseded){
    card.append(make('p','explanation','ROVOR checked this discovery against current GitHub metadata and found it was no longer eligible. The job was skipped before any AI inference. No provider tokens were spent on this job, no code was changed, and no owner decision is needed.'));
    card.append(make('p','metadata','Recorded outcome: discovery_no_longer_actionable. A later START will not replay this item.'));
   }
   if(ownerCancelled)card.append(make('p','explanation','The owner cancelled this queued assignment before a new claim. It cannot be replayed. Any earlier recorded refusals or attempt history remain unchanged.'));
   if(unknownClosed)card.append(make('p','explanation','The owner closed this expired attempt without a verified result. Whether inference happened remains unknown. No receipt or PASS was invented, and this job will not be replayed.'));
   if(technical){
    card.append(make('p','explanation','A hosted job may have reached a provider, but no result is verified. Check the provider history before deciding what to do. ROVOR will not replay this task or count it as a success.'));
    if(!data.enabled&&browserActive&&entry.hosted_uncertain_closable===1){
     let armed=false;
     const actions=make('div','actions'),feedback=make('p','review-feedback');
     const close=actionButton('Close unknown result without retry',async()=>{
      if(generation!==refreshGeneration||!browserActive||latestWorkforce?.enabled!==false)return;
      if(!armed){armed=true;close.textContent='Confirm close without retry';
       feedback.textContent='Only confirm if you accept that the provider outcome and usage remain unknown. The attempt stays in history; STOP stays active.';return;}
      close.disabled=true;
      try{
       const out=await privateRequest('/api/hud/owner/workforce',{method:'POST',body:{action:'close_uncertain',job_id:entry.id,confirm:'close_unknown_without_replay'}});
       const saved=await privateRequest('/api/hud/workforce/draft/'+encodeURIComponent(entry.id));
       if(out.job_id!==entry.id||out.inference_outcome!=='unknown'||out.replayed!==false||out.stop_preserved!==true||
          saved.id!==entry.id||saved.state!=='failed'||saved.error_code!=='owner_closed_unknown_result'||
          saved.unknown_closed_at!==out.closed_at||saved.output!==null||saved.output_sha256!==null||saved.human_review!=='not_recorded')
        throw Error('unknown_closure_unconfirmed');
       announce('D1 CONFIRMED · unknown outcome closed, no retry or PASS. STOP remains active.');
       await refresh(false);
      }catch{feedback.textContent='Closure not confirmed. Refresh and check saved state before trying again.';close.disabled=false;armed=false;close.textContent='Close unknown result without retry';}
     });
     actions.append(close);card.append(actions,feedback);
    }else card.append(make('p','metadata','Closing an expired hosted attempt requires STOP and a signed-in HUD session. An active or unverified attempt cannot be closed.'));
   }
   if(awaiting){
    card.append(ownerBrief(entry,context));
    card.append(make('div','review-note','Your decision: '+context.decision));
    if(context.evidenceKey)evidenceLoads.push(()=>displayEvidence(entry,context,card,generation));
   }
   if(entry.state==='needs_review'&&SHA.test(entry.output_sha256||'')){
    const actions=make('div','actions');
    const inspectButton=actionButton(awaiting?'Load saved work':'View saved result',()=>inspect(entry,card,inspectButton,generation));
    actions.append(inspectButton);card.append(actions);
    if(awaiting)pendingLoads.push(()=>inspect(entry,card,inspectButton,generation));
    if(chosen===card&&!awaiting)chosenLoad=()=>inspect(entry,card,inspectButton,generation);
    if(!awaiting)card.append(receiptDetails(entry));
    if(!awaiting&&browserActive&&patchConfigured&&entry.human_review==='passed'&&entry.kind==='code_review'&&entry.id.startsWith('gc-patch-src-')){
     const actions=make('div','actions');
     const open=actionButton('Inspect reviewed patch',async()=>{
      open.disabled=true;
      try{
       const saved=await privateRequest('/api/hud/workforce/draft/'+encodeURIComponent(entry.id));
       if(saved.human_review!=='passed'||saved.output_sha256!==entry.output_sha256||
          typeof saved.output!=='string'||await digest(saved.output)!==entry.output_sha256)
        throw Error('private_digest_mismatch');
       const proposal=JSON.parse(saved.output);
       if(proposal.version!==1||!proposal.change||typeof proposal.change.path!=='string'||(!ownerActive&&!browserPaths.includes(proposal.change.path)))
        throw Error('not_patch_proposal');
       const panel=make('section','draft');
       panel.append(make('h4','','EXACT REVIEWED PATCH · '+proposal.change.path));
       panel.append(make('pre','',saved.output));
       let armed=false;
       const authorize=actionButton('Authorize draft pull request',async()=>{
        if(!armed){armed=true;authorize.textContent='Confirm draft PR authorization';return;}
        authorize.disabled=true;
        try{
         const out=await privateRequest('/api/hud/owner/github-patch',{method:'POST',
          body:{job_id:entry.id,output_sha256:entry.output_sha256,confirm:'authorize_draft_pr'}});
         if(out.job_id!==entry.id||out.state!=='queued')throw Error('patch_queue_unconfirmed');
         announce('D1 CONFIRMED · reviewed patch queued for a native tick. No pull request has been opened yet.');
         authorize.textContent='Queued';
        }catch{announce('Patch queue not confirmed. Check the private receipt before authorizing again.');}
       },'approve');
       panel.append(authorize);card.append(panel);open.remove();
      }catch{announce('This accepted draft is not a valid reviewed patch proposal, or its exact receipt could not be verified.');open.disabled=false;}
     });
     actions.append(open);card.append(actions);
    }
   }else card.append(receiptDetails(entry));
   (awaiting||technical?jobs:history).append(card);
  }
  // At most the three pending recurring drafts are loaded automatically;
  // manual review remains available for any additional historical job.
  for(const load of evidenceLoads.slice(0,3))void load();
  await Promise.all(pendingLoads.slice(0,3).map(load=>load()));
  if(generation!==refreshGeneration)return;
  message.textContent=pendingCount===1?'1 result needs your decision':pendingCount+' results need your decision';
  if(follow){
   handledJobFragment=requested;
   if(chosen){
    const past=chosen.closest('details');if(past)past.open=true;
    if(chosenLoad)await chosenLoad();
    if(generation===refreshGeneration&&chosen.isConnected){chosen.focus({preventScroll:true});chosen.scrollIntoView({block:'start',behavior:'auto'});}
   }else message.textContent+=' · Requested job is not in the latest available records.';
  }
 }catch(error){
  if(generation!==refreshGeneration)return;
  message.textContent=errorMessage(error);
  pending.textContent='?';reviewed.textContent='?';stop.textContent='?';
  nativeClock.textContent='?';nativeDetail.textContent='Readback unavailable';standing.textContent='?';githubDiscoveryState.textContent='?';githubDiscoveryDetail.textContent='Readback unavailable';
  jobs.textContent='';history.textContent='';guidance.textContent='Could not load the inbox. Try Refresh inbox.';latestWorkforce=null;ownerActive=false;browserActive=false;ownerButtons(null);patchPanel.hidden=true;clearSourcePreview();
 }finally{if(generation===refreshGeneration)refreshButton.disabled=false;}
}
refreshButton.addEventListener('click',()=>refresh());
refresh();
})();

