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
import shutil
import socket
import sqlite3
import struct
import subprocess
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
MAX_REQUEST = 2100000
MEDIA_FORMAT = 'rovor.media_mux.v1'
MEDIA_REPLY = 2200000
MEDIA_MAX = 1572864
MEDIA_SOURCE = Path(__file__).with_name('media-ffmpeg-job.mjs')
GRAPHICS_FORMAT='rovor.graphics_motion.v1'
GRAPHICS_RECIPE='rovor-studio-motion-v1'
COMMERCIAL_RECIPE='rovor-connected-digital-commercial-v1'
COMMERCIAL_SOURCE=Path(__file__).with_name('connected-commercial-job.py')
COMMERCIAL_SOURCE_SHA='3adf2342f30fa94cf4d0676748b42fa979d23de1138a722ed7efa0abc103db6a'
GRAPHICS_REPLY=2600000
GRAPHICS_SOURCE=Path(__file__).with_name('studio-motion-job.py')
GRAPHICS_MARK=Path(__file__).with_name('rovor-mark.png')
GRAPHICS_MARK_SHA='b010769ac489461f83e0f16f5db53fefe56c77e4bc0312644d1e0a846eea1314'
REPO_FORMAT = 'rovor.repo_worktree.v1'
# Bounded to the already authorized chat source limit; the generic Python
# formatter and other sandbox profiles retain their own smaller limits.
REPO_WORKTREE_FSIZE = 400000
VOICE_FORMAT = 'rovor.voice.v1'
VOICE_ROOT = Path('/opt/rovor/voice-runtime-v1')
VOICE_REPLY = 800000
VOICE_NAMES = {'Bella','Jasper','Luna','Bruno','Rosie','Hugo','Kiki','Leo'}
REPO_SOURCE = Path(__file__).with_name('repo-worktree.py')
MAX_REPLY = 60000
MIN_LEDGER_FREE = 128 * 1024 * 1024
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
SVG_ATTRS = set("viewBox width height x y x1 x2 y1 y2 cx cy r rx ry d points transform fill stroke stroke-width stroke-linecap stroke-linejoin opacity fill-opacity stroke-opacity font-family font-size font-weight letter-spacing text-anchor dominant-baseline offset stop-color stop-opacity gradientUnits gradientTransform id class".split())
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
                    if k == 'letter-spacing' and not re.fullmatch(r'(?:normal|-?\d{1,3}(?:\.\d{1,4})?(?:px|em|%)?)',v): return False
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
                  f"--ulimit=fsize={REPO_WORKTREE_FSIZE}:{REPO_WORKTREE_FSIZE}", "--log-driver=none", "--no-healthcheck",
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

def voice_ready():
    try:
        paths=[VOICE_ROOT,VOICE_ROOT/'voice-job.py',VOICE_ROOT/'rovor_kitten_narration.py',VOICE_ROOT/'site',VOICE_ROOT/'assets/kitten-model/kitten_tts_mini_v0_8.onnx']
        return all(p.exists() and not p.is_symlink() and p.stat().st_uid==0 and not p.stat().st_mode&0o022 for p in paths)
    except OSError:
        return False

def voice_headroom():
    try:return int(next(x.split()[1] for x in Path('/proc/meminfo').read_text().splitlines() if x.startswith('MemAvailable:')))>=850000
    except (OSError,ValueError,StopIteration):return False

