#!/usr/bin/env python3
"""Fixed public terminal recipes. No network, shell, secrets, arbitrary paths, or inference.

Only called with trusted runner-owned paths, a fixed recipe ID, opaque request
ID and checked-out public repository revision. Produces actual portable ZIPs.
"""
import argparse
import hashlib
import json
import math
import os
import shutil
import struct
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zlib
from pathlib import Path
import re
import stat
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

RECIPES = ("website_starter_kit", "brand_asset_kit", "brand_motion_clip", "brand_raster_kit")
NONCE = re.compile(r"[0-9a-f]{32}\Z")
SHA = re.compile(r"[0-9a-f]{40}\Z")
LOGO_SOURCE = "dashboard/command-center/rovor-mark.svg"
MAX_ASSET_BYTES = 64 * 1024
SITE = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="description" content="Editable service-business website starter, not a live business.">
<title>Your Service Business | Website starter preview</title><link rel="stylesheet" href="styles.css"></head>
<body><a class="skip" href="#main">Skip to content</a>
<div class="preview">ROVOR DIGITAL STARTER KIT · OFFLINE DEMO · Not a published business site</div>
<header class="wrap"><a class="wordmark" href="#main">Your Business<span>.</span></a><nav aria-label="Primary"><a href="#services">Services</a><a href="#about">About</a><a class="cta-small" href="#quote">Request a quote</a></nav></header>
<main id="main">
<section class="hero wrap"><div><p class="eyebrow">LOCAL SERVICE BUSINESS</p><h1>Get the right help, without the guesswork.</h1><p class="lead">Introduce your business, your verified service area, and the problem you solve. Replace this sample copy with facts the client has approved.</p>
<a class="cta" href="#quote">Request a quote <span aria-hidden="true">↗</span></a><p class="micro">Preview only. No requests or calls are sent.</p></div><aside class="hero-card"><p class="eyebrow">CUSTOMER JOURNEY</p><ol><li>Choose the service</li><li>Describe what you need</li><li>Agree on the next step</li></ol></aside></section>
<section id="services" class="wrap section"><p class="eyebrow">WHAT WE DO</p><h2>Services, clearly explained.</h2><div class="cards"><article><span>01</span><h3>Primary service</h3><p>Replace with the main service and who it helps.</p></article><article><span>02</span><h3>Second service</h3><p>Explain when a customer would need it.</p></article><article><span>03</span><h3>Additional service</h3><p>Describe the real service, not an unverified promise.</p></article></div></section>
<section id="about" class="wrap section about"><div><p class="eyebrow">ABOUT THE BUSINESS</p><h2>Give customers the facts.</h2><p>Replace this section with verified business details, service areas, hours, approved photos, and genuine proof. No sample reviews or invented ratings are included.</p></div><div class="notice"><strong>Before launch</strong><p>Confirm the business identity, contact channels, service area, and consent language.</p></div></section>
<section id="quote" class="wrap section quote"><div><p class="eyebrow">NEXT STEP</p><h2>Request a quote.</h2><p>This preview demonstrates a simple inquiry flow. The form intentionally cannot transmit data.</p><p class="micro">Use only fictitious test information here.</p></div><form id="demo-form" autocomplete="off" action="#quote"><label for="name">Sample name</label><input id="name" required maxlength="80" placeholder="Example name"><label for="service">Service needed</label><select id="service" required><option value="">Choose a service</option><option>Primary service</option><option>Second service</option><option>Additional service</option></select><label for="details">Sample project details</label><textarea id="details" maxlength="300" rows="3" placeholder="Fictitious details for preview only"></textarea><button type="button" id="demo-submit">Preview inquiry</button><p id="result" role="status" aria-live="polite">No data is transmitted.</p></form></section>
</main><footer class="wrap">Editable website starter · Prepared by ROVOR Digital · Not a live client site</footer>
<script src="preview.js"></script></body></html>
"""
CSS = """*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:#f6f7f3;color:#172621;font:16px/1.55 system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif}a{color:inherit}a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid #326cd0;outline-offset:4px}.wrap{max-width:1100px;width:calc(100% - 40px);margin:auto}.preview{background:#172621;color:#fff;text-align:center;padding:9px 15px;font-size:12px;font-weight:700;letter-spacing:.05em}.skip{position:absolute;left:10px;top:-100px;background:white;padding:12px}.skip:focus{top:10px}header{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:28px 0}.wordmark{font-weight:800;font-size:24px;text-decoration:none;letter-spacing:-.05em}.wordmark span{color:#407c66}nav{display:flex;align-items:center;gap:20px}nav a{text-decoration:none;font-weight:600}.cta-small,.cta,button{background:#174d3d;color:#fff;padding:13px 18px;border-radius:10px;font-weight:700;text-decoration:none;border:0}.cta{display:inline-flex;gap:30px;align-items:center;font-size:17px;margin-top:18px}.cta:hover,.cta-small:hover,button:hover{background:#153e31}.hero{display:grid;grid-template-columns:1.3fr .7fr;gap:60px;align-items:center;padding:88px 0 80px}.hero h1{font-size:clamp(43px,6vw,76px);line-height:.99;letter-spacing:-.065em;margin:0 0 24px}.eyebrow{font-size:12px;font-weight:800;letter-spacing:.14em;color:#316e57;margin:0 0 14px}.lead{font-size:19px;max-width:560px;color:#43564c}.micro{font-size:13px;color:#43564c}.hero-card,.notice{padding:30px;background:#e1eee5;border-radius:24px}.hero-card ol{margin:0;padding:0;list-style:none;counter-reset:steps}.hero-card li{counter-increment:steps;display:flex;gap:13px;align-items:center;padding:19px 0;border-bottom:1px solid #b7d0be;font-weight:700}.hero-card li:before{content:counter(steps,decimal-leading-zero);font-size:13px;color:#316e57}.hero-card li:last-child{border-bottom:0}.section{padding:52px 0;border-top:1px solid #d4ded5}.section h2{font-size:clamp(30px,4vw,44px);line-height:1.1;letter-spacing:-.045em;margin:0 0 18px}.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.cards article{background:white;border:1px solid #d4ded5;border-radius:16px;padding:24px}.cards article span{font-weight:800;color:#316e57}.cards h3{margin:18px 0 8px}.about,.quote{display:grid;grid-template-columns:1fr 1fr;gap:45px;align-items:start}.quote form{background:white;border-radius:18px;padding:25px;border:1px solid #d4ded5;display:grid;gap:10px}.quote label{font-weight:700}.quote input,.quote select,.quote textarea{width:100%;padding:12px;border:1px solid #8c9d90;border-radius:8px;font:inherit;color:#172621;background:white}.quote button{font:inherit;font-weight:700;cursor:pointer}.quote #result{font-size:14px;margin:0;color:#174d3d}footer{padding:35px 0;color:#43564c;font-size:14px}@media(max-width:720px){header{flex-wrap:wrap}nav{gap:12px;flex-wrap:wrap}.hero,.about,.quote{grid-template-columns:1fr;gap:30px}.hero{padding:55px 0}.cards{grid-template-columns:1fr}.wrap{width:calc(100% - 32px)}}@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}"""
JS = """'use strict';
const form=document.querySelector('#demo-form'),result=document.querySelector('#result');
function preview(event){event.preventDefault();if(!form.reportValidity())return;result.textContent='Preview complete. No inquiry was sent. Connect and verify the actual client-approved destination before launch.';}
form.addEventListener('submit',preview);
document.querySelector('#demo-submit').addEventListener('click',preview);
"""
SITE_README = """# Editable service-business website starter
Open index.html after extracting. The site is an offline, reusable starter, not a signed client order, published website, supported business contact channel, or billing quote.

## Required customisation before real delivery
1. Replace the sample business name, verified services, service area and contact facts.
2. Add only approved logo/photos and true claims; no fabricated reviews or ratings.
3. Replace the preview form with the actual authorized destination, consent language, error behavior, and explicit successful-delivery verification. It currently sends nothing and should never collect genuine customer details.
4. Confirm responsive layout and keyboard accessibility in actual client browsers/devices.
5. Remove noindex only after an authorized deployment and consent to launch.
6. Agree scope, ownership, price, deadline, support, rollback and acceptance privately.

Source is editable, uses no remote assets, libraries or paid services, and includes a file-integrity manifest. No external site, contacts or live form were changed.
"""
BRAND_PREVIEW = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ROVOR Digital brand reference</title><style>body{margin:0;background:#0b1320;color:#fff;font:16px/1.6 system-ui,sans-serif}main{max-width:760px;margin:auto;padding:40px 24px}figure{margin:0;background:#17283d;border:1px solid #354c63;border-radius:18px;text-align:center;padding:50px}img{max-width:min(100%,280px);height:auto}a{color:#7ee8ff}h1{font-size:clamp(28px,5vw,42px)}.chips{display:flex;gap:12px;flex-wrap:wrap}.chip{border:1px solid #465c71;padding:15px;border-radius:10px}p{max-width:64ch}</style><main><p>ROVOR DIGITAL · SOURCE BRAND REFERENCE</p><h1>Existing ROVOR logo</h1><figure><img src="rovor-mark.svg" alt="ROVOR mark in white"></figure><p><a href="rovor-mark.svg" download>Download original SVG</a> · The mark is not redrawn, recolored, or modified.</p><h2>Suggested presentation colors</h2><p>These are packaging suggestions, not an approved new brand standard.</p><div class="chips"><div class="chip" style="background:#0b1320">#0B1320<br>Ink</div><div class="chip" style="background:#17283d">#17283D<br>Slate</div><div class="chip" style="background:#7ee8ff;color:#0b1320">#7EE8FF<br>Accent</div><div class="chip" style="background:#fff;color:#0b1320">#FFFFFF<br>Original mark</div></div></main></html>"""
BRAND_README = """# ROVOR Digital source brand kit
Open preview.html to view the exact existing public ROVOR mark. Extract rovor-mark.svg for editable design use. The mark is preserved byte-for-byte from the checked-out source revision. Suggested presentation colors are not a claim of an approved new brand standard. Do not replace the original artwork or assert rights to unrelated third-party assets. This package contains no private files or generated client claims. The manifest records the exact source path, revision and per-file SHA-256.
"""


def encode(value):
    return value.encode("utf-8")


def digest(data):
    return hashlib.sha256(data).hexdigest()


def validate_logo(logo_path):
    # No symlinks or arbitrarily large inputs. The workflow copies a fixed
    # tracked regular file into a read-only mount before this command runs.
    if logo_path.is_symlink() or not logo_path.is_file():
        raise ValueError("fixed logo source is unavailable")
    logo = logo_path.read_bytes()
    if not 1 <= len(logo) <= MAX_ASSET_BYTES or not logo.startswith(b"<svg ") or b"<script" in logo.lower() or b"<foreignobject" in logo.lower():
        raise ValueError("fixed logo source is invalid")
    return logo


MOTION_SIZE = 1080
MOTION_FPS = 60
MOTION_DURATION = 4
MOTION_MAX_BYTES = 110 * 1024
MOTION_README = """# ROVOR Digital silent brand motion
Actual rendered 1080 × 1080 H.264 MP4, 60 frames per second, four seconds.
The existing public ROVOR SVG is rasterized without redrawing/recoloring and
animated with a restrained fade and upward settling motion over a dark radial
background. No music, sound effects, speech, audio streams, AI generation,
private content, or external publication. This is a short branded motion bumper,
not a full-length film. The PNG is an actual frame from the encoded clip.
The original SVG and source revision/asset hashes are included for reuse.
"""


def validate_motion_logo(logo):
    # Fixed artwork comprises only white vector paths. Reject external SVG
    # references, embedded raster assets, scripts, fonts, or XML declarations
    # before invoking a native rasterizer. The original bytes remain intact.
    root = ET.fromstring(logo)
    ns = "{http://www.w3.org/2000/svg}"
    if root.tag != ns + "svg" or set(root.attrib) != {"viewBox"}:
        raise ValueError("motion artwork must be a simple fixed SVG")
    elements = list(root)
    if len(elements) != 1 or elements[0].tag != ns + "g" or elements[0].attrib != {"fill": "#fff"}:
        raise ValueError("motion artwork group is invalid")
    paths = list(elements[0])
    if not 1 <= len(paths) <= 30 or any(
        item.tag != ns + "path" or set(item.attrib) != {"d"} or list(item) or
        not re.fullmatch(r"[MmLlHhVvCcSsQqTtAaZz0-9 .,+\-]+", item.attrib["d"])
        for item in paths
    ):
        raise ValueError("motion artwork contains unsupported elements")
    if root.attrib["viewBox"] != "0 0 837 601":
        raise ValueError("motion artwork viewBox differs from reviewed source")


def png_chunk(kind, contents):
    return struct.pack(">I", len(contents)) + kind + contents + struct.pack(">I", zlib.crc32(kind + contents) & 0xFFFFFFFF)


def make_motion_background(path):
    """Deterministic gradient and restrained framing; no generated imagery."""
    n = MOTION_SIZE
    scanlines = bytearray()
    for y in range(n):
        scanlines.append(0)
        for x in range(n):
            r = min(1.0, math.hypot(x - 540, y - 500) / 760)
            level = max(0.0, 1.0 - r ** 1.65)
            color = (int(6 + 9 * level), int(11 + 21 * level), int(17 + 38 * level))
            edge = (x in (30, 1049) and 30 <= y <= 1049) or (y in (30, 1049) and 30 <= x <= 1049)
            corner = ((x in (30, 1049) and (30 <= y <= 60 or 1019 <= y <= 1049)) or
                (y in (30, 1049) and (30 <= x <= 60 or 1019 <= x <= 1049)))
            if edge:
                color = (37, 60, 78)
            if corner:
                color = (73, 146, 173)
            if 470 <= x <= 610 and y in (817, 818):
                intensity = 0.5 + 0.5 * (1 - abs(x - 540) / 70)
                color = (int(46 * intensity), int(153 * intensity), int(178 * intensity))
            scanlines.extend(color)
    data = b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 2, 0, 0, 0))
    data += png_chunk(b"IDAT", zlib.compress(scanlines, 6)) + png_chunk(b"IEND", b"")
    path.write_bytes(data)


