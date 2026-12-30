import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {readReplenishmentStatus} from '../integrations/hud-cloud/replenishment-status.mjs';

const NOW = Date.parse('2026-12-30T06:00:00Z');

function setup() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(fs.readFileSync(new URL('../integrations/hud-cloud/schema.sql', import.meta.url), 'utf8'));
  const DB = {
    prepare(q) {
      const stmt = sqlite.prepare(q);
      let args = [];
      const b = {
        bind(...a) { args = a; return b; },
        async first() { return stmt.get(...args) ?? null; },
        async all() { return {results: stmt.all(...args)}; },
        async run() { return {meta: {changes: Number(stmt.run(...args).changes)}}; }
      };
      return b;
    },
    async batch(stmts) {
      sqlite.exec('BEGIN');
      try {
        const out = [];
        for (const stmt of stmts) out.push(await stmt.run());
        sqlite.exec('COMMIT');
        return out;
      } catch (e) {
        sqlite.exec('ROLLBACK');
        throw e;
      }
    }
  };
  return {DB, sqlite};
}

test('replenishment status reports empty queue and objective clock reasons', async () => {
  const {DB, sqlite} = setup();
  sqlite.prepare(`INSERT INTO hud_cloud_workforce_control(id, enabled) VALUES(1, 1)`).run();
  sqlite.prepare(`INSERT INTO hud_cloud_workforce_series(id, active, source_commit, approved_at, expires_at)
    VALUES(1, 1, ?, ?, ?)`).run('a'.repeat(40), NOW - 1000, NOW + 86400000);
  sqlite.prepare(`INSERT INTO hud_project_objective_clock(id, observed_at, result_state, source_commit, series_approved_at)
    VALUES(1, ?, 'already_attempted', ?, ?)`).run(NOW - 60000, 'a'.repeat(40), NOW - 1000);
  sqlite.prepare(`INSERT INTO hud_native_discovery_clock(id, started_at, finished_at, result_state, discovery_key)
    VALUES(1, ?, ?, 'no_new_evidence_backed_work', NULL)`).run(NOW - 120000, NOW - 90000);

  const snap = await readReplenishmentStatus(DB, NOW);
  assert.ok(snap);
  assert.equal(snap.queue.queued, 0);
  assert.equal(snap.queue.running, 0);
  assert.equal(snap.objective.result_state, 'already_attempted');
  assert.equal(snap.discovery.result_state, 'no_new_evidence_backed_work');
  assert.equal(snap.standing.active, true);
  assert.equal(snap.stop_open, true);
});

test('replenishment status fails closed on missing tables without throwing', async () => {
  const sqlite = new DatabaseSync(':memory:');
  const DB = {
    prepare() {
      return {
        bind() { return this; },
        async first() { throw new Error('missing'); },
        async all() { throw new Error('missing'); },
        async run() { throw new Error('missing'); }
      };
    }
  };
  const snap = await readReplenishmentStatus(DB, NOW);
  assert.equal(snap, null);
});
