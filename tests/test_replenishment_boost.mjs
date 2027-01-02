import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {generateKeyPairSync} from 'node:crypto';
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

// Native discovery now writes verified metadata to the existing inbox, not
// automatic numeric model jobs. Exercise its actual SQLite writer and clock.
// A failed read or lost write acknowledgement must not trigger a second
// native tick; all GitHub responses below are offline, read-only fixtures.
function discoveryFixture(fault) {
  const now=Date.now(),standing={approved_at:now-1000,expires_at:now+3600000};
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../integrations/hud-cloud/schema.sql',import.meta.url),'utf8'));
  sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=1');
  sqlite.prepare('UPDATE hud_cloud_workforce_series SET active=1, source_commit=?, approved_at=?, expires_at=?').run('a'.repeat(40),standing.approved_at,standing.expires_at);
  sqlite.prepare('INSERT INTO hud_hosted_bootstrap_route(id,connection_id,marker,verified_at,activated_at) VALUES(1,?,?,?,?)').run('fixture-route','c'.repeat(64),now,now);
  sqlite.prepare('INSERT INTO hud_hosted_worker_contact(id,observed_at) VALUES(1,?)').run(now);
  sqlite.prepare("INSERT INTO hud_project_objective_clock(id,observed_at,result_state) VALUES(1,?,'already_attempted')").run(now);
  sqlite.prepare("INSERT INTO hud_native_discovery_clock(id,started_at,finished_at,result_state) VALUES(1,?,?,'no_new_evidence_backed_work')").run(now,now);
  sqlite.prepare("INSERT INTO hud_auto_discovery_inbox(id,discovery_key,day_id,created_at,content,priority,state) VALUES(?,?,?,?,?,?,'pending_review')").run(crypto.randomUUID(),'issue-939',Math.floor(now/86400000),now,'Fixture evidence',90);
  const observed = {nativeReads:0,jobWrites:0,inboxWrites:0,clockWrites:0,githubReads:0,tokenMints:0};
  let armed=true;
  const fail=()=>{armed=false;throw Error('private fixture exception must not escape');};
  const DB={prepare(sql){
    const bound=(...args)=>({
      first:async()=>{
        if(sql.includes('SELECT 1 AS ready FROM hud_cloud_workforce_control')){
          observed.nativeReads++;
          if(armed&&fault==='read')fail();
        }
        const result=sqlite.prepare(sql).get(...args)??null;
        if(/INSERT INTO hud_auto_discovery_inbox/.test(sql)){
          observed.inboxWrites++;
          if(armed&&fault==='inbox_ack')fail();
        }
        return result;
      },
      all:async()=>({results:sqlite.prepare(sql).all(...args)}),
      run:async()=>{
        const result=sqlite.prepare(sql).run(...args);
        if(/INSERT OR IGNORE INTO hud_cloud_workforce_jobs/.test(sql))observed.jobWrites++;
        if(/UPDATE hud_native_discovery_clock\s+SET finished_at=/.test(sql)){
          observed.clockWrites++;
          if(armed&&fault==='clock_ack')fail();
        }
        return {meta:{changes:result.changes}};
      }
    });return {...bound(),bind:bound};
  }};
  const pair=generateKeyPairSync('rsa',{modulusLength:2048});
  const env={DB,ROVOR_NATIVE_DISCOVERY_ENABLED:'true',ROVOR_GITHUB_APP_ID:'123',ROVOR_GITHUB_INSTALLATION_ID:'456',
    ROVOR_GITHUB_APP_PRIVATE_KEY:pair.privateKey.export({type:'pkcs1',format:'pem'})};
  const upstream=async(url,init)=>{
    assert.equal(init.redirect,'manual');
    if(url==='https://api.github.com/app/installations/456/access_tokens'){
      observed.tokenMints++;
      assert.equal(init.method,'POST');
      assert.deepEqual(JSON.parse(init.body),{repositories:['rovor-video-engine'],permissions:{contents:'read',issues:'read',pull_requests:'read',actions:'read'}});
      return Response.json({token:'mock-installation-token-123456',expires_at:new Date(now+3600000).toISOString(),permissions:{contents:'read',issues:'read',pull_requests:'read',actions:'read',metadata:'read'}},{status:201});
    }
    observed.githubReads++;
    assert.equal(init.method,'GET');assert.equal(init.headers.Authorization,'Bearer mock-installation-token-123456');
    assert(url.startsWith('https://api.github.com/repos/TeamRovor/rovor-video-engine/'));
    const run={id:123456,workflow_id:77,status:'completed',head_branch:'main',conclusion:'failure',event:'push',created_at:new Date(now-5000).toISOString(),name:'CI'};
    if(url.endsWith('/actions/runs/123456'))return Response.json(run);
    if(url.includes('/actions/workflows/77/'))return Response.json({workflow_runs:[]});
    if(url.includes('/actions/runs'))return Response.json({workflow_runs:[run]});
    if(url.endsWith('/commits?sha=main&per_page=4'))return Response.json([{sha:'a'.repeat(40)}]);
    if(url.endsWith('/commits/'+'a'.repeat(40)+'?per_page=30'))return Response.json({sha:'a'.repeat(40),files:[{filename:'integrations/hud-cloud/worker.mjs'}]});
    if(url.includes('/issues')||url.includes('/pulls'))return Response.json([]);
    throw Error('unexpected_url');
  };
  return {env,sqlite,observed,upstream,now};
}