def motion_command(args, directory, timeout=90):
    # Fixed argv only: no shell, model-controlled arguments or inherited
    # secrets. All files are inside the fresh runner-owned output directory.
    return subprocess.run(args, cwd=directory, check=True, capture_output=True, timeout=timeout,
                          env={"PATH": os.defpath, "HOME": str(directory), "LC_ALL": "C"}).stdout


def probe_motion(video, workdir):
    data = json.loads(motion_command(["ffprobe", "-v", "error", "-show_streams", "-show_format",
                                     "-of", "json", str(video)], workdir, 15))
    streams = data.get("streams", [])
    if len(streams) != 1:
        raise ValueError("motion artifact must contain exactly one video stream and no audio")
    v = streams[0]
    if (v.get("codec_type") != "video" or v.get("codec_name") != "h264" or v.get("pix_fmt") != "yuv420p" or
            v.get("width") != MOTION_SIZE or v.get("height") != MOTION_SIZE or
            v.get("avg_frame_rate") != f"{MOTION_FPS}/1" or
            int(v.get("nb_frames", "0")) != MOTION_FPS * MOTION_DURATION or
            abs(float(data.get("format", {}).get("duration", 0)) - MOTION_DURATION) > 0.03):
        raise ValueError("motion artifact does not match the fixed media profile")
    if not 1024 <= video.stat().st_size <= MOTION_MAX_BYTES:
        raise ValueError("motion artifact exceeds the public terminal asset limit")
    return {"codec": "h264", "pixel_format": "yuv420p", "width": MOTION_SIZE, "height": MOTION_SIZE,
            "fps": MOTION_FPS, "duration_seconds": MOTION_DURATION, "frames": MOTION_FPS * MOTION_DURATION,
            "audio_streams": 0, "video_streams": 1}


