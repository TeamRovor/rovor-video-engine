import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {runScheduledShift,readScheduledShifts} from '../integrations/ghost-cloud/scheduled-shift.mjs';

function setup({optIn = true, enabled = true} = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(new URL('../integrations/ghost-cloud/scheduled-shift.sql', import.meta.url), 'utf8'));
  db.exec('CREATE TABLE ghost_cloud_control(id INTEGER PRIMARY KEY,enabled INTEGER NOT NULL)');
  db.exec('CREATE TABLE ghost_cloud_jobs(id TEXT PRIMARY KEY);CREATE TABLE ghost_cloud_attempts(job_id TEXT NOT NULL UNIQUE)');
  db.prepare('INSERT INTO ghost_cloud_control(id,enabled) VALUES(1,?)').run(enabled ? 1 : 0);
  const api = {
    prepare(query) {
      let statement = db.prepare(query);
      return {bind(...args) {
        return {
          first: async() => statement.get(...args),
          run: async() => ({meta: {changes: statement.run(...args).changes}}),
          all: async() => ({results: statement.all(...args)})
        };
      }};
    }
  };
  let ts = 1792900000000;
  let n = 0;
  return {db, env: {DB: api, ...(optIn ? {GHOST_CRON_OPT_IN: 'owner-approved-ghost-cron-v1'} : {})},
    clock: () => ++ts, newId: () => 'receipt-' + String(++n).padStart(16, '0')};
}

test('no opt-in writes nothing and calls no model or feed', async() => {
  const s=setup({optIn:false});let calls=0;
  const r=await runScheduledShift(s.env,{replenish:()=>{calls++;},tick:()=>{calls++;},clock:s.clock,newId:s.newId});
  assert.equal(r.status,'not_opted_in');assert.equal(calls,0);
  assert.equal(s.db.prepare('SELECT count(*) n FROM ghost_cloud_shift_runs').get().n,0);
});

test('STOP before replenishment prevents feed, tick and receipts show stopped',async()=>{
  const s=setup({enabled:false});let calls=0;
  const r=await runScheduledShift(s.env,{replenish:()=>{calls++;},tick:()=>{calls++;},clock:s.clock,newId:s.newId});
  assert.equal(r.status,'stopped');assert.equal(calls,0);
  assert.equal(s.db.prepare('SELECT status FROM ghost_cloud_shift_runs').get().status,'stopped');
});

test('replenishes approved packets before bounded dispatch; records actual counts',async()=>{
  const s=setup(),calls=[];
  const r=await runScheduledShift(s.env,{replenish:async()=>{calls.push('feed');return {queued:2,duplicates:1};},
    tick:async()=>{calls.push('tick');return {enabled:true,dispatched:2};},clock:s.clock,newId:s.newId});
  assert.deepEqual(calls,['feed','tick']);assert.equal(r.status,'dispatched');assert.equal(r.dispatched,2);
  const saved=s.db.prepare('SELECT queued,duplicates,dispatched,status,reason FROM ghost_cloud_shift_runs').get();
  assert.deepEqual({...saved},{queued:2,duplicates:1,dispatched:2,status:'dispatched',reason:null});
});

test('no fresh jobs yields an idle receipt, not a fabricated online worker',async()=>{
  const s=setup();const r=await runScheduledShift(s.env,{replenish:async()=>({queued:0,duplicates:9}),
    tick:async()=>({enabled:true,dispatched:0}),clock:s.clock,newId:s.newId});
  assert.equal(r.status,'idle');assert.equal(r.dispatched,0);
  assert.equal(r.reason,'approved_packets_already_attempted');
});
test('idle shift reports why the approved feeder produced no fresh work',async()=>{
  const cases=[
    [{status:'empty',queued:0,duplicates:0},'no_private_approved_packets'],
    [{status:'complete',queued:0,duplicates:0},'no_current_approved_packet'],
    [{status:'complete',queued:0,duplicates:2},'approved_packets_already_attempted'],
    [{queued:0,duplicates:0},'no_unattempted_jobs'],
  ];
  for(const [feed,expected] of cases){
    const s=setup();
    const r=await runScheduledShift(s.env,{
      replenish:async()=>feed,
      tick:async()=>({enabled:true,dispatched:0}),
      clock:s.clock,newId:s.newId
    });
    assert.equal(r.status,'idle');
    assert.equal(r.dispatched,0);
    assert.equal(r.reason,expected);
    assert.equal(s.db.prepare('SELECT reason FROM ghost_cloud_shift_runs').get().reason,expected);
  }
});

