// Read-only native inspection of an exact recent D1 job. Never guesses elapsed
// progress, claims an inference result, or changes queue/STOP.
const ID=/^[a-z0-9][a-z0-9-]{0,149}$/;
const validAt=(value,now)=>Number.isSafeInteger(value)&&value>0&&value<=now+5000;
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000;
function authorizedAttempt(raw,now){
 const a=raw?.hosted_attempt;
 if(a?.source!=='authorized_hosted_claim'||!['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface','bazaarlink','kilo','requesty','clodfree','orcafree'].includes(a.provider)||
   typeof a.requested_route!=='string'||!a.requested_route.startsWith(a.provider+'/')||!/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(a.requested_route.slice(a.provider.length+1))||
   !validAt(a.authorized_at,now)||!Number.isSafeInteger(a.lease_expires_at)||a.lease_expires_at<=a.authorized_at||a.lease_expires_at-a.authorized_at>120000||
   typeof a.lease_expired!=='boolean')return null;
 return a;
}

export function workforceJobDetails(document,selected,now,validateTimeline){
 if(!selected||!ID.test(selected.id||'')||typeof validateTimeline!=='function')return null;
 const timeline=validateTimeline(document,now);
 if(!timeline||!validAt(timeline.observedAt,now)||now-timeline.observedAt>60000)return null;
 const job=timeline.rows.find(x=>x.id===selected.id&&x.title===selected.title&&x.employee===selected.employee);
 const raw=document.items.find(x=>x.id===job?.id);
 if(!job||!raw)return null;
 const times={};
 for(const [label,key] of [['Queued','created_at'],['Started','started_at'],['Finished','finished_at'],['Reviewed','reviewed_at']])
  if(validAt(raw[key],now))times[label]=raw[key];
 const rateLimited=count(raw.hosted_429_receipts)?raw.hosted_429_receipts:null;
 const reroutes=count(raw.hosted_requeues)?raw.hosted_requeues:null;
 const lastRefusal=validAt(raw.hosted_latest_429_at,now)?raw.hosted_latest_429_at:null;
 const retry=Number.isSafeInteger(raw.rate_retry_not_before)&&raw.rate_retry_not_before>0&&raw.rate_retry_not_before<=now+7*86400000?raw.rate_retry_not_before:null;
 const attempt=authorizedAttempt(raw,now);
 return {job,observedAt:timeline.observedAt,times,rateLimited,reroutes,lastRefusal,retry,...(attempt?{attempt}:{})};
}
// A model's native tool call is not a delivered artifact. Resolve the exact
// existing private sandbox receipt on demand without invoking another model.
export function nativePythonResult(receipt,jobId){
 const m=/^gc-native-python-([a-f0-9]{32})$/.exec(jobId||'');
 if(!m||receipt?.source!=='private_python_artifact'||receipt.job_id!==jobId||receipt.task_id!==m[1]||
  !['csv','html','svg'].includes(receipt.artifact_type)||!['submitted','running','failed','uncertain','complete'].includes(receipt.state))return null;
 if(receipt.state!=='complete')return {state:receipt.state};
 const sha=receipt.artifact_sha256,href='/api/hud/tools/python-file/'+m[1]+'/'+sha;
 if(receipt.inference_used!==true||receipt.cost_usd!==0||!count(receipt.tokens_input)||receipt.tokens_input<1||!count(receipt.tokens_output)||receipt.tokens_output<1||
  !/^[a-f0-9]{64}$/.test(sha||'')||receipt.artifact_url!==href||!Number.isSafeInteger(receipt.artifact_bytes)||receipt.artifact_bytes<1||receipt.artifact_bytes>22000)return {state:'uncertain'};
 return {state:'complete',href,bytes:receipt.artifact_bytes,artifactType:receipt.artifact_type};
}
// Presentation only: the exact title, provider, IDs and immutable receipts
// remain in the private ledger and still gate every open/download action.
export function ownerJobTitle(job){
 const t=typeof job?.title==='string'?job.title:'';
 if(/^wr-/.test(job?.id||''))return 'Internal quality review';
 if(/^Investigate verified GitHub discovery run-\d+$/i.test(t))return 'Engineering maintenance';
 if(['patch','code_review'].includes(job?.kind)){
  // Assignment titles may carry a precise source instruction after a colon.
  // Display only the already-validated plain-English objective, never code.
  const category=t.split(':',1)[0].trim();
  const labels={'Moho 2D animation':'Improve Moho animation timing','Blender animation quality':'Improve Blender animation quality','Video quality':'Improve video quality','Provider utilization':'Improve provider usage','Quality assurance':'Improve production quality','Branding':'Improve ROVOR branding','Business operations':'Improve business operations'};
  const heading=Object.hasOwn(labels,category)?labels[category]:category;
  return /^(?:Fix|Improve|Keep|Prevent|Restore|Make|Open|Show) [A-Za-z ,]{5,103}$/.test(heading.replace(/\b[23]D\b/g,'DD').replace(/([A-Za-z])-(?=[A-Za-z])/g,'$1 '))&&!/[A-Za-z]{24,}|\b(?:traceback|stack trace)\b/i.test(heading)?heading:'Engineering maintenance';
 }
 if(/^Walter: next operational file after /i.test(t))return 'Saved operational worksheet';
 if(/^[a-z][a-z0-9_]*(?:,[a-z][a-z0-9_]*){3,}(?:\s|$)/i.test(t)||/^\s*(?:const|function|import|export)\s+\w+/.test(t))return 'Internal document check';
 if(/^\s*[\[{<]|\b(?:sha256|traceback|stack trace)\b/i.test(t)||/\b[a-f0-9]{32,64}\b/i.test(t)||/\brun-\d{6,}\b/i.test(t))return 'Internal assignment';
 return t.replace(/\s+(?:with rows|columns|fields):.*$/i,'')||'Recorded assignment';
}
export function ownerJobState(label){
 if(typeof label!=='string')return 'Status unavailable';
 if(label.startsWith('Rate limited'))return 'Waiting for free capacity';
 return ({'Historical plan · no decision':'Internal planning','Native tool stage · no owner decision':'File preparation recorded','Result receipt unavailable':'Result not verified','Saved result · not yet confirmed finished':'Draft saved','Skipped · outdated before inference':'No longer needed','Walter requires correction':'Needs correction','Quality check requires correction':'Needs correction','Outcome unknown':'Outcome unconfirmed'})[label]||label;
}
const roleSymbols={
 Walter:'M12 3l8 4v6c0 4-4 7-8 8-4-1-8-4-8-8V7zM8 12l3 3 5-6',
 Mike:'M4 5h16v14H4zM8 9l-3 3 3 3m8-6 3 3-3 3m-3-7-2 10',
 Jane:'M4 5h16v14H4zM10 9l6 3-6 3zM4 8h2m-2 8h2m12-8h2m-2 8h2',
 Jesse:'M4 19l3-6 7-7 4 4-7 7zM14 6l2-2 4 4-2 2M6 17l2 2',
 Gale:'M12 3l8 5v8l-8 5-8-5V8zM12 12l8-4M12 12L4 8m8 4v9',
 Gus:'M5 4h14v16H5zM8 8h8m-8 4h8m-8 4h5',
 Saul:'M4 13l12-5v10L4 15zM16 8l4-3v16l-4-3M7 15l2 5',
 Hank:'M5 5h14v15H5zM9 3h6v4H9zM8 13l3 3 5-6'
};
export function ownerRoleMark(doc,make,icon,name){
 const mark=make(doc,'span','rw-role-avatar');mark.setAttribute('aria-hidden','true');mark.style.borderRadius='10px';
 const glyph=icon(doc,roleSymbols[name]||'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12h8');glyph.style.width=glyph.style.height='19px';mark.append(glyph);return mark;
}
export function ownerJobOrder(a,b){
 const rank=j=>j.category==='active'?0:j.label==='Applied on main'?1:!j.ownerTechnical&&/^(Walter accepted|Walter reviewed|Accepted result)$/.test(j.label)?2:!j.ownerTechnical&&j.saved?3:!j.ownerTechnical?4:5;
 return rank(a)-rank(b)||b.at-a.at;
}
export function mountWorkforceJobInspector({doc,win,root,make,button,linked,readWorkforce,now,validateTimeline,isDestroyed,openResult}){
 const dialog=make(doc,'dialog','rw-job-inspector');dialog.setAttribute('aria-label','Recorded employee assignment');
 const title=make(doc,'h2','','Assignment status'),close=button(doc,'Close',()=>stop(),'rw-button'),header=make(doc,'header','rw-assign-head');header.append(title,close);
 const state=make(doc,'p','rw-source'),rows=make(doc,'div','rw-tool-list'),message=make(doc,'p','rw-source');message.setAttribute('role','status');
 const refresh=button(doc,'Refresh recorded status',()=>void read(),'rw-button'),result=button(doc,'Open result',()=>openCurrent(),'rw-button rw-primary');result.hidden=true;result.dataset.jobInspectorResult='true';
 const desk=linked(doc,'Open complete review desk','/workforce-review.html','rw-button');
 const actions=make(doc,'div','rw-actions');actions.append(refresh,result);dialog.append(header,state,rows,message,actions);root.append(dialog);
 let selected=null,current=null,trigger=null,ctl=null,busy=false,epoch=0;
 const showTime=v=>new Date(v).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'});
 function paint(info){
  rows.replaceChildren();current=info?.job??null;result.hidden=!current||!(current.saved||current.queueCancellable);
  if(!info){state.textContent='Assignment status unconfirmed.';message.textContent='The recent record does not confirm this assignment.';return;}
  state.textContent=info.job.employee+' · '+ownerJobState(info.job.label);
  const fields=Object.entries(info.times).map(([label,at])=>[label,showTime(at)]);
  if(info.attempt)fields.push(['Request status',info.attempt.lease_expired?'Authorization ended · outcome unconfirmed':'Request authorized · waiting for a confirmed response']);
  if(info.rateLimited!==null&&info.rateLimited>0)fields.push(['Free capacity','Provider limit reached']);
  if(info.reroutes!==null&&info.reroutes>0)fields.push(['Recovery','Another eligible free route was tried']);
  if(info.retry!==null)fields.push([info.retry>now()?'Next eligible retry':'Retry window passed',showTime(info.retry)]);
  if(info.job.verifiedHosted)fields.push(['AI usage','Verified at $0']);
  for(const [label,value] of fields){const row=make(doc,'div','rw-tool-row');row.append(make(doc,'strong','',label),make(doc,'span','',value));rows.append(row);}
  result.textContent=info.job.queueCancellable&&!info.job.saved?'Open queue controls':'Open saved result';
  message.textContent=info.job.label==='Outcome unknown'?'Recorded outcome is unconfirmed. The workforce handles internal recovery; no replay or result is assumed.':'Status verified '+showTime(info.observedAt)+'. No new work was started by this check.';
 }
 async function read(){
  if(!selected||!dialog.open||busy||typeof readWorkforce!=='function')return;
  const currentEpoch=++epoch,control=new AbortController();ctl=control;busy=true;refresh.disabled=true;message.textContent='Reading exact recorded assignment…';
  const timer=win.setTimeout(()=>control.abort(),10000);
  try{
   const d=await readWorkforce(control.signal),same=()=>dialog.open&&!isDestroyed()&&epoch===currentEpoch&&ctl===control;
   if(!same())return;
   const info=workforceJobDetails(d,selected,now(),validateTimeline);paint(info);
   const native=/^gc-native-python-([a-f0-9]{32})$/.exec(info?.job.id||'');
   if(!native)return;
   let proof=null;
   try{
    const r=await win.fetch('/api/hud/tools/python/'+native[1],{method:'GET',credentials:'same-origin',cache:'no-store',signal:control.signal});
    if(r.ok)proof=nativePythonResult(await r.json(),info.job.id);
   }catch{} // Keep the exact ledger visible even if its artifact read fails.
   if(!same())return;
   const labels={submitted:'Waiting for the file tool',running:'File tool executing',failed:'File not produced',uncertain:'File outcome not confirmed',complete:'Verified editable '+(proof?.artifactType||'').toUpperCase()+' file'};
   const row=make(doc,'div','rw-tool-row');
   row.append(make(doc,'strong','','Native file'),make(doc,'span','',labels[proof?.state]||'File receipt unavailable'));
   if(proof?.state==='complete')row.append(linked(doc,'Download verified editable file',proof.href,'rw-button rw-primary'));
   rows.append(row);
  }
  catch{if(dialog.open&&epoch===currentEpoch)paint(null);}
  finally{win.clearTimeout(timer);if(ctl===control){ctl=null;busy=false;refresh.disabled=false;}}
 }
 function stop(focus=true){
  epoch++;ctl?.abort();ctl=null;busy=false;refresh.disabled=false;selected=null;current=null;rows.replaceChildren();result.hidden=true;
  const previous=trigger;trigger=null;if(dialog.open)dialog.close();
  if(focus&&previous?.isConnected)previous.focus({preventScroll:true});
 }
 function open(job,from){
  if(dialog.open||!job||!ID.test(job.id||''))return false;
  selected={id:job.id,title:job.title,employee:job.employee};trigger=from;title.textContent=ownerJobTitle(job);
  desk.href='/workforce-review.html#job-'+job.id;state.textContent=job.employee+' · '+ownerJobState(job.label);rows.replaceChildren();message.textContent='Reading current assignment…';result.hidden=true;
  dialog.showModal();void read();return true;
 }
 function openCurrent(){if(!current||!(current.saved||current.queueCancellable))return;const next=current,from=trigger;stop(false);openResult(next,from);}
 dialog.addEventListener('cancel',e=>{e.preventDefault();stop();});
 return {open,clear:()=>stop(false)};
}

export function sourceWriteEvidence(d,now=Date.now()){
 if(d?.state!=='needs_review'||!validAt(d.finished_at,now)||!validAt(d.source_write_at,now)||d.source_write_at<d.finished_at||
   !['queued','running','opened','failed','uncertain'].includes(d.source_write_state)||d.native_source_resolution||d.functional_rejection||d.applied_commit||d.superseded_commit)return null;
 const state=d.source_write_state,pr=state==='opened'&&Number.isSafeInteger(d.source_write_pr)&&d.source_write_pr>0?d.source_write_pr:null;
 if(state==='opened'&&!pr)return null;
 const labels={queued:'Reviewed · waiting for GitHub writer',running:'Writing reviewed change to GitHub',opened:'GitHub draft saved · release pending',failed:'GitHub write failed · not published',uncertain:'GitHub write unconfirmed · not published'};
 const retained=state==='queued'&&d.source_continuation_state==='retained'&&validAt(d.source_continuation_at,now)&&d.source_continuation_at>=d.source_write_at&&/^[a-f0-9]{40}$/.test(d.source_continuation_blob||'');
 return {state,label:retained?'Review retained · waiting for GitHub writer':labels[state],pr};
}
// The caller has independently checked the exact saved output SHA256. These
// references must also match the selected D1 job and finished receipt.
export function savedResultProof(d,selected,now=Date.now()){
 if(!d||!selected||d.id!==selected.id||d.title!==selected.title||d.employee!==selected.employee||d.state!=='needs_review'||
    d.output_sha256!==selected.digest||!/^[a-f0-9]{64}$/.test(d.output_sha256||'')||!validAt(d.finished_at,now))return null;
 const commit=/^[a-f0-9]{40}$/;
 let source=null;
 if(!d.superseded_commit&&typeof d.applied_commit==='string'&&commit.test(d.applied_commit)&&validAt(d.applied_at,now)&&d.applied_at>=d.finished_at)
  source={label:'Open applied source commit',href:'https://github.com/TeamRovor/rovor-video-engine/commit/'+d.applied_commit,note:'The ledger records this exact output as applied on main.'};
 else if(!d.applied_commit&&['independent_header_repair','independent_functional_repair'].includes(d.superseded_reason)&&typeof d.superseded_commit==='string'&&commit.test(d.superseded_commit)&&validAt(d.superseded_at,now)&&d.superseded_at>=d.finished_at)
  source={label:'Open independent fix',href:'https://github.com/TeamRovor/rovor-video-engine/commit/'+d.superseded_commit,note:'Independent fix applied; the model output itself was not applied.'};
 const providers=['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface','bazaarlink','kilo','requesty','clodfree','orcafree'];
 let usage=null;
 if(d.transport==='hosted_omniroute'&&providers.includes(d.provider)&&typeof d.requested_model==='string'&&d.requested_model.startsWith(d.provider+'/')&&/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(d.requested_model)&&count(d.tokens_input)&&count(d.tokens_output)&&d.tokens_input>0&&d.tokens_output>0)
  usage={label:d.requested_model,input:d.tokens_input,output:d.tokens_output};
 const rejected=!d.applied_commit&&!d.superseded_commit&&['unsupported_proposal','unsafe_metadata'].includes(d.functional_rejection)&&validAt(d.functional_rejected_at,now)&&d.functional_rejected_at>=d.finished_at?
  (/^gc-patch-src-[a-f0-9]{40}$/.test(d.functional_corrective_job_id||'')?'Exact source gate rejected this proposal. A single fresh corrective assignment was queued; the original receipt remains unchanged.':'Exact source gate rejected this proposal. No GitHub write or owner approval is available for it.'):null;
 const nativeResolved=!d.applied_commit&&!d.superseded_commit&&['proposal_invalid','review_preflight_failed','review_attempt_failed','independent_review_escalated','protected_ci_failed','closed_unmerged'].includes(d.native_source_resolution)&&validAt(d.native_source_resolved_at,now)&&d.native_source_resolved_at>=d.finished_at?
  'The standing source attempt was not applied. Its original output and any review receipt remain available; the worker can continue to other work.':null;
 const write=sourceWriteEvidence(d,now);
 if(!source&&write?.pr)source={label:'Open GitHub draft',href:'https://github.com/TeamRovor/rovor-video-engine/pull/'+write.pr,note:'The exact reviewed change has a GitHub draft. Production release is not yet confirmed.'};
 return {source,usage,...(rejected||nativeResolved?{rejected:rejected||nativeResolved}:{}),...(write?{write}: {})};
}

// Authoritative workforce state and owner control readback, shared with the native workspace.
const numeric=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9;
function time(value){return new Date(value).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}
export function workforceEvidence(doc,now=Date.now()){
 const a=doc?.admission;
 if(doc?.source!=='existing_cloudflare_hud_gemini_workforce'||doc.mac_required!==false||
    typeof doc.enabled!=='boolean'||a?.source!=='read_only_private_D1'||!Number.isSafeInteger(a.observed_at)||
    Math.abs(now-a.observed_at)>300000||
    ![a.queued_jobs,a.running_or_uncertain,a.pending_reviews].every(numeric))return null;
 // Aggregate in-flight includes both actual running work and unresolved
 // attempts. Classify only when the bounded active rows strictly reconcile
 // to the authoritative D1 count. Otherwise preserve the aggregate.
 const activeRows=Array.isArray(doc.items)&&doc.items.length<=50?doc.items.filter(x=>x&&['running','uncertain'].includes(x.state)):null;
 const knownActive=!!activeRows&&activeRows.length===a.running_or_uncertain&&new Set(activeRows.map(x=>x.id)).size===activeRows.length&&
  activeRows.every(x=>typeof x.id==='string'&&ID.test(x.id)&&typeof x.title==='string'&&x.title.trim()&&x.title.length<=180&&typeof x.employee==='string'&&x.employee.trim()&&x.employee.length<=50&&
   (x.state!=='uncertain'||x.output_sha256==null&&x.actual_model==null&&x.human_review==='not_recorded'));
 const unknownJobs=knownActive?activeRows.filter(x=>x.state==='uncertain').map(x=>({id:x.id,title:x.title,employee:x.employee})):null;
 const activeJobs=knownActive?activeRows.filter(x=>x.state==='running').map(x=>({id:x.id,title:x.title,employee:x.employee})):null;
 const queuedRows=Array.isArray(doc.items)&&doc.items.length<=50?doc.items.filter(x=>x?.state==='queued'):null;
 const knownQueued=!!queuedRows&&queuedRows.length===a.queued_jobs&&new Set(queuedRows.map(x=>x.id)).size===queuedRows.length&&
  queuedRows.every(x=>typeof x.id==='string'&&ID.test(x.id)&&typeof x.title==='string'&&x.title.trim()&&x.title.length<=180&&typeof x.employee==='string'&&x.employee.trim()&&x.employee.length<=50&&x.output_sha256==null);
 const queuedJobs=knownQueued?queuedRows.map(x=>({id:x.id,title:x.title,employee:x.employee})):null;

 const nw=doc.native_writer_budget;
 const nativeWriter=nw?.source==='read_only_native_writer'&&nw.observed_at===a.observed_at&&nw.start_limit===4&&nw.write_limit===3&&
  [nw.starts,nw.writes,nw.queued,nw.pending_opened].every(numeric)&&nw.writes<=nw.starts&&
  (nw.next_at===null||Number.isSafeInteger(nw.next_at)&&nw.next_at>nw.observed_at&&nw.next_at<=nw.observed_at+86400001)&&
  ((nw.starts>=nw.start_limit||nw.writes>=nw.write_limit)===(nw.next_at!==null))?nw:null;
 const h=doc.hosted_presence,r=doc.start_readiness;
 const transport=['hosted_omniroute','direct_gemini'].includes(doc.execution_transport)?doc.execution_transport:null;
 const contactAt=transport==='hosted_omniroute'&&h?.source==='authenticated_private_hosted_policy'&&
  Number.isSafeInteger(h.last_contact_at)&&h.last_contact_at>0&&h.last_contact_at<=now&&h.inference_proven===false?h.last_contact_at:null;
 const contact=transport==='hosted_omniroute'?(contactAt===null?'unknown':
  h.contact_fresh===true&&now-contactAt<=120000?'fresh':'stale'):null;
 const readinessKeys=['prior_owner_pass','stopped','standing_inactive','queue_clear','review_slot_available','attempt_slot_available'];
 const attempts=a.provider_limited===true&&numeric(a.rolling_day_attempts)?{used:a.rolling_day_attempts,providerLimited:true,nextAt:null}:numeric(a.rolling_day_attempts)&&numeric(a.rolling_day_limit)&&a.rolling_day_limit>0&&
  (a.rolling_day_attempts<a.rolling_day_limit?a.earliest_rolling_slot_at===null:Number.isSafeInteger(a.earliest_rolling_slot_at)&&a.earliest_rolling_slot_at>a.observed_at&&a.earliest_rolling_slot_at<=a.observed_at+86400001)
  ?{used:a.rolling_day_attempts,limit:a.rolling_day_limit,nextAt:a.earliest_rolling_slot_at,...(Number.isSafeInteger(a.background_attempt_limit)&&a.background_attempt_limit>0&&a.background_attempt_limit<=a.rolling_day_limit?{backgroundLimit:a.background_attempt_limit,priorityReserve:a.priority_reserve_active===true}:{})}:null;
 if(!attempts?.providerLimited&&attempts?.backgroundLimit&&numeric(a.priority_queued_jobs)&&numeric(a.background_queued_jobs)&&
    a.priority_queued_jobs+a.background_queued_jobs===a.queued_jobs&&
    (a.rolling_day_attempts<attempts.backgroundLimit?a.earliest_background_slot_at===null:Number.isSafeInteger(a.earliest_background_slot_at)&&a.earliest_background_slot_at>a.observed_at&&a.earliest_background_slot_at<=a.observed_at+86400001)){
  attempts.backgroundNextAt=a.earliest_background_slot_at;attempts.priorityQueued=a.priority_queued_jobs;
 }
 const sourceWaiting=numeric(a.source_requests_waiting)&&a.source_requests_waiting<=12&&
  (a.source_requests_waiting===0?a.oldest_source_request_at===null:Number.isSafeInteger(a.oldest_source_request_at)&&a.oldest_source_request_at>0&&a.oldest_source_request_at<=a.observed_at)?a.source_requests_waiting:null;
 const typedWaiting=numeric(a.typed_requests_waiting)&&a.typed_requests_waiting<=20&&
  (a.typed_requests_waiting===0?a.oldest_typed_request_at===null:Number.isSafeInteger(a.oldest_typed_request_at)&&a.oldest_typed_request_at>0&&a.oldest_typed_request_at<=a.observed_at)?a.typed_requests_waiting:null;
 const readiness=r?.source==='read_only_private_D1'&&r.observed_at===a.observed_at&&
  readinessKeys.every(k=>typeof r[k]==='boolean')&&r.stopped===!doc.enabled?r:null;
 const pendingPublications=numeric(a.source_publications_pending)&&a.source_publications_pending<=1000?a.source_publications_pending:null;
 const reviewAgeKnown=[a.pending_reviews_recent,a.pending_reviews_older].every(numeric)&&a.pending_reviews_recent+a.pending_reviews_older===a.pending_reviews;
 return {enabled:doc.enabled,observedAt:a.observed_at,queued:a.queued_jobs,running:a.running_or_uncertain,reviews:a.pending_reviews,reviewsRecent:reviewAgeKnown?a.pending_reviews_recent:null,reviewsOlder:reviewAgeKnown?a.pending_reviews_older:null,
  unknownJobs,activeJobs,queuedJobs,sourceWaiting,typedWaiting,nativeWriter,pendingPublications,publicationEvidence:Object.hasOwn(a,'source_publications_pending')?(pendingPublications===null?'unknown':'verified'):'not_reported',
  reviewLimit:numeric(a.pending_review_limit)&&a.pending_review_limit>0?a.pending_review_limit:null,
  recurring:typeof doc.recurring_execution_authorized==='boolean'?doc.recurring_execution_authorized:null,
  transport,contact,contactAt,readiness,...(attempts?{attempts}:{}),
  discoveries:numeric(a.fresh_unattempted_discoveries)?a.fresh_unattempted_discoveries:null};
}
// The registered companion reports its own process/container resources.
// No estimate of hosting cost, provider quota, or other Railway services.
export function runtimeEvidence(doc,now=Date.now()){
 if(!workforceEvidence(doc,now))return null;
 const r=doc.hosted_runtime,bytes=2**40,n=(v,max,min=0)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 if(doc.execution_transport!=='hosted_omniroute'||!r||r.source!=='registered_railway_worker_process'||r.version!==1||
  !n(r.observed_at,now,1)||now-r.observed_at>180000||!n(r.rss_bytes,bytes)||!n(r.heap_used_bytes,bytes)||!n(r.uptime_seconds,315360000)||
  !((r.cpu_millicores===null&&r.cpu_interval_ms===null)||(n(r.cpu_millicores,64000)&&n(r.cpu_interval_ms,180000,1000)))||
  !((r.cgroup_memory_bytes===null&&r.cgroup_limit_bytes===null)||(n(r.cgroup_memory_bytes,bytes)&&n(r.cgroup_limit_bytes,bytes,1))))return null;
 return {observedAt:r.observed_at,uptime:r.uptime_seconds,rss:r.rss_bytes,heap:r.heap_used_bytes,cpu:r.cpu_millicores,
  interval:r.cpu_interval_ms,container:r.cgroup_memory_bytes,containerLimit:r.cgroup_limit_bytes};
}
// A connected workforce can be between inference and release. The owner
// must see that distinction without claiming that a provider is running.
export function workforceBadgeText(ledger,accessLost=false){
 return ledger?.enabled===false?'STOP active':!ledger||accessLost||ledger.contact!=='fresh'?'Workforce status unknown':
  ledger.running>0?'Workforce working':ledger.queued>0?'Workforce queued':ledger.pendingPublications>0?'Publication pending':
  ledger.sourceWaiting>0||ledger.typedWaiting>0?'Work waiting for pickup':ledger.recurring===true&&ledger.publicationEvidence==='unknown'?'Publication status unknown':'Workforce idle';
}
/** A next action derived from authoritative evidence, not a dispatch toggle. */
export function workforceNext(model){
 if(!model)return {title:'Check workforce',detail:'Private job state is unavailable. No activity is assumed.',action:'Open review desk'};
 if(model.unknownJobs?.length){
  const first=model.unknownJobs[0],more=model.unknownJobs.length-1;
  return {title:'Unknown result blocks new assignments',detail:first.employee+' · '+first.title+(more?' · '+more+' more unknown outcome'+(more===1?'':'s'):'')+'. The provider outcome is unverified; use the recorded recovery controls without replay.',action:'Resolve unknown result',href:'/workforce-review.html#job-'+first.id};
 }
 if(model.running>0){const first=model.activeJobs?.[0];return {title:'Work in flight',detail:first?first.employee+' · '+first.title+(model.activeJobs.length>1?' · '+(model.activeJobs.length-1)+' more active jobs':'')+'. Current job recorded in the private ledger.':'Check the active or uncertain job before making changes.',action:'Inspect job status'};}
 const reviewAction='Review '+model.reviews+' '+(model.reviews===1?'result':'results');
 // Hosted typed work intake does not use the canonical review-slot gate.
 // A stopped workforce still obeys its existing START readiness controls.
 if((!model.enabled||model.transport!=='hosted_omniroute')&&(model.readiness?.review_slot_available===false||
    model.reviewLimit!==null&&model.reviews>=model.reviewLimit))return {
  title:'Review queue full',detail:'The recorded review capacity is full. Review a result before starting or queueing through the reviewed-packet workflow.',action:reviewAction};
 if(!model.enabled){
  if(model.readiness&&['prior_owner_pass','standing_inactive','queue_clear','attempt_slot_available','review_slot_available'].every(k=>model.readiness[k]))
   return {title:'Ready for owner START',detail:'Authorize bounded recurring work here or in the review desk. Provider checks still apply.',action:'Open START / STOP'};
  return {title:'Workforce paused',detail:'STOP is active. Open the review desk to check the remaining start requirements.',action:model.reviews>0?reviewAction:'Open START / STOP'};
 }
 if(model.recurring!==true)return {title:'Recurring work not confirmed',detail:'STOP is off, but a current recurring authorization is not confirmed.',action:'Open START / STOP'};
 if(model.transport==='hosted_omniroute'&&model.contact!=='fresh')return {
  title:'Worker contact not current',detail:'The hosted worker has not reported fresh private policy contact. Do not assume it is executing.',action:'Check workforce'};
 if(model.pendingPublications>0&&model.queued===0)return {title:'Changes awaiting publication',detail:model.pendingPublications+' saved change'+(model.pendingPublications===1?' is':'s are')+' still awaiting publication confirmation. The workforce handles the remaining checks; no owner action is needed.',action:'Open workforce',href:'#workspace=work'};
 if(!model.attempts?.providerLimited&&model.attempts?.used>=model.attempts?.limit)return {title:'Workforce attempt limit reached',detail:'Earliest eligible slot '+time(model.attempts.nextAt)+'. Queued work is preserved; provider checks still apply.',action:model.queued>0?'Inspect queue':'Check workforce'};
 if(model.sourceWaiting>0&&model.queued===0)return {title:'Saved source edits waiting for the worker',detail:model.sourceWaiting+' requested change'+(model.sourceWaiting===1?' is':'s are')+' saved in the private queue. They will be picked up automatically when the source lane is available. No repeated instruction or selector is needed.',action:'Open Ask ROVOR',href:'#workspace=ai'};
 if(model.typedWaiting>0&&model.queued===0)return {title:'Saved assignments waiting for the worker',detail:model.typedWaiting+' written assignment'+(model.typedWaiting===1?' is':'s are')+' privately saved for automatic pickup. No repeated instruction is needed.',action:'Open Ask ROVOR',href:'#workspace=ai'};
 if(model.nativeWriter?.queued>0&&model.queued===0){
  const n=model.nativeWriter,detail=n.queued+' reviewed source change'+(n.queued===1?' is':'s are')+' saved for GitHub.'+
   (n.next_at!==null?' The next available writer slot is '+time(n.next_at)+'.':' Waiting for the independent writer and exact source checks.');
  return {title:'Reviewed source waiting for publication',detail:detail+' No additional instruction is needed.',action:'Inspect recorded work',href:'#workspace=work'};
 }
 if(!model.attempts?.providerLimited&&model.attempts?.priorityReserve&&model.attempts.priorityQueued===0&&Number.isSafeInteger(model.attempts.backgroundNextAt))
  return {title:'Routine work waiting for its next slot',detail:'Background capacity renews '+time(model.attempts.backgroundNextAt)+'. The worker is connected; '+(model.attempts.limit-model.attempts.used)+' attempts remain reserved for explicitly requested work and source repairs, subject to free-route checks.',action:'Open Ask ROVOR',href:'#workspace=ai'};
 if(model.queued>0){const first=model.queuedJobs?.[0];return {title:'Tasks queued',detail:first?first.employee+' · '+first.title+(model.queuedJobs.length>1?' · '+(model.queuedJobs.length-1)+' more queued jobs':'')+'. Waiting for the worker and free-route checks.':'Waiting for the worker and provider admission checks.',action:'Inspect queue'};}
 if(model.recurring===true&&model.publicationEvidence==='unknown')return {title:'Publication status unknown',detail:'No inference assignment is running or queued, but current publication evidence could not be confirmed.',action:'Open workforce',href:'#workspace=work'};
 if(model.reviews>0)return {title:'Results ready for review',detail:'Actual results are available. Walter handles review and uses accepted work to choose the next assignment.',action:reviewAction};
 return {title:'No tasks running',detail:'Workforce authorized, no tasks queued. Walter is responsible for finding the next useful assignment; no owner action is needed.',action:'Open Ask ROVOR',href:'#workspace=ai'};
}
/** Match the authoritative owner endpoint and independent D1 readback. */
// The owner sees real status and finished deliverables, never the internal
// review queue as an instruction. Keep workforceNext's technical readback
// available for the separately scoped developer surface.
export function ownerWorkforceNext(model){
 const n=workforceNext(model),work={href:'#workspace=work',action:'Open workforce'};
 if(!model)return {...n,...work};
 if(model.unknownJobs?.length)return {title:'Execution outcome unconfirmed',detail:'The existing attempt is preserved. No result or retry is assumed; internal recovery is a workforce responsibility.',...work};
 if(n.title==='Review queue full')return {title:'Internal quality checks waiting',detail:'The recorded internal review capacity is full. The workforce must resolve it; no owner code review is requested.',...work};
 // A historical review pile cannot make an authorized, idle workforce
 // look productive. Show the actionable live bottleneck above saved files.
 if(model.enabled&&model.recurring===true&&model.contact==='fresh'&&model.running===0&&model.queued===0&&
   model.pendingPublications===0&&model.sourceWaiting===0&&model.typedWaiting===0&&['Results ready for review','No tasks running'].includes(n.title)){
  if(model.discoveries===0)return {title:'Workforce idle · no ready assignments',detail:'The cloud worker is connected, but no new assignment is ready. Historical results are not current work. The workforce must replenish the queue; you do not need to approve drafts.',...work};
  if(model.discoveries>0)return {title:'Work ready · waiting for pickup',detail:model.discoveries+' verified assignment candidate'+(model.discoveries===1?' is':'s are')+' ready for the existing admission checks. Nothing is running yet.',...work};
 }
 if(n.title==='Results ready for review'&&model.reviewsRecent===0&&model.reviewsOlder>0)return {title:'No current assignment',detail:'No new review is waiting from the past 24 hours. '+model.reviewsOlder+' older result'+(model.reviewsOlder===1?' remains':'s remain')+' awaiting internal decisions; Walter must find the next useful assignment, no owner action is needed.',action:'Open files',href:'#workspace=files'};
 if(n.title==='Results ready for review')return {title:'Results recorded',detail:'Walter handles technical review, corrections and next-work selection. Browse verified deliverables when available.',action:'Open files',href:'#workspace=files'};
 if(n.action==='Open START / STOP'||/^Review [0-9]+ results?$/.test(n.action))return {...n,detail:model.enabled?'Technical decisions stay with the workforce.':'STOP is active. Check the existing authorization status and controls.',...work};
 if(n.title==='Reviewed source waiting for publication')return {title:'Change awaiting publication',detail:'The workforce handles the remaining checks. Live publication has not yet been verified.'+(Number.isSafeInteger(model.nativeWriter?.next_at)?' The next available writer slot is '+time(model.nativeWriter.next_at)+'.':'')+'',...work};
 return {...n,...(n.href?.startsWith('#workspace=')?{}:work)};
}
export function confirmedWorkforceControl(action,saved,check,now=Date.now()){
 if(!workforceEvidence(check,now))return false;
 if(action==='stop')return saved?.enabled===false&&check.enabled===false&&check.recurring_execution_authorized===false;
 return action==='start'&&saved?.enabled===true&&saved.recurring_authorized===true&&check.enabled===true&&
  check.recurring_execution_authorized===true&&Number.isSafeInteger(saved.expires_at)&&saved.expires_at>now&&
  check.standing_plan?.expires_at===saved.expires_at;
}

export function mountChatActions({doc,win,root,make,button,time,readWorkforce,renderLedger,now,navigate,showSystem,openAssignment,active,roles=[]}){
 // Workspace actions never enter the conversation or a provider request.
 const report=make(doc,'dialog','rw-local-report'),reportBody=make(doc,'div','rw-local-data');
 report.setAttribute('aria-label','Workforce report');reportBody.setAttribute('role','status');
 report.append(make(doc,'h2','','Workforce report'),reportBody);
 const reportActions=make(doc,'div','rw-actions');
 reportActions.append(button(doc,'Open Workforce',()=>{report.close();navigate('work');},'rw-button rw-primary'),
  button(doc,'Close',()=>report.close()));report.append(reportActions);root.append(report);
 let reportRead=null;
 report.addEventListener('close',()=>{reportRead?.abort();reportRead=null;reportBody.replaceChildren();});
 async function openReport(){
  if(report.open)return;
  reportBody.textContent='Reading the hosted queue…';report.showModal();
  const ctl=new AbortController();reportRead=ctl;
  const deadline=win.setTimeout(()=>ctl.abort(),10000);
  try{
   const model=workforceEvidence(await readWorkforce(ctl.signal),now());
   if(reportRead!==ctl||!report.open)return;
   if(!model||ctl.signal.aborted)throw Error('unavailable');
   const next=ownerWorkforceNext(model),box=make(doc,'div','rw-ledger');
   renderLedger(box,model);
   reportBody.replaceChildren(make(doc,'strong','',next.title),make(doc,'p','rw-muted',next.detail),box,
    make(doc,'small','rw-source','Private HUD · '+time(model.observedAt)+' · No model call'));
  }catch{if(reportRead===ctl)reportBody.textContent='Could not verify the queue. Open Workforce to check access and retry.';}
  finally{win.clearTimeout(deadline);if(reportRead===ctl)reportRead=null;}
 }
 function chatAction(action,role=''){
  if(!active())return false;
  if(action==='report')void openReport();
  else if(action==='work'){if(role&&!roles.includes(role))return false;openAssignment(role);}
  else if(action==='github-edit'){
   // The owner can give a natural-language outcome, not choose a patch
   // packet or inspect code. The existing Ask ROVOR intake checks authority.
   navigate('ai');
   const input=root.querySelector('#rvc form textarea');
   if(input&&!input.disabled&&!input.value.trim()){
    input.value='Edit GitHub: '+(typeof role==='string'&&role.trim()&&role.length<=500?role:'');
    input.dispatchEvent(new win.Event('input',{bubbles:true}));input.focus({preventScroll:true});
   }
  }
  else if(action==='github'){navigate('system');showSystem('developer');}
  else if(action==='network')navigate('network');
  else if(['projects','files','website','creative','activity'].includes(action))navigate(action);
  else if(action==='workforce')navigate('work');
  else return false;
  return true;
 }
 return {chatAction,destroy:()=>reportRead?.abort()};
}

export function workforceAutonomyText(ledger,next=workforceNext(ledger)){return !ledger?'Current worker state unavailable. No activity is assumed.':!ledger.enabled?'STOP is active. You can draft instructions, but work cannot be queued until dispatch is authorized.':ledger.recurring!==true?'Dispatch is enabled, but current recurring authorization is not confirmed.':ledger.running>0||ledger.queued>0?next.detail:(ledger.sourceWaiting>0||ledger.typedWaiting>0||ledger.pendingPublications>0||ledger.publicationEvidence==='unknown')?next.detail:ledger.contact==='fresh'?'Recurring work is authorized and worker contact is current. No task is recorded in flight; the workforce must select its next objective, not ask you for a job.':'Recurring work is authorized; current worker contact is not confirmed.';}
