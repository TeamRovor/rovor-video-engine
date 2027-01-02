import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {selectPreflightJob,discoveryPrompt,hasQueuedDiscoveryPlan,retireQueuedDiscoveryPlans} from '../integrations/hud-cloud/approved-workforce.mjs';
import {classifyDiscoveryEvidence,verifyDiscoveryJobFreshness} from '../integrations/hud-cloud/discovery-preflight.mjs';

const NOW=Date.parse('2026-11-11T02:05:00.000Z');
function setup(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(query){
  const statement=sql.prepare(query);let values=[];
  const bound={bind(...args){values=args;return bound;},
   async first(){return statement.get(...values)||null;},
   async all(){return {results:statement.all(...values)};},
   async run(){return {meta:{changes:Number(statement.run(...values).changes)}};}};
  return bound;
 }};
 sql.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 const add=(key,order)=>{
  // Exact historic report, not a fabricated runnable code task. The current
  // scheduler no longer creates this row and the selector never claims it.
  const id='gc-rec-'+createHash('sha256').update('rovor-discovery-v2:'+key).digest('hex').slice(0,48),at=NOW+order;
  sql.prepare('INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority) VALUES(?,?,?,?,?,90)').run('evidence-'+key,key,Math.floor(at/86400000),at,'Verified metadata '+key);
  sql.prepare(`INSERT INTO hud_cloud_workforce_jobs
   (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
   VALUES(?,?,?,?,?,?,?,?,?,'queued','not_recorded')`).run(
   id,'cloud-discovery-'+key,'Mike','code_review','Investigate verified GitHub discovery '+key,discoveryPrompt(key,90),'a'.repeat(40),'v2',at);
  return id;
 };
 const addSource=(id,at)=>{
  const path='dashboard/command-center/native-v8-9/hud-mobile.css',snippet='padding:1px;',digest=createHash('sha256').update(snippet).digest('hex');
  sql.prepare(`INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
   VALUES(?,?,'Mike','code_review','Repair pinned public source',? ,?,'v2',?,'queued','not_recorded')`).run(id,id,JSON.stringify({path,base_commit:'a'.repeat(40),blob_sha:'b'.repeat(40),source_excerpt:snippet,objective:'Fix repository file '+path+':1: Keep the scoped padding readable.'}),'a'.repeat(40),at);
  sql.prepare('INSERT INTO hud_github_patch_task_sources VALUES(?,?,?,?,?,?,?,?,?)').run(id,path,'a'.repeat(40),'b'.repeat(40),digest,snippet,1,1,at);
  return id;
 };
 const state=id=>({...sql.prepare('SELECT state,error_code,started_at FROM hud_cloud_workforce_jobs WHERE id=?').get(id)});
 const noInference=(claims=0)=>{
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE started_at IS NOT NULL').get().n,0);
  assert.equal(sql.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,claims);
  for(const table of ['hud_hosted_workforce_usage','hud_cloud_workforce_usage'])assert.equal(sql.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
 };
 return {sql,DB,add,addSource,state,noInference};
}

test('newer failed push supersedes only the older exact CI job',()=>{
 assert.deepEqual(classifyDiscoveryEvidence({state:'newer_check_failed',related_id:52037932199},'run-52037626022'),
  {state:'stale',reason:'newer_check_failed'});
 assert.deepEqual(classifyDiscoveryEvidence({state:'check_failed'},'run-52037932199'),
  {state:'actionable',reason:'check_failed'});
 for(const related_id of [null,0,-1,'52037932199',52037626022,1.5,1000000000000]){
  assert.deepEqual(classifyDiscoveryEvidence({state:'newer_check_failed',related_id},'run-52037626022'),{state:'unavailable'});
 }
 assert.deepEqual(classifyDiscoveryEvidence({state:'newer_check_failed',related_id:52037932199},'issue-52037626022'),{state:'unavailable'});
 assert.deepEqual(classifyDiscoveryEvidence({state:'check_in_progress'},'run-52037932199'),{state:'unavailable'});
 assert.deepEqual(classifyDiscoveryEvidence({state:'newer_check_passed',related_id:52037932199},'run-52037626022'),
  {state:'stale',reason:'newer_check_passed'});
});

