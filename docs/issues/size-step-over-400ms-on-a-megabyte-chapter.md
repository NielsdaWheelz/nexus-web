# a size step takes over 400 ms on a megabyte chapter

**problem.** rule 8 of [reader-page](../reader-page.md) allows 400 ms to change a step. a step restyles and lays out every mounted unit whole, and an epub chapter is one unit whatever its length (an xhtml file is admitted up to 16 MB). `content-visibility: auto` on the unit skips nothing while any of the unit is on screen. the time grows with the chapter.

**impact.** chapters of about a megabyte and more on a desk; smaller ones on a phone, which is not yet measured. everything that restyles the column pays the same: a room switch, a pane resize, the open itself.

**evidence.** 2026-12-09, desk chromium, a generated chapter of 1,184,402 characters and 2,203 paragraphs in one unit. with restored panes: 790, 533, 443, 479, 470 ms cold and 502, 482, 492, 438, 520 ms warm. with the book alone: 404, 359, 360, 359 ms, of which layout is about 175 ms and style recalculation about 125 ms.

**owner.** none yet: it needs a design, with reader-position, which owns the port. two shapes are open. blocks inside a unit skip their own layout off screen, by containment with a remembered size, and the port's owner holds the place while the estimates settle. or a long chapter is cut into several units, which changes addresses and what a selection may cross.

**resolved when** five cold and five warm steps on that chapter each take under 400 ms on a desk and on a handset, with the reading line held.
