import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {boostReplenishmentWhenIdle,nativeAfterProjects} from '../integrations/hud-cloud/replenishment-boost.mjs';

function mockDb(rows) {
  return {
    prepare(sql) {
      const key = sql.includes('hud_cloud_workforce_control') ? 'control'
        : sql.includes('hud_cloud_workforce_series') ? 'series'
        : 'contact';
      return {
        bind(..._args) { return this; },
        async first() { return rows[key] ?? null; }
      };
    }
  };
}

const now = 1_700_000_000_000;
const standing = {active: 1, approved_at: now - 1000, expires_at: now + 100000};

test('replenishment boost stays off unless the objective clock is idle', async () => {
  const r = await boostReplenishmentWhenIdle({DB: mockDb({})}, now, 'objective_queued');
  assert.equal(r.boosted, false);
  assert.equal(r.reason, 'not_idle');
});

test('replenishment boost stays off while STOP is closed', async () => {
  const r = await boostReplenishmentWhenIdle({DB: mockDb({control: {enabled: 0}})}, now, 'already_attempted');
  assert.equal(r.boosted, false);
  assert.equal(r.reason, 'stopped');
});

test('replenishment boost stays off without a live standing series', async () => {
  const inactive = await boostReplenishmentWhenIdle({DB: mockDb({
    control: {enabled: 1}, series: {active: 0, approved_at: 1, expires_at: now + 1}
  })}, now, 'already_attempted');
  assert.equal(inactive.boosted, false);
  assert.equal(inactive.reason, 'standing_inactive');

  const missingExpiry = await boostReplenishmentWhenIdle({DB: mockDb({
    control: {enabled: 1}, series: {active: 1, approved_at: now - 1000}
  })}, now, 'already_attempted');
  assert.equal(missingExpiry.boosted, false);
  assert.equal(missingExpiry.reason, 'standing_inactive');

  const expired = await boostReplenishmentWhenIdle({DB: mockDb({
    control: {enabled: 1}, series: {active: 1, approved_at: now - 1000, expires_at: now}
  })}, now, 'no_fresh_approved_objective');
  assert.equal(expired.boosted, false);
  assert.equal(expired.reason, 'standing_inactive');
});

test('replenishment boost stays off when the hosted worker contact is stale', async () => {
  const r = await boostReplenishmentWhenIdle({DB: mockDb({
    control: {enabled: 1}, series: standing, contact: null
  })}, now, 'no_fresh_approved_objective');
  assert.equal(r.boosted, false);
  assert.equal(r.reason, 'worker_contact_stale');
});

test('replenishment boost runs discovery without pretending a job was queued', async () => {
  const env = {DB: mockDb({
    control: {enabled: 1}, series: standing, contact: {1: 1}
  })};
  env.ROVOR_NATIVE_DISCOVERY_ENABLED = 'false';
  const r = await boostReplenishmentWhenIdle(env, now, 'already_attempted');
  assert.equal(r.boosted, true);
  assert.equal(r.discovery.state, 'not_configured');
  assert.notEqual(r.discovery.assignment_queued, true);
});

test('post-receipt discovery skips every occupied or uncertain queue', async () => {
  for (const state of ['queued','running','uncertain']) {
    const queries=[];
    const env={DB:{prepare(sql){queries.push(sql);return {async first(){return {state};}};}}};
    assert.deepEqual(await nativeAfterProjects(env,now),{state:'queue_busy'});
    assert.equal(queries.length,1);
    assert.match(queries[0],/state IN \('queued','running','uncertain'\)/);
  }
});

test('post-receipt empty project queue uses existing bounded native discovery fallback', async () => {
  const queries=[];
  const original=mockDb({control:{enabled:1},series:standing,contact:{id:1}});
  const env={ROVOR_NATIVE_DISCOVERY_ENABLED:'false',DB:{
    prepare(sql){
      queries.push(sql);
      if(sql.includes('hud_cloud_workforce_jobs'))return {async first(){return null;}};
      if(sql.includes('hud_project_objective_clock'))return {async first(){return {result_state:'already_attempted'};}};
      return original.prepare(sql);
    }
  }};
  const result=await nativeAfterProjects(env,now);
  assert.deepEqual(result,{state:'not_configured',discovery_key:null,replenishment_boosted:true});
  assert.equal(result.assignment_queued,undefined);
  assert.ok(queries.some(sql=>sql.includes('hud_cloud_workforce_control')));
  assert.ok(queries.some(sql=>sql.includes('hud_hosted_worker_contact')));
});

