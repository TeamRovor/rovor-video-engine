/** Native private operator workspace. No secondary scheduler, inference trigger,
 *  credentials, arbitrary destinations, or simulated status. Existing private
 *  actions and validated authenticated readbacks are injected by the host. */
import {mountAtlas,groupLiveProviderRoutes,measuredHostedLimits,showCount} from './mission-atlas.mjs';
const providerLink=id=>'/usage?view=cloud#provider-'+(id==='cloudflare'?'cloudflare-ai':id);
const numeric=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9;
export function workforceEvidence(doc,now=Date.now()){
 const a=doc?.admission;
 if(doc?.source!=='existing_cloudflare_hud_gemini_workforce'||doc.mac_required!==false||
    typeof doc.enabled!=='boolean'||a?.source!=='read_only_private_D1'||!Number.isSafeInteger(a.observed_at)||
    Math.abs(now-a.observed_at)>300000||
    ![a.queued_jobs,a.running_or_uncertain,a.pending_reviews].every(numeric))return null;
 const h=doc.hosted_presence,r=doc.start_readiness;
 const transport=['hosted_omniroute','direct_gemini'].includes(doc.execution_transport)?doc.execution_transport:null;
 const contactAt=transport==='hosted_omniroute'&&h?.source==='authenticated_private_hosted_policy'&&
  Number.isSafeInteger(h.last_contact_at)&&h.last_contact_at>0&&h.last_contact_at<=now&&h.inference_proven===false?h.last_contact_at:null;
 const contact=transport==='hosted_omniroute'?(contactAt===null?'unknown':
  h.contact_fresh===true&&now-contactAt<=120000?'fresh':'stale'):null;
 const readinessKeys=['prior_owner_pass','stopped','standing_inactive','queue_clear','review_slot_available','attempt_slot_available'];
 const readiness=r?.source==='read_only_private_D1'&&r.observed_at===a.observed_at&&
  readinessKeys.every(k=>typeof r[k]==='boolean')&&r.stopped===!doc.enabled?r:null;
 return {enabled:doc.enabled,observedAt:a.observed_at,queued:a.queued_jobs,running:a.running_or_uncertain,reviews:a.pending_reviews,
  reviewLimit:numeric(a.pending_review_limit)&&a.pending_review_limit>0?a.pending_review_limit:null,
  recurring:typeof doc.recurring_execution_authorized==='boolean'?doc.recurring_execution_authorized:null,
  transport,contact,contactAt,readiness,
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
/** A next action derived from authoritative evidence, not a dispatch toggle. */
export function workforceNext(model){
 if(!model)return {title:'Check workforce',detail:'Private job state is unavailable. No activity is assumed.',action:'Open review desk'};
 if(model.running>0)return {title:'Work in flight',detail:'Check the active or uncertain job before making changes.',action:'Inspect job status'};
 const reviewAction='Review '+model.reviews+' '+(model.reviews===1?'result':'results');
 if(model.readiness?.review_slot_available===false||
    model.reviewLimit!==null&&model.reviews>=model.reviewLimit)return {
  title:'Review queue full',detail:'Review a result to free capacity. No new recurring jobs can be claimed.',action:reviewAction};
 if(!model.enabled){
  if(model.readiness&&['prior_owner_pass','standing_inactive','queue_clear','attempt_slot_available','review_slot_available'].every(k=>model.readiness[k]))
   return {title:'Ready for owner START',detail:'Authorize bounded recurring work here or in the review desk. Provider checks still apply.',action:'Open START / STOP'};
  return {title:'Workforce paused',detail:'STOP is active. Open the review desk to check the remaining start requirements.',action:model.reviews>0?reviewAction:'Open START / STOP'};
 }
 if(model.recurring!==true)return {title:'Recurring work not confirmed',detail:'STOP is off, but a current recurring authorization is not confirmed.',action:'Open START / STOP'};
 if(model.transport==='hosted_omniroute'&&model.contact!=='fresh')return {
  title:'Worker contact not current',detail:'The hosted worker has not reported fresh private policy contact. Do not assume it is executing.',action:'Check workforce'};
 if(model.reviews>0)return {title:'Results ready for review',detail:'Inspect the actual drafts and decide which work is useful.',action:reviewAction};
 if(model.queued>0)return {title:'Tasks queued',detail:'Waiting for the worker and provider admission checks.',action:'Inspect queue'};
 return {title:'No tasks running',detail:'Workforce authorized, no tasks queued. Create a task; free-route checks apply.',action:'Assign task',href:'/workforce-review.html#canonical-assignment'};
}
/** Match the authoritative owner endpoint and independent D1 readback. */
export function confirmedWorkforceControl(action,saved,check,now=Date.now()){
 if(!workforceEvidence(check,now))return false;
 if(action==='stop')return saved?.enabled===false&&check.enabled===false&&check.recurring_execution_authorized===false;
 return action==='start'&&saved?.enabled===true&&saved.recurring_authorized===true&&check.enabled===true&&
  check.recurring_execution_authorized===true&&Number.isSafeInteger(saved.expires_at)&&saved.expires_at>now&&
  check.standing_plan?.expires_at===saved.expires_at;
}
// The same signed-in browser route catalog as Ask ROVOR. A model can be
// selected, not presumed to have remaining quota or a successful inference.
const ADMISSION_PROVIDERS=Object.freeze(['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface']);
export function hostedAdmissionEvidence(doc,now=Date.now()){
 if(doc?.source!=='private_hosted_route_admission'||Object.keys(doc).sort().join(',')!=='catalog_observed_at,mac_required,observed_at,providers,source,stop_open'||doc.mac_required!==false||typeof doc.stop_open!=='boolean'||
  !Number.isSafeInteger(doc.observed_at)||doc.observed_at>now+5000||now-doc.observed_at>120000||
  !Array.isArray(doc.providers)||doc.providers.length!==ADMISSION_PROVIDERS.length)return null;
 const at=doc.catalog_observed_at;
 if(at!==null&&(!Number.isSafeInteger(at)||at>doc.observed_at||doc.observed_at-at>45000))return null;
 const seen=new Set(),rows=[];
 for(const r of doc.providers){
  const n=r?.verified_policy_routes,h=r?.held_routes,q=r?.selectable_routes,retry=r?.cooldown_retry_at,pausedAt=r?.owner_paused_at;
  if(!ADMISSION_PROVIDERS.includes(r?.provider)||Object.keys(r).sort().join(',')!=='cooldown_retry_at,held_routes,last_output_at,output_count_30d,owner_paused_at,provider,selectable_routes,state,verified_policy_routes'||seen.has(r.provider)||!numeric(n)||n>100||!numeric(h)||h>n||
   (at===null?q!==null:!numeric(q)||q>n-h||(pausedAt!==null&&q!==0))||
   (pausedAt!==null&&(!Number.isSafeInteger(pausedAt)||pausedAt<1||pausedAt>doc.observed_at))||
   (h===0?retry!==null:!Number.isSafeInteger(retry)||retry<=doc.observed_at||retry<=now)||
   !numeric(r.output_count_30d)||r.output_count_30d>100000||(r.output_count_30d===0?r.last_output_at!==null:!Number.isSafeInteger(r.last_output_at)||r.last_output_at<doc.observed_at-30*86400000||r.last_output_at>doc.observed_at))return null;
  const expected=!doc.stop_open?'stopped':pausedAt!==null?'owner_paused':n===0?'no_current_free_policy':h===n?'cooldown':
   q>0?'selectable':at===null?'awaiting_live_check':'not_advertised';
  if(r.state!==expected)return null;
  seen.add(r.provider);rows.push({provider:r.provider,policy:n,held:h,selectable:q,state:expected,retry,outputCount:r.output_count_30d,lastOutputAt:r.last_output_at,pausedAt});
 }
 // A live catalog cannot remain advertised after the underlying proof expires.
 if(at!==null&&now-at>45000)return null;
 return {observedAt:doc.observed_at,catalogAt:at,rows,stopOpen:doc.stop_open};
}
export function hostedRouteEvidence(doc,now=Date.now()){
 const route=/^[A-Za-z0-9][A-Za-z0-9._:/+@-]{0,199}$/;
 if(doc?.source!=='registered_private_railway_chat'||doc.transport!=='hosted_omniroute'||doc.mac_required!==false||
  typeof doc.online!=='boolean'||!Array.isArray(doc.models)||doc.models.length>100||
  doc.models.some(m=>typeof m!=='string'||!route.test(m))||new Set(doc.models).size!==doc.models.length)return null;
 if(doc.stopped===true)return !doc.online&&!doc.models.length?{state:'stopped',models:[]}:null;
 if(doc.online!==true||!doc.models.length||!Number.isSafeInteger(doc.last_seen_at)||
  doc.last_seen_at>now+5000||now-doc.last_seen_at>45000)return {state:'unknown',models:[]};
 return {state:'selectable',models:doc.models.slice(),observedAt:doc.last_seen_at};
}
export function engineeringEvidence(state){
 if(state?.mode!=='verified'||!Array.isArray(state.tasks)||typeof state.sha!=='string'||!/^[a-f0-9]{7,64}$/i.test(state.sha))return null;
 const counts={active:0,blocked:0,ready:0,done:0};
 for(const t of state.tasks)if(Object.hasOwn(counts,t?.status))counts[t.status]++;
 return {counts,sha:state.sha.slice(0,8)};
}

// The existing GitHub loader supplies one exact canonical public coordination
// record. No private project, credentials, prompts, or evidence log is copied.
// The roadmap is a dated engineering plan, never execution telemetry.
export function engineeringMission(state,now=Date.now()){
 const m=state?.mission,reg=m?.register,sha=state?.sha;
 const text=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
 if(state?.mode!=='verified'||!(/^[a-f0-9]{40}$/i.test(sha||''))||
  !Number.isSafeInteger(state.updated)||state.updated>now+5000||now-state.updated>600000||
  m?.id!=='hud-hosted-worker-employee-dispatch-20261222'||
  !['ready','active','blocked','done'].includes(m.status)||
  !text(m.title,240)||!text(m.next_action,4000)||!text(m.acceptance,3000)||
  !text(m.updated_at,40)||!Number.isFinite(Date.parse(m.updated_at))||
  !text(reg?.revision,80)||!text(reg?.scope,2000)||!Array.isArray(reg?.roadmap)||
  reg.roadmap.length<1||reg.roadmap.length>8)return null;
 const seen=new Set(),gates=new Set(),roadmap=[];
 for(const g of reg.roadmap){
  if(!text(g?.gate,150)||gates.has(g.gate)||!Array.isArray(g.features)||!g.features.length||g.features.length>40)return null;
  gates.add(g.gate);const features=[];
  for(const f of g.features){
   if(!Array.isArray(f)||f.length!==4||!(/^[a-z0-9-]{1,80}$/.test(f[0]||''))||seen.has(f[0])||
    !text(f[1],1200)||!text(f[2],3000)||!text(f[3],3000)||seen.size>=100)return null;
   seen.add(f[0]);features.push({id:f[0],goal:f[1],recordedState:f[2],acceptance:f[3]});
  }
  roadmap.push({gate:g.gate,features});
 }
 return {id:m.id,title:m.title,status:m.status,updatedAt:m.updated_at,sha,
  source:'https://github.com/TeamRovor/rovor-video-engine/blob/'+sha+'/coordination/tasks.json',
  nextAction:m.next_action,acceptance:m.acceptance,revision:reg.revision,scope:reg.scope,roadmap};
}
export function engineeringHandoff(m){
 if(!m)return '';
 return ['ROVOR / Shared engineering handoff (public repository plan; not live inference evidence)',
  'Source: '+m.source,'Record: '+m.id,'Updated: '+m.updatedAt,'Roadmap: '+m.revision,
  'Objective: '+m.title,'Scope: '+m.scope,'Recorded task status: '+m.status,
  'Next unfinished action: '+m.nextAction,'Acceptance: '+m.acceptance,
  'Before changing anything, read current main and the canonical task; coordinate claims, do not duplicate work. Verify live results independently. Keep the existing STOP, $0 policy and Mac-free architecture.',
  ...m.roadmap.flatMap(g=>['',g.gate,...g.features.map(f=>'- '+f.id+': '+f.goal+'\n  Recorded plan state: '+f.recordedState+'\n  Acceptance: '+f.acceptance)])].join('\n');
}
/** Prepare only the reviewed public task context. This is editable unsent
 *  text in a new conversation, never an inference or a private-project export. */
export function publicMissionPrompt(m){
 if(!m||!(/^[a-f0-9]{40}$/.test(m.sha||''))||m.source!=='https://github.com/TeamRovor/rovor-video-engine/blob/'+m.sha+'/coordination/tasks.json')return null;
 const bounded=(value,n)=>typeof value==='string'?(value.length>n?value.slice(0,n-15)+' [truncated]':value):'';
 const parts=[
  'ROVOR Digital — current shared public engineering mission (not live execution evidence).',
  'Pinned public source: '+m.source+' · roadmap '+bounded(m.revision,80),
  'Objective: '+bounded(m.title,240),
  'Next action: '+bounded(m.nextAction,1000),
  'Acceptance: '+bounded(m.acceptance,700),
  'Constraints: Mac-free cloud runtime, hard $0 AI inference, preserve STOP, exact receipts and scoped owner-approved changes. Never imply an action or provider is working from a catalog or a draft.',
  'Scope of the operating system:'
 ];
 let omitted=0;
 for(const g of m.roadmap||[])for(const f of g.features||[]){
  const line='- '+bounded(f.id,50)+': '+bounded(f.goal,100);
  if(parts.join('\n').length+line.length<=4700)parts.push(line);else omitted++;
 }
 if(omitted)parts.push(omitted+' additional criteria are in the pinned public plan.');
 parts.push('Use this public context to help with my next request. Distinguish proposed work from executed work; do not claim access to private files, provider credentials or production tools. What concrete useful next step can we take?');
 const result=parts.join('\n');return result.length<=5200?result:null;
}
// Only known public tracked files, never arbitrary URL or private workspace data.
export const SOURCE_REVIEW_FILES=Object.freeze([
 ['dashboard/command-center/native-v8-9/hud-mobile.css','Mobile HUD styling'],
 ['dashboard/command-center/native-v8-9/operator-workspace.mjs','Native HUD workspace'],
 ['dashboard/command-center/native-v8-9/hud-chat.js','AI conversation interface'],
 ['integrations/hud-cloud/worker.mjs','Cloudflare control plane'],
 ['coordination/TASK-INTAKE.md','Engineering intake rules']
]);
// A model sees only predefined observations from the public home page or
// two public discovery files. Exclude page title/text, arbitrary URLs,
// receipt/actor identifiers, private reports and all user data.
export function publicWebsitePrompt(kind,value,now=Date.now()){
 const parts=['ROVOR Digital — publicly observable website evidence, not a deployment or indexing claim.'];
 if(kind==='website'){
  const r=value?.source==='rovor_website_receipts'?value.receipt?.result:null;
  const partial=r?.state==='inspected_prefix';
  if(!r||r.source!=='rovor_public_website_tool'||r.tool!=='website.inspect_home'||!['inspected','inspected_prefix'].includes(r.state)||
     !['https://rovordigital.com/','https://www.rovordigital.com/'].includes(r.final_url)||!Number.isSafeInteger(r.observed_at)||r.observed_at<=0||r.observed_at>now+5000||
     !Number.isInteger(r.http_status)||r.http_status<200||r.http_status>=300)return null;
  const digest=partial?r.sample_sha256:r.sha256,bytes=partial?r.sample_bytes:r.bytes;
  if(!/^[a-f0-9]{64}$/.test(digest||'')||!Number.isSafeInteger(bytes)||bytes<1||bytes>1048576)return null;
  parts.push('Public URL: '+r.final_url,'Observed: '+new Date(r.observed_at).toISOString(),'HTTP '+r.http_status+(partial?' · sampled HTML prefix':' · retrieved HTML'),
   'Observed bytes: '+bytes+' · SHA-256 '+digest);
  for(const [key,label] of [['description_tag','Description metadata'],['viewport_tag','Viewport metadata'],['canonical_tag','Canonical metadata']])if(typeof r[key]==='boolean')parts.push(label+': '+(r[key]?'observed':'not observed'));
  const a=r.static_accessibility;
  if(a&&['declared','missing','empty','ambiguous','unobserved'].includes(a.language)&&['restriction_declared','no_restriction_observed','missing','ambiguous','unobserved'].includes(a.viewport_zoom)){
   parts.push('Static HTML language: '+a.language,'Static viewport zoom: '+a.viewport_zoom);
  }
  parts.push('Do not infer visual accessibility, link validity, SEO rank or whole-page contents from a limited/static observation.');
 }else if(kind==='search-discovery'){
  const report=searchDiscoveryEvidence(value,now);
  if(!report?.receipt||report.receipt.observedAt<=0)return null;
  parts.push('Observed: '+new Date(report.receipt.observedAt).toISOString());
  for(const x of report.receipt.files){
   parts.push(x.url+' · '+(x.http_status===null?'no HTTP response':'HTTP '+x.http_status)+' · '+x.state);
   if(x.sha256)parts.push('Observed bytes: '+x.bytes+' · SHA-256 '+x.sha256);
   if(x.state==='observed_robots')parts.push('Wildcard agent: '+x.wildcard_agent+' · root disallow observed: '+x.root_disallow_directive+' · site sitemap declaration: '+x.declares_site_sitemap);
   if(x.state==='observed_sitemap')parts.push('Document: '+x.document_type+' · locations: '+x.location_elements+' · homepage listed: '+(x.homepage_listed===null?'not checked':x.homepage_listed));
  }
  parts.push('No indexing submission, crawling, full robots policy evaluation, or child sitemap inspection was performed.');
 }else return null;
 parts.push('Help me prioritize one concrete public website improvement from these exact observations. If evidence is incomplete, state what source or rendered check is needed. Do not claim any edit, external access, or publication occurred.');
 return parts.join('\n');
}
export function sourceComparison(deployed,current,path,sha){
 const valid=/^[a-f0-9]{40}$/;
 const fingerprint=x=>x&&/^[a-f0-9]{64}$/.test(x.sha256||'')&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&x.bytes<=300000&&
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
// Validated, bounded saved public discovery evidence, not indexing advice or a crawl.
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
 return {receipt:{observedAt:v.observed_at,files:rows},inProgress:data.in_progress};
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
  {id:'assign',name:'Assign repository work',group:'owner',state:ledger?'owner_gate':'unverified',detail:'Prepare a bounded source task for the existing approved workforce.',action:'assign'},
  {id:'review',name:'Approval inbox',group:'owner',state:ledger?'ledger_observed':'unverified',detail:ledger?ledger.reviews+' results awaiting review':'Review actual recorded output when the ledger is reachable.',action:'review'},
  {id:'projects',name:'Projects & engineering',group:'owner',state:'tool_installed',detail:'Private plans, milestones, revision history and linked saved deliverables.',action:'projects'},
  {id:'workforce',name:'Employees & scheduling',group:'management',state:ledger?'ledger_observed':'unverified',detail:ledger?(ledger.enabled?'Dispatch enabled; provider and approval gates apply.':'STOP active. New claims prevented.'):'No current ledger evidence.',action:'workforce'},
  {id:'drive',name:'Private Files',group:'management',state:'tool_installed',detail:'Search saved outputs and open original verified files; external storage is separate.',action:'files'},
  {id:'google',name:'Google / mail / calendar',group:'management',state:'unverified',detail:'Persistent company authorization and scoped tool execution are not verified.',action:null},
  {id:'creative',name:'Creative Studio',group:'management',state:'tool_installed',detail:'Free public-prompt concept images and saved originals; video/audio/3D remain unconnected.',action:'creative'},
  {id:'website',name:'Web Studio',group:'management',state:'tool_installed',detail:'Live read-only website inspection is available. Direct publishing is not verified.',action:'website'},
  {id:'intelligence',name:'Intelligence',group:'developer',state:catalog?(catalog.fresh?'usage_reported':'usage_dated'):'unverified',detail:catalog?catalog.reported+'/9 providers with saved usage reports; not free-route proof.':'Awaiting hosted usage evidence.',action:'network'},
  {id:'gateway',name:'Cloud gateway',group:'developer',state:ledger?.contact==='fresh'?'contact_observed':'unverified',detail:'Private hosted contact is not a successful inference receipt.',action:'gateway'},
  {id:'git',name:'Repository diagnostics',group:'developer',state:source?'source_verified':'unverified',detail:'Inspect verified revision and API capacity.',action:'diagnostics'}
 ];
}
const capabilityLabels={tool_installed:'Open tool',usage_reported:'Report available',usage_dated:'Dated report',owner_gate:'Owner approval required',ledger_observed:'Ledger available',source_verified:'Source verified',contact_observed:'Hosted contact',unverified:'Not verified'};
// Same authenticated D1 snapshot as the workforce count. A bounded ledger
// slice is not an exhaustive job history, and a saved artifact is not a PASS.
const activityId=/^[a-z0-9][a-z0-9-]{0,149}$/;
const activityHash=/^[a-f0-9]{64}$/;
const observedTime=(v,now)=>Number.isSafeInteger(v)&&v>0&&v<=now+5000;
const activityStates=new Set(['queued','running','uncertain','failed','needs_review']);
const exactHostedProviders=new Set(['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface']);
// The hosted usage view joins on the persisted job output digest and actual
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
export function workforceTimeline(doc,now=Date.now()){
 if(!workforceEvidence(doc,now)||!observedTime(doc.admission.observed_at,now)||!Array.isArray(doc.items)||doc.items.length>50)return null;
 const seen=new Set(),rows=[];let hostedCount=0,hostedApplied=0;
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
  const sourceSuperseded=saved&&x.superseded_reason==='independent_header_repair'&&/^[a-f0-9]{40}$/.test(x.superseded_commit||'')&&observedTime(x.superseded_at,now)&&
   observedTime(x.finished_at,now)&&x.superseded_at>=x.finished_at;
  const verifiedHosted=verifiedHostedWorkforceReceipt(x,now);
  if(verifiedHosted){hostedCount++;if(sourceApplied)hostedApplied++;}
  const needsDecision=saved&&!sourceApplied&&!sourceSuperseded&&x.human_review==='not_recorded'&&x.walter_verdict!=='walter_accepted'&&!['queued','running'].includes(x.walter_state);
  const ownerVerdict=saved&&observedTime(x.reviewed_at,now)&&['passed','failed'].includes(x.human_review);
  const unavailable=x.state==='uncertain'||x.error_code==='owner_closed_unknown_result';
  let category='problem',label='Not completed';
  if(unavailable)label=x.state==='uncertain'?'Outcome unknown':'Closed · outcome unknown';
  else if(x.state==='queued'){category='active';label='Queued';}
  else if(x.state==='running'){category='active';label='In progress';}
  else if(sourceApplied){category='result';label='Applied on main';}
  else if(sourceSuperseded){category='result';label='Independent fix · model output not applied';}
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
  rows.push({id:x.id,title:x.title,employee:x.employee,category,label,saved,usage,verifiedHosted,digest:saved?x.output_sha256:null,queueCancellable:x.state==='queued'&&x.owner_queue_cancel_ready===1,
   at:Math.max(x.created_at,x.started_at||0,x.finished_at||0,x.reviewed_at||0)});
 }
 return {observedAt:doc.admission.observed_at,hostedOutputs:{count:hostedCount,applied:hostedApplied,visibleJobs:rows.length},rows:rows.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id))};
}

