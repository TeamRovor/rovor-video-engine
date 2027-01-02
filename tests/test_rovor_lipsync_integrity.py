"""Exact offline receipt and source-integrity regression; no FFmpeg or Blender execution."""
import contextlib
import hashlib
import io
import json
import os
import runpy
import subprocess
import sys
import tempfile
import unittest
import wave
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from tools import rovor_lipsync as producer
from tools import rovor_lipsync_integrity as integrity

BUILDER = Path(__file__).resolve().parents[1] / 'tools' / 'build_rovor_scout_lipsync.py'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def wave_fixture():
    """A silent PCM header/payload used only as mock process output."""
    target = io.BytesIO()
    with wave.open(target, 'wb') as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(16000)
        wav.writeframes(bytes(32000))
    return target.getvalue()


def make_bundle(root):
    root.mkdir()
    payloads = {
        'speech.wav': wave_fixture(),
        'mouth-cues.json': json.dumps({'metadata': {'duration': 1.0, 'soundFile': 'speech.wav'},
                                      'mouthCues': [{'start': 0, 'end': 1, 'value': 'A'}]}).encode(),
        'moho-switch.dat': b'MohoSwitch1\n1 A\n25 X\n',
    }
    for name, data in payloads.items():
        (root / name).write_bytes(data)
    receipt = {'generator': 'Rhubarb Lip Sync 1.13.0 / FFmpeg offline', 'source_sha256': sha(b'fixture input'),
               'duration_seconds': 1.0, 'fps': 24, 'mouth_cues': 1, 'switch_frames': 2,
               'files': {name: sha(data) for name, data in payloads.items()}, 'network_used': False}
    (root / 'receipt.json').write_text(json.dumps(receipt))
    return receipt, payloads