function assertNoModelWork(sqlite,observed){
  assert.equal(observed.jobWrites,0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_cloud_workforce_jobs').get().n,0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
}
function contact(sqlite,at){sqlite.prepare('UPDATE hud_hosted_worker_contact SET observed_at=? WHERE id=1').run(at);}

test('a failed native boost is not retried in the same wake; later discovery saves real metadata, never a plan-only assignment',async(t)=>{
  const {env,sqlite,observed,upstream,now}=discoveryFixture('read');
  t.mock.method(globalThis,'fetch',upstream);
  try {
    await assert.rejects(()=>nativeAfterProjects(env,now),{message:'native_discovery_unconfirmed'});
    assert.equal(observed.nativeReads,1);
    assert.equal(observed.tokenMints,0);
    assertNoModelWork(sqlite,observed);
    const next=now+10000;
    contact(sqlite,next);
    assert.deepEqual(await nativeAfterProjects(env,next),{state:'interval_not_due',discovery_key:null,replenishment_boosted:true});
    assert.equal(observed.nativeReads,2);
    assert.equal(observed.inboxWrites,0);
    assert.equal(observed.tokenMints,0);
    assertNoModelWork(sqlite,observed);
    // The unchanged due clock admits a genuine new read-only GitHub finding
    // rather than promoting the legacy buffered issue-939 into a model job.
    const due=now+5*60000+1;
    contact(sqlite,due);
    const result=await nativeAfterProjects(env,due);
    assert.deepEqual(result,{state:'owner_review_draft_queued',discovery_key:'run-123456',replenishment_boosted:true});
    assert.equal(observed.tokenMints,1);
    assert.equal(observed.inboxWrites,1);
    assert.equal(observed.clockWrites,1);
    assert.deepEqual(sqlite.prepare('SELECT discovery_key FROM hud_auto_discovery_inbox ORDER BY discovery_key').all().map(r=>r.discovery_key),['issue-939','run-123456']);
    assertNoModelWork(sqlite,observed);
  } finally {sqlite.close();}
});

test('lost discovery clock acknowledgement is unconfirmed, never replayed or falsely reported as an assignment',async(t)=>{
  const {env,sqlite,observed,upstream,now}=discoveryFixture('clock_ack');
  t.mock.method(globalThis,'fetch',upstream);
  const due=now+5*60000+1;
  try {
    contact(sqlite,due);
    await assert.rejects(()=>nativeAfterProjects(env,due),{message:'native_discovery_unconfirmed'});
    assert.equal(observed.tokenMints,1);
    assert.equal(observed.inboxWrites,1);
    assert.equal(observed.clockWrites,1);
    assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_auto_discovery_inbox WHERE discovery_key='run-123456'").get().n,1);
    assert.equal(sqlite.prepare('SELECT result_state FROM hud_native_discovery_clock WHERE id=1').get().result_state,'owner_review_draft_queued');
    assertNoModelWork(sqlite,observed);
    const next=due+10000;contact(sqlite,next);
    assert.deepEqual(await nativeAfterProjects(env,next),{state:'interval_not_due',discovery_key:null,replenishment_boosted:true});
    assert.equal(observed.tokenMints,1);
    assert.equal(observed.inboxWrites,1);
    assert.equal(observed.clockWrites,1);
    assertNoModelWork(sqlite,observed);
  } finally {sqlite.close();}
});

test('actual metadata inbox write acknowledgement loss is unavailable and never blindly replayed; occupied queue and STOP remain guarded',async(t)=>{
  const {env,sqlite,observed,upstream,now}=discoveryFixture('inbox_ack');
  t.mock.method(globalThis,'fetch',upstream);
  const due=now+5*60000+1;
  try {
    contact(sqlite,due);
    assert.deepEqual(await nativeAfterProjects(env,due),{state:'discovery_store_unavailable',discovery_key:null,replenishment_boosted:true});
    assert.equal(observed.tokenMints,1);
    assert.equal(observed.inboxWrites,1);
    assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM hud_auto_discovery_inbox WHERE discovery_key='run-123456'").get().n,1);
    assertNoModelWork(sqlite,observed);
    const next=due+10000;contact(sqlite,next);
    assert.deepEqual(await nativeAfterProjects(env,next),{state:'interval_not_due',discovery_key:null,replenishment_boosted:true});
    assert.equal(observed.tokenMints,1);
    assert.equal(observed.inboxWrites,1);
    assertNoModelWork(sqlite,observed);
    // A genuine owner-authorized ordinary job, not another numeric plan,
    // occupies the same queue. No discovery read or replay may bypass it.
    sqlite.prepare("INSERT INTO hud_cloud_workforce_jobs(id,task_id,employee,kind,title,prompt,source_commit,revision,created_at,state,human_review) VALUES('real-owner-fixture','real-owner-assignment','Gus','research','Authorized public comparison','Complete the authorized public deliverable',?,'v2',?,'queued','not_recorded')").run('a'.repeat(40),next);
    const reads=observed.nativeReads;
    assert.deepEqual(await nativeAfterProjects(env,next+1),{state:'queue_busy'});
    assert.equal(observed.nativeReads,reads);
    assert.equal(observed.tokenMints,1);
    assert.equal(observed.inboxWrites,1);
    sqlite.prepare("UPDATE hud_cloud_workforce_jobs SET state='failed' WHERE id='real-owner-fixture'").run();
    sqlite.exec('UPDATE hud_cloud_workforce_control SET enabled=0');
    assert.deepEqual(await nativeAfterProjects(env,next+2),{state:'stopped'});
    assert.equal(observed.tokenMints,1);
    assert.equal(observed.inboxWrites,1);
    assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM hud_hosted_workforce_claims').get().n,0);
  } finally {sqlite.close();}
});

test('direct idle boost reports a fixed failure category without exception text',async()=>{
  const {env,sqlite,observed,now}=discoveryFixture('read');
  try {
    assert.deepEqual(await boostReplenishmentWhenIdle(env,now,'already_attempted'),{boosted:false,reason:'discovery_error'});
    assert.equal(observed.nativeReads,1);
  } finally {sqlite.close();}
});
