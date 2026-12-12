# target retirement cases the kept-target fix never ran

recorded 2026-12-12 on the kept-target branch, from its review. owner: the position's pr 2.

## problem

the kept-target fix keeps a landed claim's target with the port's offset where the positioner left it, and drops it at the next layout change that finds the port elsewhere (`position.ts:329-333`). the runs that proved it (`~/.local/state/nexus-web/reader/kept-target/`) leave these cases open.

- accepted by design: a port that leaves and returns within 1 px before the next layout change keeps its target. the check is lazy, so it cannot see the trip.
- not run: a press on an overlay scrollbar.
- not run: the browser's own find.
- not run: the pdf reader. its offset read (`portTop`, `pdf/PdfSurface.tsx:653`) was checked by inspection and type checking only.
- not run on the emulator: a late image anchored after landing. desk ran it, and it was identical on both builds: a scroll with no script write after the restore's (the browser's anchoring, by the journey's design) moved the port 516 px. it distinguishes nothing.
- not run: a shrink of the content that makes the browser clamp the offset.
- not run: zoom rounding of the offset.
- not run: a pane reorder. the canvas sends a reader port to a layout re-application after the dom move instead of restoring its offset (`components/workspace/WorkspacePaneCanvas.tsx:114`). if the move resets the port's offset, every reorder retires a target left away from offset 0, an end edge or a clamped landing included. whether the move resets it is unverified.
- not run: a chrome change after a landing at an edge. on phones the mobile shell sets the port's top padding from the header and the controls (`lib/mobileShell/viewport.tsx:145-146, 185`; `documentReader.module.css:87`); the player changes only the bottom inset, which sizes a trailing block (`viewport.tsx:186`; `documentReader.module.css:633`). on desk the padding stays 0 (`app/globals.css:143`). whether the browser's scroll anchoring then moves a port standing at offset 0 or at its maximum is unmeasured.
- not run: pdf.js's own scroll writes outside a scale change.
- by reading: when a re-application of the target fails at the positioner's write cap (twelve attempts, `text/TextSurface.tsx:231`), the recorded offset is not refreshed (`position.ts:255-258` requires an arrival), although the positioner moved the port. the next layout change then retires the target though only the positioner moved it.

## impact

a wrong retirement re-applies the measured placement, so the passage stays on the line. what is lost is a clamped landing's owed distance, the edge, an anchor's exact character, or a talk's time.

## evidence

which run journeys could tell a too-eager retirement from a right one, inferred from how each step moved the paragraph in the runs, not from a run of a wrong build:
- the plain landing then a step cannot: its target, c6p200 at offset 0 (within half a pixel on the emulator), equals the measured placement on both devices.
- the clamped landing can: at the first step c8p45 moved from -335 to -395 on desk and from -285.6 to -371.6 on the emulator while the port reached its maximum.
- the open at the start can: c1p1 moved from 108 to 112 below the line with the port at 0 and no write on both builds.
- a jump to the end (the end key) can: c8p46 moved from -42 to -87 on desk and from -1.8 to -45.7 on the emulator while the port reached its maximum.

## resolved when

each case is run on desk and on the emulator beside main and either passes or has its own fix or record.