test('superseded push and its successor remain metadata; exact legacy reports retire without inference',async()=>{
 const s=setup(),old=s.add('run-52037626022',0),successor=s.add('run-52037932199',1);
 const evidence=s.sql.prepare('SELECT * FROM hud_auto_discovery_inbox ORDER BY created_at').all();
 assert.deepEqual(classifyDiscoveryEvidence({state:'newer_check_failed',related_id:52037932199},'run-52037626022'),{state:'stale',reason:'newer_check_failed'});
 assert.deepEqual(classifyDiscoveryEvidence({state:'check_failed'},'run-52037932199'),{state:'actionable',reason:'check_failed'});
 let checked=0;const result=await selectPreflightJob(s.DB,null,NOW+1000,async()=>{checked++;return {state:'actionable'};});
 assert.equal(result.next,null);assert.equal(result.staleDiscarded,0);assert.equal(checked,0);
 assert.equal(await hasQueuedDiscoveryPlan(s.DB,NOW+1000),true);
 assert.equal(await retireQueuedDiscoveryPlans(s.DB,NOW+1000),2);
 for(const id of [old,successor])assert.deepEqual(s.state(id),{state:'failed',error_code:'owner_focus_plan_only',started_at:null});
 assert.deepEqual(s.sql.prepare('SELECT * FROM hud_auto_discovery_inbox ORDER BY created_at').all(),evidence);
 assert.equal(await retireQueuedDiscoveryPlans(s.DB,NOW+1001),0);s.noInference();s.sql.close();
});

test('one shift retires plan-only reports and can select a real pinned source assignment',async()=>{
 const s=setup(),first=s.add('issue-2345',0),second=s.add('issue-2346',1),actual=s.addSource('gc-patch-src-'+'a'.repeat(40),NOW+2);
 let checked=0;const route=[{route:'groq/openai/gpt-oss-20b',provider:'groq',connection_id:'fixture-connection',capability_kinds:['code','review']}];
 assert.equal(await retireQueuedDiscoveryPlans(s.DB,NOW+1000),2);
 const result=await selectPreflightJob(s.DB,null,NOW+1000,async()=>{checked++;return {state:'actionable'};},24,route);
 assert.equal(result.next?.id,actual);assert.equal(result.staleDiscarded,0);assert.equal(result.blocked,null);assert.equal(checked,0);
 for(const id of [first,second])assert.deepEqual(s.state(id),{state:'failed',error_code:'owner_focus_plan_only',started_at:null});
 assert.deepEqual(s.state(actual),{state:'queued',error_code:null,started_at:null});s.noInference();s.sql.close();
});

test('at most sixteen exact legacy reports retire per pass without replay or inference',async()=>{
 const s=setup(),ids=Array.from({length:17},(_,i)=>s.add('issue-'+(2345+i),i));
 assert.equal(await retireQueuedDiscoveryPlans(s.DB,NOW+1000),16);
 for(const id of ids.slice(0,16))assert.deepEqual(s.state(id),{state:'failed',error_code:'owner_focus_plan_only',started_at:null});
 assert.deepEqual(s.state(ids[16]),{state:'queued',error_code:null,started_at:null});
 assert.equal(await hasQueuedDiscoveryPlan(s.DB,NOW+1000),true);
 assert.equal(await retireQueuedDiscoveryPlans(s.DB,NOW+1001),1);
 assert.equal(await retireQueuedDiscoveryPlans(s.DB,NOW+1002),0);
 assert.equal(await hasQueuedDiscoveryPlan(s.DB,NOW+1002),false);
 assert.equal(s.sql.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,17);
 assert.equal((await selectPreflightJob(s.DB,null,NOW+1002,()=>{throw Error('no discovery inference');})).next,null);
 s.noInference();s.sql.close();
});

