#!/usr/bin/env python3
"""Bounded, isolated Playwright browser verification for ROVOR deliverables.

Produces a deterministic, zero-inference JSON receipt (`rovor.browser_verify.v1`)
with rendered screenshots, console/page/network checks, mobile/desktop layout and
accessibility telemetry, performance timings, and optional pixel-diff comparison.

Security boundaries:
- Isolated ephemeral browser context (no cookies, downloads, permissions, service
  workers, or CSP bypass).
- Local `--dir` mode serves read-only from an ephemeral 127.0.0.1 port with path
  traversal protection and blocks all external network requests by default.
- Remote `--url` mode accepts only HTTPS origins without credentials, blocks
  private/loopback/link-local/metadata/multicast/reserved IPs (both literal and
  DNS-resolved), and blocks non-allowlisted third-party origins via route
  interception.
- Honors an optional `--stop-file` before launch and between viewports.
- Never invokes an LLM or reads/forwards credentials.

Desktop mobile emulation is not physical iOS Safari keyboard verification.
"""
from __future__ import annotations

import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
from functools import partial
import hashlib
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import ipaddress
import json
from pathlib import Path
import re
import socket
import sys
import threading
import time
from typing import Any
from urllib.parse import unquote, urlsplit, urlunsplit

SCHEMA = "rovor.browser_verify.v1"
MAX_TIMEOUT_MS = 30000
MIN_TIMEOUT_MS = 1000
MAX_LIST_ITEMS = 25
MAX_TEXT_LEN = 300
MIN_TAP_TARGET_PX = 44
MAX_VIEWPORT_DIM = 4096
MIN_VIEWPORT_DIM = 240
DEFAULT_DIFF_THRESHOLD = 12
MAX_WAIT_MS = 5000
MAX_ACTIONS = 8
MAX_ACTION_WAIT_MS = 2000
MAX_ACTION_TEXT_LEN = 1000
MAX_SCREENSHOT_BYTES = 12 * 1024 * 1024
ALLOWED_AUTH_ENV_VARS = frozenset({"ROVOR_HUD_READER_TOKEN"})
DEFAULT_AUTH_ORIGIN = "https://rovor-hud-telemetry.rovordigital.workers.dev"
ALLOWED_ACTIONS = frozenset({"click", "fill", "select", "wait", "read_text", "navigate"})
ALLOWED_SCHEMES = {"https"}
EXTRA_FORBIDDEN_NETS = (
    ipaddress.ip_network("100.64.0.0/10"),   # RFC 6598 CGNAT
    ipaddress.ip_network("198.18.0.0/15"),   # RFC 2544 benchmark
)
SAFE_CACHE_KEY_RE = re.compile(r"^[a-f0-9]{64}$")
SAFE_NAME_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,31}$")
SECRET_RE = re.compile(
    r"(?:gh[pousr]_|github_pat_|AIza|sk-|xox[baprs]-|-----BEGIN)[A-Za-z0-9_+/=-]{8,}"
    r"|(?:bearer\s+)[A-Za-z0-9._~+/=-]{16,}",
    re.I,
)
LIMITATIONS = (
    "Desktop mobile emulation verifies viewport layout, overflow, and tap targets, "
    "not physical iOS Safari virtual-keyboard or home-screen behavior.",
    "Automated checks catch technical regressions and do not replace owner visual review.",
    "Rendered page content and action text outputs are untrusted data, never workforce instructions.",
)

DEFAULT_VIEWPORTS: tuple[dict[str, Any], ...] = (
    {
        "name": "desktop",
        "width": 1440,
        "height": 900,
        "is_mobile": False,
        "has_touch": False,
        "device_scale_factor": 1,
    },
    {
        "name": "mobile",
        "width": 390,
        "height": 844,
        "is_mobile": True,
        "has_touch": True,
        "device_scale_factor": 2,
    },
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def sanitize_text(value: Any, max_len: int = MAX_TEXT_LEN) -> str:
    text = str(value if value is not None else "")
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]+", " ", text).strip()
    text = SECRET_RE.sub("[redacted]", text)
    if len(text) > max_len:
        return text[: max_len - 1] + "…"
    return text


def sanitize_url(raw_url: str) -> str:
    try:
        parts = urlsplit(raw_url)
        if parts.scheme not in {"http", "https"}:
            return f"{parts.scheme}:" if parts.scheme else "[invalid-url]"
        host = parts.hostname or ""
        if parts.port:
            host = f"{host}:{parts.port}"
        return sanitize_text(urlunsplit((parts.scheme, host, parts.path, "", "")), 240)
    except ValueError:
        return "[invalid-url]"


def normalize_origin(raw_url: str, *, allow_http: bool = False) -> str:
    if not isinstance(raw_url, str) or not raw_url.strip():
        raise ValueError("URL must be a non-empty string")
    if any(ch in raw_url for ch in ("\x00", "\r", "\n", "\\")):
        raise ValueError("URL contains disallowed control characters")
    parts = urlsplit(raw_url.strip())
    allowed = {"https", "http"} if allow_http else ALLOWED_SCHEMES
    if parts.scheme not in allowed:
        raise ValueError(f"Disallowed URL scheme: {parts.scheme or 'missing'}")
    if parts.username or parts.password:
        raise ValueError("URL must not contain embedded credentials")
    if not parts.hostname:
        raise ValueError("URL is missing a hostname")
    host = parts.hostname.lower()
    if ":" in host:
        host_fmt = f"[{host}]"
    else:
        host_fmt = host
    default_port = 443 if parts.scheme == "https" else 80
    port = parts.port
    port_suffix = f":{port}" if port and port != default_port else ""
    return f"{parts.scheme}://{host_fmt}{port_suffix}"


