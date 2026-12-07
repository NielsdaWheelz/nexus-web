# release antigravity personal chat

pair the nexus api, web and bundled android at wire 28. use the stopped-writer
backup and exact-head migration check. leave `ANTIGRAVITY_CHAT_OWNER` unset
until the release clients, account, model and host are qualified together.

on 2026-12-06, the private candidate on the actual linux deployment host
qualified the designated owner's included starter account (`free-tier`) on
`gemini-4-hydrogen` with `high` effort and paid credits disabled. the
interactive librarian reopened one stock session, read library and shared
memory, wrote one cited note with owner approval, then undid that write
through nexus. the saved note matched the native write argument byte for byte.
the ordinary metadata queue populated seven fields on an incomplete item.
a fresh investigation of an already catalogued item confirmed five fields
and changed zero. both cited the supplied media and public primary sources.

these are private api/worker results. activate only the qualified tuple and
designated account. each further tier, model or effort needs a live admission
and app-effect check. new host profiles require their own owner sign-in.

for the activated profile, install the official cli at
`/opt/nexus-antigravity/agy` with its exact digest in `agy.sha256`, install
the exact pinned kernel’s `agy_socket.py` and `mcp_stdio.py` beside it.
google's installer manifest `linux_amd64.json` names the linux build; on
2026-12-05 that was 1.5.25 (`1.5.25-4542227695927296`), binary sha256
`f3eb9b40b736feb411c086e41f2bb314af91470c60d4fe1973125482f983e449`. the mac
pin is a different binary.

then, as root, from a copy of `deploy/hetzner`, run
`bash install-antigravity-host.sh <account-uuid>`. it declares
`nexus-worker` gid 10001 and `nexus-agi` with gid 10002 through
`/etc/sysusers.d/nexus-antigravity.conf`. it refuses to run if either number
or name already belongs to something else, because systemd-sysusers would
silently take another id. the socket gives group 10001 the control socket, and
it cannot start until that group resolves on the host. the script installs the
tmpfiles declaration as `/etc/tmpfiles.d/nexus-antigravity.conf`, with the
designated owner's workspace `d /run/nexus-antigravity/cwd/<account-uuid> 0710
nexus-agi 10002 -`, so it returns on reboot. the agent writes there; the
worker only enters it, because the launcher starts there. a 0700 workspace
makes every prompt fail before connecting, as `agent_request_failed`. the
declaration also creates `home/.gemini/antigravity-cli` for `nexus-agi`. left
to systemd's settings bind mount, those parents are root-owned, and every
`session/new` fails on `installation_id`. the script installs the socket and
service units and leaves the socket disabled. keep the host settings and
installation root-owned. the signed-in profile stays under
`/var/lib/nexus-antigravity/home`. the worker reads only the settings,
manifest and binary.

on the owner's terminal, run `ssh -t dev-server-deploy sudo /opt/nexus-antigravity/login`.
it checks the cli digest and opens stock login as `nexus-agi` in the service's
sandbox. open the google link and paste the code in that same terminal. enable
the socket for qualification, then activate only after the readback passes.

`ANTIGRAVITY_HOST_MANIFEST` identifies the closed worker manifest. declare
profile id, executable, sha256, live profile, verified tier, read-only settings,
workspace root, bridge directory, bridge gid, and the launcher and tool relay
argument vectors. launcher argv is
`/app/.venv/bin/python -m llm_agent_kernel.mcp_stdio /run/nexus-antigravity/agent.sock`
and the tool relay is `/usr/bin/python3 -I /opt/nexus-antigravity/mcp_stdio.py`.
qualify both interpreter paths and the installed kernel script digests.
`ANTIGRAVITY_CHAT_MODELS` holds the exact qualified model and effort values
in operator preference order. resnapshot the API and worker configuration
together after a change.

metadata research for the owner's own media moves to the subscription only
when `ANTIGRAVITY_METADATA_MODEL` (`{"model": ..., "effort": ...}`, one of
the qualified chat tuples) is set; everyone else's jobs and every other
background operation stay on codex. qualify it on the worker host by running
one ordinary queued bibliography job: it starts a fresh native session,
allows its published app tools once, declines other native permissions, and
checks the job claim at each tool call and at `finish`. the generation evidence records each bridge/rpc/argument
digest against its `tool_calls` id.

worker manifest example (`sha256` and `expected_tier` come from the actual
enrollment receipt, never the test double).

```json
{
  "profile_id": "nexus-agi-1",
  "binary": "/opt/nexus-antigravity/agy",
  "sha256": "replace-with-qualified-digest",
  "profile": "/var/lib/nexus-antigravity/home",
  "settings": "/opt/nexus-antigravity/settings.json",
  "expected_tier": "replace-with-agy-reported-tier-id",
  "cwd_root": "/run/nexus-antigravity/cwd",
  "bridge_directory": "/run/nexus-antigravity/bridge",
  "launcher": ["/app/.venv/bin/python", "-m", "llm_agent_kernel.mcp_stdio", "/run/nexus-antigravity/agent.sock"],
  "relay_command": ["/usr/bin/python3", "-I", "/opt/nexus-antigravity/mcp_stdio.py"],
  "bridge_gid": 10002
}
```

keep `useG1Credits=false`, terminal sandboxing enabled,
`toolPermission="request-review"` and `agentMode=""` in the
read-only settings. use the fully isolated host profile, whose auth state is
visible only to `nexus-agi`. the signed-in runs used kernel `dfc64d2e`,
provider-runtime `5fb2db1b` and universal-memory `0c69480f`; signed-in
candidate evidence includes the native sessions `af34dd7c` (librarian),
`cfb808db` (changed) and `46f4064a` (confirmed). app-owned writes, undo,
queue settlement and evidence remain with nexus. the candidate account and
data were isolated from ordinary usage.

the installed socket accepts one connection (`MaxConnections=1`). the
librarian can wait behind a bibliography job for up to 900 s. accept that
wait before enabling metadata, or independently qualify concurrency before
raising the limit. the release background worker needs the same socket and
read-only installation mounts as the interactive worker and bridge gid 10002.

close this deployment issue after the locked canonical images build from
published dependency pins, the installer and intended account pass on the
release host, and matched web and owned android clients complete their normal
ingress checks. keep the existing service active until that cutover. the
private worker overlay and its archived traces qualify candidate behavior
only.
