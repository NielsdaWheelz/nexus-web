# the reader reloads an unchanged document after the first sync

recorded 2026-12-11 at `6ce325a19`, from the position's injection round. owner: its own small pr, after the cold-open fix and before the position's pr 2 ([order](../reader.md)).

## problem

on the android emulator, an open that loads the page reloads the reader's document around the time it lands, though nothing in it changed. the reload rebuilds the text surface, and the rebuild's layout frame comes two to three seconds after the restore lands.

## impact

a full rebuild of the text surface on the phone in the reader's first seconds. it is the trigger of [the first-scroll undo](reader-phone-first-scroll-undone.md): the rebuilt surface's new resize observer raises the layout change that puts a fling back.

## evidence

run, on the android 16 emulator at four times cpu throttle (measured about 3.3), ten opens, each loading the page (`a/runs/emulator-T1-*` under `~/.local/state/nexus-web/reader/position-0-inject/`):
- in 9 of 10 the reload came from `MediaPaneBody.tsx:476`, its changed branch, with `evidenceRevision` going from 0 to 1; the tenth saw no change in 7 s. the trigger comes in two orders. in six the evidence change came after the effect's first acceptance, 0.7 to 1.3 s after landing, and every other input was unchanged. in three (control-02, main-02, main-04) it came 2.2 to 2.3 s before landing, so the reload was the effect's first acceptance, generation null to 1. a fix that only suppresses a change after acceptance misses those three. the evidence change's stack runs from the sync's download into the pane.
- the reload request came 0.7 to 1.3 s after the restore landed in six opens and 0.7 to 0.9 s before it in three. the surface effect re-ran on `units`, then `embeds`, and its layout frame came 2.2 to 3.1 s after landing in all nine.
- old and new units: eight before and after, a new array, none kept by reference, none differing. title, embeds, citations, sections, contents, navigation key, length and ranges were unchanged.

read, not run: `lib/authored/sync.ts:46` starts each new sync with its evidence revision null, and `:197` raises `evidenceChanged` whenever the feed's revision differs, so the first `/authored/changes` pull after a page load always reports a change. the pane's own `evidenceRevision` starts at 0 on each mount (`MediaPaneBody.tsx:437`), so a pane opened inside a running app after the first pull is not expected to reload from this cause. every open in the round was a page load. the desk was not run in this round; the measurement saw the late reload-and-rebuild pair there in 1 of 20 Jp runs and 0 elsewhere.

## resolved when

an open that loads the page, with no evidence change since the document was fetched, makes one request for the reader's document and builds the text surface once, counted on ten opens.