// The actual native discovery promotion is exercised against the existing
// SQLite schema. A failed read or lost write acknowledgement must not trigger
// a second native tick in the same caller; no provider/GitHub calls are needed.
function discoveryFixture(fault) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
  sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
  sqlite.prepare('UPDATE hud_cloud_workforce_series SET active=1, source_commit=?, approved_at=?, expires_at=?').run('a'.repeat(40),standing.approved_at,standing.expires_at);
  sqlite.prepare('INSERT INTO hud_hosted_bootstrap_route(id,connection_id,marker,verified_at,activated_at) VALUES(1,?,?,?,?)').run('fixture-route','c'.repeat(64),now,now);
  sqlite.prepare('INSERT INTO hud_hosted_worker_contact(id,observed_at) VALUES(1,?)').run(now);
  sqlite.prepare("INSERT INTO hud_project_objective_clock(id,observed_at,result_state) VALUES(1,?,'already_attempted')").run(now);
  sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state) VALUES(1,?,?,'no_new_evidence_backed_work')").run(now,now);
  sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),'issue-939',Math.floor(now/86400000),now,'Fixture evidence',90);
  const observed = {nativeReads:0,jobWrites:0};
  let armed=true;
  const fail=()=>{armed=false;throw Error('private fixture exception must not escape');};
  const DB={prepare(sql){
    const bound=(...args)=>({
      first:async()=>{
        if(sql.includes('SELECT 1 AS ready FROM hud_cloud_workforce_control')){
          observed.nativeReads++;
          if(armed&&fault==='read')fail();
        }
        return sqlite.prepare(sql).get(...args)??null;
      },
      all:async()=>({results:sqlite.prepare(sql).all(...args)}),
      run:async()=>{
        const result=sqlite.prepare(sql).run(...args);
        if(/INSERT OR IGNORE INTO hud_cloud_workforce_jobs/.test(sql)){
          observed.jobWrites++;
          if(armed&&fault==='write_ack')fail();
        }
        return {meta:{changes:result.changes}};
      }
    });return {...bound(),bind:bound};
  }};
  const env={DB,ROVOR_NATIVE_DISCOVERY_ENABLED:'true',ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',
    // Syntactic fixture only; promotion uses buffered evidence, not this key.
    ROVOR_GITHUB_APP_PRIVATE_KEY:'-----BEGIN PRIVATE KEY-----\n'+'A'.repeat(600)+'\n-----END PRIVATE KEY-----'};
  return {env,sqlite,observed};
}

test('a failed native boost is not retried in the same wake and a later wake promotes real buffered evidence',async()=>{
  const {env,sqlite,observed}=discoveryFixture('read');
  try {
    await assert.rejects(()=>nativeAfterProjects(env,now),{message:'native_discovery_unconfirmed'});
    assert.equal(observed.nativeReads,1);
    assert.equal(observed.jobWrites,0);
    assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
    const next=now+10000;
    sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(next);
    assert.deepEqual(await nativeAfterProjects(env,next),{state:'hosted_assignment_queued',discovery_key:null,assignment_queued:true,replenishment_boosted:true});
    assert.equal(observed.nativeReads,2);
    assert.equal(observed.jobWrites,1);
    assert.equal(sqlite.prepare("SELECT task_id FROM hud_cloud_workforce_jobs WHERE state='queued'").get().task_id,'cloud-discovery-issue-939');
    assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
  } finally {sqlite.close();}
});

test('lost discovery admission acknowledgement is unconfirmed, never replayed or falsely reported',async()=>{
  const {env,sqlite,observed}=discoveryFixture('write_ack');
  try {
    await assert.rejects(()=>nativeAfterProjects(env,now),{message:'native_discovery_unconfirmed'});
    assert.equal(observed.nativeReads,1);
    assert.equal(observed.jobWrites,1);
    assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_cloud_workforce_jobs WHERE state='queued'").get().n,1);
    assert.deepEqual(await nativeAfterProjects(env,now+10000),{state:'queue_busy'});
    assert.equal(observed.nativeReads,1);
    assert.equal(observed.jobWrites,1);
    assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
  } finally {sqlite.close();}
});

test('direct idle boost reports a fixed failure category without exception text',async()=>{
  const {env,sqlite,observed}=discoveryFixture('read');
  try {
    assert.deepEqual(await boostReplenishmentWhenIdle(env,now,'already_attempted'),{boosted:false,reason:'discovery_error'});
    assert.equal(observed.nativeReads,1);
  } finally {sqlite.close();}
});
