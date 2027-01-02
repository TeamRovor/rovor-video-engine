import importlib.util
import tempfile
import unittest
import json
import os
import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / 'integrations/hud-cloud/vps-runtime/deploy-reviewed-release.py'
SPEC = importlib.util.spec_from_loader('deploy_release_fixture', loader=None)
release = importlib.util.module_from_spec(SPEC)
# Load functions, not the script's command runner.
exec(compile(SCRIPT.read_text(), str(SCRIPT), 'exec'), release.__dict__)

class TestReleaseAncestry(unittest.TestCase):
    def test_reviewed_ancestor_advances_without_downgrade(self):
        old, chosen, tip, side = ('a'*40, 'b'*40, 'c'*40, 'd'*40)
        order = [old, chosen, tip]
        def compare(path):
            lhs, rhs = path.removeprefix('/compare/').split('?')[0].split('...')
            good = lhs in order and rhs in order and order.index(lhs)<order.index(rhs)
            return {'status':'ahead' if good else 'diverged', 'base_commit':{'sha':lhs}, 'merge_base_commit':{'sha':lhs if good else old}}
        original = (release.ROOT,release.head,release.api)
        try:
            with tempfile.TemporaryDirectory() as tmp:
                release.ROOT=Path(tmp); release.head=lambda:tip;release.api=compare
                marker=release.ROOT/'current-hud-release';marker.write_text(old)
                release.eligible_release(chosen)
                release.eligible_release(tip)
                with self.assertRaises(release.Fail):release.eligible_release(side)
                marker.write_text(tip)
                with self.assertRaises(release.Fail):release.eligible_release(chosen)
        finally:release.ROOT,release.head,release.api=original

class TestReleaseApi(unittest.TestCase):
    def test_existing_read_only_token_is_reused_and_path_is_fixed(self):
        from unittest.mock import patch
        class Reply:
            def __enter__(self):return self
            def __exit__(self,*args):return False
            def read(self):return b'{"id":123}'
        calls=[]
        class Opener:
            def open(self,req,timeout):
                calls.append((req,timeout))
                return Reply()
        original=release._READ_TOKEN
        try:
            release._READ_TOKEN=None
            with tempfile.TemporaryDirectory() as tmp,patch.object(release,'ROOT',Path(tmp)),patch.object(release,'command',return_value='fixture_read_token_123456789') as mint,patch.object(release.urllib.request,'build_opener',return_value=Opener()) as opener:
                (Path(tmp)/'current-hud-release').write_text('a'*40)
                self.assertEqual(release.api('/actions/runs/123'),{'id':123})
                self.assertEqual(release.api('/actions/runs/123/jobs?per_page=100'),{'id':123})
                self.assertEqual(mint.call_count,1)
                self.assertIn('mintGithubReadToken',mint.call_args.args[0][3])
                for req,timeout in calls:
                    self.assertEqual(req.get_header('Authorization'),'Bearer fixture_read_token_123456789')
                    self.assertTrue(req.full_url.startswith(release.GITHUB+'/actions/runs/'))
                    self.assertEqual(req.get_method(),'GET')
                self.assertIsInstance(opener.call_args.args[0],release.NoRedirect)
                with self.assertRaises(release.Fail):release.api('//attacker.invalid')
                self.assertEqual(len(calls),2)
        finally:release._READ_TOKEN=original

class TestHealthRetry(unittest.TestCase):
    def test_transient_timeout_does_not_skip_remaining_exact_checks(self):
        original_command,original_sleep=release.command,release.time.sleep
        calls=[]
        def command(args,timeout,check):
            calls.append(args)
            self.assertEqual(timeout,15);self.assertFalse(check)
            # The same exact local release marker and public domain readback
            # are required every attempt; a timeout never returns success.
            self.assertIn('data-rovor-release',args[-1]);self.assertIn('employees.rovordigital.com/api/hud/workforce/status',args[-1])
            if len(calls)==1:raise release.Fail('command_unavailable')
            return len(calls)==3
        try:
            release.command=command;release.time.sleep=lambda _:None
            self.assertTrue(release.health('a'*40));self.assertEqual(len(calls),3)
            release.command=lambda *args,**kwargs: (_ for _ in ()).throw(release.Fail('command_unavailable'))
            self.assertFalse(release.health('a'*40))
        finally:release.command=original_command;release.time.sleep=original_sleep

