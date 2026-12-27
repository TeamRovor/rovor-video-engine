#!/usr/bin/env python3
"""Read-only static preflight for an edited ROVOR offline website starter.

No network, DOM execution, file writes, or accessibility/security certification.
The real launch still requires browser, keyboard, and delivery verification.
"""
import argparse
from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

REQUIRED = ("index.html", "styles.css", "preview.js", "README.md", "manifest.json")
MAX_BYTES = 1024 * 1024
# A word boundary before a literal dot misses the usual ").submit(" call.
# Catch common direct and bracket member calls; this is still a static heuristic.
NETWORK_JS = re.compile(
    r"\b(?:fetch\s*\(|XMLHttpRequest\b|WebSocket\b|EventSource\b|sendBeacon\s*\()"
    r"|\.\s*(?:submit|requestSubmit)\s*\("
    r"""|\[\s*['"](?:submit|requestSubmit)['"]\s*\]\s*\("""
)
CSS_URL = re.compile(r"url\(\s*(['\"]?)(.*?)\1\s*\)", re.I)


def local_path(root, reference, base=None):
    if not reference or "\\" in reference or "\x00" in reference:
        raise ValueError("empty or unsafe asset reference")
    parts = urlsplit(reference)
    if parts.scheme or parts.netloc or reference.startswith(("/", "//")):
        raise ValueError("non-local reference")
    path = (base or root).joinpath(unquote(parts.path)).resolve()
    if not path.is_relative_to(root):
        raise ValueError("reference leaves website folder")
    return path, unquote(parts.fragment)


def read_text(root, path):
    resolved = path.resolve()
    if not resolved.is_relative_to(root) or not resolved.is_file():
        raise ValueError("missing or out-of-folder file")
    with resolved.open("rb") as source:
        data = source.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError("file exceeds static check size limit")
    return data.decode("utf-8")


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = Counter()
        self.controls = set()
        self.labels = []
        self.label_stack = []
        self.fields = []
        self.references = []
        self.errors = []
        self.viewport = False
        self.noindex = False
        self.form_depth = 0
        self.inline_script = False

    def handle_starttag(self, tag, attributes):
        a = dict(attributes)
        line = self.getpos()[0]
        identifier = a.get("id")
        if identifier:
            self.ids[identifier] += 1
        input_type = (a.get("type") or "text").lower() if tag == "input" else ""
        if tag in {"input", "select", "textarea", "button", "meter", "output", "progress"} and identifier and input_type != "hidden":
            self.controls.add(identifier)
        if tag == "label":
            self.label_stack.append(a.get("for"))
            if a.get("for"):
                self.labels.append((line, a["for"]))
        if tag in {"select", "textarea"} or (tag == "input" and input_type not in {"hidden", "button", "submit", "reset", "image"}):
            implicit = bool(self.label_stack and self.label_stack[-1] is None)
            self.fields.append((line, identifier, implicit, (a.get("aria-label") or "").strip(),
                                (a.get("aria-labelledby") or "").split()))
        if tag == "meta":
            name = (a.get("name") or "").lower()
            content = a.get("content") or ""
            self.viewport |= name == "viewport" and "width=device-width" in content.replace(" ", "").lower()
            self.noindex |= name == "robots" and "noindex" in {token.strip() for token in content.lower().split(",")}
            if (a.get("http-equiv") or "").lower() == "refresh":
                self.errors.append(f"line {line}: automatic meta refresh is not an offline preview")
        for key in ("href", "src", "poster", "action", "formaction", "data"):
            if key in a and a[key] is not None and (key != "data" or tag == "object"):
                self.references.append((line, tag, key, a[key]))
        if any(key.startswith("on") for key in a):
            self.errors.append(f"line {line}: inline event handler requires review")
        if tag in {"iframe", "object", "embed", "base", "style"} or "srcset" in a or "style" in a:
            self.errors.append(f"line {line}: unsupported embedded or alternate resource")
        if tag == "script" and not a.get("src"):
            self.inline_script = True
        if tag == "form":
            self.form_depth += 1
            action = a.get("action") or ""
            if not action.startswith("#") or (a.get("method") or "get").lower() != "get":
                self.errors.append(f"line {line}: demo form must use a fragment-only action")
        # HTML form= associates controls even when they are outside the form.
        # Conservatively check explicit associations regardless of source order.
        if (self.form_depth or "form" in a) and tag in {"input", "select", "textarea", "button"}:
            if a.get("name"):
                self.errors.append(f"line {line}: demo form fields must not have a submitted name")
            if (tag == "button" and (a.get("type") or "submit").lower() != "button") or (tag == "input" and (a.get("type") or "").lower() in {"submit", "image"}):
                self.errors.append(f"line {line}: demo button must not submit data")

    def handle_endtag(self, tag):
        if tag == "label" and self.label_stack:
            self.label_stack.pop()
        if tag == "form" and self.form_depth:
            self.form_depth -= 1


