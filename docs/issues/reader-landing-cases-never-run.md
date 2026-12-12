# landing cases the cold-open fix never ran

## problem

the cold-open fix writes a unit's measured height as the fallback of inline `contain-intrinsic-block-size` at its release (`text/geometry.ts`). the runs that proved it leave these cases open.

- the anchor path's extra wait (`text/TextSurface.tsx:237-249`) gives the browser a frame at the realised size, releases the unit, waits another frame and re-checks arrival before answering. it may now be deletable. it was kept out of the fix on purpose.
- the case that would exercise that re-check was never run: a target near the top of its unit, below a long never-rendered neighbour, where the neighbour or a late image moves the target after the answer.
- the fallback is in px. for a unit released and never rendered, as after a cancelled open, it does not scale on a later type or width step, where the stylesheet's estimate (`var(--unit-lines) * var(--reader-line)`) did.
- by reading, not by a run: a placement into a pane that is `display: none`, a shelved workspace slot, finds no scrollport and answers unavailable. its release writes `auto 0px` on a unit that has never rendered, which would then stand at 0, not at its estimate, until it is next measured.
- depth was swept only in the injection round, on the older main, at desktop 390. there the first reproduction's place, 6.37, opened the first reproduction's way, landed 5 of 5 on every arm, main's base included, so it no longer reproduces and tells no build from another. at 7.32 and 7.44 main landed 8.4 and 8.16, 0 of 3 each, and every arm 3 of 3. on the merged tree the cold opens proved are 7.40, on desktop at 390 and at 1440, on the emulator and on the emulator at four times cpu throttle, and the megabyte book on the emulator. no other depth has run on the merged tree, on the emulator or at 1440. the shallow place 6.200 is a reflow place in the fourth journey, and main lands it, so it proves nothing about the fix. a bisect for the commit that introduced the defect was never made and is moot now that the cause is known.

## impact

each case could land a cold or re-applied open on the wrong paragraph, or leave the anchor path carrying a wait nothing needs. none is known to fail.

## evidence

in the 510 runs of the injection round (`~/.local/state/nexus-web/reader/cold-open-inject-2/a/runs/`), 60 placements took the anchor path and none re-realised its unit, so none reached the re-check. the px fallback after a cancelled open and the hidden pane are known by reading only; no run covers either. no caller was found that issues a command into a hidden pane: the reflow schedule skips a pane without a scrollport (`scrollport.ts:178-180`). if a run shows the hidden pane paints wrong, the discriminator is whether the element has a box, not `checkVisibility`.

## resolved when

each case is run on desktop and the emulator and either passes or has its own fix. the anchor path's extra wait is deleted if no run needs it.
