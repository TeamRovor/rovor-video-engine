#!/usr/bin/env python3
"""Read-only texture bundle integrity check; no Blender or network access."""
import argparse
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import stat

MAX_MANIFEST, MAX_FILES, MAX_BYTES = 256 * 1024, 512, 16 * 1024**3

def pairs(items):
    result = {}
    for name, value in items:
        if name in result:
            raise ValueError('duplicate JSON key')
        result[name] = value
    return result

def valid_member(name):
    return isinstance(name, str) and 0 < len(name) <= 240 and not re.search(r'[\\:<>|?*"\x00-\x1f\x7f]', name) and all(
        p not in ('', '.', '..') and not p.endswith(('.', ' ')) and not re.fullmatch(r'(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?', p, re.I) for p in name.split('/'))

@contextmanager
def open_member(root, name):
    parts = name.split('/')
    if os.open in os.supports_dir_fd and hasattr(os, 'O_NOFOLLOW'):
        fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            for part in parts[:-1]:
                child = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
                os.close(fd); fd = child
            leaf = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
            with os.fdopen(leaf, 'rb') as stream:
                yield stream
        finally:
            os.close(fd)
    else:
        path = root
        for part in parts:
            path = path / part
            info = path.lstat()
            if stat.S_ISLNK(info.st_mode) or getattr(info, 'st_file_attributes', 0) & getattr(stat, 'FILE_ATTRIBUTE_REPARSE_POINT', 0):
                raise ValueError('symlink or reparse point')
        if not stat.S_ISREG(info.st_mode) or not path.resolve().is_relative_to(root):
            raise ValueError('not a regular root-contained file')
        with path.open('rb') as stream:
            yield stream

def inspect_bundle(directory, manifest):
    if str(directory).startswith(('//','\\\\')) or str(manifest).startswith(('//','\\\\')): raise ValueError('network paths are unsupported')
    root = Path(directory)
    if root.is_symlink() or not root.is_dir() or getattr(root.lstat(),'st_file_attributes',0)&getattr(stat,'FILE_ATTRIBUTE_REPARSE_POINT',0):
        raise ValueError('directory must be a real directory')
    root = root.resolve(strict=True)
    manifest=Path(manifest)
    if not stat.S_ISREG(manifest.lstat().st_mode): raise ValueError('manifest must be a regular file')
    with manifest.open('rb') as stream:
        raw = stream.read(MAX_MANIFEST + 1)
    if len(raw) > MAX_MANIFEST:
        raise ValueError('manifest too large')
    data = json.loads(raw, object_pairs_hook=pairs)
    if not isinstance(data, dict) or set(data) != {'files'} or not isinstance(data['files'], list) or not 1 <= len(data['files']) <= MAX_FILES:
        raise ValueError('expected bounded files list')
    seen = set(); results = []
    for row in data['files']:
        if not isinstance(row, dict) or set(row) not in ({'path','bytes','sha256'}, {'path','bytes','sha256','required'}):
            raise ValueError('invalid manifest entry fields')
        name, size, digest, required = row['path'], row['bytes'], row['sha256'], row.get('required', True)
        if not valid_member(name) or name.casefold() in seen or type(size) is not int or not 0 <= size <= MAX_BYTES or not isinstance(digest,str) or not re.fullmatch(r'[0-9a-fA-F]{64}',digest) or type(required) is not bool:
            raise ValueError('invalid or duplicate manifest member')
        seen.add(name.casefold())
    for row in data['files']:
        name, size, digest, required = row['path'], row['bytes'], row['sha256'].lower(), row.get('required', True)
        try:
            with open_member(root, name) as stream:
                info = os.fstat(stream.fileno())
                if not stat.S_ISREG(info.st_mode): raise ValueError('not regular')
                if info.st_size != size: outcome = 'size_mismatch'
                else:
                    h = hashlib.sha256(); total = 0
                    while block := stream.read(1024 * 1024):
                        total += len(block); h.update(block)
                        if total > size: break
                    outcome = 'ok' if total == size and h.hexdigest() == digest else 'digest_mismatch'
        except FileNotFoundError: outcome = 'missing_required' if required else 'missing_optional'
        except (OSError, ValueError): outcome = 'unsafe_or_unreadable'
        results.append({'path':name,'required':required,'status':outcome})
    return {'verdict':'pass' if all(r['status'] in ('ok','missing_optional') for r in results) else 'fail','files':results}

def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('directory');p.add_argument('manifest');args=p.parse_args()
    try: result=inspect_bundle(args.directory,args.manifest)
    except (OSError,ValueError,UnicodeError,RecursionError): result={'verdict':'invalid_manifest'}
    print(json.dumps(result,ensure_ascii=True));return {'pass':0,'fail':1,'invalid_manifest':2}[result['verdict']]

if __name__ == '__main__': raise SystemExit(main())