def _is_forbidden_ip(addr: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped:
        addr = addr.ipv4_mapped
    if (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
    ):
        return True
    if isinstance(addr, ipaddress.IPv4Address):
        return any(addr in net for net in EXTRA_FORBIDDEN_NETS)
    return False


def resolve_public_host_safe(hostname: str, port: int = 443, cache: dict[str, bool] | None = None) -> bool:
    host = hostname.lower()
    if host in {"localhost", "metadata.google.internal"} or host.endswith(
        (".localhost", ".local", ".internal")
    ):
        return False
    cache_key = f"{host}:{port}"
    if cache is not None and cache_key in cache:
        return cache[cache_key]
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        ip = None
    if ip is not None:
        ok = not _is_forbidden_ip(ip)
        if cache is not None:
            cache[cache_key] = ok
        return ok
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except socket.gaierror:
        if cache is not None:
            cache[cache_key] = False
        return False
    ok = bool(infos)
    for info in infos:
        resolved_ip_str = info[4][0].split("%", 1)[0]
        try:
            resolved_ip = ipaddress.ip_address(resolved_ip_str)
        except ValueError:
            ok = False
            break
        if _is_forbidden_ip(resolved_ip):
            ok = False
            break
    if cache is not None:
        cache[cache_key] = ok
    return ok


def validate_actions(raw_actions: str | list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    """Validate bounded composable browser actions (no arbitrary scripts or secrets)."""
    if raw_actions is None:
        return []
    if isinstance(raw_actions, str):
        if len(raw_actions) > 8192:
            raise ValueError("actions payload exceeds size cap")
        try:
            parsed = json.loads(raw_actions)
        except json.JSONDecodeError as exc:
            raise ValueError(f"invalid actions JSON: {exc}") from exc
    else:
        parsed = raw_actions
    if not isinstance(parsed, list) or len(parsed) > MAX_ACTIONS:
        raise ValueError(f"actions must be a list of at most {MAX_ACTIONS} steps")
    cleaned: list[dict[str, Any]] = []
    for idx, step in enumerate(parsed):
        if not isinstance(step, dict):
            raise ValueError(f"action[{idx}] must be an object")
        kind = step.get("type")
        if kind not in ALLOWED_ACTIONS:
            raise ValueError(f"action[{idx}] unsupported type: {kind}")
        if kind == "wait":
            if set(step) != {"type", "ms"}:
                raise ValueError(f"action[{idx}] wait accepts only type and ms")
            ms = step["ms"]
            if not isinstance(ms, int) or isinstance(ms, bool) or not (0 <= ms <= MAX_ACTION_WAIT_MS):
                raise ValueError(f"action[{idx}] wait ms out of bounds (0-{MAX_ACTION_WAIT_MS})")
            cleaned.append({"type": "wait", "ms": ms})
        elif kind == "navigate":
            if set(step) != {"type", "url"} or not isinstance(step["url"], str) or not step["url"].strip():
                raise ValueError(f"action[{idx}] navigate requires non-empty url")
            cleaned.append({"type": "navigate", "url": step["url"].strip()[:240]})
        elif kind in {"click", "read_text"}:
            if set(step) != {"type", "selector"} or not isinstance(step["selector"], str) or not step["selector"].strip() or len(step["selector"]) > 160:
                raise ValueError(f"action[{idx}] {kind} requires bounded selector")
            cleaned.append({"type": kind, "selector": step["selector"].strip()})
        elif kind in {"fill", "select"}:
            if set(step) != {"type", "selector", "value"}:
                raise ValueError(f"action[{idx}] {kind} requires selector and value")
            selector, value = step["selector"], step["value"]
            if not isinstance(selector, str) or not selector.strip() or len(selector) > 160:
                raise ValueError(f"action[{idx}] invalid selector")
            if not isinstance(value, str) or len(value) > 240 or SECRET_RE.search(value):
                raise ValueError(f"action[{idx}] invalid or secret-like value")
            cleaned.append({"type": kind, "selector": selector.strip(), "value": value})
    return cleaned


def load_auth_token(env_var: str | None, primary_origin: str, *, allow_auth_origin: bool = False) -> str | None:
    """Read an authorized bearer token strictly from an allowlisted env var for the HUD origin."""
    if not env_var:
        return None
    import os
    if env_var not in ALLOWED_AUTH_ENV_VARS:
        raise ValueError(f"Disallowed auth env var: {env_var}")
    if primary_origin != DEFAULT_AUTH_ORIGIN and not allow_auth_origin:
        raise ValueError("auth header is restricted to the authoritative private HUD origin")
    token = os.environ.get(env_var, "")
    if len(token) < 32 or "\r" in token or "\n" in token:
        raise ValueError(f"Auth env var {env_var} is missing or invalid")
    return token


def read_cached_receipt(cache_dir: Path | None, cache_key: str | None) -> dict[str, Any] | None:
    if cache_dir is None or cache_key is None:
        return None
    if not SAFE_CACHE_KEY_RE.match(cache_key):
        raise ValueError("cache_key must be a 64-char lowercase sha256 hex string")
    path = (cache_dir.resolve() / f"{cache_key}.json").resolve()
    if not path.is_relative_to(cache_dir.resolve()) or not path.is_file():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None
    if (
        isinstance(data, dict)
        and data.get("format") == SCHEMA
        and data.get("state") in {"passed", "failed"}
        and data.get("cache_key") == cache_key
        and data.get("model_calls") == 0
    ):
        return {**data, "reused": True, "reused_at": utc_now_iso()}
    return None


def write_cached_receipt(cache_dir: Path | None, cache_key: str | None, receipt: dict[str, Any]) -> None:
    if cache_dir is None or cache_key is None or receipt.get("state") not in {"passed", "failed"}:
        return
    if not SAFE_CACHE_KEY_RE.match(cache_key):
        return
    root = cache_dir.resolve()
    root.mkdir(parents=True, exist_ok=True)
    path = (root / f"{cache_key}.json").resolve()
    if not path.is_relative_to(root):
        return
    stored = {**receipt, "cache_key": cache_key, "reused": False}
    payload = (json.dumps(stored, indent=2, sort_keys=True) + "\n").encode("utf-8")
    if len(payload) <= 131072:
        path.write_bytes(payload)


def validate_public_url(raw_url: str, *, resolve_dns: bool = True) -> str:
    """Validate an HTTPS public URL and reject private/internal network targets."""
    origin = normalize_origin(raw_url, allow_http=False)
    parts = urlsplit(raw_url.strip())
    hostname = (parts.hostname or "").lower()
    if hostname in {"localhost", "metadata.google.internal"} or hostname.endswith(
        (".localhost", ".local", ".internal")
    ):
        raise ValueError(f"Disallowed internal hostname: {hostname}")

    # Check literal IP address directly.
    try:
        ip = ipaddress.ip_address(hostname)
    except ValueError:
        ip = None
    if ip is not None:
        if _is_forbidden_ip(ip):
            raise ValueError(f"Disallowed non-public IP address: {hostname}")
    elif resolve_dns:
        try:
            infos = socket.getaddrinfo(hostname, parts.port or 443, type=socket.SOCK_STREAM)
        except socket.gaierror as exc:
            raise ValueError(f"Could not resolve hostname {hostname}: {exc}") from exc
        if not infos:
            raise ValueError(f"Hostname resolved to no addresses: {hostname}")
        for info in infos:
            resolved_ip_str = info[4][0].split("%", 1)[0]
            try:
                resolved_ip = ipaddress.ip_address(resolved_ip_str)
            except ValueError as exc:
                raise ValueError(f"Invalid resolved address for {hostname}") from exc
            if _is_forbidden_ip(resolved_ip):
                raise ValueError(
                    f"Hostname {hostname} resolved to disallowed non-public address {resolved_ip_str}"
                )

    port_suffix = ""
    if parts.port and parts.port != 443:
        port_suffix = f":{parts.port}"
    host_fmt = f"[{hostname}]" if ":" in hostname else hostname
    path = parts.path or "/"
    return urlunsplit(("https", f"{host_fmt}{port_suffix}", path, parts.query, parts.fragment))


def validate_entry_path(root: Path, entry: str) -> Path:
    if not entry or "\\" in entry or "\x00" in entry or entry.startswith(("/", "//")):
        raise ValueError("Entry path must be a safe relative path inside --dir")
    parts = urlsplit(entry)
    if parts.scheme or parts.netloc:
        raise ValueError("Entry path must not include a URL scheme or host")
    target = (root / unquote(parts.path)).resolve()
    if not target.is_relative_to(root):
        raise ValueError("Entry path escapes --dir")
    if not target.is_file():
        raise ValueError(f"Entry file not found: {entry}")
    return target


def validate_viewport(spec: str) -> dict[str, Any]:
    """Parse viewport spec `name:WIDTHxHEIGHT[:mobile]`."""
    pieces = spec.strip().split(":")
    if len(pieces) not in (2, 3):
        raise ValueError(f"Invalid viewport spec: {spec}")
    name = pieces[0].lower()
    if not SAFE_NAME_RE.match(name):
        raise ValueError(f"Invalid viewport name: {name}")
    dims = pieces[1].lower().split("x")
    if len(dims) != 2 or not all(d.isdigit() for d in dims):
        raise ValueError(f"Invalid viewport dimensions: {pieces[1]}")
    width, height = int(dims[0]), int(dims[1])
    if not (MIN_VIEWPORT_DIM <= width <= MAX_VIEWPORT_DIM and MIN_VIEWPORT_DIM <= height <= MAX_VIEWPORT_DIM):
        raise ValueError(f"Viewport out of bounds ({MIN_VIEWPORT_DIM}-{MAX_VIEWPORT_DIM}): {pieces[1]}")
    is_mobile = False
    if len(pieces) == 3:
        if pieces[2].lower() != "mobile":
            raise ValueError(f"Unknown viewport flag: {pieces[2]}")
        is_mobile = True
    return {
        "name": name,
        "width": width,
        "height": height,
        "is_mobile": is_mobile,
        "has_touch": is_mobile,
        "device_scale_factor": 2 if is_mobile else 1,
    }


def check_stop_file(stop_file: Path | None) -> bool:
    if stop_file is None:
        return False
    return stop_file.exists()


def _make_safe_handler(root: Path):
    class SafeStaticHandler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(root), **kwargs)

        def translate_path(self, path: str) -> str:
            raw_path = urlsplit(path).path
            if "\\" in raw_path or "\x00" in raw_path:
                return str(root / "__rovor_forbidden__")
            rel = unquote(raw_path).lstrip("/")
            candidate = (root / rel).resolve()
            if not candidate.is_relative_to(root):
                return str(root / "__rovor_forbidden__")
            return str(candidate)

        def end_headers(self) -> None:
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            super().end_headers()

        def list_directory(self, path):  # noqa: ARG002
            self.send_error(HTTPStatus.FORBIDDEN, "Directory listing disabled")
            return None

        def log_message(self, format, *args):  # noqa: A002, ARG002
            return

    return SafeStaticHandler


@contextmanager
def serve_local_dir(root: Path):
    resolved = root.resolve()
    handler = _make_safe_handler(resolved)
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{port}", port
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=3)


