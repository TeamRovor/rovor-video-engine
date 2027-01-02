CREATE TABLE IF NOT EXISTS hud_latest (
  period TEXT PRIMARY KEY,
  observed_at INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  body TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS hud_history (
  minute INTEGER PRIMARY KEY,
  observed_at INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  body TEXT NOT NULL
);

-- Private outbound OmniRoute chat. Prompts/results are temporary, not public task receipts.
CREATE TABLE IF NOT EXISTS hud_chat_bridge (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  updated_at INTEGER NOT NULL,
  models TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS hud_chat_jobs (
  id TEXT PRIMARY KEY,
  state TEXT NOT NULL CHECK(state IN ('queued','running','complete','failed')),
  model TEXT NOT NULL,
  request_body TEXT,
  created_at INTEGER NOT NULL,
  started_at INTEGER,
  finished_at INTEGER,
  output TEXT,
  error TEXT
);
CREATE INDEX IF NOT EXISTS hud_chat_jobs_queue ON hud_chat_jobs(state, created_at);

-- Cloud Gemini direct API admission/receipts. No prompts or model output stored.
-- Immutable attempts within day/minute buckets enforce a conservative free usage cap.
CREATE TABLE IF NOT EXISTS hud_gemini_chat_budget (
  bucket TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS hud_gemini_chat_usage (
  day TEXT PRIMARY KEY,
  completed INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0
);

-- Cloud-only Groq chat; account-key and private prompts are never stored here.
-- Atomic reservations survive Worker restarts and do not require a Mac.
CREATE TABLE IF NOT EXISTS hud_groq_chat_admission (
  id INTEGER PRIMARY KEY CHECK(id=1),
  day_id INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  last_started_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hud_groq_chat_receipts (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  model TEXT NOT NULL,
  prompt_tokens INTEGER NOT NULL,
  completion_tokens INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hud_groq_chat_receipts_time ON hud_groq_chat_receipts(created_at);

-- Read-only Groq catalogue and rate-limit header cache. The model's public
-- presence and headers DO NOT attest a $0 billing plan or permission to infer.
CREATE TABLE IF NOT EXISTS hud_groq_quota_probe (
  id INTEGER PRIMARY KEY CHECK(id=1),
  checked_at INTEGER NOT NULL,
  observed_at INTEGER,
  status TEXT NOT NULL CHECK(status IN ('checking','catalog_received','auth_rejected','rate_limited','upstream_error','invalid_catalog','unavailable')),
  model_present INTEGER CHECK(model_present IN (0,1)),
  rpd_limit INTEGER,
  rpd_remaining INTEGER,
  rpd_reset_at TEXT,
  tpm_limit INTEGER,
  tpm_remaining INTEGER,
  tpm_reset_at TEXT
);

-- Per-Google-model request admission and usage receipts, without prompts, keys,
-- client data or generated output. Additive to the existing project-wide caps.
CREATE TABLE IF NOT EXISTS hud_gemini_chat_model_usage (
  day TEXT NOT NULL,
  model TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  last_error_code TEXT,
  PRIMARY KEY (day, model)
);

-- Gemini verified-model and provider-429 evidence. Metadata only: no keys,
-- prompts, output, or assumed Google-wide quota. Forward-only and idempotent.
CREATE TABLE IF NOT EXISTS hud_gemini_model_health (
  model TEXT PRIMARY KEY,
  last_success_at INTEGER,
  success_count INTEGER NOT NULL DEFAULT 0,
  last_rate_limited_at INTEGER,
  cooldown_until INTEGER,
  last_failure_at INTEGER,
  last_failure_code TEXT
);

-- Owner-private suggestion intake. It never starts models or GitHub writes.
-- Only human-reviewed canonical queue tasks can become cloud worker jobs.
CREATE TABLE IF NOT EXISTS hud_idea_intake_limits (
  day_id INTEGER PRIMARY KEY,
  submissions INTEGER NOT NULL,
  last_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hud_idea_inbox (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  content TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending_review'
    CHECK(state IN ('pending_review')),
  source TEXT NOT NULL CHECK(source IN ('ask_rovor'))
);
CREATE INDEX IF NOT EXISTS hud_idea_inbox_recent
  ON hud_idea_inbox(created_at DESC);

-- Owner-only reversible organization; the original idea remains immutable.
-- Deliberately separate from the legacy Site's combined recent inbox.
CREATE TABLE IF NOT EXISTS hud_idea_archive (
  id TEXT PRIMARY KEY REFERENCES hud_idea_inbox(id),
  archived_at INTEGER NOT NULL CHECK(archived_at>0)
);

-- Evidence-backed GitHub proposals. One immutable source key per finding,
-- with a durable six-per-UTC-day limit, independent of visible inbox length.
-- Never a provider job or approval. Writer-only admission.
CREATE TABLE IF NOT EXISTS hud_auto_discovery_inbox (
  id TEXT PRIMARY KEY,
  discovery_key TEXT NOT NULL UNIQUE,
  day_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  content TEXT NOT NULL,
  priority INTEGER NOT NULL CHECK(priority BETWEEN 1 AND 100),
  state TEXT NOT NULL DEFAULT 'pending_review' CHECK(state IN ('pending_review'))
);
CREATE INDEX IF NOT EXISTS hud_auto_discovery_day
  ON hud_auto_discovery_inbox(day_id);
CREATE INDEX IF NOT EXISTS hud_auto_discovery_recent
  ON hud_auto_discovery_inbox(created_at DESC);

-- Independent fresh GitHub evidence for an expired, never-attempted finding.
-- Keep the original proposal immutable; these are evidence receipts, not jobs.
CREATE TABLE IF NOT EXISTS hud_auto_discovery_revalidations (
  discovery_key TEXT NOT NULL REFERENCES hud_auto_discovery_inbox(discovery_key),
  observed_at INTEGER NOT NULL CHECK(observed_at>0),
  evidence_state TEXT NOT NULL CHECK(evidence_state IN ('check_failed','issue_open','pull_open')),
  PRIMARY KEY(discovery_key,observed_at)
);
CREATE TRIGGER IF NOT EXISTS hud_discovery_revalidation_immutable BEFORE UPDATE ON hud_auto_discovery_revalidations
 BEGIN SELECT RAISE(ABORT,'discovery_revalidation_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_discovery_revalidation_retain BEFORE DELETE ON hud_auto_discovery_revalidations
 BEGIN SELECT RAISE(ABORT,'discovery_revalidation_immutable'); END;


-- Separate Mac-independent, owner-approved Gemini pilot lane. Never shares
-- the ChatGPT Site's private D1 or claims to sync its owner PASS/FAIL ledger.
-- A singleton STOP gate defaults to disabled; no preexisting job replays.
CREATE TABLE IF NOT EXISTS hud_cloud_workforce_control (
 id INTEGER PRIMARY KEY CHECK(id=1),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1))
);
INSERT OR IGNORE INTO hud_cloud_workforce_control(id,enabled) VALUES(1,0);

CREATE TABLE IF NOT EXISTS hud_cloud_workforce_jobs (
 id TEXT PRIMARY KEY,
 task_id TEXT NOT NULL,
 employee TEXT NOT NULL,
 kind TEXT NOT NULL,
 title TEXT NOT NULL,
 prompt TEXT NOT NULL,
 source_commit TEXT NOT NULL,
 revision TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 started_at INTEGER,
 finished_at INTEGER,
 state TEXT NOT NULL DEFAULT 'queued'
  CHECK(state IN ('queued','running','needs_review','failed','uncertain')),
 actual_model TEXT,
 output TEXT,
 output_sha256 TEXT,
 error_code TEXT,
 human_review TEXT NOT NULL DEFAULT 'not_recorded'
  CHECK(human_review IN ('not_recorded','passed','failed')),
 reviewed_at INTEGER,
 CHECK((human_review='not_recorded' AND reviewed_at IS NULL) OR
       (human_review IN ('passed','failed') AND reviewed_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS hud_cloud_workforce_queue
 ON hud_cloud_workforce_jobs(state,created_at,id);
CREATE INDEX IF NOT EXISTS hud_cloud_workforce_artifacts
 ON hud_cloud_workforce_jobs(finished_at DESC,id DESC) WHERE state='needs_review';
CREATE INDEX IF NOT EXISTS hud_cloud_workforce_attempts
 ON hud_cloud_workforce_jobs(started_at);
-- Idle VPS polls check outstanding GitHub discovery evidence against task IDs.
-- Keep that existence check indexed as immutable job history grows.
CREATE INDEX IF NOT EXISTS hud_cloud_workforce_task
 ON hud_cloud_workforce_jobs(task_id);

-- Exact native owner confirmation for a single public canonical packet.
-- Kept separate so STOP can retire unstarted native one-shot assignments.
CREATE TABLE IF NOT EXISTS hud_owner_canonical_assignments (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 packet_sha256 TEXT NOT NULL CHECK(length(packet_sha256)=64),
 approved_at INTEGER NOT NULL
);

-- Public-safe typed workforce requests use the same private job ledger.
-- The browser session digest is never forwarded to a model.
CREATE TABLE IF NOT EXISTS hud_chat_work_assignments (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 session_sha256 TEXT NOT NULL CHECK(length(session_sha256)=64),
 request_sha256 TEXT NOT NULL CHECK(length(request_sha256)=64),
 approved_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hud_chat_work_session ON hud_chat_work_assignments(session_sha256,approved_at);

-- Durable natural-language work inbox. Waiting items are owner requests,
-- not execution leases or jobs. Keep the original dispatch caps unchanged;
-- clear the public-safe task text when promoted, stopped or expired.
CREATE TABLE IF NOT EXISTS hud_pending_typed_work (
 id TEXT PRIMARY KEY CHECK(length(id)=64),
 job_id TEXT NOT NULL UNIQUE,
 session_sha256 TEXT NOT NULL CHECK(length(session_sha256)=64),
 request_text TEXT,
 employee TEXT NOT NULL,
 kind TEXT NOT NULL,
 series_approved_at INTEGER NOT NULL,
 source_commit TEXT NOT NULL CHECK(length(source_commit)=40),
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('waiting','queued','blocked','expired')),
 error_code TEXT
);
CREATE INDEX IF NOT EXISTS hud_pending_typed_work_wait ON hud_pending_typed_work(state,created_at,id);

-- Explicit, time-limited standing owner authorization for fresh discovery triage.
-- Never inferred from a one-shot pilot. STOP disarms this independently.
CREATE TABLE IF NOT EXISTS hud_cloud_workforce_series (
 id INTEGER PRIMARY KEY CHECK(id=1),
 active INTEGER NOT NULL DEFAULT 0 CHECK(active IN (0,1)),
 source_commit TEXT,
 approved_at INTEGER,
 expires_at INTEGER,
 CHECK(active=0 OR (source_commit IS NOT NULL AND LENGTH(source_commit)=40 AND approved_at IS NOT NULL AND expires_at>approved_at))
);
INSERT OR IGNORE INTO hud_cloud_workforce_series(id,active) VALUES(1,0);

-- Append-only native Cloudflare scheduler observations; independent of manual
-- API ticks and of the private Site ledger. No prompt, output or credential.
CREATE TABLE IF NOT EXISTS hud_cloud_workforce_native_ticks (
 id TEXT PRIMARY KEY,
 scheduled_at INTEGER NOT NULL,
 started_at INTEGER NOT NULL,
 finished_at INTEGER NOT NULL CHECK(finished_at>=started_at),
 result_state TEXT NOT NULL,
 http_status INTEGER NOT NULL,
 dispatch_reported INTEGER NOT NULL CHECK(dispatch_reported IN (0,1)),
 job_id TEXT,
 inference_completed INTEGER NOT NULL CHECK(inference_completed IN (0,1)),
 CHECK(inference_completed=0 OR (dispatch_reported=1 AND job_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS hud_cloud_workforce_native_ticks_recent
 ON hud_cloud_workforce_native_ticks(started_at DESC);

-- Exact token usage belongs to the same immutable workforce output digest.
-- Old completed jobs are not backfilled from aggregate chat usage.
CREATE TABLE IF NOT EXISTS hud_cloud_workforce_usage (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 output_sha256 TEXT NOT NULL CHECK(LENGTH(output_sha256)=64),
 provider TEXT NOT NULL CHECK(provider='google-gemini-cloud'),
 requested_model TEXT NOT NULL,
 actual_model TEXT NOT NULL,
 tokens_input INTEGER NOT NULL CHECK(tokens_input>=0),
 tokens_output INTEGER NOT NULL CHECK(tokens_output>=0),
 recorded_at INTEGER NOT NULL
);

-- Latest authenticated completion rate-limit headers, not billing evidence.
CREATE TABLE IF NOT EXISTS hud_groq_completion_quota (
 id INTEGER PRIMARY KEY CHECK(id=1),
 observed_at INTEGER NOT NULL,
 response_status INTEGER NOT NULL CHECK(response_status IN (200,429)),
 rpd_limit INTEGER, rpd_remaining INTEGER, rpd_reset_at TEXT,
 tpm_limit INTEGER, tpm_remaining INTEGER, tpm_reset_at TEXT
);

-- One durable lease and bounded readback for native GitHub discovery.
CREATE TABLE IF NOT EXISTS hud_native_discovery_clock (
 id INTEGER PRIMARY KEY CHECK(id=1),
 started_at INTEGER NOT NULL,
 finished_at INTEGER,
 result_state TEXT NOT NULL,
 discovery_key TEXT,
 last_stale_page INTEGER CHECK(last_stale_page IS NULL OR (typeof(last_stale_page)='integer' AND last_stale_page BETWEEN 1 AND 125)),
 stale_page_count INTEGER CHECK(stale_page_count IS NULL OR (typeof(stale_page_count)='integer' AND stale_page_count BETWEEN 1 AND 125))
);

-- Separate owner-authorized tool attempts. One immutable model output may
-- become one draft PR; a failed/uncertain write never automatically replays.
CREATE TABLE IF NOT EXISTS hud_github_patch_jobs (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 output_sha256 TEXT NOT NULL,base_commit TEXT NOT NULL,path TEXT NOT NULL,branch TEXT NOT NULL UNIQUE,
 authorized_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,started_at INTEGER,finished_at INTEGER,
 state TEXT NOT NULL CHECK(state IN ('queued','running','opened','failed','uncertain')),
 error_code TEXT,commit_sha TEXT,pr_number INTEGER
);
CREATE INDEX IF NOT EXISTS hud_github_patch_queue ON hud_github_patch_jobs(state,authorized_at);
CREATE TABLE IF NOT EXISTS hud_github_patch_events (
 job_id TEXT NOT NULL REFERENCES hud_github_patch_jobs(job_id),
 step TEXT NOT NULL CHECK(step IN ('tree','commit','branch','draft_pr')),
 reference TEXT NOT NULL,recorded_at INTEGER NOT NULL,PRIMARY KEY(job_id,step)
);

-- Terminal evidence for an orphaned, exact reviewed source branch whose
-- authorized excerpt was independently replaced on protected live main.
-- Keep the original uncertain write and its events auditable; no PR replay.
CREATE TABLE IF NOT EXISTS hud_github_orphaned_writer_dispositions (
 job_id TEXT PRIMARY KEY REFERENCES hud_github_patch_jobs(job_id),
 output_sha256 TEXT NOT NULL CHECK(length(output_sha256)=64),
 original_error TEXT NOT NULL CHECK(original_error='patch_execution_unconfirmed'),
 original_finished_at INTEGER NOT NULL,
 branch_commit TEXT NOT NULL CHECK(length(branch_commit)=40),
 branch_tree TEXT NOT NULL CHECK(length(branch_tree)=40),
 live_commit TEXT NOT NULL CHECK(length(live_commit)=40),
 live_blob TEXT NOT NULL CHECK(length(live_blob)=40),
 protected_run_id INTEGER NOT NULL,
 observed_at INTEGER NOT NULL
);

-- A terminal writer lost its immutable tree/commit response before any
-- branch could be created. The original uncertain receipt stays auditable;
-- only exact superseded live source and absent branch/PR proof may settle it.
CREATE TABLE IF NOT EXISTS hud_github_prebranch_writer_dispositions (
 job_id TEXT PRIMARY KEY REFERENCES hud_github_patch_jobs(job_id),
 output_sha256 TEXT NOT NULL CHECK(length(output_sha256)=64),
 original_error TEXT NOT NULL CHECK(original_error='patch_execution_unconfirmed'),
 original_finished_at INTEGER NOT NULL,
 tree_sha TEXT CHECK(tree_sha IS NULL OR length(tree_sha)=40),
 event_count INTEGER NOT NULL CHECK(event_count IN (0,1)),
 live_commit TEXT NOT NULL CHECK(length(live_commit)=40),
 live_blob TEXT NOT NULL CHECK(length(live_blob)=40),
 protected_run_id INTEGER NOT NULL,
 observed_at INTEGER NOT NULL,
 CHECK((event_count=0 AND tree_sha IS NULL) OR (event_count=1 AND tree_sha IS NOT NULL))
);

-- One first draft POST may continue a verified branch whose acknowledgement
-- was lost before the original writer could attempt a PR. An immutable claim
-- precedes the POST and prevents replay even if its response is lost.
CREATE TABLE IF NOT EXISTS hud_github_first_draft_continuations (
 job_id TEXT PRIMARY KEY REFERENCES hud_github_patch_jobs(job_id),
 output_sha256 TEXT NOT NULL CHECK(length(output_sha256)=64),
 original_error TEXT NOT NULL CHECK(original_error='patch_execution_unconfirmed'),
 original_finished_at INTEGER NOT NULL,
 commit_sha TEXT NOT NULL CHECK(length(commit_sha)=40),
 tree_sha TEXT NOT NULL CHECK(length(tree_sha)=40),
 branch TEXT NOT NULL,
 parent_sha TEXT NOT NULL CHECK(length(parent_sha)=40),
 live_sha TEXT NOT NULL CHECK(length(live_sha)=40),
 protected_run_id INTEGER NOT NULL,
 claimed_at INTEGER NOT NULL
);

-- A trusted deterministic native-CSS release is separate from the model's
-- draft writer. The claim is durable before any GitHub state change; a
-- lost response never permits a second merge attempt.
CREATE TABLE IF NOT EXISTS hud_github_native_releases (
 job_id TEXT PRIMARY KEY REFERENCES hud_github_patch_jobs(job_id),
 head_sha TEXT NOT NULL CHECK(length(head_sha)=40),
 pr_number INTEGER NOT NULL,
 started_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('claimed','merged','failed','uncertain')),
 finished_at INTEGER,
 merge_sha TEXT,
 error_code TEXT,
 deployed_at INTEGER,
 deployment_run_id INTEGER
);

-- Exact failed protected CI is a terminal publishing observation, not a
-- deployment receipt or a second authorization to spend inference.
CREATE TABLE IF NOT EXISTS hud_github_native_ci_failures (
 job_id TEXT PRIMARY KEY REFERENCES hud_github_native_releases(job_id),
 workflow_run_id INTEGER NOT NULL CHECK(workflow_run_id>0),
 run_attempt INTEGER NOT NULL CHECK(run_attempt>0),
 safety_job_id INTEGER NOT NULL CHECK(safety_job_id>0),
 failed_at INTEGER NOT NULL,
 observed_at INTEGER NOT NULL CHECK(observed_at>=failed_at)
);

-- An interrupted single-file app publication can be re-admitted only once
-- after observing the same open, ready, independently approved PR. Preserve
-- the original uncertain receipt before the exact-head claim is renewed.
CREATE TABLE IF NOT EXISTS hud_github_native_release_recoveries (
 job_id TEXT PRIMARY KEY REFERENCES hud_github_native_releases(job_id),
 head_sha TEXT NOT NULL CHECK(length(head_sha)=40),
 pr_number INTEGER NOT NULL,
 prior_started_at INTEGER NOT NULL,
 prior_finished_at INTEGER NOT NULL,
 prior_error_code TEXT NOT NULL,
 observed_at INTEGER NOT NULL,
 base_sha TEXT NOT NULL CHECK(length(base_sha)=40)
);

-- When a newer exact protected VPS deployment includes a superseded merge,
-- preserve both identities and the verified file blob instead of inventing an
-- exact original deployment receipt.
CREATE TABLE IF NOT EXISTS hud_github_release_descendant_proofs (
 job_id TEXT PRIMARY KEY REFERENCES hud_github_native_releases(job_id),
 merge_sha TEXT NOT NULL CHECK(length(merge_sha)=40),
 live_sha TEXT NOT NULL CHECK(length(live_sha)=40),
 deployment_run_id INTEGER NOT NULL,
 path TEXT NOT NULL,
 blob_sha TEXT NOT NULL CHECK(length(blob_sha)=40),
 observed_at INTEGER NOT NULL
);

-- Read-only observation of a direct conversational patch independently
-- merged through GitHub. Never records a worker merge claim or grants write
-- authority; the exact protected deployment run is a separate receipt.
CREATE TABLE IF NOT EXISTS hud_github_direct_release_observations (
 job_id TEXT PRIMARY KEY REFERENCES hud_github_patch_jobs(job_id),
 head_sha TEXT NOT NULL CHECK(length(head_sha)=40),
 pr_number INTEGER NOT NULL,merge_sha TEXT NOT NULL CHECK(length(merge_sha)=40),
 observed_at INTEGER NOT NULL,deployed_at INTEGER,deployment_run_id INTEGER
);

-- A definitive unsupported functional proposal is never counted as an
-- approval or replayed. One fresh exact corrective task may supersede it.
CREATE TABLE IF NOT EXISTS hud_functional_repair_rejections (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 output_sha256 TEXT NOT NULL CHECK(length(output_sha256)=64),
 reason TEXT NOT NULL CHECK(reason IN ('unsupported_proposal','unsafe_metadata')),
 observed_at INTEGER NOT NULL,
 corrective_job_id TEXT UNIQUE REFERENCES hud_cloud_workforce_jobs(id)
);

-- Definitive standing visual source failures free the one scoped source
-- lane without changing the original worker or independent reviewer receipt.
-- A queued reviewed native source may retain its exact review across one
-- previously deployed independent rule. This observation is not an approval
-- or a write lease; publication rechecks the whole source independently.
CREATE TABLE IF NOT EXISTS hud_native_source_continuation_checks (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 output_sha256 TEXT NOT NULL CHECK(length(output_sha256)=64),
 observed_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('same_blob','retained','unconfirmed')),
 current_commit TEXT CHECK(current_commit IS NULL OR length(current_commit)=40),
 current_blob TEXT CHECK(current_blob IS NULL OR length(current_blob)=40)
);

CREATE TABLE IF NOT EXISTS hud_native_source_attempt_outcomes (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 output_sha256 TEXT NOT NULL CHECK(length(output_sha256)=64),
 reason TEXT NOT NULL CHECK(reason IN ('proposal_invalid','review_preflight_failed','review_attempt_failed','independent_review_escalated')),
 observed_at INTEGER NOT NULL
);

-- Exact owner-classified source excerpt for the independent patch task.
-- This is private; only the owner-approved public-safe excerpt is sent
-- to the pinned free model. It cannot expand to other files or lines.
CREATE TABLE IF NOT EXISTS hud_github_patch_task_sources (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 path TEXT NOT NULL,base_commit TEXT NOT NULL,blob_sha TEXT NOT NULL,
 snippet_sha256 TEXT NOT NULL,snippet TEXT NOT NULL,start_line INTEGER NOT NULL,
 end_line INTEGER NOT NULL,authorized_at INTEGER NOT NULL
);

-- Last trusted periodic observation, not an inferred completion or model
-- result. Enumerated state only; no private prompts, keys or error bodies.
CREATE TABLE IF NOT EXISTS hud_autonomous_lane_observations (
 lane TEXT PRIMARY KEY CHECK(lane IN ('native_release','artwork')),
 observed_at INTEGER NOT NULL,state TEXT NOT NULL
);

-- Durable natural-language HUD requests. A busy source lane never loses the
-- user's request. The source job is linked atomically with its exact excerpt.
CREATE TABLE IF NOT EXISTS hud_direct_source_requests (
 id TEXT PRIMARY KEY CHECK(length(id)=64),session_sha256 TEXT NOT NULL CHECK(length(session_sha256)=64),
 request_text TEXT NOT NULL,target TEXT NOT NULL,series_approved_at INTEGER NOT NULL,
 created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('waiting','queued','blocked','expired')),
 job_id TEXT REFERENCES hud_cloud_workforce_jobs(id),error_code TEXT
);
CREATE INDEX IF NOT EXISTS hud_direct_source_wait ON hud_direct_source_requests(state,created_at);
CREATE INDEX IF NOT EXISTS hud_direct_source_session_history ON hud_direct_source_requests(session_sha256,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS hud_direct_source_exact_objective ON hud_direct_source_requests(series_approved_at,target,request_text,created_at,id);
-- Same exact public-safe objective in the same standing window may be
-- independently submitted from another signed-in browser. Keep each receipt
-- session-bound, and only one canonical request owns work/attempts.
CREATE TABLE IF NOT EXISTS hud_direct_source_request_aliases (
 request_id TEXT PRIMARY KEY REFERENCES hud_direct_source_requests(id),
 canonical_id TEXT NOT NULL REFERENCES hud_direct_source_requests(id),
 linked_at INTEGER NOT NULL,
 CHECK(request_id<>canonical_id)
);
CREATE INDEX IF NOT EXISTS hud_direct_source_alias_canonical ON hud_direct_source_request_aliases(canonical_id);


-- Failed source attempts remain immutable and attributable. A definitive
-- rejected/failed attempt releases its source lease without a human PASS;
-- direct requests get at most one separately identified corrective attempt.
CREATE TABLE IF NOT EXISTS hud_direct_source_attempt_outcomes (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 request_id TEXT NOT NULL REFERENCES hud_direct_source_requests(id),
 output_sha256 TEXT,observed_at INTEGER NOT NULL,reason TEXT NOT NULL CHECK(reason IN
 ('worker_attempt_failed','source_proposal_invalid','source_review_preflight_failed','independent_review_escalated','review_attempt_failed'))
);
CREATE INDEX IF NOT EXISTS hud_direct_source_attempt_request ON hud_direct_source_attempt_outcomes(request_id);

-- Explicit browser-directed, public-safe one-file visual edit authorizations.
-- A draft still requires exact independent worker and review receipts.
CREATE TABLE IF NOT EXISTS hud_github_patch_chat_edits (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 request_sha256 TEXT NOT NULL UNIQUE, session_sha256 TEXT NOT NULL,
 area TEXT NOT NULL, authorized_at INTEGER NOT NULL, cancelled_at INTEGER
);

-- Exact already-applied source observed on main, not a human decision,
-- provider receipt, draft creation or deployment claim.
CREATE TABLE IF NOT EXISTS hud_github_patch_applied_sources (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 output_sha256 TEXT NOT NULL CHECK(length(output_sha256)=64),
 commit_sha TEXT NOT NULL CHECK(length(commit_sha)=40),
 blob_sha TEXT NOT NULL CHECK(length(blob_sha)=40),
 observed_at INTEGER NOT NULL
);

-- An independently repaired exact source supersedes a malformed model result.
-- Keeps the original output/usage, and never represents it as model-applied.
CREATE TABLE IF NOT EXISTS hud_github_patch_superseded_sources (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 output_sha256 TEXT NOT NULL CHECK(length(output_sha256)=64),
 commit_sha TEXT NOT NULL CHECK(length(commit_sha)=40),
 blob_sha TEXT NOT NULL CHECK(length(blob_sha)=40),
 reason TEXT NOT NULL CHECK(reason='independent_header_repair'),
 observed_at INTEGER NOT NULL
);

-- An exact public functional replacement can be independently repaired
-- after a definitive failed reviewer. Preserve the model's original output
-- and failed review; never insert a fabricated acceptance or model-applied row.
CREATE TABLE IF NOT EXISTS hud_github_functional_superseded_sources (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 output_sha256 TEXT NOT NULL CHECK(length(output_sha256)=64),
 commit_sha TEXT NOT NULL CHECK(length(commit_sha)=40),
 blob_sha TEXT NOT NULL CHECK(length(blob_sha)=40),
 reason TEXT NOT NULL CHECK(reason='independent_functional_repair'),
 observed_at INTEGER NOT NULL
);
CREATE VIEW IF NOT EXISTS hud_github_all_superseded_sources AS
 SELECT job_id,output_sha256,commit_sha,blob_sha,reason,observed_at FROM hud_github_patch_superseded_sources
 UNION ALL SELECT job_id,output_sha256,commit_sha,blob_sha,reason,observed_at FROM hud_github_functional_superseded_sources;

-- Cached private current GitHub evidence, never an approval or inference.
CREATE TABLE IF NOT EXISTS hud_workforce_review_evidence (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 source_key TEXT NOT NULL,checked_at INTEGER NOT NULL,finished_at INTEGER,
 result_state TEXT NOT NULL,source_title TEXT,related_id INTEGER
);


-- Bounded current-main metadata only, retained privately after failed polls.
CREATE TABLE IF NOT EXISTS hud_native_repo_catchup (
 id INTEGER PRIMARY KEY CHECK(id=1),
 checked_at INTEGER NOT NULL,
 observed_at INTEGER,
 state TEXT NOT NULL CHECK(state IN ('ready','read_unavailable')),
 snapshot TEXT
);


-- Fixed nine-provider read-only Site catalog relay. Separate from the Site D1.
-- Presence/model listings cannot authorize inference or claim Free billing.
CREATE TABLE IF NOT EXISTS hud_site_catalog_clock (
 id INTEGER PRIMARY KEY CHECK(id=1),
 next_index INTEGER NOT NULL CHECK(next_index>=0 AND next_index<9),
 last_started_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hud_site_catalog_rows (
 provider TEXT PRIMARY KEY,
 checked_at INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN (
  'never_checked','bridge_unconfigured','site_auth_denied','upstream_unavailable',
  'invalid_contract','site_receipt_missing','site_readback_mismatch','catalog_received')),
 site_d1_verified INTEGER NOT NULL CHECK(site_d1_verified IN (0,1)),
 models_json TEXT NOT NULL
);

-- Existing authorized direct OpenRouter key: independent read-only free
-- account counter. Private key tag binds observations; no key or model call.
CREATE TABLE IF NOT EXISTS hud_openrouter_account_quota (
 id INTEGER PRIMARY KEY CHECK(id=1),key_tag TEXT NOT NULL CHECK(length(key_tag)=64),
 attempted_at INTEGER NOT NULL,next_attempt_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('checking','ready','counter_unavailable','transport_unavailable','provider_auth_denied','provider_rate_limited','provider_http_unavailable','invalid_catalog_body','invalid_catalog_shape','key_unavailable','stopped_before_read','day_changed_during_read')),
 observed_at INTEGER,used INTEGER,quota_limit INTEGER,remaining INTEGER
);

-- A private gateway address and one-use ticket digests only.
CREATE TABLE IF NOT EXISTS hud_omni_console (
 id INTEGER PRIMARY KEY CHECK(id=1),origin TEXT NOT NULL,registered_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hud_omni_tickets (
 digest TEXT PRIMARY KEY,origin TEXT NOT NULL,expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hud_omni_import (
 id INTEGER PRIMARY KEY CHECK(id=1), observed_at INTEGER NOT NULL, report TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hud_omni_hosted (
 id INTEGER PRIMARY KEY CHECK(id=1), observed_at INTEGER NOT NULL, report TEXT NOT NULL
);

-- Bounded internal usage refresh claim; no new scheduler or external access.
CREATE TABLE IF NOT EXISTS hud_omni_usage_refresh (
 id INTEGER PRIMARY KEY CHECK(id=1), attempted_at INTEGER NOT NULL, next_attempt_at INTEGER NOT NULL
);

-- Single last diagnostic for the existing scheduled read; no credential,
-- response body, provider identity, new scheduler or inference.
CREATE TABLE IF NOT EXISTS hud_omni_usage_refresh_observation (
 id INTEGER PRIMARY KEY CHECK(id=1),attempted_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('confirmed','unconfirmed')),
 stage TEXT NOT NULL CHECK(stage IN ('reading_confirmed','reading_not_confirmed','gateway_denied','gateway_unavailable','gateway_unexpected_status','transport_unconfirmed','native_configuration','native_health','native_login','provider_read','aggregate_publish')),
 http_status INTEGER CHECK(http_status IS NULL OR http_status BETWEEN 100 AND 599)
);

-- Sanitized per-provider saved catalog and reconciled retained model totals.
CREATE TABLE IF NOT EXISTS hud_omni_models (
 provider TEXT PRIMARY KEY, observed_at INTEGER NOT NULL, report TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hud_omni_model_catalog_parts (
 provider TEXT NOT NULL,part INTEGER NOT NULL,observed_at INTEGER NOT NULL,report TEXT NOT NULL,PRIMARY KEY(provider,part)
);

-- Explicit owner provider-level dispatch holds, separate from global STOP,
-- native OmniRoute connection credentials, rate-limit holds and free policies.
CREATE TABLE IF NOT EXISTS hud_hosted_provider_pauses (
 provider TEXT PRIMARY KEY CHECK(provider IN ('gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface')),
 paused_at INTEGER NOT NULL CHECK(paused_at>0)
);

-- Optional exact free provider binding and separate pause row. Existing nine
-- provider holds remain immutable; the view supplies a single read boundary.
CREATE TABLE IF NOT EXISTS hud_hosted_bazaarlink_binding (
 id INTEGER PRIMARY KEY CHECK(id=1),
 connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64),
 verified_at INTEGER NOT NULL CHECK(verified_at>=0),
 activated_at INTEGER,
 key_id TEXT
);
-- One actual settled direct provider receipt digest per generation. Chat
-- rows deliberately contain no job/session/content association, only
-- aggregate token cost evidence and the opaque generation digest.
CREATE TABLE IF NOT EXISTS hud_hosted_bazaarlink_receipts (
 receipt_sha256 TEXT PRIMARY KEY CHECK(length(receipt_sha256)=64),
 kind TEXT NOT NULL CHECK(kind IN ('employee','chat')),
 job_id TEXT,
 output_sha256 TEXT,
 tokens_input INTEGER NOT NULL CHECK(tokens_input>0),
 tokens_output INTEGER NOT NULL CHECK(tokens_output>0),
 cost_usd REAL NOT NULL CHECK(cost_usd=0),
 observed_at INTEGER NOT NULL,
 recorded_at INTEGER NOT NULL,
 CHECK((kind='employee' AND job_id IS NOT NULL AND length(output_sha256)=64) OR (kind='chat' AND job_id IS NULL AND output_sha256 IS NULL))
);
CREATE TABLE IF NOT EXISTS hud_hosted_bazaarlink_pause (
 provider TEXT PRIMARY KEY CHECK(provider='bazaarlink'),
 paused_at INTEGER NOT NULL CHECK(paused_at>0)
);
-- Separate anonymous Kilo proof and receipt ledger; no account secrets.
CREATE TABLE IF NOT EXISTS hud_hosted_kilo_binding (
 id INTEGER PRIMARY KEY CHECK(id=1), connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64), verified_at INTEGER NOT NULL,
 activated_at INTEGER, key_id TEXT
);
CREATE TABLE IF NOT EXISTS hud_hosted_kilo_pause (
 provider TEXT PRIMARY KEY CHECK(provider='kilo'), paused_at INTEGER NOT NULL CHECK(paused_at>0)
);
CREATE TABLE IF NOT EXISTS hud_hosted_kilo_receipts (
 receipt_sha256 TEXT PRIMARY KEY CHECK(length(receipt_sha256)=64), job_id TEXT NOT NULL,
 output_sha256 TEXT NOT NULL CHECK(length(output_sha256)=64),
 tokens_input INTEGER NOT NULL CHECK(tokens_input>0), tokens_output INTEGER NOT NULL CHECK(tokens_output>0),
 cost_usd REAL NOT NULL CHECK(cost_usd=0), observed_at INTEGER NOT NULL, recorded_at INTEGER NOT NULL
);
-- Requesty exact public-task route proof: separate optional provider lifecycle.
CREATE TABLE IF NOT EXISTS hud_hosted_requesty_binding (
 id INTEGER PRIMARY KEY CHECK(id=1), connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64), verified_at INTEGER NOT NULL,
 activated_at INTEGER, key_id TEXT
);
CREATE TABLE IF NOT EXISTS hud_hosted_requesty_pause (
 provider TEXT PRIMARY KEY CHECK(provider='requesty'), paused_at INTEGER NOT NULL CHECK(paused_at>0)
);
CREATE TABLE IF NOT EXISTS hud_hosted_clod_readiness(id INTEGER PRIMARY KEY CHECK(id=1),connection_id TEXT NOT NULL,marker TEXT NOT NULL CHECK(length(marker)=64),observed_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS hud_hosted_clod_pause (provider TEXT PRIMARY KEY CHECK(provider='clodfree'), paused_at INTEGER NOT NULL CHECK(paused_at>0));
CREATE TABLE IF NOT EXISTS hud_hosted_orca_readiness(route TEXT PRIMARY KEY,connection_id TEXT NOT NULL,marker TEXT NOT NULL CHECK(length(marker)=64),observed_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS hud_hosted_orca_pause (provider TEXT PRIMARY KEY CHECK(provider='orcafree'), paused_at INTEGER NOT NULL CHECK(paused_at>0));
DROP VIEW IF EXISTS hud_hosted_provider_pause_state;
CREATE VIEW IF NOT EXISTS hud_hosted_provider_pause_state AS
 SELECT provider,paused_at FROM hud_hosted_provider_pauses
 UNION ALL SELECT provider,paused_at FROM hud_hosted_bazaarlink_pause
 UNION ALL SELECT provider,paused_at FROM hud_hosted_clod_pause
 UNION ALL SELECT provider,paused_at FROM hud_hosted_orca_pause;

-- Private Railway claims use the canonical employee job ID, and never reset it.
CREATE TABLE IF NOT EXISTS hud_hosted_workforce_claims (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 lease_digest TEXT NOT NULL CHECK(length(lease_digest)=64),
 expires_at INTEGER NOT NULL,
 route TEXT NOT NULL,
 provider TEXT NOT NULL,
 actual_model TEXT NOT NULL,
 connection_id TEXT NOT NULL,
 authorized_at INTEGER
);
-- Transient admission receipts are inserted and deleted in the same atomic
-- D1 batch. No model output, user data, provider credential or durable lease.
CREATE TABLE IF NOT EXISTS hud_hosted_workforce_batch_checks (
 batch_id TEXT NOT NULL CHECK(length(batch_id)=64),
 gate_no INTEGER NOT NULL CHECK(gate_no>=0),
 PRIMARY KEY(batch_id,gate_no)
);
CREATE TABLE IF NOT EXISTS hud_hosted_workforce_usage (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 output_sha256 TEXT NOT NULL CHECK(length(output_sha256)=64),
 provider TEXT NOT NULL,
 requested_model TEXT NOT NULL,
 actual_model TEXT NOT NULL,
 tokens_input INTEGER NOT NULL CHECK(tokens_input>0),
 tokens_output INTEGER NOT NULL CHECK(tokens_output>0),
 recorded_at INTEGER NOT NULL,
 request_id TEXT NOT NULL UNIQUE,
 cost_usd INTEGER NOT NULL CHECK(cost_usd=0)
);
CREATE VIEW IF NOT EXISTS hud_workforce_all_usage AS
 SELECT job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,'direct_gemini' AS transport FROM hud_cloud_workforce_usage
 UNION ALL
 SELECT job_id,output_sha256,provider,requested_model,actual_model,tokens_input,tokens_output,recorded_at,'hosted_omniroute' AS transport FROM hud_hosted_workforce_usage;

-- Every definitive hosted 429 consumes its route once for this job and
-- cools the account across worker restarts. Only a new lease may reroute.
CREATE TABLE IF NOT EXISTS hud_hosted_workforce_rejections (
 job_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),
 route TEXT NOT NULL,
 provider TEXT NOT NULL,
 connection_id TEXT NOT NULL,
 rejected_at INTEGER NOT NULL,
 cooldown_until INTEGER NOT NULL,
 rerouted INTEGER NOT NULL DEFAULT 0 CHECK(rerouted IN (0,1)),
 PRIMARY KEY(job_id,route)
);
CREATE INDEX IF NOT EXISTS hud_hosted_workforce_cooldown ON hud_hosted_workforce_rejections(cooldown_until);

-- Definitive 429 metadata, separately retained after a bounded requeue.
-- No raw upstream payload, header values, prompt, connection ID or quota claim.
CREATE TABLE IF NOT EXISTS hud_hosted_rate_limit_evidence(
 job_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),
 lease_digest TEXT NOT NULL CHECK(length(lease_digest)=64),
 rejected_at INTEGER NOT NULL,
 limit_source TEXT NOT NULL CHECK(limit_source IN ('unknown','openrouter_free_tier_per_minute','openrouter_free_tier_daily','upstream_provider_shared_pool')),
 retry_not_before INTEGER,
 hint_kind TEXT CHECK(hint_kind IN ('gateway_retry_after','openrouter_reset')),
 PRIMARY KEY(job_id,lease_digest)
);

-- Private first-route activation, independent of STOP and job authorization.
-- Private proof of a no-billing Gemini project and exact hosted key marker.
-- Last real automatic Gemini binding outcome, without keys, model payload,
-- project identity, account, connection or other private identifiers.
CREATE TABLE IF NOT EXISTS hud_hosted_gemini_setup_status (
 id INTEGER PRIMARY KEY CHECK(id=1),
 state TEXT NOT NULL CHECK(state IN ('connection_identity_mismatch','metadata_token_unavailable','free_status_token_unavailable','key_lookup_unavailable','key_lookup_mismatch','free_status_unavailable','project_identity_unavailable','project_identity_mismatch','project_not_unbilled','catalog_unavailable','model_not_listed','proof_unconfirmed','verified')),
 checked_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hud_hosted_gemini_binding (
 id INTEGER PRIMARY KEY CHECK(id=1),
 connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64),
 project_sha256 TEXT NOT NULL CHECK(length(project_sha256)=64),
 verified_at INTEGER NOT NULL
);
-- Optional exact free Gemma model proofs share the original no-billing
-- Gemini project binding and its same verification timestamp.
CREATE TABLE IF NOT EXISTS hud_hosted_gemma_bindings (
 model TEXT PRIMARY KEY CHECK(model IN ('gemma-4-26b-a4b-it','gemma-4-31b-it')),
 connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64),
 project_sha256 TEXT NOT NULL CHECK(length(project_sha256)=64),
 verified_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hud_hosted_gemini_more_bindings (
 model TEXT PRIMARY KEY CHECK(model IN ('gemini-3.1-flash-lite','gemini-3.6-flash','gemini-3.8-flash','gemini-4-hydrogen','gemini-helium','gemini-3-flash-preview','gemini-2.5-flash-lite')),
 connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64),
 project_sha256 TEXT NOT NULL CHECK(length(project_sha256)=64),
 verified_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS hud_hosted_groq_binding (
 id INTEGER PRIMARY KEY CHECK(id=1),
 connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64),
 bound_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS hud_hosted_bootstrap_route (
 id INTEGER PRIMARY KEY CHECK(id=1),
 connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64),
 verified_at INTEGER NOT NULL,
 activated_at INTEGER,
 key_id TEXT
);


-- One separately verified exact OpenRouter free sibling, never a paid alias.
CREATE TABLE IF NOT EXISTS hud_hosted_openrouter_glm_route (
 id INTEGER PRIMARY KEY CHECK(id=1),
 connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64),
 verified_at INTEGER NOT NULL,
 activated_at INTEGER,
 key_id TEXT,
 ready_at INTEGER
);


-- Preserve the original separately verified GLM row and extend only a fixed
-- set of independently verified free endpoint/model pairs on the same account.
CREATE TABLE IF NOT EXISTS hud_hosted_openrouter_extra_routes (
 route TEXT PRIMARY KEY CHECK(route IN ('openrouter/z-ai/glm-5.3:free','openrouter/nvidia/nemotron-3.5-lightning:free','openrouter/nvidia/nemotron-3-ultra-550b-a55b:free','openrouter/prime-intellect/intellect-4:free')),
 connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64),
 verified_at INTEGER NOT NULL,
 activated_at INTEGER,
 key_id TEXT,
 ready_at INTEGER
);
INSERT OR IGNORE INTO hud_hosted_openrouter_extra_routes(route,connection_id,marker,verified_at,activated_at,key_id,ready_at) SELECT 'openrouter/z-ai/glm-5.3:free',connection_id,marker,verified_at,activated_at,key_id,ready_at FROM hud_hosted_openrouter_glm_route;

-- V2 adds the exact separately verified Gemma 26B endpoint. Preserve every
-- old proof, but never overwrite a newer or revoked V2 proof on re-deploy.
CREATE TABLE IF NOT EXISTS hud_hosted_openrouter_extra_routes_v2 (
 route TEXT PRIMARY KEY CHECK(route IN ('openrouter/z-ai/glm-5.3:free','openrouter/nvidia/nemotron-3.5-lightning:free','openrouter/nvidia/nemotron-3-ultra-550b-a55b:free','openrouter/prime-intellect/intellect-4:free','openrouter/google/gemma-4-26b-a4b-it:free')),
 connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64),
 verified_at INTEGER NOT NULL,
 activated_at INTEGER,
 key_id TEXT,
 ready_at INTEGER
);
INSERT OR IGNORE INTO hud_hosted_openrouter_extra_routes_v2 SELECT route,connection_id,marker,verified_at,activated_at,key_id,ready_at FROM hud_hosted_openrouter_extra_routes;



-- Separate fixed Cloudflare account enrollment, with fresh Billing Read proof.
CREATE TABLE IF NOT EXISTS hud_hosted_cf_bootstrap_route (
 id INTEGER PRIMARY KEY CHECK(id=1),
 connection_id TEXT NOT NULL,
 marker TEXT NOT NULL CHECK(length(marker)=64),
 account_sha256 TEXT NOT NULL CHECK(length(account_sha256)=64),
 verified_at INTEGER NOT NULL,
 activated_at INTEGER,
 key_id TEXT
);

-- Last successful authenticated private hosted-policy contact, not inference.
CREATE TABLE IF NOT EXISTS hud_hosted_worker_contact (
 id INTEGER PRIMARY KEY CHECK(id=1),
 observed_at INTEGER NOT NULL
);

-- Durable liveness evidence for Walter's cloud companion. Store only one
-- actual authenticated contact per minute; keep seven days of timestamps,
-- without any prompt, provider output, access token, or inferred work.
CREATE TABLE IF NOT EXISTS hud_hosted_worker_heartbeat_minutes (
 minute INTEGER PRIMARY KEY CHECK(minute>=0),
 observed_at INTEGER NOT NULL CHECK(observed_at>0 AND minute=CAST(observed_at/60000 AS INTEGER))
);
CREATE TRIGGER IF NOT EXISTS hosted_worker_heartbeat_insert
 AFTER INSERT ON hud_hosted_worker_contact WHEN NEW.id=1 AND NEW.observed_at>0
 BEGIN
  INSERT OR IGNORE INTO hud_hosted_worker_heartbeat_minutes(minute,observed_at)
   VALUES(CAST(NEW.observed_at/60000 AS INTEGER),NEW.observed_at);
  DELETE FROM hud_hosted_worker_heartbeat_minutes
   WHERE minute<CAST(NEW.observed_at/60000 AS INTEGER)-10079;
 END;
CREATE TRIGGER IF NOT EXISTS hosted_worker_heartbeat_update
 AFTER UPDATE OF observed_at ON hud_hosted_worker_contact WHEN NEW.id=1 AND NEW.observed_at>OLD.observed_at
 BEGIN
  INSERT OR IGNORE INTO hud_hosted_worker_heartbeat_minutes(minute,observed_at)
   VALUES(CAST(NEW.observed_at/60000 AS INTEGER),NEW.observed_at);
  DELETE FROM hud_hosted_worker_heartbeat_minutes
   WHERE minute<CAST(NEW.observed_at/60000 AS INTEGER)-10079;
 END;


-- Owner-only administrative closure of an expired, authorized hosted attempt.
-- The original uncertainty remains auditable; no inference receipt is invented.
CREATE TABLE IF NOT EXISTS hud_hosted_uncertain_closures (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 closed_at INTEGER NOT NULL,
 original_state TEXT NOT NULL CHECK(original_state IN ('running','uncertain')),
 original_error_code TEXT,
 original_finished_at INTEGER,
 original_authorized_at INTEGER NOT NULL
);

-- Persist the original lease and rejection before rotating a confirmed 429.
CREATE TABLE IF NOT EXISTS hud_hosted_retry_history (
 job_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),
 lease_digest TEXT NOT NULL, route TEXT NOT NULL, provider TEXT NOT NULL,
 connection_id TEXT NOT NULL, actual_model TEXT NOT NULL, authorized_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL, rejected_at INTEGER NOT NULL, cooldown_until INTEGER NOT NULL,
 requeued_at INTEGER NOT NULL, PRIMARY KEY(job_id,lease_digest)
);
CREATE INDEX IF NOT EXISTS hosted_retry_time ON hud_hosted_retry_history(rejected_at);

-- A definitively failed independent review has no usable decision. Preserve its exact
-- closed lease before assigning the same public source to another reviewer.
-- This is not HTTP 429 evidence and cannot authorize repeating an unknown result.
CREATE TABLE IF NOT EXISTS hud_source_review_recoveries (
 reviewer_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 parent_job_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),
 parent_output_sha256 TEXT NOT NULL,
 prior_lease_digest TEXT NOT NULL,
 prior_finished_at INTEGER NOT NULL,
 prior_error_code TEXT NOT NULL CHECK(prior_error_code IN ('invalid_receipt','chat_upstream_failed')),
 recovered_at INTEGER NOT NULL
);


-- Private deterministic tool receipts. Keep these separate from model attempts.
CREATE TABLE IF NOT EXISTS hud_website_tool_receipts(
 id TEXT PRIMARY KEY,
 started_at INTEGER NOT NULL,
 finished_at INTEGER,
 actor TEXT NOT NULL CHECK(actor IN ('owner','worker')),
 report TEXT
);
CREATE INDEX IF NOT EXISTS hud_website_tool_recent ON hud_website_tool_receipts(started_at DESC);

-- Owner-initiated bounded search discovery audits, distinct from employee jobs.
CREATE TABLE IF NOT EXISTS hud_search_discovery_audits(
 id TEXT PRIMARY KEY,
 started_at INTEGER NOT NULL,
 finished_at INTEGER,
 report TEXT
);
CREATE INDEX IF NOT EXISTS hud_search_discovery_recent ON hud_search_discovery_audits(started_at DESC);

-- Latest numeric runtime sample from the registered Railway companion.
CREATE TABLE IF NOT EXISTS hud_hosted_runtime_sample(
 id INTEGER PRIMARY KEY CHECK(id=1),
 observed_at INTEGER NOT NULL,
 sample TEXT NOT NULL CHECK(json_valid(sample))
);

-- Private owner project plans, revisioned independently of execution receipts.
CREATE TABLE IF NOT EXISTS hud_project_revisions (
  id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision>0),
  request_id TEXT NOT NULL,
  title TEXT NOT NULL,
  objective TEXT NOT NULL,
  next_action TEXT NOT NULL,
  priority TEXT NOT NULL CHECK(priority IN ('low','normal','high')),
  stage TEXT NOT NULL CHECK(stage IN ('draft','active','quality','review','closed')),
  milestones TEXT NOT NULL,
  artifact_id TEXT,
  artifact_sha256 TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY(id,revision),
  UNIQUE(id,request_id),
  CHECK((artifact_id IS NULL)=(artifact_sha256 IS NULL))
);

-- Owner-curated links to existing workforce job identities. Never changes jobs.
CREATE TABLE IF NOT EXISTS hud_project_assignment_links (
 project_id TEXT NOT NULL,
 job_id TEXT NOT NULL,
 linked_at INTEGER NOT NULL,
 PRIMARY KEY(project_id,job_id)
);

-- Durable association for explicit project-directed written tasks. Project
-- content is never copied into a provider prompt. The pending receipt and
-- project revision are saved together; the link is added at job admission.
CREATE TABLE IF NOT EXISTS hud_pending_typed_work_projects (
 request_id TEXT PRIMARY KEY REFERENCES hud_pending_typed_work(id),
 project_id TEXT NOT NULL,
 project_revision INTEGER NOT NULL CHECK(project_revision>0),
 FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);

-- Owner-selected references to exact saved tool report bytes. No report body,
-- external sharing, or inference authorization is stored in this link.
CREATE TABLE IF NOT EXISTS hud_project_report_links (
 project_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('website','search-discovery')),
 report_id TEXT NOT NULL,
 sha256 TEXT NOT NULL,
 finished_at INTEGER NOT NULL,
 linked_at INTEGER NOT NULL,
 PRIMARY KEY(project_id,kind,report_id)
);

