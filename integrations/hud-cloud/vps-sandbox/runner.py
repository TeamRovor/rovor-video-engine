#!/usr/bin/env python3
"""Privileged narrow broker; only Docker, never a host shell or user path.
Socket clients send a bounded public Python source and fixed output format.
A durable nonce prevents re-execution even after a broker/transport crash.
"""
import ast
import base64
import csv
import hashlib
import html.parser
import io
import json
import os
import re
import selectors
import socket
import sqlite3
import struct
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from pathlib import Path

FORMAT = "rovor.python_sandbox.v1"
ID = re.compile(r"^[a-f0-9]{32}$")
DIGEST = re.compile(r"^[a-f0-9]{64}$")
IMAGE = re.compile(r"^sha256:[a-f0-9]{64}$")
MAX_SOURCE = 8192
MAX_OUTPUT = 22000
MAX_REQUEST = 910000
REPO_FORMAT = 'rovor.repo_worktree.v1'
REPO_SOURCE = Path(__file__).with_name('repo-worktree.py')
BROWSER_FORMAT = 'rovor.browser_verify.v1'
BROWSER_SOURCE = Path(__file__).with_name('browser_verify.py')
BROWSER_FALLBACK_SOURCE = Path(__file__).resolve().parents[3] / 'tools' / 'browser_verify.py'
BROWSER_TIMEOUT = 25
MAX_BROWSER_RECORDS = 128
APPROVED_BROWSER_HOSTS = frozenset({"www.rovordigital.com", "rovordigital.com"})
APPROVED_BROWSER_DIRS = frozenset({"website/public"})
MAX_REPLY = 60000
MAX_RECORDS = 512
HOST_TIMEOUT = 12
FORMATS = {"csv", "html", "svg"}
MODULES = {"math", "statistics", "decimal", "fractions", "itertools", "functools",
           "collections", "csv", "json", "io", "re", "datetime", "calendar",
           "textwrap", "html", "string", "random", "unicodedata"}
DENIED = {"open", "eval", "exec", "compile", "input", "breakpoint", "help",
          "exit", "quit", "getattr", "setattr", "delattr", "globals", "locals",
          "vars", "dir", "type", "object", "super", "format_map", "memoryview"}
# Explicit safe public data-formatting methods. All other module/object
# attributes and from-import symbols fail closed rather than expose internals.
SAFE_ATTRIBUTES = set("""append extend insert remove pop clear copy count index sort reverse
 keys values items get setdefault update popitem add discard union intersection
 difference symmetric_difference issubset issuperset join split rsplit splitlines
 strip lstrip rstrip replace upper lower capitalize title casefold startswith endswith
 find rfind center ljust rjust zfill isalpha isdigit isdecimal isalnum isspace
 isnumeric maketrans translate format encode decode writer writerow writerows reader
 DictWriter DictReader writeheader QUOTE_MINIMAL StringIO BytesIO write getvalue seek tell truncate
 dumps loads escape Decimal Fraction Counter defaultdict deque namedtuple
 mean median mode stdev variance quantiles fmean sqrt ceil floor trunc exp log log10
 sin cos tan radians degrees pi e factorial gcd lcm hypot isfinite prod comb perm
 groupby chain accumulate combinations permutations product repeat cycle islice
 partial reduce date datetime timedelta time strftime strptime isoformat fromisoformat
 year month day weekday today now total_seconds monthrange month_name day_name
 wrap fill dedent indent shorten ascii_letters ascii_lowercase ascii_uppercase digits
 compile match search fullmatch findall finditer sub subn split group groups
 seed randint randrange choice choices sample shuffle uniform random round
 normalize category name""".split())
SAFE_HTML = set("html head meta title body main section article header footer div p h1 h2 h3 h4 h5 h6 table thead tbody tfoot tr td th ul li ol dl dt dd strong em b i span br hr pre code caption style".split())
VOID = {"meta", "br", "hr"}
HTML_ATTRS = {"class", "id", "lang", "dir", "aria-label", "role", "colspan", "rowspan", "scope"}
SVG_TAGS = set("svg g rect circle path line polyline polygon text tspan ellipse title desc defs linearGradient radialGradient stop".split())
SVG_ATTRS = set("viewBox width height x y x1 x2 y1 y2 cx cy r rx ry d points transform fill stroke stroke-width stroke-linecap stroke-linejoin opacity fill-opacity stroke-opacity font-family font-size font-weight text-anchor dominant-baseline offset stop-color stop-opacity gradientUnits gradientTransform id class".split())
CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")
DOCKER = "/usr/bin/docker"

