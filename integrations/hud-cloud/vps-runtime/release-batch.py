#!/usr/bin/python3
"""Runner readback allowance; the VPS alone verifies and schedules activation."""
MIN_INTERVAL=900  # Included in the runner's readback deadline, not a runner-side wait.

# Only fixed, non-sensitive receiver reasons may reach runner logs. Unknown
# strings, paths, process output and credentials are never printed.
_RELEASE_REASONS=frozenset({
    'command_unavailable','command_failed','github_read_authorization_unavailable',
    'github_verification_path_invalid','github_verification_unavailable','main_unverified',
    'invalid_request','superseded_by_main','unapproved_workflow','safety_checks_pending',
    'protected_deploy_not_active','incomplete_candidate_requires_review','candidate_head_mismatch',
    'worker_dependency_missing','worker_mount_missing','active_work_preserved',
    'work_started_during_drain','release_readback_failed','worker_readback_failed',
    'deploy_interval','current_release_unhealthy','coalescing_newer_main',
    'github_head_unavailable','newer_verified_release_pending','included_in_live_descendant',
    'unexpected_release_failure',
})

def safe_reason(value):
    return value if isinstance(value,str) and value in _RELEASE_REASONS else 'reason_unavailable'
