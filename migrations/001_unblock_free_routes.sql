-- Ghost Site ledger ONLY. The HUD D1 database has no ghost_cloud_attempts.
-- A failed, completed, one-shot canary is not replayed. Account eligibility
-- is independently derived from operator configuration at the next admission.
UPDATE ghost_cloud_attempts
SET retry_after = 0
WHERE retry_after = 9007199254740991
  AND status = 'failed' AND error_code = 'rate_limited'
  AND finished_at IS NOT NULL
  AND provider IN ('openrouter','groq','cloudflare-ai','gemini','nvidia','cohere','sambanova','mistral')
  AND (provider <> 'openrouter' OR model LIKE '%:free')
  AND EXISTS (SELECT 1 FROM ghost_cloud_jobs j
              WHERE j.id=ghost_cloud_attempts.job_id AND j.kind='canary');
