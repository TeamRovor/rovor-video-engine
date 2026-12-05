# ROVOR legacy Site shift — manual diagnostic only

The production execution clock is the existing native Cloudflare Worker cron.
See [.github/WORKFLOW-OWNERSHIP.md](../../.github/WORKFLOW-OWNERSHIP.md).
Do not restore a GitHub cron or use this legacy diagnostic as another scheduler.

The protected GitHub Actions workflow is retained only for one explicitly
confirmed manual diagnostic on main. It calls the original owner-private
Site service, which may reject the request. It cannot establish native
Cloudflare uptime, provider eligibility, or completed model work.

- Use the existing protected production environment and matching dedicated
  Site service credential; never put secrets in Git, chat or command arguments.
- Pull request and push CI are offline tests only.
- A successful HTTP response without a terminal durable shift receipt fails
  closed. `work_dispatched` means an attempt was claimed, not completed;
  `idle_no_work` means zero dispatch; `owner_paused` means STOP.
- Check the real private job ledger for exact model and token receipts.
- Requests are pinned HTTPS, no redirects, one POST. Credentials, prompts,
  IDs and raw provider responses are never printed.
- The existing Site controls approved packets, immutable claims, STOP,
  free-only eligibility, quotas and pacing. No automatic replay or paid fallback.