-- Private owner-managed knowledge, scoped to one saved project. No inference.
-- Separate, owner-only small text documents. No employee/model access.
CREATE TABLE IF NOT EXISTS hud_owner_documents (
 id TEXT PRIMARY KEY,
 name TEXT NOT NULL,
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 0 AND 16384),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 content_b64 TEXT NOT NULL CHECK(length(content_b64)<=21848),
 created_at INTEGER NOT NULL,
 deleted_at INTEGER
);

CREATE TABLE IF NOT EXISTS hud_project_knowledge (
 project_id TEXT NOT NULL,
 id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 kind TEXT NOT NULL CHECK(kind IN ('decision','requirement','context','risk')),
 title TEXT NOT NULL,
 body TEXT NOT NULL,
 updated_at INTEGER NOT NULL,
 deleted_at INTEGER,
 PRIMARY KEY(project_id,id)
);

CREATE INDEX IF NOT EXISTS hud_project_knowledge_live ON hud_project_knowledge(updated_at DESC,id,project_id) WHERE deleted_at IS NULL;

-- Explicit model-sharing grant for an existing private project note revision.
-- Editing or deleting the note invalidates the old grant; no transcript stored.
CREATE TABLE IF NOT EXISTS hud_project_model_memory (
 project_id TEXT NOT NULL,
 note_id TEXT NOT NULL,
 note_revision INTEGER NOT NULL CHECK(note_revision>0),
 model_allowed INTEGER NOT NULL CHECK(model_allowed IN (0,1)),
 updated_at INTEGER NOT NULL,
 PRIMARY KEY(project_id,note_id)
);

