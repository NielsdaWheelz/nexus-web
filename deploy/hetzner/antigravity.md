# antigravity personal

on december 6, 2026, the production api and web deployed commit
`a4ac19186c3cdb9b918d1a950637254378375040` at schema 0364 and wire 28.
the signed android release 0.3.22 (code 43) opened the owner’s librarian
and displayed gemini 4 hydrogen under the antigravity subscription.

with the owner’s google antigravity processor grant active, the stock librarian
received the complete 46,270-byte shared-memory view before its first tool call.
the owner’s reading brief was empty. a nonempty brief was verified in the
controlled app rehearsal. [fresh opening, pr #1208](https://github.com/NielsdaWheelz/nexus-web/pull/1208)

the owner approved one note save. the first antigravity read failed tool-input
validation, and codex independently reopened that note. on production release
`25361d1eb`, the same native antigravity session searched for the saved note
and reopened its exact text. app tool receipts matched both stock results.
across four owner turns exactly one note was saved. the owner’s original
codex selection (`gpt-6-luna`, low) was restored at revision 23. [tool input fix, pr #1209](https://github.com/NielsdaWheelz/nexus-web/pull/1209)

the owner’s protected web session imported rfc 3092. the ordinary background
worker used the included starter account (`free-tier`), `gemini-4-hydrogen`,
`high` effort and paid credits off. six app tool calls produced seven
bibliographic updates and four web citations. the web result matched the
worker’s saved outcome. removing the test item returned 204 and its next
owner read returned 404. the same host’s private candidate separately
qualified a cited librarian write and undo, and a confirmed bibliography
with zero changes.

keep the owner unset during a new enrollment until the paired clients,
profile and qualified tuple pass. each additional tier, model or effort
needs its own live check. a new host account requires an owner sign-in.
the subscription route is for librarian work and scoped metadata research.
memory access depends on the owner’s private processor declaration.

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
provider-runtime `5fb2db1b` and the memory client `0c69480f`. signed-in
candidate evidence includes the native sessions `af34dd7c` (librarian),
`cfb808db` (changed) and `46f4064a` (confirmed). app-owned writes, undo,
queue settlement and evidence remain with nexus. the candidate account and
data were isolated from ordinary usage.

the installed socket accepts one connection (`MaxConnections=1`). the
librarian can wait behind a bibliography job for up to 900 s. accept that
wait before enabling metadata, or independently qualify concurrency before
raising the limit. the release background worker needs the same socket and
read-only installation mounts as the interactive worker and bridge gid 10002.

when withdrawing google’s shared-memory grant, let outstanding owner turns settle.
use the librarian’s start-fresh action to retire the old native session before
the next chat so its history cannot be reused. withdrawing the grant cannot
recall data already delivered to google.
