"""Bounded, local byte snapshots and exclusive publication for lip-sync receipts."""
import contextlib
import ctypes
import hashlib
import io
import json
import math
import wave
import os
import re
import stat
import sys
from pathlib import Path

SOURCE_LIMIT = 50_000_000
DIALOGUE_LIMIT = 10_000
RECEIPT_LIMIT = 16_384
FILE_LIMITS = {'speech.wav': 4_000_000, 'mouth-cues.json': 2_000_000,
               'moho-switch.dat': 128_000}
SHA256 = re.compile(r'[a-f0-9]{64}\Z')


def _flags(directory=False):
    if not hasattr(os, 'O_NOFOLLOW') or (directory and not hasattr(os, 'O_DIRECTORY')):
        raise OSError('safe local no-follow opens unavailable')
    return os.O_RDONLY | os.O_NOFOLLOW | getattr(os, 'O_NONBLOCK', 0) | (
        os.O_DIRECTORY if directory else 0)


def _identity(info):
    return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


def _scan(path, limit, sink=None, *, dir_fd=None):
    """Hash/copy exactly one bounded regular file, rejecting replacement while open."""
    fd = os.open(path, _flags(), dir_fd=dir_fd)
    try:
        before = os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or not 1 <= before.st_size <= limit:
            raise ValueError('invalid bounded regular lip-sync input')
        sha = hashlib.sha256()
        count = 0
        while True:
            chunk = os.read(fd, min(1024 * 1024, limit + 1 - count))
            if not chunk:
                break
            count += len(chunk)
            if count > limit:
                raise ValueError('lip-sync input exceeds byte limit')
            sha.update(chunk)
            if sink is not None:
                sink.write(chunk)
        after = os.fstat(fd)
        current = os.stat(path, dir_fd=dir_fd, follow_symlinks=False)
        if (count != before.st_size or _identity(before) != _identity(after) or
                _identity(before) != _identity(current)):
            raise ValueError('lip-sync input changed while reading')
        return sha.hexdigest(), _identity(before)
    finally:
        os.close(fd)


def copy_input(source, destination, limit):
    """Stream a private copy; return the exact digest and original file identity."""
    with destination.open('xb') as target:
        return _scan(source, limit, target)


def verify_input(source, limit, proof):
    if _scan(source, limit) != proof:
        raise ValueError('lip-sync source changed after snapshot')


def bounded_digest(path, limit):
    return _scan(path, limit)[0]


def _read(path, limit, *, dir_fd=None):
    data = io.BytesIO()
    sha, _ = _scan(path, limit, data, dir_fd=dir_fd)
    return data.getvalue(), sha


def bounded_read(path, limit):
    return _read(path, limit)[0]


@contextlib.contextmanager
def _directory(path, expected=None):
    if os.open not in os.supports_dir_fd or os.stat not in os.supports_dir_fd:
        raise OSError('safe local directory-relative access unavailable')
    fd = os.open(path, _flags(directory=True))
    try:
        info = os.fstat(fd)
        key = (info.st_dev, info.st_ino)
        if expected is not None and key != expected:
            raise ValueError('lip-sync bundle directory changed')
        yield fd, key
    finally:
        os.close(fd)


class _VerifiedMember:
    def __init__(self, data):
        self._data = data

    def read_text(self):
        return self._data.decode('utf-8')


