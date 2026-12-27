import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {selectPreflightJob} from '../integrations/hud-cloud/approved-workforce.mjs';
import {classifyDiscoveryEvidence} from '../integrations/hud-cloud/discovery-preflight.mjs';

const NOW=Date.parse('2026-11-11T02:05:00.000Z');
function setup(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
 const DB={prepare(query){
  const statement=sql.prepare(query);let values=[];
  const bound={bind(...args){values=args;return bound;},
   async first(){return statement.get(...values)||null;},
   async run(){return {meta:{changes:Number(statement.run(...values).changes)}};}};
  return bound;
 }};
 const add=(num,order)=>{
  sql.prepare(`INSERT INTO hud_cloud_workforce_jobs
   (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
   VALUES(?,?,?,?,?,?,?,?,?,'queued','not_recorded')`).run(
   'gc-rec-proof-'+num,'cloud-discovery-issue-'+num,'Mike','code_review',
   'Inspect public issue '+num,'Investigate GitHub metadata for owner review',
   'a'.repeat(40),'v2',NOW+order);
 };
 return {sql,DB,add};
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

test('superseded push is consumed without inference and the successor remains runnable',async()=>{
 const s=setup();
 const add=(id,at)=>s.sql.prepare(`INSERT INTO hud_cloud_workforce_jobs
  (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
  VALUES(?,?,'Mike','code_review','Investigate CI failure','Scoped fixture',?,'v2',?,'queued','not_recorded')`).run(
   'gc-rec-proof-'+id,'cloud-discovery-run-'+id,'a'.repeat(40),at);
 add(52037626022,NOW);add(52037932199,NOW+1);
 const checked=[];
 const result=await selectPreflightJob(s.DB,null,NOW+1000,async(taskId)=>{
  const key=taskId.slice('cloud-discovery-'.length);checked.push(key);
  return classifyDiscoveryEvidence(key==='run-52037626022'?
   {state:'newer_check_failed',related_id:52037932199}:{state:'check_failed'},key);
 });
 assert.equal(result.next?.id,'gc-rec-proof-52037932199');
 assert.equal(result.staleDiscarded,1);
 assert.deepEqual(checked,['run-52037626022','run-52037932199']);
 const old=s.sql.prepare('SELECT state,error_code,started_at FROM hud_cloud_workforce_jobs WHERE id=?').get('gc-rec-proof-52037626022');
 assert.deepEqual({...old},{state:'failed',error_code:'discovery_no_longer_actionable',started_at:null});
 assert.equal(s.sql.prepare('SELECT started_at FROM hud_cloud_workforce_jobs WHERE id=?').get(result.next.id).started_at,null);
});

test('one shift discards stale evidence and continues to an actionable candidate',async()=>{
 const s=setup();s.add(2345,0);s.add(2346,1);
 const checked=[];
 const result=await selectPreflightJob(s.DB,null,NOW+1000,async taskId=>{
  checked.push(taskId);return {state:taskId.endsWith('2345')?'stale':'actionable'};
 });
 assert.equal(result.next?.id,'gc-rec-proof-2346');
 assert.equal(result.staleDiscarded,1);
 assert.equal(result.blocked,null);
 assert.deepEqual(checked,['cloud-discovery-issue-2345','cloud-discovery-issue-2346']);
 const stale=s.sql.prepare('SELECT state,error_code,started_at FROM hud_cloud_workforce_jobs WHERE id=?').get('gc-rec-proof-2345');
 assert.equal(stale.state,'failed');
 assert.equal(stale.error_code,'discovery_no_longer_actionable');
 assert.equal(stale.started_at,null);
 const next=s.sql.prepare('SELECT state,started_at FROM hud_cloud_workforce_jobs WHERE id=?').get(result.next.id);
 assert.equal(next.state,'queued');assert.equal(next.started_at,null);
});

test('at most three stale discoveries are consumed per shift without claiming inference',async()=>{
 const s=setup();
 for(const [i,num] of [2345,2346,2347,2348].entries())s.add(num,i);
 let checked=0;
 const result=await selectPreflightJob(s.DB,null,NOW+1000,async()=>{checked++;return {state:'stale'};});
 assert.equal(result.next,null);
 assert.equal(result.staleDiscarded,3);
 assert.equal(result.blocked.state,'discovery_no_longer_actionable');
 assert.equal(result.blocked.dispatched,0);
 assert.equal(checked,3);
 assert.equal(s.sql.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='failed'").get().n,3);
 assert.equal(s.sql.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,1);
 assert.equal(s.sql.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE started_at IS NOT NULL").get().n,0);
});

test('unavailable evidence leaves selected work queued and never authorizes a claim',async()=>{
 const s=setup();s.add(2345,0);s.add(2346,1);
 const result=await selectPreflightJob(s.DB,null,NOW+1000,async taskId=>
  ({state:taskId.endsWith('2345')?'stale':'unavailable'}));
 assert.equal(result.next,null);
 assert.equal(result.blocked.state,'discovery_source_unverified');
 assert.equal(result.blocked.dispatched,0);
 assert.equal(result.staleDiscarded,1);
 assert.equal(s.sql.prepare("SELECT state FROM hud_cloud_workforce_jobs WHERE id='gc-rec-proof-2346'").get().state,'queued');
 assert.equal(s.sql.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE started_at IS NOT NULL").get().n,0);
});

test('empty queue remains safely idle',async()=>{
 const s=setup();
 const result=await selectPreflightJob(s.DB,null,NOW,()=>{throw Error('not called');});
 assert.equal(result.next,null);
 assert.equal(result.blocked.state,'idle_or_safety_limited');
 assert.equal(result.staleDiscarded,0);
});


test('hosted runnable priority favors explicit work, curated source and review over older report-only discovery',async()=>{
 const s=setup();s.add(2345,0);
 const addJob=(id,employee,at)=>s.sql.prepare(`INSERT INTO hud_cloud_workforce_jobs
  (id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review)
  VALUES(?,?,?,'code_review','Public task','Scoped fixture',?,'v2',?,'queued','not_recorded')`).run(id,id,employee,'a'.repeat(40),at);
 addJob('gc-patch-src-fixture','Mike',NOW+1);
 s.sql.prepare('INSERT INTO hud_github_patch_task_sources VALUES(?,?,?,?,?,?,?,?,?)').run('gc-patch-src-fixture','dashboard/command-center/native-v8-9/hud-mobile.css','a'.repeat(40),'b'.repeat(40),'c'.repeat(64),'padding:1px;',1,1,NOW+1);
 addJob('gc-explicit-fixture','Hank',NOW+2);
 s.sql.prepare('INSERT INTO hud_owner_canonical_assignments VALUES(?,?,?)').run('gc-explicit-fixture','d'.repeat(64),NOW+2);
 addJob('wr-fixture','Walter',NOW+3);
 const routes=[{route:'groq/example',provider:'groq',connection_id:'fixture-connection'}];
 let checks=0;
 const pick=()=>selectPreflightJob(s.DB,null,NOW+1000,async()=>{checks++;return {state:'actionable'};},24,routes);
 const finish=id=>s.sql.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed' WHERE id=?").run(id);
 assert.equal((await pick()).next.id,'wr-fixture');finish('wr-fixture');
 assert.equal((await pick()).next.id,'gc-explicit-fixture');finish('gc-explicit-fixture');
 assert.equal((await pick()).next.id,'gc-patch-src-fixture');assert.equal(checks,0);
 // A job-specific expired hold still excludes this exact route, without
 // starving an otherwise runnable discovery job.
 s.sql.prepare('INSERT INTO hud_hosted_workforce_rejections VALUES(?,?,?,?,?,?,?)').run('gc-patch-src-fixture','groq/example','groq','fixture-connection',NOW-5000,NOW-1000,1);
 assert.equal((await pick()).next.id,'gc-rec-proof-2345');assert.equal(checks,1);
 assert.equal(s.sql.prepare("SELECT state FROM hud_cloud_workforce_jobs WHERE id='gc-patch-src-fixture'").get().state,'queued');
 const direct=await selectPreflightJob(s.DB,null,NOW+1000,async()=>({state:'actionable'}));
 assert.equal(direct.next.id,'gc-rec-proof-2345','legacy direct FIFO unchanged');
});
