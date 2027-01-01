import test from 'node:test';
import assert from 'node:assert/strict';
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