def run_voice(job,payload):
    if not voice_ready():return None,'voice_runtime_unavailable'
    try:
        if not voice_headroom():return None,'voice_busy'
        cmd=['/usr/bin/systemd-run','--wait','--pipe','--collect','--quiet','--unit=rovor-voice-'+job,
             '-p','User=nobody','-p','Group=nogroup','-p','PrivateNetwork=yes','-p','PrivateDevices=yes','-p','PrivateTmp=yes',
             '-p','ProtectSystem=strict','-p','ProtectHome=yes','-p','NoNewPrivileges=yes','-p','RestrictSUIDSGID=yes',
             '-p','ProtectKernelTunables=yes','-p','ProtectKernelModules=yes','-p','ProtectControlGroups=yes','-p','CapabilityBoundingSet=',
             '-p','BindReadOnlyPaths='+str(VOICE_ROOT)+':/run/rovor-voice-runtime',
             '-p','CPUQuota=35%','-p','CPUWeight=1','-p','MemoryMax=450M','-p','TasksMax=32','-p','RuntimeMaxSec=60','-p','Nice=19',
             '--setenv=PYTHONPATH=/run/rovor-voice-runtime/site','--setenv=PYTHONDONTWRITEBYTECODE=1',
             '/usr/bin/python3','-B','-s','/run/rovor-voice-runtime/voice-job.py']
        r=subprocess.run(cmd,input=json.dumps(payload,separators=(',',':')).encode(),capture_output=True,timeout=66,env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8'},check=False)
        if r.returncode or len(r.stdout)>VOICE_REPLY:return None,'voice_generation_failed'
        doc=strict_json(r.stdout)
        if not isinstance(doc,dict) or set(doc)!={'bytes','sha256','content_b64'} or type(doc['bytes']) is not int or not 4844<=doc['bytes']<=576044 or not DIGEST.fullmatch(doc['sha256']):return None,'voice_generation_failed'
        data=base64.b64decode(doc['content_b64'],validate=True)
        if len(data)!=doc['bytes'] or digest(data)!=doc['sha256']:return None,'voice_generation_failed'
        return doc,None
    except subprocess.TimeoutExpired:return None,'voice_unconfirmed'
    except (OSError,ValueError,StopIteration,TypeError):return None,'voice_generation_failed'

def media_image_ready(image):
    if not IMAGE.fullmatch(image or '') or not MEDIA_SOURCE.is_file():return False
    try:
        r=subprocess.run([DOCKER,'image','inspect','--format','{{.Id}}',image],capture_output=True,text=True,timeout=5,env=docker_env(),check=False)
        return r.returncode==0 and r.stdout.strip()==image
    except (OSError,subprocess.TimeoutExpired):return False

def run_media(image,job,video,audio,runtime):
    if not IMAGE.fullmatch(image or '') or not ID.fullmatch(job) or not MEDIA_SOURCE.is_file():return None,'media_unavailable'
    proc=None
    with tempfile.TemporaryDirectory(prefix='mux-',dir=runtime) as directory:
        try:
            path=Path(directory); v=path/'video.mp4'; a=path/'audio.wav'
            v.write_bytes(video); a.write_bytes(audio); v.chmod(0o444); a.chmod(0o444)
            mounts=[(v,'/video.mp4'),(a,'/audio.wav'),(MEDIA_SOURCE,'/job.mjs')]
            if any(',' in str(p) for p,_ in mounts):return None,'media_unavailable'
            argv=[DOCKER,'run','--rm','--pull=never','--name','rovor-media-'+job,'--network=none','--ipc=none','--read-only','--user=65534:65534','--cap-drop=ALL','--security-opt=no-new-privileges=true','--memory=256m','--memory-swap=256m','--cpus=0.35','--pids-limit=32','--ulimit=nofile=64:64','--ulimit=core=0:0','--ulimit=fsize=2097152:2097152','--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=8m,mode=1777','--log-driver=none']
            for source,target in mounts:argv+=['--mount','type=bind,source='+str(source)+',target='+target+',readonly']
            argv+=['--entrypoint=/usr/local/bin/node',image,'/job.mjs']
            proc=subprocess.run(argv,stdin=subprocess.DEVNULL,capture_output=True,timeout=55,env=docker_env(),check=False)
            out=proc.stdout
            if proc.returncode or len(out)<4096 or len(out)>MEDIA_MAX or out[4:8]!=b'ftyp':return None,'media_failed'
            return out,None
        except (OSError,subprocess.TimeoutExpired):return None,'media_unconfirmed'
        finally:
            try:subprocess.run([DOCKER,'rm','-f','rovor-media-'+job],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=4,env=docker_env(),check=False)
            except (OSError,subprocess.TimeoutExpired):pass

def graphics_image_ready(image):
    try:return GRAPHICS_SOURCE.is_file() and GRAPHICS_MARK.is_file() and digest(GRAPHICS_MARK.read_bytes())==GRAPHICS_MARK_SHA and media_image_ready(image)
    except OSError:return False

def commercial_source_ready():
    try:return COMMERCIAL_SOURCE.is_file() and digest(COMMERCIAL_SOURCE.read_bytes())==COMMERCIAL_SOURCE_SHA
    except OSError:return False

def run_graphics(image,job,recipe=GRAPHICS_RECIPE):
    if not IMAGE.fullmatch(image or '') or not ID.fullmatch(job) or not graphics_image_ready(image):return None,'graphics_unavailable'
    if recipe not in (GRAPHICS_RECIPE,COMMERCIAL_RECIPE):return None,'graphics_unavailable'
    input_source=COMMERCIAL_SOURCE if recipe==COMMERCIAL_RECIPE else GRAPHICS_SOURCE
    if not input_source.is_file() or recipe==COMMERCIAL_RECIPE and not commercial_source_ready():return None,'graphics_unavailable'
    argv=[DOCKER,'run','--rm','--pull=never','--name','rovor-graphics-'+job,'--network=none','--ipc=none','--read-only','--user=65534:65534','--cap-drop=ALL','--security-opt=no-new-privileges=true','--memory=320m','--memory-swap=320m','--cpus=0.6','--pids-limit=48','--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=12m,mode=1777','--log-driver=none','--env=OPENBLAS_NUM_THREADS=1','--env=OMP_NUM_THREADS=1','--mount','type=bind,source='+str(input_source)+',target=/job.py,readonly','--mount','type=bind,source='+str(GRAPHICS_MARK)+',target=/mark.png,readonly','--entrypoint=/usr/bin/python3',image,'-I','-B','/job.py']
    try:
        r=subprocess.run(argv,stdin=subprocess.DEVNULL,capture_output=True,timeout=100,env=docker_env(),check=False)
        if r.returncode or len(r.stdout)>GRAPHICS_REPLY:return None,'graphics_failed'
        receipt=strict_json(r.stdout)
        if set(receipt)!={'bytes','sha256','content_b64','poster_bytes','poster_sha256','poster_b64'}:return None,'graphics_failed'
        for k,low,high in [('',4096,MEDIA_MAX),('poster_',1024,250000)]:
            data=base64.b64decode(receipt[k+'content_b64' if not k else 'poster_b64'],validate=True)
            if type(receipt[k+'bytes']) is not int or not low<=len(data)<=high or len(data)!=receipt[k+'bytes'] or digest(data)!=receipt[k+'sha256']:return None,'graphics_failed'
        return receipt,None
    except (OSError,ValueError,TypeError,subprocess.TimeoutExpired):return None,'graphics_unconfirmed'
    finally:
        try:subprocess.run([DOCKER,'rm','-f','rovor-graphics-'+job],stdin=subprocess.DEVNULL,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=4,env=docker_env(),check=False)
        except (OSError,subprocess.TimeoutExpired):pass

class Broker:
    def __init__(self, ledger, image, runtime, execute=run_docker, repo_execute=run_repo_docker, voice_execute=run_voice, media_execute=run_media, media_image=None, graphics_image=None, graphics_execute=run_graphics):
        if not IMAGE.fullmatch(image): raise ValueError("unpinned_image")
        self.image, self.runtime, self.execute, self.repo_execute = image, runtime, execute, repo_execute
        self.voice_execute=voice_execute
        self.media_execute=media_execute;self.media_image=media_image;self.graphics_image=graphics_image;self.graphics_execute=graphics_execute
        self.ledger_dir = Path(ledger).resolve().parent
        self.db = sqlite3.connect(ledger, isolation_level=None)
        self.db.execute("PRAGMA synchronous=FULL")
        self.db.execute("CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY,code_sha TEXT NOT NULL,kind TEXT NOT NULL,result TEXT)")
    def storage_available(self):
        # Receipts stay durable across the lifetime of the workforce. Historical
        # invocation counts are not a service limit; protect real disk space.
        # Existing nonce lookups are served before this gate, even on low disk.
        try:
            usage = shutil.disk_usage(self.ledger_dir)
            return usage.free >= max(MIN_LEDGER_FREE, usage.total // 100)
        except OSError:
            return False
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
        if not self.storage_available():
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
    def voice(self,request):
        if not isinstance(request,dict) or set(request)!={'format','op','job_id','text','text_sha256','voice','speed'} or request.get('format')!=VOICE_FORMAT or request.get('op')!='execute':return {'format':VOICE_FORMAT,'error':'invalid_voice_request'}
        job,text,sha,voice,speed=(request[k] for k in ('job_id','text','text_sha256','voice','speed'))
        if not isinstance(job,str) or not ID.fullmatch(job) or not isinstance(text,str) or not 1<=len(text)<=180 or len(text.encode())>720 or text!=text.strip() or any(ord(x)<32 or ord(x)==127 for x in text) or not isinstance(sha,str) or digest(text.encode())!=sha or not isinstance(voice,str) or voice not in VOICE_NAMES or type(speed) not in (float,int) or not .8<=speed<=1.2:return {'format':VOICE_FORMAT,'error':'invalid_voice_request'}
        base={'format':VOICE_FORMAT,'job_id':job,'text_sha256':sha,'voice':voice,'speed':speed}
        fp=digest(json.dumps([sha,voice,speed],separators=(',',':')).encode());existing=self.db.execute('SELECT code_sha,kind,result FROM runs WHERE id=?',(job,)).fetchone()
        if existing:
            if existing[:2]!=(fp,'voice'):return {**base,'state':'failed','error':'voice_unconfirmed'}
            return json.loads(existing[2]) if existing[2] else {**base,'state':'failed','error':'voice_unconfirmed'}
        if not self.storage_available():return {**base,'state':'failed','error':'voice_storage_cap'}
        self.db.execute('INSERT INTO runs(id,code_sha,kind,result) VALUES(?,?,?,NULL)',(job,fp,'voice'))
        data,error=self.voice_execute(job,{'text':text,'voice':voice,'speed':speed})
        # This exact error is emitted only before any execution starts. A
        # resource wait need not permanently consume the durable job nonce.
        if error=='voice_busy':
            self.db.execute('DELETE FROM runs WHERE id=? AND code_sha=? AND kind="voice" AND result IS NULL',(job,fp))
            return {**base,'state':'failed','error':'voice_busy'}
        result={**base,'state':'failed','error':error or 'voice_generation_failed'} if error or not data else {**base,'state':'complete',**data}
        self.db.execute('UPDATE runs SET result=? WHERE id=? AND result IS NULL',(json.dumps(result,separators=(',',':')),job))
        return result
    def media(self,request):
        if not self.media_image or not isinstance(request,dict) or set(request)!={'format','op','job_id','video_sha256','audio_sha256','video_b64','audio_b64'} or request['format']!=MEDIA_FORMAT or request['op']!='mux':return {'format':MEDIA_FORMAT,'error':'media_unavailable'}
        job,vs,aus=request['job_id'],request['video_sha256'],request['audio_sha256']
        if not isinstance(job,str) or not ID.fullmatch(job) or not isinstance(vs,str) or not DIGEST.fullmatch(vs) or not isinstance(aus,str) or not DIGEST.fullmatch(aus):return {'format':MEDIA_FORMAT,'error':'invalid_media_request'}
        base={'format':MEDIA_FORMAT,'job_id':job,'video_sha256':vs,'audio_sha256':aus,'image':self.media_image}
        try:v=base64.b64decode(request['video_b64'],validate=True);a=base64.b64decode(request['audio_b64'],validate=True)
        except (ValueError,TypeError):return {'format':MEDIA_FORMAT,'error':'invalid_media_request'}
        if not 4096<=len(v)<=1048576 or v[4:8]!=b'ftyp' or len(a)!=441044 or a[:4]!=b'RIFF' or a[8:12]!=b'WAVE' or digest(v)!=vs or digest(a)!=aus:return {'format':MEDIA_FORMAT,'error':'invalid_media_request'}
        fp=digest((vs+aus).encode());old=self.db.execute('SELECT code_sha,kind,result FROM runs WHERE id=?',(job,)).fetchone()
        if old:
            if old[:2]!=(fp,'media_mux'):return {**base,'state':'failed','error':'nonce_conflict'}
            return json.loads(old[2]) if old[2] else {**base,'state':'uncertain','error':'media_unconfirmed'}
        if not self.storage_available():return {**base,'state':'failed','error':'media_storage_cap'}
        self.db.execute('INSERT INTO runs(id,code_sha,kind,result) VALUES(?,?,?,NULL)',(job,fp,'media_mux'))
        data,error=self.media_execute(self.media_image,job,v,a,self.runtime)
        result={**base,'state':'failed','error':error or 'media_failed'} if error or not data else {**base,'state':'complete','bytes':len(data),'sha256':digest(data),'content_b64':base64.b64encode(data).decode('ascii')}
        self.db.execute('UPDATE runs SET result=? WHERE id=? AND result IS NULL',(json.dumps(result,separators=(',',':')),job))
        return result

    def graphics(self,request):
        if not self.graphics_image or not isinstance(request,dict) or set(request)!={'format','op','job_id','recipe','brand_sha256'} or request['format']!=GRAPHICS_FORMAT or request['op']!='render' or request['recipe'] not in (GRAPHICS_RECIPE,COMMERCIAL_RECIPE) or request['brand_sha256']!=GRAPHICS_MARK_SHA or not isinstance(request['job_id'],str) or not ID.fullmatch(request['job_id']):return {'format':GRAPHICS_FORMAT,'error':'invalid_graphics_request'}
        if request['recipe']==COMMERCIAL_RECIPE and not commercial_source_ready():return {'format':GRAPHICS_FORMAT,'error':'graphics_unavailable'}
        job=request['job_id'];recipe=request['recipe'];base={'format':GRAPHICS_FORMAT,'job_id':job,'recipe':recipe,'brand_sha256':GRAPHICS_MARK_SHA,'image':self.graphics_image}
        fp=digest((recipe+GRAPHICS_MARK_SHA).encode());old=self.db.execute('SELECT code_sha,kind,result FROM runs WHERE id=?',(job,)).fetchone()
        if old:
            if old[:2]!=(fp,'graphics_motion'):return {**base,'state':'failed','error':'nonce_conflict'}
            return json.loads(old[2]) if old[2] else {**base,'state':'uncertain','error':'graphics_unconfirmed'}
        if not self.storage_available():return {**base,'state':'failed','error':'graphics_storage_cap'}
        self.db.execute('INSERT INTO runs(id,code_sha,kind,result) VALUES(?,?,?,NULL)',(job,fp,'graphics_motion'))
        data,error=self.graphics_execute(self.graphics_image,job,recipe) if recipe==COMMERCIAL_RECIPE else self.graphics_execute(self.graphics_image,job)
        result={**base,'state':'failed','error':error or 'graphics_failed'} if error or not data else {**base,'state':'complete',**data}
        self.db.execute('UPDATE runs SET result=? WHERE id=? AND result IS NULL',(json.dumps(result,separators=(',',':')),job))
        return result

    def handle(self, request):
        if isinstance(request,dict) and request.get("format") == GRAPHICS_FORMAT:return self.graphics(request)
        if isinstance(request,dict) and request.get("format") == MEDIA_FORMAT:return self.media(request)
        if isinstance(request,dict) and request.get("format") == VOICE_FORMAT:return self.voice(request)
        if isinstance(request,dict) and request.get("format") == REPO_FORMAT:
            return self.repo(request)
        if request == {"format": FORMAT, "op": "hello"}:
            return {"format":FORMAT,"ready":True,"image":self.image,"csv_stdlib_v1":True,**({"repo_worktree_v1":True} if REPO_SOURCE.is_file() else {}),**({"voice_v1":True} if voice_ready() and voice_headroom() else {}),**({"media_mux_v1":True,"media_image":self.media_image} if self.media_image else {}),**({"graphics_motion_v1":True,"graphics_image":self.graphics_image,**({"commercial_graphics_v1":True} if commercial_source_ready() else {})} if self.graphics_image else {})}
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
        if not self.storage_available():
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
    media_image=os.environ.get("ROVOR_MEDIA_IMAGE","")
    graphics_image=os.environ.get("ROVOR_GRAPHICS_IMAGE","")
    broker=Broker("/var/lib/rovor-python-sandbox/attempts.sqlite",image,"/run/rovor-python-sandbox",media_image=media_image if media_image_ready(media_image) else None,graphics_image=graphics_image if graphics_image_ready(graphics_image) else None)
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
                if len(raw)>20000 and (not isinstance(request,dict) or request.get('format') not in (REPO_FORMAT,MEDIA_FORMAT)):raise ValueError('request_cap')
                result=broker.handle(request)
                output=json.dumps(result,separators=(",",":")).encode()
                if len(output)>(GRAPHICS_REPLY if isinstance(request,dict) and request.get("format")==GRAPHICS_FORMAT else MEDIA_REPLY if isinstance(request,dict) and request.get("format")==MEDIA_FORMAT else VOICE_REPLY if isinstance(request,dict) and request.get("format")==VOICE_FORMAT else MAX_REPLY): raise ValueError("response_cap")
                conn.settimeout(3);conn.sendall(output)
            except Exception:
                # Never log model source/output or private environment.
                try: conn.sendall(b'{"format":"rovor.python_sandbox.v1","error":"sandbox_unconfirmed"}')
                except OSError: pass

if __name__=="__main__":
    serve()