-- Owner-approved, public-prompt-only concept images. No workforce dispatch
-- or paid account. Bounded binary originals remain private under exact SHA.
CREATE TABLE IF NOT EXISTS hud_concept_images (
 id TEXT PRIMARY KEY,
 prompt TEXT NOT NULL,
 aspect TEXT NOT NULL CHECK(aspect IN ('square','landscape','portrait')),
 started_at INTEGER NOT NULL,
 finished_at INTEGER,
 state TEXT NOT NULL CHECK(state IN ('running','saved','failed','uncertain')),
 reason TEXT,
 cooldown_until INTEGER NOT NULL,
 cache TEXT CHECK(cache IN ('MISS','HIT')),
 width INTEGER,
 height INTEGER,
 size INTEGER,
 sha256 TEXT,
 content BLOB
);
CREATE INDEX IF NOT EXISTS hud_concept_image_time ON hud_concept_images(started_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS hud_concept_image_hold ON hud_concept_images(cooldown_until);

-- Native explicit owner chat only; isolated from historical Mac relay jobs.
-- One-time existing-browser owner activation. Only a short-lived grant
-- provisioned by the administrator of this Worker can consume a challenge.
-- Chat session digests are never exposed to the browser or model.
CREATE TABLE IF NOT EXISTS hud_owner_device_activation (
 id TEXT PRIMARY KEY,
 session_sha256 TEXT NOT NULL UNIQUE CHECK(length(session_sha256)=64),
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 consumed_at INTEGER
);
CREATE INDEX IF NOT EXISTS hud_owner_device_activation_expiry ON hud_owner_device_activation(expires_at);
-- One-use private access recovery links. Store only the digest, never the link token.
CREATE TABLE IF NOT EXISTS hud_owner_access_links (
 digest TEXT PRIMARY KEY CHECK(length(digest)=64),
 issued_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 consumed_at INTEGER
);
CREATE TABLE IF NOT EXISTS hud_hosted_chat_presence (
 id INTEGER PRIMARY KEY CHECK(id=1),
 demand_until INTEGER NOT NULL,
 updated_at INTEGER,
 models TEXT NOT NULL
);
-- Short-lived aggregate transition counts, not conversation records. No
-- identifiers, model names, credentials, text, sessions or request payloads.
CREATE TABLE IF NOT EXISTS hud_hosted_chat_transitions (
 minute INTEGER NOT NULL,
 stage TEXT NOT NULL CHECK(stage IN ('submit_session_missing','submit_invalid','submit_consent_rejected','submit_route_unavailable','submit_stopped','submit_busy','submit_accepted','submit_unconfirmed','claim_accepted','claim_unconfirmed','authorize_accepted','authorize_denied','result_complete','result_failed','result_unconfirmed')),
 count INTEGER NOT NULL CHECK(count BETWEEN 1 AND 1000000),
 PRIMARY KEY(minute,stage)
);
-- Bounded metadata-only metering of exact accepted chat replies. No prompt,
-- output, session, job, request, connection, user or credential identifier.
CREATE TABLE IF NOT EXISTS hud_hosted_chat_daily_usage (
 day INTEGER NOT NULL CHECK(day>=0),
 provider TEXT NOT NULL CHECK(provider IN ('gemini','groq','openrouter','cloudflare-ai','nvidia','mistral','cohere','sambanova','huggingface','bazaarlink')),
 replies INTEGER NOT NULL CHECK(replies>0),
 input_tokens INTEGER NOT NULL CHECK(input_tokens>0),
 output_tokens INTEGER NOT NULL CHECK(output_tokens>0),
 first_at INTEGER NOT NULL,
 last_at INTEGER NOT NULL CHECK(last_at>=first_at),
 PRIMARY KEY(day,provider)
);
CREATE TABLE IF NOT EXISTS hud_hosted_chat_jobs (
 id TEXT PRIMARY KEY,
 state TEXT NOT NULL CHECK(state IN ('queued','running','complete','failed')),
 model TEXT NOT NULL, request_body TEXT, created_at INTEGER NOT NULL,
 started_at INTEGER, lease_digest TEXT, lease_expires_at INTEGER, authorized_at INTEGER,
 provider TEXT, actual_model TEXT, connection_id TEXT,
 output TEXT, output_sha256 TEXT, tokens_input INTEGER,tokens_output INTEGER,cost_usd REAL,
 request_id TEXT,error TEXT,finished_at INTEGER
);
CREATE INDEX IF NOT EXISTS hud_hosted_chat_queue ON hud_hosted_chat_jobs(state,created_at);
-- Every hosted policy heartbeat checks this recent-start range, including
-- when the browser is closed. Historical receipts must not be scanned.
CREATE INDEX IF NOT EXISTS hud_hosted_chat_started_at ON hud_hosted_chat_jobs(started_at) WHERE started_at IS NOT NULL;
-- Browser-specific secret digest; never a reader key, raw cookie, or prompt.
CREATE TABLE IF NOT EXISTS hud_hosted_chat_access (
 job_id TEXT PRIMARY KEY, session_sha256 TEXT NOT NULL
);

-- A model-selected action remains bound to the original exact chat receipt.
-- No raw prompt, model output, account or secret is copied into this table.
CREATE TABLE IF NOT EXISTS hud_hosted_chat_actions (
 job_id TEXT PRIMARY KEY REFERENCES hud_hosted_chat_jobs(id) ON DELETE CASCADE,
 output_sha256 TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('continue_work','ask_walter','read_workforce','assign_task','repair_hud')),
 state TEXT NOT NULL CHECK(state IN ('pending','running','complete','failed','uncertain')),
 created_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER, result_json TEXT
);
CREATE INDEX IF NOT EXISTS hud_hosted_chat_actions_pending ON hud_hosted_chat_actions(state,created_at);

