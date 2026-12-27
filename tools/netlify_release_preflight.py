#!/usr/bin/env python3
"""Read-only static gate for ROVOR Netlify drop ZIPs, not live form proof."""
import argparse
from html.parser import HTMLParser
from zipfile import BadZipFile, ZipFile

REQUIRED = {'index.html', 'employees/index.html', '_headers', '_redirects', 'robots.txt', 'sitemap.xml'}
EMPLOYEE_URL = 'https://employees.rovordigital.com/'
REDIRECT = 'https://employees.rovordigital.com/* https://rovor-hud-telemetry.rovordigital.workers.dev/_rovor-employee-v1/:splat 200!'
MAX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.forms = []
        self.active = None
        self.frames = []
        self.malformed = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'form':
            if self.active is not None:
                self.malformed = True
            self.active = (attrs, [])
            self.forms.append(self.active)
        elif tag == 'input' and self.active is not None:
            self.active[1].append(attrs)
        elif tag == 'iframe':
            self.frames.append(attrs.get('src', ''))

    def handle_endtag(self, tag):
        if tag == 'form':
            self.active = None


def parse_headers(text):
    blocks = {}
    path = None
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith('#'):
            continue
        if not raw[0].isspace():
            path = line
            if path in blocks:
                raise ValueError(f'duplicate _headers block: {path}')
            blocks[path] = {}
        else:
            name, sep, value = line.partition(':')
            name = name.strip().lower()
            if not path or not sep or not name or name in blocks[path]:
                raise ValueError(f'malformed or duplicate _headers field: {line}')
            blocks[path][name] = value.strip()
    return blocks


def check_zip(path):
    errors = []
    try:
        with ZipFile(path) as archive:
            names = archive.namelist()
            if len(names) != len(set(names)):
                return ['duplicate ZIP entries']
            if sum(i.file_size for i in archive.infolist()) > MAX_UNCOMPRESSED_BYTES:
                return ['ZIP exceeds 100 MiB uncompressed verification limit']
            corrupt = archive.testzip()
            if corrupt:
                return [f'corrupt ZIP entry: {corrupt}']
            missing = REQUIRED - set(names)
            if missing:
                return [f'missing file: {name}' for name in sorted(missing)]
            files = {name: archive.read(name).decode('utf-8') for name in REQUIRED}
    except (BadZipFile, OSError, UnicodeError, RuntimeError, NotImplementedError, ValueError) as exc:
        return [f'cannot read valid UTF-8 ZIP: {exc}']

    public = Page(); public.feed(files['index.html']); public.close()
    inquiry = [(a, fields) for a, fields in public.forms if a.get('name') == 'project-inquiry']
    if public.malformed or public.active is not None or len(inquiry) != 1:
        errors.append('public page must have exactly one complete project-inquiry form')
    else:
        attrs, fields = inquiry[0]
        if (attrs.get('method') or '').upper() != 'POST' or attrs.get('data-netlify') != 'true':
            errors.append('project-inquiry must declare method=POST and data-netlify=true')
        named = [field for field in fields if field.get('name') == 'form-name']
        if len(named) != 1 or named[0].get('type') != 'hidden' or named[0].get('value') != 'project-inquiry':
            errors.append('project-inquiry needs exactly one correct hidden form-name field')
    if any('employees.rovordigital.com' in (src or '').lower() for src in public.frames):
        errors.append('public customer page embeds the employee workspace')
    employee = Page(); employee.feed(files['employees/index.html']); employee.close()
    if employee.frames != [EMPLOYEE_URL]:
        errors.append('employee page must contain only the expected employee iframe')
    lines = [line.strip() for line in files['_redirects'].splitlines() if line.strip() and not line.lstrip().startswith('#')]
    if lines != [REDIRECT]:
        errors.append('expected exactly the employee-only proxy redirect; inspect changed rules before release')
    try:
        blocks = parse_headers(files['_headers'])
    except ValueError as exc:
        errors.append(str(exc))
        return errors
    for path in ('/employees', '/employees/*'):
        headers = blocks.get(path)
        if headers is None:
            errors.append(f'missing _headers block: {path}')
            continue
        if headers.get('cache-control') != 'no-store':
            errors.append(f'{path}: expected Cache-Control: no-store')
        if headers.get('x-robots-tag') != 'noindex, nofollow':
            errors.append(f'{path}: expected X-Robots-Tag: noindex, nofollow')
        directives = {}
        for raw in headers.get('content-security-policy', '').split(';'):
            words = raw.split()
            if words:
                key = words[0].lower()
                if key in directives:
                    errors.append(f'{path}: duplicate CSP directive {key}')
                directives[key] = words[1:]
        for key, values in [('frame-src', ['https://employees.rovordigital.com']), ('frame-ancestors', ["'none'"]), ('default-src', ["'none'"]), ('form-action', ["'none'"]), ('base-uri', ["'none'"])]:
            if directives.get(key) != values:
                errors.append(f'{path}: expected CSP {key} {" ".join(values)}')
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zip_path')
    args = parser.parse_args()
    errors = check_zip(args.zip_path)
    if errors:
        print('\n'.join(errors))
        return 1
    print('Static checks passed. Not proof of live Netlify Forms registration or delivery.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
