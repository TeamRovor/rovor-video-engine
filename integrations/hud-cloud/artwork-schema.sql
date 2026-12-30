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