-- Opt-in interrupted reply mailbox. Only completed, unacknowledged replies
-- may survive the former ten-minute window, for a hard maximum of one day.
-- No prompts or additional output copies; access stays on the original job.
CREATE TABLE IF NOT EXISTS hud_hosted_chat_mailboxes (
 job_id TEXT PRIMARY KEY REFERENCES hud_hosted_chat_jobs(id) ON DELETE CASCADE,
 delivered_at INTEGER
);

-- Explicit Smart routing consent for one alternative only, selected from
-- the currently verified free catalog before the original request is sent.
-- The second job ID is reserved but does not exist until a definitive 429.
CREATE TABLE IF NOT EXISTS hud_hosted_chat_alternates (
 parent_job_id TEXT PRIMARY KEY REFERENCES hud_hosted_chat_jobs(id) ON DELETE CASCADE,
 child_job_id TEXT NOT NULL UNIQUE,
 alternate_model TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hud_hosted_chat_holds (
 connection_id TEXT PRIMARY KEY,route TEXT NOT NULL,provider TEXT NOT NULL,cooldown_until INTEGER NOT NULL
);

-- Private owner document links. No document bytes/name copied to projects.
CREATE TABLE IF NOT EXISTS hud_project_document_links (
 project_id TEXT NOT NULL,
 document_id TEXT NOT NULL,
 sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 linked_at INTEGER NOT NULL,
 PRIMARY KEY(project_id,document_id)
);

-- Merge into the existing private Cloudflare D1 schema before enabling artwork.
-- Concept originals remain in the existing hud_concept_images library.
-- This companion table identifies provenance, reserves attempts, and keeps
-- independent vision decisions. It contains neither credentials nor raw prompts
-- from a user, and never confers publication or GitHub write authority.
CREATE TABLE IF NOT EXISTS hud_artwork_runs (
 concept_id TEXT PRIMARY KEY REFERENCES hud_concept_images(id),
 slot INTEGER NOT NULL UNIQUE,
 utc_day INTEGER NOT NULL,
 recipe TEXT NOT NULL,
 source_blob TEXT NOT NULL CHECK(length(source_blob)=40),
 reference_sha256 TEXT NOT NULL CHECK(length(reference_sha256)=64),
 generator TEXT NOT NULL,
 generation_reserved INTEGER NOT NULL CHECK(generation_reserved=130),
 review_model TEXT NOT NULL,
 review_reserved INTEGER NOT NULL DEFAULT 0 CHECK(review_reserved IN (0,120)),
 review_started_at INTEGER,
 review_finished_at INTEGER,
 review_state TEXT NOT NULL DEFAULT 'pending'
   CHECK(review_state IN ('pending','running','shortlisted','rejected','unconfirmed')),
 image_sha256 TEXT,
 review_sha256 TEXT,
 score INTEGER CHECK(score BETWEEN 0 AND 100),
 recommendation TEXT,
 reason TEXT,
 image_mime TEXT CHECK(image_mime IN ('image/jpeg','image/png'))
);
CREATE INDEX IF NOT EXISTS hud_artwork_generation_day ON hud_artwork_runs(utc_day,slot);
CREATE INDEX IF NOT EXISTS hud_artwork_review_queue ON hud_artwork_runs(review_state,review_started_at,slot);

-- Immutable per-attempt review reservations and response evidence. A second
-- attempt is permitted only after a definitive format failure, never an
-- interrupted/unknown provider call. Raw vision answers remain private.
CREATE TABLE IF NOT EXISTS hud_artwork_review_attempts (
 concept_id TEXT NOT NULL REFERENCES hud_artwork_runs(concept_id),
 attempt_no INTEGER NOT NULL CHECK(attempt_no IN (1,2)),
 started_at INTEGER NOT NULL,finished_at INTEGER,reserved INTEGER NOT NULL CHECK(reserved=120),
 state TEXT NOT NULL CHECK(state IN ('running','shortlisted','rejected','format_unconfirmed','unknown','preflight_failed')),
 response_sha256 TEXT,response_text TEXT,
 PRIMARY KEY(concept_id,attempt_no)
);
CREATE INDEX IF NOT EXISTS hud_artwork_review_attempt_day ON hud_artwork_review_attempts(started_at);
-- Exact engine bound to the immutable review attempt at claim time.
CREATE TABLE IF NOT EXISTS hud_artwork_review_engines (
 concept_id TEXT NOT NULL,attempt_no INTEGER NOT NULL,
 review_model TEXT NOT NULL CHECK(review_model IN ('@cf/moondream/moondream3.1-9B-A2B','@cf/google/gemma-4-26b-a4b-it')),
 PRIMARY KEY(concept_id,attempt_no),
 FOREIGN KEY(concept_id,attempt_no) REFERENCES hud_artwork_review_attempts(concept_id,attempt_no)
);


-- Supplemental typed reviewer identity; keep the legacy engine table and
-- receipts intact. The trigger prevents an older rollback from backfilling a
-- decision attempt as Moondream. No existing table or record is replaced.
CREATE TABLE IF NOT EXISTS hud_artwork_review_decision_engines (
 concept_id TEXT NOT NULL,attempt_no INTEGER NOT NULL,
 review_model TEXT NOT NULL CHECK(review_model='@cf/cloudflare/clef-2'),
 PRIMARY KEY(concept_id,attempt_no),
 FOREIGN KEY(concept_id,attempt_no) REFERENCES hud_artwork_review_attempts(concept_id,attempt_no)
);
CREATE TRIGGER IF NOT EXISTS hud_artwork_legacy_engine_no_decision
 BEFORE INSERT ON hud_artwork_review_engines
 WHEN EXISTS(SELECT 1 FROM hud_artwork_review_decision_engines d WHERE d.concept_id=NEW.concept_id AND d.attempt_no=NEW.attempt_no)
 BEGIN SELECT RAISE(IGNORE); END;
CREATE VIEW IF NOT EXISTS hud_artwork_review_engine_read AS
 SELECT concept_id,attempt_no,review_model FROM hud_artwork_review_engines
 UNION ALL SELECT concept_id,attempt_no,review_model FROM hud_artwork_review_decision_engines;

-- Fixed shape-only diagnosis from a completed provider response. No raw
-- envelope, model text, arbitrary error code or account detail is recorded.
CREATE TABLE IF NOT EXISTS hud_artwork_review_envelopes (
 concept_id TEXT NOT NULL,attempt_no INTEGER NOT NULL,
 diagnosis TEXT NOT NULL CHECK(diagnosis IN ('provider_failure','model_unconfirmed','choices_unconfirmed','finish_unconfirmed','tool_call_unconfirmed','usage_unconfirmed','content_missing','content_invalid','content_conflict','content_received')),
 PRIMARY KEY(concept_id,attempt_no),
 FOREIGN KEY(concept_id,attempt_no) REFERENCES hud_artwork_review_attempts(concept_id,attempt_no)
);

-- A format-only recovery reuses the exact completed vision response. Preserve
-- the original attempt and reservation unchanged and record its source hash.
CREATE TABLE IF NOT EXISTS hud_artwork_review_recoveries (
 concept_id TEXT PRIMARY KEY REFERENCES hud_artwork_runs(concept_id),
 attempt_no INTEGER NOT NULL CHECK(attempt_no IN (1,2)),
 response_sha256 TEXT NOT NULL CHECK(length(response_sha256)=64),
 image_sha256 TEXT NOT NULL CHECK(length(image_sha256)=64),
 review_sha256 TEXT NOT NULL CHECK(length(review_sha256)=64),
 recovered_at INTEGER NOT NULL,
 FOREIGN KEY(concept_id,attempt_no) REFERENCES hud_artwork_review_attempts(concept_id,attempt_no)
);

-- A rejected reviewed concept may guide the next generation via a fixed
-- remediation category. Never feed free-form model/image instructions back.
CREATE TABLE IF NOT EXISTS hud_artwork_feedback (
 concept_id TEXT PRIMARY KEY REFERENCES hud_artwork_runs(concept_id),
 prior_concept_id TEXT NOT NULL REFERENCES hud_artwork_runs(concept_id),
 prior_review_sha256 TEXT NOT NULL CHECK(length(prior_review_sha256)=64),
 category TEXT NOT NULL CHECK(category IN ('logo_fidelity','unwanted_text','composition','contrast','sharpness')),
 recorded_at INTEGER NOT NULL
);



-- Explicit normal-HUD-key Cloudflare image requests share the existing
-- scheduled artwork account, reservation, STOP and private image library.
CREATE TABLE IF NOT EXISTS hud_artwork_manual_requests (
 id TEXT PRIMARY KEY, prompt TEXT NOT NULL,aspect TEXT NOT NULL CHECK(aspect IN ('square','landscape','portrait')),
 created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,series_approved_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('waiting','claimed','cancelled','expired'))
);
CREATE INDEX IF NOT EXISTS hud_artwork_manual_wait ON hud_artwork_manual_requests(state,created_at);
-- Explicit public-safe normalized reference: transient pixels, immutable digest.
CREATE TABLE IF NOT EXISTS hud_artwork_manual_references (
 id TEXT PRIMARY KEY,sha256 TEXT NOT NULL,width INTEGER NOT NULL,height INTEGER NOT NULL,
 bytes INTEGER NOT NULL,content BLOB,extra_reserved INTEGER NOT NULL DEFAULT 0 CHECK(extra_reserved IN (0,32))
);

