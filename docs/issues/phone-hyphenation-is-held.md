# phone-class hyphenation is held

**problem.** the hyphenation declaration adds full-unit work. on the synthetic long-word fixture its cost grew faster than the text. on ordinary prose it crossed rule 8's 400 ms limit where the paired baseline stayed within it.

**impact.** a phone's column rags, as on main since pr 4. the unit text still names its language.

**evidence.** two 260 kb ordinary-prose forward steps took 459.5 and 441.2 ms to the first correct frame with auto, against 301.3 and 304.4 ms on the paired baselines. see [the prose and stress tables](size-step-over-400ms-on-a-megabyte-chapter.md), and `~/.local/state/nexus-web/reader/page-6-forms/green/review-2/forms-prose-auto-comparison.json` for all five pairs. the installed webview break photograph, the full counter reads and the trace results are in the same directory.

the megabyte forward trace with auto recorded 11 further calls to blink's `Document::recalcStyle`, each 606–795 ms on the wall clock. they run under `schedule()`'s animation frame callback calling `measure()` in `mobileShell/viewport.tsx`. the manual override on the same build recorded one long recalculation, inside the size click. the auto trace resumed style 14.1 ms after the two-read plateau was confirmed. renderer thread style time through the measured plateau was 1206.9 ms with auto and 648.7 ms with manual. the raw traces and `trace-recalc-source.json` record the phase and callback.

**resolved when** on ordinary prose at 260 kb and 520 kb on the emulator, a build with `hyphens: auto` holds 400 ms on every forward and reverse sample, both first frame and settled, and its measured megabyte cost is stated.
