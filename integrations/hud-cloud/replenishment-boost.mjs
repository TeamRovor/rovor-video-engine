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
  } catch {
    return {boosted: false, reason: 'discovery_error'};
  }
}

// Settled receipts and explicit owner requests share the existing native
// discovery lane when project maintenance leaves the queue empty. The
// existing idle clock, freshness, STOP and source-evidence gates still apply.
// When objective replenishment reports already_attempted or no_fresh_approved_objective,
// try one inline discovery boost; only a skipped boost falls through.
export async function nativeAfterProjects(env,now){
 if(await env.DB.prepare("SELECT 1 FROM hud_cloud_workforce_jobs WHERE state IN ('queued','running','uncertain') LIMIT 1").first())return {state:'queue_busy'}
 const last=await env.DB.prepare('SELECT result_state FROM hud_project_objective_clock WHERE id=1').first()
 const attempt=await boostReplenishmentWhenIdle(env,now,last?.result_state)
 // A failed tick may already have committed an admission. Preserve the
 // existing caller's unconfirmed diagnostic; only a later independent wake
 // may re-enter the guarded native lane, not this same invocation.
 if(attempt?.reason==='discovery_error')throw Error('native_discovery_unconfirmed')
 // A boost only means discovery was attempted. Queue state stays on the tick
 // result, so an empty scan is not reported as a new assignment.
 if(attempt?.boosted===true){
  const inner=attempt.discovery&&typeof attempt.discovery==='object'?attempt.discovery:{}
  return {state:typeof inner.state==='string'?inner.state:'discovery_unconfirmed',discovery_key:typeof inner.discovery_key==='string'?inner.discovery_key:null,...(inner.assignment_queued===true?{assignment_queued:true}:{}),replenishment_boosted:true}
 }
 return nativeDiscoveryTick(env,now)
}
