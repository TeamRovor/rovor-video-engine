import sys
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
from netlify_release_gate import check_bundle, REDIRECT, EMPLOYEE_ORIGIN


class ReleaseGateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name) / "release.zip"
        headers = ""
        for path in ["/employees", "/employees/*"]:
            headers += (f"{path}\n  Cache-Control: no-store\n  X-Robots-Tag: noindex, nofollow\n"
                        f"  Content-Security-Policy: frame-src {EMPLOYEE_ORIGIN}; frame-ancestors 'none'\n")
        self.files = {
            "index.html": '<form name="project-inquiry" method="POST" data-netlify="true"><input type="hidden" name="form-name" value="project-inquiry"></form>',
            "employees/index.html": f'<iframe src="{EMPLOYEE_ORIGIN}/"></iframe>',
            "_redirects": REDIRECT + "\n", "_headers": headers,
            "robots.txt": "User-agent: *\nAllow: /\n",
            "sitemap.xml": "<urlset><url><loc>https://www.rovordigital.com/</loc></url></urlset>",
        }

    def tearDown(self):
        self.temp.cleanup()

    def run_gate(self):
        with ZipFile(self.path, "w") as z:
            for name, data in self.files.items():
                z.writestr(name, data)
        return check_bundle(self.path)

    def test_valid_indented_headers(self):
        self.assertEqual(self.run_gate(), [])

    def test_wrong_netlify_form_and_frame(self):
        self.files["index.html"] = self.files["index.html"].replace("true", "false")
        self.files["employees/index.html"] = '<iframe src="https://example.net/"></iframe>'
        errors = "\n".join(self.run_gate())
        self.assertIn("data-netlify=true", errors)
        self.assertIn("exact employee origin", errors)

    def test_missing_header_and_private_sitemap(self):
        self.files["_headers"] = self.files["_headers"].replace("no-store", "public")
        self.files["sitemap.xml"] = "<urlset><url><loc>https://www.rovordigital.com/employees/</loc></url></urlset>"
        errors = "\n".join(self.run_gate())
        self.assertIn("no-store", errors)
        self.assertIn("employee URL", errors)

    def test_unsafe_entry_and_required_file(self):
        del self.files["_redirects"]
        self.files["../unsafe"] = "nothing"
        errors = "\n".join(self.run_gate())
        self.assertIn("Unsafe ZIP entry", errors)
        self.assertIn("Missing required file: _redirects", errors)

    def test_earlier_rule_overrides_employee_proxy(self):
        for source in ("/*", "/login", "https://employees.rovordigital.com/app/*"):
            with self.subTest(source=source):
                self.files["_redirects"] = f"{source} /index.html 200!\n{REDIRECT}\n"
                self.assertIn(f"Earlier redirect can override the employee proxy: {source}",
                              self.run_gate())

    def test_harmless_redirect_order(self):
        for rules in (f"https://rovordigital.com/* https://www.rovordigital.com/:splat 301!\n{REDIRECT}\n",
                      f"{REDIRECT}\n/* /index.html 200\n"):
            with self.subTest(rules=rules):
                self.files["_redirects"] = rules
                self.assertEqual(self.run_gate(), [])

    def test_public_private_iframe(self):
        self.files["index.html"] += f'<iframe src="{EMPLOYEE_ORIGIN}/"></iframe>'
        self.assertIn("Public home contains the private employee iframe", self.run_gate())


if __name__ == "__main__":
    unittest.main()
