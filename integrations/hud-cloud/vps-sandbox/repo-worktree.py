#!/usr/bin/env python3
"""Trusted offline worktree validator. Model text is data, never code or argv."""
import ast
import hashlib
import json
import re
import sys
import tempfile
from pathlib import Path

FORMAT = "rovor.repo_worktree.v1"
SHA = re.compile(r"^[a-f0-9]{40}$")
HASH = re.compile(r"^[a-f0-9]{64}$")
WEBSITE_ROOT = 'website/public/index.html'
CHAT_SOURCE = 'dashboard/command-center/native-v8-9/hud-chat.js'
# Match repoSourceByteLimit in the gateway: only the fixed chat path has
# additional headroom. Other paths and the aggregate wire budget stay fixed.
CHAT_SOURCE_LIMIT = 400000
SOURCE_LIMIT = 300000
PATH = re.compile(r"^(?:website/public/index\.html|dashboard/command-center/native-v8-9/(?:hud-chat\.js|operator-workspace\.mjs|workforce-job-detail\.mjs|hud-mobile\.css|workload-popup\.css|operator-workspace\.css)|(?:architecture|business|design)/[A-Za-z0-9_./-]+\.md|evan-engine/[A-Za-z0-9_./-]+\.(?:py|mjs|js|ts|md))$")
def blob(data):
    return hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest()

def text(value, cap):
    return isinstance(value, str) and 0 < len(value.encode("utf-8")) <= cap and "\0" not in value

def worktree(request):
    if set(request) != {"format", "job_id", "base_commit", "files"} or request["format"] != FORMAT or not HASH.fullmatch(request["job_id"]) or not SHA.fullmatch(request["base_commit"]) or not isinstance(request["files"], list) or len(request["files"]) not in (1,2):
        raise ValueError("scope")
    if len(request['files']) == 1 and request['files'][0].get('path') != WEBSITE_ROOT or len(request['files']) == 2 and any(f.get('path') == WEBSITE_ROOT for f in request['files']):
        raise ValueError('scope')
    seen = set()
    changes = []
    with tempfile.TemporaryDirectory(prefix="repo-", dir="/tmp") as directory:
        root = Path(directory)
        for f in request["files"]:
            if set(f) != {"path", "blob_sha", "content", "before", "after"}:
                raise ValueError("scope")
            path = f["path"]
            if not isinstance(path, str) or not PATH.fullmatch(path) or any(x in ("", ".", "..") or x.startswith(".") for x in path.split("/")) or path in seen:
                raise ValueError("scope")
            seen.add(path)
            cap = CHAT_SOURCE_LIMIT if path == CHAT_SOURCE else SOURCE_LIMIT
            if not text(f["content"], cap) or not text(f["before"], 2000) or not text(f["after"], 2000) or f["before"] == f["after"]:
                raise ValueError("content")
            original = f["content"].encode("utf-8")
            before = f["before"].encode("utf-8")
            after = f["after"].encode("utf-8")
            if blob(original) != f["blob_sha"] or original.count(before) != 1:
                raise ValueError("source")
            dest = root / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(original)
            if blob(dest.read_bytes()) != f["blob_sha"]:
                raise ValueError("source")
            updated = dest.read_bytes().replace(before, after, 1)
            if not 0 < len(updated) <= cap:
                raise ValueError("content")
            dest.write_bytes(updated)
            saved = dest.read_bytes()
            if path.endswith(".py"):
                ast.parse(saved.decode("utf-8"), filename=path)
            changes.append({"path": path, "blob_sha": f["blob_sha"], "new_blob_sha": blob(saved), "sha256": hashlib.sha256(saved).hexdigest()})
        if set(str(x.relative_to(root)) for x in root.rglob("*") if x.is_file()) != seen:
            raise ValueError("scope")
    return {"format": FORMAT, "job_id": request["job_id"], "base_commit": request["base_commit"], "changes": changes}

if __name__ == "__main__":
    try:
        raw = Path("/request.json").read_bytes()
        if len(raw) > 900000:
            raise ValueError("cap")
        print(json.dumps(worktree(json.loads(raw)), separators=(",", ":")))
    except Exception:
        sys.exit(1)