class VerifiedBundle:
    """Read-only view of receipt-authenticated bytes; no later live media reads."""
    def __init__(self, directory):
        self.directory = Path(directory)
        with _directory(self.directory) as (fd, self.identity):
            try:
                os.stat('ROVOR-Scout-Lip-Sync.blend', dir_fd=fd, follow_symlinks=False)
            except FileNotFoundError:
                pass
            else:
                raise FileExistsError('lip-sync project already exists')
            raw, _ = _read('receipt.json', RECEIPT_LIMIT, dir_fd=fd)
            receipt = json.loads(raw.decode('utf-8'), object_pairs_hook=self._unique_object)
            files = receipt.get('files') if isinstance(receipt, dict) else None
            if (not isinstance(receipt, dict) or receipt.get('generator') != 'Rhubarb Lip Sync 1.13.0 / FFmpeg offline' or
                    receipt.get('network_used') is not False or not isinstance(receipt.get('source_sha256'), str) or
                    not SHA256.fullmatch(receipt['source_sha256'])):
                raise ValueError('invalid lip-sync receipt source provenance')
            if not isinstance(files, dict) or set(files) != set(FILE_LIMITS) or any(
                    not isinstance(v, str) or not SHA256.fullmatch(v) for v in files.values()):
                raise ValueError('invalid lip-sync receipt file fingerprints')
            self._bytes = {'receipt.json': raw}
            for name, limit in FILE_LIMITS.items():
                data, sha = _read(name, limit, dir_fd=fd)
                if sha != files[name]:
                    raise ValueError('lip-sync receipt file digest mismatch: ' + name)
                self._bytes[name] = data
            self._verify_current(fd)
        # Authenticate and validate the actual PCM timing before touching
        # Blender. A matching hash alone does not prove valid waveform data.
        duration = receipt.get('duration_seconds')
        if (isinstance(duration, bool) or not isinstance(duration, (int, float)) or
                not math.isfinite(duration) or not 0.1 <= duration <= 120):
            raise ValueError('invalid lip-sync receipt duration')
        with wave.open(io.BytesIO(self._bytes['speech.wav']), 'rb') as wav:
            frames, rate = wav.getnframes(), wav.getframerate()
            if ((wav.getnchannels(), wav.getsampwidth(), rate, wav.getcomptype()) !=
                    (1, 2, 16000, 'NONE') or frames < 1 or
                    len(wav.readframes(frames)) != frames * 2 or
                    abs(frames / rate - duration) > 1e-6):
                raise ValueError('lip-sync waveform does not match receipt timing')

    @staticmethod
    def _unique_object(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError('duplicate lip-sync receipt field')
            result[key] = value
        return result

    def __truediv__(self, name):
        return _VerifiedMember(self._bytes[name])

    def speech_bytes(self):
        return self._bytes['speech.wav']

    def _verify_current(self, fd):
        for name, limit in {'receipt.json': RECEIPT_LIMIT, **FILE_LIMITS}.items():
            data, _ = _read(name, limit, dir_fd=fd)
            if data != self._bytes[name]:
                raise ValueError('lip-sync bundle changed after snapshot')

    def publish_blend(self, staged):
        """Publish the verified project once, never replacing an existing path."""
        if os.link not in os.supports_dir_fd or os.link not in os.supports_follow_symlinks:
            raise OSError('safe local exclusive publication unavailable')
        staged = Path(staged)
        info = staged.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_size <= 0:
            raise ValueError('missing ordinary staged Blender project')
        with _directory(self.directory, self.identity) as (fd, _):
            self._verify_current(fd)
            os.link(staged, 'ROVOR-Scout-Lip-Sync.blend', dst_dir_fd=fd, follow_symlinks=False)


def publish_directory(source, destination):
    """Atomically rename a staged output directory without replacing any entry."""
    source, destination = os.fsencode(source), os.fsencode(destination)
    libc = ctypes.CDLL(None, use_errno=True)
    if sys.platform.startswith('linux') and hasattr(libc, 'renameat2'):
        rename = libc.renameat2
        rename.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_uint]
        rename.restype = ctypes.c_int
        result = rename(-100, source, -100, destination, 1)  # AT_FDCWD, RENAME_NOREPLACE
    elif sys.platform == 'darwin' and hasattr(libc, 'renamex_np'):
        rename = libc.renamex_np
        rename.argtypes = [ctypes.c_char_p, ctypes.c_char_p, ctypes.c_uint]
        rename.restype = ctypes.c_int
        result = rename(source, destination, 4)  # RENAME_EXCL
    else:
        raise OSError('atomic no-replace directory publication unavailable')
    if result:
        error = ctypes.get_errno()
        raise OSError(error, os.strerror(error), os.fsdecode(destination))
