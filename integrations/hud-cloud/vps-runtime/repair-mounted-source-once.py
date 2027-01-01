#!/usr/bin/env python3
"""One-time, explicit administrator recovery of missing exact source mount trees.
Never writes the live DB, config, deployed revision, system services, or credentials.
Run only through a separately authorized, pinned host connection.
"""
import importlib.util
import os
from pathlib import Path
import subprocess
import sys

REVIEWED = '5bf43f2fa49ed145bc4beae21614355bcc98c048'
ROOT = Path('/opt/rovor/runtime/hud-releases')
HELPER = Path('integrations/hud-cloud/vps-runtime/deploy-reviewed-release.py')

def load_reviewed(root=ROOT):
    candidate=root/REVIEWED
    source=candidate/HELPER
    if (candidate.is_symlink() or not source.is_file() or source.is_symlink() or
        (candidate/'.vps-prepared').read_text().strip()!=REVIEWED):
        raise RuntimeError('reviewed_candidate_not_prepared')
    def git(*args):
        return subprocess.check_output(['git','-C',str(candidate),*args],stderr=subprocess.DEVNULL,timeout=20)
    if git('rev-parse','HEAD').decode().strip()!=REVIEWED or git('show',REVIEWED+':'+str(HELPER))!=source.read_bytes():
        raise RuntimeError('reviewed_candidate_not_exact')
    spec=importlib.util.spec_from_file_location('rovor_reviewed_mount_repair',source)
    module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
    return module,candidate

def recover(module,candidate,mode):
    if mode not in ('diagnose','recover'):raise RuntimeError('operation_invalid')
    module.eligible_release(REVIEWED)
    candidate_root=candidate/'integrations/hud-cloud'
    for entry in ('railway-worker.mjs','omniroute-door.mjs'):
        module.graph_digest(candidate_root,entry)
    for label,container,entry in (('worker',module.WORKER,'railway-worker.mjs'),('owner',module.OWNER,'omniroute-door.mjs')):
        source=module.mount_source(container)
        try:
            module.graph_digest(source,entry)
            print(label+'_graph_verified',flush=True)
            continue
        except module.Fail as error:
            if str(error)!='worker_dependency_missing':raise
        root=module.release_mount_path(source)
        if root is None or root.exists() or root.is_symlink() or Path(source).resolve()!=root/'integrations/hud-cloud':
            print(label+'_mount_partial_or_unknown',flush=True)
            return False
        if not module.ancestor(root.name,REVIEWED):
            print(label+'_ancestor_unverified',flush=True)
            return False
        print(label+'_missing_exact_ancestor',flush=True)
        if mode=='recover':
            module.recover_missing_mounted_release(source,entry,REVIEWED)
            module.graph_digest(source,entry)
            marker=root/module.RESTORED_MOUNT
            if not marker.is_file() or marker.read_text().strip()!=root.name:
                print(label+'_remount_marker_unverified',flush=True)
                return False
            print(label+'_graph_restored_and_verified',flush=True)
    if mode=='recover':print('exact_mount_recovery_complete',flush=True)
    return True

if __name__=='__main__':
    try:
        if os.geteuid()!=0 or len(sys.argv)!=2:raise RuntimeError('operation_invalid')
        module,candidate=load_reviewed()
        if not recover(module,candidate,sys.argv[1]):sys.exit(2)
    except Exception:
        print('mount_repair_not_completed',flush=True)
        sys.exit(1)