-- Bounded explicit continuation requests wake the same autonomous source
-- scanner. No separate worker, prompt or inference authorization.
CREATE TABLE IF NOT EXISTS hud_autonomous_scan_requests (
 id INTEGER PRIMARY KEY CHECK(id=1),observed_at INTEGER NOT NULL
);

-- Cached fixed public-reference receipts for explicitly scoped research.
-- Separate from existing company-home and link inspection receipts.
CREATE TABLE IF NOT EXISTS hud_public_research_receipts(
 id TEXT PRIMARY KEY,
 topic TEXT NOT NULL CHECK(topic IN ('local-seo','web-performance')),
 started_at INTEGER NOT NULL,
 finished_at INTEGER,
 report TEXT
);

-- Private ledger for fixed public GitHub terminal recipes. No prompts,
-- arbitrary commands, new credentials, project content or inference budget.
CREATE TABLE IF NOT EXISTS hud_public_terminal_tasks (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 operation TEXT NOT NULL CHECK(operation IN ('website_starter_kit','brand_asset_kit')),
 state TEXT NOT NULL CHECK(state IN ('dispatching','submitted','running','uncertain','complete','failed')),
 created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
 run_id INTEGER,commit_sha TEXT,artifact_id INTEGER,artifact_bytes INTEGER,artifact_digest TEXT,artifact_expires_at INTEGER,error_code TEXT
);
CREATE INDEX IF NOT EXISTS hud_public_terminal_operation ON hud_public_terminal_tasks(operation,created_at);

-- Forward-only terminal schema upgrade: the previous table remains intact
-- as legacy evidence. All current operations use one authoritative table.
-- Seed prior rows once, and mirror late writes from a previous live isolate
-- until the protected rollout finishes. No old rows or artifacts are deleted.
CREATE TABLE IF NOT EXISTS hud_public_terminal_tasks_current (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 operation TEXT NOT NULL CHECK(operation IN ('website_starter_kit','brand_asset_kit','brand_motion_clip')),
 state TEXT NOT NULL CHECK(state IN ('dispatching','submitted','running','uncertain','complete','failed')),
 created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
 run_id INTEGER,commit_sha TEXT,artifact_id INTEGER,artifact_bytes INTEGER,artifact_digest TEXT,artifact_expires_at INTEGER,error_code TEXT
);
CREATE INDEX IF NOT EXISTS hud_public_terminal_current_operation ON hud_public_terminal_tasks_current(operation,created_at);
INSERT OR IGNORE INTO hud_public_terminal_tasks_current(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at,error_code) SELECT id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at,error_code FROM hud_public_terminal_tasks;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_legacy_insert_guard BEFORE INSERT ON hud_public_terminal_tasks
 WHEN EXISTS(SELECT 1 FROM hud_public_terminal_tasks_current WHERE id=NEW.id OR (operation=NEW.operation AND created_at>=NEW.created_at-86400000) OR (state IN ('dispatching','submitted','running','uncertain') AND created_at>=NEW.created_at-86400000))
 OR (SELECT COUNT(*) FROM hud_public_terminal_tasks_current WHERE created_at>=NEW.created_at-86400000)>=2
 BEGIN SELECT RAISE(ABORT,'terminal_current_lane_active'); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_legacy_insert AFTER INSERT ON hud_public_terminal_tasks
 BEGIN INSERT OR IGNORE INTO hud_public_terminal_tasks_current(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at,error_code) VALUES(NEW.id,NEW.operation,NEW.state,NEW.created_at,NEW.updated_at,NEW.run_id,NEW.commit_sha,NEW.artifact_id,NEW.artifact_bytes,NEW.artifact_digest,NEW.artifact_expires_at,NEW.error_code); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_legacy_update AFTER UPDATE ON hud_public_terminal_tasks
 BEGIN INSERT INTO hud_public_terminal_tasks_current(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at,error_code) VALUES(NEW.id,NEW.operation,NEW.state,NEW.created_at,NEW.updated_at,NEW.run_id,NEW.commit_sha,NEW.artifact_id,NEW.artifact_bytes,NEW.artifact_digest,NEW.artifact_expires_at,NEW.error_code)
 ON CONFLICT(id) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at,run_id=excluded.run_id,commit_sha=excluded.commit_sha,artifact_id=excluded.artifact_id,artifact_bytes=excluded.artifact_bytes,artifact_digest=excluded.artifact_digest,artifact_expires_at=excluded.artifact_expires_at,error_code=excluded.error_code WHERE hud_public_terminal_tasks_current.operation=excluded.operation AND hud_public_terminal_tasks_current.updated_at<=excluded.updated_at; END;

-- Bounded private preservation of exact completed terminal ZIP bytes.
CREATE TABLE IF NOT EXISTS hud_public_terminal_archives (
 task_id TEXT PRIMARY KEY REFERENCES hud_public_terminal_tasks_current(id),
 artifact_id INTEGER NOT NULL,sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 22 AND 131072),
 attempts INTEGER NOT NULL CHECK(attempts BETWEEN 0 AND 3),next_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','saved')),saved_at INTEGER,content_b64 TEXT,
 CHECK((state='pending' AND saved_at IS NULL AND content_b64 IS NULL) OR (state='saved' AND saved_at IS NOT NULL AND content_b64 IS NOT NULL))
);

-- Non-sensitive failure transition for bounded private archive reconciliation.
CREATE TABLE IF NOT EXISTS hud_public_terminal_archive_diagnostics (
 task_id TEXT PRIMARY KEY REFERENCES hud_public_terminal_tasks_current(id),
 stage TEXT NOT NULL CHECK(stage IN ('app_token','github_redirect','storage_location','storage_fetch','archive_length','archive_bytes','archive_digest','private_write','saved')),
 observed_at INTEGER NOT NULL
);

-- Actual archive scan transition, separate from provider usage and model jobs.
CREATE TABLE IF NOT EXISTS hud_public_terminal_archive_scan (
 id INTEGER PRIMARY KEY CHECK(id=1),observed_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('scanning','no_candidate','reservation_blocked','attempted','saved','failed_before_reservation'))
);

-- Registered deployed portable worker capability, not inference proof. Existing
-- canonical jobs/usage/source rows hold all actual native-tool receipts.
CREATE TABLE IF NOT EXISTS hud_hosted_native_tool_contact (
 id INTEGER PRIMARY KEY CHECK(id=1), observed_at INTEGER NOT NULL CHECK(observed_at>0)
);

-- Append-only v3 terminal lane. Retain all prior task/archive/diagnostic
-- tables and durable bytes. New application code must use v3 only. Late
-- previous-isolate inserts are guarded/mirrored; old state cannot replace
-- an already terminal v3 result or a saved exact archive.
CREATE TABLE IF NOT EXISTS hud_public_terminal_tasks_v3 (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 operation TEXT NOT NULL CHECK(operation IN ('website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit')),
 state TEXT NOT NULL CHECK(state IN ('dispatching','submitted','running','uncertain','complete','failed')),
 created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
 run_id INTEGER,commit_sha TEXT,artifact_id INTEGER,artifact_bytes INTEGER,artifact_digest TEXT,artifact_expires_at INTEGER,error_code TEXT
);
CREATE INDEX IF NOT EXISTS hud_public_terminal_v3_operation ON hud_public_terminal_tasks_v3(operation,created_at);
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_current_v3_guard BEFORE INSERT ON hud_public_terminal_tasks_current
 WHEN NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_current WHERE id=NEW.id)
 AND (EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v3 WHERE id=NEW.id OR (operation=NEW.operation AND created_at>=NEW.created_at-86400000) OR (state IN ('dispatching','submitted','running','uncertain') AND created_at>=NEW.created_at-86400000))
 OR (SELECT COUNT(*) FROM hud_public_terminal_tasks_v3 WHERE created_at>=NEW.created_at-86400000)>=2)
 BEGIN SELECT RAISE(ABORT,'terminal_v3_lane_active'); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_current_v3_insert AFTER INSERT ON hud_public_terminal_tasks_current
 BEGIN INSERT OR IGNORE INTO hud_public_terminal_tasks_v3(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at,error_code) VALUES(NEW.id,NEW.operation,NEW.state,NEW.created_at,NEW.updated_at,NEW.run_id,NEW.commit_sha,NEW.artifact_id,NEW.artifact_bytes,NEW.artifact_digest,NEW.artifact_expires_at,NEW.error_code); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_current_v3_update AFTER UPDATE ON hud_public_terminal_tasks_current
 BEGIN INSERT INTO hud_public_terminal_tasks_v3(id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at,error_code) VALUES(NEW.id,NEW.operation,NEW.state,NEW.created_at,NEW.updated_at,NEW.run_id,NEW.commit_sha,NEW.artifact_id,NEW.artifact_bytes,NEW.artifact_digest,NEW.artifact_expires_at,NEW.error_code)
 ON CONFLICT(id) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at,run_id=excluded.run_id,commit_sha=excluded.commit_sha,artifact_id=excluded.artifact_id,artifact_bytes=excluded.artifact_bytes,artifact_digest=excluded.artifact_digest,artifact_expires_at=excluded.artifact_expires_at,error_code=excluded.error_code
 WHERE hud_public_terminal_tasks_v3.operation=excluded.operation AND hud_public_terminal_tasks_v3.updated_at<=excluded.updated_at AND hud_public_terminal_tasks_v3.state NOT IN ('complete','failed'); END;

INSERT OR IGNORE INTO hud_public_terminal_tasks_v3 SELECT id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at,error_code FROM hud_public_terminal_tasks_current;

-- Old archive FK points at the old operation-restricted table, so it cannot
-- safely hold the new recipe. Preserve byte-for-byte old content in v3 and
-- leave the source rows untouched; retain the same 128-row/128KiB limits.
CREATE TABLE IF NOT EXISTS hud_public_terminal_archives_v3 (
 task_id TEXT PRIMARY KEY REFERENCES hud_public_terminal_tasks_v3(id),
 artifact_id INTEGER NOT NULL,sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 22 AND 131072),
 attempts INTEGER NOT NULL CHECK(attempts BETWEEN 0 AND 3),next_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','saved')),saved_at INTEGER,content_b64 TEXT,
 CHECK((state='pending' AND saved_at IS NULL AND content_b64 IS NULL) OR (state='saved' AND saved_at IS NOT NULL AND content_b64 IS NOT NULL))
);
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_v3_guard BEFORE INSERT ON hud_public_terminal_archives
 WHEN NOT EXISTS(SELECT 1 FROM hud_public_terminal_archives WHERE task_id=NEW.task_id)
 AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_archives_v3 WHERE task_id=NEW.task_id)
 AND (SELECT COUNT(*) FROM hud_public_terminal_archives_v3)>=128
 BEGIN SELECT RAISE(ABORT,'terminal_v3_archive_cap'); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_v3_insert AFTER INSERT ON hud_public_terminal_archives
 BEGIN INSERT OR IGNORE INTO hud_public_terminal_archives_v3(task_id,artifact_id,sha256,bytes,attempts,next_at,state,saved_at,content_b64) VALUES(NEW.task_id,NEW.artifact_id,NEW.sha256,NEW.bytes,NEW.attempts,NEW.next_at,NEW.state,NEW.saved_at,NEW.content_b64); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_v3_update AFTER UPDATE ON hud_public_terminal_archives
 BEGIN INSERT INTO hud_public_terminal_archives_v3(task_id,artifact_id,sha256,bytes,attempts,next_at,state,saved_at,content_b64) VALUES(NEW.task_id,NEW.artifact_id,NEW.sha256,NEW.bytes,NEW.attempts,NEW.next_at,NEW.state,NEW.saved_at,NEW.content_b64)
 ON CONFLICT(task_id) DO UPDATE SET attempts=MAX(hud_public_terminal_archives_v3.attempts,excluded.attempts),next_at=MAX(hud_public_terminal_archives_v3.next_at,excluded.next_at),state=excluded.state,saved_at=excluded.saved_at,content_b64=excluded.content_b64
 WHERE hud_public_terminal_archives_v3.state='pending' AND hud_public_terminal_archives_v3.artifact_id=excluded.artifact_id AND hud_public_terminal_archives_v3.sha256=excluded.sha256 AND hud_public_terminal_archives_v3.bytes=excluded.bytes AND (excluded.state='saved' OR hud_public_terminal_archives_v3.attempts<=excluded.attempts); END;

INSERT OR IGNORE INTO hud_public_terminal_archives_v3 SELECT task_id,artifact_id,sha256,bytes,attempts,next_at,state,saved_at,content_b64 FROM hud_public_terminal_archives;

-- Explicit reusable terminal artifact associations. Private bytes stay in the
-- original immutable archive ledger; no cross-project copies or model calls.
CREATE TABLE IF NOT EXISTS hud_project_terminal_links (
 project_id TEXT NOT NULL,
 task_id TEXT NOT NULL REFERENCES hud_public_terminal_tasks_v3(id),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 project_revision INTEGER NOT NULL CHECK(project_revision>0),
 linked_at INTEGER NOT NULL CHECK(linked_at>0),
 PRIMARY KEY(project_id,task_id)
);
CREATE TABLE IF NOT EXISTS hud_public_terminal_archive_diagnostics_v3 (
 task_id TEXT PRIMARY KEY REFERENCES hud_public_terminal_tasks_v3(id),
 stage TEXT NOT NULL CHECK(stage IN ('app_token','github_redirect','storage_location','storage_fetch','archive_length','archive_bytes','archive_digest','private_write','saved')),
 observed_at INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_diag_v3_insert AFTER INSERT ON hud_public_terminal_archive_diagnostics
 BEGIN INSERT INTO hud_public_terminal_archive_diagnostics_v3(task_id,stage,observed_at) VALUES(NEW.task_id,NEW.stage,NEW.observed_at)
 ON CONFLICT(task_id) DO UPDATE SET stage=excluded.stage,observed_at=excluded.observed_at WHERE hud_public_terminal_archive_diagnostics_v3.observed_at<=excluded.observed_at; END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_diag_v3_update AFTER UPDATE ON hud_public_terminal_archive_diagnostics
 BEGIN INSERT INTO hud_public_terminal_archive_diagnostics_v3(task_id,stage,observed_at) VALUES(NEW.task_id,NEW.stage,NEW.observed_at)
 ON CONFLICT(task_id) DO UPDATE SET stage=excluded.stage,observed_at=excluded.observed_at WHERE hud_public_terminal_archive_diagnostics_v3.observed_at<=excluded.observed_at; END;

INSERT OR IGNORE INTO hud_public_terminal_archive_diagnostics_v3 SELECT task_id,stage,observed_at FROM hud_public_terminal_archive_diagnostics;

-- A late old isolate must not claim an archive retry already reserved by v3.
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_v3_retry_guard BEFORE UPDATE ON hud_public_terminal_archives
 WHEN NEW.attempts>OLD.attempts AND EXISTS(SELECT 1 FROM hud_public_terminal_archives_v3 a WHERE a.task_id=OLD.task_id
 AND (a.state<>'pending' OR a.attempts<>OLD.attempts OR a.next_at<>OLD.next_at))
 BEGIN SELECT RAISE(ABORT,'terminal_v3_archive_retry_reserved'); END;

-- Native source continuation lease; existing scheduled recovery handles lost completion wakes.
CREATE TABLE IF NOT EXISTS hud_native_tool_read_lease (
 id INTEGER PRIMARY KEY CHECK(id=1),lease_token TEXT NOT NULL CHECK(length(lease_token)=36),
 expires_at INTEGER NOT NULL CHECK(expires_at>0)
);

-- Separate, versioned native direct source stage; original receipt is immutable.
CREATE TABLE IF NOT EXISTS hud_native_direct_source_contact (id INTEGER PRIMARY KEY CHECK(id=1), observed_at INTEGER NOT NULL CHECK(observed_at>0));
CREATE TABLE IF NOT EXISTS hud_native_direct_source_stages (
 stage_job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id), request_id TEXT NOT NULL REFERENCES hud_direct_source_requests(id),
 attempt INTEGER NOT NULL CHECK(attempt IN (0,1)), continuation_job_id TEXT UNIQUE REFERENCES hud_cloud_workforce_jobs(id),
 UNIQUE(request_id,attempt)
);

