# a cold reader open paints the wrong place

on a cold book open at phone width, the reader can paint a different chapter
from the saved place. a range inside the skipped saved unit can report a
rectangle on the reading line, so a geometric assertion alone can pass while
the reader shows the wrong place.

on main at `7869a49427e3452821bad6298c6db6cbae22acd9`, desk chromium at 390 × 844
with a coarse pointer opened the eight-chapter reader lab epub at the saved
cursor for chapter 6, paragraph 37. the port received one scroll write to
42,050.39 px before the first column frame. its settled offset was 42,050 px.
the 76 px reading line fell in a gap in chapter 7. paragraph 10 was the first
paragraph below it. the saved glyph's range reported a top of 76.39 px. its
unit was outside the paint window and the glyph failed hit-testing. both literata
faces were already loaded, and the column recorded no layout shift. main at
`583639f6580254bd97b1d02caba2c433d5d3b68b` reproduced the same gap and settled
offset after three seconds without layout. the replay is
`~/.local/state/nexus-web/reader/running-head/red/paired/j07-chromium-paired.json`.

to reproduce, open a separate reader to load literata roman and italic, save
the start of chapter 6, paragraph 37 through the book's reader-state endpoint,
then open that book for the first time in the warmed workspace. hit-test the
reading line and the reported saved glyph. the photograph and measurements
are `j07-warm-painted-book-390-chromium.png` and `j07-chromium-painted.json`
under `~/.local/state/nexus-web/reader/running-head/red/qualification/`.

a cold open at phone width resumed one chapter late in this measurement.
its scope is unknown. the emulator, desk width, a second book and a bisect
remain untried for this defect. (2026-12-11: the emulator, desk 1440 and a second
book were tried below; a bisect and a depth sweep remain.)

## the position's measurement, 2026-12-11

on `6ce325a19`, unthrottled, a second book (46-paragraph chapters) saved at chapter
7, paragraph 40, about 85% into its chapter, opened cold: it painted chapter 8,
paragraph 10 on the android 16 emulator, 8.12 on desk chromium 156 at 390 × 844 and
8.7 at 1440 × 900. that is 27 of 27 valid probes: 10 of 10, 10 of 10 and 7 of 7. the
other three 1440 runs hit-tested a second reader pane left from earlier runs. the
evidence is `~/.local/state/nexus-web/reader/position-0-measure/` (`a/runs/emulator-deep-*`,
`desk-deep390-*`, `desk-deep1440-*`; `sha256sums` at its root). the error is 16
paragraphs on the emulator, 18 at desk 390 and 13 at desk 1440.

each open made one restore write per pane, and nothing else wrote. one scroll
anchoring shift followed the write when the running head's inset went from 60 to
112 px: −57 px on the emulator, −163 px at desk 390. it is small and is not the
cause; the paragraph error has no movement to show it. the target's stale
rect sat on the reading line (+0 to +1 px) with `checkVisibility` false on the
emulator and at desk 390; the 1440 probe did not record either. on the emulator and
at desk 390 both literata faces arrived after the restore's write (desk 390: 137 to 251
ms after it); at desk 1440 they had loaded before the deep pane's write in the seven
valid runs and it still failed, so a late face is not needed. all ten 1440 runs had a
second pane; the base has not been run at 1440 with one pane.

the target unit collapses from its rendered height to its estimate. rendered (chapter
8 standing in): 18,063 px on the emulator, 19,332 at desk 390, 19,424 at desk 1440;
the estimate is 11,529 px on the emulator and at desk 390 and 13,664 at desk 1440.
the emulator's scroll height rise at realize gives chapter 7 about 18,117 px.

**the layer.** the text surface's placement path realises the target unit
(`TextSurface.tsx:198`, content-visibility set visible at `geometry.ts:257`),
measures arrival while it is forced visible, and releases it in its `finally`
(`TextSurface.tsx:227`, `geometry.ts:261`) with no check afterwards; arrival was
already accepted. the anchor path (`TextSurface.tsx:209-221`) gives the browser a
frame at the realised size and checks after the release. at its estimate the
collapsed unit lies wholly above the viewport, the browser skips it, and the next
chapter slides under the reading line. a later reflow re-realises the unit, finds it
`Unchanged` and releases it again.

**inferred, not probed.** `contain-intrinsic-block-size: auto`
(`documentReader.module.css:196`) should have remembered the rendered size. the
release runs in a `requestAnimationFrame` continuation (`scrollport.ts:308-311`),
before that update's layout, resize-observer step and paint, so the unit was likely
never laid out or painted at its realised size; the anchor path waits one more
frame, which is likely why it is not exposed. one probe of the unit's box before the
release and a frame after it settles this. the condition it implies: the target's
offset inside its unit exceeds the unit's estimated height, roughly 60-70% into a
chapter at these ratios of rendered to estimated height (1.42-1.68). the measurement's
other fixture, a target at 6.200 in a 400-paragraph unit, sits below that and never
failed. a depth sweep and a bisect remain untried.

this is fixed in its own small pull request before the position's pr 2 begins, so
pr 2's journeys land on painted text.

resolved when a cold open paints the saved paragraph on the reading line,
proved by hit-testing a painted glyph, with a target past its unit's estimated
height: the second book at 7.40, ten cold opens each on the emulator, desk 390 and
desk 1440 with one reader pane, ten of ten each. the first reproduction's 6.37 is a
second case; whether it lies past its unit's estimate is not known.
