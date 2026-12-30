# Claude handover, 2026-12-29

## Implemented (this branch, not merged or deployed)
- Written employee deliverables are told the one-response limit and get 4096 output tokens. Background Groq GPT-OSS keeps the existing worker rule (low reasoning, 4096).
- Repaired 10 failing tests in 4 files that no workflow runs.

## Verified
- Local, Node 24.24.0: `node --test tests/*.mjs` gives 1823/1823. No live inference, no production check.

## Blocked
- The Claude GitHub connector cannot write `.github/workflows` (403), so 40 of 109 test files still run in no workflow. That already let #1225 break three tests unnoticed. Workflow YAML is in the pull request.
- The connector can only replace whole files, so it cannot safely edit large ones (`coordination/tasks.json`, `supervisor.mjs`, `railway-worker.mjs`).

## Next action
Owner chat tasks (`gc-chat-task-*`) over 2800 bytes are selected for Walter review, then dropped because `parentContent` in `integrations/hud-cloud/supervisor.mjs` returns null, so longer owner work is never reviewed. Found by reading the code, not observed in production. Any higher limit must keep private owner text within the current data rules; if it cannot be reviewed, record that state instead of skipping silently.