-- One explicit employee-native terminal request, bound to one immutable job
-- and one preallocated public recipe ID. No private prompt enters GitHub.
CREATE TABLE IF NOT EXISTS hud_native_terminal_contact(id INTEGER PRIMARY KEY CHECK(id=1),observed_at INTEGER NOT NULL CHECK(observed_at>0));
CREATE TABLE IF NOT EXISTS hud_native_terminal_requests(
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 job_id TEXT NOT NULL UNIQUE REFERENCES hud_cloud_workforce_jobs(id),
 operation TEXT NOT NULL CHECK(operation IN ('website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit')),
 employee TEXT NOT NULL CHECK(employee IN ('Mike','Gus','Hank','Saul','Walter')),
 created_at INTEGER NOT NULL,series_approved_at INTEGER NOT NULL,expires_at INTEGER NOT NULL
);

-- Native Python is a separate bounded artifact stage, never another model
-- turn. Original hosted usage and model code-call receipt remain immutable.
CREATE TABLE IF NOT EXISTS hud_native_python_contact (id INTEGER PRIMARY KEY CHECK(id=1),observed_at INTEGER NOT NULL CHECK(observed_at>0));
CREATE TABLE IF NOT EXISTS hud_native_python_requests (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 job_id TEXT NOT NULL UNIQUE REFERENCES hud_cloud_workforce_jobs(id),
 artifact_type TEXT NOT NULL CHECK(artifact_type IN ('csv','html','svg')),
 employee TEXT NOT NULL CHECK(employee IN ('Mike','Gus','Hank','Saul','Walter','Jane','Jesse','Gale')),
 created_at INTEGER NOT NULL,series_approved_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,
 project_id TEXT,project_revision INTEGER,
 CHECK((project_id IS NULL AND project_revision IS NULL) OR (project_id IS NOT NULL AND project_revision IS NOT NULL))
);

-- Exact request-scoped native claim failure, no raw D1 error text or code.
CREATE TABLE IF NOT EXISTS hud_native_python_claim_diagnostics (
 id TEXT PRIMARY KEY REFERENCES hud_native_python_requests(id),
 stage TEXT NOT NULL CHECK(stage IN ('candidate','lease_write','lease_confirmation')),
 code TEXT NOT NULL CHECK(code IN ('constraint_rejected','schema_unavailable','binding_mismatch','query_complexity','database_busy','sql_rejected','database_error','timeout','response_unconfirmed')),
 observed_at INTEGER NOT NULL CHECK(observed_at>0)
);
CREATE TABLE IF NOT EXISTS hud_native_python_attempts (
 id TEXT PRIMARY KEY REFERENCES hud_native_python_requests(id),
 code_sha256 TEXT NOT NULL CHECK(length(code_sha256)=64),
 lease_sha256 TEXT NOT NULL CHECK(length(lease_sha256)=64),
 image TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('running','complete','failed','uncertain')),
 authorized_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,finished_at INTEGER,
 bytes INTEGER CHECK(bytes BETWEEN 1 AND 22000),artifact_sha256 TEXT,content_b64 TEXT,error_code TEXT,
 CHECK((state='complete' AND bytes IS NOT NULL AND length(artifact_sha256)=64 AND content_b64 IS NOT NULL) OR (state<>'complete' AND bytes IS NULL AND artifact_sha256 IS NULL AND content_b64 IS NULL))
);

-- One narrowly deterministic repair of a definitively rejected source.
-- The original attempt and native model receipt are never updated/replayed.
CREATE TABLE IF NOT EXISTS hud_native_python_corrections (
 id TEXT PRIMARY KEY REFERENCES hud_native_python_attempts(id),
 runner_id TEXT NOT NULL UNIQUE CHECK(length(runner_id)=32 AND runner_id NOT GLOB '*[^a-f0-9]*' AND runner_id<>id),
 prior_code_sha256 TEXT NOT NULL CHECK(length(prior_code_sha256)=64),
 code_sha256 TEXT NOT NULL CHECK(length(code_sha256)=64 AND code_sha256<>prior_code_sha256),
 lease_sha256 TEXT NOT NULL CHECK(length(lease_sha256)=64),
 image TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('running','complete','failed','uncertain')),
 authorized_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,finished_at INTEGER,
 bytes INTEGER CHECK(bytes BETWEEN 1 AND 22000),artifact_sha256 TEXT,content_b64 TEXT,error_code TEXT,
 CHECK((state='complete' AND bytes IS NOT NULL AND length(artifact_sha256)=64 AND content_b64 IS NOT NULL) OR (state<>'complete' AND bytes IS NULL AND artifact_sha256 IS NULL AND content_b64 IS NULL))
);
-- One distinct deterministic static hatch recovery after an exact failed
-- SVG attempt. Preserve both original and any previous correction receipt;
-- never replay provider inference or a lost/uncertain execution lease.
CREATE TABLE IF NOT EXISTS hud_native_python_hatch_repairs (
 id TEXT PRIMARY KEY REFERENCES hud_native_python_attempts(id),
 runner_id TEXT NOT NULL UNIQUE CHECK(length(runner_id)=32 AND runner_id NOT GLOB '*[^a-f0-9]*' AND runner_id<>id),
 prior_code_sha256 TEXT NOT NULL CHECK(length(prior_code_sha256)=64),
 prior_attempt_code_sha256 TEXT NOT NULL CHECK(length(prior_attempt_code_sha256)=64),
 code_sha256 TEXT NOT NULL CHECK(length(code_sha256)=64 AND code_sha256<>prior_code_sha256 AND code_sha256<>prior_attempt_code_sha256),
 lease_sha256 TEXT NOT NULL CHECK(length(lease_sha256)=64), image TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('running','complete','failed','uncertain')),
 authorized_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, finished_at INTEGER,
 bytes INTEGER CHECK(bytes BETWEEN 1 AND 22000), artifact_sha256 TEXT, content_b64 TEXT, error_code TEXT,
 CHECK((state='complete' AND bytes IS NOT NULL AND length(artifact_sha256)=64 AND content_b64 IS NOT NULL) OR (state<>'complete' AND bytes IS NULL AND artifact_sha256 IS NULL AND content_b64 IS NULL))
);
CREATE TRIGGER IF NOT EXISTS hud_native_hatch_completed_immutable BEFORE UPDATE ON hud_native_python_hatch_repairs WHEN OLD.state<>'running' BEGIN SELECT RAISE(ABORT,'native_hatch_receipt_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_native_hatch_receipt_retain BEFORE DELETE ON hud_native_python_hatch_repairs BEGIN SELECT RAISE(ABORT,'native_hatch_receipt_immutable'); END;
DROP VIEW IF EXISTS hud_native_python_effective_attempts;
CREATE VIEW IF NOT EXISTS hud_native_python_effective_attempts AS
 SELECT a.id,a.id AS runner_id,0 AS corrected,NULL AS prior_code_sha256,a.code_sha256,a.lease_sha256,a.image,a.state,a.authorized_at,a.expires_at,a.finished_at,a.bytes,a.artifact_sha256,a.content_b64,a.error_code
 FROM hud_native_python_attempts a WHERE NOT EXISTS(SELECT 1 FROM hud_native_python_corrections c WHERE c.id=a.id)
 AND NOT EXISTS(SELECT 1 FROM hud_native_python_hatch_repairs h WHERE h.id=a.id)
 UNION ALL SELECT c.id,c.runner_id,1,c.prior_code_sha256,c.code_sha256,c.lease_sha256,c.image,c.state,c.authorized_at,c.expires_at,c.finished_at,c.bytes,c.artifact_sha256,c.content_b64,c.error_code FROM hud_native_python_corrections c
 WHERE NOT EXISTS(SELECT 1 FROM hud_native_python_hatch_repairs h WHERE h.id=c.id)
 UNION ALL SELECT h.id,h.runner_id,2,h.prior_code_sha256,h.code_sha256,h.lease_sha256,h.image,h.state,h.authorized_at,h.expires_at,h.finished_at,h.bytes,h.artifact_sha256,h.content_b64,h.error_code FROM hud_native_python_hatch_repairs h;

-- Repair capability is independently attested by the live restricted broker.
CREATE TABLE IF NOT EXISTS hud_native_python_correction_contact(id INTEGER PRIMARY KEY CHECK(id=1),observed_at INTEGER NOT NULL CHECK(observed_at>0));

-- Existing queue authorization receipt, not a second queue or scheduler.
CREATE TABLE IF NOT EXISTS hud_project_objective_assignments (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 project_id TEXT NOT NULL,
 project_revision INTEGER NOT NULL CHECK(project_revision>0),
 series_approved_at INTEGER NOT NULL,
 objective TEXT NOT NULL CHECK(objective IN ('deliver-promised-work','win-qualified-clients','reduce-repeat-work','develop-content-engine')),
 task_id TEXT NOT NULL,
 task_revision TEXT NOT NULL,
 source_commit TEXT NOT NULL CHECK(length(source_commit)=40),
 canonical_job_id TEXT NOT NULL,
 validated_release_sha TEXT NOT NULL CHECK(length(validated_release_sha)=40),
 queued_at INTEGER NOT NULL,
 UNIQUE(task_id,task_revision),
 FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);
-- One real continuation per independently accepted exact artifact and
-- current project revision. An accepted descendant may seed a distinct
-- successor only with verified canonical lineage. The objective job owns
-- execution; the anchor reservation remains immutable.
CREATE TABLE IF NOT EXISTS hud_walter_continuations (
 job_id TEXT PRIMARY KEY REFERENCES hud_project_objective_assignments(job_id),
 project_id TEXT NOT NULL,
 project_revision INTEGER NOT NULL CHECK(project_revision>0),
 series_approved_at INTEGER NOT NULL,
 anchor_job_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),
 artifact_sha256 TEXT NOT NULL CHECK(length(artifact_sha256)=64),
 reviewer_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),
 review_sha256 TEXT NOT NULL CHECK(length(review_sha256)=64),
 memory_refs TEXT NOT NULL CHECK(json_valid(memory_refs)),
 memory_checked_at INTEGER NOT NULL,
 queued_at INTEGER NOT NULL,
 UNIQUE(project_id,project_revision,anchor_job_id,artifact_sha256),
 FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);
-- Independently reviewed visual evidence seeds distinct original studies
-- for the active creative collateral goal. Immutable source/decision proof.
CREATE TABLE IF NOT EXISTS hud_project_visual_studies (
 job_id TEXT PRIMARY KEY REFERENCES hud_project_objective_assignments(job_id),
 project_id TEXT NOT NULL,
 project_revision INTEGER NOT NULL CHECK(project_revision>0),
 series_approved_at INTEGER NOT NULL,
 source_job_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),
 source_sha256 TEXT NOT NULL CHECK(length(source_sha256)=64),
 reviewer_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),
 review_sha256 TEXT NOT NULL CHECK(length(review_sha256)=64),
 verdict TEXT NOT NULL CHECK(verdict IN ('walter_accepted','walter_escalated')),
 design_key TEXT NOT NULL CHECK(length(design_key) BETWEEN 3 AND 180),
 queued_at INTEGER NOT NULL,
 UNIQUE(project_id,project_revision,source_job_id,source_sha256),
 UNIQUE(project_id,project_revision,design_key),
 FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);
CREATE TABLE IF NOT EXISTS hud_project_objective_clock (
 id INTEGER PRIMARY KEY CHECK(id=1),
 observed_at INTEGER NOT NULL,
 result_state TEXT NOT NULL,
 source_commit TEXT,
 series_approved_at INTEGER
);

-- Delegated internal supervisor decisions: exact parent/reviewer receipts.
-- Human review and publication approvals are never impersonated.
CREATE TABLE IF NOT EXISTS hud_supervisor_reviews (
 reviewer_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 parent_job_id TEXT NOT NULL UNIQUE REFERENCES hud_cloud_workforce_jobs(id),
 parent_output_sha256 TEXT NOT NULL,
 artifact_sha256 TEXT,
 parent_provider TEXT NOT NULL,
 project_id TEXT NOT NULL,
 project_revision INTEGER NOT NULL,
 series_approved_at INTEGER NOT NULL,
 queued_at INTEGER NOT NULL,
 FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);
CREATE TABLE IF NOT EXISTS hud_supervisor_corrections (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 reviewer_id TEXT NOT NULL UNIQUE REFERENCES hud_supervisor_reviews(reviewer_id),
 review_sha256 TEXT NOT NULL,
 project_id TEXT NOT NULL,
 project_revision INTEGER NOT NULL,
 series_approved_at INTEGER NOT NULL,
 queued_at INTEGER NOT NULL,
 FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);

-- A deterministic artifact check can overrule a model's acceptance without
-- rewriting that model receipt or impersonating an owner.
CREATE TABLE IF NOT EXISTS hud_supervisor_quality_findings (
 reviewer_id TEXT PRIMARY KEY REFERENCES hud_supervisor_reviews(reviewer_id),
 artifact_sha256 TEXT NOT NULL,
 rule TEXT NOT NULL CHECK(rule IN ('manifest_unverified_fields','qc_unverified_specs','qc_recorded_decision','template_structure')),
 observed_at INTEGER NOT NULL
);

-- Atomic two-file engineering work. Scope is fixed before inference, source
-- is re-read at the original revision, and one isolated VPS receipt is required.
CREATE TABLE IF NOT EXISTS hud_repo_worktrees (
 job_id TEXT PRIMARY KEY REFERENCES hud_cloud_workforce_jobs(id),
 scope_json TEXT NOT NULL, series_approved_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('planned','running','complete','failed','uncertain')),
 lease_sha256 TEXT, lease_expires_at INTEGER, expected_json TEXT, result_json TEXT,
 CHECK(length(scope_json)<=6000)
);

-- Content-free, session-bound proof of the actual attached image. The raw JPEG is only in the short-lived chat request and removed by completion/expiry.
CREATE TABLE IF NOT EXISTS hud_hosted_chat_vision_receipts (
 job_id TEXT PRIMARY KEY REFERENCES hud_hosted_chat_jobs(id) ON DELETE CASCADE,
 sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 mime_type TEXT NOT NULL CHECK(mime_type='image/jpeg'),
 width INTEGER NOT NULL CHECK(width BETWEEN 1 AND 1280),
 height INTEGER NOT NULL CHECK(height BETWEEN 1 AND 1280),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 196608),
 verified_at INTEGER
);


-- Forward-only terminal lane expansion for the fixed public Blender build.
CREATE TABLE IF NOT EXISTS hud_terminal_v4_migration (id INTEGER PRIMARY KEY CHECK(id=1));
-- Preserve every v3 task, archive, project link and employee receipt. A
-- single authoritative v4 lane admits both old recipes and the new operation.
CREATE TABLE IF NOT EXISTS hud_public_terminal_tasks_v4 (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 operation TEXT NOT NULL CHECK(operation IN ('website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene')),
 state TEXT NOT NULL CHECK(state IN ('dispatching','submitted','running','uncertain','complete','failed')),
 created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,
 run_id INTEGER,commit_sha TEXT,artifact_id INTEGER,artifact_bytes INTEGER,artifact_digest TEXT,artifact_expires_at INTEGER,error_code TEXT
);
CREATE INDEX IF NOT EXISTS hud_public_terminal_v4_operation ON hud_public_terminal_tasks_v4(operation,created_at);
INSERT OR IGNORE INTO hud_public_terminal_tasks_v4 SELECT id,operation,state,created_at,updated_at,run_id,commit_sha,artifact_id,artifact_bytes,artifact_digest,artifact_expires_at,error_code FROM hud_public_terminal_tasks_v3;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_v3_v4_guard BEFORE INSERT ON hud_public_terminal_tasks_v3
 WHEN NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v3 WHERE id=NEW.id)
 AND (EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=NEW.id OR (operation=NEW.operation AND created_at>=NEW.created_at-86400000) OR (state IN ('dispatching','submitted','running','uncertain') AND created_at>=NEW.created_at-86400000))
 OR (SELECT COUNT(*) FROM hud_public_terminal_tasks_v4 WHERE created_at>=NEW.created_at-86400000)>=2)
 BEGIN SELECT RAISE(ABORT,'terminal_v4_lane_active'); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_v3_v4_insert AFTER INSERT ON hud_public_terminal_tasks_v3
 BEGIN INSERT OR IGNORE INTO hud_public_terminal_tasks_v4 VALUES(NEW.id,NEW.operation,NEW.state,NEW.created_at,NEW.updated_at,NEW.run_id,NEW.commit_sha,NEW.artifact_id,NEW.artifact_bytes,NEW.artifact_digest,NEW.artifact_expires_at,NEW.error_code); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_v3_v4_update AFTER UPDATE ON hud_public_terminal_tasks_v3
 BEGIN INSERT INTO hud_public_terminal_tasks_v4 VALUES(NEW.id,NEW.operation,NEW.state,NEW.created_at,NEW.updated_at,NEW.run_id,NEW.commit_sha,NEW.artifact_id,NEW.artifact_bytes,NEW.artifact_digest,NEW.artifact_expires_at,NEW.error_code)
 ON CONFLICT(id) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at,run_id=excluded.run_id,commit_sha=excluded.commit_sha,artifact_id=excluded.artifact_id,artifact_bytes=excluded.artifact_bytes,artifact_digest=excluded.artifact_digest,artifact_expires_at=excluded.artifact_expires_at,error_code=excluded.error_code
 WHERE hud_public_terminal_tasks_v4.operation=excluded.operation AND hud_public_terminal_tasks_v4.updated_at<=excluded.updated_at AND hud_public_terminal_tasks_v4.state NOT IN ('complete','failed'); END;

