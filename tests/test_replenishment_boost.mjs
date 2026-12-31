import test from 'node:test';
import assert from 'node:assert/strict';
import {boostReplenishmentWhenIdle} from '../integrations/hud-cloud/replenishment-boost.mjs';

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