// Validate only the dedicated authenticated artifact index. File paths are
// derived from exact immutable references, never arbitrary response URLs.
export function artifactPage(data,query,now=Date.now()){
 if(data?.source!=='private_d1_artifact_index'||data.query!==query||!observedTime(data.observed_at,now)||
   now-data.observed_at>120000||!Array.isArray(data.items)||data.items.length>24)return null;
 const seen=new Set(),files=[];
 for(const x of data.items){
  if(!x||typeof x.id!=='string'||!activityId.test(x.id)||seen.has(x.id)||typeof x.output_sha256!=='string'||!activityHash.test(x.output_sha256)||
    typeof x.title!=='string'||!x.title.trim()||x.title.length>180||typeof x.employee!=='string'||!x.employee.trim()||x.employee.length>50||
    !observedTime(x.finished_at,now)||x.finished_at>data.observed_at||!numeric(x.bytes)||x.bytes<1||x.bytes>120000||
    !['not_recorded','passed','failed'].includes(x.human_review))return null;
  seen.add(x.id);
  files.push({id:x.id,title:x.title,employee:x.employee,at:x.finished_at,bytes:x.bytes,digest:x.output_sha256,
   status:x.human_review==='passed'?'Owner accepted':x.human_review==='failed'?'Owner rejected':'Saved draft',
   href:'/api/hud/workforce/artifact/'+x.id+'/'+x.output_sha256});
 }
 const last=files.at(-1),next=data.next;
 if(next!==null&&(!last||files.length!==24||next?.before_at!==last.at||next?.before_id!==last.id))return null;
 return {observedAt:data.observed_at,files,next};
}
// Defined role roster, from the existing reviewed ghost-role-bootstrap and
// native supervisor profile. Roles are not separate live-process claims.
export const workforceRoles=Object.freeze([
 ['Walter','Supervisor'],['Mike','Systems engineering'],['Jane','Video editing'],
 ['Jesse','Moho 2D'],['Gale','Blender 3D'],['Gus','Business operations'],
 ['Saul','Marketing'],['Hank','Quality assurance']
].map(([name,role])=>Object.freeze({name,role})));
export function roleWorkSummary(model,name){
 if(!model)return 'Recent activity unavailable';
 const jobs=model.rows.filter(x=>x.employee===name);
 if(!jobs.length)return 'No recent assignment recorded';
 const active=jobs.filter(x=>x.category==='active').length,review=jobs.filter(x=>x.category==='review').length;
 return active?active+' active or queued':review?review+' awaiting decision':jobs[0].label+' · latest recorded';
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
const dockDefaults=Object.freeze(['ai','work','network']);
const mobileTabLabels=Object.freeze({overview:'Home',ai:'AI',projects:'Projects',work:'Work',files:'Files',activity:'Activity',creative:'Studio',website:'Web',google:'Google',network:'Models',system:'More'});
export function workspaceDockPreference(value){
 const selectable=new Set(navItems.filter(x=>x[0]!=='overview'&&x[0]!=='system').map(x=>x[0]));
 return Array.isArray(value)&&value.length===3&&value.every(x=>selectable.has(x))&&new Set(value).size===3?value.slice():dockDefaults.slice();
}
// Only generic workspace names belong in a link, never a private project,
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
const PROJECT_STAGES={draft:'Draft',active:'Active',quality:'Quality check',review:'Owner review',closed:'Closed by owner'};
const PROJECT_PRIORITIES={high:'High',normal:'Normal',low:'Low'};
const projectId=id=>typeof id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id);
const projectText=(v,max)=>typeof v==='string'&&v.length<=max;
const projectSummary=r=>r&&projectId(r.id)&&Number.isSafeInteger(r.revision)&&r.revision>0&&
 projectText(r.title,120)&&r.title.trim()&&Object.hasOwn(PROJECT_STAGES,r.stage)&&Object.hasOwn(PROJECT_PRIORITIES,r.priority)&&Number.isSafeInteger(r.updated_at)&&r.updated_at>0&&Number.isSafeInteger(r.milestones_total)&&r.milestones_total>=0&&r.milestones_total<=8&&Number.isSafeInteger(r.milestones_done)&&r.milestones_done>=0&&r.milestones_done<=r.milestones_total;
export function projectIndex(data,now=Date.now()){
 if(data?.source!=='private_d1_project_library'||!observedTime(data.observed_at,now)||data.capacity!==100||
 !Array.isArray(data.items)||data.items.length>100||data.items.some(x=>!projectSummary(x)||Object.keys(x).sort().join(',')!=='id,milestones_done,milestones_total,priority,revision,stage,title,updated_at'||x.updated_at>data.observed_at)||
 new Set(data.items.map(x=>x.id)).size!==data.items.length)return null;
 return data;
}
function projectDetails(p){
 return projectSummary(p)&&projectText(p.objective,1200)&&p.objective.trim()&&projectText(p.next_action,400)&&
 Array.isArray(p.milestones)&&p.milestones.length<=8&&p.milestones.every(m=>projectText(m?.title,180)&&m.title.trim()&&typeof m.done==='boolean')&&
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
 if(x.error_code==='owner_cancelled_before_claim')return 'Cancelled by owner';
 return x.state==='failed'?(x.error_code==='chat_rate_limited'?'Provider rate limited':'Not completed'):
 x.state==='uncertain'?'Outcome unknown':x.state==='queued'?'Queued':x.state==='running'?'In progress':
 x.human_review==='passed'?'Owner accepted':x.human_review==='failed'?'Owner rejected':'Awaiting review';
}
const CONCEPT_STATUS={running:'In progress',saved:'Saved',failed:'Failed',uncertain:'Unconfirmed'};
const CONCEPT_ASPECT={square:'Square',landscape:'Landscape',portrait:'Portrait'};
const CONCEPT_EXPORT_FRAMES=Object.freeze({square:[1080,1080],portrait:[1080,1920],landscape:[1920,1080]});
// Fit, never crop: the original picture and its watermark remain visible.
// Output pixels are not newly AI-generated detail.
export function conceptExportGeometry(width,height,frame){
 if(!Number.isSafeInteger(width)||width<32||width>768||!Number.isSafeInteger(height)||height<32||height>768||
    typeof frame!=='string'||!Object.hasOwn(CONCEPT_EXPORT_FRAMES,frame))return null;
 const [outWidth,outHeight]=CONCEPT_EXPORT_FRAMES[frame],scale=Math.min(outWidth/width,outHeight/height);
 const drawWidth=Math.min(outWidth,Math.round(width*scale)),drawHeight=Math.min(outHeight,Math.round(height*scale));
 return {width:outWidth,height:outHeight,drawWidth,drawHeight,x:Math.floor((outWidth-drawWidth)/2),y:Math.floor((outHeight-drawHeight)/2)};
}