test('pending unattempted work takes precedence over empty-feeder diagnosis',async()=>{
  const s=setup();s.db.exec("INSERT INTO ghost_cloud_jobs(id) VALUES('ready')");
  const denied=Object.fromEntries(['groq','gemini','cloudflare-ai','mistral','nvidia',
    'openrouter','sambanova','cohere','huggingface'].map(provider=>[provider,'not_configured']));
  const r=await runScheduledShift(s.env,{
    replenish:async()=>({status:'empty',queued:0,duplicates:0}),
    tick:async()=>({enabled:true,dispatched:0,denied}),
    clock:s.clock,newId:s.newId
  });
  assert.equal(r.reason,'no_eligible_providers');
  assert.equal(r.dispatched,0);
});

test('idle shift distinguishes all ineligible routes from blocked unattempted work',async()=>{
  const s=setup();s.db.exec("INSERT INTO ghost_cloud_jobs(id) VALUES('ready')");
  const denied=Object.fromEntries(['groq','gemini','cloudflare-ai','mistral','nvidia','openrouter','sambanova','cohere','huggingface'].map(id=>[id,'not_configured']));
  const first=await runScheduledShift(s.env,{replenish:async()=>({queued:0,duplicates:0}),
    tick:async()=>({enabled:true,dispatched:0,denied}),clock:s.clock,newId:s.newId});
  assert.equal(first.status,'idle');assert.equal(first.reason,'no_eligible_providers');
  const second=await runScheduledShift(s.env,{replenish:async()=>({queued:0,duplicates:0}),
    tick:async()=>({enabled:true,dispatched:0,denied:{groq:'not_configured'}}),clock:s.clock,newId:s.newId});
  assert.equal(second.reason,'unattempted_jobs_not_dispatched');
  s.db.exec("INSERT INTO ghost_cloud_attempts(job_id) VALUES('ready')");
  const third=await runScheduledShift(s.env,{replenish:async()=>({queued:0,duplicates:1}),
    tick:async()=>({enabled:true,dispatched:0,denied}),clock:s.clock,newId:s.newId});
  assert.equal(third.reason,'approved_packets_already_attempted');
  assert.deepEqual(s.db.prepare('SELECT reason FROM ghost_cloud_shift_runs ORDER BY started_at').all().map(x=>x.reason),
    ['no_eligible_providers','unattempted_jobs_not_dispatched','approved_packets_already_attempted']);
});

test('all-denied idle reason requires the exact canonical provider identities',async()=>{
  const canonical=['groq','gemini','cloudflare-ai','mistral','nvidia','openrouter','sambanova','cohere','huggingface'];
  const cases=[
    [Object.fromEntries(canonical.map(p=>[p,'not_configured'])),'no_eligible_providers'],
    [Object.fromEntries([...canonical.slice(0,8),'attacker'].map(p=>[p,'not_configured'])),'unattempted_jobs_not_dispatched'],
    [Object.fromEntries(canonical.map(p=>[p,p==='groq'?'':'not_configured'])),'unattempted_jobs_not_dispatched'],
  ];
  for(const [denied,expected] of cases){
    const s=setup();s.db.exec("INSERT INTO ghost_cloud_jobs(id) VALUES('ready')");
    const result=await runScheduledShift(s.env,{
      replenish:async()=>({queued:0,duplicates:0}),
      tick:async()=>({enabled:true,dispatched:0,denied}),
      clock:s.clock,newId:s.newId
    });
    assert.equal(result.reason,expected);
    assert.equal(s.db.prepare('SELECT reason FROM ghost_cloud_shift_runs').get().reason,expected);
  }
});

