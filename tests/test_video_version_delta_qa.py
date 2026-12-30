"""Offline frame-delta edge cases (no client media or network)."""
import importlib.util
from pathlib import Path
import unittest
import shutil
import subprocess
import tempfile
import hashlib
p=Path(__file__).resolve().parents[1]/'tools'/'video_version_delta_qa.py'
spec=importlib.util.spec_from_file_location('video_delta_qa',p)
video=importlib.util.module_from_spec(spec)
spec.loader.exec_module(video)

class DeltaQaTests(unittest.TestCase):
    def test_identical_frames(self):
        res=video.compare([bytes([10,20,30])]*3,[bytes([10,20,30])]*3)
        self.assertEqual(res['near_identical_samples'],3)
        self.assertEqual(res['changed_intervals_inclusive'],[])
    def test_distinct_intervals_exact(self):
        a=[bytes([20])*18 for _ in range(9)]
        b=[bytes([20])*18 for _ in range(9)]
        for i in (1,2,6,7,8):b[i]=bytes([200])*18
        d=video.compare(a,b)
        self.assertEqual(d['changed_intervals_inclusive'],[[1,2],[6,8]])
        self.assertEqual(d['near_identical_samples'],4)
    def test_bounded_thresholds(self):
        for v in (0,-1,255,256):
            with self.subTest(v=v),self.assertRaises(ValueError):video.compare([b'\0'],[b'\0'],threshold=v)
    def test_length_fail_closed(self):
        with self.assertRaises(ValueError):video.frame_mae(b'abc',b'ab')
        with self.assertRaises(ValueError):video.compare([b'a'],[b'a',b'a'])
    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'FFmpeg required')
    def test_webm_unknown_frame_count_with_real_decoded_comparison(self):
        with tempfile.TemporaryDirectory() as folder:
            original=Path(folder)/'original.webm'
            revised=Path(folder)/'revised.webm'
            for path,color in ((original,'red'),(revised,'blue')):
                subprocess.run(['ffmpeg','-nostdin','-v','error','-f','lavfi','-i',f'color={color}:s=64x64:r=12:d=2','-c:v','libvpx-vp9','-an','-threads','1',str(path)],check=True,timeout=30)
            hashes=[hashlib.sha256(p.read_bytes()).hexdigest() for p in (original,revised)]
            result=video.run(original,revised,audio=False)
            self.assertIsNone(result['before']['frames'])
            self.assertIsNone(result['after']['frames'])
            self.assertEqual(result['frame_delta']['samples_at_1fps'],2)
            self.assertEqual(result['frame_delta']['changed_seconds'],[0,1])
            self.assertEqual(hashes,[hashlib.sha256(p.read_bytes()).hexdigest() for p in (original,revised)])
    def test_no_false_assertions(self):
        self.assertEqual(round(video.frame_mae(b'\0\0',b'\x01\0'),3),0.5)

if __name__=='__main__':unittest.main()