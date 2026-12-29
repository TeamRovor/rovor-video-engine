#!/usr/bin/python3
"""Restricted SSH endpoint: accepts a reviewed release reference, never code or shell."""
import json, os, re, sys, tempfile
from pathlib import Path

root = Path("/var/lib/rovor-hud-release")
sha_re = re.compile(r"[a-f0-9]{40}\Z")
def fail(): raise SystemExit(1)
def emit(value): print(json.dumps(value, separators=(",", ":")))

op = os.environ.get("SSH_ORIGINAL_COMMAND", "")
if op == "request":
    raw = sys.stdin.buffer.read(2049)
    if len(raw) > 2048: fail()
    try: doc = json.loads(raw)
    except Exception: fail()
    if not isinstance(doc,dict) or set(doc) != {"sha","run_id"}: fail()
    sha, run_id = doc.get("sha"), doc.get("run_id")
    if not isinstance(sha,str) or not sha_re.fullmatch(sha) or type(run_id) is not int or run_id <= 0: fail()
    os.umask(0o077)
    pending = root / "pending"
    # Atomic receipt; root will independently verify the actual protected
    # workflow, exact current main SHA, safety job and release scope.
    with tempfile.NamedTemporaryFile(dir=pending, prefix=".release-", delete=False) as out:
        out.write(json.dumps(doc).encode());out.flush();os.fsync(out.fileno());tmp=out.name
    os.replace(tmp,pending/(sha+".json"))
    emit({"accepted":True,"sha":sha})
elif op.startswith("status "):
    sha=op.removeprefix("status ")
    if not sha_re.fullmatch(sha): fail()
    target=root/"status"/(sha+".json")
    try: doc=json.loads(target.read_text())
    except FileNotFoundError: doc={"sha":sha,"state":"pending"}
    if doc.get("sha")!=sha or doc.get("state") not in ("pending","staging","waiting_idle","complete","failed","superseded"): fail()
    emit({k:doc[k] for k in ("sha","state","reason","run_id") if k in doc})
else: fail()