-- Only the new reviewed Blender recipe may archive up to 2 MiB.
CREATE TABLE IF NOT EXISTS hud_public_terminal_archives_v4 (
 task_id TEXT PRIMARY KEY REFERENCES hud_public_terminal_tasks_v4(id),
 artifact_id INTEGER NOT NULL,sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 22 AND 2097152),
 attempts INTEGER NOT NULL CHECK(attempts BETWEEN 0 AND 3),next_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','saved')),saved_at INTEGER,content_b64 TEXT,
 CHECK((state='pending' AND saved_at IS NULL AND content_b64 IS NULL) OR (state='saved' AND saved_at IS NOT NULL AND content_b64 IS NOT NULL))
);
INSERT OR IGNORE INTO hud_public_terminal_archives_v4 SELECT task_id,artifact_id,sha256,bytes,attempts,next_at,state,saved_at,content_b64 FROM hud_public_terminal_archives_v3;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_v4_guard BEFORE INSERT ON hud_public_terminal_archives_v4
 WHEN NEW.bytes>131072 AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=NEW.task_id AND operation='blender_studio_scene')
 BEGIN SELECT RAISE(ABORT,'terminal_archive_recipe_limit'); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_v4_legacy_guard BEFORE INSERT ON hud_public_terminal_archives_v3
 WHEN NOT EXISTS(SELECT 1 FROM hud_public_terminal_archives_v3 WHERE task_id=NEW.task_id)
 AND NOT EXISTS(SELECT 1 FROM hud_public_terminal_archives_v4 WHERE task_id=NEW.task_id)
 AND (SELECT COUNT(*) FROM hud_public_terminal_archives_v4)>=128
 BEGIN SELECT RAISE(ABORT,'terminal_v4_archive_cap'); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_v4_insert AFTER INSERT ON hud_public_terminal_archives_v3
 BEGIN INSERT OR IGNORE INTO hud_public_terminal_archives_v4 VALUES(NEW.task_id,NEW.artifact_id,NEW.sha256,NEW.bytes,NEW.attempts,NEW.next_at,NEW.state,NEW.saved_at,NEW.content_b64); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_v4_update AFTER UPDATE ON hud_public_terminal_archives_v3
 BEGIN INSERT INTO hud_public_terminal_archives_v4 VALUES(NEW.task_id,NEW.artifact_id,NEW.sha256,NEW.bytes,NEW.attempts,NEW.next_at,NEW.state,NEW.saved_at,NEW.content_b64)
 ON CONFLICT(task_id) DO UPDATE SET attempts=MAX(hud_public_terminal_archives_v4.attempts,excluded.attempts),next_at=MAX(hud_public_terminal_archives_v4.next_at,excluded.next_at),state=excluded.state,saved_at=excluded.saved_at,content_b64=excluded.content_b64
 WHERE hud_public_terminal_archives_v4.state='pending' AND hud_public_terminal_archives_v4.artifact_id=excluded.artifact_id AND hud_public_terminal_archives_v4.sha256=excluded.sha256 AND hud_public_terminal_archives_v4.bytes=excluded.bytes AND (excluded.state='saved' OR hud_public_terminal_archives_v4.attempts<=excluded.attempts); END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_v4_retry_guard BEFORE UPDATE ON hud_public_terminal_archives_v3
 WHEN NEW.attempts>OLD.attempts AND EXISTS(SELECT 1 FROM hud_public_terminal_archives_v4 a WHERE a.task_id=OLD.task_id AND (a.state<>'pending' OR a.attempts<>OLD.attempts OR a.next_at<>OLD.next_at))
 BEGIN SELECT RAISE(ABORT,'terminal_v4_archive_retry_reserved'); END;

CREATE TABLE IF NOT EXISTS hud_public_terminal_archive_diagnostics_v4 (
 task_id TEXT PRIMARY KEY REFERENCES hud_public_terminal_tasks_v4(id),
 stage TEXT NOT NULL CHECK(stage IN ('app_token','github_redirect','storage_location','storage_fetch','archive_length','archive_bytes','archive_digest','private_write','saved')),
 observed_at INTEGER NOT NULL
);
INSERT OR IGNORE INTO hud_public_terminal_archive_diagnostics_v4 SELECT task_id,stage,observed_at FROM hud_public_terminal_archive_diagnostics_v3;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_diag_v4_insert AFTER INSERT ON hud_public_terminal_archive_diagnostics_v3
 BEGIN INSERT INTO hud_public_terminal_archive_diagnostics_v4 VALUES(NEW.task_id,NEW.stage,NEW.observed_at)
 ON CONFLICT(task_id) DO UPDATE SET stage=excluded.stage,observed_at=excluded.observed_at WHERE hud_public_terminal_archive_diagnostics_v4.observed_at<=excluded.observed_at; END;
CREATE TRIGGER IF NOT EXISTS hud_public_terminal_archive_diag_v4_update AFTER UPDATE ON hud_public_terminal_archive_diagnostics_v3
 BEGIN INSERT INTO hud_public_terminal_archive_diagnostics_v4 VALUES(NEW.task_id,NEW.stage,NEW.observed_at)
 ON CONFLICT(task_id) DO UPDATE SET stage=excluded.stage,observed_at=excluded.observed_at WHERE hud_public_terminal_archive_diagnostics_v4.observed_at<=excluded.observed_at; END;

CREATE TABLE IF NOT EXISTS hud_project_terminal_links_v4 (
 project_id TEXT NOT NULL,
 task_id TEXT NOT NULL REFERENCES hud_public_terminal_tasks_v4(id),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 project_revision INTEGER NOT NULL CHECK(project_revision>0),
 linked_at INTEGER NOT NULL CHECK(linked_at>0),
 PRIMARY KEY(project_id,task_id)
);
INSERT OR IGNORE INTO hud_project_terminal_links_v4 SELECT project_id,task_id,sha256,project_revision,linked_at FROM hud_project_terminal_links WHERE NOT EXISTS(SELECT 1 FROM hud_terminal_v4_migration WHERE id=1);
CREATE TRIGGER IF NOT EXISTS hud_project_terminal_links_v4_insert AFTER INSERT ON hud_project_terminal_links
 BEGIN INSERT OR IGNORE INTO hud_project_terminal_links_v4 VALUES(NEW.project_id,NEW.task_id,NEW.sha256,NEW.project_revision,NEW.linked_at); END;
CREATE TRIGGER IF NOT EXISTS hud_project_terminal_links_v4_update AFTER UPDATE ON hud_project_terminal_links
 BEGIN UPDATE hud_project_terminal_links_v4 SET sha256=NEW.sha256,project_revision=NEW.project_revision,linked_at=NEW.linked_at WHERE project_id=OLD.project_id AND task_id=OLD.task_id; END;
CREATE TRIGGER IF NOT EXISTS hud_project_terminal_links_v4_delete AFTER DELETE ON hud_project_terminal_links
 BEGIN DELETE FROM hud_project_terminal_links_v4 WHERE project_id=OLD.project_id AND task_id=OLD.task_id; END;

-- v2 preserves original native terminal receipts and permits Gale only for
-- the exact new Blender recipe. No generic shell or additional tool scope.
CREATE TABLE IF NOT EXISTS hud_native_terminal_requests_v2 (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 job_id TEXT NOT NULL UNIQUE REFERENCES hud_cloud_workforce_jobs(id),
 operation TEXT NOT NULL CHECK(operation IN ('website_starter_kit','brand_asset_kit','brand_motion_clip','brand_raster_kit','blender_studio_scene')),
 employee TEXT NOT NULL CHECK(employee IN ('Mike','Gus','Hank','Saul','Walter') OR (employee='Gale' AND operation='blender_studio_scene')),
 created_at INTEGER NOT NULL,series_approved_at INTEGER NOT NULL,expires_at INTEGER NOT NULL
);
INSERT OR IGNORE INTO hud_native_terminal_requests_v2 SELECT id,job_id,operation,employee,created_at,series_approved_at,expires_at FROM hud_native_terminal_requests;
CREATE TRIGGER IF NOT EXISTS hud_native_terminal_requests_v2_insert AFTER INSERT ON hud_native_terminal_requests
 BEGIN INSERT OR IGNORE INTO hud_native_terminal_requests_v2 VALUES(NEW.id,NEW.job_id,NEW.operation,NEW.employee,NEW.created_at,NEW.series_approved_at,NEW.expires_at); END;

INSERT OR IGNORE INTO hud_terminal_v4_migration VALUES(1);

