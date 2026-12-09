# two panes on one work: the last to save wins

recorded 2026-12-09 at `c48802be1`, from the second review of [the position](../reader-position.md). read in the code, not run.

## problem

a device's saved place is one row per work, blind to panes (`deviceProgress.ts:99`). a save is fenced by the canonical baseline revision, which a local save does not advance (`deviceProgress.ts:187-195`). two pinned panes on one work both hold that baseline, so the second pane's save replaces the first's pending place, and the drain sends whichever is left (`deviceProgress.ts:269-273`). neither pane is offered a handoff. afaict the pane with the old baseline gets a late, stale handoff naming its own device's place once the drain has advanced it.

## impact

with one work open in two panes, the saved place follows whichever pane moved last. nothing says so. the position contract leaves this alone: it is not two devices, and it does not hand off as two devices do.

## resolved when

two panes on one work, both moved before one drain: either one pane is the place's writer, or the second save is refused and offered the first's place.