test('STOP after feeding prevents any tick',async()=>{
  const s=setup(),calls=[];
  const r=await runScheduledShift(s.env,{replenish:async()=>{calls.push('feed');s.db.exec('UPDATE ghost_cloud_control SET enabled=0 WHERE id=1');return {queued:1,duplicates:0};},
    tick:async()=>{calls.push('tick');return {enabled:true,dispatched:1};},clock:s.clock,newId:s.newId});
  assert.deepEqual(calls,['feed']);assert.equal(r.status,'stopped');assert.equal(r.dispatched,0);
});

test('malformed receipts fail closed and do not call providers',async()=>{
  const s=setup();let called=false;
  const r=await runScheduledShift(s.env,{replenish:async()=>({queued:100,duplicates:0}),
    tick:()=>{called=true;},clock:s.clock,newId:s.newId});
  assert.equal(called,false);assert.equal(r.status,'failed');assert.equal(r.reason,'invalid_feed_receipt');
});

test('exceptions do not store secret-bearing error text',async()=>{
  const s=setup();
  const r=await runScheduledShift(s.env,{replenish:async()=>({queued:1,duplicates:0}),
    tick:async()=>{throw Error('Authorization: Bearer SECRET_123 and private customer prompt');},clock:s.clock,newId:s.newId});
  assert.equal(r.status,'failed');assert.equal(r.reason,'shift_operation_failed');
  assert.equal(JSON.stringify(s.db.prepare('SELECT * FROM ghost_cloud_shift_runs').all()).includes('SECRET_123'),false);
});

test('readback never invents model/provider data and remains bounded',async()=>{
  const s=setup();await runScheduledShift(s.env,{replenish:async()=>({queued:1,duplicates:0}),tick:async()=>({enabled:true,dispatched:0}),clock:s.clock,newId:s.newId});
  const result=await readScheduledShifts(s.env,2);
  assert.equal(result.source,'cloud_schedule_receipts');assert.equal(result.runs.length,1);
  assert.deepEqual(Object.keys(result.runs[0]).sort(),['dispatched','duplicates','finished_at','id','queued','reason','started_at','status'].sort());
  await assert.rejects(readScheduledShifts(s.env,999),/invalid_shift_read/);
});

test('two separate schedule fires have distinct persisted IDs; no assumed progress',async()=>{
  const s=setup();for(let i=0;i<2;i++)await runScheduledShift(s.env,{replenish:async()=>({queued:0,duplicates:0}),tick:async()=>({enabled:true,dispatched:0}),clock:s.clock,newId:s.newId});
  assert.equal(s.db.prepare('SELECT count(*) n FROM ghost_cloud_shift_runs').get().n,2);
  assert.equal(s.db.prepare("SELECT sum(dispatched) n FROM ghost_cloud_shift_runs").get().n,0);
});

test('STOP during approved-feed read remains stopped, not a false failure',async()=>{
  const s=setup();let called=false;
  const r=await runScheduledShift(s.env,{replenish:async()=>({status:'stopped',queued:0}),
    tick:async()=>{called=true;},clock:s.clock,newId:s.newId});
  assert.equal(r.status,'stopped');assert.equal(called,false);
});