class TestExactActivation(unittest.TestCase):
    def test_health_rejects_stale_local_or_public_release_even_if_status_is_200(self):
        from unittest.mock import patch
        expected,old='a'*40,'b'*40
        cases=[(expected,expected,expected,200,True),(old,expected,expected,200,False),
               (expected,old,expected,200,False),(expected,expected,old,200,False),
               (expected,expected,expected,503,False)]
        with tempfile.TemporaryDirectory() as tmp:
            config=Path(tmp)/'config.json'
            config.write_text(json.dumps({'HUD_READER_TOKEN':'fixture'}))
            for running,local,public,status,healthy in cases:
                with self.subTest(running=running,local=local,public=public,status=status):
                    def command(args,timeout,check):
                        code=args[-1].replace('/private/runtime-config.json',str(config))
                        responses={ 'http://127.0.0.1:18331/':[200,'data-rovor-release="'+local+'"'],
                                    'https://employees.rovordigital.com/':[200,'data-rovor-release="'+public+'"'],
                                    'https://employees.rovordigital.com/api/hud/workforce/status':[status,'{}']}
                        mock='const replies='+json.dumps(responses)+';globalThis.fetch=async url=>new Response(replies[url][1],{status:replies[url][0]});'
                        result=subprocess.run(['node','--input-type=module','-e',mock+code],
                            env={**os.environ,'ROVOR_HUD_RELEASE_SHA':running},capture_output=True,timeout=5)
                        return result.returncode==0
                    with patch.object(release,'command',side_effect=command),patch.object(release.time,'sleep'):
                        self.assertEqual(release.health(expected),healthy)
        with patch.object(release,'command') as command:
            self.assertFalse(release.health('invalid'))
            command.assert_not_called()

    def test_post_commit_cleanup_failure_never_rolls_back_healthy_runtime(self):
        from unittest.mock import patch
        old,new='a'*40,'b'*40
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp); directory=root/'hud-releases'/new;directory.mkdir(parents=True)
            marker=root/'current-hud-release';marker.write_text(old)
            with patch.object(release,'ROOT',root),patch.object(release,'tool',return_value='0'),patch.object(release,'eligible_release'),patch.object(release,'mount_source',return_value=str(directory)),patch.object(release,'graph_digest',return_value='same'),patch.object(release,'command',return_value='') as docker,patch.object(release,'health',return_value=True),patch.object(release,'install_deployer',side_effect=OSError('refresh failed')),patch.object(release,'retain',side_effect=OSError('cleanup failed')):
                release.activate(directory,new,123)
            self.assertEqual(marker.read_text(),new)
            self.assertTrue((root/release.LAST_ACTIVATION).is_file())
            commands=[c.args[0] for c in docker.call_args_list]
            runtime=[c for c in commands if c[:5]==['docker','run','-d','--name',release.HUD]]
            self.assertEqual(len(runtime),1)
            self.assertEqual(runtime[0][runtime[0].index('--cpus')+1],'0.8')
            self.assertEqual(runtime[0][runtime[0].index('--memory')+1],'384m')
            self.assertEqual(runtime[0][runtime[0].index('--restart')+1],'unless-stopped')
            self.assertIn('--read-only',runtime[0])
            self.assertIn(['docker','unpause',release.WORKER],commands)
            self.assertFalse(any(c[:3]==['docker','rm','-f'] or c[:2]==['docker','start'] for c in commands))

    def test_failed_marker_publication_rolls_back_containers_and_pacing(self):
        from unittest.mock import patch
        old,new='a'*40,'b'*40
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);directory=root/'hud-releases'/new;directory.mkdir(parents=True)
            marker=root/'current-hud-release';marker.write_text(old)
            stamp=root/release.LAST_ACTIVATION;stamp.write_text('1000')
            actual=release.atomic_text
            def atomic(path,value):
                if path==marker:raise OSError('marker unavailable')
                actual(path,value)
            with patch.object(release,'ROOT',root),patch.object(release,'tool',return_value='0'),patch.object(release,'eligible_release'),patch.object(release,'mount_source',return_value=str(directory)),patch.object(release,'graph_digest',return_value='same'),patch.object(release,'command',return_value='') as docker,patch.object(release,'health',return_value=True),patch.object(release,'atomic_text',side_effect=atomic),patch.object(release,'install_deployer') as install,patch.object(release,'retain') as retain:
                with self.assertRaises(OSError):release.activate(directory,new,123)
            self.assertEqual(marker.read_text(),old)
            self.assertEqual(stamp.read_text(),'1000')
            commands=[c.args[0] for c in docker.call_args_list]
            self.assertIn(['docker','rm','-f',release.HUD],commands)
            self.assertIn(['docker','start',release.HUD],commands)
            install.assert_not_called();retain.assert_not_called()