def render_motion(logo, output):
    validate_motion_logo(logo)
    # Temporary raster intermediates are never included in the delivered
    # archive. Only the exact original SVG, encoded clip, actual decoded frame
    # and usage notes leave the sandbox.
    with tempfile.TemporaryDirectory(prefix="motion-", dir=output) as temp:
        directory = Path(temp).resolve()
        mark, background, source, video, preview = [directory / n for n in
            ("mark.png", "background.png", "source.svg", "rovor-brand-motion-silent.mp4", "preview.jpg")]
        source.write_bytes(logo)
        make_motion_background(background)
        if shutil.which("rsvg-convert", path=os.defpath):
            motion_command(["rsvg-convert", "--width=560", "--keep-aspect-ratio", "--output", str(mark), str(source)], directory, 30)
        else:
            # Local development proof may use FFmpeg's same librsvg decoder.
            # Hosted sandbox explicitly installs the rsvg-convert package.
            motion_command(["ffmpeg", "-v", "error", "-nostdin", "-y", "-c:v", "librsvg", "-i", str(source),
                            "-vf", "scale=560:-1:flags=lanczos", "-frames:v", "1", "-pix_fmt", "rgba",
                            "-threads", "1", str(mark)], directory, 30)
        graph = ("[1:v]format=rgba,fade=t=in:st=0.12:d=0.65:alpha=1,"
                 "fade=t=out:st=3.30:d=0.60:alpha=1[mark];"
                 "[0:v][mark]overlay=x=(W-w)/2:y=(H-h)/2-28+"
                 "24*max(0\\,1-t/0.8)*max(0\\,1-t/0.8):eval=frame:format=auto,format=yuv420p[video]")
        motion_command(["ffmpeg", "-v", "error", "-nostdin", "-y",
                        "-loop", "1", "-framerate", str(MOTION_FPS), "-i", str(background),
                        "-loop", "1", "-framerate", str(MOTION_FPS), "-i", str(mark),
                        "-filter_complex_threads", "1", "-filter_complex", graph, "-map", "[video]",
                        "-t", str(MOTION_DURATION), "-r", str(MOTION_FPS), "-c:v", "libx264",
                        "-threads", "1", "-preset", "veryfast", "-crf", "24", "-movflags", "+faststart",
                        "-map_metadata", "-1", "-an", "-sn", "-dn", str(video)], directory)
        profile = probe_motion(video, directory)
        motion_command(["ffmpeg", "-v", "error", "-nostdin", "-y", "-ss", "2", "-i", str(video),
                        "-vf", "scale=540:540:flags=lanczos", "-frames:v", "1", "-q:v", "4", "-threads", "1", str(preview)], directory, 20)
        image = preview.read_bytes()
        poster=json.loads(motion_command(["ffprobe","-v","error","-show_entries","stream=width,height,codec_name","-of","json",str(preview)],directory,15)).get("streams",[])
        if not image.startswith(b"\xff\xd8\xff") or not image.endswith(b"\xff\xd9") or len(poster)!=1 or poster[0].get("codec_name")!="mjpeg" or (poster[0].get("width"),poster[0].get("height"))!=(540,540):
            raise ValueError("decoded motion preview is invalid")
        return {"rovor-brand-motion-silent.mp4": video.read_bytes(), "preview.jpg": image,
                "rovor-mark.svg": logo, "README.md": encode(MOTION_README)}, profile