test('STOP during partial feed preserves durable queued and duplicate counts without dispatch',async()=>{
  const s=setup();let calls=0;
  const r=await runScheduledShift(s.env,{
    replenish:async()=>{
      s.db.exec("INSERT INTO ghost_cloud_jobs(id) VALUES('first'),('second')");
      s.db.exec('UPDATE ghost_cloud_control SET enabled=0 WHERE id=1');
      return {status:'stopped',queued:2,duplicates:1};
    },
    tick:async()=>{calls++;throw Error('must not dispatch');},clock:s.clock,newId:s.newId
  });
  assert.equal(calls,0);assert.equal(r.status,'stopped');assert.equal(r.reason,null);
  assert.equal(r.queued,2);assert.equal(r.duplicates,1);assert.equal(r.dispatched,0);
  assert.deepEqual({...s.db.prepare('SELECT status,queued,duplicates,dispatched,reason FROM ghost_cloud_shift_runs').get()},
    {status:'stopped',queued:2,duplicates:1,dispatched:0,reason:null});
});

test('STOP with malformed partial feed counts stays stopped and records invalid receipt',async()=>{
  for(const feed of [{status:'stopped',queued:9,duplicates:1},{status:'stopped',queued:-1,duplicates:0},{status:'stopped',queued:1}]){
    const s=setup();let calls=0;
    const r=await runScheduledShift(s.env,{replenish:async()=>feed,
      tick:async()=>{calls++;},clock:s.clock,newId:s.newId});
    assert.equal(calls,0);assert.equal(r.status,'stopped');assert.equal(r.reason,'invalid_feed_receipt');
    assert.equal(r.queued,0);assert.equal(r.duplicates,0);assert.equal(r.dispatched,0);
    assert.equal(s.db.prepare('SELECT reason FROM ghost_cloud_shift_runs').get().reason,'invalid_feed_receipt');
  }
});

test('invalid downstream tick receipt records failure without imaginary dispatch',async()=>{
  const s=setup();const r=await runScheduledShift(s.env,{replenish:async()=>({queued:1,duplicates:0}),
    tick:async()=>({enabled:true,dispatched:15}),clock:s.clock,newId:s.newId});
  assert.equal(r.status,'failed');assert.equal(r.dispatched,0);assert.equal(r.reason,'invalid_tick_receipt');
});


test('persists only allowlisted provider gate causes for blocked unattended shifts',async()=>{
 const s=setup();s.db.exec("INSERT INTO ghost_cloud_jobs(id) VALUES('ready')");
 const r=await runScheduledShift(s.env,{
   replenish:async()=>({queued:0,duplicates:0}),
   tick:async()=>({enabled:true,dispatched:0,
     denied:{gemini:'not_configured',openrouter:'not_configured'},
     blocked:{groq:{reason:'account_minimum_interval',next_eligible_at:1792900042000}}}),
   clock:s.clock,newId:s.newId
 });
 assert.equal(r.status,'idle');assert.equal(r.dispatched,0);
 assert.equal(r.reason,'claim_groq_account_minimum_interval');
 const record=(await readScheduledShifts(s.env)).runs[0];
 assert.equal(record.reason,'claim_groq_account_minimum_interval');
 assert.equal(JSON.stringify(record).includes('1792900042000'),false);

 const x=setup();x.db.exec("INSERT INTO ghost_cloud_jobs(id) VALUES('ready')");
 const malicious=await runScheduledShift(x.env,{
   replenish:async()=>({queued:0,duplicates:0}),
   tick:async()=>({enabled:true,dispatched:0,
     blocked:{groq:{reason:'secret bearer-token injected'}}}),
   clock:x.clock,newId:x.newId
 });
 assert.equal(malicious.reason,'unattempted_jobs_not_dispatched');
 assert.ok(!JSON.stringify(x.db.prepare('SELECT * FROM ghost_cloud_shift_runs').all()).includes('bearer-token'));

 const y=setup();y.db.exec("INSERT INTO ghost_cloud_jobs(id) VALUES('ready')");
 const ambiguous=await runScheduledShift(y.env,{
   replenish:async()=>({queued:0,duplicates:0}),
   tick:async()=>({enabled:true,dispatched:0,
     blocked:{groq:{reason:'account_minimum_interval'},mistral:{reason:'account_request_cap'}}}),
   clock:y.clock,newId:y.newId
 });
 assert.equal(ambiguous.reason,'unattempted_jobs_not_dispatched');
});