class TestReleaseQueue(unittest.TestCase):
    def test_waiting_newer_release_does_not_block_tested_ancestor(self):
        newer, older = ('c'*40, 'b'*40)
        calls=[]
        original=(release.SPOOL,release.ROOT,release.verify,release.prepare,release.activate,release.health,release.status)
        try:
            with tempfile.TemporaryDirectory() as tmp:
                spool=Path(tmp)/'spool'; pending=spool/'pending'; pending.mkdir(parents=True)
                (pending/(older+'.json')).write_text(json.dumps({'sha':older,'run_id':11}))
                newer_path=pending/(newer+'.json'); newer_path.write_text(json.dumps({'sha':newer,'run_id':12}))
                os.utime(pending/(older+'.json'), (1,1)); os.utime(newer_path, (2,2))
                release.SPOOL=spool; release.ROOT=Path(tmp)/'root'; release.ROOT.mkdir()
                def verify(sha,rid):
                    calls.append(('verify',sha,rid))
                    if sha==newer: raise release.Wait('safety_checks_pending')
                release.verify=verify
                release.prepare=lambda sha,rid: calls.append(('prepare',sha,rid)) or Path(tmp)/'release'
                release.activate=lambda rel,sha,rid: calls.append(('activate',sha,rid))
                release.health=lambda sha: True
                statuses=[]
                release.status=lambda sha,rid,state,reason=None: statuses.append((sha,state,reason))
                release.main()
                self.assertEqual(calls,[('verify',newer,12),('verify',older,11),('prepare',older,11),('activate',older,11)])
                self.assertIn((newer,'waiting_idle','safety_checks_pending'), statuses)
                self.assertIn((older,'complete',None), statuses)
                self.assertTrue((pending/(newer+'.json')).is_file())
                self.assertFalse((pending/(older+'.json')).is_file())
        finally:
            release.SPOOL,release.ROOT,release.verify,release.prepare,release.activate,release.health,release.status=original

    def test_minimum_interval_holds_a_healthy_live_release(self):
        live, newer = ('a'*40, 'b'*40)
        calls=[]
        original=(release.SPOOL,release.ROOT,release.verify,release.prepare,release.activate,release.health,release.status,release.time.time)
        try:
            with tempfile.TemporaryDirectory() as tmp:
                spool=Path(tmp)/'spool'; pending=spool/'pending'; pending.mkdir(parents=True)
                (pending/(newer+'.json')).write_text(json.dumps({'sha':newer,'run_id':21}))
                root=Path(tmp)/'root'; root.mkdir()
                (root/'current-hud-release').write_text(live)
                (root/release.LAST_ACTIVATION).write_text('1000')
                release.SPOOL=spool; release.ROOT=root
                release.time.time=lambda: 1000+release.MIN_DEPLOY_INTERVAL-1
                release.verify=lambda sha,rid: calls.append(('verify',sha,rid))
                release.prepare=lambda sha,rid: calls.append(('prepare',sha,rid)) or Path(tmp)/'release'
                release.activate=lambda rel,sha,rid: calls.append(('activate',sha,rid))
                release.health=lambda sha: True
                statuses=[]
                release.status=lambda sha,rid,state,reason=None: statuses.append((sha,state,reason))
                from unittest.mock import patch
                with patch.object(release,'ancestor',return_value=False):
                    release.main()
                self.assertEqual(calls,[])
                self.assertEqual(statuses,[(newer,'waiting_idle','deploy_interval')])
                self.assertTrue((pending/(newer+'.json')).is_file())
        finally:
            release.SPOOL,release.ROOT,release.verify,release.prepare,release.activate,release.health,release.status,release.time.time=original

    def test_healthy_grace_waits_briefly_for_newer_main_and_then_prefers_exact_tip(self):
        from unittest.mock import patch
        live,older,tip=('a'*40,'b'*40,'c'*40)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'root';root.mkdir();(root/'current-hud-release').write_text(live)
            (root/release.LAST_ACTIVATION).write_text('1000')
            spool=Path(tmp)/'spool';pending=spool/'pending';pending.mkdir(parents=True)
            old_path=pending/(older+'.json');old_path.write_text(json.dumps({'sha':older,'run_id':11}))
            statuses=[]
            with patch.object(release,'ROOT',root),patch.object(release,'SPOOL',spool),patch.object(release,'retain'),patch.object(release,'refresh_installed_deployer'),patch.object(release,'health',return_value=True),patch.object(release,'head',return_value=tip),patch.object(release,'verify'),patch.object(release,'prepare',return_value=root),patch.object(release,'activate') as activate,patch.object(release,'status',side_effect=lambda sha,rid,state,reason=None:statuses.append((sha,state,reason))),patch.object(release.time,'time',return_value=1000+release.MIN_DEPLOY_INTERVAL+87):
                release.main();activate.assert_not_called()
                self.assertIn((older,'waiting_idle','coalescing_newer_main'),statuses)
                # The latest exact request arrives after its checks. An older
                # retried file having a newer mtime must not win the queue.
                new_path=pending/(tip+'.json');new_path.write_text(json.dumps({'sha':tip,'run_id':12}))
                os.utime(new_path,(1,1));os.utime(old_path,(2,2))
                release.main();activate.assert_called_once_with(root,tip,12)
                self.assertTrue(old_path.is_file());self.assertFalse(new_path.is_file())
    def test_newer_main_grace_cannot_starve_an_approved_older_release(self):
        from unittest.mock import patch
        live,older,tip=('a'*40,'b'*40,'c'*40)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'root';root.mkdir();(root/'current-hud-release').write_text(live)
            (root/release.LAST_ACTIVATION).write_text('1000')
            spool=Path(tmp)/'spool';pending=spool/'pending';pending.mkdir(parents=True)
            (pending/(older+'.json')).write_text(json.dumps({'sha':older,'run_id':11}))
            with patch.object(release,'ROOT',root),patch.object(release,'SPOOL',spool),patch.object(release,'retain'),patch.object(release,'refresh_installed_deployer'),patch.object(release,'health',return_value=True),patch.object(release,'head',return_value=tip),patch.object(release,'verify'),patch.object(release,'prepare',return_value=root),patch.object(release,'status'),patch.object(release,'activate') as activate,patch.object(release.time,'time',return_value=1000+release.MIN_DEPLOY_INTERVAL+release.COALESCE_GRACE+1):
                release.main();activate.assert_called_once_with(root,older,11)
    def test_newly_verified_tip_arriving_during_staging_respects_bounded_grace(self):
        from unittest.mock import patch
        live,older,tip=('a'*40,'b'*40,'c'*40)
        grace_start=1000+release.MIN_DEPLOY_INTERVAL
        grace_end=grace_start+release.COALESCE_GRACE
        for name, healthy, start, staged, defer in (
            ('healthy within grace', True, grace_start, grace_start, True),
            ('healthy after grace', True, grace_end+1, grace_end+1, False),
            ('grace expires during staging', True, grace_start, grace_end+1, False),
            ('unhealthy within grace', False, grace_start, grace_start, False),
        ):
            with self.subTest(name=name), tempfile.TemporaryDirectory() as tmp:
                root=Path(tmp)/'root';root.mkdir();(root/'current-hud-release').write_text(live)
                (root/release.LAST_ACTIVATION).write_text('1000')
                spool=Path(tmp)/'spool';pending=spool/'pending';pending.mkdir(parents=True)
                old_path=pending/(older+'.json');old_path.write_text(json.dumps({'sha':older,'run_id':11}))
                new_path=pending/(tip+'.json')
                clock=[start]
                def stage(sha,rid):
                    new_path.write_text(json.dumps({'sha':tip,'run_id':12}))
                    clock[0]=staged
                    return root
                statuses=[]
                with patch.object(release,'ROOT',root),patch.object(release,'SPOOL',spool),patch.object(release,'retain'),patch.object(release,'refresh_installed_deployer'),patch.object(release,'health',return_value=healthy),patch.object(release,'head',side_effect=[older,tip]),patch.object(release,'ancestor',return_value=True),patch.object(release,'verify'),patch.object(release,'prepare',side_effect=stage),patch.object(release,'activate') as activate,patch.object(release,'status',side_effect=lambda sha,rid,state,reason=None:statuses.append((sha,state,reason))),patch.object(release.time,'time',side_effect=lambda:clock[0]):
                    release.main()
                    if defer:
                        activate.assert_not_called()
                        self.assertIn((older,'waiting_idle','newer_verified_release_pending'),statuses)
                        self.assertTrue(old_path.is_file())
                    else:
                        activate.assert_called_once_with(root,older,11)
                        self.assertIn((older,'complete',None),statuses)
                        self.assertFalse(old_path.is_file())
                    self.assertTrue(new_path.is_file())
    def test_healthy_descendant_coalesces_only_independently_verified_older_request(self):
        from unittest.mock import patch
        old,live,newer,unknown=('a'*40,'b'*40,'c'*40,'d'*40)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'root';root.mkdir()
            (root/'current-hud-release').write_text(live)
            (root/release.LAST_ACTIVATION).write_text('1000')
            spool=Path(tmp)/'spool';pending=spool/'pending';pending.mkdir(parents=True)
            for sha,rid in [(old,1),(newer,2),(unknown,3)]:
                (pending/(sha+'.json')).write_text(json.dumps({'sha':sha,'run_id':rid}))
            statuses=[]
            def verify(sha,rid):
                if sha==unknown: raise release.Wait('github_verification_unavailable')
            with patch.object(release,'ROOT',root),patch.object(release,'SPOOL',spool),patch.object(release,'retain'),patch.object(release,'refresh_installed_deployer'),patch.object(release.time,'time',return_value=1001),patch.object(release,'health',return_value=True),patch.object(release,'ancestor',side_effect=lambda sha,tip:sha in (old,unknown) and tip==live),patch.object(release,'verify_protected_run',side_effect=verify),patch.object(release,'status',side_effect=lambda sha,rid,state,reason=None:statuses.append((sha,state,reason))),patch.object(release,'activate') as activate:
                release.main()
                activate.assert_not_called()
            self.assertIn((old,'superseded','included_in_live_descendant'),statuses)
            self.assertIn((newer,'waiting_idle','deploy_interval'),statuses)
            self.assertIn((unknown,'waiting_idle','deploy_interval'),statuses)
            self.assertFalse((pending/(old+'.json')).exists())
            self.assertTrue((pending/(newer+'.json')).exists())
            self.assertTrue((pending/(unknown+'.json')).exists())

    def test_late_older_protected_run_gets_exact_healthy_descendant_proof(self):
        from unittest.mock import patch
        old,live,side=('a'*40,'b'*40,'c'*40)
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'root';root.mkdir();(root/'current-hud-release').write_text(live)
            (root/release.LAST_ACTIVATION).write_text('1000')
            spool=Path(tmp)/'spool';pending=spool/'pending';pending.mkdir(parents=True)
            for sha,rid in [(old,1),(side,2)]:
                (pending/(sha+'.json')).write_text(json.dumps({'sha':sha,'run_id':rid}))
            statuses=[]
            with patch.object(release,'ROOT',root),patch.object(release,'SPOOL',spool),patch.object(release,'retain'),patch.object(release,'refresh_installed_deployer'),patch.object(release.time,'time',return_value=1000+release.MIN_DEPLOY_INTERVAL+release.COALESCE_GRACE+1),patch.object(release,'head',return_value=live),patch.object(release,'health',return_value=True),patch.object(release,'ancestor',side_effect=lambda sha,tip:sha==old and tip==live),patch.object(release,'verify',side_effect=release.Fail('superseded_by_main')),patch.object(release,'verify_protected_run') as proof,patch.object(release,'status',side_effect=lambda sha,rid,state,reason=None:statuses.append((sha,state,reason))),patch.object(release,'activate') as activate:
                release.main()
                proof.assert_called_once_with(old,1)
                activate.assert_not_called()
            self.assertIn((old,'superseded','included_in_live_descendant'),statuses)
            self.assertIn((side,'superseded','superseded_by_main'),statuses)
            self.assertFalse((pending/(old+'.json')).exists())
            self.assertFalse((pending/(side+'.json')).exists())

