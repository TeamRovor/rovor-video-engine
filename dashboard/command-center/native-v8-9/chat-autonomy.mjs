export function mountPremiumChatStyle(doc){if(!doc?.head||doc.getElementById('rovor-premium-execution-style'))return;const style=doc.createElement('style');style.id='rovor-premium-execution-style';style.textContent="\n/* Ask ROVOR: quiet chat surfaces and real execution stages, no decorative telemetry. */\nbody.rw-active .rw #rvc.rw-chat-focused[data-workspace=true] #rvc-log{background:#0b0e12!important}\nbody.rw-active .rw #rvc.rw-chat-focused[data-workspace=true] header{background:#14181e!important;border-bottom:1px solid #303943!important}\nbody.rw-active .rw #rvc.rw-chat-focused[data-workspace=true] form{background:#1a2028!important;border:1px solid #414b59!important;box-shadow:0 4px 16px #0004,inset 0 1px #ffffff0c!important}\nbody.rw-active .rw #rvc.rw-chat-focused[data-workspace=true] .rvc-user .rvc-message-body{background:#253342!important}\n@media(min-width:881px){body.rw-active .rw[data-rw-view=ai] #rvc.rw-chat-focused[data-workspace=true]{border:1px solid #303943!important;border-radius:22px!important;overflow:hidden;box-shadow:0 14px 36px #0003!important}}\n#rvc .ask-step{display:grid;gap:12px;padding:15px;margin:6px 0 12px;border:1px solid #a5d8fa32;border-radius:18px;background:#14181e;color:#f1f4f8}\n#rvc .ask-step-head{display:flex;align-items:center;gap:12px}\n#rvc .ask-step-head>svg{width:34px;height:34px;flex:none;padding:7px;border:1px solid #9cd8ff48;border-radius:11px;background:#a4d7ff12;color:#b3dfff}\n#rvc .ask-step-copy,#rvc .ask-stage-copy{display:grid;gap:3px;min-width:0}\n#rvc .ask-step-copy small{font-size:10px;letter-spacing:.12em;color:#a8c4d8}\n#rvc .ask-stage-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;list-style:none;padding:0;margin:0}\n#rvc .ask-stage{display:flex;align-items:center;gap:6px;padding:8px;border-radius:11px;background:#ffffff08;color:#c1cdd8;min-width:0}\n#rvc .ask-stage>svg{width:19px;height:19px;flex:none}\n#rvc .ask-stage strong{font-size:12px;overflow-wrap:anywhere}#rvc .ask-stage small{font-size:10px;color:#b6c8d8}\n#rvc .ask-stage[data-state=done]{color:#9ae6cc}#rvc .ask-stage[data-state=active]{background:#70b9ee24;color:#d6efff;outline:1px solid #a5d8fa44}\n@media(max-width:560px){#rvc .ask-stage-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}\n#rvc .ask-execution-details{min-width:0;width:100%;border-top:1px solid #b2d9f529}\n#rvc .ask-execution-details[hidden]{display:none!important}\n#rvc .ask-execution-details>summary{box-sizing:border-box;min-height:44px;padding:12px 8px;color:#b2d9f5;font:550 14px/20px system-ui;cursor:pointer;touch-action:manipulation;border-radius:10px}\n#rvc .ask-execution-details>summary:focus-visible{outline:2px solid #b2d9f5;outline-offset:-2px}\n#rvc .ask-execution-details[open]>summary{margin-bottom:7px}\n#rvc .ask-live-file-link{display:flex;align-items:center;min-height:44px;overflow-wrap:anywhere}\n";doc.head.append(style);}
function stageEl(doc,tag,cls,text){const e=doc.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;}
function stageIcon(doc,path){if(typeof doc.createElementNS!=='function'){const mark=doc.createElement('span');mark.setAttribute('aria-hidden','true');return mark;}const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');const p=doc.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);return svg;}
const liveStatusIcons=Object.freeze({
 checking:{path:'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M16 16l5 5',color:'#b2d9f5'},
 queued:{path:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z M12 6v6l4 2',color:'#b2d9f5'},
 running:{path:'M3 12h4l3-6 4 12 3-6h4',color:'#b2d9f5'},
 review:{path:'M12 3l8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6l8-3z M8 12l3 3 5-6',color:'#b2d9f5'},
 complete:{path:'M5 12l5 5L20 7',color:'#a1dfc5'},
 paused:{path:'M8 5v14M16 5v14',color:'#ffb7b0'},
 attention:{path:'M12 4l10 17H2L12 4z M12 10v4 M12 17v.1',color:'#edc28e'},
 idle:{path:'M4 9h16v11H4z M7 9V5h10v4 M9 14h6',color:'#aeb9c5'}
});
function updateLiveStatusIcon(icon,state){
 const design=liveStatusIcons[state]||liveStatusIcons.checking;
 if(icon.dataset.state===state)return;
 icon.dataset.state=state;icon.querySelector?.('path')?.setAttribute('d',design.path);icon.style.color=design.color;
}

// Status stages are derived from real dispatch/execution receipts, not timers.
export function ownerExecutionStages(phase){
 const current={dispatching:0,submitted:1,running:2,verifying:3,complete:4}[phase];
 if(!Number.isInteger(current))return [];
 return ['Request','Assign','Create','Verify & deliver'].map((title,index)=>({title,state:index<current?'done':index===current?'active':'waiting'}));
}
export function mountExecutionStages(doc,phase){
 const stages=ownerExecutionStages(phase);if(!stages.length)return null;
 const grid=stageEl(doc,'ol','ask-stage-grid');grid.style.cssText='display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,126px),1fr));min-width:0;width:100%;max-width:100%;align-items:stretch';const paths=['M4 4h16v12H9l-5 4z','M12 3v6m-7 4h14M5 13v6h4m10-6v6h-4M12 9v10','M4 20l4-1L21 6l-3-3L5 16z M14 7l3 3','M5 12l5 5L20 7'];
 stages.forEach(({title,state},n)=>{const li=stageEl(doc,'li','ask-stage'),caption=stageEl(doc,'span','ask-stage-copy');li.dataset.state=state;if(state==='active')li.setAttribute('aria-current','step');caption.append(stageEl(doc,'strong','',title),stageEl(doc,'small','',state==='done'?'Complete':state==='active'?'In progress':'Waiting'));li.append(stageIcon(doc,state==='done'?'M5 12l5 5L20 7':paths[n]),caption);grid.append(li);});return grid;
}
// Keep the disclosure itself mounted so phase changes do not close it or
// remove keyboard focus from its summary. Native details is accessible and
// requires no custom gesture, animation or simulated percentage.
function executionDisclosure(doc){
 const element=stageEl(doc,'details','ask-execution-details'),summary=stageEl(doc,'summary','','Execution steps'),body=stageEl(doc,'div','ask-execution-details-body');
 element.append(summary,body);element.hidden=true;let current=null;
 return {element,update(phase){
  if(phase===current)return;current=phase;
  const stages=ownerExecutionStages(phase),grid=mountExecutionStages(doc,phase);body.replaceChildren();element.hidden=!grid;
  if(grid){const completed=stages.filter(x=>x.state==='done').length;summary.textContent='Execution steps · '+completed+' of '+stages.length+' complete';body.append(grid);}
 }};
}
export function renderOwnerExecutionStep(node,phase,kind){
  const doc=node.ownerDocument;
  const title={html:'Website',csv:'Spreadsheet',svg:'Artwork'}[kind]||'File';
  const steps={
   dispatching:['Sending request','M3 11L21 3l-7 18-3-8z M11 13L21 3'],
   submitted:[title+' queued','M5 3h14M5 21h14M7 3v5l10 8v5M17 3v5L7 16v5'],
   running:['Creating '+title.toLowerCase(),'M4 20l4-1L21 6l-3-3L5 16z M14 7l3 3'],
   verifying:['Verifying '+title.toLowerCase(),'M12 2l8 3v7q0 6-8 10-8-4-8-10V5z M8 11l3 3 5-5'],
   complete:[title+' ready','M3 12l6 6L21 6'],
   inspected:['Website check complete','M12 2l8 3v7q0 6-8 10-8-4-8-10V5z M8 11l3 3 5-5'],
   uncertain:['Awaiting confirmation','M3 5v6h6 M3 11a9 9 0 1 1 2 7'],
   failed:['Could not finish','M12 4v10 M12 18v2'],
   expired:['Download expired','M12 4v10 M12 18v2']
  };
  if(!Object.hasOwn(steps,phase))return;
  const [label,path]=steps[phase],step=stageEl(doc,'div','ask-step'),head=stageEl(doc,'div','ask-step-head'),copy=stageEl(doc,'div','ask-step-copy');step.style.cssText='display:grid!important;grid-template-columns:minmax(0,1fr);align-items:stretch;width:100%;box-sizing:border-box';
  step.dataset.phase=phase;copy.setAttribute('role','status');copy.setAttribute('aria-atomic','true');
  copy.append(stageEl(doc,'strong','',label));head.append(stageIcon(doc,path),copy);step.append(head);
  if(kind){const disclosure=executionDisclosure(doc);disclosure.update(phase);if(!disclosure.element.hidden)step.append(disclosure.element);}node.prepend(step);
 }
// A broad command is real project work, not a cosmetic HUD-only scan.
// Explicit engineering repair prompts retain the existing source workflow.
const SOURCE=/\b(?:hud|github|repository|source code|interface)\b/i;
export async function runAutonomyCommand(text,fetcher=fetch){
 const source=SOURCE.test(text),options={method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'}};
 const submit=()=>fetcher('/api/hud/chat/evolve',{...options,cache:'no-store',body:JSON.stringify({confirm:source?'continue_public_hud_improvements_v1':'continue_public_business_work_v1'}),signal:AbortSignal.timeout(30000)});
 let r=await submit(),d=await r.json();
 // Existing signed-in chat sessions need one request. Only a definitive
 // missing-session rejection occurs before execution and permits renewal.
 if(r.status===403&&d.error==='chat_session_required'){
  const ready=await fetcher('/api/hud/chat/ready',{...options,body:'{"workspace_action":true}',signal:AbortSignal.timeout(8000)});
  if(!ready.ok||(await ready.json()).workspace_ready!==true)return {error:'I couldn’t verify your workspace session.'};
  r=await submit();d=await r.json();
 }
 if(!r.ok)return {error:d.error==='workforce_stopped'?'STOP is active. Type Start workforce to resume authorized work.':d.error==='standing_authorization_inactive'?'The recurring work window is inactive.':'Autonomous work was not confirmed. Your instruction is preserved.'};
 if(d.inference_started!==false||d.mac_required!==false)throw Error('autonomy_unconfirmed');
 if(source){
  const messages={already_working:'The workforce is handling an exact HUD change. No duplicate assignment was created.',awaiting_review:'A real source change is undergoing independent review.',queued:'An approved HUD improvement is queued. The cloud workforce will continue.',outcome_unknown:'An existing source attempt has an unknown outcome. No blind retry was started.',recently_scanned:'The source scanner checked recently; no duplicate scan was started.',waiting:'The existing source lane is occupied or awaiting its safe handoff.',no_new_exact_candidate:'The approved HUD source was checked. No additional exact repair was queued.'};
  if(d.source!=='authorized_hud_autonomy'||!Object.hasOwn(messages,d.state)||d.job_id!==null&&!/^gc-patch-src-[a-f0-9]{40}$/.test(d.job_id||''))throw Error('autonomy_unconfirmed');
  return {source:true,text:messages[d.state],job:d.job_id,queued:d.state==='queued'};
 }
 const known=n=>n===null||Number.isSafeInteger(n)&&n>=0&&n<=100;
 const diagnosticNames={supervisor_review_unconfirmed:'internal supervisor review',template_recovery_unconfirmed:'recovered file validation',motion_portfolio_unconfirmed:'motion portfolio assembly',project_actions_unconfirmed:'private file checks',objective_replenishment_unconfirmed:'project queue',website_quality_unconfirmed:'website review',system_project_unconfirmed:'system project',client_operations_unconfirmed:'client delivery project',client_operations_authorization_unconfirmed:'client project authorization',client_operations_lookup_unconfirmed:'client project lookup',client_operations_candidate_unconfirmed:'client result selection',client_operations_artifact_read_unconfirmed:'client result read',client_operations_artifact_digest_unconfirmed:'client result verification',client_operations_prepare_unconfirmed:'client project preparation',client_operations_batch_unconfirmed:'client project write',client_operations_readback_unconfirmed:'client project readback',client_operations_link_unconfirmed:'client result linkage',client_operations_next_unconfirmed:'client delivery assignment',initial_business_unconfirmed:'initial business assignment',quality_review_unconfirmed:'quality review',next_business_unconfirmed:'next project assignment',website_repair_unconfirmed:'website repair',research_next_unconfirmed:'research',project_status_unconfirmed:'project status',project_results_unconfirmed:'project results',review_status_unconfirmed:'review status',terminal_status_unconfirmed:'terminal status'};
 const errors=d.stage_errors??[];
 if(d.source!=='authorized_business_autonomy'||typeof d.project_present!=='boolean'&&d.project_present!==null||!['queued','already_working','project_created','waiting','no_current_project','partial','waiting_capacity'].includes(d.state)||![d.active_jobs,d.active_terminal,d.saved_project_results].every(known)||!Array.isArray(errors)||errors.length>16||errors.some(e=>!Object.hasOwn(diagnosticNames,e)))throw Error('business_autonomy_unconfirmed');
 const labels={queued:'A real project assignment or independent review is queued. The VPS will execute it without another instruction.',already_working:'The workforce is already doing real project or terminal work. No duplicate assignment was created.',project_created:'The actual private project has been created from verified work.',waiting:'The current project has no additional ready task at this moment; the existing authorized workforce continues.',no_current_project:'No current verified business project is available yet; no placeholder task was fabricated.',partial:'Some business steps could not be confirmed; other authorized steps continued.',waiting_capacity:'The next client delivery assignment is saved in the queue. The existing rolling inference allowance is full; no inference has started. The VPS will dispatch it when capacity and a verified free route are available.'};
 const amount=(n,singular,plural)=>n===null?plural+' unknown':n+' '+(n===1?singular:plural);
 const providerLimited=d.throughput?.provider_limited===true;
 const brief=d.state==='already_working'?'The workforce is already working.':d.state==='waiting_capacity'?(providerLimited?'The next assignment is queued. It will start when a verified free provider is available.':'The next assignment is queued. It will start when the free inference allowance resets.'):d.state==='queued'?'The next assignment is queued for the workforce.':d.state==='project_created'?'The project is saved.':d.state==='waiting'?'No additional assignment is ready yet.':d.state==='partial'?'Some work went ahead, but a few steps could not be verified.':'No verified business project is ready yet.';
 const links=d.project_present?[{label:'Projects',href:'/#workspace=projects'}]:[];
 const actions=Array.isArray(d.project_actions)?d.project_actions.slice(0,4):[];
 const page=actions.find(a=>a?.action==='services'&&a.state==='verified');
 if(/^\/api\/hud\/projects\/website-preview\/a8c81b20-2dd6-4cf6-a839-881339d22901\/gc-biz-client-website-copy-(?:v1|schema-v1)\/[a-f0-9]{64}$/.test(page?.preview||'')){
  links.unshift({label:'Open website preview',href:page.preview});
 }
 const names={services:'Services page','copy-review':'Independent copy review',quote:'Quote workbook',handoff:'Delivery packet'};
 const knownStates=['ready','queued','executing','verified','waiting_for_review','blocked'];
 const summary=actions.filter(a=>a&&Object.hasOwn(names,a.action)&&knownStates.includes(a.state)&&typeof a.next_action==='string'&&a.next_action.length<=140)
  .map(a=>names[a.action]+' is '+a.state.replaceAll('_',' ')+'. '+a.next_action).join('\n');
 const stats=d.throughput;
 let pressure='',activity='';
 if(stats&&[stats.attempts,stats.background_attempts,stats.saved_outputs,stats.executing,stats.queued,stats.uncertain].every(n=>Number.isSafeInteger(n)&&n>=0)&&(stats.provider_limited===true||stats.overall_limit===48&&stats.background_limit===24)&&stats.background_attempts<=stats.attempts){
  activity='Workforce • '+stats.executing+' running, '+stats.queued+' queued, '+stats.uncertain+' unresolved.';
  pressure='Last 24 hours • '+stats.saved_outputs+' saved free outputs. '+(providerLimited?stats.attempts+' total workforce attempts, '+stats.background_attempts+' background; governed by verified free provider availability.':'Application attempts '+stats.attempts+'/48 overall, '+stats.background_attempts+'/24 background.');
  const at=stats.overall_slot||stats.background_slot;
  if(!providerLimited&&Number.isSafeInteger(at)&&at>stats.observed_at&&at<=stats.observed_at+86400001&&at<8640000000000000)
   pressure+=' Next '+(stats.overall_slot?'overall':'background')+' slot at '+new Date(at).toISOString().slice(0,19).replace('T',' ')+' UTC if no further attempts are made.';
 }
 const team=d.team_plan?.source==='reviewed_canonical_team_plan'&&Array.isArray(d.team_plan.assignments)?d.team_plan.assignments.filter(x=>x&&typeof x.employee==='string'&&typeof x.title==='string'&&x.title.length<=180&&['ready','queued','running','uncertain','needs_review','failed'].includes(x.state)).slice(0,8):[];
 const teamLines=team.map(x=>x.employee+' — '+x.title+' ('+(x.state==='ready'?'ready for a free worker slot':x.state==='needs_review'?'saved, verification pending':x.state)+').');
 const progress=team.length?'\n'+teamLines.slice(0,3).join('\n')+(team.length>3?'\n'+(team.length-3)+' more planned assignments in the full reading.':''):summary?'\n'+summary:'';

 const lead=activity&&['already_working','waiting_capacity','waiting','queued'].includes(d.state)
  ?activity+(d.state==='waiting_capacity'?(providerLimited?' Waiting for verified free provider availability.':' The application attempt limit is full.'):''):brief;
 const milestone=d.client_operations_state==='complete'&&!actions.length?' The client intake and delivery packet are saved.'
  :d.client_operations_state==='milestone_completed'?' A project milestone was saved.':'';
 const details=[activity?lead+'\n'+pressure:(d.state==='waiting_capacity'&&providerLimited?'The next client delivery assignment is saved in the queue. No model call has started; the VPS will dispatch when a verified free provider is available.':labels[d.state])];
 if(team.length)details.push('Verified canonical team assignments:',...teamLines);
 else if(summary)details.push(summary);
 const counts=[amount(d.saved_project_results,'project result with a saved receipt','project results with saved receipts')];
 if(!activity){
  counts.push(d.state==='waiting_capacity'&&known(d.queued_project_jobs)&&known(d.in_flight_project_jobs)
   ?amount(d.queued_project_jobs,'queued project job','queued project jobs')+' and '+amount(d.in_flight_project_jobs,'running or uncertain project job','running or uncertain project jobs')
   :amount(d.active_jobs,'active job','active jobs'));
 }
 counts.push(amount(d.active_terminal,'active terminal task','active terminal tasks'));
 details.push(counts.join(', ')+'.'+milestone);
 if(d.operations_project_present===true)details.push('Client Delivery Operations is available in Projects.');
 if(d.client_operations_adoption==='artifact_unverified')details.push('The saved client result could not be verified against its digest.');
 if(d.client_operations_adoption==='not_created')details.push('The client project admission did not produce a saved record.');
 if(d.client_operations_state==='result_needs_completion')details.push('The client file failed verification. Internal correction is needed before delivery.');
 if(errors.length)details.push('Could not verify '+errors.map(e=>diagnosticNames[e]).join(', ')+'.');
 const tw=d.terminal_work,terminal=tw&&[tw.running,tw.queued,tw.uncertain].every(n=>Number.isSafeInteger(n)&&n>=0)&&tw.running+tw.queued+tw.uncertain===d.active_terminal?tw:null;
 const terminalNames={website_starter_kit:'building a reusable website package',brand_asset_kit:'building a brand asset kit',brand_motion_clip:'rendering a brand motion clip',brand_raster_kit:'building a raster brand kit',orbital:'rendering an original Blender scene',character:'building an editable original 3D character',product_pedestal:'rendering an original product scene',editorial_tunnel:'rendering an original editorial scene',product_composite_handoff:'building the Blender-to-2D compositing handoff',product_motion:'rendering an original product animation',product_motion_portrait:'rendering a portrait product animation'};
 const terminalActivity=terminal?.running>0?(Object.hasOwn(terminalNames,terminal.current)?'ROVOR is '+terminalNames[terminal.current]+' in the cloud. It will appear in Files after verification.':'ROVOR has '+amount(terminal.running,'confirmed creative or technical job','confirmed creative or technical jobs')+' running in the cloud.'):null;
 if(terminalActivity&&!links.some(x=>x.href==='/#workspace=projects'))links.push({label:'Projects',href:'/#workspace=projects'});
 const wc=d.work_counts,actual=wc&&[wc.executing,wc.queued,wc.uncertain].every(n=>Number.isSafeInteger(n)&&n>=0)?wc:activity?stats:null;
 const ownerText=actual&&actual.executing>0
  ?'When you asked: '+amount(actual.executing,'assignment','assignments')+' in progress.'+(terminalActivity?' '+terminalActivity:' Current status is below.')
  :terminalActivity?terminalActivity
  :actual&&actual.queued>0?'When you asked: '+amount(actual.queued,'assignment','assignments')+' queued. Nothing is running yet. Current status is below.'
  :terminal?.queued>0?'ROVOR has '+amount(terminal.queued,'creative or technical job','creative or technical jobs')+' queued in the cloud. No render is confirmed running yet.'
  :actual&&actual.uncertain>0?'No assignment is confirmed running. Walter is responsible for recovery.'
  :terminal?.uncertain>0?'A creative or technical job needs confirmation. No render is confirmed running.'
  :d.state==='already_working'?'The workforce has active work. Walter will choose the next assignment.'
  :d.state==='queued'||d.state==='waiting_capacity'?'The next assignment is queued. Walter is responsible for getting it started.'
  :d.state==='project_created'?'A project was saved. Walter is responsible for selecting its next task.'
  :d.state==='partial'?'I could not verify every step. Walter is responsible for recovery.'
  :d.background_requested===true?'No new assignment is confirmed. Current workforce status is below.'
  :'Nothing new is running yet. Walter is responsible for finding the next useful assignment.';
 return {source:false,ownerText,brief:terminalActivity??lead+progress+milestone,text:details.join('\n'),links,queued:d.state==='queued'||d.state==='waiting_capacity'};
}


const teamNames=new Set(['Walter','Mike','Jane','Jesse','Gale','Gus','Saul','Hank']);
function liveWorkTitle(value){
 const t=String(value||'').trim().replace(/^(?:Correct )?(?:Walter|Mike|Jane|Jesse|Gale|Gus|Saul|Hank):\s*/i,'').replace(/^(?:Create|Build|Prepare|Draft|Write|Produce|Make|Generate|Design) (?:a |an |the )?(?:actual |reusable |editable )*/i,'');
 return t&&!/\b(?:password|api key|credential|secret|source commit|run id)\b|[{}<>]|[a-f0-9]{24,}/i.test(t)?t.slice(0,120):'Project assignment';
}
function recoveredAutonomyArtifact(record,now){
 if(/^service-catalog-/.test(record?.task_id||''))return null;
 // A separately verified deterministic recovery is a saved file, even
 // when the original employee model response failed. Do not relabel the
 // original attempt as accepted, and never display source IDs as copy.
 const recovered=record?.recovery;
 if(recovered&&['failed','needs_review'].includes(record.state)&&recovered.verified===true&&recovered.inference_used===false&&
  /^(?:gc-objective-[a-f0-9]{40}|gc-native-python-[a-f0-9]{32})$/.test(record.job_id||'')&&
  /^[a-f0-9]{32}$/.test(recovered.id||'')&&/^[a-f0-9]{64}$/.test(recovered.sha256||'')&&['html','csv'].includes(recovered.artifact_type)&&
  typeof recovered.title==='string'&&recovered.title.length>=3&&recovered.title.length<=180&&liveWorkTitle(recovered.title)!=='Project assignment'&&
  Number.isSafeInteger(recovered.bytes)&&recovered.bytes>0&&recovered.bytes<=22000&&Number.isSafeInteger(recovered.saved_at)&&recovered.saved_at>=now-86400000&&recovered.saved_at<=now+5000){
  const path=recovered.id+'/'+recovered.sha256,title=liveWorkTitle(recovered.title);
  return {state:recovered.review_state==='pending'?'review_pending':recovered.review_state==='changes_requested'?'changes_requested':'complete',recovered:true,reviewed:recovered.review_state==='accepted',key:path,title,links:[{label:'Download '+title,href:'/api/hud/tools/recovered-file/'+path,compactAction:true},...(recovered.artifact_type==='html'?[{label:'Open private preview',href:'/api/hud/tools/recovered-preview/'+path}]:[])]};
 }
 return null;
}
const mediaProjectId='1cefd927-4346-4b7e-8fe0-0c84b77a51a1';
export function clientMediaWorkbookLink(data,now=Date.now()){
 const p=data?.project,w=data?.media_workbook;
 if(data?.source!=='private_d1_project_library'||!Number.isSafeInteger(data.observed_at)||data.observed_at<=0||data.observed_at>now+60000||now-data.observed_at>300000||p?.id!==mediaProjectId||p.stage!=='active'||!Number.isSafeInteger(p.revision)||p.revision<1||
  w?.kind!=='verified_client_media_workbook'||w.project_id!==p.id||w.revision!==p.revision||w.source_count!==5||!Number.isSafeInteger(w.bytes)||w.bytes<1||w.bytes>250000||! /^[a-f0-9]{64}$/.test(w.sha256||'')||w.href!=='/api/hud/projects/client-media-workbook?id='+p.id+'&revision='+p.revision+'&sha256='+w.sha256)return null;
 return {label:'Download client media handoff workbook',href:w.href};
}
function autonomyArtifact(data,now){
 const record=data.objective_replenishment?.last_assignment||data.admission?.objective_replenishment?.last_assignment;
 if(/^service-catalog-/.test(record?.task_id||''))return null;
 const recovery=recoveredAutonomyArtifact(record,now);if(recovery)return recovery;
 const id=/^gc-native-python-([a-f0-9]{32})$/.exec(record?.job_id||'');
 if(!id||record.state!=='needs_review'||record.positive_zero_cost_receipt!==true||!Number.isSafeInteger(record.queued_at)||record.queued_at<now-86400000||record.queued_at>now+5000)return null;
 const row=data.items.find(x=>x?.id===record.job_id&&teamNames.has(x.employee));
 // Accepted files can sort behind fifty unresolved assignments. The exact
 // objective projection carries its own trusted display label independently.
 const employee=row?.employee??record.display_employee,name=row?.title??record.display_title;
 if(!teamNames.has(employee)||typeof name!=='string')return null;
 const title=employee+' · '+liveWorkTitle(name);
 if(record.artifact_state==='complete'&&record.artifact_verified===true&&['csv','html','svg'].includes(record.artifact_type)&&/^[a-f0-9]{64}$/.test(record.artifact_sha256||'')&&Number.isSafeInteger(record.artifact_bytes)&&record.artifact_bytes>0&&record.artifact_bytes<=22000){
  if(record.artifact_review_state!=='accepted')return {state:record.artifact_review_state==='changes_requested'?'changes_requested':'review_pending',title};
  const deliveryId=record.artifact_delivery_job_id===undefined?id:/^gc-native-python-([a-f0-9]{32})$/.exec(record.artifact_delivery_job_id||'');
  if(!deliveryId)return null;
  const path=deliveryId[1]+'/'+record.artifact_sha256;
  return {state:'complete',key:path,title,...(employee==='Walter'&&liveWorkTitle(name)==='Client asset release evidence register'?{offerMediaWorkbook:true}:{}),links:[{label:'Download '+title,href:'/api/hud/tools/python-file/'+path,compactAction:true},...(record.artifact_type==='html'?[{label:'Open private preview',href:'/api/hud/tools/python-preview/'+path}]:[])]};
 }
 return record.queued_at>=now-1800000&&['submitted','running','failed','uncertain','unknown'].includes(record.artifact_state)?{state:record.artifact_state,title}:null;
}
export function liveAutonomyReading(data,now=Date.now()){
 const a=data?.admission,h=data?.hosted_presence,recent=(v,age=90000)=>Number.isSafeInteger(v)&&v>0&&v>=now-age&&v<=now+5000;
 if(data?.source!=='existing_cloudflare_hud_gemini_workforce'||data.mac_required!==false||typeof data.enabled!=='boolean'||a?.source!=='read_only_private_D1'||!recent(a.observed_at)||
  ![a.queued_jobs,a.running_or_uncertain].every(x=>Number.isSafeInteger(x)&&x>=0&&x<=100)||!Array.isArray(data.items))return null;
 if(!data.enabled)return {state:'paused',title:'Workforce paused',detail:'STOP is active.'};
 if(h?.source!=='authenticated_private_hosted_policy'||h.contact_fresh!==true||!recent(h.last_contact_at,120000))return {state:'attention',title:'Connection not confirmed',detail:'No live assignment status can be verified.'};
 const result=autonomyArtifact(data,now),previous=recoveredAutonomyArtifact(data.objective_replenishment?.latest_recovery||a.objective_replenishment?.latest_recovery,now);
 const saved=result?.state==='complete'?{result}:previous?.state==='complete'?{result:previous}:{};
 const own=data.items.filter(x=>x&&teamNames.has(x.employee)&&['queued','running','uncertain'].includes(x.state));
 const running=own.find(x=>x.state==='running'),queued=own.find(x=>x.state==='queued');
 if(running&&a.running_or_uncertain>0)return {state:'running',title:'Working now',detail:running.employee+' · '+liveWorkTitle(running.title),...saved};
 if(a.running_or_uncertain>0)return {state:'attention',title:'Work awaiting confirmation',detail:'Walter is reconciling the actual result.',...saved};
 if(a.queued_jobs>0)return {state:'queued',title:'Ready for pickup',detail:queued?queued.employee+' · '+liveWorkTitle(queued.title):'An authorized assignment is saved.',...saved};
 if(result?.state==='complete')return {state:'complete',title:result.recovered?'Recovered file ready':'Latest file ready',detail:result.title+(result.recovered?(result.reviewed?' · Independently reviewed by Walter. No assignment is running.':' · Saved without another model request. No assignment is running.'):' · No other assignment confirmed running.'),result};
 if(result?.state==='changes_requested')return {state:'attention',title:'No revision currently running',detail:'A previous result was not approved. No correction is running or queued.',...saved};
 if(result?.state==='review_pending')return {state:'review',title:'Awaiting quality review',detail:result.title+' · File created; independent approval is still pending.',...saved};
 if(result?.state==='submitted'||result?.state==='running')return {state:'running',title:'Finishing the file',detail:result.title+' · Waiting for the verified file.',...saved};
 if(result?.state==='failed'||result?.state==='uncertain')return {state:'attention',title:'Internal correction needed',detail:result.title+' · No verified file yet.',...saved};
 if(previous?.state==='complete')return {state:'complete',title:'Recovered file ready',detail:previous.title+(previous.reviewed?' · Independently reviewed by Walter. No assignment is running.':' · Saved without another model request. No assignment is running.'),result:previous};
 if(previous?.state==='review_pending')return {state:'review',title:'Awaiting quality review',detail:previous.title+' · Independent approval is still pending.'};
 if(previous?.state==='changes_requested')return {state:'attention',title:'No revision currently running',detail:'A previous result was not approved. No correction is running or queued.'};
 const check=data.objective_replenishment?.last_check||a.objective_replenishment?.last_check;
 return {state:'idle',title:'No assignment running',detail:recent(check?.observed_at,180000)&&['already_attempted','no_fresh_approved_objective'].includes(check.result_state)?'No new approved assignment is ready. Walter is responsible for finding the next useful objective.':'The worker is connected. A new assignment has not yet been confirmed.'};
}
// A low-cost read-only companion to the existing scheduler. Old answers remain
// saved as originally received; this card labels its current live read.
// Keep foreground polling modest. Initial active work updates promptly; a
// long-running job continues at a slower cadence instead of freezing at 60s.
// Idle/completed work and connection recovery use a still slower read cadence.
export function autonomyRefreshDelay(state,attempts,failures=0){
 if(failures)return Math.min(60000,4000*2**Math.min(failures-1,4));
 if(state==='paused')return null;
 if(state==='running'||state==='queued'||state==='review')return attempts<5?4000:12000;
 return 30000;
}
export function mountAutonomyProgress(message,fetcher=fetch,{setTimer=setTimeout,clearTimer=clearTimeout,loadCards=()=>import('/ask-context.mjs')}={}){
 const doc=message?.ownerDocument,log=message?.closest('#rvc-log');if(!doc||!log||log.lastElementChild!==message||message.querySelector('.rvc-autonomy-live'))return;
 const make=(tag,text='')=>{const x=doc.createElement(tag);x.textContent=text;return x};
 const setText=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
 const card=make('section'),head=make('div'),mark=stageIcon(doc,liveStatusIcons.checking.path),copy=make('div'),source=make('small','Workforce · live status'),title=make('strong','Checking work'),detail=make('small','Refreshing current assignments.'),check=make('button','Refresh status'),resultHost=make('div'),disclosure=executionDisclosure(doc);
 card.className='rvc-autonomy-live ask-step';card.style.cssText='display:grid!important;grid-template-columns:minmax(0,1fr);align-items:stretch;width:100%;max-width:100%;min-width:0;box-sizing:border-box;font:14px/1.45 system-ui';
 head.className='ask-step-head';copy.className='ask-step-copy';copy.setAttribute('role','status');copy.setAttribute('aria-atomic','true');mark.setAttribute('aria-hidden','true');
 head.style.cssText='display:flex;align-items:center;gap:10px;min-width:0';mark.style.cssText='box-sizing:border-box;flex:none;width:36px;height:36px;padding:8px';updateLiveStatusIcon(mark,'checking');copy.style.cssText='display:grid;gap:3px;min-width:0';detail.style.cssText='color:#bdd2e4;overflow-wrap:anywhere;font-size:13px;letter-spacing:normal;text-transform:none';
 check.type='button';check.className='rvc-copy';check.hidden=true;check.style.minHeight='44px';copy.append(source,title,detail);head.append(mark,copy);resultHost.hidden=true;card.append(head,disclosure.element,resultHost,check);message.append(card);
 const IO=doc.defaultView?.IntersectionObserver;
 let timer=null,attempts=0,failures=0,busy=false,disposed=false,intersecting=!IO,lastSaved='',enhancing='',enhanced='',observer=null,mutation=null;
 const current=()=>!disposed&&message.isConnected&&log.lastElementChild===message;
 const visible=()=>current()&&!doc.hidden&&intersecting&&(!log.getClientRects||log.getClientRects().length>0);
 function cancel(){if(timer!==null){clearTimer(timer);timer=null;}}
 function suspend(){cancel();setText(source,'Workforce · last observed');}
 function dispose(){
  if(disposed)return;disposed=true;suspend();check.hidden=true;observer?.disconnect();mutation?.disconnect();
  doc.removeEventListener('visibilitychange',resume);doc.defaultView?.removeEventListener('pageshow',resume);
 }
 function clearSaved(){lastSaved=enhancing=enhanced='';resultHost.hidden=true;resultHost.replaceChildren();}
 function showSaved(saved){
  if(lastSaved!==saved.key){
   lastSaved=saved.key;enhancing=enhanced='';resultHost.hidden=false;resultHost.replaceChildren();
   // A verified exact download is usable immediately, even while the richer
   // preview module loads or if its rendering is interrupted.
   const link=make('a',saved.links[0].label);link.className='rvc-copy rvc-overview-action ask-live-file-link';link.href=saved.links[0].href;link.download='';resultHost.append(link);
  }
  if(enhancing===saved.key||enhanced===saved.key||!visible())return;
  enhancing=saved.key;
  void Promise.resolve().then(loadCards).then(m=>{
   if(!visible()||lastSaved!==saved.key)return;
   const rich=make('div');resultHost.append(rich);
   try{m.mountOwnerStatusCards(rich,'Last verified private deliverable',false,saved.links,'files');}
   catch{rich.remove?.();enhanced=saved.key;return;}
   resultHost.replaceChildren(rich);enhanced=saved.key;
   // The actual rights register is ready before the larger compiled
   // workbook check. Fetch the verified project pointer once, not on polls.
   if(saved.offerMediaWorkbook)void fetcher('/api/hud/projects?id='+mediaProjectId,{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():null).then(data=>{
    const link=clientMediaWorkbookLink(data);if(!link||!visible()||lastSaved!==saved.key)return;
    const a=make('a','Download combined Excel workbook');a.className='rvc-copy rvc-overview-action';a.href=link.href;a.download='';a.rel='noreferrer';resultHost.append(a);
   }).catch(()=>{});
  }).catch(()=>{if(lastSaved===saved.key)enhanced=saved.key;}).finally(()=>{if(enhancing===saved.key)enhancing='';});
 }
 function schedule(state){
  if(!current()){dispose();return;}
  if(!visible())return;
  const delay=autonomyRefreshDelay(state,attempts,failures);
  if(delay===null)return;
  cancel();timer=setTimer(()=>{timer=null;void read();},delay);
 }
 async function read(){
  if(!current()){dispose();return;}
  if(busy||!visible())return;busy=true;check.disabled=true;let state='attention',authDenied=false;
  try{
   const r=await fetcher('/api/hud/workforce/status',{method:'GET',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(6000)});
   authDenied=r.status===401||r.status===403;const v=r.ok?liveAutonomyReading(await r.json()):null;
   if(!visible())return;
   if(!v)throw Error('workforce_read_unconfirmed');
   state=v.state;failures=0;attempts++;
   card.dataset.state=state;setText(source,'Workforce · live status');setText(title,v.title);setText(detail,v.detail);
   updateLiveStatusIcon(mark,state);
   const phase=state==='complete'?'complete':state==='queued'?'submitted':state==='review'?'verifying':state==='running'?(v.title==='Finishing the file'?'verifying':'running'):'';
   disclosure.update(phase);if(phase)card.dataset.phase=phase;else delete card.dataset.phase;
   if(v.result)showSaved(v.result);else if(lastSaved&&state!=='paused'&&v.title!=='Connection not confirmed')clearSaved();
   check.hidden=['running','queued','review'].includes(state);setText(check,'Refresh status');
  }catch{
   if(!visible())return;
   failures++;attempts=0;card.dataset.state='attention';delete card.dataset.phase;disclosure.update('');
   if(authDenied)clearSaved();
   setText(source,'Workforce · last observed');updateLiveStatusIcon(mark,'attention');setText(title,'Live status unavailable');
   setText(detail,authDenied?'Access could not be confirmed. Your original request is preserved.':lastSaved?'Connection interrupted. The last verified file is still available.':'Connection interrupted. Your original request is preserved.');
   check.hidden=false;setText(check,'Try again');
  }finally{busy=false;check.disabled=false;}
  schedule(state);
 }
 function resume(){
  if(!current()){dispose();return;}
  if(!visible()){suspend();return;}
  cancel();attempts=0;void read();
 }
 doc.addEventListener('visibilitychange',resume);doc.defaultView?.addEventListener('pageshow',resume);
 if(IO){observer=new IO(entries=>{const e=entries.find(x=>x.target===card);if(!e)return;const was=intersecting;intersecting=e.isIntersecting;if(!current()){dispose();return;}if(!intersecting)suspend();else if(!was)resume();},{root:log,threshold:0});observer.observe(card);}
 const MO=doc.defaultView?.MutationObserver;
 if(MO){mutation=new MO(()=>{if(!current())dispose();});mutation.observe(log,{childList:true});}
 check.onclick=()=>{failures=0;resume();};void read();
 return {refresh:resume,dispose};
}
// Private exports reuse the authenticated project packet builder. Never cache bytes
// in a conversation or silently substitute a newer file for an earlier receipt.
const MAX_PROJECT_PACKET=20*1024*1024;
const packetIDs={website:'a8c81b20-2dd6-4cf6-a839-881339d22901',client:'1cefd927-4346-4b7e-8fe0-0c84b77a51a1'};
export async function prepareProjectZip(kind,previous=null,fetcher=fetch){
 if(!Object.hasOwn(packetIDs,kind))throw Error('unknown_project');
 const id=packetIDs[kind],opts={credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)};
 const detail=await fetcher('/api/hud/projects?id='+id,opts);
 if(!detail.ok)throw Error('project_unavailable');
 const data=await detail.json(),revision=data?.project?.revision;
 if(data?.source!=='private_d1_project_library'||data.project?.id!==id||!Number.isSafeInteger(revision)||revision<1||revision>10000)throw Error('project_unverified');
 if(previous&&previous.revision!==revision)throw Error('packet_changed');
 const file=await fetcher('/api/hud/projects/delivery-packet?id='+id+'&revision='+revision,{...opts,signal:AbortSignal.timeout(60000)});
 if(file.status===409)throw Error('packet_conflict');
 if(!file.ok||file.headers.get('Content-Type')!=='application/zip')throw Error('packet_unavailable');
 const declared=file.headers.get('Content-Length');
 if(declared!==null&&(!/^\d+$/.test(declared)||+declared<22||+declared>MAX_PROJECT_PACKET))throw Error('packet_invalid');
 const chunks=[],reader=file.body?.getReader();let length=0;
 if(!reader)throw Error('packet_invalid');
 try{for(;;){const next=await reader.read();if(next.done)break;length+=next.value.byteLength;if(length>MAX_PROJECT_PACKET)throw Error('packet_invalid');chunks.push(next.value);}}
 finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 if(declared!==null&&+declared!==length||bytes.length<22||bytes.length>MAX_PROJECT_PACKET||bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4)throw Error('packet_invalid');
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
 if(sha!==file.headers.get('X-ROVOR-Packet-SHA256'))throw Error('digest_mismatch');
 if(previous&&previous.sha!==sha)throw Error('packet_changed');
 return {bytes,receipt:{kind,revision,sha},filename:'rovor-'+kind+'-r'+revision+'.zip'};
}

export function zipButton(n,el,ref){
          const button=el('button',{type:'button',className:'rvc-copy',textContent:'Download verified ZIP'});
          button.style.cssText='min-height:44px;max-width:100%;white-space:normal';
          button.onclick=async()=>{
            button.disabled=true;button.textContent='Checking ZIP…';
            try{
              const file=await prepareProjectZip(ref.kind,ref);
              if(!button.isConnected)return;
              const url=URL.createObjectURL(new Blob([file.bytes],{type:'application/zip'}));
              const a=el('a',{href:url,download:file.filename});button.after(a);a.click();a.remove();
              setTimeout(()=>URL.revokeObjectURL(url),60000);button.textContent='Download verified ZIP';
            }catch(e){button.textContent=e.message==='packet_changed'?'Project changed. Request a fresh ZIP.':'Check ZIP again';}
            finally{button.disabled=false;}
          };n.append(button);
        }

export async function exportPacket(kind){
 const links=[{label:'Projects',href:'/#workspace=projects'}];
 try{
  const {receipt,bytes,filename}=await prepareProjectZip(kind);
  return {receipt,links,brief:filename+' is ready to download.',
   text:'Your verified project ZIP is ready to download. It includes the saved private working files. Nothing was sent or published.'};
 }catch{return {text:'Could not verify the current ZIP. Check the project and retry the export.',unavailable:true,links};}
}

// Keep local templates versioned with the application. Only literal cells are
// exported. A chat transcript can select a key but cannot supply cell data.
const studioSheets=new Map([
 ['client intake',[
  ['Section','Question','Client response','Follow-up owner'],
  ...[
   ['Contact','Who owns final approval and how can we reach them?'],
   ['Business','What do you sell and where do you serve customers?'],
   ['Audience','Who is your highest priority customer?'],
   ['Goal','What should a visitor do next?'],
   ['Measurement','What is the current conversion rate and the target?'],
   ['Scope','Which pages and languages are required for launch?'],
   ['Scope','Which forms, booking systems or integrations are essential?'],
   ['Content','Who supplies approved copy, photos and usage rights?'],
   ['Brand','Where are your approved logo, fonts and brand guidelines?'],
   ['Access','Who manages the domain and hosting? Invite collaborators separately.'],
   ['Delivery','What is the launch date and what depends on it?'],
   ['Budget','What spending range has been approved?'],
   ['Review','Who reviews the preview and by what date?'],
   ['Support','Who will own content updates after launch?']
  ].map(row=>[...row,'',''])
 ]],
 ['website launch',[
  ['Phase','Check','Pass criterion','Status','Owner','Evidence URL','Date'],
  ...[
   ['Prepare','Rollback','Backup restored successfully in staging'],
   ['Prepare','Content approval','Owner approved the final copy and licensed media'],
   ['Review','Mobile navigation','Menu and primary action work in portrait and landscape'],
   ['Review','Keyboard','Every control can be reached and has visible focus'],
   ['Review','Accessibility','Images have appropriate alt text and fields have labels'],
   ['Review','Forms','Test inquiry reaches intended inbox and errors are recoverable'],
   ['Review','Performance','Mobile load and layout stability meet the agreed budget'],
   ['Review','Links','All internal links resolve and missing pages return 404'],
   ['Review','Privacy','Consent controls match enabled analytics and approved policy'],
   ['Release','Domain','HTTPS works and alternate host redirects to canonical URL'],
   ['Release','Discovery','Public pages are indexable and sitemap resolves'],
   ['Release','Conversion','Production inquiry verified end to end'],
   ['Handoff','Ownership','Support contact, monitoring and rollback owner confirmed']
  ].map(row=>[...row,'Unchecked','','',''])
 ]],
 ['lead tracker',[
  ['Company','Contact','Email','Source','Service','Estimated value','Currency','Stage','Owner','Last contact','Next action','Follow-up date','Notes'],
  ...Array.from({length:25},()=>Array(13).fill(''))
 ]]
]);
export function mountWorksheet(node,key){
 const rows=studioSheets.get(key);
 if(!rows||rows.some(r=>r.length!==rows[0].length))throw Error('Unknown worksheet');
 const csv=rows.map(r=>r.map(cell=>'"'+cell.replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n';
 const make=tag=>node.ownerDocument.createElement(tag);
 const preview=make('details'),summary=make('summary'),list=make('ol'),download=make('button');
 preview.className='studio-preview';
 summary.textContent='Preview · '+(rows.length-1)+' rows';
 for(const line of key==='lead tracker'?rows[0]:rows.slice(1).map(row=>row.filter(Boolean).slice(0,3).join(' · '))){
  const item=make('li');item.textContent=line;list.append(item);
 }
 preview.append(summary,list);
 download.type='button';download.className='studio-download';download.textContent='Download CSV';
 download.onclick=()=>{
  const link=make('a');
  link.download='ROVOR-'+key.replaceAll(' ','-')+'.csv';
  link.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  node.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
 };
 node.append(preview,download);
}

