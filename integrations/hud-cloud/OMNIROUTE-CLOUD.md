# Hosted OmniRoute in the private HUD

## Operating decision

Keep one five-minute Cloudflare Worker schedule and one D1 job ledger. Railway runs the stateful OmniRoute software. The existing private HUD controls entry, STOP, work intake and review. GitHub owns changes and deployment. No Mac heartbeat, personal browser, or second scheduler should be required to release work. The gateway may sleep between real requests. A scheduled wakeup does not count as a completed job.

## What this release connects

- The private /usage view reads the existing D1 model ledger, omits connection checks, and separates attempts, successes, failures, recorded tokens and a dated account reading. The daily log uses Pacific days. The two saved views are fixed captures grouped by the matching provider connection. Never add these overlapping windows. Imported figures cannot authorize spending or dispatch.
- Workload opens the hosted native dashboard through the existing owner session. The gateway container is private. Its companion receives an expiring one-time form POST, redeems it server to server, and requires a separate short-lived session for the console. The function accepts no generic upstream and blocks model API paths.
- This release does not change STOP or switch the existing chat relay or employee model. A healthy hosted gateway does not prove hosted provider availability.

## Release and recovery

Use the reviewed upstream image pinned to 3.8.55 with one replica and a durable /app/data volume. Check the private health endpoint and verify non-root database access after a restart. Keep distinct generated secrets for encryption, auth, API keys and initial login. Keep API authentication on, key reveal off, and all public routes off the gateway service. Back up the database with its matching encryption configuration privately before changing versions.

Deploy omniroute-door.mjs as a single Railway Function with private networking to omniroute on port 20128. Use the canonical Worker origin in PRIVATE_HUD_ORIGIN, a dedicated 32-byte random hex secret in CONSOLE_SERVICE_SECRET, and the platform-generated domain. The Worker pins only the secret fingerprint. Supply CONSOLE_INITIAL_PASSWORD as an internal service variable reference for native login. Rotate that reference together with the native password or let the native login prompt. The optional CONNECTION_TOTALS snapshot contains only validated aggregate numbers and provider codes. Remove it after the private import. Deployment registers only after a private health check. A changed domain cannot replace a registered origin without deliberate D1 maintenance. Revoke access by disabling the console service, clearing outstanding tickets and rotating its secret and pinned verifier. Preserve the database.

## Cutover gates in order

1. Verify private sign-in, owner-only launch, console access, database persistence and denial to all other visitors. Keep new work stopped. Treat older Site shifts as legacy evidence and remove duplicate scheduling only after reconciling its outstanding jobs.
2. Transfer authorized connections via a protected version-compatible migration. Keep credentials, encryption secrets and raw exports off GitHub and out of browser scripts. Compare provider identity, account slots, model IDs and restrictions before activation. Verify outbound access using read-only provider endpoints. Reconcile per-account usage from hosted logs, provider balances and headers with units, freshness and resets. Preserve unavailable values as unknown.
3. Replace the Mac claim dependency with a single restricted server-to-server operation for a named route. No open proxy, arbitrary URLs or browser-held model keys. Check eligibility, current price, available account budget and cooldown at dispatch. Reserve once across shared pools. Invoke only on real approved work. Persist actual model, provider, tokens, reported cost and artifact with one job ID. Never replay an uncertain attempt.
4. Replace the direct Gemini-only employee path through the same admission gate. Keep the persistent STOP check immediately before dispatch. Preserve the review cap and expiry. Drain pending reviews by owner decision and queue one useful approved deliverable. Verify the user can open, accept or return the output. Keep Mac-only editing jobs unavailable.
5. Prove a scheduled job completes with the laptop off, STOP blocks the next claim, and a restart retains the output without replay. Validate 24 hours of scheduled receipts, sleep recovery, usage and remaining host allowance. Then expand to other approved routes and roles. If no eligible route or work exists, wait for a change and show one reason.

Rollback is scoped to this integration. Restore the previous HUD assets and disable the console service, keeping the original collector, D1 records, and gateway volume. No provider or DNS changes are necessary for rollback.

### Reading cloud usage with the laptop off

Open the Cloud tab under API usage. Refresh cloud usage requires an owner session. A single-use read ticket is separate from a console ticket. It can request only aggregate counts for the nine known providers. Repeated reads within one minute reuse the last successful result. To seed a deployment, set SAMPLE_ON_RELEASE to 1 for that release only. Registration itself requires no provider access.

For each provider with exactly one active connection the gateway reads the retained OmniRoute call log, restricted to that connection and excluding tests. HTTP 2xx counts and recorded input plus output tokens are separate from the imported history. Missing or ambiguous connections stay unknown. Groq catalog headers, Cloudflare analytics and Mistral API budgets are optional. Cloudflare usage can be delayed or sampled. Its reference allowance is an estimate. The saved OpenRouter account reading stays on the historical views because the new host's own free request counter cannot measure prior activity elsewhere. No provider inference, scheduled probes, STOP changes or automatic job approvals occur during refresh.
