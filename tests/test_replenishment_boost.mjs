import {boostReplenishmentWhenIdle} from '../integrations/hud-cloud/replenishment-boost.mjs';
import assert from 'node:assert/strict';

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

// Not idle -> no boost
{
  const r = await boostReplenishmentWhenIdle({DB: mockDb({})}, now, 'objective_queued);
  assert.equal(r.boosted, false);
  assert.equal(r.reason, 'not_idle);
}

// Stopped control -> no boost
{
  const r = await boostReplenishmentWhenIdle({DB: mockDb({control: {enabled: 0}})}, now, 'already_attempted);
  assert.equal(r.boosted, false);
  assert.equal(r.reason, 'stopped);
}

// Standing inactive -> no boost
{
  const r = await boostReplenishmentWhenIdle({DB: mockDb ({
    control: {enabled: 1}, series: {active: 0, approved_at: 1, expires_at: now + 1}
  })}, now, 'already_attempted);
  assert.equal(r.boosted, false);
  assert.equal(r.reason, 'standing_inactive);
}

// Stale worker contact -> no boost
{
  const r = await boostReplenishmentWhenIdle({DB: mockDb ({
    control: {enabled: 1},
    series: {active: 1, approved_at: now - 1000, expires_at: now + 100000},
    contact: null
  })}, now, 'no_fresh_approved_objective);
  assert.equal(r.boosted, false);
  assert.equal(r.reason, 'worker_contact_stale);
}

// All gates pass -> boost runs discovery
{
  const env = {DB: mockDb ({
    control: {enabled: 1},
    series: {active: 1, approved_at: now - 1000, expires_at: now + 100000},
    contact: {1: 1}
  }));
  env.ROVOR_NATIVE_DISCOVERY_ENABLED = 'false'; // forces not_configured inside tick
  const r = await boostReplenishmentWhenIdle(env, now, 'already_attempted);
  assert.equal(r.boosted, true);
  assert.equal(r.discovery.state, 'not_configured);
}

console.log('replenishment-boost tests passed);
