#!/usr/bin/python3
"""Batch protected VPS HUD deploys. Skip a SHA that is no longer main tip,
and wait out a minimum interval after the last successful activation."""
MIN_INTERVAL=900
VERIFIED='Exact protected release verified on the live employee domain.'

def verified_deploy_log(text):
    return VERIFIED in (text or '')

def decide(sha, tip, last_success, now, event, min_interval=MIN_INTERVAL):
    if sha!=tip: return 'skip', 0
    if event=='workflow_dispatch' or not last_success: return 'deploy', 0
    wait=int(min_interval-(now-last_success))
    if wait>0: return 'wait', wait
    return 'deploy', 0
