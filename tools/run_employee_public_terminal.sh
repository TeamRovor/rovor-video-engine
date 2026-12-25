#!/usr/bin/env bash
# Only the two reviewed public recipes. No model-provided shell, paths or URLs.
set -euo pipefail
case "${ROVOR_TERMINAL_OPERATION:-}" in website_starter_kit|brand_asset_kit) ;; *) exit 64;; esac
[[ "${ROVOR_TERMINAL_REQUEST_ID:-}" =~ ^[a-f0-9]{32}$ ]] || exit 64
[[ "${ROVOR_TERMINAL_REVISION:-}" =~ ^[a-f0-9]{40}$ ]] || exit 64
[[ "$(git rev-parse HEAD)" == "$ROVOR_TERMINAL_REVISION" ]] || exit 65
[[ -d "${RUNNER_TEMP:-}" ]] || exit 65
input="$(mktemp -d "$RUNNER_TEMP/rovor-terminal-input.XXXXXXXX")"
trap 'rm -rf -- "$input"' EXIT
output="$RUNNER_TEMP/rovor-terminal-result"
mkdir -- "$output" # Fail closed; do not overwrite previous output.
# Extract exact tracked blobs from the pinned checkout, not arbitrary files,
# worktree changes, user paths, symlinks or repository/runner credentials.
for path in tools/employee_public_terminal.py dashboard/command-center/rovor-mark.svg; do
  [[ "$(git ls-tree "$ROVOR_TERMINAL_REVISION" -- "$path" | cut -d' ' -f1)" == 100644 ]] || exit 65
  [[ "$(git cat-file -s "$ROVOR_TERMINAL_REVISION:$path")" -le 65536 ]] || exit 65
done
git show "$ROVOR_TERMINAL_REVISION:tools/employee_public_terminal.py" > "$input/terminal.py"
git show "$ROVOR_TERMINAL_REVISION:dashboard/command-center/rovor-mark.svg" > "$input/rovor-mark.svg"
chmod 0755 "$input"
chmod 0644 "$input"/*
# The isolated process sees only the fixed public recipe/source asset and a
# fresh output mount. It has no network, shell input, repository mount, token,
# host environment, elevated user or mutable root. Pull the public official
# interpreter outside this networkless sandbox; it receives no credentials.
timeout 120s docker run --rm --pull=missing --network=none --read-only \
  --cap-drop=ALL --security-opt=no-new-privileges --pids-limit=32 --memory=192m --cpus=1 \
  --user "$(id -u):$(id -g)" \
  --mount "type=bind,src=$input,dst=/recipe,readonly" \
  --mount "type=bind,src=$output,dst=/result" \
  --entrypoint python python:3.12-alpine -I -B /recipe/terminal.py \
  --operation "$ROVOR_TERMINAL_OPERATION" --request-id "$ROVOR_TERMINAL_REQUEST_ID" \
  --revision "$ROVOR_TERMINAL_REVISION" --logo /recipe/rovor-mark.svg --output /result
[[ -s "$output/$ROVOR_TERMINAL_OPERATION.zip" && -s "$output/receipt.json" ]]
# Independently compare the produced archive bytes and receipt before upload.
archive="$output/$ROVOR_TERMINAL_OPERATION.zip"
sha="$(sha256sum "$archive" | cut -d' ' -f1)"
jq -e --arg sha "$sha" --arg operation "$ROVOR_TERMINAL_OPERATION" --arg id "$ROVOR_TERMINAL_REQUEST_ID" --arg revision "$ROVOR_TERMINAL_REVISION" \
  '.archive_sha256 == $sha and .operation == $operation and .request_id == $id and .source_commit == $revision and .inference_used == false and .external_publication == false' "$output/receipt.json" >/dev/null
