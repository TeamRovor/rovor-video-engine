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
    def test_superseded_sha_is_skipped_and_current_tip_is_requested_immediately(self):
        sha, tip = 'a'*40, 'b'*40
        self.assertEqual(batch.decide(sha, tip), 'skip')
        self.assertEqual(batch.decide(tip, tip), 'deploy')

    def test_runner_cannot_reset_vps_interval_from_skipped_workflows(self):
        workflow=(Path(__file__).resolve().parents[1]/'.github/workflows/deploy-private-hud-cloudflare.yml').read_text()
        deploy=workflow.split('  deploy-vps:',1)[1]
        self.assertIn("batch.decide(sha,main_tip())=='skip'",deploy)
        self.assertNotIn('last_success()',deploy)
        self.assertNotIn('time.sleep(wait)',deploy)
        self.assertIn('730+batch.MIN_INTERVAL',deploy)

if __name__=='__main__':
    unittest.main()
