"""Offline frame-delta edge cases (no client media or network)."""
import importlib.util
from pathlib import Path
import unittest
import shutil
import subprocess
import tempfile
import hashlib
import json
from unittest.mock import patch
p=Path(__file__).resolve().parents[1]/'tools'/'video_version_delta_qa.py'
spec=importlib.util.spec_from_file_location('video_delta_qa',p)
video=importlib.util.module_from_spec(spec)
spec.loader.exec_module(video)

class DeltaQaTests(unittest.TestCase):
    def test_valid_stream_duration_does_not_eagerly_read_missing_format_duration(self):
        stream={'codec_type':'video','width':640,'height':360,'r_frame_rate':'24/1','avg_frame_rate':'24/1'}
        with tempfile.TemporaryDirectory() as folder:
            source=Path(folder)/'fixture.webm';source.write_bytes(b'local synthetic fixture')
            for fields,container,expected in [
                ({'duration':'2.5'},{},2.5),
                ({},{'duration':'3.25'},3.25),
                ({'duration':'N/A'},{'duration':'4.5'},4.5),
                ({'duration':''},{'duration':'1.5'},1.5)]:
                with self.subTest(fields=fields),patch.object(video,'_execute',return_value=json.dumps({'streams':[{**stream,**fields}],'format':container}).encode()):
                    self.assertEqual(video.inspect(source)['duration_seconds'],expected)
            with patch.object(video,'_execute',return_value=json.dumps({'streams':[stream],'format':{}}).encode()),self.assertRaises(KeyError):
                video.inspect(source)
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
    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'FFmpeg required')
    def test_default_silent_and_mixed_media_comparison(self):
        with tempfile.TemporaryDirectory() as folder:
            silent=Path(folder)/'silent.webm'
            audio=Path(folder)/'tone.webm'
            subprocess.run(['ffmpeg','-nostdin','-v','error','-f','lavfi','-i','color=red:s=64x64:r=12:d=2','-c:v','libvpx-vp9','-an','-threads','1',str(silent)],check=True,timeout=30)
            subprocess.run(['ffmpeg','-nostdin','-v','error','-i',str(silent),'-f','lavfi','-i','sine=frequency=440:sample_rate=16000:duration=2','-c:v','copy','-c:a','libopus','-shortest',str(audio)],check=True,timeout=30)
            hashes=[hashlib.sha256(p.read_bytes()).hexdigest() for p in (silent,audio)]
            none=video.run(silent,silent)['audio']
            self.assertEqual(none['first'],{'pcm_sha256':None,'pcm_sample_count':0})
            self.assertTrue(none['exact_decoded_pcm_match'])
            mixed=video.run(silent,audio)['audio']
            self.assertFalse(mixed['exact_decoded_pcm_match'])
            self.assertIsNone(mixed['first']['pcm_sha256'])
            self.assertGreater(mixed['second']['pcm_sample_count'],0)
            self.assertEqual(len(mixed['second']['pcm_sha256']),64)
            self.assertGreater(mixed['second']['pcm_peak_abs'],0)
            self.assertGreater(mixed['second']['pcm_rms'],0)
            self.assertLessEqual(mixed['second']['pcm_rms'],mixed['second']['pcm_peak_abs'])
            self.assertTrue(video.run(audio,audio)['audio']['exact_decoded_pcm_match'])
            self.assertEqual(hashes,[hashlib.sha256(p.read_bytes()).hexdigest() for p in (silent,audio)])
    def test_invalid_audio_metadata_or_decoder_failure_not_silence(self):
        with patch.object(video,'_execute',return_value=b'{}'),self.assertRaises(ValueError):
            video.decoded_audio_hash(Path('fixture.webm'))
        with patch.object(video,'_execute',side_effect=[b'{"streams":[{"index":1}]}',RuntimeError('decoder unavailable')]),self.assertRaises(RuntimeError):
            video.decoded_audio_hash(Path('fixture.webm'))
    def test_invalid_or_zero_decoded_audio_is_distinguished(self):
        stream=b'{"streams":[{"index":1}]}'
        for pcm in (b'',b'\x01'):
            with self.subTest(pcm=pcm),patch.object(video,'_execute',side_effect=[stream,pcm]),self.assertRaises(ValueError):
                video.decoded_audio_hash(Path('fixture.webm'))
        pcm=b'\0\0'*4
        with patch.object(video,'_execute',side_effect=[stream,pcm]):
            result=video.decoded_audio_hash(Path('fixture.webm'))
        self.assertEqual(result['pcm_peak_abs'],0)
        self.assertEqual(result['pcm_rms'],0)
        values=(-32768,0,16384,32767)
        pcm=b''.join(x.to_bytes(2,'little',signed=True) for x in values)
        for order in ('little','big'):
            with self.subTest(byteorder=order),patch.object(video.sys,'byteorder',order),patch.object(video,'_execute',side_effect=[stream,pcm]):
                result=video.decoded_audio_hash(Path('fixture.webm'))
                self.assertEqual(result['pcm_sha256'],hashlib.sha256(pcm).hexdigest())
                self.assertEqual(result['pcm_sample_count'],4)
                self.assertEqual(result['pcm_peak_abs'],32768)
                self.assertAlmostEqual(result['pcm_rms'],(sum(x*x for x in values)/4)**0.5)
    def test_no_false_assertions(self):
        self.assertEqual(round(video.frame_mae(b'\0\0',b'\x01\0'),3),0.5)

if __name__=='__main__':unittest.main()