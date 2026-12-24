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