RASTER_FILES = {
    "rovor-mark-transparent-1024.png": (1024, True),
    "rovor-mark-transparent-512.png": (512, True),
    "rovor-mark-transparent-256.png": (256, True),
    "favicon-32.png": (32, False),
    "apple-touch-icon.png": (180, False),
}
RASTER_BACKGROUND = (11, 19, 32)
RASTER_README = """# ROVOR Digital raster delivery kit
Five real, verified PNG exports from the exact existing tracked ROVOR SVG.

- rovor-mark-transparent-1024.png — high-resolution square transparent master for
  graphics/social exports on a dark background.
- rovor-mark-transparent-512.png — website/app/social use on dark surfaces.
- rovor-mark-transparent-256.png — smaller web graphics and UI reuse.
- favicon-32.png — opaque dark square browser icon; use as image/png favicon.
- apple-touch-icon.png — opaque 180 × 180 Apple touch icon, without baked-in
  corner rounding.
- rovor-mark.svg — exact original source, unchanged.

The white mark's aspect ratio is preserved and centered with breathing room.
Transparent files contain genuine alpha; dark-background icon colors are a
derived presentation suggestion, not a replacement brand standard. Source
revision, logo SHA-256, dimensions, alpha profile and file hashes are recorded
in the manifest. No third-party imagery, inference, external publication or
website changes.
"""


