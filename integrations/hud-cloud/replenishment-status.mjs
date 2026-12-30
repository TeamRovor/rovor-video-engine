// Read-only snapshot of why the hosted queue is empty or blocked.
// Used by the private policy response so idle is never an opaque status.
// Does not queue work, change STOP, or touch provider admission.

const safeTime = n => Number.isSafeInteger(n) && n > 0;

/**
 * @param {import('@cloudflare/workers-types').D1Database} db
 * @param {number} now
 * @returns {Promise<{
 *   observed_at: number,
 *   queue: {queued: number, running: number, uncertain: number},
 *   objective: {result_state: string|null, observed_at: number|null, source_commit: string|null},
 *   discovery: {result_state: string|null, observed_at: number|null, discovery_key: string|null},
 *   standing: {active: boolean, expires_at: number|null},
 *   stop_open: boolean
 * }|null>}
 */
export async function readReplenishmentStatus(db, now = Date.now()) {
  if (!db || !safeTime(now)) return null;
  try {
    const [queue, objective, discovery, series, control] = await Promise.all([
      db.prepare(`SELECT
        COALESCE(SUM(state='queued'),0) AS queued,
        COALESCE(SUM(state='running'),0) AS running,
        COALESCE(SUM(state='uncertain'),0) AS uncertain
        FROM hud_cloud_workforce_jobs
        WHERE state IN ('queued','running','uncertain')`).first(),
      db.prepare(`SELECT result_state, observed_at, source_commit
        FROM hud_project_objective_clock WHERE id=1`).first(),
      db.prepare(`SELECT result_state, finished_at AS observed_at, discovery_key
        FROM hud_native_discovery_clock WHERE id=1`).first(),
      db.prepare(`SELECT active, expires_at FROM hud_cloud_workforce_series WHERE id=1`).first(),
      db.prepare(`SELECT enabled FROM hud_cloud_workforce_control WHERE id=1`).first()
    ]);
    const q = queue || {};
    if (![q.queued, q.running, q.uncertain].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
    return {
      observed_at: now,
      queue: {
        queued: q.queued,
        running: q.running,
        uncertain: q.uncertain
      },
      objective: {
        result_state: typeof objective?.result_state === 'string' ? objective.result_state : null,
        observed_at: safeTime(objective?.observed_at) ? objective.observed_at : null,
        source_commit: typeof objective?.source_commit === 'string' ? objective.source_commit : null
      },
      discovery: {
        result_state: typeof discovery?.result_state === 'string' ? discovery.result_state : null,
        observed_at: safeTime(discovery?.observed_at) ? discovery.observed_at : null,
        discovery_key: typeof discovery?.discovery_key === 'string' ? discovery.discovery_key : null
      },
      standing: {
        active: series?.active === 1 && safeTime(series?.expires_at) && series.expires_at > now,
        expires_at: safeTime(series?.expires_at) ? series.expires_at : null
      },
      stop_open: control?.enabled === 1
    };
  } catch {
    return null;
  }
}
