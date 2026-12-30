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

// Name the actions under test, so a newly added one cannot break unrelated checks.
const core=list=>list.filter(a=>['services','copy-review','quote','handoff'].includes(a.action)).map(a=>[a.action,a.state]);
test('verified preview is the actual editable file, independent review is next and approval stays open',async()=>{
 const {db,sqlite}=fixture();
 const actions=await reconcileProjectActions(db,now);
 assert.deepEqual(core(actions),[['services','verified'],['copy-review','ready']]);
 const saved=await readProjectActions(db,project,1);
 assert.equal(saved.find(a=>a.action==='copy-review').dependency,'services');
 const ordered=await prioritizeActions(db,[['research_next'],['website_quality']]);
 assert.equal(ordered[0][0],'website_quality');
 const bytes=Buffer.from(await (await projectDeliveryPacket(db,project,1,now)).arrayBuffer());
 const preview=await (await projectWebsitePreview(db,project,job,sha,now)).text();
 assert.ok(bytes.includes(Buffer.from(preview)));
 assert.equal(saved.find(a=>a.action==='services').artifact_sha256,createHash('sha256').update(preview).digest('hex'));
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
 const unproven=await reconcileProjectActions(db,now);
 assert.deepEqual(core(unproven),[['services','blocked'],['copy-review','blocked'],['quote','ready'],['handoff','blocked']]);
 assert.ok(unproven.every(a=>a.action==='quote'||a.state==='blocked'),'nothing else advances without receipts');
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
 const claimed=runs.flat().map(a=>a.action);
 assert.ok(claimed.length>0);assert.equal(new Set(claimed).size,claimed.length,'competing leases never verify an action twice');
 sqlite.prepare("UPDATE hud_project_actions SET lease='other',lease_until=?").run(now+100);
 assert.deepEqual(await reconcileProjectActions(db,now+1),[]);
 assert.equal((await reconcileProjectActions(db,now+101)).length,claimed.length);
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
 const quoteStates=async at=>(await reconcileProjectActions(db,at,validateClientFile)).filter(a=>['quote','handoff'].includes(a.action)).map(a=>a.state);
 assert.deepEqual(await quoteStates(now),['verified','ready']);
 sqlite.prepare("UPDATE hud_cloud_workforce_jobs SET output='I will write a plan.' WHERE id=?").run(id);
 assert.deepEqual(await quoteStates(now+1),['blocked','blocked']);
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
 assert.equal(actions.find(a=>a.action==='handoff').state,'waiting_for_review');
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
 // No application daily ceiling: verified free provider availability governs.
 assert.equal(stats.provider_limited,true);
 assert.equal(stats.overall_slot,null);
 assert.equal(stats.background_slot,null);
 assert.equal(stats.saved_outputs,1);
 sqlite.exec("UPDATE hud_cloud_workforce_jobs SET state='uncertain'");
 const current=await businessThroughput(db,now+2);
 assert.equal(current.overall_slot,null);
 assert.equal(current.saved_outputs,0);
 const ask=await runAutonomyCommand('continue work',async()=>Response.json({inference_started:false,mac_required:false,source:'authorized_business_autonomy',project_present:true,state:'already_working',active_jobs:1,active_terminal:0,saved_project_results:0,throughput:current}));
 assert.match(ask.brief,/0 running, 0 queued, 1 unresolved/);
 assert.match(ask.text,/47 total workforce attempts/);
 assert.doesNotMatch(ask.text,/already working|provider quota|fixture-connection/);
});


test('Walter review precedes ordinary producers but preserves ready project action priority',async()=>{
 const {db,sqlite}=fixture();
 await reconcileProjectActions(db,now);
 const stages=[['initial_business'],['client_operations_next'],['supervisor_review'],['system_project'],['client_operations'],['research_next'],['website_quality'],['objective_replenishment']];
 const ready=(await prioritizeActions(db,stages)).map(([name])=>name);
 assert.deepEqual(ready,['system_project','client_operations','website_quality','supervisor_review','initial_business','client_operations_next','research_next','objective_replenishment']);
 sqlite.exec("UPDATE hud_project_actions SET state='blocked'");
 const empty=(await prioritizeActions(db,stages)).map(([name])=>name);
 assert.deepEqual(empty,['system_project','client_operations','supervisor_review','initial_business','client_operations_next','research_next','website_quality','objective_replenishment']);
 sqlite.close();
});