def solid_raster_background(path, size):
    scanline = b"\x00" + bytes(RASTER_BACKGROUND) * size
    data = b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0))
    data += png_chunk(b"IDAT", zlib.compress(scanline * size, 9)) + png_chunk(b"IEND", b"")
    path.write_bytes(data)


def encode_white_alpha_png(path, raw, size):
    # The reviewed SVG contains only white-filled paths. Its exact rasterized
    # opacity mask carries the shape and antialiasing; normalize invisible
    # RGB and encode deterministic lossless RGBA with PNG Sub filtering.
    # This avoids noisy transparent RGB data inflating a simple white logo.
    if len(raw) != size*size*4:
        raise ValueError("padded raster RGBA size mismatch")
    alpha=raw[3::4]
    lines=bytearray()
    previous=bytes(size)
    for y in range(size):
        row=alpha[y*size:(y+1)*size]
        sub=bytes((a-b)&255 for a,b in zip(row[1:],row))
        up=bytes((a-b)&255 for a,b in zip(row,previous))
        # Choose the lossless predictor with the smaller signed residual.
        score=lambda values:sum(min(x,256-x) for x in values)
        filtered=bytearray(size*4)
        if y and score(up)<=score(sub)+min(row[0],256-row[0]):
            filtered[3::4]=up
            lines.append(2)
        else:
            filtered[:4]=bytes((255,255,255,row[0]))
            filtered[7::4]=sub
            lines.append(1)
        lines.extend(filtered)
        previous=row
    data=b"\x89PNG\r\n\x1a\n"+png_chunk(b"IHDR",struct.pack(">IIBBBBB",size,size,8,6,0,0,0))
    data+=png_chunk(b"IDAT",zlib.compress(lines,9))+png_chunk(b"IEND",b"")
    path.write_bytes(data)


