# a focus scroll after landing is put back

recorded 2026-12-11 at `6ce325a19`, from the position's measurement and injection round. moved out of [the first-scroll record](reader-phone-first-scroll-undone.md). owner: the position's pr 2.

## problem

after a restore lands and before any input, tabbing to a link off screen scrolls the port to it, and the next layout change puts the restore's target back. `navigator.ts:218` keeps the restore's target after it lands, with no time limit, and `:269` re-applies it at any layout change. a tab does not call `runtime.input`, so nothing retires it. [rule 11](../reader-position.md) now forbids it.

## impact

a keyboard reader who tabs into the text right after opening loses the link they focused.

## evidence

- the measurement (`~/.local/state/nexus-web/reader/position-0-measure/`, desk O): tab moved the port to 1,046 and a layout re-application took it back to the restore's place 22 ms later unthrottled and 83 ms later at four times throttle, one run per lab, 2 of 2.
- the injection round (`~/.local/state/nexus-web/reader/position-0-inject/`, `a/runs/desk-T5-*`), desk chromium unthrottled: the base put the port back in 5 of 5, 22 to 24 ms after the focus scroll, by a re-application after a column-only resize. injection B (once the restore has landed, a port moved by any means drops the kept target) kept the port at the link in 5 of 5; a later type step moved it 66 px. with no movement, a type step held the place on both builds, 5 of 5 each.

no journey moves the port by focus, so this record is its only proof.

## resolved when

after a restore lands and before any input, tab to a link off screen: it stays in view for two seconds, five of five, and again after a type step.
