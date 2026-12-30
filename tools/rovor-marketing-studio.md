# ROVOR offline marketing production

## What works
- A bounded JSON campaign brief compiles into actual 1080-square, 1080×1920 portrait and 1920×1080 landscape assets in editable SVG and rendered PNG.
- Original motion export with selectable studio, ambient, cinematic, or upbeat synthesized backing and seed-based variation: a four-second full-resolution 9:16 MP4, 96 frames, H.264/AAC, with a 100% procedurally synthesized backing track and separately reusable effects. File digests and media format are validated.
- The exact-media compositor turns a verified local MP4 into a new 1080×1920 branded advertisement, preserving the authorized source audio and saving an editable SVG frame, poster, and SHA-256 manifest.
- The public-safe original 2D Scout scene is created with real Grease Pencil objects and independently animated controls; no external assets, paid inference, client uploads or publication.
- Preserve the existing authentic wheeled ROVOR mark by checksum. No invented customer outcomes, automatic publication, or unrestricted model-controlled shell access.

## Run
Check what is actually installed: `python3 tools/rovor_marketing_studio.py --doctor`.

Create a campaign in a fresh directory:

    python3 tools/rovor_marketing_studio.py --brief tools/rovor-marketing-brief.json --output /tmp/rovor-fresh-campaign --motion

Static assets only: omit `--motion`. On a constrained worker without Inkscape, add `--editable-only` to create actual SVGs and copy with Python alone. The standard-library `rovor_audio_lite.py --output <fresh-folder> --style ambient --seconds 10 --seed 61` generates an original WAV and five effects without FFmpeg, NumPy, or SciPy. It was measured locally at 3.52 seconds and 14.6 MB peak RSS for a 10-second track plus effects; this does not assert current VPS execution. For a different original soundtrack, add `--audio-style ambient --audio-seed 61`. The standalone audio tool accepts `--style studio|ambient|cinematic|upbeat --seconds 3–60 --seed <number> --mp3 --output <fresh-folder>`. To turn existing approved media into a distinct social ad, use `python3 tools/rovor_marketing_media.py --video <local-approved.mp4> --sha256 <exact-source-digest> --output <fresh-folder>`. The motion path uses Inkscape, FFmpeg/ffprobe, NumPy, SciPy and Python. All outputs are offline; install any missing tools in the authorized renderer, not the tiny production VPS without checking resources. The 2D scene script runs in headless Blender and saves an editable scene; the program does not assume access to a private customer or owner's project files.

## Tool modules and integration order

| Tool | Purpose | Execution |
|---|---|---|
| [Blender](https://www.blender.org/about/license/) + Grease Pencil | Genuine editable 2D/3D scenes and renders | Headless Blender validated; pinned renderer |
| [Inkscape CLI](https://wiki.inkscape.org/wiki/Using_the_Command_Line) | Editable vector ads and native-resolution raster exports | Validated |
| [FFmpeg](https://ffmpeg.org/legal.html) | Encode, sync, mix, resize and validate outputs | Validated |
| Python original synthesis | Original background audio in four moods, reproducible seeds and whoosh/sparkle/impact/click/rise effects | Validated |
| [Rigify](https://extensions.blender.org/add-ons/rigify/) + [Blender Studio tools](https://studio.blender.org/tools/addons/overview) | Rig construction, posing and correction | Evaluate pinned compatible version |
| [Rhubarb Lip Sync](https://github.com/DanielSWolf/rhubarb-lip-sync) | Offline timed mouth shapes from authorized spoken audio | Candidate, not connected |
| [Synfig](https://wiki.synfig.org/Doc:Synfig_CLI_Syntax) and [Manim](https://github.com/ManimCommunity/manim) | Distinct vector and motion-graphic engines | Candidates, not installed |
| [Csound](https://csound.com/) / [jsfxr](https://github.com/chr15m/jsfxr) | Procedural original sound and music | Candidate modules |
| [Stable Audio Small](https://github.com/Stability-AI/stable-audio-3) | Optional machine-generated original music/effects | Verify applicable commercial license and isolated CPU memory before activation; no paid fallback |

A copyright-free guarantee is not possible; preserve source files, generation recipes, model licenses/terms if used and output hashes. Commercial use of optional downloaded assets/models needs exact source/license validation.

## Workforce integration
Use the existing approved objective/task queue and STOP; runner admission accepts only fixed capability IDs, checked brief schema, authorized public-safe assets and exact output manifests. Do not execute arbitrary model-produced scripts or automatically publish to third parties. Retain the actual file and separate approval proof. Use public GitHub Actions only for repository-related software builds and validation, not general client render farming. Production requires separately authorized compute and protected release.
