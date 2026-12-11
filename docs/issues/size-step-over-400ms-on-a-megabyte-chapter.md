# a size step takes over 400 ms on a megabyte chapter

**problem.** rule 8 of [reader-page](../reader-page.md) allows 400 ms to change a step. a step restyles and lays out every mounted unit whole, and an epub chapter is one unit whatever its length (an xhtml file is admitted up to 16 MB). `content-visibility: auto` on the unit skips nothing while any of the unit is on screen. the time grows with the chapter.

**impact.** chapters of about a megabyte and more on a desk. everything that restyles the column pays the same: a room switch, a pane resize, the open itself.

**evidence.** 2026-12-09, desk chromium, generated single-chapter epubs. the restored corpus was unavailable. the two megabyte runs use the same 1,184,402 characters and 2,203 paragraphs in one unit, with a saved 720px reader width. restored panes add a mounted journal and note. the old slider needs its settings pane in both cases.

cold is the first 21→28px change after opening the book with its face loaded. warm is the reverse in the same session. both timings end at a frame with the new size and the same paragraph on the reading line.

| control | chapter characters | panes | cold, ms | warm, ms |
| --- | ---: | --- | --- | --- |
| size step | 130,000 | book alone | 99, 88, 88, 87, 96 | 104, 85, 98, 100, 108 |
| size step | 130,000 | restored panes | 120, 121, 111, 112, 123 | 111, 122, 118, 124, 124 |
| size step | 260,000 | book alone | 128, 123, 133, 125, 119 | 138, 146, 126, 136, 125 |
| size step | 260,000 | restored panes | 174, 221, 244, 174, 204 | 159, 187, 246, 158, 154 |
| size step | 520,000 | book alone | 202, 184, 181, 179, 183 | 185, 192, 193, 193, 191 |
| size step | 520,000 | restored panes | 213, 206, 207, 209, 212 | 207, 203, 202, 198, 206 |
| old slider | 1,184,402 | book alone | 391, 356, 357, 383, 361 | 369, 355, 365, 403, 356 |
| old slider | 1,184,402 | restored panes | 459, 438, 437, 478, 428 | 464, 497, 396, 529, 392 |
| size step | 1,184,402 | book alone | 389, 394, 393, 389, 379 | 353, 354, 356, 358, 355 |
| size step | 1,184,402 | restored panes | 386, 407, 393, 406, 407 | 381, 378, 385, 377, 380 |
| size step, installed emulator | 260,000 | book alone | 313, 165, 146, 163, 156 | 244, 131, 131, 158, 148 |

all twenty 260 kb desk samples held under 400 ms. on the megabyte chapter with restored panes, the step was faster than the slider on all five cold samples and all five warm samples. with the book alone, the cold medians were 389 and 361 ms respectively. two step samples exceeded the old cold maximum of 391.2 ms by at most 3 ms. all five warm step samples were within or below the slider's warm range.

the earlier diagnostic measured about 175 ms of layout and 125 ms of style recalculation on the whole chapter. the final change keeps the existing position owner, skips forcing an already painted unit visible for a saved placement and focuses the segment before applying the step.

the 2026-12-10 android 16 emulator, webview 133, held all ten 260 kb samples under 400 ms with the short sheet open. the cold change was 18→24px after a process restart, warm was the reverse.

**2026-12-10 desk follow-up.** on the same megabyte chapter, the review 2 text-child check took 418–589 ms cold and 442–564 ms warm. the unit check in the same run took 447–558 ms cold and 425–545 ms warm.

| run, book alone at 720px | cold, ms | warm, ms |
| --- | --- | --- |
| one profiled step | 795.2 | — |
| five unprofiled load pairs | 404.0, 543.6, 387.6, 540.0, 547.3 | 389.0, 364.1, 378.3, 641.5, 397.2 |

the cold trace measured 325 ms of layout, 218 ms of style and 216 ms of script on the wall clock. the corresponding thread times were 220, 149 and 104 ms. `syncFeedback` in `lib/documentReader/scrollport.ts` was the parent of a `getPropertyValue` sample stack credited with 422 ms of wall time, including work forced by the CSS read. that function is identical at `10e0423c9` and on the measured tree.

the unprofiled pairs reproduced fast and slow steps on the same build. the fastest and slowest cold samples took 388 and 547 ms as other user units used 2.33 and 4.14 cores. renderer thread task time rose only from 394 to 417 ms. the corresponding layout and style thread times rose from 174 and 121 ms to 187 and 130 ms. warm samples ranged from 364 to 642 ms as host cpu pressure in the sample window rose from 120 to 599 ms. the one-minute load average fell across both comparisons. subsecond contention explains the added wall time in these runs. the chapter still pays for full-unit style and layout.

raw trace, both cdp time domains, per-sample unit cpu counters and the five pairs are in the size review's `green/review-3` evidence.

on the android 16 emulator with webview 133, five interleaved megabyte size-step pairs used `fb49e4117` and the sorted gate. the forward wall medians and ranges were 844 ms (802–952) and 547 ms (521–685). the reverse figures were 803 ms (784–805) and 528 ms (524–575). all twenty samples exceeded 400 ms. each sample's recalc and layout thread time, host load and raw trace are indexed by `~/.local/state/nexus-web/reader/highlight-cost/green/round-9/paired-summary.json`.

five interleaved samples per find state on the emulator used an isolated 4,898-element port restyle with fifty adjacent yellow marks spanning the chapter's text and painting 4,890 text parents. with find closed, the recalc thread median was 418.3 ms on main and 207.7 ms with named paint origins, with 53,880 and 4,892 pseudo styles respectively. with find open, the medians were 425.2 and 280.4 ms, with 53,880 and 14,688 pseudo styles. layout was zero. the measurements are under `~/.local/state/nexus-web/reader/highlight-cost/green/round-8/`.

**owner.** none yet: it needs a design, with reader-position, which owns the port. two shapes are open. blocks inside a unit skip their own layout off screen, by containment with a remembered size, and the port's owner holds the place while the estimates settle. or a long chapter is cut into several units, which changes addresses and what a selection may cross.

**resolved when** five cold and five warm steps on that chapter each take under 400 ms on a desk and on a handset, with the reading line held.
