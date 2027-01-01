import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock

SCRIPT = Path(__file__).resolve().parents[1]/'integrations/hud-cloud/vps-runtime/repair-mounted-source-once.py'
SPEC = importlib.util.spec_from_file_location('repair_once',SCRIPT)
repair = importlib.util.module_from_spec(SPEC); SPEC.loader.exec_module(repair)

class Missing(Exception):pass

class TestRepairOnce(unittest.TestCase):
    def fake(self,root,partial=False,ancestor=True):
        worker=Path(root)/('a'*40);owner=Path(root)/('b'*40);candidate=Path(root)/repair.REVIEWED
        if partial:worker.mkdir()
        module=Mock(WORKER='worker',OWNER='owner',Fail=Missing,RESTORED_MOUNT='.vps-restored-mount')
        module.mount_source.side_effect=lambda name:str((worker if name=='worker' else owner)/'integrations/hud-cloud')
        module.release_mount_path.side_effect=lambda s:Path(s).parents[1]
        module.ancestor.return_value=ancestor
        def restore(source,entry,sha):
            worker.mkdir();(worker/module.RESTORED_MOUNT).write_text(worker.name)
        module.recover_missing_mounted_release.side_effect=restore
        def graph(path,entry):
            if Path(path)==worker/'integrations/hud-cloud' and not module.recover_missing_mounted_release.called:raise Missing('worker_dependency_missing')
            return 'verified'
        module.graph_digest.side_effect=graph
        return module,candidate,worker

    def test_diagnose_is_read_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            m,c,w=self.fake(tmp)
            self.assertTrue(repair.recover(m,c,'diagnose'))
            m.recover_missing_mounted_release.assert_not_called()
            self.assertFalse(w.exists())

    def test_recover_only_exact_missing_ancestor(self):
        with tempfile.TemporaryDirectory() as tmp:
            m,c,w=self.fake(tmp)
            self.assertTrue(repair.recover(m,c,'recover'))
            m.recover_missing_mounted_release.assert_called_once_with(str(w/'integrations/hud-cloud'),'railway-worker.mjs',repair.REVIEWED)
            m.ancestor.assert_called_once_with(w.name,repair.REVIEWED)

    def test_partial_or_unproved_mount_never_written(self):
        for partial,ancestor in [(True,True),(False,False)]:
            with tempfile.TemporaryDirectory() as tmp:
                m,c,w=self.fake(tmp,partial,ancestor)
                self.assertFalse(repair.recover(m,c,'recover'))
                m.recover_missing_mounted_release.assert_not_called()

    def test_workflow_is_manual_only_and_credential_scope_is_separate(self):
        workflow=(SCRIPT.parents[3]/'.github/workflows/one-time-vps-mount-repair.yml').read_text()
        self.assertIn('workflow_dispatch:',workflow)
        self.assertNotIn('schedule:',workflow)
        self.assertNotIn('pull_request:',workflow)
        self.assertNotIn('push:',workflow)
        self.assertEqual(workflow.count("github.ref == 'refs/heads/main'"),2)
        self.assertIn('environment: rovor-vps-repair-once-20270101',workflow)
        self.assertIn('StrictHostKeyChecking=yes',workflow)
        self.assertIn('repair_host_identity_unverified',workflow)
        self.assertIn('NumberOfPasswordPrompts=1',workflow)

if __name__=='__main__':unittest.main()