class ProducerIntegrityTests(unittest.TestCase):
    def run_fixture(self, root, mutation=None, dialogue=False):
        source = root / 'input.wav'
        original = b'authorized input fixture'
        source.write_bytes(original)
        transcript = root / 'dialogue.txt'
        transcript.write_text('original dialogue')
        rhubarb = root / 'fixture-executable'
        rhubarb.write_bytes(b'not actually executed')
        out = root / 'output'
        arguments = ['producer', str(source), str(out), '--rhubarb', str(rhubarb)]
        if dialogue:
            arguments.extend(['--dialogue', str(transcript)])
        calls = []
        def mock_run(argv, timeout=120):
            if '--version' in argv:
                return SimpleNamespace(stdout='Rhubarb Lip Sync version 1.13.0')
            if argv[0] == 'mock-ffmpeg':
                self.assertLess(argv.index('-protocol_whitelist'), argv.index('-i'))
                self.assertLess(argv.index('-format_whitelist'), argv.index('-i'))
                self.assertEqual(argv[argv.index('-protocol_whitelist') + 1], 'file')
                self.assertEqual(argv[argv.index('-format_whitelist') + 1], 'wav,mp3,flac,ogg,aac')
                path = Path(argv[argv.index('-i') + 1])
                self.assertNotEqual(path, source)
                self.assertEqual(path.read_bytes(), original)
                calls.append('decode')
                if mutation == 'during_decode':
                    source.write_bytes(b'changed during decode')
                if mutation == 'private_source':
                    path.write_bytes(b'changed private source')
                Path(argv[-1]).write_bytes(wave_fixture())
            else:
                calls.append('recognize')
                if dialogue:
                    private = Path(argv[argv.index('-d') + 1])
                    self.assertNotEqual(private, transcript)
                    self.assertEqual(private.read_text(), 'original dialogue')
                if mutation == 'after_decode':
                    source.write_bytes(b'changed after decode')
                if mutation == 'dialogue':
                    transcript.write_text('changed dialogue')
                if mutation == 'wave':
                    Path(argv[-1]).write_bytes(wave_fixture() + b'changed')
                Path(argv[argv.index('-o') + 1]).write_text(json.dumps({
                    'metadata': {'duration': 1.0, 'soundFile': 'untrusted'}, 'mouthCues': [
                        {'start': 0, 'end': 1, 'value': 'A'}]}))
            return SimpleNamespace(stdout='')
        with patch.object(producer, 'run', side_effect=mock_run), patch.object(producer.shutil, 'which', return_value='mock-ffmpeg'), patch.object(sys, 'argv', arguments), contextlib.redirect_stdout(io.StringIO()):
            if mutation:
                with self.assertRaises((ValueError, OSError)):
                    producer.main()
                self.assertFalse(out.exists())
            else:
                producer.main()
                receipt = json.loads((out / 'receipt.json').read_text())
                self.assertEqual(receipt['source_sha256'], sha(original))
                self.assertEqual(set(p.name for p in out.iterdir()), {'receipt.json', *integrity.FILE_LIMITS})
                self.assertEqual(receipt['files'], {name: sha((out / name).read_bytes()) for name in integrity.FILE_LIMITS})
                self.assertEqual(calls, ['decode', 'recognize'])
        return out

    def test_private_input_snapshot_and_exact_receipt(self):
        with tempfile.TemporaryDirectory() as folder:
            self.run_fixture(Path(folder), dialogue=True)

    def test_mutated_original_and_private_inputs_do_not_publish(self):
        for mutation in ['during_decode', 'after_decode', 'private_source', 'dialogue', 'wave']:
            with self.subTest(mutation=mutation), tempfile.TemporaryDirectory() as folder:
                self.run_fixture(Path(folder), mutation=mutation, dialogue=True)

    def test_manifest_disguised_as_audio_is_never_admitted_to_recognition(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            source = root / 'input.mp3'
            source.write_bytes(b'#EXTM3U\nhttps://example.invalid/other-audio.wav\n')
            executable = root / 'fixture-executable'
            executable.write_bytes(b'not executed')
            output = root / 'output'
            calls = []
            def mock_run(argv, timeout=120):
                if '--version' in argv:
                    return SimpleNamespace(stdout='Rhubarb Lip Sync version 1.13.0')
                calls.append(argv[0])
                self.assertEqual(argv[0], 'mock-ffmpeg')
                self.assertEqual(argv[argv.index('-protocol_whitelist')+1], 'file')
                self.assertEqual(set(argv[argv.index('-format_whitelist')+1].split(',')),
                                 {'wav', 'mp3', 'flac', 'ogg', 'aac'})
                self.assertLess(argv.index('-format_whitelist'), argv.index('-i'))
                self.assertEqual(Path(argv[argv.index('-i')+1]).read_bytes(), source.read_bytes())
                # Simulate the explicitly restricted decoder rejecting this
                # disguised manifest; no actual media subprocess is run.
                raise subprocess.CalledProcessError(1, argv)
            with patch.object(producer, 'run', side_effect=mock_run), patch.object(producer.shutil, 'which', return_value='mock-ffmpeg'), patch.object(sys, 'argv', ['producer', str(source), str(output), '--rhubarb', str(executable)]):
                with self.assertRaises(subprocess.CalledProcessError):
                    producer.main()
            self.assertEqual(calls, ['mock-ffmpeg'])
            self.assertFalse(output.exists())

    def test_input_bounds_and_final_symlinks_do_not_open(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            target = root / 'target'
            target.write_bytes(b'input')
            link = root / 'link'
            link.symlink_to(target)
            with self.assertRaises(OSError):
                integrity.copy_input(link, root / 'copy', integrity.SOURCE_LIMIT)
            oversized = root / 'oversized'
            with oversized.open('wb') as stream:
                stream.truncate(integrity.SOURCE_LIMIT + 1)
            with self.assertRaises(ValueError):
                integrity.copy_input(oversized, root / 'large-copy', integrity.SOURCE_LIMIT)
            if hasattr(os, 'mkfifo'):
                fifo = root / 'fifo'
                os.mkfifo(fifo)
                with self.assertRaises(ValueError):
                    integrity.copy_input(fifo, root / 'fifo-copy', integrity.SOURCE_LIMIT)

    def test_no_replace_directory_publication(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            staged = root / 'staged'
            staged.mkdir()
            (staged / 'receipt.json').write_text('new')
            target = root / 'existing'
            target.mkdir()
            with self.assertRaises(FileExistsError):
                integrity.publish_directory(staged, target)
            self.assertTrue(staged.is_dir())
            self.assertEqual(list(target.iterdir()), [])
            target.rmdir()
            target.symlink_to(root / 'missing', target_is_directory=True)
            with self.assertRaises(FileExistsError):
                integrity.publish_directory(staged, target)
            self.assertTrue(target.is_symlink())
            self.assertTrue(staged.is_dir())


class BuilderIntegrityTests(unittest.TestCase):
    def run_builder(self, folder, bpy):
        with patch.dict(sys.modules, {'bpy': bpy}), patch.object(sys, 'argv', ['blender', '--', str(folder)]), contextlib.redirect_stdout(io.StringIO()):
            runpy.run_path(str(BUILDER), run_name='__main__')

    def test_mismatched_each_receipt_member_before_scene_access(self):
        for name in integrity.FILE_LIMITS:
            with self.subTest(name=name), tempfile.TemporaryDirectory() as folder:
                root = Path(folder) / 'bundle'
                _, payloads = make_bundle(root)
                (root / name).write_bytes(payloads[name] + b'altered')
                bpy = MagicMock()
                with self.assertRaises(ValueError):
                    self.run_builder(root, bpy)
                self.assertEqual(bpy.mock_calls, [])

    def test_malformed_receipt_and_symlink_never_mutate_scene(self):
        for case in ['missing_hash', 'duplicate', 'extra_hash', 'wrong_wave', 'wav_symlink', 'receipt_symlink', 'oversized']:
            with self.subTest(case=case), tempfile.TemporaryDirectory() as folder:
                root = Path(folder) / 'bundle'
                receipt, payloads = make_bundle(root)
                if case == 'missing_hash':
                    receipt['files'].pop('speech.wav')
                if case == 'extra_hash':
                    receipt['files']['other'] = sha(b'other')
                if case == 'wrong_wave':
                    receipt['duration_seconds'] = 0.5
                (root / 'receipt.json').write_text(json.dumps(receipt))
                if case == 'duplicate':
                    raw = (root / 'receipt.json').read_text()
                    (root / 'receipt.json').write_text('{"fps":24,' + raw[1:])
                if case in ['wav_symlink', 'receipt_symlink']:
                    name = 'speech.wav' if case == 'wav_symlink' else 'receipt.json'
                    backup = Path(folder) / 'outside'
                    (root / name).rename(backup)
                    (root / name).symlink_to(backup)
                if case == 'oversized':
                    with (root / 'mouth-cues.json').open('wb') as stream:
                        stream.truncate(integrity.FILE_LIMITS['mouth-cues.json'] + 1)
                bpy = MagicMock()
                with self.assertRaises((ValueError, OSError)):
                    self.run_builder(root, bpy)
                self.assertEqual(bpy.mock_calls, [])

    def test_accepted_snapshot_bytes_pack_both_consumers_and_publish_once(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder) / 'bundle'
            _, payloads = make_bundle(root)
            bpy = MagicMock()
            loaded = []
            def sound_load(path, **kwargs):
                path = Path(path)
                self.assertNotEqual(path, root / 'speech.wav')
                self.assertFalse(kwargs['check_existing'])
                loaded.append(path.read_bytes())
                return MagicMock()
            def sequence_load(**kwargs):
                loaded.append(Path(kwargs['filepath']).read_bytes())
                return MagicMock()
            bpy.data.sounds.load.side_effect = sound_load
            bpy.context.scene.sequence_editor_create.return_value.sequences.new_sound.side_effect = sequence_load
            def save(**kwargs):
                path = Path(kwargs['filepath'])
                self.assertNotEqual(path.parent, root)
                path.write_bytes(b'mock saved project, not a Blender render')
            bpy.ops.wm.save_as_mainfile.side_effect = save
            self.run_builder(root, bpy)
            self.assertEqual(loaded, [payloads['speech.wav'], payloads['speech.wav']])
            self.assertTrue(bpy.data.objects.remove.called)
            final = root / 'ROVOR-Scout-Lip-Sync.blend'
            self.assertEqual(final.read_bytes(), b'mock saved project, not a Blender render')
            bpy2 = MagicMock()
            with self.assertRaises(FileExistsError):
                self.run_builder(root, bpy2)
            self.assertEqual(bpy2.mock_calls, [])
            self.assertEqual(final.read_bytes(), b'mock saved project, not a Blender render')

    def test_late_input_mutation_uses_same_snapshot_but_cannot_publish(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder) / 'bundle'
            _, payloads = make_bundle(root)
            bpy = MagicMock()
            loaded = []
            def sound_load(path, **kwargs):
                (root / 'speech.wav').write_bytes(b'changed after receipt check')
                loaded.append(Path(path).read_bytes())
                return MagicMock()
            def sequence_load(**kwargs):
                loaded.append(Path(kwargs['filepath']).read_bytes())
                return MagicMock()
            bpy.data.sounds.load.side_effect = sound_load
            bpy.context.scene.sequence_editor_create.return_value.sequences.new_sound.side_effect = sequence_load
            bpy.ops.wm.save_as_mainfile.side_effect = lambda **kwargs: Path(kwargs['filepath']).write_bytes(b'mock staged project')
            with self.assertRaises(ValueError):
                self.run_builder(root, bpy)
            self.assertEqual(loaded, [payloads['speech.wav'], payloads['speech.wav']])
            self.assertFalse((root / 'ROVOR-Scout-Lip-Sync.blend').exists())
            self.assertEqual(list(root.parent.glob('.rovor-scout-stage-*')), [])

    def test_late_output_symlink_is_not_overwritten(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)
            root = path / 'bundle'
            make_bundle(root)
            bpy = MagicMock()
            target = root / 'ROVOR-Scout-Lip-Sync.blend'
            outside = path / 'outside'
            outside.write_bytes(b'original')
            def save(**kwargs):
                Path(kwargs['filepath']).write_bytes(b'mock staged project')
                target.symlink_to(outside)
            bpy.ops.wm.save_as_mainfile.side_effect = save
            with self.assertRaises(FileExistsError):
                self.run_builder(root, bpy)
            self.assertTrue(target.is_symlink())
            self.assertEqual(outside.read_bytes(), b'original')
