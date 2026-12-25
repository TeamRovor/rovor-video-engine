# Private VPS Python artifact broker
This is an actual general bounded Python execution stage, not a fixed recipe or
a model-written description of execution. A normal-key HUD request asks the
verified free Groq model for one native tool call, then the singleton VPS
worker obtains a separate nonreplayable private execution lease. Only the
public-safe model code and fixed file type enter the restricted socket. The
broker executes it in Docker and saves the exact verified UTF-8 stdout as a
private editable CSV, HTML, or SVG. No upload to GitHub, public deployment,
second inference, arbitrary host shell, host secret, or Docker socket is
available to the employee.

## Authorized administrator deployment (not automatic)
The current VPS has the official amd64 Python local image ID
`sha256:8f4d8ec8d5b2dfa4e337d6d8daf296a1f71203635ba2a1986873e3f617ec8391`
already installed. Verify it is still the identical trusted local image
before using it. Deployment is fail-closed if the image is absent or
different. No automatic image pull/tag resolution or paid provider is used.

1. Apply the reviewed D1 schema and Cloudflare code first. Keep STOP and the
   existing singleton origin intact.
2. As the authorized VPS administrator, from the exact reviewed release
   checkout, install **only** the root-owned broker and two unit files:
   ```sh
   install -d -o root -g root -m 0755 /opt/rovor-python-sandbox
   install -o root -g root -m 0644 integrations/hud-cloud/vps-sandbox/runner.py /opt/rovor-python-sandbox/runner.py
   install -o root -g root -m 0644 integrations/hud-cloud/vps-sandbox/rovor-python-sandbox.socket /etc/systemd/system/rovor-python-sandbox.socket
   install -o root -g root -m 0644 integrations/hud-cloud/vps-sandbox/rovor-python-sandbox.service /etc/systemd/system/rovor-python-sandbox.service
   printf '%s\n' 'ROVOR_SANDBOX_IMAGE=sha256:8f4d8ec8d5b2dfa4e337d6d8daf296a1f71203635ba2a1986873e3f617ec8391' 'ROVOR_SANDBOX_PEER_UID=1000' > /etc/rovor-python-sandbox.conf
   chmod 0600 /etc/rovor-python-sandbox.conf
   docker image inspect --format '{{.Id}} {{.Architecture}}' sha256:8f4d8ec8d5b2dfa4e337d6d8daf296a1f71203635ba2a1986873e3f617ec8391
   systemctl daemon-reload
   getent group 1000 >/dev/null || groupadd --gid 1000 rovor-sandbox-worker
   systemctl enable --now rovor-python-sandbox.socket
   stat --format '%u:%g %a %F' /run/rovor-python-sandbox.sock
   ```
   Expected socket owner/group/mode: root:1000, 0660, Unix socket. The broker
   additionally checks kernel SO_PEERCRED UID 1000. It is the only process
   allowed to use the local Docker daemon for these requests. Do not give
   the Bun worker Docker group membership or the Docker socket.
3. Roll forward the existing **same** singleton worker container from the
   reviewed code, preserving its environment, read-only source mount, existing
   network, identity and restart policy. Do not display its secrets. Add only:
   ```text
   ROVOR_PYTHON_SANDBOX_ENABLED=1
   --mount type=bind,src=/run/rovor-python-sandbox.sock,dst=/run/rovor-python-sandbox.sock,readonly
   ```
   Keep user/group 1000 and do not mount the state directory, source temp
   directory, Docker socket, host filesystem, or credential files into the
   worker. Changes to a container mount require the normal controlled singleton
   recreation; do not start a second worker. If restarting the systemd socket
   replaces its inode, refresh this one bind mount by the same controlled
   recreation. Worker-level capability is advertised only after a live broker
   hello confirms the exact pinned image.
4. Verify the protected policy heartbeat sees this new contract. Send a real
   authorized normal-key HUD assignment, e.g. **Ask Mike to create a CSV with
   Python: Build a 7-day public ROVOR content calendar with columns day,
   channel, idea, deliverable.** A project can be named explicitly:
   **Ask Mike to create a CSV with Python: project Client Delivery Operations:
   Create a generic public-facing project timeline with days and deliverables.**
   The exact current project must exist; its title/revision is kept private
   and only the public brief goes to the model. Verify the real positive
   Groq receipt, private file link and actual bytes/hash in Files and Projects.
   A passing mock or a broker hello does not establish completed work.
5. To pause or roll back, use the existing global STOP; no new run is
   authorized. Existing safely bounded authorized runs may return their
   recorded exact bytes. Disable the worker's sandbox flag and remove the
   dedicated socket mount in a controlled singleton recreation if necessary;
   stop the socket/service. Keep the private D1 and broker nonce ledgers.

## Security boundaries
- The root broker has Docker access, not the worker; fixed argv only, no
  shell strings, no model paths or user-controlled mount locations. Container:
  exact pinned local image, network none, ipc none, root filesystem read-only,
  uid/gid 65534, all capabilities dropped, no new privileges, default seccomp,
  memory/no-swap 96 MiB, 0.5 CPU, 16 pids, bounded CPU/FD/file size, in-container
  hard 6-second timeout and host deadline. No host secret/env, no Docker
  socket, only a single trusted temporary read-only source file.
- AST allowed imports and attributes provide defense in depth; the container
  is the security boundary. The script can use functions, loops, arithmetic,
  collections and safe formatting modules, not only prewritten recipes.
- Maximum 8 KiB source, 22 KB UTF-8 output (fits existing D1 request limit),
  one in-flight job, existing total free inference cap unchanged, no separate
  daily inference cap, bounded private ledger of 512 requests. The broker commits its nonce before execution. A crash or
  lost result does not authorize a second run. Broker returns only a saved
  same-nonce receipt if asked again, never re-executes it.
- Output is a literal CSV, HTML or SVG: consistent CSV rows with formula-cell
  protection, inert whitelisted HTML/SVG without active content or external
  resource references. Files are private attachments, never served as
  executable preview documents. HUD previews show verified text inertly.
- This does not grant unrestricted host commands, Docker administration,
  browser/network access, private Google data, or publication permissions.
