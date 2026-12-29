import sys
import tempfile
import unittest
import warnings
from pathlib import Path
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from netlify_release_preflight import check_zip, REDIRECT
from netlify_release_gate import check_bundle

FORM = '<form name="project-inquiry" method="POST" data-netlify="true"><input type="hidden" name="form-name" value="project-inquiry"></form>'
HEADER = "  Cache-Control: no-store\n  X-Robots-Tag: noindex, nofollow\n  Content-Security-Policy: default-src 'none'; frame-src https://employees.rovordigital.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'\n"


class NetlifyReleaseTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / 'site.zip'
        self.files = {'index.html': FORM, 'employees/index.html': '<iframe src="https://employees.rovordigital.com/"></iframe>', '_redirects': '# Private employee host served directly by VPS\n', '_headers': '/employees/*\n'+HEADER+'/employees\n'+HEADER, 'robots.txt': '', 'sitemap.xml': '<urlset/>'}

    def build(self, changes=None, duplicate=False):
        files = dict(self.files)
        files.update(changes or {})
        with ZipFile(self.path, 'w') as z:
            for name, data in files.items():
                z.writestr(name, data)
            if duplicate:
                with warnings.catch_warnings():
                    warnings.simplefilter('ignore')
                    z.writestr('index.html', FORM)
        return check_zip(self.path)

    def test_valid(self):
        self.assertEqual(self.build(), [])

    def test_customer_form_and_private_frame(self):
        for changed in (FORM.replace('true','false'), FORM+FORM, FORM.replace('value="project-inquiry"','value="wrong"'), FORM.replace('</form>','</form><iframe src="https://employees.rovordigital.com/"></iframe>')):
            with self.subTest(changed=changed):
                self.assertTrue(self.build({'index.html': changed}))
        self.assertTrue(self.build({'employees/index.html':'<iframe src="https://example.invalid/"></iframe>'}))

    def test_proxy_and_private_headers(self):
        self.assertIs(check_zip, check_bundle)
        self.assertTrue(self.build({'_redirects': REDIRECT}))
        self.assertTrue(self.build({'_redirects': REDIRECT.replace('200!','302')}))
        self.assertTrue(self.build({'_headers': '/employees\n'+HEADER}))
        self.assertTrue(self.build({'_headers': self.files['_headers'].replace('no-store','public',1)}))
        self.assertTrue(self.build({'_headers': self.files['_headers'].replace('frame-src https://employees.rovordigital.com','frame-src https://employees.rovordigital.com.evil.invalid',1)}))
        self.assertTrue(self.build({'_headers': self.files['_headers'].replace("frame-ancestors 'none'","frame-ancestors 'none' https://example.invalid",1)}))

    def test_invalid_archive(self):
        self.assertTrue(self.build(duplicate=True))
        self.assertTrue(self.build({'index.html': b'\xff'}))
        self.path.write_bytes(b'bad ZIP')
        self.assertTrue(check_zip(self.path))
        self.files.pop('robots.txt')
        self.assertTrue(self.build())


if __name__ == '__main__':
    unittest.main()
