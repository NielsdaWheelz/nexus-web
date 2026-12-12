# a reader reload outlasts 400 ms on the desk

recorded 2026-12-11 at `6ce325a19`, from the position's measurement. [rule 14](../reader-position.md) asks 400 ms from open, reload, pane switch or a resolved link press to the settled place, usable.

## problem

on desk chromium 156 at 390 × 844, unthrottled, reloading a reader at a saved place took a median 1,158 ms warm (1,124-1,272, five runs) and 1,481 ms cold (1,351-1,533, five runs, a new context with the http cache cleared), from the new document's `performance.timeOrigin` to the last movement of the port. the port itself appeared 743-840 ms (warm) and 879-1,078 ms (cold) into that. from the port to landing took 381 ms warm and 453 ms cold, with a target in a 400-paragraph unit; a target in a 46-paragraph unit landed 98-140 ms from the port at the same width.

## what was not measured

only reload and cold launch were timed. an open inside the running app, a pane switch and a resolved link press were not. the clock stopped at the last port movement, not at "usable", and nothing timed when the reader first answered a gesture. the runs were traced (style and timeline categories on) on a local lab with host load average about 7 to 8 and cpu pressure 5 to 17%, so the figures are indicative. the emulator's figures (4,556 ms cold, 2,423 ms warm) and every figure at four times throttle do not test rule 14: the emulator is not a handset and rule 14 sets no throttle.

evidence: `~/.local/state/nexus-web/reader/position-0-measure/a/runs/desk-C-cold-*`, `desk-C-warm-*`, and `a/analysis/summary.json`; `sha256sums` at the evidence root. the nearest older record is [a cap-sized article takes seconds to open](cap-sized-article-takes-seconds-to-open.md), one large article against the same rule.

## resolved when

an untraced desk reload, an in-app open and a pane switch, each timed from the press or the new document's origin to the first frame of the settled place that answers a gesture, are under 400 ms in every sample, five cold and five warm; the same on a handset. or the owner amends rule 14.
