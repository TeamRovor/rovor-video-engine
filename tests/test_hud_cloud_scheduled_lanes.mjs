import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runCloudScheduledLanes} from '../integrations/hud-cloud/scheduled-lanes.mjs';

const worker=readFileSync(new URL('../integrations/hud-cloud/worker.mjs',import.meta.url),'utf8');
const defaultFns=()=>({
 maintain:async()=>{},discover:async()=>{},
 workforce:async()=>({status:200,body:{state:'idle_or_safety_limited',dispatched:0}}),
 record:async()=>{},refreshCatalogs:async()=>{},patch:async()=>{},
 clock:()=>1000
});
test('actual Cloudflare cron is wired to the isolated lanes without new scheduling or bypassing STOP',()=>{
 assert.match(worker,/import \{runCloudScheduledLanes,runGithubPatchLane\} from '\.\/scheduled-lanes\.mjs'/);
 assert.match(worker,/return runCloudScheduledLanes\(/);
 assert.match(worker,/discover:\(\)=>nativeDiscoveryTick\(env,Date\.now\(\)\)/);
 assert.match(worker,/workforce:startedAt=>workforceTick\(env,startedAt\)/);
 assert.match(worker,/recordNativeTick\(env\.DB,event\.scheduledTime,startedAt,finishedAt,result\)/);
 assert.match(worker,/if\(gate\?\.enabled===1\)await Promise\.allSettled\(\[Promise\.resolve\(refreshCatalogBridge\(env,Date\.now\(\)\)\)\.finally\(\(\)=>refreshOpenRouterAccountQuota\(env,Date\.now\(\)\)\),scheduledHostedUsage\(env\.DB,Date\.now\(\)\),scheduledWebsiteInspection\(env,Date\.now\(\)\)\.then\(\(\)=>scheduledWebsiteLinkMaintenance\(env,Date\.now\(\)\)\),scheduledSearchDiscoveryAudit\(env,Date\.now\(\)\)\]\)/);
 assert.match(worker,/terminal:async\(\)=>\{[\s\S]*?\['native_dispatch',maintainNativeTerminal\],\['run_reconcile',maintainPublicTerminalTasks\],\['private_archive',archiveTerminalArtifact\][\s\S]*?await run\(env,Date\.now\(\)\)/);
 assert.match(worker,/patch:\(\)=>githubPatchTick\(env,Date\.now\(\)\)/);
});

test('GitHub patch and catalog work start while a slow Gemini inference is pending',async()=>{
 const events=[];let releaseInference,startedInference;
 const inferenceReleased=new Promise(resolve=>{releaseInference=resolve;});
 const inferenceStarted=new Promise(resolve=>{startedInference=resolve;});
 const f=defaultFns();
 f.maintain=async()=>{events.push('maintain');};
 f.discover=async()=>{events.push('discover');};
 f.workforce=async()=>{events.push('workforce');startedInference();await inferenceReleased;
  return {status:200,body:{state:'needs_review',dispatched:1}};};
 f.refreshCatalogs=async()=>{events.push('catalog');};
 f.patch=async()=>{events.push('patch');};
 f.record=async(_start,_finish,result)=>{events.push('receipt');assert.equal(result.status,200);};
 const run=runCloudScheduledLanes(f);
 await inferenceStarted;
 assert(events.indexOf('discover')<events.indexOf('workforce'));
 assert(events.includes('maintain'));
 assert(events.includes('patch'));
 assert(events.includes('catalog'));
 assert(!events.includes('receipt'));
 releaseInference();
 assert.deepEqual(await run,{status:'completed'});
 assert(events.includes('receipt'));
});

test('Gemini tick transport crash still records a failed wakeup and runs independent patches',async()=>{
 const events=[];let saved;
 const f=defaultFns();
 f.workforce=async()=>{events.push('workforce');throw Error('Authorization: Bearer PRIVATE');};
 f.record=async(start,finished,response)=>{events.push('record');saved={start,finished,response};};
 f.patch=async()=>{events.push('patch');};
 f.refreshCatalogs=async()=>{events.push('catalog');};
 await assert.rejects(runCloudScheduledLanes(f),e=>{
  assert.equal(e.message,'scheduled_workforce_tick_failed');
  assert(!e.message.includes('PRIVATE'));
  return true;
 });
 assert.equal(saved.response.status,503);
 assert.deepEqual(saved.response.body,{error:'scheduled_workforce_tick_failed',dispatched:0,inference_completed:false});
 assert.equal(saved.start,1000);assert.equal(saved.finished,1000);
 assert(events.includes('patch'));assert(events.includes('catalog'));
});

test('native discovery failure cannot prevent next bounded tick, model-free catalog and GitHub worker',async()=>{
 const events=[],f=defaultFns();
 f.discover=async()=>{events.push('discover');throw Error('untrusted GitHub body SECRET');};
 f.workforce=async()=>{events.push('workforce');return {status:200,body:{dispatched:0}};};
 f.record=async()=>{events.push('receipt');};
 f.refreshCatalogs=async()=>{events.push('catalog');};
 f.patch=async()=>{events.push('patch');};
 await assert.rejects(runCloudScheduledLanes(f),/scheduled_native_discovery_failed/);
 assert.deepEqual(events.sort(),['catalog','discover','patch','receipt','workforce'].sort());
});

test('a rejected GitHub patch call does not erase workforce receipts or leak upstream error',async()=>{
 const f=defaultFns();let receipts=0;
 f.patch=async()=>{throw Error('authorization token private');};
 f.record=async()=>{receipts++;};
 await assert.rejects(runCloudScheduledLanes(f),e=>{
  assert.equal(e.message,'scheduled_github_patch_failed');return true;
 });
 assert.equal(receipts,1);
});
test('optional catalog telemetry failure remains nonfatal and never causes extra inference',async()=>{
 const f=defaultFns();let inference=0,records=0;
 f.workforce=async()=>{inference++;return {status:200,body:{dispatched:0}};};
 f.refreshCatalogs=async()=>{throw Error('provider rate limit');};
 f.record=async()=>{records++;};
 assert.equal((await runCloudScheduledLanes(f)).status,'completed');
 assert.equal(inference,1);assert.equal(records,1);
});

test('all required handlers must be explicit to avoid quietly skipping a safety lane',async()=>{
 const f=defaultFns();delete f.record;
 await assert.rejects(runCloudScheduledLanes(f),/scheduled_lanes_not_configured/);
});

test('VPS keeps the single existing timer and drains all outstanding wakes on shutdown',()=>{
 const entry=readFileSync(new URL('../integrations/hud-cloud/vps-runtime/container-entry.mjs',import.meta.url),'utf8');
 assert.equal(entry.match(/setInterval\(/g)?.length,1);
 assert.match(entry,/d1_fence_required[\s\S]*enableVpsLaneIsolation\(\);\s*timer=setInterval\(cron,300000\)/);
 assert.match(entry,/startup=setTimeout\(cron,STARTUP_MAINTENANCE_DELAY_MS\)/);
 assert.doesNotMatch(entry,/setInterval\(cron,300000\);cron\(\)/);
 assert.match(entry,/hud_slow_request/);
 assert.match(entry,/if\(port===18331\)server\.keepAliveTimeout=125000;/);
 assert.doesNotMatch(entry,/server\.(?:headersTimeout|requestTimeout)\s*=/);
 assert.match(entry,/clearInterval\(timer\)[\s\S]*clearTimeout\(startup\)[\s\S]*Promise\.allSettled\(\[\.\.\.outstanding\]\)[\s\S]*await rt\.close\(\)/);
 assert.match(entry,/setTimeout\(resolve,8000\)/);
});

test('VPS lets independent work advance across blocked wakes without retrying in-flight effects',async()=>{
 const {enableVpsLaneIsolation,runCloudScheduledLanes:run}=await import('../integrations/hud-cloud/scheduled-lanes.mjs?vps');
 enableVpsLaneIsolation();
 for(const blocked of ['terminal','maintain','discover','workforce','record','refreshCatalogs','patch','artwork']){
  const gate=Promise.withResolvers(),entered=Promise.withResolvers();
  const calls={};
  const f={...defaultFns(),terminal:async()=>{},artwork:async()=>{}};
  for(const name of Object.keys(f).filter(n=>n!=='clock')){
   const original=f[name];
   f[name]=async(...args)=>{
    calls[name]=(calls[name]||0)+1;
    if(name===blocked&&calls[name]===1){entered.resolve();await gate.promise;}
    return original(...args);
   };
  }
  const first=run(f);
  await entered.promise;
  await new Promise(resolve=>setImmediate(resolve));
  enableVpsLaneIsolation(); // Re-initialization cannot clear outstanding work.
  for(let i=0;i<3;i++)await assert.rejects(run(f),/still_running/);
  assert.equal(calls[blocked],1);
  assert.equal(calls[blocked==='maintain'?'patch':'maintain'],4);
  // Discovery and workforce/receipt have independent leases on the VPS.
  assert.equal(calls.discover,blocked==='discover'?1:4);
  assert.equal(calls.workforce,['workforce','record'].includes(blocked)?1:4);
  assert.equal(calls.record||0,blocked==='workforce'?0:blocked==='record'?1:4);
  gate.resolve();await first;
  const coalesced=['patch','workforce','record','discover','maintain'].includes(blocked);
  assert.equal(calls[blocked],coalesced?2:1,'only pending productive wakes coalesce after the active pass');
  await run(f);
  assert.equal(calls[blocked],coalesced?3:2);
  assert.equal(calls.discover,blocked==='discover'?3:5);
  assert.equal(calls.workforce,['workforce','record'].includes(blocked)?3:5);
  assert.equal(calls.record,calls.workforce);
 }
});
test('VPS records workforce wakes during one unresolved GitHub discovery, then resumes discovery after failure',async()=>{
 const {enableVpsLaneIsolation,runCloudScheduledLanes:run}=await import('../integrations/hud-cloud/scheduled-lanes.mjs?discovery');
 enableVpsLaneIsolation();
 const held=Promise.withResolvers(),firstReceipt=Promise.withResolvers();
 let discoveries=0,ticks=0;const receipts=[];
 const f={...defaultFns(),
  discover:async()=>{if(++discoveries===1)await held.promise;},
  workforce:async()=>({status:200,body:{state:'hosted_worker_managed',dispatched:0,tick:++ticks}}),
  record:async(start,finish,result)=>{receipts.push({start,finish,result});firstReceipt.resolve();}
 };
 const first=run(f);
 const firstFailure=assert.rejects(first,/scheduled_native_discovery_failed/);
 try{
  await firstReceipt.promise;
  // Recording has completed and the workforce lease has settled.
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(receipts.length,1);
  await assert.rejects(run(f),/scheduled_discovery_still_running/);
  assert.equal(discoveries,1);
  assert.deepEqual(receipts.map(r=>r.result.body.tick),[1,2]);
 }finally{held.reject(Error('private upstream error'));await firstFailure;}
 assert.equal(discoveries,2,'the latest waiting discovery runs immediately after failure');
 assert.deepEqual(await run(f),{status:'completed'});
 assert.equal(discoveries,3);
 assert.deepEqual(receipts.map(r=>r.result.body.tick),[1,2,3]);
 assert(receipts.every(r=>r.result.status===200&&r.result.body.dispatched===0&&r.start===1000&&r.finish===1000));
});
test('VPS workforce coalesces only the latest distinct wake and saves its own receipt after a failed pass',async()=>{
 const {enableVpsLaneIsolation,runCloudScheduledLanes:run}=await import('../integrations/hud-cloud/scheduled-lanes.mjs?workforce-coalesced');
 enableVpsLaneIsolation();
 const gate=Promise.withResolvers(),entered=Promise.withResolvers();
 const running=[],receipts=[];
 let inFlight=0;
 const make=(id,hold=false)=>({...defaultFns(),clock:()=>id*1000,
  workforce:async(start)=>{
   assert.equal(++inFlight,1,'no overlapping workforce tick');
   running.push([id,start]);
   try{if(hold){entered.resolve();await gate.promise;throw Error('private fixture');}
    return {status:200,body:{dispatched:0,id}};
   }finally{inFlight--;}
  },record:async(start,finish,result)=>{receipts.push({id,start,finish,status:result.status});}
 });
 const first=run(make(1,true));
 const failed=assert.rejects(first,/scheduled_workforce_tick_failed/);
 await entered.promise;
 await new Promise(resolve=>setImmediate(resolve));
 await assert.rejects(run(make(2)),/scheduled_workforce_still_running/);
 await assert.rejects(run(make(3)),/scheduled_workforce_still_running/);
 assert.deepEqual(running,[[1,1000]]);
 assert.deepEqual(receipts,[]);
 gate.resolve();await failed;
 assert.deepEqual(running,[[1,1000],[3,3000]]);
 assert.deepEqual(receipts,[{id:1,start:1000,finish:1000,status:503},{id:3,start:3000,finish:3000,status:200}]);
 await run(make(4));
 assert.deepEqual(running,[[1,1000],[3,3000],[4,4000]]);
});
test('VPS project maintenance retains only the latest actual wake and fresh checks after settlement',async()=>{
 const {enableVpsLaneIsolation,runCloudScheduledLanes:run}=await import('../integrations/hud-cloud/scheduled-lanes.mjs?maintenance-coalesced');
 enableVpsLaneIsolation();
 for(const failedWake of [null,1,3]){
  const gate=Promise.withResolvers(),entered=Promise.withResolvers();
  const calls=[],work=[],checks=[];let inFlight=0,stopOpen=true;
  const make=(id,hold=false)=>({...defaultFns(),
   maintain:async()=>{
    assert.equal(++inFlight,1,'never overlap existing business maintenance');
    calls.push(id);
    try{
     if(hold){entered.resolve();await gate.promise;}
     // A newly observed wake gets a fresh admission check, not the old
     // wake's result or a replay of previously authorized work.
     checks.push([id,stopOpen]);
     if(id===failedWake)throw Error('private fixture');
    }finally{inFlight--;}
   },
   workforce:async()=>{work.push(id);return {status:200,body:{dispatched:0}};}
  });
  const first=run(make(1,true));
  const settled=failedWake===null?first:assert.rejects(first,e=>e.message==='scheduled_chat_maintenance_failed');
  await entered.promise;
  await new Promise(resolve=>setImmediate(resolve));
  await assert.rejects(run(make(2)),/scheduled_maintenance_still_running/);
  await assert.rejects(run(make(3)),/scheduled_maintenance_still_running/);
  assert.deepEqual(calls,[1]);assert.deepEqual(work,[1,2,3]);
  stopOpen=false;gate.resolve();await settled;
  assert.deepEqual(calls,[1,3],'only the latest real waiting wake runs immediately');
  assert.deepEqual(checks,[[1,false],[3,false]],'follow-up observes current STOP, not stale state');
  await run(make(4));
  assert.deepEqual(calls,[1,3,4],'ordinary wake runs once with no phantom follow-up');
  assert.deepEqual(work,[1,2,3,4]);
  assert.equal(inFlight,0);
 }
});
test('a failed VPS operation releases only its own lock',async()=>{
 const {enableVpsLaneIsolation,runCloudScheduledLanes:run}=await import('../integrations/hud-cloud/scheduled-lanes.mjs?recovery');
 enableVpsLaneIsolation();
 await assert.rejects(run({...defaultFns(),patch(){throw Error('private')}}),/scheduled_github_patch_failed/);
 assert.equal((await run(defaultFns())).status,'completed');
});

 test('settled source worker receipts wake the existing patch lane, not unknown or unrelated outcomes',async()=>{
 const {wakeGithubAfterHostedSourceReceipt}=await import('../integrations/hud-cloud/worker.mjs');
 const jobs=[];const defer=p=>jobs.push(p);
 const accepted={status:200,body:{accepted:true}},rejected={status:409,body:{accepted:false}};
 const source='gc-patch-src-'+'a'.repeat(40),review='wr-'+source;
 for(const [r,body] of [[rejected,{job_id:review,state:'complete'}],[accepted,{job_id:source,state:'complete'}],[accepted,{job_id:review,state:'uncertain'}],[accepted,{job_id:'other',state:'failed'}]])wakeGithubAfterHostedSourceReceipt({},r,body,defer);
 assert.equal(jobs.length,0);
 wakeGithubAfterHostedSourceReceipt({},accepted,{job_id:review,state:'complete'},defer);
 wakeGithubAfterHostedSourceReceipt({},accepted,{job_id:source,state:'failed'},defer);
 const pending={status:200,body:{accepted:true,source_repair_pending:true}};
 wakeGithubAfterHostedSourceReceipt({},pending,{job_id:source,state:'complete'},defer);
 wakeGithubAfterHostedSourceReceipt({},pending,{job_id:source,state:'uncertain'},defer);
 wakeGithubAfterHostedSourceReceipt({},pending,{job_id:'other',state:'complete'},defer);
 assert.equal(jobs.length,3);
 await Promise.all(jobs);
 assert.match(worker,/wakeGithubAfterHostedSourceReceipt\(env,result,body,defer,fetcher\)/);
});
test('receipt and cron share one VPS patch lease and retain a single fresh follow-up',async()=>{
 const {enableVpsLaneIsolation,runGithubPatchLane,runCloudScheduledLanes:run}=await import('../integrations/hud-cloud/scheduled-lanes.mjs?source-receipt');
 enableVpsLaneIsolation();
 const held=Promise.withResolvers(),entered=Promise.withResolvers(),secondHeld=Promise.withResolvers(),secondEntered=Promise.withResolvers(),calls=[];
 const first=runGithubPatchLane(async()=>{calls.push('first');entered.resolve();await held.promise;});
 await entered.promise;
 assert.equal(await runGithubPatchLane(async()=>{calls.push('old receipt');}),'scheduled_patch_still_running');
 await assert.rejects(run({...defaultFns(),patch:async()=>{calls.push('latest cron');secondEntered.resolve();await secondHeld.promise;}}),/scheduled_patch_still_running/);
 assert.deepEqual(calls,['first'],'never overlap or replay a live writer');
 held.resolve();
 // Allow the original operation to finish and the coalesced pass to begin;
 // unresolved old code must fail promptly instead of hanging on secondEntered.
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(calls,['first','latest cron'],'a receipt behind a live writer cannot vanish until the five-minute cron');
 await secondEntered.promise;
 assert.equal(await runGithubPatchLane(async()=>{calls.push('next receipt');}),'scheduled_patch_still_running');
 assert.deepEqual(calls,['first','latest cron']);
 secondHeld.resolve();await first;
 assert.deepEqual(calls,['first','latest cron','next receipt'],'each real new wake is coalesced behind the same lease');
 assert.equal(await runGithubPatchLane(async()=>{calls.push('later');}),null);
 assert.deepEqual(calls,['first','latest cron','next receipt','later']);
});
