-- HUD DB. Plans are trusted operator input, never parsed from model output.
CREATE TABLE IF NOT EXISTS hud_job_plans (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 lane TEXT NOT NULL DEFAULT 'prod' CHECK(lane IN ('prod','rnd')),
 non_confidential INTEGER NOT NULL DEFAULT 0 CHECK(non_confidential IN (0,1)),
 steps_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(steps_json) AND json_type(steps_json)='array' AND json_array_length(steps_json)<=16)
);
CREATE TRIGGER IF NOT EXISTS hud_plan_before_claim BEFORE INSERT ON hud_job_plans
 WHEN NOT EXISTS(SELECT 1 FROM hud_cloud_workforce_jobs WHERE id=NEW.job_id AND state='queued')
 BEGIN SELECT RAISE(ABORT,'plan requires queued job'); END;
CREATE TRIGGER IF NOT EXISTS hud_plan_immutable BEFORE UPDATE ON hud_job_plans
 BEGIN SELECT RAISE(ABORT,'immutable plan'); END;
CREATE TABLE IF NOT EXISTS hud_job_steps (
 job_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),
 step_index INTEGER NOT NULL CHECK(step_index>=0),
 idempotency_key TEXT NOT NULL UNIQUE CHECK(idempotency_key=job_id||':'||step_index),
 checkpoint_json TEXT CHECK(json_valid(checkpoint_json)),
 observed_at INTEGER NOT NULL, PRIMARY KEY(job_id,step_index)
);
CREATE TABLE IF NOT EXISTS hud_native_sampling (
 id INTEGER PRIMARY KEY CHECK(id=1),observed_at INTEGER NOT NULL,
 quota_at INTEGER,analytics_requests INTEGER,listed_models INTEGER
);
