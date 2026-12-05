# release antigravity personal chat

pair the nexus api, web and bundled android clients at wire 27. the prior
android-v0.3.18 release used wire 26. use the stopped-writer backup and
exact-head migration check. leave `ANTIGRAVITY_CHAT_OWNER` unset.

live subscription qualification needs the designated owner's purchased google
account on the existing deployment host and its isolated runtime. first qualify
the exact host, binary, profile, model/effort tuples and app effects with normal
ingress and disposable records while ordinary traffic stays disabled. enable
only the owner and qualified tuples. remove the temporary qualification drivers
after the live receipt proves the contracted behavior.

for the activated profile, install the official cli at
`/opt/nexus-antigravity/agy` with its exact digest in `agy.sha256`, install
the exact pinned kernel’s `agy_socket.py` and `mcp_stdio.py` beside it. install the on-demand socket and
service units. use the isolated `nexus-agi` account with gid 10002. give
the worker (uid/gid 10001) the control socket only. install the tmpfiles
declaration as `nexus-antigravity.conf` and add the designated owner's
workspace to it as `d /run/nexus-antigravity/cwd/<account-uuid> 0710 nexus-agi
10002 -`, so it returns on reboot. the agent writes there; the worker only
enters it, because the launcher starts there. a 0700 workspace makes every
prompt fail before connecting, as `agent_request_failed`. keep the host settings and
installation root-owned. the signed-in profile stays under
`/var/lib/nexus-antigravity/home`. the worker reads only the settings,
manifest and binary. enable the socket only for private qualification or
after activation.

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
declines every native permission, and checks the job claim at each tool call
and at `finish`. the generation evidence records each bridge/rpc/argument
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
  "expected_tier": "replace-with-agy-reported-tier",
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
visible only to `nexus-agi`. dry web/android and host containment evidence are
required before ordinary use. the before-purchase HTTP/Postgres fixture can
prove effects and receipts without an account, but cannot prove a Google debit,
the installed Android flow, or Linux containment on the intended host.

2026-12-05: nexus pins kernel `8133369f` and provider `34e50897`,
which let agy correct a rejected `finish` on the same turn. both exist only
on local `feat/agy-native-20261205` branches; publish them before any
canonical docker build. metadata research runs on `worker-background`, so
that service now mounts `/run/nexus-antigravity` and `/opt/nexus-antigravity`
and joins group 10002 too.

the socket accepts one connection (`MaxConnections=1`) for the librarian and
metadata research together. a bibliography job can hold it up to 900 s, and
the librarian waits behind it. before setting `ANTIGRAVITY_METADATA_MODEL`,
either qualify two concurrent sessions on one profile and raise the limit to
2, or accept that wait. on the same day dev-server had empty
`/opt/nexus-antigravity` and `/run/nexus-antigravity`, no `nexus-agi`
account, no units and no `ANTIGRAVITY_*` configuration.

the canonical headless lab for `d995e46e8` stopped building the checkout
worker with `upload-pack: not our ref 4c8b9d1a1b42ff0178c61dfb0ff49ba41cdfe193`.
that provider pin and kernel pin `9da74e90b8f3843930095825c8354cb3765e1669`
existed then only in local branches (both are published now). the detached API/worker/Postgres fixture used
those exact commits through private local Git redirects. the canonical Docker
build fetches the locked Git references from GitHub. the failed lab never
reached browser login, the disposable resources were torn down, and no Android
device was touched. the debug APK build passed. resolve the handoff after
publishing the reviewed dependency revisions and rerunning the same
normal-entry browser and owned Android cases against the locked release.
