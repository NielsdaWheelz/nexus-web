# the mac has no caddy for the lab

`./scripts/lab` requires `caddy` on `PATH` (`python/scripts/disposable_runtime.py:812`, the api runs behind it at `:777-789`). the macbook has none: `which caddy` finds nothing on the login `PATH`, and `/opt/homebrew/bin/caddy` and `/usr/local/bin/caddy` are absent.

impact: the lab cannot start on the mac, where development placement puts it. pr 1's book-drop runs used an untracked caddy v2.11.9 downloaded into the session scratchpad and put first on `PATH`; that copy is not provisioned and disappears with the scratchpad.

evidence: on 2026-12-09, `./scripts/lab --fake-providers -- …` with the scratchpad copy off `PATH` printed `lab: preflight: failed: caddy is required; driver not started` and exited 125.

resolved when caddy is provisioned on the mac's `PATH` (or the lab documents where it comes from) and `./scripts/lab` starts with the scratchpad copy off `PATH`.