class TestReleaseRetention(unittest.TestCase):
    def test_retain_keeps_live_mounted_and_newest_rollbacks_only(self):
        original=(release.ROOT, release.command)
        try:
            with tempfile.TemporaryDirectory() as tmp:
                root=Path(tmp); releases=root/'hud-releases'; releases.mkdir()
                live, mounted, newest, older, stale=('a'*40,'b'*40,'c'*40,'d'*40,'e'*40)
                for i,sha in enumerate((stale, older, mounted, newest, live)):
                    path=releases/sha; path.mkdir(); os.utime(path,(i+1,i+1))
                    (path/'.vps-prepared').write_text(sha)
                for i in range(5):
                    backup=releases/f'pre-{live}-{i}-{i}.sqlite'; backup.write_bytes(b'x'); os.utime(backup,(i+1,i+1))
                (root/'current-hud-release').write_text(live)
                release.ROOT=root
                removed=[]
                def command(args, timeout=90, check=True):
                    if args[:3]==['docker','inspect','--format'] and args[-1]==release.WORKER:
                        return str(releases/mounted/'integrations/hud-cloud')
                    if args[:3]==['docker','inspect','--format']:
                        if args[-1]==release.OWNER:return str(root/'bootstrap'/'omniroute-door.mjs')
                        return str(releases/live/'integrations/hud-cloud')
                    if args[:4]==['docker','ps','-a','--filter']:
                        return '\n'.join(f'2026-12-31 0{n}:00:00 +0000 UTC\trovor-hud-rollback-{n}' for n in range(10,16))
                    if args[:3]==['docker','rm','-f']:
                        removed.append(args[3]); return True
                    raise AssertionError(args)
                release.command=command
                release.retain()
                self.assertTrue((releases/live).is_dir())
                self.assertTrue((releases/mounted).is_dir())
                self.assertTrue((releases/newest).is_dir())
                self.assertTrue((releases/older).is_dir())
                self.assertFalse((releases/stale).exists())
                self.assertEqual(len(list(releases.glob('pre-*.sqlite'))), 3)
                self.assertEqual(removed, ['rovor-hud-rollback-12','rovor-hud-rollback-11','rovor-hud-rollback-10'])
        finally:
            release.ROOT, release.command=original

