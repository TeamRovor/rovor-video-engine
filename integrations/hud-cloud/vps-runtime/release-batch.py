#!/usr/bin/python3
"""Skip a stale GitHub release; the VPS alone enforces activation spacing."""
MIN_INTERVAL=900  # Included in the runner's readback deadline, not a runner-side wait.

def decide(sha, tip):
    return 'deploy' if sha==tip else 'skip'
