import {nativeDiscoveryTick} from './native-github-discovery.mjs';

// When maintainObjectiveWork returns already_attempted or no_fresh_approved_objective
// under standing authorization, the five-minute negative cache can suppress a
// re-scan even though the scheduled lane is running. This thin wrapper forces
// the native discovery promote path exactly once per idle observation so the
// empty-queue transition always attempts to surface one genuine authorized task
// before the system reports idle. No STOP, budget, or free-route changes.

export async function boostReplenishmentWhenIdle(env, now, lastState) {
  if (lastState !== 'already_attempted' && lastState !== 'no_fresh_approved_objective') {
    return {boosted: false, reason: 'not_idle'};
  }
  const control = await env.DB.prepare(
    'SELECT enabled FROM hud_cloud_workforce_control WHERE id=1'
  ).first();
  if (!control || control.enabled !== 1) return {boosted: false, reason: 'stopped'};
  const series = await env.DB.prepare(
    'SELECT active, approved_at, expires_at FROM hud_cloud_workforce_series WHERE id=1'
  ).first();
  if (!series || series.active !== 1 || !Number.isSafeInteger(series.approved_at) ||
      !Number.isSafeInteger(series.expires_at) || series.approved_at > now || series.expires_at <= now) {
    return {boosted: false, reason: 'standing_inactive'};
  }
  const contact = await env.DB.prepare(
    'SELECT 1 FROM hud_hosted_worker_contact WHERE id=1 AND observed_at BETWEEN ? AND ?'
  ).bind(now - 120000, now).first();
  if (!contact) return {boosted: false, reason: 'worker_contact_stale'};
  try {
    const result = await nativeDiscoveryTick(env, now);
    return {boosted: true, discovery: result};
  } catch (e) {
    return {boosted: false, reason: 'discovery_error', error: String(e && e.message || e)};
  }
}
