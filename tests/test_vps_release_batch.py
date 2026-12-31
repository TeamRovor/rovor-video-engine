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
    def test_superseded_sha_is_skipped_and_interval_waits(self):
        sha, tip = 'a'*40, 'b'*40
        self.assertEqual(batch.decide(sha, tip, 0, 1000, 'push'), ('skip', 0))
        self.assertEqual(batch.decide(tip, tip, 0, 1000, 'push'), ('deploy', 0))
        self.assertEqual(batch.decide(tip, tip, 200, 200+batch.MIN_INTERVAL-5, 'push'), ('wait', 5))
        self.assertEqual(batch.decide(tip, tip, 200, 200+batch.MIN_INTERVAL, 'push'), ('deploy', 0))
        self.assertEqual(batch.decide(tip, tip, 200, 201, 'workflow_dispatch'), ('deploy', 0))
        self.assertTrue(batch.verified_deploy_log('VPS release: complete\nExact protected release verified on the live employee domain.\n'))
        self.assertFalse(batch.verified_deploy_log('Newer main exists; this release is batched into the later deploy.\n'))
        self.assertFalse(batch.verified_deploy_log('Waiting 876 seconds before the next HUD deploy.\nNewer main arrived during the deploy interval; this release is batched.\n'))

if __name__=='__main__':
    unittest.main()