class TestMountedSourceRecovery(unittest.TestCase):
    def test_retention_keeps_deep_owner_file_and_retained_rollback_mounts(self):
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp); releases=root/'hud-releases';releases.mkdir()
            old,stale,rollback,worker,live=('a'*40,'b'*40,'c'*40,'d'*40,'e'*40)
            for i,sha in enumerate((old,stale,rollback,worker,live)):
                path=releases/sha;path.mkdir();os.utime(path,(i+1,i+1))
            (root/'current-hud-release').write_text(live)
            mounts={release.OWNER:releases/old/'integrations/hud-cloud/omniroute-door.mjs',
                    release.WORKER:releases/worker/'integrations/hud-cloud',
                    release.HUD:releases/live,
                    'rovor-hud-rollback-12':releases/rollback}
            with patch.object(release,'ROOT',root),patch.object(release,'rollback_containers',return_value=['rovor-hud-rollback-12']),patch.object(release,'inspect_mount',side_effect=lambda name,dest:str(mounts[name])):
                release.retain()
            for sha in (old,rollback,worker,live):self.assertTrue((releases/sha).is_dir(),sha)
            self.assertFalse((releases/stale).exists())

    def test_unconfirmed_mount_inspection_does_not_delete_release_or_backup(self):
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);releases=root/'hud-releases';releases.mkdir()
            dirs=[releases/(str(i)*40) for i in range(1,7)]
            for path in dirs:path.mkdir()
            backups=[releases/('pre-'+str(i)+'.sqlite') for i in range(5)]
            for path in backups:path.write_bytes(b'fixture')
            with patch.object(release,'ROOT',root),patch.object(release,'rollback_containers',return_value=[]),patch.object(release,'inspect_mount',side_effect=release.Fail('worker_mount_missing')):
                with self.assertRaises(release.Fail):release.retain()
            self.assertTrue(all(p.exists() for p in dirs+backups))

    def test_missing_mounted_exact_ancestor_is_restored_without_restart(self):
        from unittest.mock import patch
        old,new='a'*40,'b'*40
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);releases=root/'hud-releases';releases.mkdir()
            source=releases/old/'integrations/hud-cloud'
            def command(args,timeout=90,check=True):
                if args[:2]==['git','clone']:
                    modules=Path(args[-1])/'integrations/hud-cloud';modules.mkdir(parents=True)
                    (modules/'omniroute-door.mjs').write_text("import {x} from './dependency.mjs';")
                    (modules/'dependency.mjs').write_text('export const x=1;')
                if 'rev-parse' in args:return old
                return ''
            with patch.object(release,'ROOT',root),patch.object(release,'mount_source',return_value=str(source)),patch.object(release,'ancestor',return_value=True) as ancestor,patch.object(release,'command',side_effect=command) as commands:
                digest=release.mounted_graph_digest(release.OWNER,'omniroute-door.mjs',new)
                self.assertEqual(digest,release.graph_digest(source,'omniroute-door.mjs'))
                ancestor.assert_called_once_with(old,new)
                self.assertTrue((source/'dependency.mjs').is_file())
                self.assertFalse(any(c.args[0][0]=='docker' for c in commands.call_args_list))
                self.assertFalse((releases/old/'.vps-prepared').exists())
                self.assertEqual((releases/old/release.RESTORED_MOUNT).read_text(),old)
                self.assertEqual(release.mounted_graph_state(release.OWNER,'omniroute-door.mjs',new),(digest,True))

    def test_restored_bind_is_recreated_even_when_candidate_graph_is_identical(self):
        from unittest.mock import patch
        old,new='a'*40,'b'*40
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);oldroot=root/'hud-releases'/old;directory=root/'hud-releases'/new
            modules=oldroot/'integrations/hud-cloud';modules.mkdir(parents=True);directory.mkdir(parents=True)
            (oldroot/release.RESTORED_MOUNT).write_text(old)
            (root/'current-hud-release').write_text(old)
            with patch.object(release,'ROOT',root),patch.object(release,'tool',return_value='0'),patch.object(release,'eligible_release'),patch.object(release,'mount_source',return_value=str(modules)),patch.object(release,'graph_digest',return_value='same'),patch.object(release,'command',return_value='') as docker,patch.object(release,'health',return_value=True),patch.object(release,'worker_ready',return_value=True),patch.object(release,'compose_update') as update,patch.object(release,'install_deployer'),patch.object(release,'retain'):
                release.activate(directory,new,123)
                self.assertEqual([c.args[0] for c in update.call_args_list],['worker','owner-console'])
                self.assertIn(['docker','stop','-t','15',release.WORKER],[c.args[0] for c in docker.call_args_list])
                self.assertEqual((root/'current-hud-release').read_text(),new)

    def test_changed_service_is_force_recreated_with_exact_release_bind(self):
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);directory=root/'hud-releases'/('a'*40);directory.mkdir(parents=True)
            (root/'worker-local-hud.override.yml').write_text('services: {}\n')
            with patch.object(release,'ROOT',root),patch.object(release,'command',return_value='') as docker:
                backups={};release.compose_update('worker',directory,backups)
                self.assertEqual(backups['worker'],b'services: {}\n')
                self.assertIn(str(directory/'integrations/hud-cloud')+':/app:ro',(root/'worker-local-hud.override.yml').read_text())
                self.assertEqual(docker.call_args.args[0][-5:],['up','-d','--no-deps','--force-recreate','worker'])

    def test_recovery_refuses_unproved_ancestor_and_partial_existing_tree(self):
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);releases=root/'hud-releases';releases.mkdir()
            old,new='a'*40,'b'*40;source=releases/old/'integrations/hud-cloud'
            with patch.object(release,'ROOT',root),patch.object(release,'ancestor',return_value=False),patch.object(release,'command') as command:
                with self.assertRaises(release.Fail):release.recover_missing_mounted_release(str(source),'railway-worker.mjs',new)
                command.assert_not_called()
                source.mkdir(parents=True)
                with self.assertRaises(release.Fail):release.recover_missing_mounted_release(str(source),'railway-worker.mjs',new)
                command.assert_not_called()

