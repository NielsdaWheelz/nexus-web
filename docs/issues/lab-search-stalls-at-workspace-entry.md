# lab search stalls at workspace entry

`apps/web/scripts/lab/search.ts` opens a fresh browser profile with seeded cookies. it reaches the open-workspace prompt introduced by `4d3a4398b` and waits for a search result while the prompt still owns the page.

until the case enters the workspace, it cannot check reader inspection on any build, including whether the registered inspection span can paint.

on main `fb49e4117`, the canonical case finished the scope and passage checks, then timed out waiting for the result in the browser. the log and prompt capture are under `~/.local/state/nexus-web/reader/highlight-cost/red/round-4/`.

resolved when the unchanged lab invocation enters the workspace from a fresh profile and reaches both reader inspection assertions.
