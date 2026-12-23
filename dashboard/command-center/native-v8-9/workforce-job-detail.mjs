// Read-only native inspection of an exact recent D1 job. Never guesses elapsed
// progress, claims an inference result, or changes queue/STOP.
const ID=/^[a-z0-9][a-z0-9-]{0,149}$/;
const validAt=(value,now)=>Number.isSafeInteger(value)&&value>0&&value<=now+5000;
const count=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000;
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
 return {job,observedAt:timeline.observedAt,times,rateLimited,reroutes,lastRefusal,retry};
}
export function mountWorkforceJobInspector({doc,win,root,make,button,linked,readWorkforce,now,validateTimeline,isDestroyed,openResult}){
 const dialog=make(doc,'dialog','rw-job-inspector');dialog.setAttribute('aria-label','Recorded employee assignment');
 const title=make(doc,'h2','','Assignment status'),close=button(doc,'Close',()=>stop(),'rw-button'),header=make(doc,'header','rw-assign-head');header.append(title,close);
 const state=make(doc,'p','rw-source'),rows=make(doc,'div','rw-tool-list'),message=make(doc,'p','rw-source');message.setAttribute('role','status');
 const refresh=button(doc,'Refresh recorded status',()=>void read(),'rw-button'),result=button(doc,'Open result',()=>openCurrent(),'rw-button rw-primary');result.hidden=true;result.dataset.jobInspectorResult='true';
 const desk=linked(doc,'Open complete review desk','/workforce-review.html','rw-button');
 const actions=make(doc,'div','rw-actions');actions.append(refresh,result,desk);dialog.append(header,state,rows,message,actions);root.append(dialog);
 let selected=null,current=null,trigger=null,ctl=null,busy=false,epoch=0;
 const showTime=v=>new Date(v).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'});
 function paint(info){
  rows.replaceChildren();current=info?.job??null;result.hidden=!current||!(current.saved||current.queueCancellable);
  if(!info){state.textContent='Current exact assignment unavailable.';message.textContent='This bounded recent ledger cannot confirm the assignment. Open the complete review desk.';return;}
  state.textContent=info.job.employee+' · '+info.job.label;
  const fields=Object.entries(info.times).map(([label,at])=>[label,showTime(at)]);
  if(info.rateLimited!==null&&info.rateLimited>0)fields.push(['Recorded rate-limit refusals',String(info.rateLimited)]);
  if(info.reroutes!==null&&info.reroutes>0)fields.push(['Recorded reroutes',String(info.reroutes)]);
  if(info.lastRefusal!==null)fields.push(['Last refusal',showTime(info.lastRefusal)]);
  if(info.retry!==null)fields.push([info.retry>now()?'Recorded retry not before':'Recorded retry window passed',showTime(info.retry)]);
  if(info.job.usage)fields.push(['Recorded provider',info.job.usage.provider+'/'+info.job.usage.model],['Recorded tokens',info.job.usage.input+' input / '+info.job.usage.output+' output']);
  for(const [label,value] of fields){const row=make(doc,'div','rw-tool-row');row.append(make(doc,'strong','',label),make(doc,'span','',value));rows.append(row);}
  result.textContent=info.job.queueCancellable&&!info.job.saved?'Open queue controls':'Open saved result';
  message.textContent='Exact private ledger read '+showTime(info.observedAt)+'. No new job or inference started.';
 }
 async function read(){
  if(!selected||!dialog.open||busy||typeof readWorkforce!=='function')return;
  const currentEpoch=++epoch,control=new AbortController();ctl=control;busy=true;refresh.disabled=true;message.textContent='Reading exact recorded assignment…';
  const timer=win.setTimeout(()=>control.abort(),10000);
  try{const d=await readWorkforce(control.signal);if(dialog.open&&!isDestroyed()&&epoch===currentEpoch&&ctl===control)paint(workforceJobDetails(d,selected,now(),validateTimeline));}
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
  selected={id:job.id,title:job.title,employee:job.employee};trigger=from;title.textContent=job.title;
  desk.href='/workforce-review.html#job-'+job.id;state.textContent=job.employee+' · '+job.label;rows.replaceChildren();message.textContent='Reading current assignment…';result.hidden=true;
  dialog.showModal();void read();return true;
 }
 function openCurrent(){if(!current||!(current.saved||current.queueCancellable))return;const next=current,from=trigger;stop(false);openResult(next,from);}
 dialog.addEventListener('cancel',e=>{e.preventDefault();stop();});
 return {open,clear:()=>stop(false)};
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
 else if(!d.applied_commit&&d.superseded_reason==='independent_header_repair'&&typeof d.superseded_commit==='string'&&commit.test(d.superseded_commit)&&validAt(d.superseded_at,now)&&d.superseded_at>=d.finished_at)
  source={label:'Open independent fix',href:'https://github.com/TeamRovor/rovor-video-engine/commit/'+d.superseded_commit,note:'Independent fix applied; the model output itself was not applied.'};
 const providers=['gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface'];
 let usage=null;
 if(d.transport==='hosted_omniroute'&&providers.includes(d.provider)&&typeof d.requested_model==='string'&&d.requested_model.startsWith(d.provider+'/')&&/^[A-Za-z0-9@][A-Za-z0-9._:/+@-]{0,199}$/.test(d.requested_model)&&count(d.tokens_input)&&count(d.tokens_output)&&d.tokens_input>0&&d.tokens_output>0)
  usage={label:d.requested_model,input:d.tokens_input,output:d.tokens_output};
 return {source,usage};
}