def check_directory(directory):
    root = Path(directory).resolve()
    errors = []
    if not root.is_dir():
        return ["Website folder does not exist"]
    contents = {}
    for name in REQUIRED:
        try:
            contents[name] = read_text(root, root / name)
        except (OSError, ValueError, RuntimeError, UnicodeError) as exc:
            errors.append(f"{name}: {exc}")
    if "index.html" not in contents:
        return errors
    page = Page()
    page.feed(contents["index.html"])
    page.close()
    errors.extend(page.errors)
    if not page.viewport:
        errors.append("index.html: missing mobile viewport")
    if not page.noindex:
        errors.append("index.html: offline preview is missing noindex")
    if page.inline_script:
        errors.append("index.html: inline script requires review")
    for identifier, count in page.ids.items():
        if count > 1:
            errors.append(f"index.html: duplicate id '{identifier}'")
    for line, target in page.labels:
        if target not in page.controls:
            errors.append(f"line {line}: label target '{target}' is not a control")
    explicit_labels = {target for _, target in page.labels if target in page.controls}
    for line, identifier, implicit, aria_label, labelled_by in page.fields:
        referenced_label = bool(labelled_by) and all(target in page.ids for target in labelled_by)
        if not (implicit or identifier in explicit_labels or aria_label or referenced_label):
            errors.append(f"line {line}: interactive input field has no label")
    scripts = {root / "preview.js"}
    styles = {root / "styles.css"}
    for line, tag, key, reference in page.references:
        try:
            path, fragment = local_path(root, reference)
            if key in {"action", "formaction"} and not reference.startswith("#"):
                raise ValueError("non-fragment form action")
            if path == root:
                if not fragment or fragment not in page.ids:
                    raise ValueError("missing internal fragment target")
            elif not path.is_file():
                raise ValueError("missing local asset")
            elif path == root / "index.html" and fragment and fragment not in page.ids:
                raise ValueError("missing internal fragment target")
            if (tag == "script" and key == "src") or path.suffix.lower() in {".js", ".mjs"}:
                scripts.add(path)
            elif path.suffix.lower() == ".css":
                styles.add(path)
        except (OSError, ValueError, RuntimeError) as exc:
            errors.append(f"line {line}: {key}: {exc}")
    for path in sorted(scripts | styles):
        try:
            content = read_text(root, path)
            if path in scripts and NETWORK_JS.search(content):
                errors.append(f"{path.name}: possible network or direct form submission API")
            if path in styles:
                if re.search(r"@import\s", content, re.I):
                    errors.append(f"{path.name}: stylesheet import requires review")
                for match in CSS_URL.finditer(content):
                    asset, _ = local_path(root, match.group(2), path.parent)
                    if not asset.is_file():
                        errors.append(f"{path.name}: missing local CSS asset")
        except (OSError, ValueError, RuntimeError, UnicodeError) as exc:
            errors.append(f"{path.name}: {exc}")
    return sorted(set(errors))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("website_folder", type=Path)
    errors = check_directory(parser.parse_args().website_folder)
    if errors:
        print("PREVIEW CHECK FAILED")
        for error in errors:
            print(f"- {error}")
        return 1
    print("STATIC OFFLINE PREVIEW CHECK PASSED. Browser, keyboard and live delivery checks remain required.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
