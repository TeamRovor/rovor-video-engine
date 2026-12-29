#!/usr/bin/env node
'use strict';
// Actual responsive Chromium UI, mocked private API. Never touches real reviews.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const http=require('node:http');
const {spawn,spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const assets=path.resolve(__dirname,'../dashboard/command-center/native-v8-9');
const html=fs.readFileSync(path.join(assets,'workforce-review.html'),'utf8');
const js=fs.readFileSync(path.join(assets,'workforce-review.js'),'utf8');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const views=[[390,844,'iPhone'],[820,1180,'iPad portrait'],[1180,820,'iPad landscape'],[1440,900,'Windows/Mac desktop']];
let server,chrome,ws,tmp,serial=0,chromeLog='',chromeExit=null;
const callbacks=new Map();
const cmd=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++serial;callbacks.set(id,{resolve,reject});
  ws.send(JSON.stringify({id,method,params}));
});
async function evaluate(script){
  const result=await cmd('Runtime.evaluate',{expression:'(()=>{'+script+'})()',returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error('Browser JS exception: '+JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
async function waitFor(fn,label,attempts=100){
  for(let i=0;i<attempts;i++){try{const v=await fn();if(v)return v;}catch{}await delay(100);}
  throw Error('Browser timed out: '+label);
}
const respond=(res,data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};

const now=Date.now(),output='## Bottom line\nA failed check may block a release.\n## What was done\nA plan only, no repair.\n## What is still unknown\nThe cause is not verified.\n## Recommended next step\nReview the most recent check.\n<img src=x onerror=alert(1)>',legacy='Old draft: prepare an investigation, not a fix.',hash=s=>createHash('sha256').update(s).digest('hex');
const records=[
 {id:'gc-rec-one',task_id:'cloud-discovery-run-1234',employee:'Mike',kind:'code_review',title:'Investigate verified GitHub discovery run-1234',state:'needs_review',human_review:'not_recorded',created_at:now-10,finished_at:now,actual_model:'gemini-3.5-flash-lite',output_sha256:hash(output),provider:'google-gemini-cloud',tokens_input:34,tokens_output:51},
 {id:'gc-rec-two',task_id:'cloud-discovery-issue-88',employee:'Mike',kind:'code_review',title:'Review issue 88',state:'needs_review',human_review:'not_recorded',created_at:now-20,finished_at:now,actual_model:'gemini-3.5-flash-lite',output_sha256:hash(legacy)},
 {id:'gc-old',task_id:'old',employee:'Gus',kind:'plan',title:'Old approved result',state:'needs_review',human_review:'passed',created_at:now-30,finished_at:now,actual_model:'gemini-3.5-flash-lite',output_sha256:hash(legacy)},
 {id:'gc-rec-skipped',task_id:'cloud-discovery-run-5678',employee:'Mike',kind:'code_review',
  title:'Outdated check 5678',state:'failed',human_review:'not_recorded',
  error_code:'discovery_no_longer_actionable',started_at:null,created_at:now-45,finished_at:now,
  actual_model:null,output_sha256:null}
];
const writes=[];const closures=[];const sourceReads=[];const sourcePath='dashboard/command-center/native-v8-9/hud-mobile.css';const sourceLines=Array.from({length:25},(_,i)=>'.example-'+(i+1)+' { color: white; }');let corrupt=false,ownerMode=false,projectMode=false,readerPatchMode=false;const readerPatchQueues=[];const projectId='abcde123-1234-4123-8123-123456789abc',projectQueues=[];
const canonicalJob={job_id:'gc-'+'e'.repeat(48),task_id:'fixture-owner-task',revision:'v2',employee:'Hank',kind:'plan',
 title:'Review public FAQ information',prompt:'Review the public FAQ and recommend one testable improvement.',source_commit:'a'.repeat(40)};
canonicalJob.packet_sha256=hash(JSON.stringify([canonicalJob.job_id,canonicalJob.task_id,canonicalJob.employee,canonicalJob.kind,canonicalJob.title,canonicalJob.prompt,canonicalJob.source_commit]));
let canonicalReads=0;const canonicalQueues=[];
async function main(){
 const {QUOTE_FEEDBACK_HTML}=await import('../integrations/hud-cloud/quote-feedback-template.mjs');
 const {STUDIO_SERVICE_PAGE_HTML}=await import('../integrations/hud-cloud/studio-service-page-recovery.mjs');
 const {renderProjectPacketIndex}=await import('../integrations/hud-cloud/project-packet-index.mjs');
 const privateIndex=renderProjectPacketIndex([
  {kind:'owner_project_brief',path:'PROJECT-BRIEF.txt'},
  {kind:'blank_client_quote_template',path:'client/quote-and-asset-intake.xlsx'},
  {kind:'project_python_artifact',path:'python/'+'a'.repeat(32)+'.html',artifact_type:'html',title:'Website onboarding guide'},
  {kind:'project_recovered_template',path:'recovered/'+'b'.repeat(32)+'.csv',title:'Video delivery worksheet'},
  {kind:'verified_employee_result',path:'employee/gc-test-draft.txt',title:'Internal draft notes'}
 ]);

 server=http.createServer(async(req,res)=>{
  const route=new URL(req.url,'http://127.0.0.1').pathname;
  if(route==='/quote-demo'||route==='/quote-sandbox'){
   res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store',...(route==='/quote-sandbox'?{'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; sandbox"}:{})});return res.end(QUOTE_FEEDBACK_HTML);
  }
  if(route==='/studio-recovery'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; sandbox"});return res.end(STUDIO_SERVICE_PAGE_HTML);}
  if(route==='/project-index'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});return res.end(privateIndex);}
  if(route==='/workforce-review.html'){res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});return res.end(html);}
  if(route==='/workforce-review.js'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});return res.end(js);}
  if(route==='/api/hud/workforce/status')return respond(res,{source:'existing_cloudflare_hud_gemini_workforce',mac_required:false,enabled:projectMode||!ownerMode,recurring_execution_authorized:!ownerMode,site_review_ledger_synced:false,items:records,
   standing_plan:{max_pending_reviews:3,expires_at:now+600000},native_schedule:{source:'cloudflare_scheduled_event',last_tick:null}});
  if(route==='/api/hud/owner/session')return respond(res,{configured:ownerMode,owner_authenticated:ownerMode});
  if(route==='/api/hud/owner/canonical-assignments'){
   if(req.method==='GET'){canonicalReads++;return respond(res,{source:'pinned_public_owner_assignments',source_commit:canonicalJob.source_commit,ready:true,candidates:canonicalQueues.length?[]:[canonicalJob],model_call_started:false,mac_required:false});}
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);canonicalQueues.push(body);
   assert.deepEqual(body,{confirm:'queue_one_public_canonical_assignment',task_id:canonicalJob.task_id,revision:'v2',source_commit:canonicalJob.source_commit,packet_sha256:canonicalJob.packet_sha256});
   assert(!raw.includes(canonicalJob.prompt));
   return respond(res,{id:canonicalJob.job_id,queued:true,execution_started:false,owner_review_required:true},201);
  }
  if(route==='/api/hud/workforce/github-patch')return respond(res,(ownerMode||readerPatchMode)?{source:'rovor_independent_github_patch',configured:true,readiness:'write_scope_verified_at_deployment',allowed_paths:[sourcePath,'architecture/PRIVATE.md'],browser_allowed_paths:[sourcePath],items:[]}: {configured:false});
  if(route==='/api/hud/workforce/native-discovery')return respond(res,{source:'rovor_native_github_discovery',configured:true,enabled:true,mac_required:false,chatgpt_required:false,github_actions_required:false,last_check:null});
  if(route.startsWith('/api/hud/workforce/evidence/')){
   const r=records.find(x=>x.id===route.split('/').at(-1));
   if(!r)return respond(res,{error:'not_found'},404);
   return respond(res,{source:'rovor_private_review_evidence',job_id:r.id,source_key:r.task_id.slice('cloud-discovery-'.length),
    state:r.id==='gc-rec-one'?'newer_check_passed':'issue_open',title:r.id==='gc-rec-one'?'Private HUD release check':'Open issue',
    related_id:r.id==='gc-rec-one'?5678:null,finished_at:now,model_called:false,github_written:false});
  }
  if(route.startsWith('/api/hud/workforce/draft/')){
   const r=records.find(x=>x.id===route.split('/').at(-1));
   if(!r)return respond(res,{error:'not_found'},404);
   return respond(res,{...r,output:r.id==='gc-unknown'?null:r.id==='gc-rec-one'?(corrupt?output+' tampered':output):legacy});
  }
  if(route==='/api/hud/projects'&&projectMode){
   return respond(res,{source:'private_d1_project_library',project:{id:projectId,revision:2,title:'Private fixture project',stage:'active',objective:'PRIVATE objective'},assignments:[]});
  }
  if(route==='/api/hud/owner/patch-task'&&req.method==='POST'&&projectMode){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);projectQueues.push(body);
   assert.deepEqual(body.project,{id:projectId,revision:2});assert.equal(body.brief,'Improve public contrast');assert(!raw.includes('PRIVATE objective'));
   return respond(res,{state:'queued',job_id:'gc-patch-src-fixture',snippet_sha256:body.snippet_sha256,provider_called:false,github_written:false,project_link:body.project},202);
  }
  if(route==='/api/hud/owner/patch-task'&&req.method==='POST'&&readerPatchMode){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);readerPatchQueues.push(body);
   assert.equal(body.path,sourcePath);assert.equal(body.brief,'Edit GitHub to improve the public contrast');assert(!body.project);
   return respond(res,{state:'queued',job_id:'gc-patch-src-reader-fixture',snippet_sha256:body.snippet_sha256,provider_called:false,github_written:false},202);
  }
  if(route==='/api/hud/owner/patch-source'&&req.method==='POST'&&(ownerMode||readerPatchMode)){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);sourceReads.push(body);
   assert.equal(body.path,sourcePath);const end=Math.min(body.end_line,sourceLines.length),snippet=sourceLines.slice(body.start_line-1,end).join('\n');
   return respond(res,{path:sourcePath,start_line:body.start_line,end_line:end,total_lines:sourceLines.length,base_commit:'a'.repeat(40),blob_sha:'b'.repeat(40),snippet,snippet_sha256:hash(snippet),provider_called:false,job_created:false,github_written:false});
  }
  if(route==='/api/hud/owner/workforce'&&req.method==='POST'&&ownerMode){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);closures.push(body);
   assert.deepEqual(body,{action:'close_uncertain',job_id:'gc-unknown',confirm:'close_unknown_without_replay'});
   const r=records.find(x=>x.id===body.job_id);assert.equal(r.state,'uncertain');
   r.state='failed';r.error_code='owner_closed_unknown_result';r.unknown_closed_at=now;r.hosted_uncertain_closable=0;
   return respond(res,{job_id:r.id,state:'failed',inference_outcome:'unknown',closed_at:now,replayed:false,stop_preserved:true});
  }
  if(route==='/api/hud/workforce/review'&&req.method==='POST'){
   let raw='';for await(const chunk of req)raw+=chunk;const body=JSON.parse(raw);writes.push(body);
   const r=records.find(x=>x.id===body.job_id);
   assert(r);assert.equal(r.output_sha256,body.output_sha256);assert.equal(r.human_review,'not_recorded');
   r.human_review=body.verdict;return respond(res,{id:r.id,human_review:r.human_review,output_sha256:r.output_sha256});
  }
  if(req.method!=='GET')throw Error('unexpected mutation '+route);
  return respond(res,{error:'not_found'},404);
 });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const chromeBin=process.env.CHROME_BIN||['google-chrome','chromium','chromium-browser'].find(bin=>spawnSync('which',[bin],{stdio:'ignore'}).status===0);
  assert(chromeBin,'Chrome/Chromium unavailable on browser QA runner');
  tmp=fs.mkdtempSync(path.join(os.tmpdir(),'rovor-ask-browser-'));
  chrome=spawn(chromeBin,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-gpu',
    '--remote-debugging-port=0','--user-data-dir='+tmp,'about:blank'],{stdio:['ignore','ignore','pipe']});
  chrome.stderr?.on('data',chunk=>{chromeLog=(chromeLog+chunk.toString()).slice(-5000);});
  chrome.on('error',err=>{chromeLog+=' Chrome process error: '+err.message;});
  chrome.on('exit',(code,signal)=>{chromeExit={code,signal};});
  let port;
  try {
    port=await waitFor(()=>{
      const f=path.join(tmp,'DevToolsActivePort');
      if(chromeExit)throw Error('Chrome exited '+JSON.stringify(chromeExit));
      return fs.existsSync(f)?fs.readFileSync(f,'utf8').split('\n')[0]:null;
    },'Chrome debug port',400);
  }catch(error){
    throw Error(error.message+'; browser='+chromeBin+'; exit='+JSON.stringify(chromeExit)+'; stderr='+chromeLog);
  }
  const targets=await waitFor(async()=>{
    const r=await fetch('http://127.0.0.1:'+port+'/json/list');
    return r.ok?await r.json():null;
  },'browser target');
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{
    ws.addEventListener('open',resolve,{once:true});
    ws.addEventListener('error',reject,{once:true});
  });
  ws.addEventListener('message',event=>{
    const m=JSON.parse(event.data),callback=callbacks.get(m.id);
    if(!callback)return;callbacks.delete(m.id);
    m.error?callback.reject(Error(JSON.stringify(m.error))):callback.resolve(m.result);
  });
  await cmd('Page.enable');await cmd('Runtime.enable');

 for(const [width,height,name] of views){
  await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:name!=='Windows/Mac desktop'});
  await cmd('Page.navigate',{url:origin+'/workforce-review.html?v='+encodeURIComponent(name)});
  await waitFor(()=>evaluate('return document.querySelectorAll("#jobs .draft").length===2'),name+' automatic verified drafts');
  const info=await evaluate('return {overflow:document.documentElement.scrollWidth>innerWidth+3,buttons:Array.from(document.querySelectorAll("#jobs button")).map(b=>b.getBoundingClientRect().height),history:document.querySelector("#history-panel").open,summary:document.querySelector(".draft-summary").textContent,images:document.querySelectorAll("#jobs img").length,stop:document.querySelector("#owner-stop").getBoundingClientRect().height,details:document.querySelector("#jobs .receipt-details").open}');
  assert(!info.overflow,name+' horizontal overflow');
  assert(await evaluate('return document.querySelector(".review-layout .review-content #jobs")!==null && document.querySelector(".execution-panel #owner-stop")!==null'),'decision and control workspaces');
  assert(await evaluate(`return document.querySelector('.top a[href="#workforce-control"]')!==null`),'STOP navigation remains visible');
  assert(!await evaluate('return document.querySelector(".execution-limit").textContent.includes("three attempts")'),'no stale hardcoded attempt limit');

  assert(info.buttons.every(h=>h>=44),name+' tap targets too small');
  assert.equal(info.history,false);assert.equal(info.details,false);assert.equal(info.images,0);
  const artifact=await evaluate('return [...document.querySelectorAll("#jobs .download-result")].map(x=>({href:x.getAttribute("href"),name:x.download}))');
  assert.equal(artifact.length,4);
  assert.equal(artifact.filter(a=>a.name.endsWith(".txt")).length,2);assert.equal(artifact.filter(a=>a.name.endsWith(".docx")).length,2);
  assert(artifact.some(a=>a.href==='/api/hud/workforce/artifact/gc-rec-one/'+hash(output)&&a.name==='rovor-gc-rec-one.txt'));
  assert(artifact.some(a=>a.href==='/api/hud/workforce/artifact/gc-rec-one/'+hash(output)+'/docx'&&a.name==='rovor-gc-rec-one.docx'));

  assert(await evaluate('return document.querySelector("#first-pr-state").textContent.includes("No write or permission is assumed")'),
   name+' no false permission claim when the mock Worker lacks a write proof');
  const skipped=await evaluate('return document.querySelector("#history").textContent');
  assert(skipped.includes('SKIPPED · OUTDATED')&&skipped.includes('No provider tokens were spent'),
    name+' skipped work is not explained to the owner');
  assert(!await evaluate('return !!document.querySelector("#history button.approve,#history button.reject")'),
    'skipped job cannot be accidentally reviewed');
  assert(info.summary.includes('The cause is not verified.'));
  const reviewClaims=await evaluate('return Array.from(document.querySelectorAll("#jobs .report-claims")).map(e=>e.textContent)');
  assert.equal(reviewClaims.length,2,name+' missing employee report detail');
  assert(reviewClaims[0].includes('A plan only, no repair.')&&reviewClaims[0].includes('The cause is not verified.'),
    name+' historical report excerpts were lost');
  assert(reviewClaims[0].includes('No specific benefit was provided.'),
    name+' missing historical benefit not clearly disclosed');
  assert(reviewClaims[1].includes('This result lacks a complete structured report.'),
    name+' unstructured report not flagged');
  const safeClaims=await evaluate('return {images:document.querySelectorAll("#jobs img").length,untrusted:document.querySelector("#jobs .report-claims").textContent.includes("<img src=x") }');
  assert.equal(safeClaims.images,0);
  assert.equal(safeClaims.untrusted,true,'hostile text is shown literally, not executed');
  const briefing=await evaluate('return document.querySelector("#jobs .owner-brief").textContent');
  for(const label of ['What ROVOR investigated','What it actually produced','How it might benefit ROVOR','Concerns and missing proof','What your PASS will do'])
   assert(briefing.includes(label),name+' missing '+label);
  assert(briefing.includes('No code, fix, independent test run')&&briefing.includes('not the actual code'),'honest no-fix limitations missing');
  assert(briefing.includes('No improvement has been demonstrated')||briefing.includes('This benefit has not been demonstrated'),'unmeasured benefit not disclosed');
  await waitFor(()=>evaluate('return !!document.querySelector(".source-status[data-evidence-state=newer_check_passed]")'),name+' current evidence');
  assert(await evaluate('return document.querySelector(".source-status[data-evidence-state=newer_check_passed]").textContent.includes("may already be addressed")'));
  assert.equal(writes.length,0,'current GitHub evidence never makes a review decision');
  assert(info.stop>0,'STOP control must stay visible outside advanced details');
  assert.equal(writes.length,0,'opening and verifying must not make decisions');
 }
 await evaluate('document.querySelector("#jobs .defer").click();return true');
 assert.equal(await evaluate('return getComputedStyle(document.querySelector("#jobs .draft .actions")).display'),'none');
 assert.equal(writes.length,0);
 await evaluate('Array.from(document.querySelectorAll("#jobs button")).find(b=>b.textContent==="Resume review").click();return true');
 assert.equal(await evaluate('return getComputedStyle(document.querySelector("#jobs .draft .actions")).display'),'flex');
 await evaluate('document.querySelector("#jobs .approve").click();return true');
 assert.equal(writes.length,0,'first click is not approval');
 assert.equal(await evaluate('return document.querySelector("#jobs .approve").textContent'),'Confirm PASS decision');
 await evaluate('document.querySelector("#jobs .reject").click();return true');
 assert.equal(await evaluate('return document.querySelector("#jobs .approve").textContent'),'Keep this work (PASS)');
 assert.equal(writes.length,0,'switching verdict must not write');
 await evaluate('document.querySelector("#jobs .reject").click();return true');
 await waitFor(()=>evaluate('return document.querySelector("#pending").textContent==="1"&&document.querySelectorAll("#jobs .draft").length===1'),'rejected result moves to history');
 assert.deepEqual(writes,[{job_id:'gc-rec-one',verdict:'failed',output_sha256:hash(output)}]);
 await evaluate('document.querySelector("#jobs .approve").click();document.querySelector("#jobs .approve").click();return true');
 await waitFor(()=>evaluate('return document.querySelector("#pending").textContent==="0"'),'accepted result moves to history');
 assert.equal(writes.length,2);assert.equal(writes[1].verdict,'passed');
 records[0].human_review='not_recorded';corrupt=true;
 await evaluate('document.querySelector("#refresh").click();return true');
 await waitFor(()=>evaluate('return !!document.querySelector("#jobs .draft-load-error")'),'corrupted output blocked');
 assert.equal(await evaluate('return document.querySelectorAll("#jobs .approve,#jobs .reject").length'),0);
 assert.equal(writes.length,2);
 ownerMode=true;
 records.push({id:'gc-unknown',task_id:'fixture-unknown',employee:'Hank',kind:'research',title:'Interrupted job',state:'uncertain',
  human_review:'not_recorded',created_at:now-180000,finished_at:now-60000,actual_model:null,output_sha256:null,
  error_code:'hosted_claim_expired',hosted_uncertain_closable:1});
 await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 await cmd('Page.navigate',{url:origin+'/workforce-review.html?fixture=closure'});
 await waitFor(()=>evaluate('return [...document.querySelectorAll("#jobs button")].some(b=>b.textContent==="Close unknown result without retry")'),'owner sees expired unknown job');
 assert.equal(closures.length,0);
 await evaluate('Array.from(document.querySelectorAll("#jobs button")).find(b=>b.textContent==="Close unknown result without retry").click();return true');
 assert.equal(closures.length,0);
 assert(await evaluate('return document.querySelector("#jobs").textContent.includes("outcome and usage remain unknown")'));
 await evaluate('Array.from(document.querySelectorAll("#jobs button")).find(b=>b.textContent==="Confirm close without retry").click();return true');
 await waitFor(()=>evaluate('return document.querySelector("#history").textContent.includes("CLOSED · OUTCOME UNKNOWN")'),'closed unknown displayed separately from reviewed work');
 assert.equal(closures.length,1);assert.equal(writes.length,2);
 assert(await evaluate('return document.querySelector("#stop-state").textContent==="STOPPED"'));
 await waitFor(()=>evaluate('return !document.querySelector("#patch-open-link").hidden && !document.querySelector("#patch-preparation").hidden'),'owner source task shortcut');
 await evaluate('document.querySelector("#patch-open-link").click();document.querySelector("#patch-preview-button").click();return true');
 await waitFor(()=>evaluate('return document.querySelector("#patch-preview-text").textContent.includes("20  .example-20")'),'numbered first source page');
 assert.equal(sourceReads.length,1);assert(await evaluate('return !document.querySelector("#patch-next").disabled&&document.querySelector("#patch-prev").disabled'));
 await evaluate('document.querySelector("#patch-next").click();return true');
 await waitFor(()=>evaluate('return document.querySelector("#patch-preview-text").textContent.includes("25  .example-25")'),'bounded final source page');
 assert.deepEqual(sourceReads[1],{path:sourcePath,start_line:21,end_line:25});
 assert(await evaluate('return document.querySelector("#patch-next").disabled&&!document.querySelector("#patch-prev").disabled'));
 await evaluate('document.querySelector("#patch-prev").click();return true');
 await waitFor(()=>evaluate('return document.querySelector("#patch-preview-text").textContent.includes("20  .example-20")'),'return to first page');
 assert.deepEqual(sourceReads[2],{path:sourcePath,start_line:1,end_line:20});
 await evaluate('document.querySelector("#patch-consent").checked=true;document.querySelector("#patch-brief").value="Improve contrast";document.querySelector("#patch-brief").dispatchEvent(new Event("input"));return true');
 assert(await evaluate('return !document.querySelector("#patch-consent").checked&&document.querySelector("#patch-task-button").disabled&&!document.querySelector("#patch-preview-text").hidden'));
 assert(await evaluate('return document.documentElement.scrollWidth<=innerWidth+3'));
 assert.equal(sourceReads.length,3);assert.equal(closures.length,1);assert.equal(writes.length,2);

 await cmd('Page.navigate',{url:origin+'/workforce-review.html#job-gc-old'});
 await waitFor(()=>evaluate('return document.querySelector("#history-panel").open && !!document.querySelector("#job-gc-old .draft")'),'exact historical job link opens and verifies saved result');
 assert.equal(await evaluate('return document.activeElement.id'),'job-gc-old');
 assert.equal(writes.length,2,'deep link cannot approve or reject a job');
 await cmd('Page.navigate',{url:origin+'/workforce-review.html?fixture=missing#job-gc-missing'});
 await waitFor(()=>evaluate('return document.querySelector("#message").textContent.includes("Requested job is not in the latest available records")'),'missing requested job is honest');
 assert.equal(writes.length,2);assert.equal(closures.length,1);
 projectMode=true;
 await cmd('Page.navigate',{url:origin+'/workforce-review.html?fixture=project#project-assign/'+projectId+'/2'});
 await waitFor(()=>evaluate('return document.querySelector("#patch-project-context").textContent.includes("Private fixture project")'),'project context verified');
 assert.equal(projectQueues.length,0);
 await evaluate('document.querySelector("#patch-preview-button").click();return true');
 await waitFor(()=>evaluate('return !document.querySelector("#patch-preview-text").hidden'),'project exact source visible');
 await evaluate('document.querySelector("#patch-brief").value="Improve public contrast";document.querySelector("#patch-brief").dispatchEvent(new Event("input"));return true');
 assert(await evaluate('return document.querySelector("#patch-task-button").disabled'));
 await evaluate('const c=document.querySelector("#patch-consent");c.checked=true;c.dispatchEvent(new Event("change"));document.querySelector("#patch-task-button").click();return true');
 await waitFor(()=>evaluate('return document.querySelector("#patch-preparation-status").textContent.includes("linked to project")'),'owner linked queue readback');
 assert.equal(projectQueues.length,1);
 await cmd('Page.navigate',{url:origin+'/workforce-review.html?fixture=stale-project#project-assign/'+projectId+'/1'});
 await waitFor(()=>evaluate('return document.querySelector("#patch-project-context").textContent.includes("Project changed")'),'stale project refused');
 assert(await evaluate('return document.querySelector("#patch-task-button").disabled'));assert.equal(projectQueues.length,1);
 assert.equal(canonicalReads,0,'owner candidate read is explicit, not automatic');
 ownerMode=false;projectMode=false;readerPatchMode=true;
 await evaluate("sessionStorage.setItem('rovor_github_edit_draft','Edit GitHub to improve the public contrast');return true");
 await cmd('Page.navigate',{url:origin+'/workforce-review.html#patch-preparation'});
 await waitFor(()=>evaluate('return !document.querySelector("#patch-preparation").hidden && !document.querySelector("#patch-preview-button").disabled'),'normal signed-in source editor');
 assert.equal(await evaluate('return document.querySelector("#patch-path").options.length'),1);
 assert.equal(await evaluate('return document.querySelector("#patch-brief").value'),'Edit GitHub to improve the public contrast');
 assert.equal(readerPatchQueues.length,0);
 await evaluate('document.querySelector("#patch-preview-button").click();return true');
 await waitFor(()=>evaluate('return !document.querySelector("#patch-preview-text").hidden'),'normal key exact source preview');
 assert(await evaluate('return document.querySelector("#patch-task-button").disabled'));
 await evaluate('const c=document.querySelector("#patch-consent");c.checked=true;c.dispatchEvent(new Event("change"));document.querySelector("#patch-task-button").click();return true');
 await waitFor(()=>evaluate('return document.querySelector("#patch-preparation-status").textContent.includes("queued")'),'normal key source task receipt');
 assert.equal(readerPatchQueues.length,1);
 readerPatchMode=false;
 await cmd('Page.navigate',{url:origin+'/workforce-review.html#canonical-assignment'});
 await waitFor(()=>evaluate('return !document.querySelector("#canonical-load").disabled'),'existing-key task picker available without owner activation');
 assert.equal(canonicalQueues.length,0);
 await evaluate('document.querySelector("#canonical-load").click();return true');
 await waitFor(()=>evaluate('return !document.querySelector("#canonical-chooser").hidden && document.querySelector("#canonical-prompt").textContent.includes("public FAQ")'),'exact canonical packet preview');
 assert.equal(canonicalReads,1);assert.equal(canonicalQueues.length,0);
 assert(await evaluate('return document.querySelector("#canonical-submit").disabled'));
 await evaluate('document.querySelector("#canonical-preview").open=true;return true');
 await waitFor(()=>evaluate('return !document.querySelector("#canonical-consent").disabled'),'prompt review enables consent');
 await evaluate('const c=document.querySelector("#canonical-consent");c.checked=true;c.dispatchEvent(new Event("change"));return true');
 await waitFor(()=>evaluate('return !document.querySelector("#canonical-submit").disabled'),'explicit consent enables one selection');
 assert.equal(canonicalQueues.length,0);
 await evaluate('document.querySelector("#canonical-submit").click();return true');
 await waitFor(()=>evaluate('return document.querySelector("#canonical-assignment-status").textContent.includes("Assignment queued")'),'actual canonical queue receipt');
 assert.equal(canonicalQueues.length,1);assert(await evaluate('return document.querySelector("#canonical-submit").disabled'));
 console.log('PASS native owner canonical task chooser: explicit read and exact packet preview, one queue receipt, no arbitrary prompt or automatic inference.');
 // Actual project recovery demo remains fully interactive on the protected
 // script-free preview as well as the standalone offline file.
 for(const [width,height,name] of [[390,844,'phone'],[1440,900,'desktop']]){
  await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:name==='phone'});
  for(const preview of [false,true]){
   await cmd('Page.navigate',{url:origin+(preview?'/quote-sandbox':'/quote-demo')});
   await waitFor(()=>evaluate('return location.pathname==='+JSON.stringify(preview?'/quote-sandbox':'/quote-demo')+' && document.title==="ROVOR · Quote request feedback" && !!document.querySelector("#unknown")'),'quote feedback demo');
   assert(!await evaluate('return document.documentElement.scrollWidth>innerWidth+3'),name+' feedback overflow');
   for(const [id,heading] of [['validation','Check your information'],['delivered','Request received'],['failure','We could not deliver your request'],['unknown','Delivery status unknown']]){
    const shown=await evaluate(`document.querySelector('label[for="${id}"]').click(); const panels=[...document.querySelectorAll(".panel")].filter(p=>getComputedStyle(p).display!=="none"); return panels.map(p=>p.querySelector("h2").textContent);`);
    assert.deepEqual(shown,[heading],name+' '+id+' visible');
   }
   assert(await evaluate('return document.querySelector(".unknown").textContent.includes("Do not submit it again immediately")'));
   assert.equal(await evaluate('return document.querySelector("#announcement").textContent'),preview?'':'Delivery status unknown');
   assert.equal(await evaluate('return document.querySelectorAll("form,a,iframe,img").length'),0);
  }
 }
 console.log('PASS recovered quote feedback: all four outcomes at phone and desktop widths, with and without preview scripts.');
 for(const [width,height,name] of [[390,844,'phone'],[1440,900,'desktop']]){
  await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:name==='phone'});
  await cmd('Page.navigate',{url:origin+'/project-index'});
  await waitFor(()=>evaluate('return location.pathname==="/project-index" && document.title==="ROVOR · Start here"'),'offline project index');
  const view=await evaluate('return {overflow:document.documentElement.scrollWidth>innerWidth+3,visible:[...document.querySelectorAll("a.file")].filter(e=>e.getBoundingClientRect().height>0).map(e=>e.innerText),drafts:document.querySelector("details").open,text:document.body.innerText}');
  assert(!view.overflow,name+' index overflow');assert.equal(view.visible.length,4);assert(!view.drafts);
  assert(view.text.includes('Quote & asset intake workbook'));assert(view.text.includes('Website onboarding guide'));assert(view.text.includes('Video delivery worksheet'));assert(!view.text.includes('gc-test-draft'));assert(!view.text.includes('Internal draft notes'));
  assert(await evaluate('document.querySelector("summary").click();return document.querySelector("details").open&&document.body.innerText.includes("Internal draft notes")'));
 }
 // The real private studio fallback is a fully composed, inert page, not
 // a model or owner approval. Test at the existing protected browser gate.
 for(const [width,height,name] of [[320,740,'small phone'],[390,844,'phone'],[1440,900,'desktop']]){
  await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
  await cmd('Page.navigate',{url:origin+'/studio-recovery'});
  await waitFor(()=>evaluate('return location.pathname==="/studio-recovery" && document.title==="ROVOR Digital | Original Studio"'),'studio recovery loaded');
  const v=await evaluate('return {overflow:document.documentElement.scrollWidth>innerWidth+1,title:document.querySelector("h1").innerText,sections:document.querySelectorAll("section").length,visuals:[...document.querySelectorAll("[role=img]")].map(x=>({label:x.getAttribute("aria-label"),height:x.getBoundingClientRect().height})),unsafe:document.querySelectorAll("script,form,a,iframe,img,object,embed").length,resources:performance.getEntriesByType("resource").length,text:document.body.innerText}');
  assert(!v.overflow,name+' studio page overflow');assert.equal(v.title,'Make the idea tangible.');assert.equal(v.sections,5);assert.equal(v.visuals.length,3);assert(v.visuals.every(x=>x.label&&x.height>=180));assert.equal(v.unsafe,0);assert.equal(v.resources,0);
  for(const text of ['Product visualization','Video creative','3D presentation','Warm limestone','Petrol editorial tunnel','Compositing handoff','What to bring','independent review pending'])assert(v.text.toLowerCase().includes(text.toLowerCase()),name+' '+text);
 }
 console.log('PASS private studio recovery at small phone, phone and desktop widths; complete concept page, no external resources or claims of approval.');
 console.log('PASS private offline project index: responsive grouped files and collapsed internal drafts.');
 console.log('PASS decision-first review on iPhone, iPad portrait/landscape and desktop; defer, resume, mutually exclusive confirmation, hash rejection, PASS/FAIL readback, explicit unknown closure, history, no auto-mutation.');
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1;}).finally(()=>{
  try{ws?.close();}catch{}
  try{chrome?.kill();}catch{}
  try{server?.close();}catch{}
  try{if(tmp)fs.rmSync(tmp,{recursive:true,force:true});}catch{}
});
