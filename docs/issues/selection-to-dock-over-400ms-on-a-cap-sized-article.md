# a selection in a cap-sized article takes over 400 ms to reach its dock on a handset

**problem.** rule 11 of [reader-coordinates](../reader-coordinates.md) allows 400 ms from the end of a selection to a usable dock. in a web article at the capture cap (2,095,294 bytes of html, one reader unit of 2,091,023 canonical characters) the android emulator takes far longer. the time is in `resolveDomRangeOffsets` (`apps/web/src/lib/canonicalText/domTextRanges.ts`): it asks every text node of the unit whether the range meets it, then scans the provenance of every canonical codepoint. the cost is linear in the unit, whatever the length of the selection.

**impact.** selection latency grows with the size of the reader unit. handset timing is measured so far on an emulator.

**evidence.** 2026-12-09, android 16 emulator, webview 133, cold runs. on main at `dd9f891d6`: 989, 1,067 and 1,010 ms. after coordinates pr 2 (the quote rule in wasm): 631 to 825 ms, median 724, over five runs. profile of one 801 ms run: 434 ms in the selection geometry (`text/geometry.ts`, `selection`), of which 379 ms in `resolveDomRangeOffsets`. find on the same document took 210 to 272 ms.

after the passage legend merged, five cold runs at `821835309` took 885–1,157 ms, median 920 ms. the quote branch took 686–1,227 ms, median 815 ms. five warm runs took 721–1,023 ms, median 735 ms, on main and 618–718 ms, median 655 ms, on the quote branch. the clock starts on pointer release and stops at the first visible, enabled passage action in the legend.

**owner.** coordinates pr 5, which replaces the typescript walkers with the rule's runs: source to canonical becomes a lookup of the run holding the point.

**resolved when** five cold and five warm selections in that article reach a usable dock within 400 ms on a physical handset, and the measurement is repeated on the largest stored chapter once the restored corpus names it.
