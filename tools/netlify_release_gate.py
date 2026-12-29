#!/usr/bin/env python3
"""Read-only static gate for ROVOR's actual Netlify Drop bundle.

Based on the saved Hank release-gate draft (reviewed and corrected). No upload,
form submission, inference, execution of archived code, or ZIP extraction.
A static pass is not proof of Netlify Forms registration or real login.
"""
import argparse
from collections import Counter
from html.parser import HTMLParser
from pathlib import PurePosixPath
import stat
from urllib.parse import urlsplit
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile
from zlib import error as ZlibError

REQUIRED = frozenset(("index.html", "employees/index.html", "_headers",
                      "_redirects", "robots.txt", "sitemap.xml"))
EMPLOYEE_ORIGIN = "https://employees.rovordigital.com"
LEGACY_REDIRECT = ("https://employees.rovordigital.com/* "
                   "https://rovor-hud-telemetry.rovordigital.workers.dev/_rovor-employee-v1/:splat 200!")
EMPLOYEE_PATHS = ("/employees", "/employees/*")
MAX_FILE = 16 * 1024 * 1024
MAX_BUNDLE = 64 * 1024 * 1024


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.forms = []
        self.current_form = None
        self.frames = []
        self.malformed = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("form", "input", "iframe") and len(a) != len(attrs):
            self.malformed = True
        if tag == "form":
            if self.current_form is not None:
                self.malformed = True
            form = {"attrs": a, "hidden": []}
            self.forms.append(form)
            self.current_form = form
        elif tag == "input" and self.current_form is not None:
            if a.get("name") == "form-name":
                self.current_form["hidden"].append(a)
        elif tag == "iframe":
            self.frames.append(a.get("src", ""))

    def handle_endtag(self, tag):
        if tag == "form":
            self.current_form = None


def parse_headers(content):
    """Retain raw indentation; stripping it first made every header a path."""
    blocks, errors = {}, []
    paths = []
    for raw in content.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if not raw[0].isspace():
            paths = line.split()
            for path in paths:
                if not path.startswith("/"):
                    errors.append(f"Invalid Netlify header path: {path}")
                if path in blocks:
                    errors.append(f"Duplicate Netlify header block: {path}")
                blocks.setdefault(path, {})
            continue
        name, sep, value = line.partition(":")
        if not paths or not sep or not name.strip():
            errors.append("Invalid indented Netlify header")
            continue
        name = name.strip().lower()
        for path in paths:
            if name in blocks[path]:
                errors.append(f"Duplicate {name} header for {path}")
            blocks[path][name] = value.strip()
    return blocks, errors


