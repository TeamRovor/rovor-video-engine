# When Amar or Evan says “work”

Use GitHub as shared project memory. Start from **latest main**, even when your code branch is older.
The goal is a multi-capability Rovor Digital AI operating system, **ChatGPT-first collaboration with an existing deployed cloud HUD and bounded workforce**. Read [ROVOR-AI-PLAN.md](ROVOR-AI-PLAN.md) for the shared direction. Websites, research, documents, business delivery, design, media and analysis are all real capabilities, not just a video renderer. Local native apps and hardware are optional, separate capabilities, never prerequisites for the production cloud HUD or its employee queue.
For video work, preserve approved source art and original narration. Final video previews target 1080p60 and at least 30 seconds;
technical test success is separate from Amar's visual approval.

**Provider policy:** use the stable Walter-led employee identities and provider capabilities in [the October hybrid policy](architecture/HYBRID-24-7-GHOST-WORKFORCE.md) and [the legacy proposed routing file](coordination/ghost-provider-policy.json) as architecture history, not as proof of current cloud availability. Exact current hosted account/model/free production entitlement, STOP, private content and owner scope are independently enforced by the production worker and D1. A configured provider, a model catalog listing, a free suffix, and remaining quota are different claims. Never use a paid or unknown-cost fallback, a trial-only production route, or an arbitrary model prompt just to show activity. No second scheduler.

## Production operator loop — verify one source, then implement

When the requested work concerns ROVOR HUD, Ask AI, OmniRoute, employees, provider availability, 24/7 cloud work or status:

