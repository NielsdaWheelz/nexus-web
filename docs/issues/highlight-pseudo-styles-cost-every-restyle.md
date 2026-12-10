# reader restyles resolve highlight pseudo styles for unmarked prose

the reader’s eleven `::highlight()` names incur style resolution across the text subtree even when the book has no marks. a size step or the first render of a large single-unit document can pay this cost in a full restyle.

on main `da2e4a4b3`, the android 16 emulator’s webview 133 styled 4,898 elements and resolved 53,880 pseudo styles per full update of the megabyte prose fixture. disabling just the highlight selectors in an on/off/off/on capture left two pseudo styles per update and reduced median renderer thread time from 491–505 ms to 143–148 ms, about 71% per pass. the samples came from the viewport loop while it still existed. evidence is in `~/.local/state/nexus-web/reader/viewport-loop/red/highlight-{0,1,2,3}.trace.json` and `highlight-trace-summary.jsonl` beside them.

resolved when a full restyle of the same megabyte fixture with no marks resolves at most five pseudo styles, and before-and-after screenshots show the same marks, find results and source inspection.
