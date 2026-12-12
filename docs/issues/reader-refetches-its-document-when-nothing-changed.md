# the reader refetches its document when nothing changed

the first sync after a page-load open, the first observation of each embed target
and later evidence bumps such as the reader's own highlight can each fetch, parse
and compare the whole document without changing it. equal responses keep the
installed document. each request still opens a refreshing window.

the citation fixture's response is 911,856 bytes decoded and about 45 KB on the
wire; the megabyte book's is 2,595,450 bytes decoded and about 115 KB on the wire
(`resources[].decodedBodySize` and `encodedBodySize` in
`~/.local/state/nexus-web/reader/equal-reload/green/runs/verified-desk-j1-00.json` and
`verified-cost-j4-00.json`). a phone pays the request and the decode and parse of the
full decoded size, not megabytes of transfer.
a scroll that ends during the window [can go unsaved](reader-scroll-during-a-reload-is-not-saved.md).

the first sync's reload comes from the sync, read, not run: `lib/authored/sync.ts:46`
starts each new sync with its evidence revision null, and `:197` raises
`evidenceChanged` whenever the feed's revision differs, so the first
`/authored/changes` pull after a page load always reports a change. the pane's own
counter starts at 0 on each mount (`MediaPaneBody.tsx:461`), so a pane opened inside a
running app after the first pull is not expected to reload from this cause.

the order matters to any cut. in the position's injection round at `6ce325a19`
(`~/.local/state/nexus-web/reader/position-0-inject/`, `a/runs/emulator-T1-*`), the
evidence change came after the pane effect's first acceptance in six of nine
reloading opens, and 2.2 to 2.3 s before landing in three (control-02, main-02,
main-04), where the reload was the effect's first acceptance. a cut that suppresses
only changes after the first acceptance would miss those three.

evidence is in `~/.local/state/nexus-web/reader/unchanged-reload-inject/` and
`unchanged-reload-inject-2/`. the first-sync reload occurred in 8 of 10 emulator
opens. the first embed-target observation reloaded in 70 of 70 opens with a linked
embed. later evidence reloaded an equal document in 29 of 29 counted runs.

what the equal-reload runs did not vary: the harness classified a response as equal
with a copy of the same predicate the fix ships, and the only unequal response it ran
changed citation occurrences alone. no run changed an embed target, a unit or an
x post's availability while keeping identity, and no x document or capture pane was
run; the lab has no x provider. by reading, every field the response overwrites is
plain data.

resolved when a page-load open makes one document request unless something it
shows changed, and the reader's own highlight makes none. carry the evidence and
each embed target's revision the document was built against so the pane can
compare observations to that snapshot. the initial estimate was about 25 lines
across 12 files and a wire change. move highlights off the evidence revision so
creating one cannot invalidate the document. that split costs a migration. one run
that changes an embed target only, keeping identity, shows the new target painted.
