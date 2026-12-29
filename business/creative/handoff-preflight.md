# ROVOR Creative: offline handoff preflight

These two dependency-free Python 3 tools prepare inputs before a future Blender or Moho session. Neither operates the application, modifies files, sends data or uses a model. They do not establish that either application is connected.

## Texture package integrity

Run `python tools/texture_bundle_preflight.py <selected-bundle-directory> <manifest.json>`.

A manifest has one `files` list, with `path` (relative to the chosen directory, forward slash separators), `bytes` (measured file length), `sha256` (actual 64-character digest), and optional boolean `required` (defaults to true). The checker rejects traversal, absolute paths, duplicate members, symlinks and malformed manifests; compares actual byte counts and streaming SHA-256; and reports separate missing-required and missing-optional states. Exit 0 = pass, 1 = integrity or required-file problem, 2 = invalid manifest/input. No assets are copied or changed.

## Marker timing exchange

Run `python tools/frame_marker_converter.py <markers.csv> --fps 60`.

The source columns are `marker_name,start_ms,end_ms`, with positive sorted intervals and nonnegative integer millisecond endpoints. The output retains those original values and adds `frame_start,frame_end_exclusive,status`. Both frame indices are the integer floor of milliseconds × frame rate / 1000, so end is exclusive. Fractional rates such as `30000/1001` are also exact. Overlap and intervals lost during quantization are reported rather than silently stretched. Exit 0 = pass, 1 = flagged intervals, 2 = malformed source; output is written only to standard output. This is generic marker exchange, not speech alignment or a native Moho project generator.

## Reproducible validation

Run `python -m unittest discover -s tests -p test_creative_handoff_preflight.py -v` from the repository root. The tests use temporary synthetic files only and exercise exact boundaries, malformed rows, missing textures, digest mismatch and unsafe paths. The existing business operations workflow performs the same tests on Linux and Windows.
