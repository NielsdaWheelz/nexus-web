# a size step takes over 400 ms on a megabyte chapter

**problem.** rule 8 of [reader-page](../reader-page.md) allows 400 ms to change a step. a step restyles and lays out every mounted unit whole, and an epub chapter is one unit whatever its length (an xhtml file is admitted up to 16 MB). `content-visibility: auto` on the unit skips nothing while any of the unit is on screen. the time grows with the chapter.

**impact.** chapters of about a megabyte and more on a desk and a handset. opening the book, switching rooms and resizing the pane also restyle the mounted chapter.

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

the 2026-12-10 android 16 emulator, webview 133, held all ten 260 kb samples of the size pr's generated chapter under 400 ms with the short sheet open. the cold change was 18→24px after a process restart and warm was the reverse. the later tom sawyer prose fixture gave main reverse steps of 498.5 and 407.3 ms.

**2026-12-10 desk follow-up.** on the same megabyte chapter, the review 2 text-child check took 418–589 ms cold and 442–564 ms warm. the unit check in the same run took 447–558 ms cold and 425–545 ms warm.

| run, book alone at 720px | cold, ms | warm, ms |
| --- | --- | --- |
| one profiled step | 795.2 | — |
| five unprofiled load pairs | 404.0, 543.6, 387.6, 540.0, 547.3 | 389.0, 364.1, 378.3, 641.5, 397.2 |

the cold trace measured 325 ms of layout, 218 ms of style and 216 ms of script on the wall clock. the corresponding thread times were 220, 149 and 104 ms. `syncFeedback` in `lib/documentReader/scrollport.ts` was the parent of a `getPropertyValue` sample stack credited with 422 ms of wall time, including work forced by the CSS read. that function is identical at `10e0423c9` and on the measured tree.

the unprofiled pairs reproduced fast and slow steps on the same build. the fastest and slowest cold samples took 388 and 547 ms as other user units used 2.33 and 4.14 cores. renderer thread task time rose only from 394 to 417 ms. the corresponding layout and style thread times rose from 174 and 121 ms to 187 and 130 ms. warm samples ranged from 364 to 642 ms as host cpu pressure in the sample window rose from 120 to 599 ms. the one-minute load average fell across both comparisons. subsecond contention explains the added wall time in these runs. the chapter still pays for full-unit style and layout.

raw trace, both cdp time domains, per-sample unit cpu counters and the five pairs are in the size review's `green/review-3` evidence.

**2026-12-10 forms review 1, synthetic upper bound for long-word opportunities.** the generated chapter repeats unusually long polysyllables. in its original desk rendering experiment, one same-build pair took 498.3 ms with `text-rendering: geometricPrecision` and 402.4 ms with `text-rendering: auto`. their renderer thread times were 398.4 and 421.0 ms. the separate baseline run peaked at 367.9 ms. the review compared builds in interleaved order on the same 1,000,000-character chapter, with the book alone. the desk chromium port was 720 css px at device pixel ratio 1. android webview 133 on the emulator used a 412 css px port. cold opened the chapter in a fresh process with fonts loaded, and warm reversed the step.

| run | cold wall, ms | warm wall, ms |
| --- | --- | --- |
| desktop baseline | 319.5, 332.5, 312.5, 323.5, 311.6 | 291.9, 295.2, 304.5, 307.8, 313.0 |
| desktop, forms with hyphenation (review 1) | 326.0, 303.6, 310.5, 308.9, 336.6 | 299.9, 287.4, 299.0, 299.9, 295.6 |
| emulator baseline | 483.9, 538.8, 620.5, 586.1, 561.8 | 676.6, 537.1, 574.9, 1226.7, 723.0 |
| emulator, forms with hyphenation (review 1) | 857.2, 801.5, 831.7, 829.9, 756.5 | 1382.2, 1425.2, 2065.0, 1174.6, 1252.3 |

all desk samples held under 400 ms. on the emulator all steps exceeded 400 ms on both builds. the median paired wall differences on the emulator were 243.8 ms cold and 705.6 ms warm. the wider cdp dispatch spans gave median renderer thread differences of 1,072.0 and 916.0 ms. these measurements predate the viewport fix.

the installed candidate also ran three interleaved control and override pairs. temporarily setting `hyphens: manual` left the other form declarations in effect. the ranges below are in ms.

| declaration | forward wall | reverse wall | forward thread | reverse thread |
| --- | --- | --- | --- | --- |
| `hyphens: auto` | 679.9–817.8 | 1223.1–2022.4 | 1371.6–1582.8 | 1419.4–1706.3 |
| `hyphens: manual` | 528.1–630.9 | 528.5–956.6 | 529.5–568.2 | 539.5–663.0 |

the override's recorded thread span was shorter in all three pairs. its fastest wall sample exceeded 400 ms. that review left the rule in place. raw samples, cpu load and pressure, and the paired comparison are in `~/.local/state/nexus-web/reader/page-6-forms/{red,green}/review-1`.

