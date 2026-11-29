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
declaration as `nexus-antigravity.conf` and create the designated owner's
workspace under `/run/nexus-antigravity/cwd/<account-uuid>` for the
contained agent. arrange to recreate it on reboot. keep the host settings and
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
