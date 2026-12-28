#!/usr/bin/env python3
"""Unit and real-browser integration tests for tools/browser_verify.py."""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("browser_verify", ROOT / "tools" / "browser_verify.py")
bv = importlib.util.module_from_spec(SPEC)
assert SPEC.loader is not None
sys.modules[SPEC.name] = bv
SPEC.loader.exec_module(bv)

try:
    import playwright  # noqa: F401
    HAS_PLAYWRIGHT = True
except ImportError:
    HAS_PLAYWRIGHT = False

try:
    from PIL import Image
    HAS_PIL = True
except ImportError:
    HAS_PIL = False


class BrowserVerifyUnitTests(unittest.TestCase):
    def test_validate_public_url_rejects_unsafe_targets(self):
        unsafe = [
            "http://www.rovordigital.com/",
            "file:///etc/passwd",
            "javascript:alert(1)",
            "data:text/html,hi",
            "https://user:pass@www.rovordigital.com/",
            "https://localhost/",
            "https://127.0.0.1/",
            "https://10.0.0.1/",
            "https://169.254.169.254/latest/meta-data/",
            "https://192.168.1.5/",
            "https://[::1]/",
            "https://metadata.google.internal/",
            "https://internal.local/",
            "https://www.rovordigital.com/\r\nX-Injected: 1",
        ]
        for url in unsafe:
            with self.subTest(url=url):
                with self.assertRaises(ValueError):
                    bv.validate_public_url(url, resolve_dns=False)

    def test_validate_public_url_accepts_https(self):
        self.assertEqual(
            bv.validate_public_url("https://www.rovordigital.com", resolve_dns=False),
            "https://www.rovordigital.com/",
        )
        self.assertEqual(
            bv.validate_public_url("https://www.rovordigital.com/employees/", resolve_dns=False),
            "https://www.rovordigital.com/employees/",
        )

    def test_entry_path_blocks_traversal(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            (root / "index.html").write_text("<h1>ok</h1>", encoding="utf-8")
            self.assertTrue(bv.validate_entry_path(root, "index.html").is_file())
            for bad in ("../etc/passwd", "/etc/passwd", "sub/../../secret", "https://evil.test/x", "a\\b.html"):
                with self.subTest(entry=bad):
                    with self.assertRaises(ValueError):
                        bv.validate_entry_path(root, bad)

    def test_sanitize_text_redacts_secrets(self):
        token = "ghp_" + "a" * 30
        out = bv.sanitize_text(f"failed with {token} and Bearer eyJhbGciOiJIUzI1NiJ9.abcdefg")
        self.assertNotIn(token, out)
        self.assertNotIn("eyJhbGciOiJIUzI1NiJ9", out)
        self.assertIn("[redacted]", out)

    def test_validate_viewport_bounds(self):
        vp = bv.validate_viewport("phone:390x844:mobile")
        self.assertTrue(vp["is_mobile"])
        self.assertEqual(vp["device_scale_factor"], 2)
        for bad in ("bad", "x:100x100", "x:9999x500", "x:400x400:tablet", "../a:400x400"):
            with self.subTest(spec=bad):
                with self.assertRaises(ValueError):
                    bv.validate_viewport(bad)

    def test_stop_file_halts_before_launch(self):
        with tempfile.TemporaryDirectory() as tmp:
            stop = Path(tmp) / "STOP"
            stop.write_text("1", encoding="utf-8")
            receipt = bv.verify_target(
                target_url="https://www.rovordigital.com/",
                target_label="https://www.rovordigital.com/",
                target_mode="public_https",
                allowed_origins={"https://www.rovordigital.com"},
                out_dir=Path(tmp) / "out",
                stop_file=stop,
            )
            self.assertEqual(receipt["state"], "stopped")
            self.assertEqual(receipt["model_calls"], 0)

    @unittest.skipUnless(HAS_PIL, "Pillow not installed")
    def test_compare_screenshots_exact_diff_and_mismatch(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp) / "base.png"
            same = Path(tmp) / "same.png"
            changed = Path(tmp) / "changed.png"
            small = Path(tmp) / "small.png"
            diff = Path(tmp) / "diff.png"
            img = Image.new("RGB", (40, 20), (10, 20, 30))
            img.save(base)
            img.save(same)
            img2 = img.copy()
            for x in range(10):
                for y in range(20):
                    img2.putpixel((x, y), (250, 250, 250))
            img2.save(changed)
            Image.new("RGB", (20, 20), (10, 20, 30)).save(small)

            same_res = bv.compare_screenshots(base, same)
            self.assertEqual(same_res["state"], "compared")
            self.assertTrue(same_res["identical"])
            self.assertEqual(same_res["changed_percent"], 0.0)

            diff_res = bv.compare_screenshots(base, changed, diff_out=diff, threshold=12)
            self.assertEqual(diff_res["state"], "compared")
            self.assertAlmostEqual(diff_res["changed_percent"], 25.0, places=2)
            self.assertTrue(diff.is_file())
            self.assertEqual(len(diff_res["diff_sha256"]), 64)

            mm = bv.compare_screenshots(base, small)
            self.assertEqual(mm["state"], "dimension_mismatch")


@unittest.skipUnless(HAS_PLAYWRIGHT, "Playwright not installed")
class BrowserVerifyPlaywrightIntegrationTests(unittest.TestCase):
    def test_clean_local_page_passes_and_supports_interaction_and_diff(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp) / "site"
            site.mkdir()
            (site / "index.html").write_text(
                """<!doctype html><html lang="en"><head>
                <meta charset="utf-8">
                <meta name="viewport" content="width=device-width,initial-scale=1">
                <title>Clean Fixture</title>
                <style>
                  body{margin:0;font-family:sans-serif;background:#0c1220;color:#fff;padding:24px}
                  button{min-width:120px;min-height:48px;font-size:16px}
                </style></head><body>
                <h1>ROVOR Fixture</h1>
                <button id="go" onclick="document.getElementById('msg').textContent='clicked'">Run</button>
                <p id="msg">ready</p>
                </body></html>""",
                encoding="utf-8",
            )
            out1 = Path(tmp) / "out1"
            rc1 = bv.main([
                "check", "--dir", str(site), "--out", str(out1),
                "--click", "#go", "--wait-ms", "50", "--no-full-page",
            ])
            self.assertEqual(rc1, 0)
            receipt1 = json.loads((out1 / "receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt1["state"], "passed")
            self.assertEqual(receipt1["model_calls"], 0)
            self.assertEqual(len(receipt1["viewports"]), 2)
            for vp in receipt1["viewports"]:
                self.assertTrue(vp["interaction"]["clicked"])
                self.assertEqual(vp["http_status"], 200)
                self.assertFalse(vp["dom"]["horizontal_overflow"])
                self.assertEqual(len(vp["screenshots"][0]["sha256"]), 64)

            if HAS_PIL:
                out2 = Path(tmp) / "out2"
                rc2 = bv.main([
                    "check", "--dir", str(site), "--out", str(out2),
                    "--baseline-dir", str(out1), "--max-diff-percent", "1.0",
                    "--click", "#go", "--wait-ms", "50", "--no-full-page",
                ])
                self.assertEqual(rc2, 0)
                receipt2 = json.loads((out2 / "receipt.json").read_text(encoding="utf-8"))
                self.assertEqual(receipt2["viewports"][0]["comparison"]["state"], "compared")
                self.assertLessEqual(receipt2["viewports"][0]["comparison"]["changed_percent"], 1.0)

    def test_broken_page_blocks_external_requests_and_flags_defects(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp) / "site"
            site.mkdir()
            (site / "index.html").write_text(
                """<!doctype html><html lang="en"><head>
                <meta charset="utf-8">
                <title>Broken Fixture</title>
                <style>body{margin:0}.wide{width:2000px;height:10px;background:red}</style>
                </head><body>
                <div class="wide"></div>
                <img src="missing.png" alt="missing">
                <img src="https://example.invalid/external.png" alt="blocked">
                <div id="dup">a</div><div id="dup">b</div>
                <script>console.error("boom-error");</script>
                </body></html>""",
                encoding="utf-8",
            )
            out = Path(tmp) / "out"
            rc = bv.main([
                "check", "--dir", str(site), "--out", str(out),
                "--viewport", "mobile:390x844:mobile", "--wait-ms", "100", "--no-full-page",
            ])
            self.assertEqual(rc, 1)
            receipt = json.loads((out / "receipt.json").read_text(encoding="utf-8"))
            self.assertEqual(receipt["state"], "failed")
            vp = receipt["viewports"][0]
            self.assertGreaterEqual(len(vp["console_errors"]), 1)
            self.assertTrue(any("boom-error" in e for e in vp["console_errors"]))
            self.assertFalse(any("ERR_BLOCKED_BY_CLIENT" in e for e in vp["console_errors"]))
            self.assertGreaterEqual(len(vp["failed_requests"]), 1)
            self.assertGreaterEqual(len(vp["blocked_requests"]), 1)
            self.assertTrue(vp["dom"]["horizontal_overflow"])
            self.assertIn("dup", vp["dom"]["duplicate_ids"])
            self.assertTrue(any("horizontal_overflow" in f for f in receipt["failures"]))
            self.assertTrue(any("missing_viewport_meta" in f for f in receipt["failures"]))

    def test_bounded_actions_and_receipt_cache_reuse(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp) / "site"
            cache_dir = Path(tmp) / "cache"
            cache_key = "e" * 64
            site.mkdir()
            (site / "index.html").write_text(
                """<!doctype html><html lang="en"><head>
                <meta charset="utf-8">
                <meta name="viewport" content="width=device-width,initial-scale=1">
                <title>Actions Fixture</title>
                <style>body{margin:0;font-family:sans-serif;padding:24px}input,button{min-height:48px;font-size:16px}</style>
                </head><body>
                <input id="q" type="text" value="">
                <button id="go" onclick="document.getElementById('out').textContent='Hello '+document.getElementById('q').value">Apply</button>
                <p id="out">waiting</p>
                </body></html>""",
                encoding="utf-8",
            )
            actions = json.dumps([
                {"type": "fill", "selector": "#q", "value": "ROVOR"},
                {"type": "click", "selector": "#go"},
                {"type": "read_text", "selector": "#out"},
            ])
            out1 = Path(tmp) / "out1"
            rc1 = bv.main([
                "check", "--dir", str(site), "--out", str(out1),
                "--viewport", "mobile:390x844:mobile",
                "--actions-json", actions,
                "--cache-dir", str(cache_dir), "--cache-key", cache_key,
                "--wait-ms", "50", "--no-full-page",
            ])
            self.assertEqual(rc1, 0)
            r1 = json.loads((out1 / "receipt.json").read_text(encoding="utf-8"))
            self.assertFalse(r1["reused"])
            self.assertTrue(r1["viewports"][0]["dom"]["untrusted_page_data"])
            read_step = r1["viewports"][0]["actions"][-1]
            self.assertEqual(read_step["text"], "Hello ROVOR")
            self.assertTrue(read_step["untrusted_page_data"])

            out2 = Path(tmp) / "out2"
            rc2 = bv.main([
                "check", "--dir", str(site), "--out", str(out2),
                "--viewport", "mobile:390x844:mobile",
                "--actions-json", actions,
                "--cache-dir", str(cache_dir), "--cache-key", cache_key,
                "--wait-ms", "50", "--no-full-page",
            ])
            self.assertEqual(rc2, 0)
            r2 = json.loads((out2 / "receipt.json").read_text(encoding="utf-8"))
            self.assertTrue(r2["reused"])
            self.assertEqual(r2["model_calls"], 0)


class BrowserVerifySecurityHardeningTests(unittest.TestCase):
    def test_extra_non_public_ips_blocked(self):
        for url in ("https://100.64.0.1/", "https://198.18.0.1/", "https://[::ffff:127.0.0.1]/"):
            with self.subTest(url=url):
                with self.assertRaises(ValueError):
                    bv.validate_public_url(url, resolve_dns=False)

    def test_validate_actions_enforces_allowlist_and_secret_hygiene(self):
        cleaned = bv.validate_actions([{"type": "wait", "ms": 100}, {"type": "read_text", "selector": "h1"}])
        self.assertEqual(len(cleaned), 2)
        with self.assertRaises(ValueError):
            bv.validate_actions([{"type": "eval", "code": "alert(1)"}])
        with self.assertRaises(ValueError):
            bv.validate_actions([{"type": "wait", "ms": 9999}])
        with self.assertRaises(ValueError):
            bv.validate_actions([{"type": "fill", "selector": "#k", "value": "ghp_" + "a" * 30}])
        with self.assertRaises(ValueError):
            bv.validate_actions([{"type": "wait", "ms": 1}] * 9)

    def test_load_auth_token_restricts_env_and_origin(self):
        import os
        with self.assertRaises(ValueError):
            bv.load_auth_token("OPENAI_API_KEY", bv.DEFAULT_AUTH_ORIGIN)
        with self.assertRaises(ValueError):
            bv.load_auth_token("ROVOR_HUD_READER_TOKEN", "https://evil.example")
        old = os.environ.get("ROVOR_HUD_READER_TOKEN")
        try:
            os.environ["ROVOR_HUD_READER_TOKEN"] = "x" * 40
            self.assertEqual(bv.load_auth_token("ROVOR_HUD_READER_TOKEN", bv.DEFAULT_AUTH_ORIGIN), "x" * 40)
        finally:
            if old is None:
                os.environ.pop("ROVOR_HUD_READER_TOKEN", None)
            else:
                os.environ["ROVOR_HUD_READER_TOKEN"] = old


if __name__ == "__main__":
    unittest.main()