**2026-12-10 forms review 2, ordinary prose before the viewport fix.** these synthetic units used real prose from the local gutenberg transcription of mark twain's *the adventures of tom sawyer*. the larger fixtures repeat the original paragraphs to reach the target length. each step used one unit and five interleaved pairs on the android 16 emulator with webview 133 at 412 css px. the forward step began from a fresh process and the reverse ran in the same process. the sampler accepted two unchanged counter reads 100 ms apart. review found three false plateaus with this test, including main's 12.7 s forward step in the rerun. the table retains the original readings and observation bounds. these ranges are wall milliseconds.

| fixture and build | forward (cold process), first frame | forward settled | reverse, first frame | reverse settled |
| --- | --- | --- | --- | --- |
| 260 kb main | 301.3–363.7 | 653.0–1356.0 | 243.5–498.5 | 516.4–1210.0 |
| 260 kb forms with auto | 348.2–459.5 | 557.1–1281.3 | 337.6–506.7 | 629.5–1177.9 |
| 520 kb main | 502.2–640.7 | 683.7–1477.5 | 529.5–641.4 | 771.6–1389.2 |
| 520 kb forms with auto | 627.7–804.4 | 897.6–1571.1 | 576.9–803.2 | 858.4–1645.7 |
| 1,000 kb main | 890.0–1282.8 | no plateau by 27245–28346 | 2217.0–3214.7 | 2373.9–3924.7 |
| 1,000 kb forms with auto | 1211.8–1483.3 | no plateau by 29953–31451 | 3199.7–4487.4 | 3844.8–4807.8 |
| 1,000 kb main, rerun | 1002.2–1294.0 | 12709.6 (4 with no plateau by 26856–28269) | 2401.9–2936.3 | 2709.5–3457.1 |
| 1,000 kb forms with hyphenation held, rerun | 980.7–1062.3 | 1318.3–1532.4 (2 with no plateau by 28864–29998) | 1011.8–2901.0 | 1285.7–1495.7 (2 with no plateau by 31638–31698) |

on main and on the forms branch, the phone viewport and reader port fed back into each other. a content-sized flex basis let the port's own spacer rock between 60 and 61 px. repeated style passes carried over into reverse steps. the forms changed which states triggered the loop. main fixed it in `583639f65` by giving the port `flex: 1 1 0`. [one geometry write still restyles the text](a-reader-geometry-write-restyles-the-whole-text.md).

the 1,000 kb open starts navigation from a fresh process. its first frame, settled and renderer thread ranges are in ms.

| build | open first frame | open settled | open thread to settled or cutoff |
| --- | --- | --- | --- |
| main | 4650.7–5686.3 | 5069.3–6191.8 | 3155.4–3418.5 |
| forms with auto | 5108.4–5646.4 | 5480.4–6165.6 | 3459.7–3746.5 |
| main, rerun | 4317.9–7357.0 | 4632.3–8288.8 | 3259.8–3687.9 |
| forms with hyphenation held | 5254.7–5409.9 | no plateau by 30512–31152 | 26351.6–27091.9 |

the open rerun reused main's lab and used a fresh forms lab, with different library contents. a main diagnostic open at the larger step also entered the viewport loop. the rerun's forms size steps started at the top while main started farther into the chapter, so their starting positions differed.

per-sample thread, load and pressure, the traces and the paired verdicts are in `~/.local/state/nexus-web/reader/page-6-forms/{red,green}/review-2/`. no physical phone was measured.

**2026-12-10 forms review 3, after the viewport fix.** on the same ordinary prose, all five emulator pairs per direction and all five cold open pairs reached a three-second quiet window and saw no further style or layout in the next three seconds. all size steps started at the same paragraph on both builds. first frames exceeded main's within-direction spread in one megabyte forward step, three reverses and one cold open. the largest paired reverse gap was 624.7 ms against a 209.6 ms spread. the 260 kb forms run also had one reverse at 481.0 ms. sample data and the comparison are in `~/.local/state/nexus-web/reader/page-6-forms/{red,green}/review-3/`.

**2026-12-11 main's highlight gate, emulator.** on the android 16 emulator with webview 133, five interleaved megabyte size-step pairs used `fb49e4117` and the sorted gate. the forward wall medians and ranges were 844 ms (802–952) and 547 ms (521–685). the reverse figures were 803 ms (784–805) and 528 ms (524–575). all twenty samples exceeded 400 ms. each sample's recalc and layout thread time, host load and raw trace are indexed by `~/.local/state/nexus-web/reader/highlight-cost/green/round-9/paired-summary.json`.

five interleaved samples per find state on the emulator used an isolated 4,898-element port restyle with fifty adjacent yellow marks spanning the chapter's text and painting 4,890 text parents. with find closed, the recalc thread median was 418.3 ms on main and 207.7 ms with named paint origins, with 53,880 and 4,892 pseudo styles respectively. with find open, the medians were 425.2 and 280.4 ms, with 53,880 and 14,688 pseudo styles. layout was zero. the measurements are under `~/.local/state/nexus-web/reader/highlight-cost/green/round-8/`.

**owner.** none yet: it needs a design, with reader-position, which owns the port. two shapes are open. blocks inside a unit skip their own layout off screen, by containment with a remembered size, and the port's owner holds the place while the estimates settle. or a long chapter is cut into several units, which changes addresses and what a selection may cross.

**resolved when** five forward steps from a cold process and five reverses on that chapter each take under 400 ms on a desk and on a handset, with the reading line held.