def check_bundle(path):
    errors = []
    try:
        with ZipFile(path) as z:
            entries = z.infolist()
            names = [entry.filename for entry in entries]
            duplicates = sorted(name for name, count in Counter(names).items() if count > 1)
            if duplicates:
                errors.append("Duplicate ZIP entries: " + ", ".join(duplicates))
            for entry in entries:
                name = entry.filename
                p = PurePosixPath(name)
                if (p.is_absolute() or "\\" in name or ".." in p.parts
                        or stat.S_ISLNK(entry.external_attr >> 16)
                        or (p.parts and ":" in p.parts[0])):
                    errors.append(f"Unsafe ZIP entry: {name}")
                if entry.file_size > MAX_FILE:
                    errors.append(f"ZIP entry exceeds static size cap: {name}")
            if sum(i.file_size for i in entries) > MAX_BUNDLE:
                errors.append("ZIP exceeds static uncompressed size cap")
            for name in sorted(REQUIRED - set(names)):
                errors.append(f"Missing required file: {name}")
            if errors:
                return errors
            corrupt = z.testzip()
            if corrupt is not None:
                return ["Corrupt ZIP entry: " + corrupt]
            data = {name: z.read(name).decode("utf-8") for name in REQUIRED}
    except (BadZipFile, OSError, UnicodeError, RuntimeError, NotImplementedError, ValueError, ZlibError) as exc:
        return [f"Unable to read required ZIP contents: {type(exc).__name__}"]

    public, employee = Page(), Page()
    public.feed(data["index.html"])
    public.close()
    employee.feed(data["employees/index.html"])
    employee.close()
    for src in public.frames:
        try:
            if urlsplit(src or "").hostname == "employees.rovordigital.com":
                errors.append("Public home contains the private employee iframe")
        except ValueError:
            errors.append("Malformed public iframe URL")
    inquiries = [f for f in public.forms if f["attrs"].get("name") == "project-inquiry"]
    if public.malformed or public.current_form is not None or len(inquiries) != 1:
        errors.append("Expected exactly one complete project-inquiry form with unambiguous attributes")
    else:
        f = inquiries[0]
        if ((f["attrs"].get("method") or "").upper() != "POST"
                or str(f["attrs"].get("data-netlify", "")).lower() != "true"):
            errors.append("Inquiry form must use POST and data-netlify=true")
        hidden = f["hidden"]
        if (len(hidden) != 1 or (hidden[0].get("type") or "").lower() != "hidden"
                or hidden[0].get("value") != "project-inquiry"):
            errors.append("Inquiry form requires exactly one correct hidden form-name input")
    if employee.malformed or employee.frames != [EMPLOYEE_ORIGIN + "/"]:
        errors.append("Employee entrance must have one iframe at the exact employee origin")
    redirect_lines = [line.strip() for line in data["_redirects"].splitlines()
                      if line.strip() and not line.lstrip().startswith("#")]
    # The public Netlify site embeds the employee hostname, whose DNS now
    # points directly to the authoritative VPS. Never restore the retired
    # Cloudflare proxy or require a Netlify host rule for the private service.
    for line in redirect_lines:
        tokens = line.split()
        if len(tokens) < 2:
            errors.append("Invalid Netlify redirect rule")
            continue
        try:
            source, target = (urlsplit(tokens[0]), urlsplit(tokens[1]))
        except ValueError:
            errors.append("Malformed Netlify redirect URL")
            continue
        if source.hostname == "employees.rovordigital.com":
            errors.append("Netlify must not redirect the direct employee hostname")
        if (target.hostname == "rovor-hud-telemetry.rovordigital.workers.dev"
                and target.path.startswith("/_rovor-employee-v1/")):
            errors.append("Legacy employee proxy must not be restored")
    blocks, malformed = parse_headers(data["_headers"])
    errors.extend(malformed)
    for path in EMPLOYEE_PATHS:
        block = blocks.get(path, {})
        if "no-store" not in [part.strip().lower() for part in block.get("cache-control", "").split(",")]:
            errors.append(f"{path}: Cache-Control must include no-store")
        robots = {part.strip().lower() for part in block.get("x-robots-tag", "").split(",")}
        if not {"noindex", "nofollow"} <= robots:
            errors.append(f"{path}: X-Robots-Tag must include noindex and nofollow")
        csp = {}
        for part in block.get("content-security-policy", "").split(";"):
            tokens = part.split()
            if tokens:
                key = tokens[0].lower()
                if key in csp:
                    errors.append(f"{path}: duplicate CSP directive {key}")
                csp[key] = tokens[1:]
        if csp.get("frame-src") != [EMPLOYEE_ORIGIN]:
            errors.append(f"{path}: CSP frame-src must be the exact employee origin")
        if csp.get("frame-ancestors") != ["'none'"]:
            errors.append(f"{path}: CSP frame-ancestors must be none")
        for directive in ("default-src", "form-action", "base-uri"):
            if csp.get(directive) != ["'none'"]:
                errors.append(f"{path}: CSP {directive} must be none")
    try:
        xml = data["sitemap.xml"]
        if "<!DOCTYPE" in xml.upper() or "<!ENTITY" in xml.upper():
            raise ValueError("external declaration")
        root = ElementTree.fromstring(xml)
        for node in root.iter():
            if node.tag.endswith("}loc") or node.tag == "loc":
                link = urlsplit((node.text or "").strip())
                if (link.hostname == "employees.rovordigital.com"
                        or link.path == "/employees" or link.path.startswith("/employees/")):
                    errors.append("Public sitemap exposes an employee URL")
    except (ElementTree.ParseError, ValueError):
        errors.append("Invalid sitemap XML")
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip_path", help="Existing local Netlify Drop ZIP")
    args = parser.parse_args()
    errors = check_bundle(args.zip_path)
    if errors:
        print("\n".join(errors))
        return 1
    print("Static bundle checks passed. Netlify Forms registration and employee login still require live verification.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