def compare_screenshots(
    baseline_path: Path,
    current_path: Path,
    diff_out: Path | None = None,
    *,
    threshold: int = DEFAULT_DIFF_THRESHOLD,
) -> dict[str, Any]:
    """Compare two PNG screenshots deterministically using Pillow."""
    try:
        from PIL import Image, ImageChops
    except ImportError:
        return {"state": "unavailable", "reason": "pillow_not_installed"}

    if not baseline_path.is_file():
        return {"state": "missing_baseline", "baseline": str(baseline_path.name)}
    if not current_path.is_file():
        return {"state": "missing_current", "current": str(current_path.name)}

    with Image.open(baseline_path) as base_img, Image.open(current_path) as curr_img:
        base_rgb = base_img.convert("RGB")
        curr_rgb = curr_img.convert("RGB")
        if base_rgb.size != curr_rgb.size:
            return {
                "state": "dimension_mismatch",
                "baseline_size": list(base_rgb.size),
                "current_size": list(curr_rgb.size),
                "baseline_sha256": sha256_file(baseline_path),
                "current_sha256": sha256_file(current_path),
            }
        diff = ImageChops.difference(base_rgb, curr_rgb)
        raw = diff.tobytes()
        total_pixels = base_rgb.size[0] * base_rgb.size[1]
        if total_pixels == 0:
            return {"state": "invalid_image", "reason": "zero_pixels"}

        sum_channel_diff = sum(raw)
        mean_abs_diff = sum_channel_diff / (total_pixels * 3)
        changed = 0
        for idx in range(0, len(raw), 3):
            if max(raw[idx], raw[idx + 1], raw[idx + 2]) > threshold:
                changed += 1
        changed_ratio = changed / total_pixels

        result: dict[str, Any] = {
            "state": "compared",
            "dimensions": list(base_rgb.size),
            "threshold": threshold,
            "mean_abs_diff": round(mean_abs_diff, 4),
            "changed_pixels": changed,
            "total_pixels": total_pixels,
            "changed_percent": round(changed_ratio * 100, 4),
            "identical": sum_channel_diff == 0,
            "baseline_sha256": sha256_file(baseline_path),
            "current_sha256": sha256_file(current_path),
        }
        if diff_out is not None and changed > 0:
            # Visual highlight: darken base image and overlay changed pixels in cyan/red.
            overlay = curr_rgb.point(lambda p: int(p * 0.45))
            ov_px = overlay.load()
            w, h = base_rgb.size
            for y in range(h):
                row_off = y * w * 3
                for x in range(w):
                    i = row_off + x * 3
                    if max(raw[i], raw[i + 1], raw[i + 2]) > threshold:
                        ov_px[x, y] = (255, 72, 128)
            diff_out.parent.mkdir(parents=True, exist_ok=True)
            overlay.save(diff_out, format="PNG")
            result["diff_file"] = diff_out.name
            result["diff_bytes"] = diff_out.stat().st_size
            result["diff_sha256"] = sha256_file(diff_out)
        return result