test('unavailable evidence, changed or claimed reports and STOP cannot authorize dispatch or unsafe retirement',async()=>{
 const s=setup(),exact=s.add('issue-2345',0),changed=s.add('issue-2346',1),claimed=s.add('issue-2347',2);
 // Unknown exact-source metadata remains unavailable; it does not turn a
 // numeric plan into executable work or invent a verification result.
 assert.deepEqual(await verifyDiscoveryJobFreshness({},'cloud-discovery-issue-2346',NOW,()=>{throw Error('no configured GitHub read');}),{state:'unavailable'});
 s.sql.prepare("UPDATE hud_cloud_workforce_jobs SET prompt='Different unverified prompt' WHERE id=?").run(changed);
 s.sql.prepare('INSERT INTO hud_hosted_workforce_claims VALUES(?,?,?,?,?,?,?,?)').run(claimed,'a'.repeat(64),NOW+60000,'groq/openai/gpt-oss-20b','groq','openai/gpt-oss-20b','fixture',null);
 s.sql.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
 assert.equal(await hasQueuedDiscoveryPlan(s.DB,NOW+1000),false);
 assert.equal(await retireQueuedDiscoveryPlans(s.DB,NOW+1000),0);
 assert.equal(s.state(exact).state,'queued');
 s.sql.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
 assert.equal(await retireQueuedDiscoveryPlans(s.DB,NOW+1001),1);
 assert.deepEqual(s.state(exact),{state:'failed',error_code:'owner_focus_plan_only',started_at:null});
 for(const id of [changed,claimed])assert.deepEqual(s.state(id),{state:'queued',error_code:null,started_at:null});
 assert.equal(await retireQueuedDiscoveryPlans(s.DB,NOW+1002),0);
 let checked=0;const result=await selectPreflightJob(s.DB,null,NOW+1002,async()=>{checked++;return {state:'unavailable'};});
 assert.equal(result.next,null);assert.equal(result.blocked.state,'idle_or_safety_limited');assert.equal(result.blocked.dispatched,0);assert.equal(checked,0);assert.equal(result.staleDiscarded,0);
 assert.equal(s.sql.prepare('SELECT COUNT(*) n FROM hud_auto_discovery_inbox').get().n,3);
 s.noInference(1);s.sql.close();
});

test('empty queue remains safely idle',async()=>{
 const s=setup();
 const result=await selectPreflightJob(s.DB,null,NOW,()=>{throw Error('not called');});
 assert.equal(result.next,null);
 assert.equal(result.blocked.state,'idle_or_safety_limited');
 assert.equal(result.staleDiscarded,0);
});


test('hosted runnable priority favors explicit work, curated source and review over older report-only discovery',async()=>{
 const s=setup(),report=s.add('issue-2345',0);
 const addJob=(id,employee,at)=>s.sql.prepare(`INSERT INTO hud_cloud_workforce_jobs
  (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
  VALUES(?,?,?,'code_review','Public task','Scoped fixture',?,'v2',?,'queued','not_recorded')`).run(id,id,employee,'a'.repeat(40),at);
 s.addSource('gc-patch-src-fixture',NOW+1);
 addJob('gc-explicit-fixture','Hank',NOW+2);
 s.sql.prepare('INSERT INTO hud_owner_canonical_assignments VALUES(?,?,?)').run('gc-explicit-fixture','d'.repeat(64),NOW+2);
 addJob('wr-fixture','Walter',NOW+3);
 const routes=[{route:'groq/openai/gpt-oss-20b',provider:'groq',connection_id:'fixture-connection',capability_kinds:['code','review']}];
 let checks=0;
 const pick=()=>selectPreflightJob(s.DB,null,NOW+1000,async()=>{checks++;return {state:'actionable'};},24,routes);
 const finish=id=>s.sql.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed' WHERE id=?").run(id);
 assert.equal((await pick()).next.id,'wr-fixture');finish('wr-fixture');
 assert.equal((await pick()).next.id,'gc-explicit-fixture');finish('gc-explicit-fixture');
 assert.equal((await pick()).next.id,'gc-patch-src-fixture');assert.equal(checks,0);
 // A job-specific expired hold still excludes this exact route, without
 // starving a distinct genuinely pinned source job or falling back to a plan.
 s.sql.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,?)').run('gc-patch-src-fixture',routes[0].route,'groq','fixture-connection',NOW-5000,NOW-1000,1);
 const fallback=s.addSource('gc-patch-src-fallback',NOW+4);
 assert.equal((await pick()).next.id,fallback);finish(fallback);
 const blocked=await pick();assert.equal(blocked.next,null);assert.equal(blocked.blocked.state,'no_verified_free_route_for_job');assert.equal(checks,0);
 assert.equal(s.state('gc-patch-src-fixture').state,'queued');assert.equal(s.state(report).state,'queued');
 const direct=await selectPreflightJob(s.DB,null,NOW+1000,()=>{throw Error('numeric discovery cannot run');});
 assert.equal(direct.next.id,'gc-patch-src-fixture','legacy direct FIFO still selects genuine source, never raw reports');
 assert.equal(await retireQueuedDiscoveryPlans(s.DB,NOW+1000),1);
 assert.deepEqual(s.state(report),{state:'failed',error_code:'owner_focus_plan_only',started_at:null});s.noInference();s.sql.close();
});
