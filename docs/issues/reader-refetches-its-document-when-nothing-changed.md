# the reader refetches its document when nothing changed

the first sync after a page-load open, the first observation of each embed target
and later evidence bumps such as the reader's own highlight can each fetch, parse
and compare the whole document without changing it. equal responses keep the
installed document. each request still opens a refreshing window.

the citation fixture carries about 0.9 megabytes per response and the megabyte
book about 2.6 megabytes before compression. a phone pays for those bytes and the main-thread work.
a scroll that ends during the window [can go unsaved](reader-scroll-during-a-reload-is-not-saved.md).

evidence is in `~/.local/state/nexus-web/reader/unchanged-reload-inject/` and
`unchanged-reload-inject-2/`. the first-sync reload occurred in 8 of 10 emulator
opens. the first embed-target observation reloaded in 70 of 70 opens with a linked
embed. later evidence reloaded an equal document in 29 of 29 counted runs.

resolved when a page-load open makes one document request unless something it
shows changed, and the reader's own highlight makes none. carry the evidence and
each embed target's revision the document was built against so the pane can
compare observations to that snapshot. the initial estimate was about 25 lines
across 12 files and a wire change. move highlights off the evidence revision so
creating one cannot invalidate the document. that split costs a migration.
