import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {projectWebsitePreview,WEBSITE_PREVIEW_PROJECT as project,
 WEBSITE_PREVIEW_JOB as job,WEBSITE_PREVIEW_TASK as task,WEBSITE_COPY_DISCLAIMER as disclaimer
} from '../integrations/hud-cloud/project-website-preview.mjs';
const copy={version:1,headline:'A clearer digital presence for your business',
 subheadline:'Bring your services, branding and customer inquiries together in a focused website.',
 services:[{title:'Website & landing pages',description:'Create an easy-to-read mobile page around a clear customer action.'},
 {title:'Brand and content',description:'Organize approved copy, images and visual identity into a cohesive presentation.'},
 {title:'Customer inquiries',description:'Plan a straightforward contact and quote-request flow around your agreed scope.'}],
 cta:'Discuss your website',disclaimer};
const output=JSON.stringify(copy),sha=createHash('sha256').update(output).digest('hex'),source='a'.repeat(40),now=1798161000000;
function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 sqlite.prepare(`INSERT INTO hud_project_revisions(id,revision,request_id,title,objective,next_action,priority,stage,milestones,updated_at)
 VALUES(?,1,?,'Private project name','Do not expose private objective','Private next action','high','active','[]',?)`).run(project,'fixture-project-request',now-3000);
 sqlite.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256)
 VALUES(?,?,'Jane','plan','Private title','PRIVATE PROMPT MUST NOT LEAK',?,'v2',?,?,?,'needs_review','free-model',?,?)`)
 .run(job,task,source,now-3000,now-2000,now-1000,output,sha);
 sqlite.prepare('INSERT INTO hud_project_assignment_links(project_id,job_id,linked_at) VALUES(?,?,?)').run(project,job,now-3000);
 sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(job,sha,'groq','groq/free-model','free-model',20,45,now-1000,'private-request',0);
 sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(job,'d'.repeat(64),now+1000,'groq/free-model','groq','free-model','fixture-connection',now-2000);
 sqlite.exec("UPDATE hud_cloud_workforce_control SET enabled=1");
 sqlite.prepare('UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?').run(source,now-5000,now+3600000);
 const db={prepare(sql){
  const stmt=sqlite.prepare(sql);
  const wrap=(...args)=>({bind:wrap,first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})});
  return wrap();
 }};
 db.batch=rows=>rows.map(row=>{const all=row.all();return {...all,meta:sqlite.prepare('SELECT changes() AS changes').get()};});
 return {sqlite,db};
}
import {prioritizeActions,reconcileProjectActions,readProjectActions} from '../integrations/hud-cloud/project-actions.mjs';
import {projectDeliveryPacket} from '../integrations/hud-cloud/project-delivery-packet.mjs';
import {verifyProjectPacket} from '../tools/rovor-private-live-readback.mjs';
import {stagingAvailable} from '../integrations/hud-cloud/business-quality.mjs';
import {runAutonomyCommand} from '../dashboard/command-center/native-v8-9/chat-autonomy.mjs';
import {CLIENT_QUOTE_PROJECT as client} from '../integrations/hud-cloud/client-quote-workbook.mjs';

test('verified preview is the actual editable file, independent review is next and approval stays open',async()=>{
 const {db,sqlite}=fixture();
 const actions=await reconcileProjectActions(db,now);
 assert.deepEqual(actions.map(a=>a.state),['verified','ready']);
 const saved=await readProjectActions(db,project,1);
 assert.equal(saved[1].dependency,'services');
 const ordered=await prioritizeActions(db,[['research_next'],['website_quality']]);
 assert.equal(ordered[0][0],'website_quality');
 const bytes=Buffer.from(await (await projectDeliveryPacket(db,project,1,now)).arrayBuffer());
 const preview=await (await projectWebsitePreview(db,project,job,sha,now)).text();
 assert.ok(bytes.includes(Buffer.from(preview)));
 assert.equal(saved[0].artifact_sha256,createHash('sha256').update(preview).digest('hex'));
 const detail={project:{id:project,revision:1},assignments:[{id:job,output_sha256:sha,state:'needs_review'}],website_preview:{job_id:job,sha256:sha}};
 assert.equal(verifyProjectPacket(bytes,detail).services_page_verified,true);
 bytes[bytes.indexOf(Buffer.from(preview))]^=1;
 assert.throws(()=>verifyProjectPacket(bytes,detail),/private_project_packet_unverified/);
 assert.equal(sqlite.prepare('SELECT human_review FROM hud_cloud_workforce_jobs').get().human_review,'not_recorded');
 const ask=async()=>runAutonomyCommand('continue work',async()=>Response.json({inference_started:false,mac_required:false,source:'authorized_business_autonomy',project_present:true,state:'waiting',active_jobs:0,active_terminal:0,saved_project_results:1,project_actions:actions}));
 assert.equal((await ask()).links[0].href,actions[0].preview);
 actions[0].preview='https://example.org/';
 assert.equal((await ask()).links.length,1);
});
test('missing receipt and ambiguous jobs block the affected resource only, no replay',async()=>{
 const {db,sqlite}=fixture();
 sqlite.prepare("INSERT INTO hud_project_revisions SELECT ?,revision,request_id,title,objective,next_action,priority,stage,milestones,artifact_id,artifact_sha256,updated_at FROM hud_project_revisions").run(client);
 sqlite.exec("DELETE FROM hud_hosted_workforce_usage");
 assert.deepEqual((await reconcileProjectActions(db,now)).map(a=>a.state),['blocked','blocked','ready','blocked']);
 sqlite.exec("UPDATE hud_cloud_workforce_jobs SET state='uncertain'");
 assert.match((await reconcileProjectActions(db,now+1))[0].next_action,/reconcile/i);
 for(const [key,expected] of [['client',1],['site',0]])assert.equal(sqlite.prepare('SELECT ('+stagingAvailable(key)+') AS ok').get().ok,expected);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,1);
});
test('STOP, revision changes and competing leases fence private verification',async()=>{
 const {db,sqlite}=fixture();
 sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
 assert.deepEqual(await reconcileProjectActions(db,now),[]);
 sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const runs=await Promise.all([reconcileProjectActions(db,now),reconcileProjectActions(db,now)]);
 assert.equal(runs.flat().length,2);
 sqlite.prepare("UPDATE hud_project_actions SET lease='other',lease_until=?").run(now+100);
 assert.deepEqual(await reconcileProjectActions(db,now+1),[]);
 assert.equal((await reconcileProjectActions(db,now+101)).length,2);
 sqlite.exec("UPDATE hud_project_revisions SET stage='closed'");
 assert.deepEqual(await reconcileProjectActions(db,now+102),[]);
});

import {validateClientFile} from '../integrations/hud-cloud/client-operations-next.mjs';
test('verified quote opens handoff work and edited intake bytes invalidate the dependency',async()=>{
 const {db,sqlite}=fixture();
 const id='gc-biz-client-operations-intake-v1',text=['Client and project details','Scope and quote','Asset intake','Rights and permissions','Approval and revisions'].map(h=>'## '+h+'\n[Name] ____  [Date] ____  [Signature] ____  [Other] ____').join('\n')+'\n| Quantity | Rate | Subtotal | Tax | Total |\n|---|---|---|---|---|\n| | | | | |';
 const digest=createHash('sha256').update(text).digest('hex');
 sqlite.prepare("INSERT INTO hud_project_revisions SELECT ?,2,request_id,title,objective,next_action,priority,stage,milestones,?,?,updated_at FROM hud_project_revisions").run(client,id,digest);
 sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256) SELECT ?,?,'Gus',kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,?,? FROM hud_cloud_workforce_jobs").run(id,'rovor-'+id,text,digest);
 sqlite.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(client,id,now-3000);
 sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,digest,'groq','groq/free-model','free-model',20,45,now-1000,'receipt-2',0);
 sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'e'.repeat(64),now+1000,'groq/free-model','groq','free-model','fixture-connection',now-2000);
 assert.deepEqual((await reconcileProjectActions(db,now,validateClientFile)).slice(2).map(a=>a.state),['verified','ready']);
 sqlite.prepare("UPDATE hud_cloud_workforce_jobs SET output='I will write a plan.' WHERE id=?").run(id);
 assert.deepEqual((await reconcileProjectActions(db,now+1,validateClientFile)).slice(2).map(a=>a.state),['blocked','blocked']);
});

import {advanceClientOperations,CLIENT_OPERATIONS_JOB_IDS} from '../integrations/hud-cloud/client-operations-next.mjs';
import {handoffForm} from '../integrations/hud-cloud/project-delivery-packet.mjs';
function clientFixture(usable=true){
 const {db,sqlite}=fixture();
 sqlite.prepare('INSERT INTO hud_hosted_bootstrap_route VALUES(1,?,?,?,?,?)').run('fixture','d'.repeat(64),now,now,'fixture-key');
 const assignments=[];
 for(const [index,id] of CLIENT_OPERATIONS_JOB_IDS.entries()){
  const headings=index?['Delivery checklist','File handoff','Acceptance and revisions','Rights and retention','Client sign-off']:['Client and project details','Scope and quote','Asset intake','Rights and permissions','Approval and revisions'];
  const body=headings.map(h=>'## '+h+'\n'+(usable||!index?'Project [name] ____  Version ____  Notes ____  Signature ____':'I will create the requested details for this section at a later date.')).join('\n\n');
  const digest=createHash('sha256').update(body).digest('hex');
  sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,output,output_sha256) SELECT ?,?,?,kind,title,prompt,source_commit,revision,created_at,started_at,finished_at,state,actual_model,?,? FROM hud_cloud_workforce_jobs WHERE id=?").run(id,'rovor-'+id,index?'Jane':'Gus',body,digest,job);
  sqlite.prepare('INSERT INTO hud_project_assignment_links VALUES(?,?,?)').run(client,id,now-3000);
  sqlite.prepare('INSERT INTO hud_hosted_workforce_usage VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,digest,'groq','groq/free-model','free-model',20,45,now-1000,'client-'+index,0);
  sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,String(index).repeat(64),now+1000,'groq/free-model','groq','free-model','fixture-connection',now-2000);
  assignments.push({id,output_sha256:digest,state:'needs_review'});
 }
 const milestones=['Scope','Intake','Handoff','Approval'].map((title,i)=>({title,done:i<2}));
 sqlite.prepare("INSERT INTO hud_project_revisions SELECT ?,2,?,title,objective,next_action,priority,stage,?,?,?,updated_at FROM hud_project_revisions WHERE id=?").run(client,'1cefd927-4346-4b7e-8fe0-0c84b77a51a3',JSON.stringify(milestones),assignments[0].id,assignments[0].output_sha256,project);
 return {db,sqlite,assignments};
}
test('complete headings and a valid receipt cannot advance a prose-only handoff or trigger a replay',async()=>{
 const {db,sqlite}=clientFixture(false);
 for(const at of [now,now+1])assert.equal((await advanceClientOperations({DB:db},at)).state,'result_needs_completion');
 assert.equal(sqlite.prepare('SELECT MAX(revision) AS n FROM hud_project_revisions WHERE id=?').get(client).n,2);
 assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM hud_cloud_workforce_jobs').get().n,3);
});
test('editable handoff is byte-verified, waits for review and is invalidated by losing intake evidence',async()=>{
 const {db,sqlite,assignments}=clientFixture();
 assert.equal((await advanceClientOperations({DB:db},now)).state,'milestone_completed');
 const actions=await reconcileProjectActions(db,now,validateClientFile);
 assert.equal(actions.at(-1).state,'waiting_for_review');
 const bytes=Buffer.from(await (await projectDeliveryPacket(db,client,3,now)).arrayBuffer());
 const detail={project:{id:client,revision:3},assignments};
 assert.equal(verifyProjectPacket(bytes,detail).client_handoff_verified,true);
 const offset=bytes.indexOf(Buffer.from(handoffForm));
 assert.ok(offset>0);
 bytes[offset]^=1;
 assert.throws(()=>verifyProjectPacket(bytes,detail),/private_project_packet_unverified/);
 sqlite.prepare('DELETE FROM hud_hosted_workforce_usage WHERE job_id=?').run(assignments[0].id);
 assert.equal((await advanceClientOperations({DB:db},now+1)).state,'result_needs_completion');
});

import {businessThroughput} from '../integrations/hud-cloud/business-autonomy.mjs';
test('Ask reports real rolling attempts, retries and unresolved calls separately from saved outputs',async()=>{
 const {db,sqlite}=fixture(),day=86400000;
 const retry=sqlite.prepare('INSERT INTO hud_hosted_retry_history VALUES(?,?,?,?,?,?,?,?,?,?,?)');
 for(let n=0;n<48;n++){
  const at=now-day+n;
  retry.run(job,String(n),'groq/free-model','groq','fixture','free-model',at-1,at+10,at,at+1,at+2);
 }
 const stats=await businessThroughput(db,now);
 assert.equal(stats.attempts,49);
 assert.equal(stats.overall_slot,now+2);
 assert.equal(stats.background_slot,now+26);
 assert.equal(stats.saved_outputs,1);
 sqlite.exec("UPDATE hud_cloud_workforce_jobs SET state='uncertain'");
 const current=await businessThroughput(db,now+2);
 assert.equal(current.overall_slot,null);
 assert.equal(current.saved_outputs,0);
 const ask=await runAutonomyCommand('continue work',async()=>Response.json({inference_started:false,mac_required:false,source:'authorized_business_autonomy',project_present:true,state:'already_working',active_jobs:1,active_terminal:0,saved_project_results:0,throughput:current}));
 assert.match(ask.brief,/0 running, 0 queued, 1 unresolved/);
 assert.match(ask.text,/47\/48 overall/);
 assert.doesNotMatch(ask.text,/already working|provider quota|fixture-connection/);
});


test('Walter review and canonical objective replenishment precede unprioritized producers but preserve ready project action priority',async()=>{
 const {db,sqlite}=fixture();
 await reconcileProjectActions(db,now);
 const stages=[['initial_business'],['client_operations_next'],['supervisor_review'],['system_project'],['client_operations'],['research_next'],['website_quality'],['motion_portfolio'],['original_audio'],['project_actions'],['objective_replenishment'],['discovery_recovery'],['template_recovery']];
 const ready=(await prioritizeActions(db,stages)).map(([name])=>name);
 assert.deepEqual(ready,['system_project','client_operations','website_quality','discovery_recovery','supervisor_review','template_recovery','initial_business','objective_replenishment','client_operations_next','research_next','motion_portfolio','original_audio','project_actions']);
 sqlite.exec("UPDATE hud_project_actions SET state='blocked'");
 const empty=(await prioritizeActions(db,stages)).map(([name])=>name);
 assert.deepEqual(empty,['system_project','client_operations','discovery_recovery','supervisor_review','template_recovery','initial_business','objective_replenishment','client_operations_next','research_next','website_quality','motion_portfolio','original_audio','project_actions']);
 sqlite.close();
});

test('temporary project-priority read failure retains recovery, review and objective precedence with every stage present',async()=>{
 const names=['system_project','client_operations','initial_business','research_next','objective_replenishment','template_recovery','motion_portfolio','discovery_recovery','supervisor_review','original_audio'];
 const stages=names.map(name=>[name,()=>name]);
 const db={prepare(){throw Error('private database error');}};
 const ordered=await prioritizeActions(db,stages);
 assert.deepEqual(ordered.map(([name])=>name),['system_project','client_operations','discovery_recovery','supervisor_review','template_recovery','initial_business','objective_replenishment','research_next','motion_portfolio','original_audio']);
 assert.deepEqual(new Set(ordered),new Set(stages));
 // The actual business-maintenance fallback is also registered in core-first
 // order, so an optional priority read cannot reintroduce the old starvation.
 const source=readFileSync(new URL('../integrations/hud-cloud/business-autonomy.mjs',import.meta.url),'utf8');
 const registration=source.slice(source.indexOf('const stages=['),source.indexOf('const ordered=await prioritizeActions'));
 const order=[...registration.matchAll(/\['([a-z_]+)'/g)].map(m=>m[1]);
 for(const name of ['discovery_recovery','supervisor_review','template_recovery','initial_business'])assert(order.indexOf(name)>=0&&order.indexOf(name)<order.indexOf('objective_replenishment'));
 for(const name of ['research_next','motion_portfolio','original_audio','project_actions'])assert(order.indexOf('objective_replenishment')>=0&&order.indexOf('objective_replenishment')<order.indexOf(name));
 assert.equal(new Set(order).size,order.length);
});

// The cron’s independent discovery lane may already have returned queue_busy
// while maintenance was still closing an expired unknown report. Use a real
// D1-shaped SQLite fixture and an existing distinct evidence item: recovery
// must preserve that metadata without dispatching a retired plan or model call.
async function recoveryFixture(at){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(sql){const stmt=sqlite.prepare(sql),wrap=(...args)=>({
  bind:wrap,first:()=>stmt.get(...args)??null,all:()=>({results:stmt.all(...args)}),run:()=>({meta:{changes:stmt.run(...args).changes}})
 });return wrap();}};
 DB.batch=rows=>{sqlite.exec('BEGIN');try{const result=rows.map(row=>row.run());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}};
 sqlite.exec("UPDATE hud_cloud_workforce_control SET enabled=1");
 sqlite.prepare("UPDATE hud_cloud_workforce_series SET active=1,source_commit=?,approved_at=?,expires_at=?").run(source,at-60000,at+3600000);
 sqlite.prepare("INSERT INTO hud_hosted_bootstrap_route(id,connection_id,marker,verified_at,activated_at) VALUES(1,?,?,?,?)").run('fixture-route','c'.repeat(64),at,at);
 sqlite.prepare("INSERT INTO hud_hosted_worker_contact(id,observed_at) VALUES(1,?)").run(at);
 const previous='issue-700',next='issue-701',id='gc-rec-'+createHash('sha256').update('rovor-discovery-v2:'+previous).digest('hex').slice(0,48);
 const insert=sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')");
 insert.run('old-evidence',previous,Math.floor(at/86400000),at-20000,'Verified prior public defect',95);
 const {discoveryPrompt}=await import('../integrations/hud-cloud/approved-workforce.mjs');
 // Historical exact authorized report; current intake deliberately cannot produce one.
 sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state) VALUES(?,?,'Mike','code_review',?,?,?,'v2',?,'queued')").run(id,'cloud-discovery-'+previous,'Investigate verified GitHub discovery '+previous,discoveryPrompt(previous,95),source,at-15000);
 sqlite.prepare("UPDATE hud_cloud_workforce_jobs SET state='uncertain',started_at=?,finished_at=?,error_code='chat_upstream_unavailable' WHERE id=?").run(at-14000,at-10000,id);
 sqlite.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(id,'a'.repeat(64),at-1000,'gemini/model','gemini','model','fixture',at-13000);
 insert.run('new-evidence',next,Math.floor(at/86400000),at-500,'Distinct verified public defect',90);
 sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state) VALUES(1,?,?,'no_new_evidence_backed_work')").run(at-100,at-100);
 return {sqlite,env:{DB,ROVOR_NATIVE_DISCOVERY_ENABLED:'true',ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',ROVOR_GITHUB_APP_PRIVATE_KEY:'-----BEGIN PRIVATE KEY-----\n'+'A'.repeat(600)+'\n-----END PRIVATE KEY-----'},id,previous,next};
}
test('scheduled maintenance preserves distinct metadata after an exact expired-report closure without admitting plan inference',async t=>{
 const at=Date.now(),{env,sqlite,id,next,previous}=await recoveryFixture(at);
 const {maintainBusinessLanes}=await import('../integrations/hud-cloud/business-autonomy.mjs');
 const deny=t.mock.method(globalThis,'fetch',async()=>{throw Error('network is not needed for existing verified evidence')});
 const result=await maintainBusinessLanes(env,at);
 assert.equal(result.results.discovery_recovery,true);
 assert.equal(result.results.native_discovery?.state,'interval_not_due');
 assert.notEqual(result.results.native_discovery?.assignment_queued,true);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,0);
 assert.equal(sqlite.prepare('SELECT state FROM hud_auto_discovery_inbox WHERE discovery_key=?').get(next).state,'pending_review');
 assert.deepEqual({...sqlite.prepare('SELECT state,error_code,output,actual_model FROM hud_cloud_workforce_jobs WHERE id=?').get(id)},{state:'failed',error_code:'walter_closed_unknown_result',output:null,actual_model:null});
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE task_id=?").get('cloud-discovery-'+previous).n,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_uncertain_closures WHERE job_id=?').get(id).n,1);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,1);
 assert.equal(deny.mock.callCount(),0);
 const repeat=await maintainBusinessLanes(env,at+1);
 assert.equal(repeat.results.discovery_recovery,false);assert.equal(repeat.results.native_discovery,undefined);
 assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,0);
 sqlite.close();
});

test('same-wake recovery never starts discovery on STOP or a merely unconfirmed closure, and other occupied work still blocks dispatch',async t=>{
 const {maintainBusinessLanes}=await import('../integrations/hud-cloud/business-autonomy.mjs');
 const deny=t.mock.method(globalThis,'fetch',async()=>{throw Error('network not expected')});
 for(const reason of ['stopped','standing-expired','unexpired','closure-error','other-uncertain','other-queued']){
  const at=Date.now(),{env,sqlite,id}=await recoveryFixture(at);
  if(reason==='stopped')sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
  if(reason==='standing-expired')sqlite.prepare('UPDATE hud_cloud_workforce_series SET expires_at=?').run(at);
  if(reason==='closure-error')env.DB.batch=()=>{throw Error('unconfirmed fixture batch');};
  if(reason==='unexpired')sqlite.prepare('UPDATE hud_hosted_workforce_claims SET expires_at=? WHERE job_id=?').run(at+1000,id);
  if(reason.startsWith('other-'))sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state) VALUES(?,?,'Jane','plan','Existing distinct work','Public plan',?,'v2',?,?)").run('other-job','other-task',source,at-2000,reason.slice(6));
  const result=await maintainBusinessLanes(env,at);
  const closed=reason.startsWith('other-');
  assert.equal(result.results.discovery_recovery,reason==='closure-error'?undefined:closed,reason);
  if(reason==='closure-error')assert(result.errors.includes('discovery_recovery_unconfirmed'));
  assert.equal(result.results.native_discovery?.state,closed?'queue_busy':undefined,reason);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_uncertain_closures').get().n,closed?1:0,reason);
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE task_id='cloud-discovery-issue-701'").get().n,0,reason);
  sqlite.close();
 }
 assert.equal(deny.mock.callCount(),0);
});

test('explicit continuation shares the same guarded recovery once in synchronous and deferred paths',async t=>{
 const {requestBusinessWork}=await import('../integrations/hud-cloud/business-autonomy.mjs');
 const body={confirm:'continue_public_business_work_v1'};
 const deny=t.mock.method(globalThis,'fetch',async()=>{throw Error('network not expected')});
 for(const deferred of [false,true]){
  const at=Date.now(),{env,sqlite,id,next}=await recoveryFixture(at);
  let work=null;
  const response=await requestBusinessWork(env,body,at,deferred?p=>{assert.equal(work,null);work=p;}:null);
  assert.equal(response.status,200);
  if(deferred){assert.equal(response.body.background_requested,true);assert(work);await work;}
  else{assert.equal(response.body.native_discovery_state,'interval_not_due');assert.notEqual(response.body.state,'queued');assert.equal(response.body.work_counts.queued,0);assert.equal(response.body.inference_started,false);}
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_uncertain_closures WHERE job_id=?').get(id).n,1);
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE task_id=? AND state='queued'").get('cloud-discovery-'+next).n,0);
  assert.equal(sqlite.prepare('SELECT state FROM hud_auto_discovery_inbox WHERE discovery_key=?').get(next).state,'pending_review');
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,1);
  sqlite.close();
 }
 assert.equal(deny.mock.callCount(),0);
});