def digest(data):
    return hashlib.sha256(data).hexdigest()

def strict_pairs(pairs):
    result = {}
    for k, v in pairs:
        if k in result:
            raise ValueError("duplicate")
        result[k] = v
    return result

def strict_json(raw):
    return json.loads(raw.decode("utf-8", "strict"), object_pairs_hook=strict_pairs)

def source_valid(source):
    if not isinstance(source, str) or not source.strip() or len(source.encode()) > MAX_SOURCE or CONTROL.search(source):
        return False
    try:
        tree = ast.parse(source, mode="exec")
    except (SyntaxError, ValueError, RecursionError):
        return False
    # Defense in depth only. The actual boundary is isolated Docker/OS.
    nodes = list(ast.walk(tree))
    if len(nodes) > 2000:
        return False
    for n in nodes:
        if isinstance(n, ast.Import):
            if any(a.name not in MODULES or a.asname and a.asname.startswith("_") for a in n.names):
                return False
        elif isinstance(n, ast.ImportFrom):
            if n.level or n.module not in MODULES or any(a.name not in SAFE_ATTRIBUTES or a.asname and a.asname.startswith("_") for a in n.names):
                return False
        elif isinstance(n, ast.Name) and (n.id.startswith("_") or n.id in DENIED):
            return False
        elif isinstance(n, ast.Attribute) and n.attr not in SAFE_ATTRIBUTES:
            return False
        elif isinstance(n, (ast.Global, ast.Nonlocal, ast.ClassDef)):
            return False
    return True

def css_safe(s):
    return not re.search(r"(?i)url\s*\(|@|expression\s*\(|javascript|behavior\s*:|\\|<|>", s)