def probe_raster(path, size, transparent, directory):
    data = path.read_bytes()
    if not 100 <= len(data) <= 64 * 1024 or not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError(f"raster asset is missing or exceeds fixed PNG bound: {path.name} ({len(data)} bytes)")
    if struct.unpack(">IIBBBBB", data[16:29]) != (size, size, 8, 6 if transparent else 2, 0, 0, 0):
        raise ValueError("raster dimensions or alpha profile differs from recipe")
    raw = motion_command(["ffmpeg", "-v", "error", "-nostdin", "-i", str(path),
                          "-frames:v", "1", "-pix_fmt", "rgba", "-threads", "1",
                          "-f", "rawvideo", "-"], directory, 30)
    if len(raw) != size * size * 4:
        raise ValueError("raster decode length mismatch")
    alpha = raw[3::4]
    corners = [raw[4*i:4*i+4] for i in (0, size-1, size*(size-1), size*size-1)]
    if transparent:
        if any(pixel[3] != 0 for pixel in corners) or alpha.count(0) < size*size*0.30 or alpha.count(255) < size*size*0.12:
            raise ValueError(f"raster alpha profile failed: {path.name}; blank={alpha.count(0)}, opaque={alpha.count(255)}, corners={[x[3] for x in corners]}")
        if any(min(raw[i:i+3]) < 245 for i in range(0, len(raw), 4) if raw[i+3] == 255):
            raise ValueError("raster opaque mark is not white")
    else:
        if alpha.count(255) != size*size or any(any(abs(pixel[c]-RASTER_BACKGROUND[c])>2 for c in range(3)) for pixel in corners):
            raise ValueError("opaque icon canvas does not match derived background")
        white = sum(min(raw[i:i+3]) >= 235 for i in range(0, len(raw), 4))
        if not size*size*0.10 <= white <= size*size*0.60:
            raise ValueError("opaque icon mark coverage is invalid")
    return {"name": path.name, "width": size, "height": size, "transparent": transparent}