-- Exact optional public-safe Blender preset; legacy recipes and old orbital
-- archives remain unchanged. The preset is set atomically with a verified
-- task or native request, immutable, and never carries owner text or assets.
CREATE TABLE IF NOT EXISTS hud_blender_scene_profiles (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 profile TEXT NOT NULL CHECK(profile IN ('product_pedestal','editorial_tunnel'))
);
CREATE TRIGGER IF NOT EXISTS hud_blender_scene_profile_scope BEFORE INSERT ON hud_blender_scene_profiles
 WHEN NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=NEW.id AND operation='blender_studio_scene' AND state='dispatching') AND NOT EXISTS(SELECT 1 FROM hud_native_terminal_requests_v2 n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id WHERE n.id=NEW.id AND n.operation='blender_studio_scene' AND j.state='queued')
 BEGIN SELECT RAISE(ABORT,'blender_profile_scope'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_scene_profile_immutable BEFORE UPDATE ON hud_blender_scene_profiles
 BEGIN SELECT RAISE(ABORT,'blender_profile_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_scene_profile_retain BEFORE DELETE ON hud_blender_scene_profiles
 BEGIN SELECT RAISE(ABORT,'blender_profile_immutable'); END;

-- One bounded, distinct compositing project output. Do not mutate historic
-- Blender scene profiles or infer this separate file format from a name.
CREATE TABLE IF NOT EXISTS hud_blender_composite_profiles (
 id TEXT PRIMARY KEY REFERENCES hud_public_terminal_tasks_v4(id) CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*')
);
CREATE TRIGGER IF NOT EXISTS hud_blender_composite_profile_scope BEFORE INSERT ON hud_blender_composite_profiles
 WHEN EXISTS(SELECT 1 FROM hud_blender_composite_profiles) OR EXISTS(SELECT 1 FROM hud_blender_scene_profiles WHERE id=NEW.id)
 OR NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=NEW.id AND operation='blender_studio_scene' AND state='dispatching')
 BEGIN SELECT RAISE(ABORT,'blender_composite_profile_scope'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_composite_profile_immutable BEFORE UPDATE ON hud_blender_composite_profiles
 BEGIN SELECT RAISE(ABORT,'blender_composite_profile_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_composite_profile_retain BEFORE DELETE ON hud_blender_composite_profiles
 BEGIN SELECT RAISE(ABORT,'blender_composite_profile_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_scene_profile_exclusive BEFORE INSERT ON hud_blender_scene_profiles
 WHEN EXISTS(SELECT 1 FROM hud_blender_composite_profiles WHERE id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'blender_composite_profile_scope'); END;


-- Deterministically repaired public templates after an exact exhausted
-- independent review and correction. Never misrepresent a model receipt.
CREATE TABLE IF NOT EXISTS hud_project_recovered_templates (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 task_id TEXT NOT NULL, task_revision TEXT NOT NULL, project_id TEXT NOT NULL, project_revision INTEGER NOT NULL,
 series_approved_at INTEGER NOT NULL, parent_job_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),
 rejected_sha256 TEXT NOT NULL CHECK(length(rejected_sha256)=64), reviewer_id TEXT NOT NULL REFERENCES hud_supervisor_reviews(reviewer_id),
 correction_job_id TEXT NOT NULL REFERENCES hud_supervisor_corrections(job_id), recipe_version TEXT NOT NULL,
 source_commit TEXT NOT NULL CHECK(length(source_commit)=40), title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 180),
 content TEXT NOT NULL, sha256 TEXT NOT NULL CHECK(length(sha256)=64), bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 22000),
 saved_at INTEGER NOT NULL, UNIQUE(task_id,task_revision,project_id,project_revision),
 FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);

-- One distinct silent product-motion package after the actual compositing handoff.
CREATE TABLE IF NOT EXISTS hud_blender_motion_profiles (
 id TEXT PRIMARY KEY REFERENCES hud_public_terminal_tasks_v4(id) CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*')
);
CREATE TRIGGER IF NOT EXISTS hud_blender_motion_profile_scope BEFORE INSERT ON hud_blender_motion_profiles
 WHEN EXISTS(SELECT 1 FROM hud_blender_motion_profiles) OR EXISTS(SELECT 1 FROM hud_blender_scene_profiles WHERE id=NEW.id) OR EXISTS(SELECT 1 FROM hud_blender_composite_profiles WHERE id=NEW.id)
 OR NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=NEW.id AND operation='blender_studio_scene' AND state='dispatching')
 BEGIN SELECT RAISE(ABORT,'blender_motion_profile_scope'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_motion_profile_immutable BEFORE UPDATE ON hud_blender_motion_profiles BEGIN SELECT RAISE(ABORT,'blender_motion_profile_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_motion_profile_retain BEFORE DELETE ON hud_blender_motion_profiles BEGIN SELECT RAISE(ABORT,'blender_motion_profile_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_scene_motion_exclusive BEFORE INSERT ON hud_blender_scene_profiles WHEN EXISTS(SELECT 1 FROM hud_blender_motion_profiles WHERE id=NEW.id) BEGIN SELECT RAISE(ABORT,'blender_motion_profile_scope'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_composite_motion_exclusive BEFORE INSERT ON hud_blender_composite_profiles WHEN EXISTS(SELECT 1 FROM hud_blender_motion_profiles WHERE id=NEW.id) BEGIN SELECT RAISE(ABORT,'blender_motion_profile_scope'); END;

-- Exact prerequisite files persist with newly queued dependent objectives.
CREATE TABLE IF NOT EXISTS hud_project_objective_dependency_receipts (
 job_id TEXT PRIMARY KEY REFERENCES hud_project_objective_assignments(job_id),
 evidence TEXT NOT NULL CHECK(json_valid(evidence) AND json_type(evidence)='array' AND json_array_length(evidence) BETWEEN 1 AND 8 AND length(evidence)<=5000)
);
CREATE TRIGGER IF NOT EXISTS hud_objective_dependency_immutable BEFORE UPDATE ON hud_project_objective_dependency_receipts BEGIN SELECT RAISE(ABORT,'objective_dependency_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_objective_dependency_retain BEFORE DELETE ON hud_project_objective_dependency_receipts BEGIN SELECT RAISE(ABORT,'objective_dependency_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_recovered_template_immutable BEFORE UPDATE ON hud_project_recovered_templates BEGIN SELECT RAISE(ABORT,'recovered_template_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_recovered_template_retain BEFORE DELETE ON hud_project_recovered_templates BEGIN SELECT RAISE(ABORT,'recovered_template_immutable'); END;

-- The offline motion edition preserves the original still-only portfolio and
-- uses five exact archived sources and an independently reviewed copy receipt.
CREATE TABLE IF NOT EXISTS hud_project_motion_portfolio_editions (
 id TEXT PRIMARY KEY CHECK(length(id)=47 AND substr(id,1,15)='motion-edition-' AND substr(id,16) NOT GLOB '*[^a-f0-9]*'),
 project_id TEXT NOT NULL,project_revision INTEGER NOT NULL,creative_revision INTEGER NOT NULL,series_approved_at INTEGER NOT NULL,
 recipe_version TEXT NOT NULL UNIQUE,source_commit TEXT NOT NULL CHECK(length(source_commit)=40),
 copy_sha256 TEXT NOT NULL CHECK(length(copy_sha256)=64),reviewer_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),review_sha256 TEXT NOT NULL CHECK(length(review_sha256)=64),
 source_refs TEXT NOT NULL CHECK(json_valid(source_refs) AND json_type(source_refs)='array' AND json_array_length(source_refs)=5 AND length(source_refs)<=1500),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 180),html TEXT NOT NULL,sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1000 AND 6291456),saved_at INTEGER NOT NULL,
 FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);
CREATE TRIGGER IF NOT EXISTS hud_motion_edition_immutable BEFORE UPDATE ON hud_project_motion_portfolio_editions BEGIN SELECT RAISE(ABORT,'motion_edition_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_motion_edition_retain BEFORE DELETE ON hud_project_motion_portfolio_editions BEGIN SELECT RAISE(ABORT,'motion_edition_immutable'); END;


-- Deterministic replacement of a definitively failed approved artifact job.
-- No rejected artifact, reviewer, or positive model receipt is invented.
CREATE TABLE IF NOT EXISTS hud_project_failed_artifact_recoveries (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 task_id TEXT NOT NULL, task_revision TEXT NOT NULL, project_id TEXT NOT NULL, project_revision INTEGER NOT NULL,
 series_approved_at INTEGER NOT NULL, failed_job_id TEXT NOT NULL REFERENCES hud_cloud_workforce_jobs(id),
 recipe_version TEXT NOT NULL, source_commit TEXT NOT NULL CHECK(length(source_commit)=40),
 artifact_type TEXT NOT NULL CHECK(artifact_type IN ('csv','html')),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 180), content TEXT NOT NULL,
 sha256 TEXT NOT NULL CHECK(length(sha256)=64), bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 22000), saved_at INTEGER NOT NULL,
 UNIQUE(task_id,task_revision,project_id,project_revision), FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);
CREATE TRIGGER IF NOT EXISTS hud_failed_artifact_recovery_immutable BEFORE UPDATE ON hud_project_failed_artifact_recoveries BEGIN SELECT RAISE(ABORT,'failed_artifact_recovery_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_failed_artifact_recovery_retain BEFORE DELETE ON hud_project_failed_artifact_recoveries BEGIN SELECT RAISE(ABORT,'failed_artifact_recovery_immutable'); END;

-- Deterministic original audio paired with a real verified silent visual.
CREATE TABLE IF NOT EXISTS hud_project_original_audio (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 project_id TEXT NOT NULL, project_revision INTEGER NOT NULL, series_approved_at INTEGER NOT NULL,
 source_id TEXT NOT NULL REFERENCES hud_public_terminal_tasks_v4(id),
 source_sha256 TEXT NOT NULL CHECK(length(source_sha256)=64 AND source_sha256 NOT GLOB '*[^a-f0-9]*'),
 recipe_version TEXT NOT NULL CHECK(recipe_version='original-product-motion-score-v1'),
 source_commit TEXT NOT NULL CHECK(length(source_commit)=40 AND source_commit NOT GLOB '*[^a-f0-9]*'),
 title TEXT NOT NULL CHECK(title='Original soundtrack for Blender product motion'),
 content_b64 TEXT NOT NULL CHECK(length(content_b64)=588060),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64 AND sha256 NOT GLOB '*[^a-f0-9]*'),
 bytes INTEGER NOT NULL CHECK(bytes=441044), saved_at INTEGER NOT NULL,
 UNIQUE(source_id,source_sha256,recipe_version),
 FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);
CREATE TRIGGER IF NOT EXISTS hud_original_audio_immutable BEFORE UPDATE ON hud_project_original_audio BEGIN SELECT RAISE(ABORT,'original_audio_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_original_audio_retain BEFORE DELETE ON hud_project_original_audio BEGIN SELECT RAISE(ABORT,'original_audio_immutable'); END;


-- Explicit owner-requested music, separate from source-bound soundtrack.
-- Save a single immutable actual WAV per request; no provider or worker lease.
CREATE TABLE IF NOT EXISTS hud_background_music (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 style TEXT NOT NULL CHECK(style IN ('studio','ambient','cinematic','upbeat')),
 seconds INTEGER NOT NULL CHECK(seconds IN (4,8,12)),
 title TEXT NOT NULL CHECK(title='Original background music'),
 recipe_version TEXT NOT NULL CHECK(recipe_version='original-background-music-v1'),
 source_commit TEXT NOT NULL CHECK(length(source_commit)=40 AND source_commit NOT GLOB '*[^a-f0-9]*'),
 content_b64 TEXT NOT NULL CHECK(length(content_b64)=4*((bytes+2)/3)),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64 AND sha256 NOT GLOB '*[^a-f0-9]*'),
 bytes INTEGER NOT NULL CHECK(bytes=44+96000*seconds), saved_at INTEGER NOT NULL CHECK(saved_at>0)
);
CREATE TRIGGER IF NOT EXISTS hud_background_music_immutable BEFORE UPDATE ON hud_background_music BEGIN SELECT RAISE(ABORT,'background_music_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_background_music_retain BEFORE DELETE ON hud_background_music BEGIN SELECT RAISE(ABORT,'background_music_immutable'); END;

-- One independently scoped portrait variant of the verified square animation.
-- No second terminal queue or worker; original motion receipt stays immutable.
CREATE TABLE IF NOT EXISTS hud_blender_portrait_profiles (
 id TEXT PRIMARY KEY REFERENCES hud_public_terminal_tasks_v4(id) CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*')
);
CREATE TRIGGER IF NOT EXISTS hud_blender_portrait_profile_scope BEFORE INSERT ON hud_blender_portrait_profiles
 WHEN EXISTS(SELECT 1 FROM hud_blender_portrait_profiles) OR EXISTS(SELECT 1 FROM hud_blender_scene_profiles WHERE id=NEW.id) OR EXISTS(SELECT 1 FROM hud_blender_composite_profiles WHERE id=NEW.id) OR EXISTS(SELECT 1 FROM hud_blender_motion_profiles WHERE id=NEW.id)
 OR NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=NEW.id AND operation='blender_studio_scene' AND state='dispatching')
 BEGIN SELECT RAISE(ABORT,'blender_portrait_profile_scope'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_portrait_profile_immutable BEFORE UPDATE ON hud_blender_portrait_profiles BEGIN SELECT RAISE(ABORT,'blender_portrait_profile_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_portrait_profile_retain BEFORE DELETE ON hud_blender_portrait_profiles BEGIN SELECT RAISE(ABORT,'blender_portrait_profile_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_scene_portrait_exclusive BEFORE INSERT ON hud_blender_scene_profiles WHEN EXISTS(SELECT 1 FROM hud_blender_portrait_profiles WHERE id=NEW.id) BEGIN SELECT RAISE(ABORT,'blender_portrait_profile_scope'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_composite_portrait_exclusive BEFORE INSERT ON hud_blender_composite_profiles WHEN EXISTS(SELECT 1 FROM hud_blender_portrait_profiles WHERE id=NEW.id) BEGIN SELECT RAISE(ABORT,'blender_portrait_profile_scope'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_motion_portrait_exclusive BEFORE INSERT ON hud_blender_motion_profiles WHEN EXISTS(SELECT 1 FROM hud_blender_portrait_profiles WHERE id=NEW.id) BEGIN SELECT RAISE(ABORT,'blender_portrait_profile_scope'); END;

-- Existing worker's fixed local narration lane; no model-provider job.
CREATE TABLE IF NOT EXISTS hud_native_voice_contact(id INTEGER PRIMARY KEY CHECK(id=1),observed_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS hud_native_voice_jobs(
 id TEXT PRIMARY KEY,state TEXT NOT NULL CHECK(state IN ('queued','running','complete','failed')),source TEXT NOT NULL,
 script_text TEXT,script_sha256 TEXT NOT NULL,voice TEXT NOT NULL,speed REAL NOT NULL,created_at INTEGER NOT NULL,
 lease_sha256 TEXT,expires_at INTEGER,not_before INTEGER,finished_at INTEGER,sha256 TEXT,bytes INTEGER,content_b64 TEXT,error_code TEXT);
CREATE UNIQUE INDEX IF NOT EXISTS hud_native_voice_single_active ON hud_native_voice_jobs((1)) WHERE state IN ('queued','running');

-- One-use, account-bound dispatch audit for the existing VPS artwork lane.
CREATE TABLE IF NOT EXISTS hud_artwork_bridge_dispatches (
 concept_id TEXT NOT NULL REFERENCES hud_artwork_runs(concept_id),
 stage TEXT NOT NULL CHECK(stage IN ('generate','review')),
 attempt INTEGER NOT NULL CHECK(attempt BETWEEN 0 AND 2),
 model TEXT NOT NULL, payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256)=64),
 authorized_at INTEGER NOT NULL, PRIMARY KEY(concept_id,stage,attempt)
);

-- Private fixed FFmpeg output, paired to the immutable authorized original
-- audio and its verified Blender source. No model call or new scheduler.
CREATE TABLE IF NOT EXISTS hud_project_muxed_media(
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 audio_id TEXT NOT NULL UNIQUE REFERENCES hud_project_original_audio(id),
 project_id TEXT NOT NULL,project_revision INTEGER NOT NULL,series_approved_at INTEGER NOT NULL,
 video_sha256 TEXT NOT NULL CHECK(length(video_sha256)=64),
 audio_sha256 TEXT NOT NULL CHECK(length(audio_sha256)=64),
 state TEXT NOT NULL CHECK(state IN ('running','complete','failed')),
 lease_sha256 TEXT NOT NULL CHECK(length(lease_sha256)=64),expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL,finished_at INTEGER,
 sha256 TEXT,bytes INTEGER CHECK(bytes BETWEEN 4096 AND 1572864),content_b64 TEXT,error_code TEXT,
 CHECK((state='complete' AND bytes IS NOT NULL AND length(sha256)=64 AND content_b64 IS NOT NULL) OR (state<>'complete' AND bytes IS NULL AND sha256 IS NULL AND content_b64 IS NULL)),
 FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);
CREATE TRIGGER IF NOT EXISTS hud_muxed_media_immutable BEFORE UPDATE ON hud_project_muxed_media WHEN OLD.state='complete' BEGIN SELECT RAISE(ABORT,'muxed_media_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_muxed_media_retain BEFORE DELETE ON hud_project_muxed_media BEGIN SELECT RAISE(ABORT,'muxed_media_immutable'); END;

-- Original brand motion from the next verified local graphics tool, linked
-- to the private verified FFmpeg source. Same scheduler and private index.
CREATE TABLE IF NOT EXISTS hud_project_graphics_media(
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 source_id TEXT NOT NULL REFERENCES hud_project_muxed_media(id),
 project_id TEXT NOT NULL,project_revision INTEGER NOT NULL,series_approved_at INTEGER NOT NULL,
 recipe_version TEXT NOT NULL CHECK(recipe_version='rovor-studio-motion-v1'),brand_sha256 TEXT NOT NULL CHECK(length(brand_sha256)=64),
 state TEXT NOT NULL CHECK(state IN ('running','complete','failed')),lease_sha256 TEXT NOT NULL CHECK(length(lease_sha256)=64),expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL,finished_at INTEGER,
 sha256 TEXT,bytes INTEGER CHECK(bytes BETWEEN 4096 AND 1572864),content_b64 TEXT,poster_sha256 TEXT,poster_bytes INTEGER CHECK(poster_bytes BETWEEN 1024 AND 250000),poster_b64 TEXT,error_code TEXT,
 UNIQUE(source_id,recipe_version),CHECK((state='complete' AND bytes IS NOT NULL AND length(sha256)=64 AND content_b64 IS NOT NULL AND poster_bytes IS NOT NULL AND length(poster_sha256)=64 AND poster_b64 IS NOT NULL) OR (state<>'complete' AND bytes IS NULL AND sha256 IS NULL AND content_b64 IS NULL AND poster_bytes IS NULL AND poster_sha256 IS NULL AND poster_b64 IS NULL)),
 FOREIGN KEY(project_id,project_revision) REFERENCES hud_project_revisions(id,revision)
);
CREATE TRIGGER IF NOT EXISTS hud_graphics_media_immutable BEFORE UPDATE ON hud_project_graphics_media WHEN OLD.state='complete' BEGIN SELECT RAISE(ABORT,'graphics_media_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_graphics_media_retain BEFORE DELETE ON hud_project_graphics_media BEGIN SELECT RAISE(ABORT,'graphics_media_immutable'); END;

-- One explicitly imported, versioned edit of an existing verified studio clip.
-- No fabricated model receipt or replacement of the original graphics row.
CREATE TABLE IF NOT EXISTS hud_project_graphics_revisions(
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 source_id TEXT NOT NULL REFERENCES hud_project_graphics_media(id),source_sha256 TEXT NOT NULL CHECK(length(source_sha256)=64),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64),bytes INTEGER NOT NULL CHECK(bytes BETWEEN 4096 AND 1572864),content_b64 TEXT NOT NULL,
 poster_sha256 TEXT NOT NULL CHECK(length(poster_sha256)=64),poster_bytes INTEGER NOT NULL CHECK(poster_bytes BETWEEN 1024 AND 250000),poster_b64 TEXT NOT NULL,
 saved_at INTEGER NOT NULL,UNIQUE(source_id,sha256)
);
CREATE TRIGGER IF NOT EXISTS hud_graphics_revision_immutable BEFORE UPDATE ON hud_project_graphics_revisions BEGIN SELECT RAISE(ABORT,'graphics_revision_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_graphics_revision_retain BEFORE DELETE ON hud_project_graphics_revisions BEGIN SELECT RAISE(ABORT,'graphics_revision_immutable'); END;

-- Original 3D character profile is separate to preserve the existing historic
-- scene profile CHECK constraints in live databases. No new paid execution lane.
CREATE TABLE IF NOT EXISTS hud_blender_character_profiles (
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*')
);
CREATE TRIGGER IF NOT EXISTS hud_blender_character_profile_scope BEFORE INSERT ON hud_blender_character_profiles
 WHEN EXISTS(SELECT 1 FROM hud_blender_scene_profiles WHERE id=NEW.id)
 OR EXISTS(SELECT 1 FROM hud_blender_composite_profiles WHERE id=NEW.id)
 OR EXISTS(SELECT 1 FROM hud_blender_motion_profiles WHERE id=NEW.id)
 OR EXISTS(SELECT 1 FROM hud_blender_portrait_profiles WHERE id=NEW.id)
 OR (NOT EXISTS(SELECT 1 FROM hud_public_terminal_tasks_v4 WHERE id=NEW.id AND operation='blender_studio_scene' AND state='dispatching')
 AND NOT EXISTS(SELECT 1 FROM hud_native_terminal_requests_v2 n JOIN hud_cloud_workforce_jobs j ON j.id=n.job_id WHERE n.id=NEW.id AND n.operation='blender_studio_scene' AND j.state='queued'))
 BEGIN SELECT RAISE(ABORT,'blender_character_profile_scope'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_character_profile_immutable BEFORE UPDATE ON hud_blender_character_profiles
 BEGIN SELECT RAISE(ABORT,'blender_character_profile_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_character_profile_retain BEFORE DELETE ON hud_blender_character_profiles
 BEGIN SELECT RAISE(ABORT,'blender_character_profile_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_scene_character_exclusive BEFORE INSERT ON hud_blender_scene_profiles
 WHEN EXISTS(SELECT 1 FROM hud_blender_character_profiles WHERE id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'blender_character_profile_scope'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_composite_character_exclusive BEFORE INSERT ON hud_blender_composite_profiles
 WHEN EXISTS(SELECT 1 FROM hud_blender_character_profiles WHERE id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'blender_character_profile_scope'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_motion_character_exclusive BEFORE INSERT ON hud_blender_motion_profiles
 WHEN EXISTS(SELECT 1 FROM hud_blender_character_profiles WHERE id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'blender_character_profile_scope'); END;
CREATE TRIGGER IF NOT EXISTS hud_blender_portrait_character_exclusive BEFORE INSERT ON hud_blender_portrait_profiles
 WHEN EXISTS(SELECT 1 FROM hud_blender_character_profiles WHERE id=NEW.id)
 BEGIN SELECT RAISE(ABORT,'blender_character_profile_scope'); END;

CREATE TABLE IF NOT EXISTS hud_commercial_contact(id INTEGER PRIMARY KEY CHECK(id=1),observed_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS hud_commercial_requests(
 id TEXT PRIMARY KEY CHECK(length(id)=32 AND id NOT GLOB '*[^a-f0-9]*'),
 recipe_version TEXT NOT NULL CHECK(recipe_version='rovor-connected-digital-commercial-v1'),
 series_approved_at INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN ('queued','running','complete','failed')),
 created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,lease_sha256 TEXT CHECK(lease_sha256 IS NULL OR length(lease_sha256)=64),finished_at INTEGER,
 sha256 TEXT,bytes INTEGER CHECK(bytes BETWEEN 4096 AND 1572864),content_b64 TEXT,
 poster_sha256 TEXT,poster_bytes INTEGER CHECK(poster_bytes BETWEEN 1024 AND 250000),poster_b64 TEXT,error_code TEXT,
 CHECK((state='complete' AND bytes IS NOT NULL AND length(sha256)=64 AND content_b64 IS NOT NULL AND poster_bytes IS NOT NULL AND length(poster_sha256)=64 AND poster_b64 IS NOT NULL)
 OR (state<>'complete' AND bytes IS NULL AND sha256 IS NULL AND content_b64 IS NULL AND poster_bytes IS NULL AND poster_sha256 IS NULL AND poster_b64 IS NULL))
);
CREATE TRIGGER IF NOT EXISTS hud_commercial_immutable BEFORE UPDATE ON hud_commercial_requests WHEN OLD.state IN ('complete','failed') BEGIN SELECT RAISE(ABORT,'commercial_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_commercial_retain BEFORE DELETE ON hud_commercial_requests BEGIN SELECT RAISE(ABORT,'commercial_immutable'); END;


-- Fixed, bounded private application descriptors (not user records or code).
CREATE TABLE IF NOT EXISTS hud_native_app_previews(
 id TEXT PRIMARY KEY CHECK(length(id)=36 AND id NOT GLOB '*[^a-f0-9-]*'),
 kind TEXT NOT NULL CHECK(kind IN ('tasks','leads','inventory','quote')),
 created_at INTEGER NOT NULL CHECK(created_at>0)
);
CREATE TRIGGER IF NOT EXISTS hud_native_app_previews_immutable BEFORE UPDATE ON hud_native_app_previews BEGIN SELECT RAISE(ABORT,'app_descriptor_immutable'); END;
CREATE TRIGGER IF NOT EXISTS hud_native_app_previews_retain BEFORE DELETE ON hud_native_app_previews BEGIN SELECT RAISE(ABORT,'app_descriptor_immutable'); END;
