import hashlib
import importlib.util
import json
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

    def test_actual_brand_kit_preserves_existing_logo(self):
        receipt, files = self.build("brand_asset_kit")
        self.assertEqual(files["rovor-mark.svg"], LOGO.read_bytes())
        self.assertEqual(receipt["source_assets"], [{"path": mod.LOGO_SOURCE, "sha256": hashlib.sha256(LOGO.read_bytes()).hexdigest()}])
        self.assertIn(b"not an approved new brand standard", files["preview.html"])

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