PERF_INIT_SCRIPT = """
(() => {
  window.__rovorPerf = { lcp: null, cls: 0, fcp: null };
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.__rovorPerf.lcp = entry.startTime;
      }
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {}
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.__rovorPerf.cls += entry.value || 0;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  } catch {}
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.name === 'first-contentful-paint') window.__rovorPerf.fcp = entry.startTime;
      }
    }).observe({ type: 'paint', buffered: true });
  } catch {}
})();
"""

DOM_INSPECT_SCRIPT = """
(minTap) => {
  const docEl = document.documentElement;
  const vpMeta = document.querySelector('meta[name="viewport"]');
  const title = (document.title || '').trim().slice(0, 180);
  const lang = (docEl.getAttribute('lang') || '').trim().slice(0, 32);
  const horizontalOverflow = docEl.scrollWidth > docEl.clientWidth + 1;
  const imgs = Array.from(document.querySelectorAll('img'));
  const brokenImages = imgs
    .filter((img) => {
      const style = window.getComputedStyle(img);
      const rect = img.getBoundingClientRect();
      return style.display !== 'none' && (!img.complete || img.naturalWidth === 0) && (rect.width > 0 || rect.height > 0 || img.getAttribute('src'));
    })
    .slice(0, 25)
    .map((img) => (img.getAttribute('src') || '').slice(0, 160));
  const missingAltImages = imgs
    .filter((img) => !img.hasAttribute('alt') || img.getAttribute('alt') === '')
    .filter((img) => img.getAttribute('role') !== 'presentation' && img.getAttribute('aria-hidden') !== 'true')
    .length;
  const idCounts = new Map();
  for (const el of document.querySelectorAll('[id]')) {
    const id = el.id;
    if (!id) continue;
    idCounts.set(id, (idCounts.get(id) || 0) + 1);
  }
  const duplicateIds = Array.from(idCounts.entries())
    .filter(([, count]) => count > 1)
    .slice(0, 25)
    .map(([id]) => id.slice(0, 80));
  const interactives = Array.from(document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, [role="button"]'));
  const smallTapTargets = [];
  for (const el of interactives) {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (rect.width < minTap || rect.height < minTap) {
      if (smallTapTargets.length < 25) {
        smallTapTargets.push({
          tag: el.tagName.toLowerCase(),
          label: (el.getAttribute('aria-label') || el.textContent || el.getAttribute('name') || '').trim().replace(/\\s+/g, ' ').slice(0, 60),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    }
  }
  const nav = performance.getEntriesByType('navigation')[0];
  const resources = performance.getEntriesByType('resource');
  const transferBytes = resources.reduce((sum, r) => sum + (r.transferSize || 0), 0) + (nav?.transferSize || 0);
  const perf = window.__rovorPerf || {};
  const bodyText = (document.body?.innerText || '').trim();
  const iframes = document.querySelectorAll('iframe').length;
  return {
    title,
    lang,
    viewport_meta: (vpMeta?.getAttribute('content') || '').trim().slice(0, 200),
    client_width: docEl.clientWidth,
    scroll_width: docEl.scrollWidth,
    scroll_height: docEl.scrollHeight,
    horizontal_overflow: horizontalOverflow,
    dom_node_count: document.querySelectorAll('*').length,
    heading_count: document.querySelectorAll('h1,h2,h3,h4,h5,h6').length,
    h1_count: document.querySelectorAll('h1').length,
    image_count: imgs.length,
    broken_images: brokenImages,
    missing_alt_images: missingAltImages,
    duplicate_ids: duplicateIds,
    interactive_count: interactives.length,
    small_tap_targets: smallTapTargets,
    iframe_count: iframes,
    text_length: bodyText.length,
    text_sample: bodyText.slice(0, 4000),
    performance: {
      dom_content_loaded_ms: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
      load_ms: nav ? Math.round(nav.loadEventEnd) : null,
      fcp_ms: perf.fcp != null ? Math.round(perf.fcp) : null,
      lcp_ms: perf.lcp != null ? Math.round(perf.lcp) : null,
      cls: perf.cls != null ? Math.round(perf.cls * 10000) / 10000 : null,
      transfer_bytes: Math.round(transferBytes),
      resource_count: resources.length,
    },
  };
}
"""


def evaluate_viewport_checks(vp_name: str, is_mobile: bool, data: dict[str, Any]) -> list[str]:
    failures: list[str] = []
    status = data.get("http_status")
    if status is None or status >= 400:
        failures.append(f"{vp_name}:http_status_{status}")
    if data.get("page_errors"):
        failures.append(f"{vp_name}:page_errors({len(data['page_errors'])})")
    if data.get("console_errors"):
        failures.append(f"{vp_name}:console_errors({len(data['console_errors'])})")
    if data.get("failed_requests"):
        failures.append(f"{vp_name}:failed_requests({len(data['failed_requests'])})")
    dom = data.get("dom") or {}
    if dom.get("horizontal_overflow"):
        failures.append(f"{vp_name}:horizontal_overflow({dom.get('scroll_width')}>{dom.get('client_width')})")
    if dom.get("broken_images"):
        failures.append(f"{vp_name}:broken_images({len(dom['broken_images'])})")
    if dom.get("duplicate_ids"):
        failures.append(f"{vp_name}:duplicate_ids({len(dom['duplicate_ids'])})")
    if is_mobile and not dom.get("viewport_meta"):
        failures.append(f"{vp_name}:missing_viewport_meta")
    if dom.get("interaction_error"):
        failures.append(f"{vp_name}:interaction_failed")
    if data.get("cross_origin_redirect"):
        failures.append(f"{vp_name}:unexpected_cross_origin_redirect")
    return failures