def render_raster(logo, output):
    validate_motion_logo(logo)
    files = {"rovor-mark.svg": logo, "README.md": encode(RASTER_README)}
    profiles = []
    # Fixed source and arguments only. Each image is independently rasterized
    # at its intended size; PNGs are not downscaled from one lossy bitmap.
    with tempfile.TemporaryDirectory(prefix="raster-", dir=output) as temp:
        directory=Path(temp).resolve()
        source=directory / "source.svg"
        source.write_bytes(logo)
        for name, (size, transparent) in sorted(RASTER_FILES.items()):
            width = round(size*(0.80 if transparent else 0.86))
            mark, canvas, asset = directory / "mark.png", directory / "canvas.png", directory / name
            if shutil.which("rsvg-convert", path=os.defpath):
                motion_command(["rsvg-convert", f"--width={width}", "--keep-aspect-ratio", "--output", str(mark), str(source)], directory, 30)
            else:
                motion_command(["ffmpeg", "-v", "error", "-nostdin", "-y", "-c:v", "librsvg", "-width", str(width), "-height", str(round(width*601/837)), "-keep_ar", "1", "-i", str(source),
                                "-frames:v", "1", "-pix_fmt", "rgba",
                                "-threads", "1", str(mark)], directory, 30)
            args = ["ffmpeg", "-v", "error", "-nostdin", "-y"]
            if transparent:
                args += ["-i", str(mark), "-vf", f"format=rgba,pad={size}:{size}:(ow-iw)/2:(oh-ih)/2:color=black@0",
                         "-pix_fmt", "rgba", "-frames:v", "1", "-threads", "1", "-f", "rawvideo", "-"]
                encode_white_alpha_png(asset,motion_command(args,directory,30),size)
            else:
                solid_raster_background(canvas, size)
                args += ["-i", str(canvas), "-i", str(mark), "-filter_complex_threads", "1", "-filter_complex",
                         "[0:v][1:v]overlay=x=(W-w)/2:y=(H-h)/2:format=rgb,format=rgb24[out]", "-map", "[out]", "-pix_fmt", "rgb24",
                         "-frames:v", "1", "-threads", "1", "-compression_level", "9", "-pred", "mixed", "-map_metadata", "-1", str(asset)]
                motion_command(args, directory, 30)
            profiles.append(probe_raster(asset, size, transparent, directory))
            files[name] = asset.read_bytes()
    return files, profiles


def recipe_files(operation, logo_path):
    if operation == "website_starter_kit":
        return {"index.html": encode(SITE), "styles.css": encode(CSS), "preview.js": encode(JS), "README.md": encode(SITE_README)}
    if operation == "brand_asset_kit":
        return {"rovor-mark.svg": validate_logo(logo_path), "preview.html": encode(BRAND_PREVIEW), "README.md": encode(BRAND_README)}
    raise ValueError("operation is not allowlisted")


def build(operation, nonce, revision, logo_path, output):
    if not NONCE.fullmatch(nonce) or not SHA.fullmatch(revision) or operation not in RECIPES:
        raise ValueError("invalid fixed-recipe identity")
    if output.is_symlink() or not output.is_dir() or any(output.iterdir()):
        raise ValueError("output must be an empty runner-owned directory")
    media = None
    raster = None
    if operation == "brand_motion_clip":
        files, media = render_motion(validate_logo(logo_path), output)
    elif operation == "brand_raster_kit":
        files, raster = render_raster(validate_logo(logo_path), output)
    else:
        files = recipe_files(operation, logo_path)
    receipt = {
        "format": "rovor-public-terminal-receipt-v1",
        "operation": operation, "request_id": nonce, "source_commit": revision,
        "inference_used": False, "external_publication": False,
        "source_assets": [{"path": LOGO_SOURCE, "sha256": digest(files["rovor-mark.svg"])}] if operation in ("brand_asset_kit", "brand_motion_clip", "brand_raster_kit") else [],
        "files": [{"name": name, "bytes": len(data), "sha256": digest(data)} for name, data in sorted(files.items())]
    }
    if media is not None:
        receipt["media"] = media
    if raster is not None:
        receipt["raster"] = raster
    files["manifest.json"] = encode(json.dumps(receipt, sort_keys=True, indent=2) + "\n")
    archive = output / f"{operation}.zip"
    with ZipFile(archive, "x", compression=ZIP_DEFLATED) as pack:
        for name, data in sorted(files.items()):
            entry = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = (stat.S_IFREG | 0o644) << 16
            entry.compress_type = ZIP_DEFLATED
            pack.writestr(entry, data)
    if archive.stat().st_size > 120 * 1024:
        archive.unlink()
        raise ValueError("public terminal ZIP exceeds the verified artifact cap")
    (output / "receipt.json").write_text(json.dumps({**receipt, "archive_sha256": digest(archive.read_bytes())}, sort_keys=True, indent=2) + "\n", encoding="utf-8")
    return archive


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--operation", choices=RECIPES, required=True)
    parser.add_argument("--request-id", required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--logo", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    build(args.operation, args.request_id, args.revision, args.logo, args.output)


if __name__ == "__main__":
    main()
