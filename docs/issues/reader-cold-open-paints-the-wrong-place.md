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
remain untried for this defect.

resolved when a cold open paints the saved paragraph on the reading line,
proved by hit-testing a painted glyph.