class TestReleaseReceiver(unittest.TestCase):
    def test_pending_retry_cannot_be_confused_with_old_terminal_status(self):
        receiver=SCRIPT.with_name('release-receiver.py').read_text()
        sha='a'*40
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp); (root/'status').mkdir(); (root/'pending').mkdir()
            file=root/'status'/(sha+'.json');file.write_text(json.dumps({'sha':sha,'run_id':10,'state':'failed'}))
            pending=root/'pending'/(sha+'.json');pending.write_text(json.dumps({'sha':sha,'run_id':10}))
            runner=receiver.replace('Path("/var/lib/rovor-hud-release")','Path('+repr(str(root))+')')
            def status():
                return json.loads(subprocess.check_output([sys.executable,'-c',runner],env={**os.environ,'SSH_ORIGINAL_COMMAND':'status '+sha},text=True))
            self.assertEqual(status(),{'sha':sha,'state':'pending','run_id':10})
            file.write_text(json.dumps({'sha':sha,'run_id':10,'state':'staging'}));self.assertEqual(status()['state'],'staging')
            file.write_text(json.dumps({'sha':sha,'run_id':10,'state':'complete'}));pending.unlink();self.assertEqual(status()['state'],'complete')



class TestOmniRouteHostRecovery(unittest.TestCase):
    def setUp(self):
        from unittest.mock import patch
        self.patch=patch
        self.temp=tempfile.TemporaryDirectory()
        self.state=Path(self.temp.name)/'health.json'
        self.cid='a'*64
        self.started='2027-01-02T04:00:00.123456789Z'
        self.sample=(self.cid,self.started)
        self.ext=patch.object(release,'external_omniroute_guard',return_value=False)
        self.read=patch.object(release,'unhealthy_omniroute',side_effect=lambda:self.sample)
        self.cmd=patch.object(release,'command',return_value='')
        self.external=self.ext.start()
        self.reads=self.read.start()
        self.calls=self.cmd.start()
        self.addCleanup(self.cmd.stop);self.addCleanup(self.read.stop);self.addCleanup(self.ext.stop);self.addCleanup(self.temp.cleanup)
    def tick(self,at):
        return release.omniroute_recovery_tick(self.state,at)
    def test_sustained_same_generation_and_cooldown(self):
        for at in (100,130,160,190):
            self.assertEqual(self.tick(at),'observing')
        self.calls.assert_not_called()
        self.assertEqual(self.tick(220),'restart_requested')
        self.calls.assert_called_once_with(['docker','restart','--time','10',self.cid],timeout=25)
        self.assertEqual(json.loads(self.state.read_text())['attempt'],220)
        self.assertEqual(self.tick(250),'cooldown')
        self.assertEqual(self.calls.call_count,1)
    def test_no_restart_on_healthy_unknown_starting_or_stopped_and_gap(self):
        self.assertEqual(self.tick(100),'observing')
        self.sample=None
        self.assertEqual(self.tick(130),'not_unhealthy')
        self.sample=(self.cid,self.started)
        self.assertEqual(self.tick(160),'observing')
        self.assertEqual(self.tick(280),'observing') # missed timer: not continuous evidence
        self.calls.assert_not_called()
    def test_generation_change_and_final_read_race_never_restart(self):
        for at in (100,130,160,190):self.tick(at)
        self.sample=('b'*64,self.started)
        self.assertEqual(self.tick(220),'observing')
        for at in (250,280,310):self.tick(at)
        self.reads.side_effect=[self.sample,None]
        self.assertEqual(self.tick(340),'changed')
        self.calls.assert_not_called()
    def test_external_guard_prevents_duplicate_and_corrupt_state_cools_down(self):
        self.external.return_value=True
        self.assertEqual(self.tick(100),'external_guard')
        self.reads.assert_not_called()
        self.external.return_value=False
        self.state.write_text('not json')
        for at in (100,130,160,190):self.tick(at)
        self.assertEqual(self.tick(220),'cooldown')
        self.calls.assert_not_called()
    def test_failed_restart_is_recorded_and_not_replayed(self):
        for at in (100,130,160,190):self.tick(at)
        self.calls.side_effect=release.Fail('command_unavailable')
        self.assertEqual(self.tick(220),'restart_unconfirmed')
        self.assertEqual(self.tick(250),'cooldown')
        self.assertEqual(self.calls.call_count,1)
    def test_exact_docker_health_contract(self):
        self.read.stop()
        expected=self.cid+'|'+self.started+'|running|unhealthy|8|unless-stopped'
        for response in (expected.replace('unhealthy','healthy'),expected.replace('running','exited'),
                         expected.replace('unhealthy','starting'),expected.replace('|8|','|7|'),
                         expected.replace('unless-stopped','no'),expected.replace(self.cid,'invalid'),'', 'malformed'):
            self.calls.return_value=response
            self.assertIsNone(release.unhealthy_omniroute())
        self.calls.return_value=expected
        self.assertEqual(release.unhealthy_omniroute(),(self.cid,self.started))
        self.calls.assert_called_with(['docker','inspect','--format', '{{.Id}}|{{.State.StartedAt}}|{{.State.Status}}|{{.State.Health.Status}}|{{.State.Health.FailingStreak}}|{{.HostConfig.RestartPolicy.Name}}',release.OMNIROUTE_CONTAINER],timeout=5)