class SafeHTML(html.parser.HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.root = False
        self.ok = True
    def handle_starttag(self, tag, attrs):
        if tag not in SAFE_HTML or len({a for a, _ in attrs}) != len(attrs):
            self.ok = False
            return
        if tag == "html":
            if self.root or self.stack:
                self.ok = False
            self.root = True
        elif not self.stack:
            self.ok = False
        for k, v in attrs:
            if v is None or CONTROL.search(v) or len(v) > 1000:
                self.ok = False
            elif k == "style":
                if not css_safe(v): self.ok = False
            elif tag == "meta":
                if not (k == "charset" and v.lower() == "utf-8" or k == "name" and v.lower() == "viewport" or k == "content" and re.fullmatch(r"[a-zA-Z0-9 .,=+-]{1,120}", v)):
                    self.ok = False
            elif k not in HTML_ATTRS:
                self.ok = False
        if tag not in VOID:
            self.stack.append(tag)
    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID: self.handle_endtag(tag)
    def handle_endtag(self, tag):
        if not self.stack or self.stack.pop() != tag:
            self.ok = False
    def handle_data(self, data):
        if self.stack and self.stack[-1] == "style" and not css_safe(data):
            self.ok = False
        elif not self.stack and data.strip():
            self.ok = False
    def handle_decl(self, decl):
        if decl.lower() != "doctype html" or self.root: self.ok = False
    def handle_comment(self, data):
        self.ok = False
    def handle_pi(self, data):
        self.ok = False
    def unknown_decl(self, data):
        self.ok = False

def output_valid(data, kind):
    if not isinstance(data, bytes) or not 0 < len(data) <= MAX_OUTPUT:
        return False
    try:
        text = data.decode("utf-8", "strict")
        if not text.strip() or CONTROL.search(text) or '\ufeff' in text: return False
        if kind == "csv":
            rows = list(csv.reader(io.StringIO(text, newline=""), strict=True))
            if not 1 <= len(rows) <= 500 or not 1 <= len(rows[0]) <= 40: return False
            for row in rows:
                if len(row) != len(rows[0]): return False
                for cell in row:
                    val = cell.lstrip()
                    if val[:1] in ("=", "+", "-", "@") and not re.fullmatch(r"-?[0-9]+(?:\.[0-9]+)?", val):
                        return False
            return True
        if kind == "html":
            parser = SafeHTML(); parser.feed(text); parser.close()
            return parser.ok and parser.root and not parser.stack
        if kind == "svg":
            if re.search(r"(?i)<!DOCTYPE|<!ENTITY|<\?[^x]|<\?xml-stylesheet", text): return False
            root = ET.fromstring(text)
            namespace = "{http://www.w3.org/2000/svg}"
            if root.tag != namespace + "svg": return False
            for e in root.iter():
                if not isinstance(e.tag, str) or not e.tag.startswith(namespace) or e.tag.removeprefix(namespace) not in SVG_TAGS: return False
                for k, v in e.attrib.items():
                    if k not in SVG_ATTRS or len(v) > 8192 or CONTROL.search(v): return False
                    if re.search(r"(?i)javascript|https?:|data:|\\|<|>", v): return False
                    if "url(" in v.lower() and not re.fullmatch(r"url\(#[a-zA-Z0-9_-]+\)", v): return False
            return True
    except (ValueError, UnicodeError, csv.Error, ET.ParseError, RecursionError):
        return False
    return False

def command(image, job, source_path):
    # User source, model prompt, service credentials and Docker socket are
    # never in container argv/env. A single trusted read-only input mount.
    if not IMAGE.fullmatch(image) or not ID.fullmatch(job) or "," in str(source_path):
        raise ValueError("invalid_launch")
    return [DOCKER, "run", "--rm", "--pull=never", "--name", "rovor-python-"+job,
            "--network=none", "--ipc=none", "--read-only", "--user=65534:65534",
            "--cap-drop=ALL", "--security-opt=no-new-privileges=true",
            "--memory=96m", "--memory-swap=96m", "--cpus=0.5", "--pids-limit=16",
            "--ulimit=cpu=4:4", "--ulimit=nofile=32:32", "--ulimit=core=0:0",
            "--ulimit=fsize=32768:32768", "--log-driver=none", "--no-healthcheck",
            "--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=4m,mode=1777", "--workdir=/tmp",
            "--env=LANG=C.UTF-8", "--env=PYTHONHASHSEED=0",
            "--mount=type=bind,source="+str(source_path)+",target=/job.py,readonly",
            "--entrypoint=/usr/bin/timeout", image, "-s", "KILL", "6",
            "/usr/local/bin/python3", "-I", "-B", "-S", "/job.py"]

def docker_env():
    # Do not forward host provider secrets, Docker context, remote endpoints,
    # custom config or registry credentials. Only the local daemon is allowed.
    return {"PATH": "/usr/bin:/bin", "LANG":"C.UTF-8", "DOCKER_HOST":"unix:///var/run/docker.sock",
            "DOCKER_CONFIG":"/run/rovor-python-sandbox/docker-empty"}

def run_docker(image, job, source, runtime):
    tmp = tempfile.TemporaryDirectory(prefix="job-", dir=runtime)
    proc = None
    try:
        path = Path(tmp.name) / "job.py"
        path.write_text(source, encoding="utf-8")
        path.chmod(0o444)
        proc = subprocess.Popen(command(image, job, path), stdin=subprocess.DEVNULL,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=docker_env(),
                                close_fds=True, start_new_session=True)
        deadline = time.monotonic() + HOST_TIMEOUT
        out = bytearray(); err_size = 0
        with selectors.DefaultSelector() as sel:
            sel.register(proc.stdout, selectors.EVENT_READ, "stdout")
            sel.register(proc.stderr, selectors.EVENT_READ, "stderr")
            while sel.get_map():
                left = deadline - time.monotonic()
                if left <= 0: raise TimeoutError()
                for key, _ in sel.select(left):
                    part = os.read(key.fd, 4096)
                    if not part: sel.unregister(key.fileobj); continue
                    if key.data == "stdout":
                        out.extend(part)
                        if len(out) > MAX_OUTPUT: raise ValueError("output_cap")
                    else:
                        err_size += len(part)
                        if err_size > 4096: raise ValueError("stderr_cap")
            if proc.wait(timeout=max(0.1, deadline-time.monotonic())) != 0:
                return None, "sandbox_process_failed"
        return bytes(out), None
    except (TimeoutError, subprocess.TimeoutExpired):
        return None, "sandbox_timeout"
    except ValueError:
        return None, "sandbox_output_cap"
    except OSError:
        return None, "sandbox_runtime_unavailable"
    finally:
        if proc and proc.poll() is None:
            proc.kill()
            try: proc.wait(timeout=2)
            except subprocess.TimeoutExpired: pass
        if proc:
            try:
                subprocess.run([DOCKER,"rm","-f","rovor-python-"+job],stdin=subprocess.DEVNULL,
                               stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=3,env=docker_env(),check=False)
            except (OSError,subprocess.TimeoutExpired): pass
        tmp.cleanup()

def run_repo_docker(image, job, request, runtime):
    # Fixed trusted executable, model text only in one read-only JSON input.
    if not IMAGE.fullmatch(image) or not DIGEST.fullmatch(job) or not REPO_SOURCE.is_file():
        raise ValueError("invalid_launch")
    with tempfile.TemporaryDirectory(prefix="repo-job-", dir=runtime) as directory:
        input_path = Path(directory) / "request.json"
        code_path = Path(directory) / "repo-worktree.py"
        input_path.write_text(json.dumps(request, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
        code_path.write_bytes(REPO_SOURCE.read_bytes())
        input_path.chmod(0o444)
        code_path.chmod(0o444)
        name = "rovor-repo-" + job
        launch = [DOCKER, "run", "--rm", "--pull=never", "--name", name,
                  "--network=none", "--ipc=none", "--read-only", "--user=65534:65534",
                  "--cap-drop=ALL", "--security-opt=no-new-privileges=true",
                  "--memory=96m", "--memory-swap=96m", "--cpus=0.5", "--pids-limit=16",
                  "--ulimit=cpu=6:6", "--ulimit=nofile=32:32", "--ulimit=core=0:0",
                  "--ulimit=fsize=320000:320000", "--log-driver=none", "--no-healthcheck",
                  "--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=4m,mode=1777",
                  "--mount=type=bind,source="+str(input_path)+",target=/request.json,readonly",
                  "--mount=type=bind,source="+str(code_path)+",target=/repo-worktree.py,readonly",
                  "--entrypoint=/usr/bin/timeout", image, "-s", "KILL", "8",
                  "/usr/local/bin/python3", "-I", "-B", "-S", "/repo-worktree.py"]
        try:
            proc = subprocess.run(launch, stdin=subprocess.DEVNULL, capture_output=True,
                                  timeout=HOST_TIMEOUT, env=docker_env(), check=False)
            if proc.returncode or not 0 < len(proc.stdout) <= 6000 or len(proc.stderr) > 4096:
                return None
            return strict_json(proc.stdout)
        finally:
            try:
                subprocess.run([DOCKER, "rm", "-f", name], stdin=subprocess.DEVNULL,
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=3,
                               env=docker_env(), check=False)
            except (OSError, subprocess.TimeoutExpired):
                pass

def browser_script_path():
    if BROWSER_SOURCE.is_file():
        return BROWSER_SOURCE
    if BROWSER_FALLBACK_SOURCE.is_file():
        return BROWSER_FALLBACK_SOURCE
    return None

def browser_available():
    if browser_script_path() is None:
        return False
    try:
        import importlib.util
        return importlib.util.find_spec("playwright") is not None
    except (ImportError, ValueError):
        return False

def validate_browser_request(request):
    allowed_keys = {"format", "op", "job_id", "target_mode", "target", "viewports", "timeout_ms", "dir"}
    if not isinstance(request, dict) or not set(request).issubset(allowed_keys):
        return None
    if request.get("format") != BROWSER_FORMAT or request.get("op") != "verify":
        return None
    job = request.get("job_id")
    mode = request.get("target_mode")
    target = request.get("target")
    timeout_ms = request.get("timeout_ms", 15000)
    viewports = request.get("viewports", ["desktop:1440x900", "mobile:390x844:mobile"])
    if not isinstance(job, str) or not DIGEST.fullmatch(job):
        return None
    if mode not in ("public_https", "local_dir") or not isinstance(target, str) or not 1 <= len(target) <= 240:
        return None
    if not isinstance(timeout_ms, int) or isinstance(timeout_ms, bool) or not 1000 <= timeout_ms <= 30000:
        return None
    if not isinstance(viewports, list) or not 1 <= len(viewports) <= 4:
        return None
    for vp in viewports:
        if not isinstance(vp, str) or not re.fullmatch(r"[a-z0-9][a-z0-9_-]{0,31}:\d{3,4}x\d{3,4}(?::mobile)?", vp):
            return None
    payload = {"format": BROWSER_FORMAT, "job_id": job, "target_mode": mode, "target": target, "viewports": viewports, "timeout_ms": timeout_ms}
    if mode == "public_https":
        if "dir" in request:
            return None
        from urllib.parse import urlsplit
        parts = urlsplit(target)
        host = (parts.hostname or "").lower()
        if parts.scheme != "https" or parts.username or parts.password or host not in APPROVED_BROWSER_HOSTS:
            return None
        return payload
    directory = request.get("dir")
    if not isinstance(directory, str) or directory not in APPROVED_BROWSER_DIRS:
        return None
    if target.startswith("/") or "\\" in target or ".." in target.split("/") or not re.fullmatch(r"[A-Za-z0-9._/-]{1,120}", target):
        return None
    payload["dir"] = directory
    return payload

def run_browser_verify(job, payload, runtime):
    script = browser_script_path()
    if script is None or not DIGEST.fullmatch(job):
        return None
    stop_file = Path(runtime) / "STOP"
    with tempfile.TemporaryDirectory(prefix="browser-job-", dir=runtime) as directory:
        out_dir = Path(directory) / "out"
        argv = [
            sys.executable, str(script), "check",
            "--out", str(out_dir),
            "--timeout-ms", str(payload["timeout_ms"]),
            "--no-full-page",
            "--stop-file", str(stop_file),
        ]
        for vp in payload["viewports"]:
            argv.extend(["--viewport", vp])
        if payload["target_mode"] == "local_dir":
            repo_root = BROWSER_FALLBACK_SOURCE.resolve().parents[1]
            target_dir = (repo_root / payload["dir"]).resolve()
            if not target_dir.is_relative_to(repo_root) or not target_dir.is_dir():
                return {"format": BROWSER_FORMAT, "job_id": job, "state": "failed", "error": "browser_dir_unavailable", "model_calls": 0}
            argv.extend(["--dir", str(target_dir), "--entry", payload["target"]])
        else:
            argv.extend(["--url", payload["target"]])
        safe_env = {"PATH": "/usr/local/bin:/usr/bin:/bin", "LANG": "C.UTF-8", "HOME": directory}
        browsers_path = os.environ.get("PLAYWRIGHT_BROWSERS_PATH", "")
        if browsers_path.startswith("/") and not CONTROL.search(browsers_path):
            safe_env["PLAYWRIGHT_BROWSERS_PATH"] = browsers_path
        try:
            proc = subprocess.run(argv, stdin=subprocess.DEVNULL, capture_output=True,
                                  timeout=BROWSER_TIMEOUT, env=safe_env, check=False)
            receipt_file = out_dir / "receipt.json"
            if not receipt_file.is_file() or receipt_file.stat().st_size > 48000:
                if proc.returncode == 2:
                    return {"format": BROWSER_FORMAT, "job_id": job, "state": "failed", "error": "browser_rejected", "model_calls": 0}
                return {"format": BROWSER_FORMAT, "job_id": job, "state": "failed", "error": "browser_receipt_unavailable", "model_calls": 0}
            receipt = strict_json(receipt_file.read_bytes())
            if not isinstance(receipt, dict) or receipt.get("format") != BROWSER_FORMAT or receipt.get("model_calls") != 0:
                return None
            receipt["job_id"] = job
            return receipt
        except (ValueError, OSError, subprocess.TimeoutExpired):
            return {"format": BROWSER_FORMAT, "job_id": job, "state": "failed", "error": "browser_timeout", "model_calls": 0}

class Broker:
    def __init__(self, ledger, image, runtime, execute=run_docker, repo_execute=run_repo_docker, browser_execute=run_browser_verify):
        if not IMAGE.fullmatch(image): raise ValueError("unpinned_image")
        self.image, self.runtime, self.execute, self.repo_execute, self.browser_execute = image, runtime, execute, repo_execute, browser_execute
        self.db = sqlite3.connect(ledger, isolation_level=None)
        self.db.execute("PRAGMA synchronous=FULL")
        self.db.execute("CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,code_sha TEXT NOT NULL,kind TEXT NOT NULL,result TEXT)")
    def browser(self, request):
        payload = validate_browser_request(request)
        if payload is None:
            return {"format": BROWSER_FORMAT, "error": "invalid_request"}
        job = payload["job_id"]
        raw = json.dumps(payload, separators=(",", ":"), sort_keys=True, ensure_ascii=False).encode()
        fingerprint = digest(raw)
        self.db.execute("CREATE TABLE IF NOT EXISTS browser_runs(id TEXT PRIMARY KEY,request_sha TEXT NOT NULL,result TEXT)")
        existing = self.db.execute("SELECT request_sha,result FROM browser_runs WHERE id=?", (job,)).fetchone()
        if existing:
            if existing[0] != fingerprint:
                return {"format": BROWSER_FORMAT, "error": "nonce_conflict"}
            return json.loads(existing[1]) if existing[1] else {"format": BROWSER_FORMAT, "error": "browser_uncertain"}
        if (Path(self.runtime) / "STOP").exists():
            return {"format": BROWSER_FORMAT, "job_id": job, "state": "stopped", "error": "stop_file_active", "model_calls": 0}
        if self.db.execute("SELECT count(*) FROM browser_runs").fetchone()[0] >= MAX_BROWSER_RECORDS:
            return {"format": BROWSER_FORMAT, "error": "browser_storage_cap"}
        self.db.execute("INSERT INTO browser_runs VALUES(?,?,NULL)", (job, fingerprint))
        try:
            result = self.browser_execute(job, payload, self.runtime)
        except (ValueError, OSError, subprocess.TimeoutExpired):
            result = None
        if not isinstance(result, dict) or result.get("format") != BROWSER_FORMAT or result.get("model_calls") != 0:
            result = {"format": BROWSER_FORMAT, "job_id": job, "state": "failed", "error": "browser_failed", "model_calls": 0}
        encoded = json.dumps(result, separators=(",", ":"))
        if len(encoded.encode()) > 48000:
            result = {"format": BROWSER_FORMAT, "job_id": job, "state": "failed", "error": "browser_reply_cap", "model_calls": 0}
            encoded = json.dumps(result, separators=(",", ":"))
        self.db.execute("UPDATE browser_runs SET result=? WHERE id=? AND result IS NULL", (encoded, job))
        return result
    def repo(self, request):
        if not isinstance(request, dict) or set(request) != {"format", "op", "job_id", "base_commit", "files"} or not isinstance(request.get("job_id"), str) or not DIGEST.fullmatch(request["job_id"]) or request.get("format") != REPO_FORMAT or request.get("op") != "verify":
            return {"format": REPO_FORMAT, "error": "invalid_request"}
        payload = {k:v for k,v in request.items() if k != "op"}
        job = payload["job_id"]
        raw = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode()
        if len(raw) > 900000:
            return {"format": REPO_FORMAT, "error": "request_cap"}
        fingerprint = digest(raw)
        self.db.execute("CREATE TABLE IF NOT EXISTS repo_runs(id TEXT PRIMARY KEY,request_sha TEXT NOT NULL,result TEXT)")
        existing = self.db.execute("SELECT request_sha,result FROM repo_runs WHERE id=?",(job,)).fetchone()
        if existing:
            if existing[0] != fingerprint: return {"format": REPO_FORMAT, "error": "nonce_conflict"}
            return json.loads(existing[1]) if existing[1] else {"format": REPO_FORMAT, "error": "worktree_uncertain"}
        if self.db.execute("SELECT count(*) FROM repo_runs").fetchone()[0] >= 128:
            return {"format": REPO_FORMAT, "error": "worktree_storage_cap"}
        self.db.execute("INSERT INTO repo_runs VALUES(?,?,NULL)",(job,fingerprint))
        try:
            result = self.repo_execute(self.image,job,payload,self.runtime)
        except (ValueError,OSError,subprocess.TimeoutExpired):
            result = None
        if not isinstance(result,dict) or result.get("format") != REPO_FORMAT or result.get("job_id") != job:
            result = {"format":REPO_FORMAT,"error":"worktree_failed"}
        self.db.execute("UPDATE repo_runs SET result=? WHERE id=? AND result IS NULL",(json.dumps(result,separators=(",",":")),job))
        return result
    def handle(self, request):
        if isinstance(request,dict) and request.get("format") == REPO_FORMAT:
            return self.repo(request)
        if isinstance(request,dict) and request.get("format") == BROWSER_FORMAT:
            return self.browser(request)
        if request == {"format": FORMAT, "op": "hello"}:
            return {"format":FORMAT,"ready":True,"image":self.image,"csv_stdlib_v1":True,**({"repo_worktree_v1":True} if REPO_SOURCE.is_file() else {}),**({"browser_verify_v1":True} if browser_available() else {})}
        if not isinstance(request,dict) or set(request)!={"format","op","job_id","code","code_sha256","artifact_type"} or request["format"]!=FORMAT or request["op"]!="execute":
            return {"format":FORMAT,"error":"invalid_request"}
        job, code, code_sha, kind = (request[k] for k in ("job_id","code","code_sha256","artifact_type"))
        if not isinstance(job,str) or not ID.fullmatch(job) or not isinstance(code_sha,str) or not DIGEST.fullmatch(code_sha) or not isinstance(kind,str) or kind not in FORMATS or not source_valid(code) or digest(code.encode())!=code_sha:
            return {"format":FORMAT,"error":"invalid_source"}
        base={"format":FORMAT,"job_id":job,"code_sha256":code_sha,"artifact_type":kind,"image":self.image}
        existing=self.db.execute("SELECT code_sha,kind,result FROM runs WHERE id=?",(job,)).fetchone()
        if existing:
            if existing[:2]!=(code_sha,kind): return {"format":FORMAT,"error":"nonce_conflict"}
            return json.loads(existing[2]) if existing[2] else {**base,"state":"uncertain","error":"sandbox_attempt_unconfirmed"}
        if self.db.execute("SELECT count(*) FROM runs").fetchone()[0]>=MAX_RECORDS:
            return {"format":FORMAT,"error":"sandbox_storage_cap"}
        self.db.execute("INSERT INTO runs(id,code_sha,kind,result) VALUES(?,?,?,NULL)",(job,code_sha,kind))
        data,error=self.execute(self.image,job,code,self.runtime)
        if error or not output_valid(data,kind):
            result={**base,"state":"failed","error":error or "sandbox_artifact_invalid"}
        else:
            result={**base,"state":"complete","bytes":len(data),"sha256":digest(data),"content_b64":base64.b64encode(data).decode("ascii")}
        self.db.execute("UPDATE runs SET result=? WHERE id=? AND result IS NULL",(json.dumps(result,separators=(",",":")),job))
        return result

def serve():
    image=os.environ.get("ROVOR_SANDBOX_IMAGE","")
    uid=os.environ.get("ROVOR_SANDBOX_PEER_UID","")
    if not IMAGE.fullmatch(image) or not uid.isdecimal(): raise SystemExit("invalid sandbox configuration")
    # Fail closed on absent local pinned image; never pull an image.
    check=subprocess.run([DOCKER,"image","inspect","--format","{{.Id}}",image],capture_output=True,text=True,timeout=5,env=docker_env(),check=False)
    if check.returncode or check.stdout.strip()!=image: raise SystemExit("pinned local image unavailable")
    if os.environ.get("LISTEN_PID")!=str(os.getpid()) or os.environ.get("LISTEN_FDS")!="1": raise SystemExit("systemd socket required")
    broker=Broker("/var/lib/rovor-python-sandbox/attempts.sqlite",image,"/run/rovor-python-sandbox")
    listener=socket.socket(fileno=3)
    while True:
        conn,_=listener.accept()
        with conn:
            conn.settimeout(3)
            try:
                _pid,peer_uid,_gid=struct.unpack("3i",conn.getsockopt(socket.SOL_SOCKET,socket.SO_PEERCRED,struct.calcsize("3i")))
                if peer_uid!=int(uid): continue
                raw=bytearray()
                while True:
                    part=conn.recv(4096)
                    if not part: break
                    raw.extend(part)
                    if len(raw)>MAX_REQUEST: raise ValueError("request_cap")
                request=strict_json(bytes(raw))
                if len(raw)>20000 and (not isinstance(request,dict) or request.get('format')!=REPO_FORMAT):raise ValueError('request_cap')
                result=broker.handle(request)
                output=json.dumps(result,separators=(",",":")).encode()
                if len(output)>MAX_REPLY: raise ValueError("response_cap")
                conn.settimeout(3);conn.sendall(output)
            except Exception:
                # Never log model source/output or private environment.
                try: conn.sendall(b'{"format":"rovor.python_sandbox.v1","error":"sandbox_unconfirmed"}')
                except OSError: pass

if __name__=="__main__":
    serve()