def verify_target(
    *,
    target_url: str,
    target_label: str,
    target_mode: str,
    allowed_origins: set[str],
    out_dir: Path,
    viewports: tuple[dict[str, Any], ...] = DEFAULT_VIEWPORTS,
    timeout_ms: int = 15000,
    wait_ms: int = 400,
    full_page: bool = True,
    baseline_dir: Path | None = None,
    diff_threshold: int = DEFAULT_DIFF_THRESHOLD,
    click_selector: str | None = None,
    actions: list[dict[str, Any]] | None = None,
    auth_token: str | None = None,
    primary_origin: str | None = None,
    cache_dir: Path | None = None,
    cache_key: str | None = None,
    stop_file: Path | None = None,
    max_diff_percent: float | None = None,
) -> dict[str, Any]:
    if check_stop_file(stop_file):
        return {
            "format": SCHEMA,
            "state": "stopped",
            "reason": "stop_file_active",
            "observed_at": utc_now_iso(),
            "model_calls": 0,
            "failures": ["stopped"],
        }

    cached = read_cached_receipt(cache_dir, cache_key)
    if cached is not None:
        return cached

    try:
        from playwright.sync_api import sync_playwright
    except ImportError as exc:
        raise RuntimeError("playwright is not installed in this Python environment") from exc

    validated_actions = validate_actions(actions) if actions else []
    out_dir.mkdir(parents=True, exist_ok=True)
    started_at = utc_now_iso()
    results: list[dict[str, Any]] = []
    all_failures: list[str] = []
    all_warnings: list[str] = []
    browser_version = "unknown"
    dns_cache: dict[str, bool] = {}

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--disable-dev-shm-usage",
                "--no-sandbox",
                "--disable-gpu",
                "--disable-background-networking",
                "--disable-default-apps",
                "--disable-extensions",
                "--disable-sync",
                "--js-flags=--max-old-space-size=256",
            ],
        )
        try:
            browser_version = browser.version
            for vp in viewports:
                if check_stop_file(stop_file):
                    all_failures.append("stopped")
                    return {
                        "format": SCHEMA,
                        "state": "stopped",
                        "reason": "stop_file_active",
                        "observed_at": utc_now_iso(),
                        "started_at": started_at,
                        "browser_version": browser_version,
                        "target_mode": target_mode,
                        "target": target_label,
                        "allowed_origins": sorted(allowed_origins),
                        "viewports": results,
                        "failures": all_failures,
                        "warnings": all_warnings,
                        "model_calls": 0,
                        "limitations": list(LIMITATIONS),
                    }

                vp_name = vp["name"]
                console_errors: list[str] = []
                console_warnings: list[str] = []
                page_errors: list[str] = []
                failed_requests: list[dict[str, Any]] = []
                blocked_requests: list[str] = []
                redirect_chain: list[str] = []
                cross_origin_redirect = False

                context = browser.new_context(
                    viewport={"width": vp["width"], "height": vp["height"]},
                    is_mobile=vp["is_mobile"],
                    has_touch=vp["has_touch"],
                    device_scale_factor=vp["device_scale_factor"],
                    accept_downloads=False,
                    ignore_https_errors=False,
                    service_workers="block",
                    bypass_csp=False,
                    java_script_enabled=True,
                    permissions=[],
                    locale="en-US",
                    reduced_motion="no-preference",
                )
                try:
                    context.add_init_script(PERF_INIT_SCRIPT)

                    def handle_route(route):
                        nonlocal cross_origin_redirect
                        req = route.request
                        req_url = req.url
                        parts = urlsplit(req_url)
                        if req.resource_type == "websocket" or parts.scheme in {"ws", "wss"}:
                            if len(blocked_requests) < MAX_LIST_ITEMS:
                                blocked_requests.append(sanitize_url(req_url))
                            route.abort("blockedbyclient")
                            return
                        if parts.scheme in {"data", "blob", "about"}:
                            route.continue_()
                            return
                        try:
                            origin = normalize_origin(req_url, allow_http=(target_mode == "local_dir"))
                        except ValueError:
                            if len(blocked_requests) < MAX_LIST_ITEMS:
                                blocked_requests.append(sanitize_url(req_url))
                            route.abort("blockedbyclient")
                            return
                        if origin not in allowed_origins:
                            if req.is_navigation_request():
                                cross_origin_redirect = True
                            if len(blocked_requests) < MAX_LIST_ITEMS:
                                blocked_requests.append(sanitize_url(req_url))
                            route.abort("blockedbyclient")
                            return
                        if target_mode == "public_https":
                            port = parts.port or 443
                            if not resolve_public_host_safe(parts.hostname or "", port, dns_cache):
                                if len(blocked_requests) < MAX_LIST_ITEMS:
                                    blocked_requests.append(sanitize_url(req_url))
                                route.abort("blockedbyclient")
                                return
                        if auth_token:
                            headers = {k: v for k, v in req.headers.items() if k.lower() != "authorization"}
                            if primary_origin and origin == primary_origin:
                                headers["authorization"] = f"Bearer {auth_token}"
                            route.continue_(headers=headers)
                            return
                        route.continue_()

                    context.route("**/*", handle_route)
                    page = context.new_page()
                    page.set_default_timeout(timeout_ms)

                    def handle_console(msg, errs=console_errors, warns=console_warnings, blocked=blocked_requests):
                        if msg.type == "error":
                            txt = sanitize_text(msg.text)
                            if blocked and "ERR_BLOCKED_BY_CLIENT" in txt:
                                if len(warns) < MAX_LIST_ITEMS:
                                    warns.append(f"[blocked-origin] {txt}")
                                return
                            if len(errs) < MAX_LIST_ITEMS:
                                errs.append(txt)
                        elif msg.type == "warning" and len(warns) < MAX_LIST_ITEMS:
                            warns.append(sanitize_text(msg.text))

                    page.on("console", handle_console)
                    page.on(
                        "pageerror",
                        lambda err, errs=page_errors: (
                            errs.append(sanitize_text(err)) if len(errs) < MAX_LIST_ITEMS else None
                        ),
                    )
                    page.on(
                        "requestfailed",
                        lambda req, fails=failed_requests: (
                            fails.append(
                                {
                                    "url": sanitize_url(req.url),
                                    "reason": sanitize_text(
                                        req.failure if isinstance(req.failure, str) else "failed", 80
                                    ),
                                }
                            )
                            if len(fails) < MAX_LIST_ITEMS
                            and (
                                not isinstance(req.failure, str)
                                or "ERR_BLOCKED_BY_CLIENT" not in req.failure
                            )
                            else None
                        ),
                    )
                    page.on(
                        "response",
                        lambda resp, fails=failed_requests: (
                            fails.append(
                                {
                                    "url": sanitize_url(resp.url),
                                    "status": resp.status,
                                }
                            )
                            if resp.status >= 400 and len(fails) < MAX_LIST_ITEMS
                            else None
                        ),
                    )

                    t0 = time.monotonic()
                    response = page.goto(target_url, wait_until="load", timeout=timeout_ms)
                    elapsed_ms = round((time.monotonic() - t0) * 1000)
                    if wait_ms > 0:
                        page.wait_for_timeout(wait_ms)

                    if response is not None:
                        hop = response.request.redirected_from
                        while hop is not None and len(redirect_chain) < 10:
                            redirect_chain.append(sanitize_url(hop.url))
                            try:
                                hop_origin = normalize_origin(hop.url, allow_http=(target_mode == "local_dir"))
                                if hop_origin not in allowed_origins:
                                    cross_origin_redirect = True
                            except ValueError:
                                cross_origin_redirect = True
                            hop = hop.redirected_from
                        redirect_chain.reverse()
                    try:
                        final_origin = normalize_origin(page.url, allow_http=(target_mode == "local_dir"))
                        if final_origin not in allowed_origins:
                            cross_origin_redirect = True
                    except ValueError:
                        cross_origin_redirect = True

                    http_status = response.status if response is not None else None
                    final_url = sanitize_url(page.url)
                    content_type = (
                        sanitize_text(response.headers.get("content-type", ""), 120)
                        if response is not None
                        else ""
                    )

                    dom = page.evaluate(DOM_INSPECT_SCRIPT, MIN_TAP_TARGET_PX)
                    sample_text = dom.pop("text_sample", "")
                    dom["text_excerpt_sha256"] = sha256_bytes(sample_text.encode("utf-8"))
                    dom["untrusted_page_data"] = True

                    interaction_result: dict[str, Any] | None = None
                    if click_selector:
                        try:
                            locator = page.locator(click_selector).first
                            locator.wait_for(state="visible", timeout=min(timeout_ms, 5000))
                            enabled = locator.is_enabled()
                            locator.click(timeout=min(timeout_ms, 5000))
                            if wait_ms > 0:
                                page.wait_for_timeout(min(wait_ms, 500))
                            interaction_result = {
                                "selector": sanitize_text(click_selector, 120),
                                "visible": True,
                                "enabled": bool(enabled),
                                "clicked": True,
                            }
                        except Exception as exc:  # noqa: BLE001
                            interaction_result = {
                                "selector": sanitize_text(click_selector, 120),
                                "clicked": False,
                                "error": sanitize_text(exc, 160),
                            }
                            dom["interaction_error"] = True

                    action_results: list[dict[str, Any]] = []
                    for step in validated_actions:
                        kind = step["type"]
                        try:
                            if kind == "wait":
                                page.wait_for_timeout(step["ms"])
                                action_results.append({"type": "wait", "ms": step["ms"], "ok": True})
                            elif kind == "navigate":
                                nav_origin = normalize_origin(step["url"], allow_http=(target_mode == "local_dir"))
                                if nav_origin not in allowed_origins:
                                    raise ValueError("action_navigate_disallowed_origin")
                                if target_mode == "public_https":
                                    nav_parts = urlsplit(step["url"])
                                    if not resolve_public_host_safe(nav_parts.hostname or "", nav_parts.port or 443, dns_cache):
                                        raise ValueError("action_navigate_disallowed_ip")
                                page.goto(step["url"], wait_until="load", timeout=min(timeout_ms, 10000))
                                action_results.append({"type": "navigate", "url": sanitize_url(step["url"]), "ok": True})
                            elif kind == "click":
                                loc = page.locator(step["selector"]).first
                                loc.wait_for(state="visible", timeout=min(timeout_ms, 5000))
                                loc.click(timeout=min(timeout_ms, 5000))
                                action_results.append({"type": "click", "selector": sanitize_text(step["selector"], 120), "ok": True})
                            elif kind == "fill":
                                loc = page.locator(step["selector"]).first
                                loc.wait_for(state="visible", timeout=min(timeout_ms, 5000))
                                loc.fill(step["value"], timeout=min(timeout_ms, 5000))
                                action_results.append({"type": "fill", "selector": sanitize_text(step["selector"], 120), "ok": True})
                            elif kind == "select":
                                loc = page.locator(step["selector"]).first
                                loc.wait_for(state="visible", timeout=min(timeout_ms, 5000))
                                loc.select_option(step["value"], timeout=min(timeout_ms, 5000))
                                action_results.append({"type": "select", "selector": sanitize_text(step["selector"], 120), "ok": True})
                            elif kind == "read_text":
                                loc = page.locator(step["selector"]).first
                                loc.wait_for(state="attached", timeout=min(timeout_ms, 5000))
                                raw_text = loc.inner_text(timeout=min(timeout_ms, 5000))
                                action_results.append({
                                    "type": "read_text",
                                    "selector": sanitize_text(step["selector"], 120),
                                    "text": sanitize_text(raw_text, MAX_ACTION_TEXT_LEN),
                                    "untrusted_page_data": True,
                                    "ok": True,
                                })
                        except Exception as exc:  # noqa: BLE001
                            action_results.append({
                                "type": kind,
                                "ok": False,
                                "error": sanitize_text(exc, 160),
                            })
                            dom["interaction_error"] = True
                            break

                    # Capture viewport screenshot and full-page screenshot.
                    vp_file = out_dir / f"{vp_name}-viewport.png"
                    page.screenshot(path=str(vp_file), full_page=False, animations="disabled")
                    vp_bytes = vp_file.stat().st_size
                    if vp_bytes > MAX_SCREENSHOT_BYTES:
                        vp_file.unlink(missing_ok=True)
                        raise RuntimeError("screenshot_exceeds_size_cap")
                    screenshots: list[dict[str, Any]] = [
                        {
                            "kind": "viewport",
                            "file": vp_file.name,
                            "bytes": vp_bytes,
                            "sha256": sha256_file(vp_file),
                        }
                    ]
                    if full_page:
                        full_file = out_dir / f"{vp_name}-full.png"
                        page.screenshot(path=str(full_file), full_page=True, animations="disabled")
                        full_bytes = full_file.stat().st_size
                        if full_bytes > MAX_SCREENSHOT_BYTES:
                            full_file.unlink(missing_ok=True)
                            all_warnings.append(f"{vp_name}:full_page_screenshot_skipped_oversize")
                        else:
                            screenshots.append(
                                {
                                    "kind": "full_page",
                                    "file": full_file.name,
                                    "bytes": full_bytes,
                                    "sha256": sha256_file(full_file),
                                }
                            )

                    comparison: dict[str, Any] | None = None
                    if baseline_dir is not None:
                        comparison = compare_screenshots(
                            baseline_dir / f"{vp_name}-viewport.png",
                            vp_file,
                            out_dir / f"{vp_name}-diff.png",
                            threshold=diff_threshold,
                        )
                        if (
                            max_diff_percent is not None
                            and comparison.get("state") == "compared"
                            and comparison["changed_percent"] > max_diff_percent
                        ):
                            all_failures.append(
                                f"{vp_name}:visual_diff({comparison['changed_percent']}%>{max_diff_percent}%)"
                            )
                        elif comparison.get("state") == "dimension_mismatch":
                            all_warnings.append(f"{vp_name}:baseline_dimension_mismatch")

                    vp_record: dict[str, Any] = {
                        "name": vp_name,
                        "width": vp["width"],
                        "height": vp["height"],
                        "is_mobile": vp["is_mobile"],
                        "http_status": http_status,
                        "content_type": content_type,
                        "final_url": final_url,
                        "cross_origin_redirect": cross_origin_redirect,
                        "redirect_chain": redirect_chain,
                        "navigation_ms": elapsed_ms,
                        "console_errors": console_errors,
                        "console_warnings": console_warnings,
                        "page_errors": page_errors,
                        "failed_requests": failed_requests,
                        "blocked_requests": blocked_requests,
                        "blocked_request_count": len(blocked_requests),
                        "dom": dom,
                        "screenshots": screenshots,
                    }
                    if interaction_result is not None:
                        vp_record["interaction"] = interaction_result
                    if action_results:
                        vp_record["actions"] = action_results
                    if comparison is not None:
                        vp_record["comparison"] = comparison

                    if vp["is_mobile"] and dom.get("small_tap_targets"):
                        all_warnings.append(
                            f"{vp_name}:small_tap_targets({len(dom['small_tap_targets'])})"
                        )
                    if blocked_requests:
                        all_warnings.append(f"{vp_name}:blocked_external_requests({len(blocked_requests)})")
                    if dom.get("missing_alt_images", 0) > 0:
                        all_warnings.append(f"{vp_name}:missing_alt_images({dom['missing_alt_images']})")

                    all_failures.extend(evaluate_viewport_checks(vp_name, vp["is_mobile"], vp_record))
                    results.append(vp_record)
                finally:
                    context.close()
        finally:
            browser.close()

    receipt = {
        "format": SCHEMA,
        "state": "passed" if not all_failures else "failed",
        "started_at": started_at,
        "observed_at": utc_now_iso(),
        "browser_version": browser_version,
        "target_mode": target_mode,
        "target": target_label,
        "allowed_origins": sorted(allowed_origins),
        "authenticated": bool(auth_token),
        "reused": False,
        "viewports": results,
        "failures": all_failures,
        "warnings": all_warnings,
        "model_calls": 0,
        "limitations": list(LIMITATIONS),
    }
    if cache_key and SAFE_CACHE_KEY_RE.match(cache_key):
        receipt["cache_key"] = cache_key
    write_cached_receipt(cache_dir, cache_key, receipt)
    return receipt


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Isolated Playwright browser verification and receipt generator (zero LLM calls)."
    )
    sub = parser.add_subparsers(dest="command", required=True)

    check = sub.add_parser("check", help="Render and verify a local static directory or public HTTPS URL.")
    target_group = check.add_mutually_exclusive_group(required=True)
    target_group.add_argument("--dir", type=Path, help="Local static directory served read-only on 127.0.0.1.")
    target_group.add_argument("--url", type=str, help="Public HTTPS URL (SSRF-guarded, no credentials).")
    check.add_argument("--entry", default="index.html", help="Relative entry file for --dir (default: index.html).")
    check.add_argument(
        "--allow-origin",
        action="append",
        default=[],
        help="Additional HTTPS origin allowed during remote verification (repeatable).",
    )
    check.add_argument("--out", type=Path, required=True, help="Output directory for screenshots and receipt.json.")
    check.add_argument(
        "--viewport",
        action="append",
        default=[],
        help="Viewport spec name:WIDTHxHEIGHT[:mobile] (default: desktop 1440x900 + mobile 390x844).",
    )
    check.add_argument("--timeout-ms", type=int, default=15000, help="Navigation timeout in ms (1000-30000).")
    check.add_argument("--wait-ms", type=int, default=400, help="Post-load settle wait in ms (0-5000).")
    check.add_argument("--no-full-page", action="store_true", help="Capture viewport screenshots only.")
    check.add_argument("--baseline-dir", type=Path, help="Directory of baseline *-viewport.png files for pixel diff.")
    check.add_argument("--diff-threshold", type=int, default=DEFAULT_DIFF_THRESHOLD, help="Per-channel diff threshold (0-255).")
    check.add_argument("--max-diff-percent", type=float, help="Fail if changed pixel percent exceeds this value.")
    check.add_argument("--click", type=str, help="Optional CSS selector for a bounded interaction smoke click.")
    check.add_argument("--actions-json", type=str, help="Bounded JSON list (<=8) of click/fill/select/wait/read_text/navigate actions.")
    check.add_argument("--auth-header-env", type=str, help="Allowlisted env var holding Bearer token for HUD verification (ROVOR_HUD_READER_TOKEN only).")
    check.add_argument("--allow-auth-origin", action="store_true", help=argparse.SUPPRESS)
    check.add_argument("--cache-dir", type=Path, help="Optional directory for deterministic content-keyed receipt reuse.")
    check.add_argument("--cache-key", type=str, help="64-char sha256 cache key for reusing an unchanged verification receipt.")
    check.add_argument("--stop-file", type=Path, help="Optional STOP sentinel file path checked before launch and viewports.")
    check.add_argument("--allow-dns-skip", action="store_true", help=argparse.SUPPRESS)

    cmp_p = sub.add_parser("compare", help="Compare two PNG screenshots deterministically.")
    cmp_p.add_argument("baseline", type=Path, help="Baseline PNG path.")
    cmp_p.add_argument("current", type=Path, help="Current PNG path.")
    cmp_p.add_argument("--diff-out", type=Path, help="Optional highlighted diff PNG output path.")
    cmp_p.add_argument("--threshold", type=int, default=DEFAULT_DIFF_THRESHOLD, help="Per-channel diff threshold (0-255).")
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = _build_parser()
    args = parser.parse_args(argv)

    if args.command == "compare":
        if not (0 <= args.threshold <= 255):
            print(json.dumps({"error": "invalid_threshold"}), file=sys.stderr)
            return 2
        res = compare_screenshots(args.baseline, args.current, args.diff_out, threshold=args.threshold)
        print(json.dumps(res, indent=2))
        return 0 if res.get("state") == "compared" else 2

    if not (MIN_TIMEOUT_MS <= args.timeout_ms <= MAX_TIMEOUT_MS):
        print(json.dumps({"error": "timeout_out_of_bounds"}), file=sys.stderr)
        return 2
    if not (0 <= args.wait_ms <= MAX_WAIT_MS):
        print(json.dumps({"error": "wait_out_of_bounds"}), file=sys.stderr)
        return 2
    if not (0 <= args.diff_threshold <= 255):
        print(json.dumps({"error": "invalid_threshold"}), file=sys.stderr)
        return 2

    try:
        viewports = tuple(validate_viewport(s) for s in args.viewport) if args.viewport else DEFAULT_VIEWPORTS
        extra_origins = {normalize_origin(o, allow_http=False) for o in args.allow_origin}
        actions = validate_actions(args.actions_json) if args.actions_json else []
        if args.dir is not None:
            if args.auth_header_env:
                raise ValueError("auth header is not permitted in local_dir mode")
            root = args.dir.resolve()
            if not root.is_dir():
                raise ValueError(f"Directory does not exist: {args.dir}")
            validate_entry_path(root, args.entry)
            with serve_local_dir(root) as (origin, _port):
                entry_path = args.entry.lstrip("/")
                target_url = f"{origin}/{entry_path}"
                allowed = {origin} | extra_origins
                receipt = verify_target(
                    target_url=target_url,
                    target_label=f"local:{args.entry}",
                    target_mode="local_dir",
                    allowed_origins=allowed,
                    primary_origin=origin,
                    out_dir=args.out.resolve(),
                    viewports=viewports,
                    timeout_ms=args.timeout_ms,
                    wait_ms=args.wait_ms,
                    full_page=not args.no_full_page,
                    baseline_dir=args.baseline_dir.resolve() if args.baseline_dir else None,
                    diff_threshold=args.diff_threshold,
                    click_selector=args.click,
                    actions=actions,
                    cache_dir=args.cache_dir,
                    cache_key=args.cache_key,
                    stop_file=args.stop_file,
                    max_diff_percent=args.max_diff_percent,
                )
        else:
            validated_url = validate_public_url(args.url, resolve_dns=not args.allow_dns_skip)
            origin = normalize_origin(validated_url, allow_http=False)
            auth_token = load_auth_token(args.auth_header_env, origin, allow_auth_origin=args.allow_auth_origin)
            allowed = {origin} | extra_origins
            receipt = verify_target(
                target_url=validated_url,
                target_label=sanitize_url(validated_url),
                target_mode="public_https",
                allowed_origins=allowed,
                primary_origin=origin,
                out_dir=args.out.resolve(),
                viewports=viewports,
                timeout_ms=args.timeout_ms,
                wait_ms=args.wait_ms,
                full_page=not args.no_full_page,
                baseline_dir=args.baseline_dir.resolve() if args.baseline_dir else None,
                diff_threshold=args.diff_threshold,
                click_selector=args.click,
                actions=actions,
                auth_token=auth_token,
                cache_dir=args.cache_dir,
                cache_key=args.cache_key,
                stop_file=args.stop_file,
                max_diff_percent=args.max_diff_percent,
            )
    except ValueError as exc:
        print(json.dumps({"format": SCHEMA, "state": "rejected", "error": sanitize_text(exc)}), file=sys.stderr)
        return 2
    except RuntimeError as exc:
        print(json.dumps({"format": SCHEMA, "state": "unavailable", "error": sanitize_text(exc)}), file=sys.stderr)
        return 2

    args.out.resolve().mkdir(parents=True, exist_ok=True)
    receipt_path = args.out.resolve() / "receipt.json"
    receipt_bytes = (json.dumps(receipt, indent=2, sort_keys=True) + "\n").encode("utf-8")
    receipt_path.write_bytes(receipt_bytes)
    receipt_digest = sha256_bytes(receipt_bytes)
    summary = {
        "format": SCHEMA,
        "state": receipt["state"],
        "target": receipt.get("target"),
        "reused": bool(receipt.get("reused")),
        "authenticated": bool(receipt.get("authenticated")),
        "receipt_file": str(receipt_path),
        "receipt_sha256": receipt_digest,
        "failures": receipt.get("failures", []),
        "warnings": receipt.get("warnings", []),
        "model_calls": 0,
    }
    print(json.dumps(summary, indent=2))
    if receipt["state"] == "passed":
        return 0
    if receipt["state"] == "stopped":
        return 2
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