class TestOmniRouteRecoveryEntryPoint(unittest.TestCase):
    def test_external_guard_presence_and_unknown_inspection(self):
        from unittest.mock import patch
        with patch.object(release.os,'access',return_value=False),patch.object(release,'command') as command:
            self.assertFalse(release.external_omniroute_guard());command.assert_not_called()
        with patch.object(release.os,'access',return_value=True),patch.object(release,'command') as command:
            command.return_value='{ path='+release.OMNIROUTE_EXTERNAL_GUARD+' ; }'
            self.assertTrue(release.external_omniroute_guard())
            command.return_value='';self.assertFalse(release.external_omniroute_guard())
            command.side_effect=release.Fail('command_unavailable');self.assertTrue(release.external_omniroute_guard())
    def test_recovery_exception_does_not_block_existing_release_cycle(self):
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);(root/'pending').mkdir()
            with patch.object(release,'ROOT',Path('/opt/rovor/runtime')),patch.object(release,'SPOOL',root),patch.object(release,'omniroute_recovery_tick',side_effect=OSError('fixture')) as guard,patch.object(release,'retain') as retain,patch.object(release,'refresh_installed_deployer') as refresh,patch.object(release,'live_sha',return_value=None):
                release.main()
                guard.assert_called_once();retain.assert_called_once();refresh.assert_called_once()

if __name__=='__main__':unittest.main()