// Local media tool: bounded PCM WAV parsing and exact sample-range export.
// No codec service, microphone, network, cloud job, or model is involved.
const MAX_WAV_BYTES=24*1024*1024,MAX_WAV_SECONDS=120;
export function parsePcmWav(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.byteLength<44||bytes.byteLength>MAX_WAV_BYTES)return null;
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),str=(at,n)=>String.fromCharCode(...bytes.subarray(at,at+n));
 if(str(0,4)!=='RIFF'||str(8,4)!=='WAVE'||v.getUint32(4,true)+8!==bytes.byteLength)return null;
 let at=12,fmt=null,data=null,parts=0;
 while(at+8<=bytes.byteLength&&parts++<256){
  const id=str(at,4),size=v.getUint32(at+4,true),start=at+8,end=start+size,next=end+(size&1);
  if(end>bytes.byteLength||next>bytes.byteLength)return null;
  if(id==='fmt '){
   if(fmt||size<16||v.getUint16(start,true)!==1||v.getUint16(start+14,true)!==16)return null;
   const channels=v.getUint16(start+2,true),rate=v.getUint32(start+4,true),align=v.getUint16(start+12,true);
   if(![1,2].includes(channels)||rate<8000||rate>48000||align!==channels*2||v.getUint32(start+8,true)!==rate*align)return null;
   fmt={channels,rate,align};
  }else if(id==='data'){if(data||!size)return null;data={offset:start,length:size};}
  at=next;
 }
 if(at!==bytes.byteLength||!fmt||!data||data.length%fmt.align)return null;
 const frames=data.length/fmt.align;
 if(frames<1||frames>fmt.rate*MAX_WAV_SECONDS)return null;
 return {...fmt,...data,frames,duration:frames/fmt.rate};
}
function wavRange(m,start,end){
 if(!m||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>m.duration+1e-9)return null;
 const first=Math.round(start*m.rate),last=Math.min(m.frames,Math.round(end*m.rate));
 return first<last?{first,last,frames:last-first}:null;
}
export function trimPcmWav(bytes,start,end){
 const m=parsePcmWav(bytes),range=wavRange(m,start,end);if(!range)return null;
 const length=range.frames*m.align,out=new Uint8Array(44+length),v=new DataView(out.buffer);
 const text=(at,str)=>{for(let i=0;i<str.length;i++)out[at+i]=str.charCodeAt(i);};
 text(0,'RIFF');v.setUint32(4,36+length,true);text(8,'WAVE');text(12,'fmt ');v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,m.channels,true);v.setUint32(24,m.rate,true);v.setUint32(28,m.rate*m.align,true);
 v.setUint16(32,m.align,true);v.setUint16(34,16,true);text(36,'data');v.setUint32(40,length,true);
 out.set(bytes.subarray(m.offset+range.first*m.align,m.offset+range.last*m.align),44);return out;
}
function conceptItem(x,now){
 if(!x||!projectId(x.id)||typeof x.prompt!=='string'||x.prompt.length<8||x.prompt.length>480||
  !Object.hasOwn(CONCEPT_ASPECT,x.aspect)||!Object.hasOwn(CONCEPT_STATUS,x.state)||!observedTime(x.started_at,now)||
  (x.finished_at!==null&&(!observedTime(x.finished_at,now)||x.finished_at<x.started_at)))return false;
 if(x.state==='saved')return x.finished_at!==null&&['MISS','HIT'].includes(x.cache)&&Number.isSafeInteger(x.width)&&x.width>=32&&x.width<=768&&Number.isSafeInteger(x.height)&&x.height>=32&&x.height<=768&&Number.isSafeInteger(x.bytes)&&x.bytes>=32&&x.bytes<=512000&&typeof x.sha256==='string'&&/^[a-f0-9]{64}$/.test(x.sha256);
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
const SEARCH_PROVIDERS=new Set(['gemini','groq','nvidia','mistral','cloudflare-ai','openrouter','cohere','sambanova','huggingface']);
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
  employees:x=>projectText(x?.name,50)&&x.name.trim()&&numeric(x.recorded_jobs),
  images:x=>conceptItem(x,now)&&x.state==='saved',
  models:x=>x&&SEARCH_PROVIDERS.has(x.provider)&&typeof x.model==='string'&&/^[A-Za-z0-9@._:/+~-]{1,180}$/.test(x.model)&&['catalog','logged'].includes(x.source)&&data.model_observed_at!==null
 };
 for(const [name,check] of Object.entries(checks)){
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

// The native task picker consumes exactly the same reviewed public packets
// as the existing owner assignment desk. No free-form private prompt and
// no inference when opening/previewing the picker.
export async function canonicalAssignmentEvidence(data,digest){
 if(data?.source!=='pinned_public_owner_assignments'||data.mac_required!==false||data.model_call_started!==false||
  !/^[a-f0-9]{40}$/.test(data.source_commit||'')||typeof data.ready!=='boolean'||!Array.isArray(data.candidates)||data.candidates.length>8)return null;
 const seen=new Set(),items=[];
 for(const x of data.candidates){
  if(!x||typeof x.title!=='string'||!x.title.trim()||x.title.length>200||
   typeof x.employee!=='string'||!x.employee.trim()||x.employee.length>50||typeof x.kind!=='string'||!x.kind||x.kind.length>60||
   typeof x.prompt!=='string'||!x.prompt.trim()||x.prompt.length>4000||x.source_commit!==data.source_commit||
   !/^[a-z0-9][a-z0-9-]{0,149}$/.test(x.task_id||'')||!/^v(?:[2-9]|[1-9][0-9]+)$/.test(x.revision||'')||
   !/^gc-[a-f0-9]{48}$/.test(x.job_id||'')||seen.has(x.job_id)||!/^[a-f0-9]{64}$/.test(x.packet_sha256||'')||
   await digest(JSON.stringify([x.job_id,x.task_id,x.employee,x.kind,x.title,x.prompt,x.source_commit]))!==x.packet_sha256)return null;
  seen.add(x.job_id);items.push({job_id:x.job_id,task_id:x.task_id,employee:x.employee,kind:x.kind,title:x.title,prompt:x.prompt,source_commit:x.source_commit,revision:x.revision,packet_sha256:x.packet_sha256});
 }
 const batchLimit=Object.hasOwn(data,'batch_limit')?data.batch_limit:data.ready?1:0;
 if(!Number.isSafeInteger(batchLimit)||batchLimit<0||batchLimit>3||data.ready!==(batchLimit>0))return null;
 return {ready:data.ready,sourceCommit:data.source_commit,items,batchLimit};
}

// A lost queue acknowledgement is not permission to send the request again.
// Only a fresh durable ledger with the exact immutable assignment identity can
// confirm an existing record. A limited recent list cannot prove absence.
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

export function mountOperatorWorkspace(host,{readHostedUsage,refreshHostedUsage,readWorkforce,readWorkforceOwner,writeWorkforceControl,readWorkforceDraft,saveWorkforceDecision,readCanonicalAssignments,queueCanonicalAssignment,readChatRoutes,requestChatRoutes,readRouteAdmission,changeProviderPause,readFiles,readArtifact,readOwnerDocuments,readOwnerDocument,changeOwnerDocument,readProjects,saveProject,changeProjectAssignment,changeProjectKnowledge,readProjectReports,changeProjectReport,readConcepts,generateConcept,readConceptImage,readSearch,readToolReports,readWebsite,inspectWebsite,readDiscovery,auditDiscovery,openAsk,openNative,getEngineering,refreshEngineering,readDeployedSource,readPublicSource,mountChat,unmountChat,stageChatContext,now=()=>Date.now(),
  intervalMs=60000}={}){
 if(!host?.ownerDocument||![readHostedUsage,readWorkforce,openAsk,openNative,getEngineering].every(fn=>typeof fn==='function'))
  throw Error('workspace requires authenticated host adapters');
 const doc=host.ownerDocument,win=doc.defaultView;
 const root=make(doc,'div','rw');root.dataset.rwView='overview';
 const sidebar=make(doc,'aside','rw-sidebar'),brand=make(doc,'div','rw-brand');
 brand.append(make(doc,'span','rw-mark','R'),make(doc,'div','rw-brand-text','ROVOR DIGITAL'));brand.lastChild.append(make(doc,'small','','Business operating system'));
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
 const toolbar=make(doc,'header','rw-toolbar'),breadcrumb=make(doc,'div','rw-breadcrumb','ROVOR / '),place=make(doc,'strong','','Overview');breadcrumb.append(place);
 const ask=button(doc,'Ask ROVOR',()=>mountChat?navigate('ai'):openAsk(),'rw-ask');ask.prepend(icon(doc,'M12 2 14.5 9.5 22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z'));
 const statusWrap=make(doc,'div','rw-toolbar-status'),status=make(doc,'span','','Usage reports loading');status.setAttribute('role','status');
 const reviewBadge=linked(doc,'Review / STOP','/workforce-review.html','rw-review-mini');statusWrap.append(status,reviewBadge);
 const appFinder=button(doc,'Apps',()=>navigate('system'),'rw-app-finder');appFinder.prepend(icon(doc,'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'));
 const findButton=button(doc,'Find',()=>openSearch(),'rw-find');findButton.setAttribute('aria-label','Find in ROVOR');findButton.prepend(icon(doc,'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 6 6'));findButton.append(make(doc,'kbd','rw-find-shortcut','⌘K'));toolbar.append(breadcrumb,statusWrap,appFinder,findButton,ask);main.append(toolbar);
 const content=make(doc,'div','rw-content');
 const titles={overview:['Command Center',''],
  ai:['Ask ROVOR',''],
  projects:['Projects','Plan the work, track milestones and connect saved deliverables.'],
  files:['Files','Find and retrieve exact saved employee deliverables.'],
  creative:['Creative Studio','Image, audio, video and rendering tools.'],
  website:['Web Studio','Repository changes and website delivery.'],
  google:['Google Workspace','Company mail, documents, calendar and storage.'],
  network:['Connection Center','Manage existing hosted OmniRoute connections, browse model catalogs, and inspect recorded usage.'],
  work:['Workforce','Review actual private job state. Repository claims are separate.'],
  activity:['Activity','Read the source-verified changes and recorded workforce outputs.'],
  system:['System','Manage business integrations and inspect developer resources separately.']};
 const hero=make(doc,'header','rw-heading'),h1=make(doc,'h1','','Command Center'),sub=make(doc,'p','rw-muted',titles.overview[1]);
 hero.append(make(doc,'p','rw-kicker','ROVOR / OWNER WORKSPACE'),h1,sub);content.append(hero);
 let lastGroup='';
 for(const [id,label,path,category] of navItems){
  if(category!==lastGroup){nav.append(make(doc,'p','rw-nav-group',category));lastGroup=category;}
  const b=button(doc,label,()=>navigate(id),'rw-nav-button');b.dataset.nav=id;b.setAttribute('aria-label',label);
  b.replaceChildren(icon(doc,path),make(doc,'span','rw-nav-desktop-label',label),make(doc,'span','rw-nav-mobile-label',mobileTabLabels[id]));nav.append(b);navButtons.set(id,b);
  const view=make(doc,'section','rw-view');view.dataset.viewSection=id;view.hidden=id!=='overview';views.set(id,view);content.append(view);
 }
 main.append(content);root.append(sidebar,main);host.replaceChildren(root);paintDock();
 let controlsOwner=false,ownerSessionKnown=false,ownerAccessConfigured=false,controlBusy=false,controlArmed=false,controlNote='',controlConfirmed=null,controlEpoch=0,controlCtl=null;
 const controlSurfaces=[];
 // Keep common owner actions inside the workspace. The original links remain
 // usable through modified clicks or when the native result reader is unavailable.
 function followInWorkspace(link,action){
  link.addEventListener('click',event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
   if(action()===true)event.preventDefault();
  });return link;
 }
 function openWorkforceInbox(category='review'){
  if(typeof readWorkforceDraft!=='function')return false;
  filter.value=category;navigate('activity');updateTimeline();filter.focus({preventScroll:true});return true;
 }
 function followPriority(){
  const action=workforceNext(latestLedger).action;
  if(/^Review [0-9]+ results?$/.test(action))return openWorkforceInbox('review');
  if(action==='Inspect job status'||action==='Inspect queue')return openWorkforceInbox('active');
  if(action==='Assign task'&&typeof readCanonicalAssignments==='function'&&typeof queueCanonicalAssignment==='function'){openAssignment();return true;}
  return false;
 }
 function addWorkforceControls(){
  const box=make(doc,'div','rw-workforce-controls'),row=make(doc,'div','rw-workforce-action-row');
  const start=button(doc,'Start workforce',()=>void changeWorkforce('start'),'rw-button rw-start-workforce');
  const stop=button(doc,'STOP workforce',()=>void changeWorkforce('stop'),'rw-button rw-stop-workforce');
  const cancel=button(doc,'Cancel',()=>{controlArmed=false;controlNote='';paintControls();});
  const note=make(doc,'small','rw-control-note');note.setAttribute('role','status');
  start.disabled=true;stop.disabled=true;cancel.hidden=true;row.append(start,stop,cancel);box.append(row,note);
  box.hidden=typeof writeWorkforceControl!=='function'||typeof readWorkforceOwner!=='function';
  controlSurfaces.push({box,start,stop,cancel,note});return box;
 }
 function canStartWorkforce(){
  return controlsOwner&&latestLedger?.enabled===false&&Math.abs(now()-latestLedger.observedAt)<=300000&&latestLedger.readiness&&
   ['prior_owner_pass','standing_inactive','queue_clear','attempt_slot_available','review_slot_available'].every(k=>latestLedger.readiness[k]===true);
 }
 function paintControls(){
  ownerAccessLink.hidden=!ownerSessionKnown||!ownerAccessConfigured||controlsOwner;
  const canStart=canStartWorkforce();
  if(!canStart&&controlArmed){controlArmed=false;controlNote='';}
  for(const {start,stop,cancel,note} of controlSurfaces){
   start.hidden=latestLedger?.enabled===true;start.disabled=controlBusy||!canStart;
   stop.hidden=latestLedger?.enabled===false;stop.disabled=controlBusy||!controlsOwner||latestLedger?.enabled!==true;
   start.textContent=controlArmed?'Confirm seven-day authorization':'Start workforce';cancel.hidden=!controlArmed;cancel.disabled=controlBusy;
   note.textContent=controlNote||(controlsOwner?
    latestLedger?.enabled===true?'STOP prevents new claims; requests already submitted may finish.':
    canStart?'Ready to authorize a seven-day bounded work window.':
    'Start requires verified readiness. Open the review desk for details.':
    'Existing owner access is required to change dispatch.');
  }
 }
 async function changeWorkforce(action){
  if(controlBusy||!controlsOwner||typeof writeWorkforceControl!=='function')return;
  if(action==='start'){
   if(!canStartWorkforce())return;
   if(!controlArmed){controlArmed=true;controlNote='Authorize bounded public-source work for seven days? Free-route checks still apply.';paintControls();return;}
  }else if(action!=='stop'||latestLedger?.enabled!==true)return;
  controlBusy=true;controlArmed=false;controlConfirmed=null;controlEpoch++;controlNote='Saving private control…';paintControls();
  controlCtl=new AbortController();const signal=controlCtl.signal,timer=win.setTimeout(()=>controlCtl?.abort(),12000);
  try{
   const saved=await writeWorkforceControl(action==='start'?{action,confirm:'authorize_7_day_discovery'}:{action},signal);
   const check=await readWorkforce(signal);
   if(destroyed)return;
   if(!confirmedWorkforceControl(action,saved,check,now()))throw Error('readback_mismatch');
   controlConfirmed=action==='start';controlNote=action==='stop'?'STOP confirmed · no new job claims.':'Authorized through '+time(saved.expires_at)+' · route and task checks apply.';
   updateLedger(workforceEvidence(check,now()));renderRuntime(runtimeEvidence(check,now()));updateTimeline(workforceTimeline(check,now()));
  }catch(error){
   if(!destroyed){if(error?.message==='owner_access_required')controlsOwner=false;
    controlNote='Control not confirmed. Refresh current state before trying again.';updateLedger(null);}
  }finally{win.clearTimeout(timer);controlCtl=null;controlBusy=false;if(!destroyed){paintControls();void refresh();}}
 }
 const overview=views.get('overview');
 const command=group(doc,'QUICK ACTIONS','Run your business','');
 command.classList.add('rw-command');const askMain=button(doc,'Ask ROVOR',()=>mountChat?navigate('ai'):openAsk(),'rw-button rw-primary');
 const commandActions=make(doc,'div','rw-actions');const quickItems=[
  [askMain,'M12 2 14.5 9.5 22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z','Open model conversations'],
  [button(doc,'Assign a task',()=>openAssignment()),'M12 4v16M4 12h16','Choose an employee task'],
  [followInWorkspace(linked(doc,'Review output','/workforce-review.html'),()=>openWorkforceInbox()),'M4 7h16v13H4zM8 7V4h8v3M9 12l2 2 4-4','Inspect and approve results'],
  [button(doc,'AI providers',()=>navigate('network')),'M12 5v14M5 12h14M8 8l8 8M16 8l-8 8','Browse models and usage'],
  mountChat?[button(doc,'Edit HUD',()=>openHudEditor()),'M4 17v3h3L20 7l-3-3L4 17zM14 7l3 3','Request a live design change']:
   [button(doc,'Files',()=>navigate('files')),'M3 5h7l2 3h9v12H3z','Find saved deliverables']
 ];
 for(const [action,path,label] of quickItems){action.classList.add('rw-quick');const name=make(doc,'strong','',action.textContent);action.replaceChildren(icon(doc,path),name,make(doc,'small','',label));commandActions.append(action);}
 command.append(commandActions);
 const attention=group(doc,'WORKFORCE / NEXT ACTION','Checking workforce');attention.classList.add('rw-attention');
 const overviewTitle=attention.querySelector('h2'),overviewDetail=make(doc,'p','rw-muted'),overviewLedger=make(doc,'div','rw-ledger');
 const overviewReview=followInWorkspace(linked(doc,'Open review desk →','/workforce-review.html','rw-button rw-primary'),followPriority);
 const actionPanel=make(doc,'div','rw-priority'),head=make(doc,'div','rw-priority-copy');
 const statusPill=make(doc,'span','rw-priority-status','Checking status');statusPill.setAttribute('role','status');
 head.append(attention.querySelector('.rw-kicker'),statusPill,overviewTitle,overviewDetail,overviewReview,linked(doc,'Prepare repository task →','/workforce-review.html#first-pr','rw-button rw-alternative'));
 head.append(addWorkforceControls());actionPanel.append(head,overviewLedger);attention.append(actionPanel);
 const mission=make(doc,'div','rw-mission');mission.append(attention,command);overview.append(mission);
 const readout=make(doc,'section','rw-readout');readout.setAttribute('aria-label','At a glance');
 const readContact=metric(doc,'Cloud worker'),readAI=metric(doc,'Account limits verified'),readSuccess=metric(doc,'Hosted employee outputs');
 const readContactSub=make(doc,'small','rw-readout-note','Awaiting private contact'),readAISub=make(doc,'small','rw-readout-note','Only measured allowances'),readSuccessSub=make(doc,'small','rw-readout-note','Waiting for workforce ledger');
 readContact.root.append(readContactSub);readAI.root.append(readAISub);readSuccess.root.append(readSuccessSub);
 readout.append(readContact.root,readAI.root,readSuccess.root);overview.insertBefore(readout,mission);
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
 allowanceRows=make(doc,'div','rw-measured-list'),allowanceMeta=make(doc,'p','rw-source','No current hosted allowance.'),
 accountSource=linked(doc,'OpenRouter account reading','https://rovor-private-hud.mm98z652cq.chatgpt.site','rw-button');
 let measuredSignature=null;
 accountSource.rel='noreferrer';allowancePanel.append(allowanceRows,allowanceMeta,accountSource,make(doc,'small','rw-source','The separate private account report is not proof of hosted route access.'));
 network.append(allowancePanel);
 const atlasLayout=make(doc,'div','rw-atlas-layout'),atlasRoot=make(doc,'section','rw-card rw-atlas'),inspector=make(doc,'aside','rw-card rw-inspector');
 const networkSummary=make(doc,'div','rw-net-summary'),networkCalls=metric(doc,'Logged calls'),networkSuccess=metric(doc,'Logged successes'),networkCoverage=metric(doc,'Reported providers');
 networkSummary.append(networkCalls.root,networkSuccess.root,networkCoverage.root);
 const atlas=mountAtlas(atlasRoot,{inspector,hostedOnly:true,onSelect(){if(win?.matchMedia('(max-width:620px)').matches)inspector.scrollIntoView({block:'start'});},
  onInspect(id){win.location.assign(providerLink(id));},onUseModel(model){if(routeView?.state==='selectable'&&now()-routeView.observedAt<=45000&&routeView.models.includes(model))navigate('ai',model);},now});
 const connectionHub=group(doc,'HOSTED OMNIROUTE','Manage your AI providers','One cloud gateway. Your provider credentials stay in OmniRoute; ROVOR never needs a duplicate key form. A catalog listing does not prove available free inference.');
 const connectionMeta=make(doc,'p','rw-source');connectionMeta.hidden=true;connectionMeta.setAttribute('role','status');connectionHub.append(connectionMeta);
 const hubActions=make(doc,'div','rw-actions'),usageRefreshStatus=make(doc,'p','rw-source');usageRefreshStatus.setAttribute('role','status');usageRefreshStatus.hidden=true;
 const refreshProviderButton=button(doc,'Refresh provider readings',()=>void refreshProviderReadings(),'rw-button');
 const ownerAccessLink=linked(doc,'Use existing owner access','/login#workspace=network','rw-button');ownerAccessLink.hidden=true;
 hubActions.append(linked(doc,'Manage connections','/api/hud/owner/omniroute','rw-button rw-primary'),button(doc,'Open AI conversations',()=>mountChat?navigate('ai'):openAsk()),
  typeof refreshHostedUsage==='function'?refreshProviderButton:linked(doc,'Refresh cloud readings','/usage?view=cloud'));connectionHub.append(hubActions,usageRefreshStatus,ownerAccessLink);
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
   // A simultaneous automatic read may be newer; never overwrite it with
   // a dated acknowledgement. The actual report timestamp must confirm.
   if(report?.source!=='hosted_omniroute_saved_usage'||!Number.isSafeInteger(report.observed_at)||report.observed_at<r.observed_at||report.observed_at>now()+60000)throw Error('hosted_reading_unconfirmed');
   const rendered=updateUsage(report);
   if(rendered?.observedAt!==report.observed_at)throw Error('hosted_reading_unconfirmed');
   usageRefreshStatus.textContent=(r.state==='reused'&&report.observed_at===r.observed_at?'Recent reading reused':'Provider readings updated')+' · '+time(report.observed_at)+'. No inference.';
  }catch(e){if(!destroyed&&usageRefreshCtl===ctl&&current==='network')usageRefreshStatus.textContent=e?.message==='owner_access_required'?'Existing owner access is required to refresh. Saved readings remain available.':'Could not confirm a fresh reading. Saved readings remain available.';}
  finally{win.clearTimeout(deadline);if(usageRefreshCtl===ctl){usageRefreshCtl=null;refreshProviderButton.disabled=false;usageEpoch++;}}
 }

 const routeStatus=make(doc,'p','rw-source','Open Ask ROVOR to check currently selectable models.');
 routeStatus.setAttribute('role','status');
 const routeRows=make(doc,'div','rw-actions'),routeCheck=button(doc,'Check live models',()=>void loadLiveRoutes(true),'rw-button');
 const admissionDetails=make(doc,'details','rw-connection-admission'),admissionSummary=make(doc,'summary','','Provider availability'),admissionRows=make(doc,'div','rw-tool-list'),admissionMeta=make(doc,'p','rw-source');
 const providerPauseStatus=make(doc,'p','rw-source');providerPauseStatus.setAttribute('role','status');providerPauseStatus.hidden=true;
 admissionDetails.append(admissionSummary,admissionMeta,providerPauseStatus,admissionRows);admissionMeta.setAttribute('role','status');
 let admissionCtl=null,admissionTimer=null,admissionView=null,providerPauseArmed=null,providerPauseCtl=null;

 
 function clearAdmission(){
  admissionCtl?.abort();admissionCtl=null;win.clearTimeout(admissionTimer);admissionTimer=null;admissionRows.replaceChildren();admissionSummary.textContent='Provider availability';admissionMeta.textContent='';admissionView=null;providerPauseArmed=null;providerPauseStatus.hidden=true;
 }
 const providerNames={'gemini':'Gemini','groq':'Groq','openrouter':'OpenRouter','cloudflare-ai':'Cloudflare AI','nvidia':'NVIDIA','mistral':'Mistral','cohere':'Cohere','sambanova':'SambaNova','huggingface':'Hugging Face'};
 function paintAdmission(model){
  win.clearTimeout(admissionTimer);admissionTimer=null;
  admissionView=model;admissionRows.replaceChildren();admissionSummary.textContent=!model?'Provider availability · not verified':!model.stopOpen?'Provider availability · paused':model.catalogAt===null?'Provider availability · live check pending':'Provider availability · '+model.rows.filter(r=>r.state==='selectable').length+' selectable now';
  if(!model){admissionMeta.textContent='Current route eligibility unavailable. Connection inventory is separate.';return;}
  admissionMeta.textContent='Read '+time(model.observedAt)+' · current registered free-route policy and cooldowns, not remaining quota.';
  const labels={stopped:'Paused by STOP',owner_paused:'Paused by you',no_current_free_policy:'No current verified $0 route',cooldown:'Temporarily on cooldown',
   selectable:'Selectable hosted route',awaiting_live_check:'Waiting for a fresh gateway check',not_advertised:'Approved route not currently advertised'};
  for(const r of model.rows){
   const row=make(doc,'div','rw-tool-row'),detail=labels[r.state]+(r.pausedAt!==null&&r.state==='stopped'?' · Individually paused':'')+(r.state==='selectable'?' · '+r.selectable+' model'+(r.selectable===1?'':'s'):'')+
    (r.retry!==null?' · cooldown until '+time(r.retry):'');
   row.append(make(doc,'strong','',providerNames[r.provider]),make(doc,'span','',detail));
   if(r.outputCount>0)row.append(make(doc,'small','rw-provider-output',r.outputCount+' verified $0 employee '+(r.outputCount===1?'output':'outputs')+' in 30d · Last '+time(r.lastOutputAt)));
   if(typeof changeProviderPause==='function'&&controlsOwner){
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
    if(armed)actions.append(button(doc,'Cancel',()=>{providerPauseArmed=null;providerPauseStatus.hidden=true;paintAdmission(admissionView);},'rw-button'));
    row.append(actions);
   }
   row.dataset.providerState=r.state;admissionRows.append(row);
  }
  const next=[model.catalogAt===null?null:model.catalogAt+45001,...model.rows.map(r=>r.retry)].filter(t=>Number.isSafeInteger(t)&&t>now()).sort((a,b)=>a-b)[0];
  if(next)admissionTimer=win.setTimeout(()=>{if(current==='network')void loadAdmission();},Math.max(100,next-now()));
 }
 async function confirmProviderPause(r){
  if(providerPauseCtl||!controlsOwner||providerPauseArmed?.provider!==r.provider||providerPauseArmed.pausedAt!==r.pausedAt||current!=='network')return;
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
  }catch(e){if(!destroyed&&current==='network'&&providerPauseCtl===ctl){providerPauseStatus.hidden=false;providerPauseStatus.textContent=e?.message==='provider_busy_or_state_changed'?'Provider is busy or changed elsewhere. No pause is confirmed; refresh first.':e?.message==='owner_access_required'?'Existing owner access is required.':'Provider control could not be confirmed. Refresh before retrying.';}}
  finally{win.clearTimeout(timer);if(providerPauseCtl===ctl){providerPauseCtl=null;if(!destroyed&&current==='network'){paintAdmission(admissionView);void loadAdmission(true);}}}
 }
 async function loadAdmission(force=false){
  if(destroyed||current!=='network'||typeof readRouteAdmission!=='function'||providerPauseCtl||admissionCtl&&!force)return;
  if(force)admissionCtl?.abort();
  const ctl=new AbortController();admissionCtl=ctl;const timer=win.setTimeout(()=>ctl.abort(),10000);
  try{const value=await readRouteAdmission(ctl.signal);if(!destroyed&&current==='network'&&admissionCtl===ctl)paintAdmission(hostedAdmissionEvidence(value,now()));}
  catch{if(!destroyed&&current==='network'&&admissionCtl===ctl)paintAdmission(null);}
  finally{win.clearTimeout(timer);if(admissionCtl===ctl)admissionCtl=null;}
 }

 let routeCtl=null,routeTimer=null,routeDeadline=null,routeView=null;routeRows.hidden=true;
 if(typeof readChatRoutes==='function'&&typeof requestChatRoutes==='function'){
  connectionHub.append(routeStatus,routeRows,routeCheck);
 }
 if(typeof readRouteAdmission==='function')connectionHub.append(admissionDetails);
 function clearLiveRoutes(){
  routeCtl?.abort();routeCtl=null;win.clearTimeout(routeTimer);win.clearTimeout(routeDeadline);routeTimer=null;routeDeadline=null;routeView=null;routeRows.replaceChildren();routeRows.hidden=true;routeCheck.disabled=false;atlas.setLiveRoutes(null);
 }
 function paintLiveRoutes(result){
  routeView=result;routeRows.replaceChildren();routeRows.hidden=true;win.clearTimeout(routeTimer);atlas.setLiveRoutes(result);
  if(result?.state==='stopped'){routeStatus.textContent='STOP is active. No models can be selected.';return;}
  if(result?.state!=='selectable'){routeStatus.textContent='No current route list. Check live models to wake the cloud gateway.';return;}
  const groups=groupLiveProviderRoutes(result,now());
  routeStatus.textContent=result.models.length+' selectable '+(result.models.length===1?'model':'models')+(groups?' across '+groups.providers+' provider'+(groups.providers===1?'':'s'):'')+' · checked '+time(result.observedAt)+' · quota not confirmed';
  routeRows.hidden=false;
  for(const model of result.models.slice(0,12))routeRows.append(button(doc,model,()=>{
   if(routeView!==result||now()-result.observedAt>45000){paintLiveRoutes(null);return;}
   navigate('ai',model);
  },'rw-button rw-live-route'));
  if(result.models.length>12)routeRows.append(button(doc,'Browse all selectable models',()=>navigate('ai'),'rw-button'));
  routeTimer=win.setTimeout(()=>{if(routeView===result)paintLiveRoutes(null);},Math.max(1,45001-(now()-result.observedAt)));
 }
 async function loadLiveRoutes(explicit=false){
  if(typeof readChatRoutes!=='function'||typeof requestChatRoutes!=='function')return;
  clearLiveRoutes();const ctl=new AbortController();routeCtl=ctl;routeCheck.disabled=true;
  const currentCheck=()=>!ctl.signal.aborted&&routeCtl===ctl&&current==='network'&&!destroyed;
  const setDeadline=ms=>{win.clearTimeout(routeDeadline);routeDeadline=win.setTimeout(()=>{if(routeCtl===ctl){ctl.abort();paintLiveRoutes(null);routeCheck.disabled=false;}},ms);};
  setDeadline(explicit?55000:8000);
  routeStatus.textContent=explicit?'Checking live models…':'Reading last cloud route check…';
  try{
   if(!explicit){
    // An owner opening Connection Center should see the current selectable
    // models, not have to initiate a second action when idle made the saved
    // catalogue stale. A fresh read remains passive and STOP never wakes work.
    let saved=null;try{saved=hostedRouteEvidence(await readChatRoutes(ctl.signal),now());}catch{}
    if(!currentCheck())return;
    if(saved?.state==='selectable'||saved?.state==='stopped'){
     paintLiveRoutes(saved);void loadAdmission(false);return;
    }
    if(latestLedger?.enabled===false){paintLiveRoutes({state:'stopped',models:[]});void loadAdmission(false);return;}
    routeStatus.textContent='Checking live models…';setDeadline(55000);
   }
   // One existing model-readiness request only, on explicit refresh or entry
   // with no usable fresh catalogue. No inference, queued work or repeat wake.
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
  }catch{if(currentCheck())paintLiveRoutes(null);}
  finally{if(routeCtl===ctl){win.clearTimeout(routeDeadline);routeDeadline=null;routeCtl=null;routeCheck.disabled=false;}}
 }
 // Primary action first; measured usage and the full saved catalog follow.
 network.insertBefore(connectionHub,allowancePanel);
 const modes=make(doc,'div','rw-atlas-modes');modes.setAttribute('role','group');modes.setAttribute('aria-label','Provider view');
 const modeMap=button(doc,'Network',()=>setMode('map'),'rw-mode'),modeList=button(doc,'List',()=>setMode('list'),'rw-mode');
 modes.append(modeMap,modeList);function setMode(mode){atlasRoot.dataset.mode=mode;modeMap.setAttribute('aria-pressed',String(mode==='map'));modeList.setAttribute('aria-pressed',String(mode==='list'));}
 setMode('list');atlasRoot.prepend(modes);
 atlasLayout.append(atlasRoot,inspector);const directory=make(doc,'details','rw-connection-directory'),directorySummary=make(doc,'summary','','Connections & model catalog · 9 planned');directory.append(directorySummary,networkSummary,atlasLayout);network.append(directory);const networkActions=make(doc,'div','rw-actions');networkActions.append(linked(doc,'Full hosted usage & refresh →','/usage?view=cloud'),button(doc,'Search hosted model catalog →',()=>atlas.openModels()),linked(doc,'Manage hosted OmniRoute →','/api/hud/owner/omniroute'),button(doc,'Additional model reports',()=>openNative('workload')),button(doc,'Ask a model →',()=>mountChat?navigate('ai'):openAsk(),'rw-button rw-primary'));directory.append(networkActions,usageCard);
 const ai=views.get('ai'),aiShell=make(doc,'div','rw-ai-shell'),aiMount=make(doc,'div','rw-ai-mount');
 const aiResources=make(doc,'div','rw-ai-resources');
 aiResources.append(button(doc,'Assign employee jobs',()=>openAssignment()),button(doc,'Projects & shared plan',()=>navigate('projects')),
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

 // The existing private chat controller remains authoritative. Reuse its live
 // controls (not clones), move secondary actions out of the main conversation,
 // and restore their original positions before returning to the classic drawer.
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
  relabel(menu,'Chats');attr(menu,'aria-label','Conversation history');attr(menu,'title','Open conversation history');
  attr(sidebar,'id','rw-chat-history');attr(menu,'aria-controls','rw-chat-history');
  const historyHeading=make(doc,'div','rw-chat-history-head');
  historyHeading.append(make(doc,'strong','','Conversations'),button(doc,'Done',()=>{panel.dataset.sideOpen='false';},'rw-chat-history-done'));
  sidebar.prepend(historyHeading);restores.push(()=>historyHeading.remove());
  move(clear,sidebar,q('.rvc-export')?.nextSibling||null);
  relabel(summary,'Tools & saved ideas');
  const safetyCopy=make(doc,'p','rw-chat-safety',context.textContent);
  advanced.append(safetyCopy);restores.push(()=>safetyCopy.remove());
  relabel(context,'Send shares this conversation with the selected model via Railway. No files are attached. Save idea stays private.');
  const defaultFeedback=feedback.textContent;
  if(defaultFeedback.startsWith('Ideas are private and need owner approval')){
   advanced.append(make(doc,'p','rw-chat-safety rw-chat-inbox-note',defaultFeedback));
   feedback.textContent='';
   restores.push(()=>{if(!feedback.textContent)feedback.textContent=defaultFeedback;advanced.querySelector('.rw-chat-inbox-note')?.remove();});
  }
  // An exact single source cannot be switched. Keep its actual value
  // discoverable in Tools, without occupying the model selection bar.
  if(source.options.length===1){
   const sourceLabel=make(doc,'label','rw-chat-source-label','Inference source');
   sourceLabel.htmlFor=source.id;advanced.append(sourceLabel);restores.push(()=>sourceLabel.remove());
   move(source,sourceLabel);
  }
  const provider=q('.rvc-provider-inspect');if(provider){provider.open=false;move(provider,advanced);}
  const reviewLink=q('.rvc-review-link');move(reviewLink,advanced);
  if(reviewLink){const inWorkspace=event=>{
   if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
   if(openWorkforceInbox())event.preventDefault();
  };reviewLink.addEventListener('click',inWorkspace);restores.push(()=>reviewLink.removeEventListener('click',inWorkspace));}
  move(q('.rvc-routing-note'),advanced);move(aiResources,advanced);
  advanced.open=false;
  panel.dataset.sideOpen='false';
  const oldInert=sidebar.inert;
  const syncHistory=()=>{
   const opened=panel.dataset.sideOpen==='true',wasOpen=menu.getAttribute('aria-expanded')==='true',focusedInside=sidebar.contains(doc.activeElement);
   sidebar.inert=!opened;menu.setAttribute('aria-expanded',String(opened));
   if(opened&&!wasOpen)historyHeading.querySelector('button')?.focus({preventScroll:true});
   if(!opened&&wasOpen&&focusedInside)menu.focus({preventScroll:true});
  };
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
  // The existing authenticated editor owns preview, consent, STOP and task submission.
  // Opening it from Overview never creates a job or invokes a model.
  const edit=aiMount.querySelector('#rvc .rvc-edit-hud');
  if(edit&&!edit.hidden&&!edit.disabled)edit.click();
 }
 const projects=views.get('projects'),projectStart=group(doc,'EXECUTION','Assign work','Choose a reviewed public task and queue it directly through your cloud workforce.');
 projectStart.append(button(doc,'Assign an employee',()=>openAssignment(),'rw-button rw-primary'),linked(doc,'Advanced source task','/workforce-review.html#first-pr'),button(doc,'Open task queue',()=>openNative('tasks')),linked(doc,'Review actual output','/workforce-review.html'));
 const projectLibrary=group(doc,'PRIVATE WORKSPACE','Project library','Your plans are saved in the cloud, available on the phone or desktop. Status and milestones are your own decisions.');
 const projectStatus=make(doc,'p','rw-source','Open Projects to load saved plans.');projectStatus.setAttribute('role','status');
 const projectActions=make(doc,'div','rw-actions'),projectRows=make(doc,'div','rw-project-rows'),projectEdit=make(doc,'section','rw-project-editor');
 const projectEditorTitle=make(doc,'h3','','Project brief'),projectForm=make(doc,'form','rw-project-form');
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
 const milestonesBox=make(doc,'div','rw-project-milestones'),milestonesList=make(doc,'div','rw-project-milestone-list'),milestoneAdd=button(doc,'Add milestone',()=>{addMilestone('',false);projectDirty=true;});
 milestonesBox.append(make(doc,'h3','','Milestones'),milestonesList,milestoneAdd);
 let projectCurrent=null,projectDirty=false,projectBusy=false,projectRead=null,projectArtifactRead=null,projectRequest=null;
 function addMilestone(title,done){
  if(milestonesList.children.length>=8)return;
  const row=make(doc,'div','rw-project-milestone'),check=make(doc,'input');check.type='checkbox';check.checked=done;check.setAttribute('aria-label','Milestone done');
  const name=make(doc,'input','rw-project-input');name.value=title;name.required=true;name.maxLength=180;name.setAttribute('aria-label','Milestone name');
  const remove=button(doc,'Remove',()=>{row.remove();milestoneAdd.disabled=false;projectDirty=true;});
  row.append(check,name,remove);milestonesList.append(row);milestoneAdd.disabled=milestonesList.children.length>=8;
 }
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
   for(const f of data.files){const o=make(doc,'option','',f.title+' · '+f.employee);o.value=f.id+'/'+f.digest;o.dataset.title=f.title;artifactPicker.append(o);}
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
   const actions=make(doc,'span','rw-actions'),inspect=linked(doc,'Inspect','/workforce-review.html#job-'+x.id);
   const saved=x.state==='needs_review'&&activityHash.test(x.output_sha256||'');
   inspect.addEventListener('click',event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0||typeof readWorkforceDraft!=='function')return;
    const live=lastTimeline?.rows.find(j=>j.id===x.id);
    const current=live?.queueCancellable?live:saved?(live?.saved&&live.digest===x.output_sha256?live:
     {id:x.id,title:x.title,employee:x.employee,label:assignmentStatus(x),category:'result',saved:true,digest:x.output_sha256,queueCancellable:false}):null;
    if(current){event.preventDefault();void openNativeResult(current,inspect);}
   });
   actions.append(inspect);
   if(saved){
    const download=linked(doc,'Download','/api/hud/workforce/artifact/'+x.id+'/'+x.output_sha256);download.download='';
    const projectId=projectCurrent?.id;
    const use=button(doc,'Use as project file',()=>{
     if(projectBusy||assignmentBusy||!projectCurrent?.revision||projectCurrent.id!==projectId||projectCurrent.stage==='closed')return;
     if(projectCurrent.artifact?.id===x.id&&projectCurrent.artifact.sha256===x.output_sha256){
      assignmentNotice.textContent='This exact result is already selected as the project file.';return;
     }
     // Stage the exact file reference in the owner's editable project only.
     // Existing project Save verifies the immutable artifact and revision.
     projectCurrent.artifact={id:x.id,sha256:x.output_sha256};artifactDisplay={...projectCurrent.artifact,title:x.title};
     projectDirty=true;paintProjectArtifact();assignmentNotice.textContent='Selected '+x.title+'. Save the project revision to keep this file reference. Its review state is unchanged.';
    });
    use.disabled=projectCurrent?.stage==='closed';actions.append(download,use);
   }
   actions.append(button(doc,'Unlink',()=>void updateAssignment('unlink',x.id)));row.append(name,actions);assignmentRows.append(row);
  }
  if(!rows.length)assignmentRows.append(make(doc,'p','rw-muted','No assignments linked.'));
  paintProjectArtifact();
 }
 async function searchAssignments(){
  const q=assignmentQuery.value.trim();if(!q||!projectCurrent?.revision||assignmentBusy)return;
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
  if(assignmentBusy||projectBusy||!projectCurrent?.revision||!activityId.test(job_id||'')||typeof changeProjectAssignment!=='function')return;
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
   if(!destroyed&&assignmentCtl===ctl)assignmentNotice.textContent=err?.message==='owner_access_required'?'Existing owner access is needed.':err?.message==='project_revision_conflict'?'Project changed in another session. Reopen it.':'Link change not confirmed. Reopen the project.';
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
 const assignReviewedProject=button(doc,'Assign reviewed task',()=>{
  if(!projectCurrent?.revision||projectBusy||assignmentBusy||knowledgeBusy||projectCurrent.stage==='closed')return;
  if(knowledgeDirty||projectDirty){assignmentNotice.textContent='Save the project and any edited notes first.';return;}
  if(assignmentLinks.length>=12){assignmentNotice.textContent='This project has reached its assignment link limit.';return;}
  openAssignment('',{id:projectCurrent.id,revision:projectCurrent.revision,title:projectCurrent.title});
 },'rw-button rw-primary');
 const prepareLinkedAssignment=button(doc,'Prepare new linked assignment',()=>{
  if(!projectCurrent?.revision||projectBusy||assignmentBusy||knowledgeBusy||projectCurrent.stage==='closed')return;
  if(knowledgeDirty){knowledgeNotice.textContent='Save or discard the note before preparing an assignment.';return;}
  if(projectDirty){assignmentNotice.textContent='Save the current project before preparing an assignment.';return;}
  win.location.assign('/workforce-review.html#project-assign/'+projectCurrent.id+'/'+projectCurrent.revision);
 },'rw-button rw-primary');
 const assignmentFind=button(doc,'Find assignment',()=>void searchAssignments());
 const assignmentAdd=button(doc,'Link selected',()=>void updateAssignment('link',assignmentPicker.value));
 assignmentsBox.append(make(doc,'h3','','Linked assignments'),make(doc,'p','rw-source','Link existing cloud jobs and inspect their actual state. This never dispatches work.'),assignmentRows,assignReviewedProject,prepareLinkedAssignment,button(doc,'Refresh job states',()=>void refreshAssignments()),assignmentQuery,assignmentFind,assignmentPicker,assignmentAdd,assignmentNotice);
 assignmentFind.disabled=typeof readSearch!=='function';assignmentAdd.disabled=typeof changeProjectAssignment!=='function';
 assignmentQuery.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void searchAssignments();}});
 const reportBox=make(doc,'section','rw-project-assignments rw-project-reports');
 const reportRows=make(doc,'div','rw-project-rows'),reportNotice=make(doc,'p','rw-source'),reportPicker=make(doc,'select','rw-project-input');
 reportNotice.setAttribute('role','status');reportPicker.setAttribute('aria-label','Choose saved website report');reportPicker.hidden=true;
 let reportCtl=null,reportBusy=false,reportLinks=[],reportCandidates=[];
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
 async function chooseReports(){
  if(!projectCurrent?.revision||reportBusy||typeof readToolReports!=='function')return;
  const id=projectCurrent.id,revision=projectCurrent.revision;reportCtl?.abort();const ctl=new AbortController();reportCtl=ctl;
  const timer=win.setTimeout(()=>ctl.abort(),10000);reportNotice.textContent='Reading recent saved reports…';
  try{
   const data=await readToolReports(ctl.signal);
   if(destroyed||reportCtl!==ctl||projectCurrent?.id!==id||projectCurrent.revision!==revision)return;
   if(data?.source!=='private_d1_tool_reports'||!Array.isArray(data.items)||data.items.length>20)throw Error('invalid');
   reportCandidates=data.items.map(x=>({kind:x.kind,report_id:x.id,sha256:x.sha256,finished_at:x.finished_at})).filter(validReport).filter(x=>!reportLinks.some(y=>y.kind===x.kind&&y.report_id===x.report_id));
   reportPicker.replaceChildren();const blank=make(doc,'option','','Choose a saved report');blank.value='';reportPicker.append(blank);
   reportCandidates.forEach((x,i)=>{const o=make(doc,'option','',reportTitle(x.kind)+' · '+time(x.finished_at));o.value=String(i);reportPicker.append(o);});
   reportPicker.hidden=false;reportNotice.textContent=reportCandidates.length?'Choose a report, then attach it.':'No unlinked recent reports. Run a check in Web Studio.';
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
   paintReportLinks(data,id,revision);reportPicker.hidden=true;reportNotice.textContent=action==='link'?'Report attached. No model or scan was run.':'Reference removed. The saved report remains in Files.';
  }catch(err){if(!destroyed&&reportCtl===ctl)reportNotice.textContent=err?.message==='owner_access_required'?'Existing owner access is needed.':'Link not confirmed. Reopen the project or refresh reports.';}
  finally{win.clearTimeout(timer);reportBusy=false;}
 }
 const reportChoose=button(doc,'Find saved reports',()=>void chooseReports()),reportAdd=button(doc,'Attach selected report',()=>{if(reportPicker.value!=='')void updateReport('link',reportCandidates[Number(reportPicker.value)]);});
 reportChoose.disabled=typeof readToolReports!=='function';reportAdd.disabled=typeof changeProjectReport!=='function';
 reportBox.append(make(doc,'h3','','Website evidence'),make(doc,'p','rw-source','Attach exact saved reports to this project for review or export. No external upload or model access.'),reportRows,reportChoose,reportPicker,reportAdd,reportNotice);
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
  if(knowledgeBusy||projectBusy)return;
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
  }catch(err){if(!destroyed&&knowledgeCtl===ctl)knowledgeNotice.textContent=err?.message==='owner_access_required'?'Existing owner access is needed.':'Knowledge change not confirmed. Your edits remain; reopen if another session changed it.';}
  finally{win.clearTimeout(timer);knowledgeBusy=false;for(const [x,disabled] of controls)x.disabled=disabled;}
 }
 knowledgeForm.addEventListener('input',()=>{knowledgeDirty=true;knowledgeDeleteArmed=false;knowledgeRemove.textContent='Remove note';});
 knowledgeForm.addEventListener('submit',e=>{e.preventDefault();void mutateKnowledge('save');});
 const newKnowledge=button(doc,'New knowledge entry',()=>editKnowledge(null),'rw-button rw-primary');
 newKnowledge.disabled=typeof changeProjectKnowledge!=='function';
 const handoffDownload=linked(doc,'Download current private handoff','#');handoffDownload.download='';
 knowledgeBox.append(make(doc,'h3','','Project knowledge'),make(doc,'p','rw-source','Save up to 24 decisions, requirements, context and risks. Do not store passwords or API keys. Nothing is sent to AI. The private handoff contains the latest saved plan, notes and recorded job states.'),knowledgeRows,newKnowledge,handoffDownload,knowledgeForm,knowledgeNotice);
 const projectSave=make(doc,'button','rw-button rw-primary','Save project');projectSave.type='submit';
 const projectDiscard=button(doc,'Discard unsaved edits',()=>{if(projectBusy||knowledgeBusy)return;if(knowledgeDirty){knowledgeNotice.textContent='Save or discard the note before reopening the project.';return;}if(projectCurrent?.revision)void showProject(projectCurrent.id,true);else{projectDirty=false;projectEdit.hidden=true;projectCurrent=null;}});
 const editorActions=make(doc,'div','rw-actions');editorActions.append(projectSave,projectDiscard);
 projectForm.append(projectFields,milestonesBox,make(doc,'h3','','Linked deliverable'),artifactLabel,projectArtifact,editorActions,projectNotice,projectHistory);
 projectEdit.append(projectEditorTitle,projectForm,assignmentsBox,knowledgeBox,reportBox);projectEdit.hidden=true;
 projectForm.addEventListener('input',()=>{projectDirty=true;});
 function renderProject(p,history=[],assignments=null,notes=[]){
  projectCurrent=structuredClone(p);projectDirty=false;projectRequest=null;artifactDisplay=null;projectEdit.hidden=false;
  projectEditorTitle.textContent=p.revision?'Edit project · revision '+p.revision:'Create project';
  projectTitle.value=p.title;projectObjective.value=p.objective;projectNext.value=p.next_action;projectStage.value=p.stage;projectStage.disabled=p.revision===0;projectPriority.value=p.priority;
  milestonesList.replaceChildren();milestoneAdd.disabled=false;for(const m of p.milestones)addMilestone(m.title,m.done);
  projectArtifactRead?.abort();artifactPicker.hidden=true;artifactSearch.hidden=true;artifactSearch.value='';paintProjectArtifact();
  projectHistory.textContent=history.length?'Recent saved revisions: '+history.map(x=>'#'+x.revision+' · '+PROJECT_STAGES[x.stage]+' · '+time(x.updated_at)).join('  /  '):'First save begins the version history.';
  assignmentCtl?.abort();assignmentCtl=null;assignmentPicker.hidden=true;assignmentQuery.value='';
  assignmentsBox.hidden=!p.revision;prepareLinkedAssignment.disabled=assignReviewedProject.disabled=p.stage==='closed';assignmentNotice.textContent='';
  if(assignments!==null)paintAssignments(assignments);
  else{paintAssignments([]);if(p.revision)assignmentNotice.textContent='Reopen the project to refresh its linked assignments.';}
  knowledgeCtl?.abort();knowledgeCtl=null;knowledgeForm.hidden=true;knowledgeCurrent=null;knowledgeDirty=false;knowledgeDeleteArmed=false;
  knowledgeBox.hidden=!p.revision;knowledgeNotice.textContent='';handoffDownload.href='/api/hud/projects/handoff?'+new URLSearchParams({id:p.id});paintKnowledge(notes);
  reportCtl?.abort();reportCtl=null;reportRows.replaceChildren();reportLinks=[];reportCandidates=[];reportPicker.hidden=true;reportNotice.textContent='';reportBox.hidden=!p.revision;if(p.revision)void loadReportLinks();
  projectNotice.textContent='';projectSave.disabled=typeof saveProject!=='function';
 }
 function canSwitch(){if(projectBusy||assignmentBusy||knowledgeBusy||reportBusy)return false;if(knowledgeDirty){knowledgeNotice.textContent='Save or discard the knowledge note before switching projects.';return false;}if(projectDirty){projectNotice.textContent='Save or discard your unsaved edits before opening another project.';return false;}return true;}
 function newProject(){
  if(!canSwitch())return;projectRead?.abort();projectRead=null;
  renderProject({id:win.crypto.randomUUID(),revision:0,title:'',objective:'',next_action:'',stage:'draft',priority:'normal',milestones:[],artifact:null});projectDirty=true;projectTitle.focus();
 }
 async function showProject(id,force=false,noteId=null){
  if(!force&&!canSwitch())return;projectRead?.abort();const ctl=new AbortController();projectRead=ctl;
  reportCtl?.abort();reportCtl=null;reportBox.hidden=true;
  projectStatus.textContent='Reading project…';const timer=win.setTimeout(()=>ctl.abort(),10000);
  try{
   const d=await readProjects(new URLSearchParams({id}),ctl.signal);
   if(projectRead!==ctl||destroyed)return;
   if(d?.source!=='private_d1_project_library'||!projectDetails(d.project)||d.project.id!==id||!Array.isArray(d.history)||d.history.length>12||d.history.some(x=>!Number.isSafeInteger(x.revision)||!Object.hasOwn(PROJECT_STAGES,x.stage)||!Number.isSafeInteger(x.updated_at)))throw Error('invalid project');
   const rows=projectAssignments(d.assignments,now()),notes=projectKnowledge(d.knowledge,now());if(!rows||!notes)throw Error('invalid project context');
   renderProject(d.project,d.history,rows,notes);projectStatus.textContent='Project loaded from private cloud.';
   if(noteId){const note=notes.find(n=>n.id===noteId);if(note){editKnowledge(note);knowledgeBox.scrollIntoView({block:'start'});}
    else{knowledgeNotice.textContent='This note is no longer in the current project.';knowledgeBox.scrollIntoView({block:'start'});}}
   else projectTitle.focus({preventScroll:true});
  }catch{if(projectRead===ctl&&!destroyed){projectStatus.textContent='Project unavailable. Try opening it again.';reportBox.hidden=!projectCurrent?.revision;if(projectCurrent?.revision)void loadReportLinks();}}
  finally{win.clearTimeout(timer);}
 }
 let projectListController=null;
 async function loadProjects(){
  if(destroyed||typeof readProjects!=='function')return;projectListController?.abort();
  const ctl=new AbortController();projectListController=ctl;const timer=win.setTimeout(()=>ctl.abort(),10000);
  projectStatus.textContent='Reading private project library…';
  try{
   const d=projectIndex(await readProjects(new URLSearchParams(),ctl.signal),now());
   if(projectListController!==ctl||destroyed)return;if(!d)throw Error('invalid list');
   projectStatus.textContent=d.items.length+' saved projects · '+d.capacity+' project limit';
   projectRows.replaceChildren(...(d.items.length?d.items.map(p=>{
    const b=button(doc,'',()=>void showProject(p.id),'rw-project-row');b.dataset.projectId=p.id;
    const name=make(doc,'span','rw-project-name');name.append(make(doc,'strong','',p.title),make(doc,'small','',PROJECT_PRIORITIES[p.priority]+' priority · '+(p.milestones_total?p.milestones_done+'/'+p.milestones_total+' milestones · ':'')+time(p.updated_at)));
    b.append(name,make(doc,'span','rw-project-stage',PROJECT_STAGES[p.stage]),make(doc,'span','rw-project-chevron','›'));return b;
   }):[make(doc,'p','rw-muted','No projects yet. Create one to begin.')]));
  }catch{if(projectListController===ctl&&!destroyed){projectStatus.textContent='Private project library unavailable.';projectRows.replaceChildren();}}
  finally{win.clearTimeout(timer);}
 }
 projectForm.addEventListener('submit',async event=>{
  event.preventDefault();if(projectBusy||assignmentBusy||knowledgeBusy||reportBusy||!projectCurrent||typeof saveProject!=='function')return;
  if(knowledgeDirty){knowledgeNotice.textContent='Save or discard the note before saving the project.';return;}
  const data={id:projectCurrent.id,base_revision:projectCurrent.revision,title:projectTitle.value.trim(),objective:projectObjective.value.trim(),next_action:projectNext.value.trim(),priority:projectPriority.value,stage:projectStage.value,
   milestones:[...milestonesList.children].map(row=>({title:row.querySelector('input[type=text],input:not([type])').value.trim(),done:row.querySelector('input[type=checkbox]').checked})),artifact:projectCurrent.artifact};
  const signature=JSON.stringify(data);
  if(projectRequest?.signature!==signature)projectRequest={signature,id:win.crypto.randomUUID()};
  projectBusy=true;const controls=[...projectForm.elements].map(x=>[x,x.disabled]);for(const [x] of controls)x.disabled=true;
  projectNotice.textContent='Saving private project revision…';const ctl=new AbortController(),timer=win.setTimeout(()=>ctl.abort(),10000);
  try{
   const r=await saveProject({...data,request_id:projectRequest.id},ctl.signal);
   if(r?.source!=='private_d1_project_library'||!projectDetails(r.project)||r.project.id!==data.id||r.project.revision!==data.base_revision+1)throw Error('save_unconfirmed');
   const rows=projectAssignments(r.assignments,now()),notes=projectKnowledge(r.knowledge,now());if(!rows||!notes)throw Error('save_unconfirmed');
   if(!destroyed){renderProject(r.project,[{revision:r.project.revision,stage:r.project.stage,updated_at:r.project.updated_at}],rows,notes);projectNotice.textContent='Saved revision '+r.project.revision+'. No job dispatched.';void loadProjects();}
  }catch(err){if(!destroyed)projectNotice.textContent=err?.message==='owner_access_required'?'Sign in with your existing owner access to save projects.':err?.message==='project_revision_conflict'?'Another session changed this project. Your edits are still here. Copy them before discarding and reopening.':err?.message==='artifact_unverified'?'The linked deliverable could not be verified. Choose another or unlink it.':'Save not confirmed. Retry the same edit or reopen the project.';}
  finally{win.clearTimeout(timer);projectBusy=false;for(const [x,disabled] of controls)x.disabled=disabled;projectStage.disabled=projectCurrent?.revision===0;milestoneAdd.disabled=milestonesList.children.length>=8;}
 });
 const newProjectButton=button(doc,'New project',newProject,'rw-button rw-primary');newProjectButton.disabled=typeof saveProject!=='function';
 projectActions.append(newProjectButton,button(doc,'Refresh',()=>void loadProjects()));
 projectLibrary.append(projectActions,projectStatus,projectRows,projectEdit);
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
 projects.append(sharedMission,projectLibrary,sourceDetails,projectStart);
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
  actions.append(source,linked(doc,'Review actual workforce','/workforce-review.html'));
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

 const work=views.get('work'),workCard=group(doc,'LIVE PRIVATE LEDGER','Job status'),workLedger=make(doc,'div','rw-ledger');
 const workReview=followInWorkspace(linked(doc,'Open review desk →','/workforce-review.html','rw-button rw-primary'),followPriority);
 workCard.append(workLedger,addWorkforceControls(),workReview,linked(doc,'Prepare repository task →','/workforce-review.html#first-pr'));
 const taskCard=group(doc,'ENGINEERING','Repository task queue','Find the next verified source task without confusing claims with execution.');
 taskCard.append(button(doc,'Open task queue →',()=>openNative('tasks')),button(doc,'Search commands →',()=>openNative('command')));
 work.append(workCard,taskCard);
 const activity=views.get('activity'),activityCard=group(doc,'SOURCE EVIDENCE','Engineering activity','View the existing GitHub-backed revision history and task updates.');
 const recent=group(doc,'ACTIVITY','Latest workforce activity'),recentRows=make(doc,'div','rw-job-list');
 const recentMeta=make(doc,'p','rw-source');recent.append(recentMeta,recentRows,button(doc,'See all workforce activity',()=>navigate('activity')));
 overview.append(recent);
 const jobFeed=group(doc,'PRIVATE D1 LEDGER','Workforce activity','Recent recorded assignments and decisions. GitHub revisions appear separately.');
 const filter=make(doc,'select','rw-job-filter');filter.setAttribute('aria-label','Filter workforce activity');
 for(const [id,label] of [['all','All recorded jobs'],['review','Needs decision'],['active','Queued or in progress'],['result','Saved results'],['problem','Failed or uncertain']]){
  const option=make(doc,'option','',label);option.value=id;filter.append(option);
 }
 const jobRows=make(doc,'div','rw-job-list'),jobMeta=make(doc,'p','rw-source'),inboxBoundary=make(doc,'p','rw-source');inboxBoundary.setAttribute('role','status');inboxBoundary.hidden=true;jobFeed.append(filter,jobMeta,inboxBoundary,jobRows,linked(doc,'Open complete review desk','/workforce-review.html','rw-button'));
 let lastTimeline=null;const paintedJobLists=new WeakMap();
 const files=views.get('files'),filePanel=group(doc,'PRIVATE OUTPUTS','Saved deliverables','Search every recorded deliverable by title, employee or job ID. Downloads are original digest-checked text.');
 const fileSearch=make(doc,'input','rw-search');fileSearch.type='search';fileSearch.maxLength=80;fileSearch.placeholder='Search title, employee or job ID';fileSearch.setAttribute('aria-label','Search saved deliverables');
 const fileMeta=make(doc,'p','rw-source'),fileRows=make(doc,'div','rw-file-list');fileMeta.setAttribute('role','status');
 const fileNav=make(doc,'div','rw-actions'),previousFilePage=button(doc,'Previous',()=>{if(fileStack.length>1){fileStack.pop();void loadFiles();}}),nextFilePage=button(doc,'Next',()=>{if(filePage?.next){fileStack.push(filePage.next);void loadFiles();}}),refreshFiles=button(doc,'Refresh',()=>{fileStack=[null];void loadFiles();});
 fileNav.append(previousFilePage,nextFilePage,refreshFiles);previousFilePage.disabled=true;nextFilePage.disabled=true;
 const preview=group(doc,'ORIGINAL TEXT','Preview'),previewName=make(doc,'p','rw-source'),previewBody=make(doc,'pre','rw-file-preview'),previewClose=button(doc,'Close preview',()=>closePreview(true));
 previewBody.setAttribute('tabindex','0');preview.append(previewName,previewBody,previewClose);preview.hidden=true;
 filePanel.append(fileSearch,fileMeta,fileRows,fileNav,preview);
 const storage=group(doc,'CLOUD STORAGE','External file storage','These records are stored in the private ROVOR ledger. Drive and TeraBox storage are not verified; no storage capacity is reported.');
 storage.append(button(doc,'Open saved image library',()=>navigate('creative')));files.append(filePanel,storage);
 const toolFiles=group(doc,'CLOUD TOOL OUTPUTS','Website reports','Download the original saved public website inspections and search discovery audits. No new scan or model request.');
 const toolFilesMeta=make(doc,'p','rw-source'),toolFilesRows=make(doc,'div','rw-file-list');
 toolFilesMeta.setAttribute('role','status');let toolFilesCtl=null;
 const reportRefresh=button(doc,'Refresh reports',()=>void loadToolReports());
 toolFiles.append(toolFilesMeta,toolFilesRows,reportRefresh,button(doc,'Open Web Studio',()=>navigate('website')));
 files.insertBefore(toolFiles,storage);
 async function loadToolReports(){
  toolFilesCtl?.abort();toolFilesRows.replaceChildren();toolFilesMeta.textContent='Reading saved reports…';
  if(typeof readToolReports!=='function'){toolFilesMeta.textContent='Report library unavailable.';return;}
  const ctl=new AbortController();toolFilesCtl=ctl;const timer=win.setTimeout(()=>ctl.abort(),10000);
  try{
   const data=await readToolReports(ctl.signal);
   if(destroyed||toolFilesCtl!==ctl||current!=='files')return;
   if(data?.source!=='private_d1_tool_reports'||!Array.isArray(data.items)||data.items.length>20||
      typeof data.more!=='boolean'||!Number.isSafeInteger(data.unreadable)||data.unreadable<0||data.unreadable>20)throw Error('invalid');
   const entries=data.items.map(f=>{
    if(!['website','search-discovery'].includes(f.kind)||!['owner','worker'].includes(f.actor)||
       !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(f.id)||!/^[a-f0-9]{64}$/.test(f.sha256)||
       !Number.isSafeInteger(f.bytes)||f.bytes<1||f.bytes>8192||!Number.isSafeInteger(f.finished_at)||
       f.href!=='/api/hud/tools/report/'+f.kind+'/'+f.id+'/'+f.sha256)throw Error('invalid');
    const row=make(doc,'article','rw-file-row'),mark=make(doc,'span','rw-file-icon'),label=make(doc,'div','rw-file-name');
    mark.append(icon(doc,'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6'));
    label.append(make(doc,'strong','',f.kind==='website'?'Public website inspection':'Search discovery audit'),
      make(doc,'small','',time(f.finished_at)+' · '+f.actor+' · '+f.bytes+' B'));
    const actions=make(doc,'div','rw-file-actions'),download=linked(doc,'Download JSON',f.href,'rw-button rw-primary');
    download.download='';download.dataset.toolReport='true';actions.append(download);row.append(mark,label,actions);return row;
   });
   toolFilesRows.replaceChildren(...entries);toolFilesMeta.textContent=entries.length?entries.length+' recent saved reports'+(data.more?' · latest 20 only':'')+(data.unreadable?' · '+data.unreadable+' unreadable records':''):
      data.unreadable?'No readable saved reports.':'No saved reports yet. Run a check in Web Studio.';
  }catch{if(!destroyed&&toolFilesCtl===ctl)toolFilesMeta.textContent='Report library unavailable. No results assumed.';}
  finally{win.clearTimeout(timer);if(toolFilesCtl===ctl)toolFilesCtl=null;}
 }
 const ownerFiles=group(doc,'OWNER DOCUMENTS','Private text files','Save small UTF-8 text documents to this existing private cloud workspace. Only the owner can create, read, upload or remove them. No model receives them.');ownerFiles.classList.add('rw-owner-documents');
 const ownerMeta=make(doc,'p','rw-source'),ownerNotice=make(doc,'p','rw-source'),ownerRows=make(doc,'div','rw-file-list');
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
 ownerCreateForm.append(make(doc,'p','rw-muted','Create a new text file directly. No upload, model or external service is involved.'),ownerTitle,ownerText,ownerTextSize,ownerSaveText);
 ownerCreate.append(make(doc,'summary','','Create a text document'),ownerCreateForm);ownerCreate.hidden=true;
 const ownerPreview=group(doc,'PRIVATE ORIGINAL','Document preview'),ownerPreviewName=make(doc,'p','rw-source'),ownerPreviewBody=make(doc,'pre','rw-file-preview');
 const copyOwnerDocument=button(doc,'Edit a copy',()=>stageOwnerDocumentCopy(),'rw-button rw-primary');copyOwnerDocument.disabled=true;
 ownerPreviewBody.setAttribute('tabindex','0');ownerPreview.append(ownerPreviewName,ownerPreviewBody,copyOwnerDocument,button(doc,'Close document preview',()=>closeOwnerPreview(true)));ownerPreview.hidden=true;
 ownerForm.append(pickFile,saveOwnerFile);ownerFiles.append(ownerMeta,ownerRows,ownerPreview,ownerCreate,ownerForm,ownerRefresh,ownerNotice);files.insertBefore(ownerFiles,storage);
 let ownerCtl=null,ownerMutation=null,ownerReady=false,ownerCapacity=false,pendingOwnerFile=null,pendingOwnerText=null,removeArmed=null,ownerPreviewCtl=null,ownerPreviewTrigger=null,ownerPreviewId=null,ownerPreviewOriginal=null;
 const docId=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
 const docName=/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}\.(?:txt|md|json)$/i;
 const validDoc=x=>x&&docId.test(x.id)&&docName.test(x.name)&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&x.bytes<=16384&&/^[a-f0-9]{64}$/.test(x.sha256)&&Number.isSafeInteger(x.created_at)&&x.href==='/api/hud/owner/document/'+x.id+'/'+x.sha256;
 function preparePrivateTextFromChat(text,kind='response'){
  // User selected one completed response. Stage it in the existing private
  // document composer, but do not save or send anything automatically.
  if(typeof text!=='string'||!text.length||new TextEncoder().encode(text).length>16384||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)||
    ownerMutation||ownerTitle.value||ownerText.value)return false;
  const stamp=new Date(now()).toISOString().replace(/[^0-9]/g,'').slice(0,14);
  ownerTitle.value='rovor-'+(kind==='conversation'?'conversation':'response')+'-'+stamp+'.txt';ownerText.value=text;pendingOwnerText=null;
  ownerCreate.open=true;navigate('files');ownerFormState();
  ownerNotice.textContent=(kind==='conversation'?'Conversation':'Response')+' ready to save. Nothing has been uploaded or shared.';
  return true;
 }
 function ownerFormState(){
  ownerForm.hidden=ownerCreate.hidden=!ownerReady;pickFile.disabled=ownerTitle.disabled=ownerText.disabled=!!ownerMutation;
  const bytes=new TextEncoder().encode(ownerText.value).length;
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
  ownerTitle.value=file.name.slice(0,-ext.length).slice(0,65)+'-copy'+ext;ownerText.value=text;pendingOwnerText=null;
  ownerCreate.open=true;ownerFormState();ownerNotice.textContent='Editable copy of '+file.name+'. The original stays unchanged; nothing is saved until you choose Save private text.';
  ownerTitle.focus({preventScroll:true});ownerCreate.scrollIntoView({block:'nearest'});
 }
 function closeOwnerPreview(focus=false){
  ownerPreviewCtl?.abort();ownerPreviewCtl=null;ownerPreviewId=null;ownerPreviewOriginal=null;copyOwnerDocument.disabled=true;ownerPreviewBody.textContent='';ownerPreviewName.textContent='';ownerPreview.hidden=true;
  if(focus&&ownerPreviewTrigger?.isConnected)ownerPreviewTrigger.focus({preventScroll:true});ownerPreviewTrigger=null;
 }
 async function openOwnerPreview(x,trigger){
  if(!ownerReady||ownerMutation||!validDoc(x)||typeof readOwnerDocument!=='function')return;
  closeOwnerPreview();ownerPreviewId=x.id;ownerPreviewTrigger=trigger;ownerPreview.hidden=false;ownerPreviewName.textContent=x.name+' · '+x.bytes+' bytes';
  ownerPreviewBody.textContent='Reading verified original…';
  const ctl=new AbortController();ownerPreviewCtl=ctl;const timer=win.setTimeout(()=>ctl.abort(),10000);
  try{
   const text=await readOwnerDocument(x.href,x.sha256,ctl.signal);
   if(!destroyed&&ownerPreviewCtl===ctl&&current==='files'&&ownerReady){ownerPreviewOriginal={file:x,text};ownerPreviewBody.textContent=text;ownerFormState();ownerPreviewBody.focus({preventScroll:true});ownerPreview.scrollIntoView({block:'nearest'});}
  }catch{if(!destroyed&&ownerPreviewCtl===ctl)ownerPreviewBody.textContent='The original could not be verified.';}
  finally{win.clearTimeout(timer);}
 }
 pickFile.addEventListener('change',()=>{pendingOwnerFile=null;ownerNotice.textContent='';ownerFormState();});
 function paintOwnerDocs(data){
  if(data?.source!=='private_d1_owner_documents'||!Array.isArray(data.items)||data.items.length>20||!data.items.every(validDoc)||data.active_limit!==20||data.file_byte_limit!==16384||data.lifetime_id_limit!==1000||!Number.isSafeInteger(data.used_ids)||data.used_ids<data.items.length||data.used_ids>1000||data.total_saved_bytes!==data.items.reduce((n,x)=>n+x.bytes,0))throw Error('document_library_invalid');
  ownerRows.replaceChildren();removeArmed=null;
  if(ownerPreviewId&&!data.items.some(x=>x.id===ownerPreviewId))closeOwnerPreview();
  for(const x of data.items){
   const row=make(doc,'article','rw-file-row'),mark=make(doc,'span','rw-file-icon'),label=make(doc,'div','rw-file-name'),actions=make(doc,'div','rw-file-actions');
   row.dataset.ownerDocument=x.id;mark.append(icon(doc,'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6'));
   label.append(make(doc,'strong','',x.name),make(doc,'small','',time(x.created_at)+' · '+x.bytes.toLocaleString()+' B'));
   const download=linked(doc,'Download',x.href,'rw-button rw-primary');download.download='';
   const open=button(doc,'Preview',()=>void openOwnerPreview(x,open));open.disabled=typeof readOwnerDocument!=='function';
   const remove=button(doc,'Remove',()=>{if(removeArmed===x.id){void removeOwnerFile(x);return;}removeArmed=x.id;for(const b of ownerRows.querySelectorAll('[data-remove-document]'))b.textContent='Remove';remove.textContent='Confirm removal';});remove.dataset.removeDocument='true';
   actions.append(open,download,remove);row.append(mark,label,actions);ownerRows.append(row);
  }
  ownerMeta.textContent=data.items.length+'/20 documents · '+data.total_saved_bytes.toLocaleString()+' bytes saved · 16 KiB/file'+(data.used_ids>=1000?' · lifetime file ID limit reached':'');
  if(!data.items.length)ownerRows.append(make(doc,'p','rw-muted','No private text files saved.'));
  ownerReady=true;ownerCapacity=data.items.length<data.active_limit&&data.used_ids<data.lifetime_id_limit;ownerFormState();
 }
 async function loadOwnerFiles(){
  if(destroyed||current!=='files'||ownerMutation)return;
  ownerCtl?.abort();ownerRows.replaceChildren();ownerReady=false;ownerFormState();ownerMeta.textContent='Reading owner documents…';
  if(typeof readOwnerDocuments!=='function'){ownerMeta.textContent='Private document library unavailable.';return;}
  const ctl=new AbortController();ownerCtl=ctl;const timer=win.setTimeout(()=>ctl.abort(),10000);
  try{const data=await readOwnerDocuments(ctl.signal);if(!destroyed&&ownerCtl===ctl&&current==='files')paintOwnerDocs(data);}
  catch(err){if(!destroyed&&ownerCtl===ctl&&current==='files'){closeOwnerPreview();ownerMeta.textContent=err?.message==='owner_access_required'?'Existing owner access is required for these documents.':'Private document library unavailable.';}}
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
   pendingOwnerText=null;ownerTitle.value='';ownerText.value='';ownerCreate.open=false;ownerNotice.textContent='Private text saved. No model call or external sharing.';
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
 let fileStack=[null],filePage=null,fileController=null,previewController=null,fileTimer=null,previewTrigger=null;
 function closePreview(focus=false){
  previewController?.abort();previewController=null;preview.hidden=true;previewBody.textContent='';previewName.textContent='';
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
   if(previewController===controller&&!destroyed){previewBody.textContent=text;previewBody.focus({preventScroll:true});preview.scrollIntoView({block:'nearest'});}
  }catch{if(previewController===controller&&!destroyed)previewBody.textContent='The saved original could not be verified. Try again from the file list.';}
  finally{win.clearTimeout(timer);}
 }
 function paintFiles(model,loading=false){
  filePage=model;const rows=model?.files||[];
  fileMeta.textContent=loading?'Reading private file index…':model?'Page '+fileStack.length+' · '+rows.length+' saved deliverables'+(model.next?' · more available':'')+' · '+time(model.observedAt):'Private file listing unavailable.';
  previousFilePage.disabled=loading||fileStack.length<=1;nextFilePage.disabled=loading||!model?.next;
  const entries=rows.map(f=>{
   const row=make(doc,'article','rw-file-row');row.dataset.fileId=f.id;
   const fileIcon=make(doc,'span','rw-file-icon');fileIcon.append(icon(doc,'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6'));
   const name=make(doc,'div','rw-file-name');name.append(make(doc,'strong','',f.title),make(doc,'small','',f.employee+' · '+f.status+' · '+time(f.at)+' · '+f.bytes.toLocaleString()+' B'));
   const actions=make(doc,'div','rw-file-actions'),open=button(doc,'Preview',()=>void openPreview(f,open)),download=linked(doc,'Download',f.href,'rw-button rw-primary');
   open.dataset.fileAction='preview';open.disabled=typeof readArtifact!=='function';download.dataset.fileAction='download';download.download='';actions.append(open,download);row.append(fileIcon,name,actions);return row;
  });
  fileRows.replaceChildren(...(entries.length?entries:[make(doc,'p','rw-muted',loading?'Loading files…':model?(fileSearch.value.trim()?'No matching deliverables.':'No saved outputs on this page.'):'File index unavailable. Use Refresh to try again.')]));
 }
 async function loadFiles(){
  if(destroyed||current!=='files')return;
  fileController?.abort();closePreview();paintFiles(null,true);
  const controller=new AbortController();fileController=controller;
  const timer=win.setTimeout(()=>controller.abort(),10000),query=fileSearch.value.trim();
  const params=new URLSearchParams(query?{q:query}:{});
  const cursor=fileStack.at(-1);if(cursor){params.set('before_at',String(cursor.before_at));params.set('before_id',cursor.before_id);}
  try{
   const data=await readFiles(params,controller.signal);
   if(fileController===controller&&!destroyed&&current==='files')paintFiles(artifactPage(data,query,now()));
  }catch{if(fileController===controller&&!destroyed&&current==='files')paintFiles(null);}
  finally{win.clearTimeout(timer);if(fileController===controller)fileController=null;}
 }
 fileSearch.addEventListener('input',()=>{
  fileController?.abort();fileController=null;closePreview();fileStack=[null];paintFiles(null,true);
  win.clearTimeout(fileTimer);fileTimer=win.setTimeout(()=>void loadFiles(),250);
 });
 const roster=group(doc,'ROVOR TEAM','Your eight employee roles','Select a role to see its recent work or choose a reviewed assignment. Roles are not separate running processes.');
 const rosterGrid=make(doc,'div','rw-role-grid');roster.append(rosterGrid);work.append(roster);
 const workerJobs=group(doc,'ASSIGNMENTS','Employee work history','Recorded jobs only, from the latest private ledger snapshot.');
 const employeeSelect=make(doc,'select','rw-job-filter');employeeSelect.setAttribute('aria-label','Filter by employee');
 const allEmployees=make(doc,'option','','All employees');allEmployees.value='';employeeSelect.append(allEmployees);
 const workerRows=make(doc,'div','rw-job-list'),roleAssign=button(doc,'Assign selected role',()=>openAssignment(employeeSelect.value),'rw-button rw-primary');roleAssign.hidden=true;
 const rosterButtons=new Map();
 for(const {name,role} of workforceRoles){
  const b=button(doc,'',()=>{employeeSelect.value=employeeSelect.value===name?'':name;updateTimeline();},'rw-role-button');
  b.dataset.employeeRole=name;b.setAttribute('aria-pressed','false');
  const label=make(doc,'div','rw-role-name'),avatar=make(doc,'span','rw-role-avatar',name[0]),copy=make(doc,'span','');
  copy.append(make(doc,'strong','',name),make(doc,'small','',role));label.append(avatar,copy);
  const state=make(doc,'small','rw-role-evidence');b.append(label,state);rosterGrid.append(b);rosterButtons.set(name,{b,state});
 }
 workerJobs.append(employeeSelect,roleAssign,workerRows);work.append(workerJobs);
 employeeSelect.addEventListener('change',()=>updateTimeline());
 
 function paintJobList(target,rows,empty){
  const signature=JSON.stringify(rows??null)+empty;
  if(paintedJobLists.get(target)===signature)return;
  paintedJobLists.set(target,signature);
  const active=doc.activeElement,focusedId=target.contains(active)?active?.closest?.('[data-job-id]')?.dataset.jobId:null;
  const children=(rows||[]).map(j=>{
   const link=linked(doc,'','/workforce-review.html#job-'+j.id,'rw-job-row');link.dataset.jobId=j.id;
   if((j.saved||j.queueCancellable)&&typeof readWorkforceDraft==='function')link.addEventListener('click',event=>{
    if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)return;
    event.preventDefault();void openNativeResult(j,link);
   });
   const desc=make(doc,'div','rw-job-desc'),header=make(doc,'strong','',j.title);
   desc.append(header,make(doc,'small','',j.employee+' · '+time(j.at)));
   if(j.usage)desc.append(make(doc,'small','rw-job-usage',j.usage.provider+' / '+j.usage.model+' · '+j.usage.input+' in / '+j.usage.output+' out'+(j.verifiedHosted?' · $0':'')));
   const state=make(doc,'span','rw-job-state',j.label);state.dataset.category=j.category;link.append(desc,state);return link;
  });
  target.replaceChildren(...(children.length?children:[make(doc,'p','rw-muted',empty)]));
  if(focusedId){const candidate=[...target.children].find(n=>n.dataset.jobId===focusedId);candidate?.focus({preventScroll:true});}
 }
 function updateTimeline(model=lastTimeline){
  lastTimeline=model;
  const outputs=model?.hostedOutputs;
  readSuccess.value.textContent=showCount(outputs?.count??null);
  readSuccessSub.textContent=outputs?outputs.applied+' applied on main · latest '+outputs.visibleJobs+' jobs':'Workforce evidence unavailable';
  const rows=model?.rows||[],selected=filter.value;
  recentMeta.textContent=model?'Latest ledger snapshot · '+time(model.observedAt):'Private workforce activity unavailable';
  jobMeta.textContent=model?'Showing the latest '+rows.length+' recorded jobs · '+time(model.observedAt):'Private workforce activity unavailable';
  const shownReviews=rows.filter(r=>r.category==='review').length,reportedReviews=latestLedger?.reviews;
  inboxBoundary.hidden=selected!=='review';
  inboxBoundary.textContent=!model?'Recent results could not be verified. Open the complete review desk.':
   Number.isSafeInteger(reportedReviews)&&reportedReviews>shownReviews?
    'Showing '+shownReviews+' recent reviewable '+(shownReviews===1?'result':'results')+'; '+reportedReviews+' awaiting decisions in the ledger. Open the complete review desk for the remainder.':
    'Open a recorded result to inspect and decide without leaving this workspace. Complete review history is available below.';
  const empty=model?'No recorded jobs in this snapshot.':'No verified job activity available.';
  paintJobList(recentRows,rows.slice(0,3),empty);
  paintJobList(jobRows,selected==='all'?rows:rows.filter(r=>r.category===selected),model&&selected!=='all'?'No jobs match this filter.':empty);
  const employees=[...new Set([...workforceRoles.map(r=>r.name),...rows.map(r=>r.employee)])];
  const currentEmployee=employeeSelect.value;
  if(JSON.stringify([...employeeSelect.options].slice(1).map(o=>o.value))!==JSON.stringify(employees)){
   employeeSelect.replaceChildren(allEmployees,...employees.map(name=>{const o=make(doc,'option','',name);o.value=name;return o;}));
   employeeSelect.value=employees.includes(currentEmployee)?currentEmployee:'';
  }
  for(const [name,{b,state}] of rosterButtons){b.setAttribute('aria-pressed',String(employeeSelect.value===name));state.textContent=roleWorkSummary(model,name);}
  roleAssign.hidden=!workforceRoles.some(x=>x.name===employeeSelect.value);roleAssign.textContent=employeeSelect.value?'Assign '+employeeSelect.value:'Assign selected role';
  paintJobList(workerRows,rows.filter(r=>!employeeSelect.value||r.employee===employeeSelect.value),employeeSelect.value&&model?'No recent assignments match this role.':empty);
 }
 filter.addEventListener('change',()=>updateTimeline());

 activityCard.append(button(doc,'Open recent activity →',()=>openNative('activity')),button(doc,'Repository revisions →',()=>openNative('github')),linked(doc,'Review completed workforce outputs','/workforce-review.html'));
 activity.append(jobFeed,activityCard);
 const system=views.get('system'),systemCard=group(doc,'INFRASTRUCTURE','Private cloud controls','The hosted gateway uses a protected owner session. Viewer access does not authorize job or credential changes.');
 const ownerApps=group(doc,'MORE TOOLS','Explore the workspace');ownerApps.classList.add('rw-secondary-apps');
 const appList=make(doc,'div','rw-app-grid');ownerApps.append(appList,button(doc,'Manage integrations & resources',()=>navigate('system')));overview.append(ownerApps);
 const management=group(doc,'MANAGEMENT','Business integrations','Unavailable integrations are listed here with their specific missing proof. No setup or permission changes occur from browsing.');
 const mgmtList=make(doc,'div','rw-app-grid');management.append(mgmtList);
 const developer=group(doc,'DEVELOPER','System resources','Inspect actual hosted evidence and source state without interrupting the workforce.');
 const devList=make(doc,'div','rw-app-grid');developer.append(devList);
 const modeStrip=make(doc,'div','rw-workspace-switch');modeStrip.setAttribute('role','group');modeStrip.setAttribute('aria-label','Workspace level');
 const ownerMode=button(doc,'Owner',()=>navigate('overview'),'rw-mode');
 const managerMode=button(doc,'Management',()=>showSystem('management'),'rw-mode');
 const developerMode=button(doc,'Developer',()=>showSystem('developer'),'rw-mode');
 modeStrip.append(ownerMode,managerMode,developerMode);
 const resources=group(doc,'LIVE RESOURCE METER','Railway workforce runtime','Actual registered worker process measurements. Does not include OmniRoute or other services, and is not a hosting bill.');
 const resourceValues=make(doc,'div','rw-resource-grid'),resourceStamp=make(doc,'p','rw-source');
 resources.append(resourceValues,resourceStamp);
 const devSection=make(doc,'div','rw-system-section');devSection.append(resources,developer,systemCard);
 function renderRuntime(model){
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
  add('Worker uptime',uptime,'Current process only; resets when Railway restarts it.');
  add('Process memory',mib(model.rss),'Resident memory; JS heap '+mib(model.heap)+'.');
  if(model.cpu!==null)add('Worker CPU',num(model.cpu/1000,3)+' cores','Average over '+num(model.interval/1000,1)+' seconds.');
  if(model.container!==null){
   const memory=add('Container memory',mib(model.container)+' / '+mib(model.containerLimit),'Linux cgroup reported live use and cap.');
   const meter=make(doc,'meter','rw-resource-meter');
   meter.min=0;meter.max=model.containerLimit;meter.value=Math.min(model.container,model.containerLimit);
   meter.setAttribute('aria-label','Container memory in use');memory.append(meter);
  }
  resourceStamp.textContent='Registered Railway worker · sampled '+time(model.observedAt)+' · no inferred budget or cost.';
 }

 projects.append(engineering);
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
 launch.append(dockSettings);
 const creative=views.get('creative');
 const concept=group(doc,'CONCEPT STUDIO','Generate a visual concept','Free Pollinations Classic / SANA · no API key, account or paid fallback. Draft imagery only; includes the provider watermark.');
 const conceptLayout=make(doc,'div','rw-concept-layout'),conceptForm=make(doc,'form','rw-concept-form'),conceptPreview=make(doc,'div','rw-concept-preview');
 const promptLabel=make(doc,'label','rw-project-field','Public image prompt'),conceptPrompt=make(doc,'textarea','rw-project-input');conceptPrompt.rows=5;conceptPrompt.required=true;conceptPrompt.minLength=8;conceptPrompt.maxLength=480;conceptPrompt.placeholder='Describe the subject, lighting, composition and style…';conceptPrompt.setAttribute('aria-label','Public image prompt');promptLabel.append(conceptPrompt);
 const aspectRow=make(doc,'fieldset','rw-concept-aspects'),legend=make(doc,'legend','','Canvas');aspectRow.append(legend);
 for(const [id,label,detail] of [['square','Square','512 × 512'],['landscape','Landscape','768 × 432'],['portrait','Portrait','432 × 768']]){
  const l=make(doc,'label','rw-concept-aspect'),radio=make(doc,'input');radio.type='radio';radio.name='concept-aspect';radio.value=id;radio.checked=id==='square';
  l.append(radio,make(doc,'span','',label),make(doc,'small','',detail));aspectRow.append(l);
 }
 const consent=make(doc,'label','rw-concept-consent'),consentCheck=make(doc,'input');consentCheck.type='checkbox';consentCheck.required=true;
 consent.append(consentCheck,make(doc,'span','','I approve sending this public prompt to Pollinations. It may be cached or logged. No confidential business, client or personal information.'));
 const conceptSend=make(doc,'button','rw-button rw-primary','Generate concept');conceptSend.type='submit';conceptSend.disabled=true;
 const conceptAvailability=make(doc,'p','rw-source','Reading private availability…'),conceptNotice=make(doc,'p','rw-source');conceptNotice.setAttribute('role','status');
 const conceptTitle=make(doc,'strong','','Saved preview'),conceptImage=make(doc,'img','rw-concept-image');conceptImage.alt='Generated concept';conceptImage.hidden=true;
 const conceptEmpty=make(doc,'p','rw-muted','Select a saved image or create a new concept.'),conceptInfo=make(doc,'p','rw-source');
 const conceptDownload=linked(doc,'Download original','#','rw-button rw-primary');conceptDownload.download='';conceptDownload.hidden=true;
 const conceptExport=make(doc,'details','rw-concept-export'),exportSummary=make(doc,'summary','','Resize & export copy');
 conceptExport.hidden=true;
 const exportLabel=make(doc,'label','rw-project-field','Output size'),exportFrame=make(doc,'select','rw-project-input');
 exportFrame.setAttribute('aria-label','Concept export size');
 for(const [id,label] of [['square','Square · 1080 × 1080'],['portrait','Story / vertical · 1080 × 1920'],['landscape','Landscape · 1920 × 1080']]){
  const option=make(doc,'option','',label);option.value=id;exportFrame.append(option);
 }
 exportLabel.append(exportFrame);
 const exportCanvas=make(doc,'canvas','rw-concept-export-preview');exportCanvas.hidden=true;exportCanvas.setAttribute('role','img');
 exportCanvas.style.cssText='max-width:100%;max-height:260px;width:auto;height:auto;object-fit:contain';
 const exportStatus=make(doc,'p','rw-source');exportStatus.setAttribute('role','status');
 const exportButton=button(doc,'Prepare PNG',()=>prepareConceptExport(),'rw-button rw-primary');exportButton.disabled=true;
 const exportDownload=linked(doc,'Download PNG','#','rw-button');exportDownload.download='';exportDownload.hidden=true;
 conceptExport.append(exportSummary,make(doc,'p','rw-muted','A private browser-only copy. Fits the entire original with a neutral background; preserves the watermark. No new image detail or provider request.'),exportLabel,exportCanvas,exportStatus,exportButton,exportDownload);

 conceptForm.append(promptLabel,aspectRow,consent,conceptAvailability,conceptSend,conceptNotice);
 conceptPreview.append(conceptTitle,conceptImage,conceptEmpty,conceptInfo,conceptDownload,conceptExport);conceptLayout.append(conceptForm,conceptPreview);concept.append(conceptLayout);
 const conceptGallery=group(doc,'PRIVATE IMAGE LIBRARY','Saved concepts & attempts','Preview and download stored originals. A cached image is not a new generation; failures are not saved as artwork.');
 const conceptRows=make(doc,'div','rw-project-rows'),conceptMeta=make(doc,'p','rw-source');conceptMeta.setAttribute('role','status');
 const conceptNav=make(doc,'div','rw-actions'),conceptPrev=button(doc,'Previous',()=>{if(conceptStack.length>1){conceptStack.pop();void loadConcepts();}}),conceptNext=button(doc,'Next',()=>{if(conceptDoc?.next){conceptStack.push(conceptDoc.next);void loadConcepts();}}),conceptRefresh=button(doc,'Refresh',()=>{conceptStack=[null];void loadConcepts();});
 conceptNav.append(conceptPrev,conceptNext,conceptRefresh);conceptGallery.append(conceptMeta,conceptRows,conceptNav);creative.append(concept,conceptGallery);
 let conceptDoc=null,conceptBusy=false,conceptCtl=null,conceptImageCtl=null,conceptObjectUrl=null,conceptTimer=null,conceptStack=[null],conceptRequest=null,selectedConcept=null;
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
  const g=conceptExportGeometry(exportItem.width,exportItem.height,exportFrame.value);
  if(!g)return;
  try{
   exportCanvas.width=g.width;exportCanvas.height=g.height;
   const ctx=exportCanvas.getContext('2d');if(!ctx)throw Error('canvas unavailable');
   ctx.fillStyle='#101820';ctx.fillRect(0,0,g.width,g.height);
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
   ctx.drawImage(conceptImage,g.x,g.y,g.drawWidth,g.drawHeight);
   exportCanvas.setAttribute('aria-label','Export preview, '+g.width+' by '+g.height+' pixels, entire original visible');
   exportCanvas.hidden=false;exportButton.disabled=false;exportStatus.textContent=g.width+' × '+g.height+' PNG · original fully visible.';
  }catch{exportStatus.textContent='This browser could not prepare an image preview. The original download remains available.';}
 }
 function prepareConceptExport(){
  if(exportBusy||exportButton.disabled||!exportItem||exportCanvas.hidden)return;
  clearExportCopy();const epoch=exportEpoch,item=exportItem,frame=exportFrame.value;
  exportBusy=true;exportButton.disabled=true;exportStatus.textContent='Preparing PNG locally…';
  try{exportCanvas.toBlob(blob=>{
   if(destroyed||exportEpoch!==epoch||exportItem!==item||exportFrame.value!==frame)return;
   exportBusy=false;exportButton.disabled=false;
   if(!blob||blob.type!=='image/png'||blob.size<=0||blob.size>16*1024*1024){exportStatus.textContent='PNG conversion unavailable. Use the verified original download.';return;}
   exportUrl=win.URL.createObjectURL(blob);exportDownload.href=exportUrl;exportDownload.download='rovor-concept-'+frame+'.png';exportDownload.hidden=false;
   exportStatus.textContent='PNG ready · '+exportCanvas.width+' × '+exportCanvas.height+' · '+blob.size.toLocaleString()+' bytes. Original unchanged.';
  },'image/png');}catch{exportBusy=false;exportButton.disabled=false;exportStatus.textContent='PNG conversion unavailable. Use the verified original download.';}
 }
 exportFrame.addEventListener('change',renderConceptExport);
 conceptExport.addEventListener('toggle',()=>{if(conceptExport.open)renderConceptExport();else{clearExportCopy();exportCanvas.width=exportCanvas.height=1;exportCanvas.hidden=true;exportButton.disabled=true;}});

 function clearConceptPreview(){
  clearConceptExport();conceptImageCtl?.abort();conceptImageCtl=null;
  if(conceptObjectUrl){win.URL.revokeObjectURL(conceptObjectUrl);conceptObjectUrl=null;}
  conceptImage.hidden=true;conceptImage.removeAttribute('src');conceptDownload.hidden=true;conceptInfo.textContent='';conceptEmpty.hidden=false;
 }
 async function showConcept(item){
  clearConceptPreview();selectedConcept=item.id;conceptTitle.textContent='Saved image';conceptEmpty.textContent='Verifying original…';
  const ctl=new AbortController();conceptImageCtl=ctl;const timer=win.setTimeout(()=>ctl.abort(),12000);
  try{
   const blob=await readConceptImage(conceptPath(item),item.sha256,ctl.signal);
   if(conceptImageCtl!==ctl||destroyed)return;
   conceptObjectUrl=win.URL.createObjectURL(blob);conceptImage.src=conceptObjectUrl;await conceptImage.decode();
   if(conceptImageCtl!==ctl||destroyed)return;
   if(conceptImage.naturalWidth!==item.width||conceptImage.naturalHeight!==item.height)throw Error('image size mismatch');
   conceptImage.hidden=false;conceptEmpty.hidden=true;conceptImage.alt=item.prompt;
   conceptInfo.textContent=item.width+' × '+item.height+' · '+item.bytes.toLocaleString()+' bytes · '+(item.cache==='MISS'?'Provider recorded fresh generation':'Retrieved from provider cache')+' · watermark retained';
   conceptDownload.href=conceptPath(item);conceptDownload.hidden=false;exportItem=item;conceptExport.hidden=false;
  }catch{if(conceptImageCtl===ctl&&!destroyed){clearConceptPreview();conceptEmpty.textContent='The image could not be verified. Try reopening it.';}}
  finally{win.clearTimeout(timer);}
 }
 function conceptControl(){
  win.clearTimeout(conceptTimer);
  const d=conceptDoc,remaining=d?Math.max(0,d.hold_until-now()):0;
  const blocked=!d||!d.stop_open||d.saved_count>=d.saved_limit||d.attempts_rolling_day>=d.attempt_limit||remaining>0;
  conceptSend.disabled=conceptBusy||blocked||typeof generateConcept!=='function';
  conceptAvailability.textContent=!d?'Private availability unknown. Refresh the library.':!d.stop_open?'STOP is active. No image request will be sent.':d.saved_count>=d.saved_limit?'Saved image library is at its safety limit.':d.attempts_rolling_day>=d.attempt_limit?'ROVOR daily concept attempt limit reached.':remaining>0?'Please wait '+Math.ceil(remaining/1000)+'s before a new request.':'Ready for an explicitly approved public prompt. · '+d.attempts_rolling_day+'/'+d.attempt_limit+' ROVOR attempts in 24h';
  if(remaining>0&&remaining<=86400000&&current==='creative')conceptTimer=win.setTimeout(()=>void loadConcepts(),Math.min(remaining+100,2147483647));
 }
 const conceptReasons={provider_rate_limit:'Provider limit reached',classic_route_unavailable:'Classic route unavailable',unverified_provider_response:'Unverified provider response',invalid_or_oversized_image:'Invalid or oversized image',provider_result_unknown:'Provider result unconfirmed',provider_unavailable:'Provider unavailable',stopped_before_fetch:'STOP blocked request'};
 function paintConcepts(d){
  conceptDoc=d;conceptMeta.textContent=d?d.saved_count+' saved images · page '+conceptStack.length:'Private image library unavailable.';conceptControl();
  conceptPrev.disabled=conceptStack.length<=1;conceptNext.disabled=!d?.next;
  const items=d?.items||[];
  conceptRows.replaceChildren(...(items.length?items.map(x=>{
   const row=button(doc,'',()=>{if(x.state==='saved')void showConcept(x);},'rw-project-row');row.dataset.conceptId=x.id;row.disabled=x.state!=='saved';
   const name=make(doc,'span','rw-project-name');name.append(make(doc,'strong','',x.prompt),make(doc,'small','',time(x.started_at)+' · '+CONCEPT_ASPECT[x.aspect]+(x.state==='saved'?' · '+x.width+' × '+x.height+' · '+(x.cache==='MISS'?'fresh':'cached'):x.reason?' · '+(conceptReasons[x.reason]||'No confirmed image'):'')));
   row.append(name,make(doc,'span','rw-project-stage',CONCEPT_STATUS[x.state]),make(doc,'span','rw-project-chevron',x.state==='saved'?'›':''));return row;
  }):[make(doc,'p','rw-muted',d?'No saved concept attempts yet.':'Try refreshing this private library.')]));
  if(d&&!selectedConcept){const saved=items.find(x=>x.state==='saved');if(saved)void showConcept(saved);}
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
 conceptForm.addEventListener('submit',async event=>{
  event.preventDefault();if(conceptBusy||conceptSend.disabled||!consentCheck.checked)return;
  const prompt=conceptPrompt.value.trim(),aspect=aspectRow.querySelector('input:checked')?.value,signature=prompt+'/'+aspect;
  if(conceptRequest?.signature!==signature)conceptRequest={signature,id:win.crypto.randomUUID()};
  const request={id:conceptRequest.id,prompt,aspect,confirm_public_prompt:'pollinations_classic_public_v1'};
  conceptBusy=true;conceptControl();consentCheck.checked=false;const controls=[...conceptForm.elements].map(x=>[x,x.disabled]);for(const [x] of controls)x.disabled=true;
  conceptNotice.textContent='Sending approved public prompt to the free route…';const ctl=new AbortController(),timer=win.setTimeout(()=>ctl.abort(),65000);
  try{
   const value=await generateConcept(request,ctl.signal);
   if(value?.source!=='private_d1_concept_images'||!conceptItem(value.item,now())||value.item.id!==request.id)throw Error('unconfirmed');
   const x=value.item;conceptRequest=x.state==='running'||x.state==='uncertain'?conceptRequest:null;
   conceptNotice.textContent=x.state==='saved'?(x.cache==='MISS'?'New image saved privately.':'Cached image saved privately.'):x.state==='running'?'This request is still in progress. Refresh the private library.':conceptReasons[x.reason]||'No confirmed saved image.';
   if(!destroyed&&current==='creative'&&x.state==='saved')void showConcept(x);
  }catch(err){if(!destroyed)conceptNotice.textContent=err?.message==='owner_access_required'?'Existing owner access is needed to generate.':err?.message==='concept_hold_or_limit'?'A local safety limit or wait period is active.':err?.message==='stopped'?'STOP blocked this request.':err?.message==='invalid_or_sensitive_public_prompt'?'Use a public description with no credentials or personal details.':'Request outcome unconfirmed. No automatic retry; refresh the library.';}
  finally{win.clearTimeout(timer);conceptBusy=false;for(const [x,disabled] of controls)x.disabled=disabled;conceptDoc=null;conceptControl();conceptStack=[null];void loadConcepts();}
 });
 const audioTool=group(doc,'LOCAL MEDIA TOOL','Trim WAV audio','Choose a PCM 16-bit WAV from your device. Preview and export an exact sample-range copy without uploading audio or calling a provider. Works on supported phone and desktop browsers.');
 const audioPick=make(doc,'input','rw-project-input');audioPick.type='file';audioPick.accept='.wav,audio/wav,audio/x-wav';audioPick.setAttribute('aria-label','Choose WAV audio');
 const audioInfo=make(doc,'p','rw-source','Maximum 120 seconds, mono/stereo, 8–48 kHz. MP3 and cloud audio rendering are not supported by this tool.');
 const audioControls=make(doc,'div','rw-actions');audioControls.hidden=true;
 const audioStart=make(doc,'input','rw-project-input'),audioEnd=make(doc,'input','rw-project-input');
 for(const [input,label] of [[audioStart,'Start seconds'],[audioEnd,'End seconds']]){input.type='number';input.min='0';input.step='any';input.setAttribute('aria-label',label);const wrap=make(doc,'label','rw-project-field',label);wrap.append(input);audioControls.append(wrap);}
 const audioCanvas=make(doc,'canvas','rw-audio-waveform');audioCanvas.width=480;audioCanvas.height=80;audioCanvas.hidden=true;audioCanvas.setAttribute('role','img');audioCanvas.style.cssText='width:100%;height:auto;max-width:100%';
 audioCanvas.setAttribute('aria-label','Audio waveform and selected range');
 const audioStatus=make(doc,'p','rw-source');audioStatus.setAttribute('role','status');
 const audioPreview=button(doc,'Preview selection',()=>void playAudioSelection(),'rw-button');audioPreview.disabled=true;
 const audioStop=button(doc,'Stop preview',()=>stopAudioPreview(),'rw-button');audioStop.disabled=true;
 const audioExport=button(doc,'Prepare WAV',()=>prepareAudioExport(),'rw-button rw-primary');audioExport.disabled=true;
 const audioDownload=linked(doc,'Download trimmed WAV','#','rw-button');audioDownload.hidden=true;audioDownload.download='';
 const audioActions=make(doc,'div','rw-actions');audioActions.append(audioPreview,audioStop,audioExport,audioDownload);
 const audioDetails=make(doc,'details','rw-audio-tool');audioDetails.append(make(doc,'summary','','Open audio trimmer'),audioPick,audioInfo,audioCanvas,audioControls,audioActions,audioStatus);audioTool.append(audioDetails);creative.append(audioTool);
 let audioData=null,audioMeta=null,audioEpoch=0,audioUrl=null,audioContext=null,audioSource=null,audioPlaying=false;
 function clearAudioExport(){if(audioUrl){win.URL.revokeObjectURL(audioUrl);audioUrl=null;}audioDownload.hidden=true;audioDownload.href='#';audioDownload.download='';}
 function stopAudioPreview(){
  audioPlaying=false;audioStop.disabled=true;
  if(audioSource){const previous=audioSource;audioSource=null;try{previous.stop();}catch{}try{previous.disconnect();}catch{}}
  if(audioContext){const old=audioContext;audioContext=null;void old.close().catch(()=>{});}
  audioPreview.disabled=!audioMeta||!wavRange(audioMeta,Number(audioStart.value),Number(audioEnd.value));
 }
 function clearAudioTool(){audioEpoch++;stopAudioPreview();clearAudioExport();audioData=null;audioMeta=null;audioPick.value='';audioCanvas.hidden=true;audioControls.hidden=true;audioPreview.disabled=audioExport.disabled=true;audioStatus.textContent='';audioInfo.textContent='Maximum 120 seconds, mono/stereo, 8–48 kHz. MP3 and cloud audio rendering are not supported by this tool.';}
 function drawAudioWaveform(){
  clearAudioExport();stopAudioPreview();
  const m=audioMeta,range=wavRange(m,Number(audioStart.value),Number(audioEnd.value));
  audioExport.disabled=audioPreview.disabled=!range;
  if(!m||!audioData)return;
  const ctx=audioCanvas.getContext('2d');if(ctx){
   const w=audioCanvas.width,h=audioCanvas.height,v=new DataView(audioData.buffer,audioData.byteOffset,audioData.byteLength);
   ctx.fillStyle='#101820';ctx.fillRect(0,0,w,h);
   if(range){ctx.fillStyle='#254456';ctx.fillRect(range.first/m.frames*w,0,range.frames/m.frames*w,h);}
   ctx.strokeStyle='#90d8eb';ctx.beginPath();
   for(let x=0;x<w;x++){
    const a=Math.floor(x*m.frames/w),b=Math.max(a+1,Math.floor((x+1)*m.frames/w)),step=Math.max(1,Math.floor((b-a)/64));let peak=0;
    for(let i=a;i<Math.min(b,m.frames);i+=step)for(let ch=0;ch<m.channels;ch++)peak=Math.max(peak,Math.abs(v.getInt16(m.offset+i*m.align+ch*2,true))/32768);
    const y=Math.max(1,peak*(h/2-4));ctx.moveTo(x,h/2-y);ctx.lineTo(x,h/2+y);
   }ctx.stroke();
  }
  audioStatus.textContent=range?(range.frames/m.rate).toFixed(3)+' s selected · exact PCM sample range.':'Set a valid start and end within the audio duration.';
 }
 audioStart.addEventListener('input',drawAudioWaveform);audioEnd.addEventListener('input',drawAudioWaveform);
 audioPick.addEventListener('change',async()=>{
  const file=audioPick.files?.[0];clearAudioTool();const epoch=audioEpoch;if(!file)return;
  if(!/\.wav$/i.test(file.name)||file.size<44||file.size>MAX_WAV_BYTES){audioStatus.textContent='Choose a WAV file under 24 MiB.';return;}
  audioStatus.textContent='Reading audio locally…';
  try{
   const bytes=new Uint8Array(await file.arrayBuffer()),m=parsePcmWav(bytes);
   if(destroyed||epoch!==audioEpoch||current!=='creative')return;
   if(!m)throw Error('unsupported');
   audioData=bytes;audioMeta=m;audioControls.hidden=audioCanvas.hidden=false;audioStart.value='0';audioEnd.value=String(m.duration);
   audioStart.max=audioEnd.max=String(m.duration);audioInfo.textContent=file.name+' · '+m.duration.toFixed(3)+' s · '+m.rate.toLocaleString()+' Hz · '+(m.channels===1?'mono':'stereo')+' · private local file';
   drawAudioWaveform();
  }catch{if(!destroyed&&epoch===audioEpoch)audioStatus.textContent='Unsupported WAV. Use 16-bit PCM mono or stereo, no longer than 120 seconds.';}
 });
 async function playAudioSelection(){
  const m=audioMeta,r=wavRange(m,Number(audioStart.value),Number(audioEnd.value));
  if(audioPlaying||!r||!audioData)return;const AC=win.AudioContext||win.webkitAudioContext;
  if(!AC){audioStatus.textContent='Audio playback is unavailable in this browser. WAV export still works.';return;}
  const epoch=audioEpoch;audioPlaying=true;audioPreview.disabled=true;audioStop.disabled=false;let context=null;
  try{
   context=new AC();audioContext=context;await context.resume();
   if(destroyed||epoch!==audioEpoch||audioContext!==context||!audioPlaying)return;
   const buffer=context.createBuffer(m.channels,r.frames,m.rate),v=new DataView(audioData.buffer,audioData.byteOffset,audioData.byteLength);
   for(let ch=0;ch<m.channels;ch++){const dest=buffer.getChannelData(ch);for(let i=0;i<r.frames;i++)dest[i]=v.getInt16(m.offset+(r.first+i)*m.align+ch*2,true)/32768;}
   const source=context.createBufferSource();audioSource=source;source.buffer=buffer;source.connect(context.destination);
   source.onended=()=>{if(audioSource===source)stopAudioPreview();};source.start();audioStop.disabled=false;
  }catch{if(epoch===audioEpoch&&(!context||audioContext===context)){stopAudioPreview();audioStatus.textContent='Preview unavailable. WAV export still works.';}}
 }
 function prepareAudioExport(){
  if(!audioData||audioExport.disabled)return;clearAudioExport();
  try{
   const bytes=trimPcmWav(audioData,Number(audioStart.value),Number(audioEnd.value));if(!bytes)throw Error('range');
   audioUrl=win.URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));audioDownload.href=audioUrl;audioDownload.download='rovor-trimmed.wav';audioDownload.hidden=false;
   audioStatus.textContent='WAV ready · '+bytes.byteLength.toLocaleString()+' bytes. Original unchanged; no upload or provider request.';
  }catch{audioStatus.textContent='WAV export unavailable. Check the selected range.';}
 }
 const creativeTools=group(doc,'OTHER MEDIA','Video, audio and rendering','These still require verified cloud tools. No paid providers or simulated generation.');
 const toolRows=make(doc,'div','rw-tool-list');
 for(const [label,detail] of [['Video Studio','Generation, FFmpeg editing and exports'],['Cloud audio automation','Voice and unattended audio production'],['3D & Render','Cloud Blender and render jobs']]){
  const row=make(doc,'div','rw-tool-row');row.append(make(doc,'strong','',label),make(doc,'span','',detail),make(doc,'small','','Not connected'));toolRows.append(row);
 }
 creativeTools.append(toolRows);creative.append(creativeTools);

 const website=views.get('website'),webTools=group(doc,'SOURCE & REVIEW','Website changes','Prepare scoped changes for review; production publishing remains unverified.');
 const websiteTool=group(doc,'CLOUD WEB TOOL','Inspect public website','Read the ROVOR Digital home page from the cloud. No model call, no publishing, no Mac required.');
 const websiteState=make(doc,'p','rw-source','No saved inspection loaded.'),websiteFacts=make(doc,'div','rw-tool-list');
 const websiteNavigation=make(doc,'details','rw-website-navigation');websiteNavigation.hidden=true;
 websiteState.setAttribute('role','status');
 let websitePrompt=null,discoveryPrompt=null;
 const askWebsite=button(doc,'Ask AI about this inspection',()=>openPublicContext(websitePrompt,'website'),'rw-button');
 const askDiscovery=button(doc,'Ask AI about these results',()=>openPublicContext(discoveryPrompt,'search-discovery'),'rw-button');
 askWebsite.hidden=askDiscovery.hidden=true;
 function renderWebsiteReceipt(doc){
  websiteNavigation.hidden=true;websiteNavigation.replaceChildren();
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
      if(nav.paths.length)websiteNavigation.append(links);else websiteNavigation.append(make(docNode,'p','rw-source','No simple public page paths observed in this reading.'));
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
  catch(err){if(!destroyed)websiteState.textContent=err?.message==='owner_access_required'?'Owner access is needed to start an inspection. Saved results remain available.':'Website tool is unavailable. No result is assumed.';}
  finally{win.clearTimeout(timer);websitePending=false;websiteController=null;websiteButton.disabled=typeof inspectWebsite!=='function';}
 }
 const websiteButton=button(doc,'Inspect live website',()=>void loadWebsite(true),'rw-button rw-primary');websiteButton.disabled=typeof inspectWebsite!=='function';
 websiteTool.append(websiteButton,websiteState,websiteFacts,websiteNavigation,askWebsite,make(doc,'small','rw-source','Checks sampled HTML, including language, zoom declarations and simple same-site navigation paths. Not a rendered accessibility or WCAG conformance audit, link crawl or deployment verification.'));
 website.append(websiteTool);
 const discoveryTool=group(doc,'SEARCH DISCOVERY','Check robots & sitemap','Read the two public discovery files, with exact response evidence. Does not submit URLs, crawl pages, or prove Google indexing.');
 const discoveryState=make(doc,'p','rw-source','No saved audit yet.'),discoveryRows=make(doc,'div','rw-discovery-results');discoveryState.setAttribute('role','status');
 let discoveryCtl=null;
 function paintDiscovery(value){
  const report=searchDiscoveryEvidence(value,now());discoveryPrompt=publicWebsitePrompt('search-discovery',value,now());askDiscovery.hidden=!discoveryPrompt||typeof stageChatContext!=='function';discoveryRows.replaceChildren();
  if(!report){discoveryState.textContent='Audit unavailable. No result is assumed.';return;}
  if(!report.receipt){discoveryState.textContent=report.inProgress?'Audit in progress.':'No audit saved. Run a check when needed.';return;}
  discoveryState.textContent='Observed '+time(report.receipt.observedAt)+(value.reused?' · recent receipt reused':'')+(report.inProgress?' · newer audit in progress':'');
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
  catch(err){if(discoveryCtl===ctl&&!destroyed)discoveryState.textContent=err?.message==='owner_access_required'?'Owner access is required to run the audit.':'Audit unavailable. No result is assumed.';}
  finally{win.clearTimeout(timer);if(discoveryCtl===ctl){discoveryCtl=null;discoveryButton.disabled=typeof auditDiscovery!=='function';}}
 }
 const discoveryButton=button(doc,'Audit search discovery',()=>void loadDiscovery(true),'rw-button rw-primary');discoveryButton.disabled=typeof auditDiscovery!=='function';
 discoveryTool.append(discoveryButton,discoveryState,discoveryRows,askDiscovery,make(doc,'small','rw-source','Observed directives, not a full robots policy evaluator or XML schema validator. One owner-initiated audit per 15 minutes.'));
 website.append(discoveryTool);
 website.append(button(doc,'Open saved website reports',()=>navigate('files')));
 webTools.append(linked(doc,'Prepare repository change','/workforce-review.html#first-pr','rw-button rw-primary'),button(doc,'Inspect source tasks',()=>openNative('tasks')),linked(doc,'Review pending changes','/workforce-review.html'));
 website.append(webTools,group(doc,'PUBLISH','Netlify','Preview and publish access have not been verified. No deployment action is exposed.'));
 const google=views.get('google'),googleTools=group(doc,'COMPANY ACCOUNT','Google authorization','Persistent cloud OAuth is not verified. Company tools require an authorized scoped connection.');
 const googleRows=make(doc,'div','rw-tool-list');
 for(const label of ['Gmail','Drive','Docs','Sheets','Calendar','People','Analytics','Search Console']){
  const row=make(doc,'div','rw-tool-row');row.append(make(doc,'strong','',label),make(doc,'small','','Not connected'));googleRows.append(row);
 }
 googleTools.append(googleRows);google.append(googleTools);
 function showSystem(level){
  management.hidden=level!=='management';devSection.hidden=level!=='developer';
  managerMode.setAttribute('aria-pressed',String(level==='management'));developerMode.setAttribute('aria-pressed',String(level==='developer'));
  system.dataset.level=level;
 }
 let latestLedger=null,latestUsage=null,latestEngineering=null;
 const appNodes=new Map();
 const actions={chat:()=>mountChat?navigate('ai'):openAsk(),tasks:()=>openNative('tasks'),projects:()=>navigate('projects'),files:()=>navigate('files'),creative:()=>navigate('creative'),workforce:()=>navigate('work'),network:()=>navigate('network'),diagnostics:()=>openNative('systems'),website:()=>navigate('website')};
 const links={assign:'/workforce-review.html#canonical-assignment',review:'/workforce-review.html',gateway:'/api/hud/owner/omniroute'};
 const actionTitles={chat:'Open AI',assign:'Prepare task',review:'Open inbox',tasks:'Open task queue',projects:'Open projects',files:'Find files',creative:'Open studio',workforce:'Open workforce',network:'Open intelligence',diagnostics:'Inspect system',gateway:'Open gateway',website:'Open inspection'};
 function renderCapabilities(){
  for(const app of workspaceCapabilities({workforce:latestLedger,usage:latestUsage,engineering:latestEngineering})){
   let row=appNodes.get(app.id);
   if(!row){
    const card=make(doc,'article','rw-app'),title=make(doc,'h3','',app.name),badge=make(doc,'span','rw-app-status'),detail=make(doc,'p','rw-app-detail');
    card.dataset.app=app.id;card.append(title,badge,detail);
    if(app.action){const action=links[app.action]?linked(doc,actionTitles[app.action],links[app.action]):button(doc,actionTitles[app.action],actions[app.action]);
     if(app.action==='review')followInWorkspace(action,()=>openWorkforceInbox());
     if(app.action==='assign')followInWorkspace(action,()=>{if(typeof readCanonicalAssignments!=='function'||typeof queueCanonicalAssignment!=='function')return false;openAssignment();return true;});
     card.append(action);}
    (app.group==='owner'?appList:app.group==='management'?mgmtList:devList).append(card);
    row={card,badge,detail};appNodes.set(app.id,row);
   }
   row.card.dataset.state=app.state;row.badge.textContent=capabilityLabels[app.state];row.detail.textContent=app.detail;
  }
 }

 systemCard.append(linked(doc,'OmniRoute management →','/api/hud/owner/omniroute'),linked(doc,'Provider usage & limits →','/usage?view=cloud'),button(doc,'System diagnostics →',()=>openNative('systems')),button(doc,'Repository API capacity →',()=>openNative('quota')),button(doc,'Legacy display settings →',()=>openNative('settings')),linked(doc,'Switch to classic layout','/?layout=classic'));
 system.append(launch,modeStrip,management,devSection);showSystem('management');
 const assignDialog=make(doc,'dialog','rw-assign-dialog');assignDialog.setAttribute('aria-label','Assign a task');
 const assignHead=make(doc,'div','rw-assign-head'),assignTitle=make(doc,'h2','','Assign a task'),assignClose=button(doc,'Close',()=>closeAssignment(),'rw-button');
 assignHead.append(assignTitle,assignClose);
 const assignIntro=make(doc,'p','rw-muted','Choose a reviewed public task, inspect its instructions, then queue it for the hosted workforce.');
 const assignProjectNote=make(doc,'p','rw-source');assignProjectNote.hidden=true;
 const assignStatus=make(doc,'p','rw-source');assignStatus.setAttribute('role','status');
 const assignList=make(doc,'div','rw-assign-list'),assignDetail=make(doc,'section','rw-assign-detail');assignDetail.hidden=true;
 const assignName=make(doc,'h3','',''),assignMeta=make(doc,'p','rw-source'),assignPrompt=make(doc,'pre','rw-source-excerpt');
 const assignConsent=make(doc,'input','');assignConsent.type='checkbox';const assignLabel=make(doc,'label','rw-assign-consent');
 const assignConsentText=make(doc,'span','','I reviewed this exact public task. Queue it through the free hosted workforce.');
 assignLabel.append(assignConsent,assignConsentText);
 const assignSubmit=button(doc,'Queue task',()=>void submitAssignment(),'rw-button rw-primary');
 const assignAddBatch=button(doc,'Add reviewed task to batch',()=>addReviewedTask(),'rw-button');assignAddBatch.hidden=true;
 const assignBatch=make(doc,'section','rw-assign-batch'),assignBatchTitle=make(doc,'h3','','Reviewed batch'),assignBatchRows=make(doc,'div','rw-assign-batch-rows');
 const assignBatchConsent=make(doc,'input','');assignBatchConsent.type='checkbox';
 const assignBatchConsentLabel=make(doc,'label','rw-assign-consent');assignBatchConsentLabel.append(assignBatchConsent,make(doc,'span','','I reviewed all selected public tasks and approve this exact batch for free hosted execution.'));
 const assignBatchSubmit=button(doc,'Queue reviewed batch',()=>void submitAssignmentBatch(),'rw-button rw-primary');
 assignBatch.append(assignBatchTitle,assignBatchRows,assignBatchConsentLabel,assignBatchSubmit);assignBatch.hidden=true;
 const assignReview=linked(doc,'Open workforce results','/workforce-review.html','rw-button');assignReview.hidden=true;
 assignDetail.append(assignName,assignMeta,assignPrompt,assignLabel,assignSubmit,assignAddBatch);
 const assignReload=button(doc,'Reload tasks',()=>void loadAssignments(),'rw-button');
 assignDialog.append(assignHead,assignIntro,assignProjectNote,assignStatus,assignList,assignDetail,assignBatch,assignReload,assignReview);root.append(assignDialog);
 let assignCtrl=null,assignBusy=false,assignSubmitting=false,assignModel=null,assignSelected=null,assignReturn=null,assignRole='',assignProject=null;const reviewedBatch=new Map();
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
  assignStatus.textContent='Reading current reviewed public assignments…';
  try{
   const value=await readCanonicalAssignments(ctl.signal,assignRole);
   if(assignRole&&value?.employee_filter!==assignRole)throw Error('assignment_role_unconfirmed');
   const checked=await canonicalAssignmentEvidence(value,async text=>Array.from(new Uint8Array(await win.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),b=>b.toString(16).padStart(2,'0')).join(''));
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
    checked.ready?(checked.batchLimit>=2?'Choose a task, or review up to '+checked.batchLimit+' tasks for a single approved batch.':'Choose an assignment to see its exact instructions.'):'You can inspect these tasks; dispatch capacity or STOP currently prevents queueing.';
  }catch(err){if(!destroyed&&assignDialog.open&&assignCtrl===ctl)assignStatus.textContent=err?.message==='owner_access_required'?'Existing owner access is required to queue canonical tasks.':'Tasks could not be verified. None were queued.';}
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
 function openAssignment(role='',project=null){
  if(typeof readCanonicalAssignments!=='function'||typeof queueCanonicalAssignment!=='function'){win.location.assign('/workforce-review.html#canonical-assignment');return;}
  if(assignDialog.open)return;assignRole=typeof role==='string'&&role.length<=50?role:'';
  assignProject=project&&projectId(project.id)&&Number.isSafeInteger(project.revision)&&project.revision>0&&typeof project.title==='string'?{...project}:null;
  assignTitle.textContent=assignProject?'Assign to project':assignRole?'Assign '+assignRole:'Assign a task';
  assignProjectNote.hidden=!assignProject;assignProjectNote.textContent=assignProject?'Project: '+assignProject.title+' · The link stays private; no project notes or context are sent to the model.':'';
  assignConsentText.textContent=assignProject?'I reviewed this exact public task. Queue it and link it to this saved project.':'I reviewed this exact public task. Queue it through the free hosted workforce.';
  assignSubmit.textContent=assignProject?'Queue and link task':'Queue task';
  assignReturn=doc.activeElement;assignDialog.showModal();void loadAssignments();
 }
 function closeAssignment(){
  if(assignSubmitting)return;assignCtrl?.abort();assignCtrl=null;assignBusy=false;assignModel=null;reviewedBatch.clear();assignBatchConsent.checked=false;paintReviewedBatch();selectAssignment(null);
  if(assignDialog.open)assignDialog.close();assignProject=null;
  if(assignReturn?.isConnected)assignReturn.focus({preventScroll:true});assignReturn=null;
 }
 assignDialog.addEventListener('cancel',event=>{event.preventDefault();closeAssignment();});
 const resultDialog=make(doc,'dialog','rw-result-dialog');resultDialog.setAttribute('aria-label','Employee result');
 const resultHeader=make(doc,'header','rw-assign-head'),resultTitle=make(doc,'h2','','Employee result'),resultClose=button(doc,'Close',()=>closeNativeResult());
 resultHeader.append(resultTitle,resultClose);
 const resultMeta=make(doc,'p','rw-source'),resultBody=make(doc,'pre','rw-source-excerpt'),resultNote=make(doc,'p','rw-source');resultNote.setAttribute('role','status');
 const resultActions=make(doc,'div','rw-actions');
 const resultKeep=button(doc,'Keep work',()=>void decideNativeResult('passed'),'rw-button rw-primary'),resultReject=button(doc,'Reject work',()=>void decideNativeResult('failed'),'rw-button rw-stop-workforce'),resultCancel=button(doc,'Cancel queued task',()=>void cancelNativeQueued(),'rw-button rw-stop-workforce');
 const resultLater=button(doc,'Review later',()=>closeNativeResult()),resultDownload=linked(doc,'Download exact result','#','rw-button'),resultDesk=linked(doc,'Full review details','/workforce-review.html','rw-button');
 resultBody.setAttribute('tabindex','0');resultDownload.download='';resultActions.append(resultKeep,resultReject,resultCancel,resultLater,resultDownload,resultDesk);
 resultDialog.append(resultHeader,resultMeta,resultBody,resultNote,resultActions);root.append(resultDialog);
 let resultJob=null,resultLoaded=false,resultBusy=false,resultWriting=false,resultArmed=null,resultCtrl=null,resultReturn=null;
 const resultCanDecide=()=>resultLoaded&&!resultBusy&&controlsOwner&&typeof saveWorkforceDecision==='function'&&resultJob?.category==='review';
 const resultCanCancel=()=>resultLoaded&&!resultBusy&&controlsOwner&&typeof writeWorkforceControl==='function'&&resultJob?.queueCancellable===true;
 function resultControls(){
  const can=resultCanDecide();
  resultKeep.hidden=resultReject.hidden=!resultJob||resultJob.category!=='review';
  resultKeep.disabled=resultReject.disabled=!can;
  resultKeep.textContent=resultArmed==='passed'?'Confirm keep':'Keep work';
  resultReject.textContent=resultArmed==='failed'?'Confirm reject':'Reject work';
  resultCancel.hidden=resultJob?.queueCancellable!==true;resultCancel.disabled=!resultCanCancel();
  resultCancel.textContent=resultArmed==='cancel'?'Confirm cancellation':'Cancel queued task';
  resultBody.hidden=!resultJob?.saved;resultDownload.hidden=!resultLoaded||!resultJob?.saved;resultLater.hidden=!resultJob?.saved;resultClose.disabled=resultLater.disabled=resultWriting;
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
  if(resultDialog.open||!activityId.test(job.id)||(!job.saved&&!job.queueCancellable)||(job.saved&&!activityHash.test(job.digest||'')))return;
  resultJob=job;resultReturn=trigger;resultLoaded=false;resultBusy=true;resultArmed=null;
  resultDialog.setAttribute('aria-label',job.saved?'Employee result':'Queued employee assignment');
  resultTitle.textContent=job.title;resultMeta.textContent=job.employee+' · '+job.label;resultBody.textContent='';resultNote.textContent=job.saved?'Reading the exact saved result…':'Checking whether this assignment is still queued…';
  resultDesk.href='/workforce-review.html#job-'+job.id;resultDownload.href=job.saved?'/api/hud/workforce/artifact/'+job.id+'/'+job.digest:'#';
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
    if(d.human_review!=='not_recorded'||d.applied_commit||d.superseded_commit)resultJob={...job,category:'result'};
    resultNote.textContent='Exact saved AI output verified. Claims and proposed changes still require independent review.';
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
  resultCtrl?.abort();resultCtrl=null;resultLoaded=resultBusy=false;resultArmed=null;resultJob=null;resultBody.textContent='';
  if(resultDialog.open)resultDialog.close();
  if(resultReturn?.isConnected)resultReturn.focus({preventScroll:true});resultReturn=null;
 }
 resultDialog.addEventListener('cancel',event=>{event.preventDefault();closeNativeResult();});
 const findDialog=make(doc,'dialog','rw-spotlight');findDialog.setAttribute('aria-label','Find in ROVOR');
 const findHeader=make(doc,'div','rw-spot-head'),findInput=make(doc,'input','rw-spot-input');findInput.type='search';findInput.placeholder='Search ROVOR…';findInput.maxLength=80;findInput.setAttribute('aria-label','Search ROVOR records');
 const findClose=button(doc,'Close',()=>closeSearch(),'rw-button');findHeader.append(icon(doc,'M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14m5 12 6 6'),findInput,findClose);
 const findHelp=make(doc,'p','rw-spot-help','Search project names, jobs, employee records, saved concepts and model listings. Private content is not searched.');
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
   add('Jobs & saved deliverables',data.jobs.items.map(j=>searchResult(j.title,j.employee+' · '+(j.state==='needs_review'?(j.human_review==='passed'?'Accepted':j.human_review==='failed'?'Rejected':'Saved draft'):j.state)+' · '+time(j.at),
     ()=>{win.location.assign('/workforce-review.html#job-'+j.id);},j.file_sha?{label:'File',action:()=>{fileSearch.value=j.id.slice(0,80);navigate('files');void openPreview({id:j.id,title:j.title,bytes:j.file_bytes,digest:j.file_sha,href:'/api/hud/workforce/artifact/'+j.id+'/'+j.file_sha},null);}}:null)),data.jobs.more);
   add('Employee records',data.employees.items.map(e=>searchResult(e.name,e.recorded_jobs+' recorded jobs · not active status',()=>{navigate('work');if(![...employeeSelect.options].some(x=>x.value===e.name)){const option=make(doc,'option','',e.name);option.value=e.name;employeeSelect.append(option);}employeeSelect.value=e.name;updateTimeline();})),data.employees.more);
   add('Saved images',data.images.items.map(x=>searchResult(x.prompt,x.width+' × '+x.height+' · '+time(x.finished_at),()=>{selectedConcept=x.id;navigate('creative');void showConcept(x);})),data.images.more);
   add('Hosted model records',data.models.items.map(x=>searchResult(x.model,x.provider+' · '+(x.source==='catalog'?'Saved catalog':'Recorded usage')+' · not eligibility',()=>{navigate('network');directory.open=true;atlas.select(x.provider==='cloudflare-ai'?'cloudflare':x.provider);atlas.openModels(x.model,x.source==='logged'?'logged':'catalog');void refresh();})),data.models.more);
   const total=['projects','knowledge','jobs','employees','images','models'].reduce((n,k)=>n+data[k].items.length,0);
   findStatus.textContent=(total?total+' private matches'+(data.model_observed_at?' · catalog read '+time(data.model_observed_at):' · no hosted model catalog reading'):'No matching private records'+(data.model_observed_at===null?' · no hosted model catalog reading':'')+'.')+(data.knowledge_available===false?' · Project knowledge search unavailable':'');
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
 let current='overview',pending=null,destroyed=false;
 function setWorkspaceLocation(id,replace=false){
  const hash='#workspace='+id;if(win.location.hash===hash)return;
  try{const url=new URL(win.location.href);url.hash=hash;win.history[replace?'replaceState':'pushState'](null,'',url.href);}catch{}
 }
 function navigate(id,preferredRoute=null,rememberLocation=true){
  if(!views.has(id))return;
  if(rememberLocation&&current!==id)setWorkspaceLocation(id);

  if(current==='network'&&id!=='network'){clearLiveRoutes();clearAdmission();if(usageRefreshCtl){usageRefreshCtl.abort();usageRefreshCtl=null;usageEpoch++;refreshProviderButton.disabled=false;}usageRefreshStatus.hidden=true;}
  if(current==='ai'&&id!=='ai'){leaveFocusedChat();aiPromptNotice.hidden=true;aiPromptNotice.textContent='';}
  if(current==='projects'&&id!=='projects'&&sourceCtl)resetSource();
  if(current==='creative'&&id!=='creative'){conceptCtl?.abort();win.clearTimeout(conceptTimer);clearConceptPreview();selectedConcept=null;clearAudioTool();}
  if(current==='files'&&id!=='files'){ownerCtl?.abort();ownerCtl=null;ownerRows.replaceChildren();ownerReady=false;closeOwnerPreview();ownerFormState();toolFilesCtl?.abort();toolFilesCtl=null;fileController?.abort();fileController=null;win.clearTimeout(fileTimer);closePreview();}
  current=id;root.dataset.rwView=id;for(const [name,section] of views)section.hidden=name!==id;
  for(const [name,b] of navButtons){b.setAttribute('aria-current',name===id?'page':'false');b.classList.toggle('selected',name===id);}paintDock();
  place.textContent=titles[id][0];h1.textContent=titles[id][0];sub.textContent=titles[id][1];sub.hidden=!titles[id][1];
  if(main.scrollTop>0)main.scrollTo({top:0,behavior:'auto'});
  if(id==='ai'){
   let mounted=false;try{mounted=mountChat?.(aiMount,preferredRoute,preparePrivateTextFromChat)===true;}catch{}
   aiFallback.hidden=mounted;if(mounted)focusMountedChat();
  }
  if(id==='network'){void loadLiveRoutes();void loadAdmission();}
  if(id==='website'){void loadWebsite();void loadDiscovery();}
  if(id==='projects'){renderEngineering();void loadProjects();}
  if(id==='creative'){conceptStack=[null];void loadConcepts();}
  if(id==='files'){fileStack=[null];void loadFiles();void loadToolReports();void loadOwnerFiles();}
 }
 function renderLedger(box,model){
  box.replaceChildren();
  const live=make(doc,'p','rw-ledger-state',model?model.enabled?'Dispatch enabled · provider checks apply':'STOP active · no new claims':'Workforce status unavailable');
  live.dataset.state=model?model.enabled?'enabled':'stopped':'unknown';box.append(live);
  const values=make(doc,'div','rw-metrics');
  for(const [key,label] of [['queued','Queued'],['running','In flight*'],['reviews','Review']]){
   const m=metric(doc,label);m.value.textContent=showCount(model?.[key]??null);values.append(m.root);
  }
  box.append(values);
  if(model?.transport==='hosted_omniroute'){
   const contact=make(doc,'p','rw-contact',model.contact==='fresh'?'Hosted worker connected':
    model.contact==='stale'?'Hosted worker contact stale':'Hosted worker contact unknown');
   contact.dataset.state=model.contact;contact.prepend(make(doc,'i','rw-dot'));box.append(contact);
   if(model.contactAt!==null)box.append(make(doc,'p','rw-source','Private contact '+time(model.contactAt)+' · not proof of inference.'));
  }else if(model?.transport==='direct_gemini')box.append(make(doc,'p','rw-contact','Direct Cloudflare execution'));
  if(model?.recurring!==null&&model?.recurring!==undefined)box.append(make(doc,'p','rw-source',model.recurring?'Recurring work authorized':'Recurring work not authorized'));
  box.append(make(doc,'p','rw-source',model?'D1 readback · '+time(model.observedAt)+' · *includes uncertain jobs.':'No inferred job counts.'));
 }
 function updateLedger(ledger){
  if(controlConfirmed!==null&&ledger?.enabled!==controlConfirmed){controlConfirmed=null;controlNote='';}
  renderLedger(overviewLedger,ledger);renderLedger(workLedger,ledger);
  const next=workforceNext(ledger);overviewTitle.textContent=next.title;overviewDetail.textContent=next.detail;
  overviewReview.textContent=workReview.textContent=next.action+' →';overviewReview.href=workReview.href=next.href||'/workforce-review.html';
  statusPill.textContent=ledger?(ledger.enabled?'Dispatch enabled':'STOP active'):'Status unavailable';
  statusPill.dataset.state=ledger?ledger.enabled?'enabled':'stopped':'unknown';
  readContact.value.textContent=ledger?.contact==='fresh'?'Connected':ledger?.contact==='stale'?'Stale':ledger?.transport==='direct_gemini'?'Cloud':'Unknown';
  readContactSub.textContent=ledger?.contact==='fresh'?'Worker contact only':ledger?.contact==='stale'?'Last contact not current':'No confirmed hosted contact';
  attention.dataset.state=ledger?ledger.enabled?'enabled':'stopped':'unknown';
  reviewBadge.hidden=false;reviewBadge.textContent=ledger?ledger.reviews+' review'+(ledger.reviews===1?'':'s')+' · '+(ledger.enabled?'Enabled':'STOP'):'Review / STOP';latestLedger=ledger;assignmentControls();paintControls();renderCapabilities();
 }
 function renderEngineering(){
  let e=null,m=null;try{const state=getEngineering();e=engineeringEvidence(state);m=engineeringMission(state,now());}catch{}
  renderMission(m);
  for(const [key,m] of engMetrics)m.value.textContent=showCount(e?.counts[key]??null);latestEngineering=e;renderCapabilities();
 }
 function updateUsage(report){
  const m=atlas.update(report);
  const inventory=m.connectionInventory;
  connectionMeta.hidden=!inventory;
  connectionMeta.textContent=inventory?inventory.configured+'/9 providers configured · '+inventory.enabled+' with enabled connections'+
    (inventory.enabledUnknown?' · '+inventory.enabledUnknown+' enabled states unknown':'')+' · Last checked '+time(inventory.observedAt)+' · Separate from live model eligibility.':'';
  directorySummary.textContent=inventory?'Connections & model catalog · '+inventory.configured+'/9 configured':'Connections & model catalog · 9 planned';
  calls.value.textContent=showCount(m.attempts);ok.value.textContent=showCount(m.successes);
  coverage.value.textContent=m.observedAt?m.reported+'/9':'—';
  const measured=measuredHostedLimits(m,now());
  readAI.value.textContent=measured.length?String(measured.length):'None';
  readAISub.textContent=measured.length?'Current account readings':'No exact hosted reading';
  const signature=JSON.stringify(measured);
  if(measuredSignature!==signature){measuredSignature=signature;allowanceRows.replaceChildren(...measured.map(q=>{
   const tile=make(doc,'article','rw-measured'),title=make(doc,'h3','',q.name+' · '+q.label);
   const value=make(doc,'strong','rw-measured-value',q.left.toLocaleString('en-US',{maximumFractionDigits:2})+' / '+q.total.toLocaleString('en-US',{maximumFractionDigits:2})+(q.currency?' '+q.currency:'')+' left');
   const meter=make(doc,'meter','rw-measured-meter');meter.min=0;meter.max=q.total;meter.value=q.left;meter.setAttribute('aria-label',q.name+' '+q.label+' remaining');
   tile.append(title,value,meter,make(doc,'small','rw-source',q.used.toLocaleString('en-US',{maximumFractionDigits:2})+' used · '+(q.reset===null?'Reset not reported':'Reset '+time(q.reset))+' · Read '+time(q.observedAt)));return tile;
  }));}
  allowanceMeta.textContent=measured.length?'Verified account readings only; availability for a particular model remains separate.':'No current exact hosted allowance reported. Cloud refreshes automatically when dispatch is enabled.';
  networkSummary.hidden=m.attempts===null;
  networkCalls.value.textContent=calls.value.textContent;networkSuccess.value.textContent=ok.value.textContent;networkCoverage.value.textContent=coverage.value.textContent;
  usageMeta.textContent=m.observedAt?(m.fresh?'Hosted log · ':'Saved hosted log · dated · ')+time(m.observedAt)+' · '+m.coverage+' coverage':'No hosted reading. Open Cloud usage to refresh as owner.';
  status.textContent=m.observedAt?(m.fresh?'Usage reports':'Dated usage reports')+' · '+m.reported+'/9':'Usage reports unavailable';latestUsage=m;renderCapabilities();return m;
 }
 async function refresh(){
  if(destroyed||pending||doc.hidden)return;
  pending=new AbortController();const signal=pending.signal,epoch=controlEpoch,readingEpoch=usageEpoch;
  const timer=win.setTimeout(()=>pending?.abort(),10000);
  try{
   // Workforce controls must not wait for a slower usage catalog.
   await Promise.allSettled([
    Promise.resolve().then(()=>readWorkforce(signal)).then(
     value=>{if(!destroyed&&!controlBusy&&epoch===controlEpoch){updateLedger(workforceEvidence(value,now()));renderRuntime(runtimeEvidence(value,now()));updateTimeline(workforceTimeline(value,now()));}},
     ()=>{if(!destroyed&&!controlBusy&&epoch===controlEpoch){updateLedger(null);renderRuntime(null);updateTimeline(null);}}),
    typeof readWorkforceOwner==='function'?Promise.resolve().then(()=>readWorkforceOwner(signal)).then(value=>{if(!destroyed&&!controlBusy&&epoch===controlEpoch){controlsOwner=value?.owner_authenticated===true;ownerSessionKnown=typeof value?.owner_authenticated==='boolean'&&typeof value?.configured==='boolean';ownerAccessConfigured=value?.configured===true;paintControls();resultControls();}},()=>{if(!destroyed&&!controlBusy&&epoch===controlEpoch){controlsOwner=false;ownerSessionKnown=false;ownerAccessConfigured=false;paintControls();resultControls();}}):Promise.resolve(),
    Promise.resolve().then(()=>readHostedUsage(signal)).then(
     value=>{if(!destroyed&&!usageRefreshCtl&&readingEpoch===usageEpoch)updateUsage(value);},
     ()=>{if(!destroyed&&!usageRefreshCtl&&readingEpoch===usageEpoch)updateUsage(null);})
   ]);
   if(!destroyed){renderEngineering();if(current==='network')void loadAdmission();}
  }finally{win.clearTimeout(timer);pending=null;}
 }
 updateLedger(null);renderRuntime(null);updateTimeline(null);renderEngineering();updateUsage(null);
 navigate(workspaceViewFromHash(win.location.hash),null,false);
 // Browser history returns to the previous section without rebuilding the
 // private app, reloading a draft, or submitting anything. A modal remains
 // active if the browser changes history while an edit/decision is underway.
 const followWorkspaceLocation=()=>{
  const id=workspaceViewFromHash(win.location.hash);if(id===current)return;
  if(root.querySelector('dialog[open]')||doc.querySelector('#screen:not([hidden])')){setWorkspaceLocation(current,true);return;}
  navigate(id,null,false);
 };
 win.addEventListener('popstate',followWorkspaceLocation);win.addEventListener('hashchange',followWorkspaceLocation);
 const visible=()=>{if(!doc.hidden)void refresh();};
 doc.addEventListener('visibilitychange',visible);
 const poll=win.setInterval(()=>void refresh(),intervalMs);void refresh();
 return {navigate,refresh,updateUsage,getView:()=>current,destroy(){
   destroyed=true;resultCtrl?.abort();controlCtl?.abort();assignCtrl?.abort();assignCtrl=null;clearLiveRoutes();clearAdmission();providerPauseCtl?.abort();usageRefreshCtl?.abort();ownerCtl?.abort();ownerMutation?.abort();closeOwnerPreview();pendingOwnerFile=null;pendingOwnerText=null;reportCtl?.abort();toolFilesCtl?.abort();discoveryCtl?.abort();sourceCtl?.abort();leaveFocusedChat();pending?.abort();websiteController?.abort();closeSearch();doc.removeEventListener('keydown',shortcut);projectRead?.abort();projectListController?.abort();projectArtifactRead?.abort();assignmentCtl?.abort();knowledgeCtl?.abort();conceptCtl?.abort();win.clearTimeout(conceptTimer);clearConceptPreview();clearAudioTool();fileController?.abort();closePreview();win.clearTimeout(fileTimer);win.clearInterval(poll);doc.removeEventListener('visibilitychange',visible);win.removeEventListener('popstate',followWorkspaceLocation);win.removeEventListener('hashchange',followWorkspaceLocation);root.remove();
 }};
}
