import importlib.util
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location(
    'release_batch',
    Path(__file__).resolve().parents[1] / 'integrations/hud-cloud/vps-runtime/release-batch.py',
)
batch = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(batch)

class TestReleaseBatch(unittest.TestCase):
    def test_passed_protected_run_is_submitted_even_if_main_advances(self):
        workflow=(Path(__file__).resolve().parents[1]/'.github/workflows/deploy-private-hud-cloudflare.yml').read_text()
        deploy=workflow.split('  deploy-vps:',1)[1]
        self.assertNotIn('main_tip()',deploy)
        self.assertNotIn('batch.decide',deploy)
        self.assertNotIn('Newer main exists',deploy)
        self.assertIn("sent=call('request',json.dumps({'sha':sha,'run_id':rid}).encode())",deploy)
        self.assertIn("included_in_live_descendant",deploy)
        self.assertEqual(batch.MIN_INTERVAL,900)

    def test_runner_cannot_reset_vps_interval_from_skipped_workflows(self):
        workflow=(Path(__file__).resolve().parents[1]/'.github/workflows/deploy-private-hud-cloudflare.yml').read_text()
        deploy=workflow.split('  deploy-vps:',1)[1]
        self.assertNotIn('last_success()',deploy)
        self.assertNotIn('time.sleep(wait)',deploy)
        self.assertIn('730+batch.MIN_INTERVAL',deploy)

    def test_release_reason_is_fixed_and_parent_read_is_nonmutating(self):
        workflow=(Path(__file__).resolve().parents[1]/'.github/workflows/deploy-private-hud-cloudflare.yml').read_text()
        deploy=workflow.split('  deploy-vps:',1)[1]
        for reason in ('command_failed','command_unavailable','active_work_preserved','release_readback_failed','deploy_interval'):
            self.assertEqual(batch.safe_reason(reason),reason)
        for invalid in ('/private/runtime-config.json','secret\nsecond line','unknown_code',[],None):
            self.assertEqual(batch.safe_reason(invalid),'reason_unavailable')
        self.assertIn("prior=call('status '+parent)",deploy)
        self.assertIn("batch.safe_reason(prior.get('reason'))",deploy)
        self.assertIn("batch.safe_reason(result.get('reason'))",deploy)
        self.assertEqual(deploy.count("call('request'"),1)
        self.assertIn('fetch-depth: 2',deploy)

if __name__=='__main__':
    unittest.main()
