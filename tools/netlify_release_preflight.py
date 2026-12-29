#!/usr/bin/env python3
"""Compatibility entry point for the one authoritative Netlify ZIP gate.

The employee host is served directly by the VPS. Do not restore the retired
Cloudflare proxy: both CLI names check the same current release contract.
"""
if __package__:
    from .netlify_release_gate import check_bundle, main, LEGACY_REDIRECT
else:
    from netlify_release_gate import check_bundle, main, LEGACY_REDIRECT

# Former public Python interface. Export the obsolete rule solely for
# compatibility and rejection checks, never authorize it.
REDIRECT = LEGACY_REDIRECT
check_zip = check_bundle

if __name__ == "__main__":
    raise SystemExit(main())
