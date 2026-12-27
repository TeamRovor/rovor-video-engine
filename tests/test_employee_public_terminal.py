import hashlib
import importlib.util
import json
import os
import shutil
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("employee_public_terminal", ROOT / "tools/employee_public_terminal.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
LOGO = ROOT / mod.LOGO_SOURCE
REV = "1" * 40
NONCE = "a" * 32


class PublicTerminalTest(unittest.TestCase):
    def build(self, recipe):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)
            archive = mod.build(recipe, NONCE, REV, LOGO, path)
            receipt = json.loads((path / "receipt.json").read_text())
            self.assertEqual(receipt["source_commit"], REV)
            self.assertFalse(receipt["inference_used"])
            self.assertFalse(receipt["external_publication"])
            self.assertEqual(receipt["archive_sha256"], hashlib.sha256(archive.read_bytes()).hexdigest())
            with ZipFile(archive) as reader:
                self.assertIsNone(reader.testzip())
                asset_files = {name: reader.read(name) for name in reader.namelist()}
                for info in receipt["files"]:
                    self.assertEqual(hashlib.sha256(asset_files[info["name"]]).hexdigest(), info["sha256"])
                    self.assertEqual(len(asset_files[info["name"]]), info["bytes"])
            return receipt, asset_files

    def test_actual_website_kit_is_editable_offline_and_never_a_fake_form(self):
        receipt, files = self.build("website_starter_kit")
        self.assertEqual(set(files), {"index.html", "styles.css", "preview.js", "README.md", "manifest.json"})
        self.assertIn(b'noindex,nofollow', files["index.html"])
        self.assertIn(b'No data is transmitted', files["index.html"])
        self.assertIn(b'No inquiry was sent', files["preview.js"])
        self.assertNotIn(b"fetch(", files["preview.js"])
        self.assertNotIn(b"https://", files["index.html"])
        self.assertIn(b'aria-live="polite"', files["index.html"])
        self.assertIn(b'@media(max-width:720px)', files["styles.css"])

    def test_edited_website_preflight_checks_actual_kit_and_modified_copy(self):
        preflight_spec = importlib.util.spec_from_file_location("website_preflight", ROOT / "tools/website_preflight.py")
        preflight = importlib.util.module_from_spec(preflight_spec)
        preflight_spec.loader.exec_module(preflight)
        _, files = self.build("website_starter_kit")
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for name, data in files.items():
                (root / name).write_bytes(data)
            self.assertEqual(preflight.check_directory(root), [])
            original = files["index.html"].decode()
            path = root / "index.html"
            # Ordinary customized descriptions should not depend on original hashes.
            path.write_text(original.replace("Primary service", "Window cleaning"), encoding="utf-8")
            self.assertEqual(preflight.check_directory(root), [])
            path.write_text(original.replace('id="main"', 'id="services"')
                .replace('for="name"', 'for="missing"')
                .replace('href="styles.css"', 'href="../outside.css"')
                .replace('action="#quote"', 'action="https://example.invalid/send"')
                .replace('type="button"', 'type="submit"')
                .replace('name="viewport"', 'name="not-a-viewport"'), encoding="utf-8")
            (root / "preview.js").write_text('fetch("https://example.invalid");', encoding="utf-8")
            before = {p.name: p.read_bytes() for p in root.iterdir()}
            errors = "\n".join(preflight.check_directory(root))
            for expected in ("duplicate id", "missing internal fragment", "label target", "leaves website folder", "non-local reference", "demo button", "missing mobile viewport", "possible network"):
                self.assertIn(expected, errors)
            self.assertEqual(before, {p.name: p.read_bytes() for p in root.iterdir()})
            # A symlink to a path outside the selected folder must not be read.
            if os.name == "posix":
                (root / "preview.js").unlink()
                (root / "preview.js").symlink_to(root.parent / "not-a-local-script")
                self.assertIn("out-of-folder", "\n".join(preflight.check_directory(root)))

    def test_website_preflight_rejects_direct_and_external_form_submission(self):
        preflight_spec = importlib.util.spec_from_file_location("website_preflight", ROOT / "tools/website_preflight.py")
        preflight = importlib.util.module_from_spec(preflight_spec)
        preflight_spec.loader.exec_module(preflight)
        _, files = self.build("website_starter_kit")
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for name, data in files.items():
                (root / name).write_bytes(data)
            path = root / "index.html"
            original = files["index.html"].decode()
            self.assertEqual(preflight.check_directory(root), [])
            for snippet in (
                "document.getElementById('demo-form').submit();",
                "document.getElementById('demo-form').requestSubmit();",
                "document.getElementById('demo-form')['submit']();",
            ):
                with self.subTest(script=snippet):
                    (root / "preview.js").write_text(snippet, encoding="utf-8")
                    self.assertIn("direct form submission", "\n".join(preflight.check_directory(root)))
            (root / "preview.js").write_bytes(files["preview.js"])
            # The form attribute is valid independently of DOM nesting/order.
            for control, diagnostic in (
                ('<input form="demo-form" name="secret" aria-label="Example">', "submitted name"),
                ('<button form="demo-form">Send</button>', "demo button"),
                ('<input form="demo-form" type="image">', "demo button"),
                ('<input id="extra" placeholder="Not a label">', "has no label"),
                ('<textarea aria-labelledby="nonexistent"></textarea>', "has no label"),
            ):
                with self.subTest(control=control):
                    path.write_text(original.replace("</main>", control + "</main>"), encoding="utf-8")
                    self.assertIn(diagnostic, "\n".join(preflight.check_directory(root)))
            path.write_text(original.replace("</main>",
                '<label>Extra detail<input></label><input aria-label="Example">'
                '<span id="extra-label">Extra</span><textarea aria-labelledby="extra-label"></textarea>'
                '<button type="button" form="demo-form">Safe preview</button></main>'), encoding="utf-8")
            self.assertEqual(preflight.check_directory(root), [])
            path.write_text(original.replace('</body>', '<script type="module" src="extra.mjs"></script></body>'), encoding="utf-8")
            (root / "extra.mjs").write_text("document.getElementById('demo-form').submit();", encoding="utf-8")
            before = {p.name: p.read_bytes() for p in root.iterdir()}
            self.assertIn("extra.mjs: possible network or direct form submission", "\n".join(preflight.check_directory(root)))
            self.assertEqual(before, {p.name: p.read_bytes() for p in root.iterdir()})

    def test_actual_brand_kit_preserves_existing_logo(self):
        receipt, files = self.build("brand_asset_kit")
        self.assertEqual(files["rovor-mark.svg"], LOGO.read_bytes())
        self.assertEqual(receipt["source_assets"], [{"path": mod.LOGO_SOURCE, "sha256": hashlib.sha256(LOGO.read_bytes()).hexdigest()}])
        self.assertIn(b"not an approved new brand standard", files["preview.html"])

    def test_motion_rejects_external_svg_reference_before_renderer(self):
        with self.assertRaises(ValueError):
            mod.validate_motion_logo(
                b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 837 601"><g fill="#fff"><path d="M1 1" href="file:///secret"/></g></svg>'
            )

    @unittest.skipUnless(os.name == "posix" and shutil.which("ffmpeg", path=os.defpath) and shutil.which("ffprobe", path=os.defpath), "local FFmpeg unavailable; hosted motion smoke executes fixed sandbox")
    def test_actual_silent_motion_artifact_has_exact_profile_and_logo(self):
        receipt, files = self.build("brand_motion_clip")
        self.assertEqual(set(files), {"README.md", "manifest.json", "preview.jpg", "rovor-brand-motion-silent.mp4", "rovor-mark.svg"})
        self.assertEqual(files["rovor-mark.svg"], LOGO.read_bytes())
        self.assertEqual(receipt["media"], {"codec": "h264", "pixel_format": "yuv420p", "width": 1080, "height": 1080,
                                            "fps": 60, "duration_seconds": 4, "frames": 240, "audio_streams": 0, "video_streams": 1})
        with tempfile.TemporaryDirectory() as folder:
            workdir = Path(folder)
            video = workdir / "verified.mp4"
            video.write_bytes(files["rovor-brand-motion-silent.mp4"])
            self.assertEqual(mod.probe_motion(video, workdir), receipt["media"])
        self.assertTrue(files["preview.jpg"].startswith(b"\xff\xd8\xff"))

    @unittest.skipUnless(os.name == "posix" and shutil.which("ffmpeg", path=os.defpath), "local FFmpeg unavailable; hosted raster smoke verifies actual assets")
    def test_raster_kit_contains_verified_actual_transparent_and_opaque_pngs(self):
        receipt, files = self.build("brand_raster_kit")
        self.assertEqual(set(files), set(mod.RASTER_FILES) | {"README.md", "rovor-mark.svg", "manifest.json"})
        self.assertEqual(files["rovor-mark.svg"], LOGO.read_bytes())
        self.assertEqual(receipt["raster"], [{"name": name, "width": size, "height": size, "transparent": transparent}
                                             for name, (size, transparent) in sorted(mod.RASTER_FILES.items())])
        with tempfile.TemporaryDirectory() as folder:
            workdir=Path(folder)
            for name, (size, transparent) in mod.RASTER_FILES.items():
                path=workdir/name
                path.write_bytes(files[name])
                self.assertEqual(mod.probe_raster(path,size,transparent,workdir),
                                 {"name":name,"width":size,"height":size,"transparent":transparent})

    def test_invalid_recipe_or_identity_refused(self):
        for operation, request, revision in [("exec", NONCE, REV), ("website_starter_kit", "../secret", REV), ("brand_asset_kit", NONCE, "main")]:
            with tempfile.TemporaryDirectory() as folder:
                with self.assertRaises(ValueError):
                    mod.build(operation, request, revision, LOGO, Path(folder))
                self.assertEqual(list(Path(folder).iterdir()), [])

    def test_nonempty_output_refused(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)
            (path / "prior").write_text("preserve")
            with self.assertRaises(ValueError):
                mod.build("website_starter_kit", NONCE, REV, LOGO, path)
            self.assertEqual((path / "prior").read_text(), "preserve")


if __name__ == "__main__":
    unittest.main()