- **Authoritative production source:** existing private [Workforce](https://rovor-hud-telemetry.rovordigital.workers.dev/#workspace=work) and [Connection Center](https://rovor-hud-telemetry.rovordigital.workers.dev/#workspace=network). Cloudflare Workers/D1 owns the job and review ledger; one VPS companion uses the private hosted OmniRoute gateway. The previous Railway worker is stopped and the original gateway/volume retained only for rollback. No Mac is required for inference or employee dispatch. The protected owner-console service is not the worker. See the canonical task for exact receipt and release evidence. Do not create a new deployment, proxy or Mac poller just to recover access.
- **GitHub-only read:** use the latest main canonical task `hud-hosted-worker-employee-dispatch-20261222`, current protected [private HUD release workflow](https://github.com/TeamRovor/rovor-video-engine/actions/workflows/deploy-private-hud-cloudflare.yml), and exact authenticated readback from its deployed commit. A previously verified receipt is historical evidence at its recorded UTC time; a green run, configured account, or catalog alone is not successful current inference. If no authenticated hosted read is available, state that hosted status is unavailable, not zero. Do not send Amar to recheck the Mac or repeat logs.
- **Separate diagnostics:** the original private Sites connector (Site-linked schedule), local OmniRoute snapshots, legacy direct API reports and archived call counts are distinct. Label their source and observation time. They must not determine current hosted provider count, current inference, or queue status. Public GitHub Pages and the company website are also distinct from the private Cloudflare HUD. Use the existing optional Mac tools only for an explicitly native local task, not as a cloud-production prerequisite.
- **Source mismatch recovery:** a Site-linked zero count, old gateway snapshot, historic retry hold (including an indefinite retry sentinel), or a legacy account limit is not a VPS observation. Do not clear a hold, reconnect provider keys, or rebuild the controller from that finding. Read the newest authenticated deployed HUD or the exact read-only protected production observation first; if unavailable, keep the status unknown. A provider ceiling is not remaining allowance. For an idle worker, inspect real dispatch demand, STOP, current free admission and separate rolling background/priority and source-writer budgets before assuming a connection failure. The next available slot is not a promised job start.
- **Distinguish evidence:** report configured/enabled connections, current verified free-eligible routes, actual completed positive-token $0 outputs, accepted/applied changes, and measured allowance separately. Record the actual observation time. A deployed worker contact is not a completed assignment, and neither a single completed assignment nor a UI improvement is the full operating system. Keep the existing owner review, $0 policy, exact source scope, immutable receipt and STOP safeguards.
- **No loops:** continue actual bounded work with authorized tools and current source/claim. Resolve a concrete blocker or ship a useful independent feature rather than repeating a status report, reinstalling a local worker, running a test-only model call, or inventing tasks. No new external permissions, billing, credential sharing, paid inference, public-source scope or irreversible actions without appropriate authority. Use the existing protected Cloudflare/Railway release workflow for authorized cloud changes; local native execution requires separately verified access.

## One-time instruction for Evan's ChatGPT

> Work on TeamRovor/rovor-video-engine. Whenever I say “work”, read the latest main WORK.md and AGENTS.md through GitHub, then follow that startup, claim, verification and handoff workflow. Use the efficiency lane unless I give another priority; when it has no eligible work, inspect other capability-matched tasks under the shared roadmap. Verify your actual access; do not assume you can control this computer. Continue useful non-overlapping work and publish a precise handoff before stopping.

This establishes the instruction in that conversation. A new chat needs this prompt again (or an explicit
persistent project instruction). Repository files do not automatically configure ChatGPT or wake a computer.

## 1. Read a small, fresh briefing

Read `AGENTS.md`, `coordination/tasks.json`, `coordination/work-routing.json`, and this file from the same
main revision. Check open PRs and the selected task's linked evidence. Read the relevant branch checkpoint
and scoped code only after selecting a candidate. Do not reload all history or rerun full renders every session.
`PROJECT-LOOP.md` and `REMOTE-EVAN-GITHUB.md` give deeper collaboration and access guidance.

The JSON task queue is the only ownership/dependency record. Routing JSON adds capability and lane hints;
it is not a second task queue. Missing routing means inspect and classify, never guess. Queue `done` can
mean a tested draft is complete; inspect its evidence before assuming merged, deployed, or visually approved.

## 2. Establish capabilities and choose work

Use a stable participant/session identifier; resume only an exact matching active claim. Being on Evan's
computer does not make you the owner of the existing Keona session. Do not release a blocked or stale claim.

Confirm GitHub read/write separately from hosted Actions access, local execution, original assets, visual
inspection, and native Moho runtime. Do not print credentials or full local configuration files.
GitHub-only sessions can work on repository code, reviews and documentation. Hosted Windows tests do not
prove Evan's laptop works. A blocked local setup must not consume every session or prevent independent work.

With a local checkout that contains this helper (PowerShell supports the same command):

```sh
git fetch origin
python tools/work_brief.py --ref origin/main --participant "Evan / session-name" --lane efficiency --capability github-read --capability github-write --fallback-any-lane
```

Use `py -3` on Windows or `python3` on Mac if needed. Add `--capability hosted-ci` only when established;
add `local-exec`, `original-assets`, `visual-review`, or `moho-runtime` only when actually available.
The helper is read-only, uses Python's standard library, does not fetch, and does not claim or execute work.
`--json` produces a machine-readable packet. It reads queue and routing from one resolved commit.
A local working-copy brief explicitly does not establish freshness.

The brief now reports `routing_coverage` and `selection_mode`. `--fallback-any-lane` is opt-in: it checks other lanes **only when no eligible requested-lane task exists**, and never circumvents the owner, dependency, scope or capability gates. A new task lacking an explicit entry in `coordination/work-routing.json` is not eligible; classify it before claiming. Route maintenance and examples: `coordination/ROUTING-IMPROVEMENTS.md`. This improves work discovery, **not** autonomous execution or model access.

**GitHub connector only:** follow exactly the same rules by reading the two JSON files. Reject done,
owned/blocked, dependency-blocked and overlapping tasks, then reject tasks missing capabilities or outside
the selected lane. Prefer your own eligible active task, then ready tasks by lowest numeric priority and ID.
No eligible task means inspect current evidence and propose one bounded independent task with scope,
acceptance and capability requirements. Add it to the shared queue/routing and claim it before implementation.
Never invent a task ID from an old document or take over someone else's active task.

Evan's default lane is Windows portability, measured cache/resume efficiency, memory and reliability.
Amar's animation lane owns speech accuracy, acting, visual quality and Moho integration. These are routing
preferences, not permission to override claims. Minimize coordination overhead: one task, one useful result,
one explicit next action. Reuse existing branches, tools and reports.

## 3. Publish the claim before editing

Use the actual relevant branch and bounded file/subsystem scopes. In main `coordination/tasks.json`, set
`status: active`, `owner`, actual UTC `updated_at`, `next_update`, `next_action`, and concrete `acceptance`.
Validate with `python tools/project_loop.py check`. Connector-only sessions must have equivalent validation
run in an authorized execution environment or existing CI before implementation; do not report unrun checks.
Use the current file blob SHA for contents updates, or a non-force commit update against the expected head.
If GitHub rejects a stale write, reread and reapply only your task change. Never replace others' queue edits.
Re-read main after publishing and check for concurrent/overlapping claims. Stop overlapping work if one appears.
A branch-only claim is proposed, not shared ownership. GitHub updates are not a distributed task lock.

For new tasks, use `tools/task_routing_pair.py` and `coordination/TASK-INTAKE.md` to validate the task and route together. Review both changes and commit both JSON files in one Git commit. For GitHub-connected sessions, prefer the verified Git-data transaction: read the same exact main commit and its tree, validate the new task and route against both pinned JSON files, create one two-file tree and one commit, then update main with **force=false** and a checked prior head. If another session moved main, refresh and reconsider; never overwrite or force an update. `tools/github_atomic_task_intake.py` and `coordination/ATOMIC-GITHUB-INTAKE.md` document the equivalent optional local CLI with dry-run as the default. Never paste credentials. If atomic Git-data operations are unavailable, coordinate the pair on a review branch rather than leave an unrouted task on main. No intake method creates a computer runtime or executes ghost employee tasks.

## 4. Implement and verify the smallest useful result

Inspect the current worktree before changing branches; preserve uncommitted work. Use an isolated branch
from the appropriate existing development branch when needed. Do not merge experimental branches merely
to obtain coordination files. With connector access, edit the relevant branch directly through supported tools.

Fix demonstrated failures first. Run focused relevant checks, reuse valid evidence for unchanged work, and
broaden tests only for a concrete risk. Measure speed/cache improvements against the same input, settings,
commit and platform; do not invent speedup figures. Never disable correctness gates to produce a green result.
If a blocker cannot be resolved with available capabilities, record it precisely and choose independent work.

## 5. Leave a handoff another chat can act on

Publish source changes and update your existing main queue entry. Include this information in its evidence,
next action and linked PR description/checkpoint (do not create another owner table):

- Task ID, owner, exact branch and commit; PR URL; whether proposed, merged, runtime-verified or visually approved.
- What changed and which files; which Rovor capability/business outcome it advances.
- Exact commands, platform, results, CI run links, and checks NOT run.
- Current blocker, required input/capability, next executable action and next checkpoint.
- Status: `active` to continue, `blocked` to retain a blocked claim, `done` with evidence, or `ready` with null
  owner only after an explicit release/handoff. Preserve prior work/evidence when releasing.

Refresh main before the handoff write. Never declare a PR integrated merely because it is pushed or green.
Do not claim chats, private inputs, installations or computer state synchronize through GitHub. The next
session reads the handoff and resumes from evidence instead of repeating setup or guessing what happened.

## Business outcomes and unattended groundwork

For business-efficiency work, read `business/OPERATING-SYSTEM.md` and `business/operating-plan.json`.
Use sales, delivery or operations lanes as appropriate; Evan's existing efficiency default remains intact.
Prefer a concrete accepted deliverable or removal of a real bottleneck over more speculative infrastructure.
Use the existing queue for business tasks too. Templates under `business/templates/` make intake and handoffs
consistent; they are not filled client records or permission to send/publish anything.

The read-only operations worker and `Rovor business operations` GitHub workflow produce a report on relevant
repository changes. They can run while people are away, but do not perform the recommended tasks or start
ChatGPT on either computer. Reports identify input/code hashes and observation time; refresh live state
before claiming. For actual unattended rendering, extend the existing reviewed PR #13 worker path only after
its host/adapter/rig prerequisites are verified. See the operating system document for the staged rollout.
