# phone-class hyphenation is held

**problem.** on ordinary prose, automatic hyphenation crossed rule 8's 400 ms limit where its paired main build stayed within it. the measurements predate the viewport loop fix in `583639f65`.

**impact.** a phone's column rags, as on main since pr 4. the unit text still names its language.

**evidence.** two 260 kb ordinary-prose forward steps took 459.5 and 441.2 ms to the first correct frame with auto, against 301.3 and 304.4 ms on the paired baselines. see [the prose and stress tables](size-step-over-400ms-on-a-megabyte-chapter.md), and `~/.local/state/nexus-web/reader/page-6-forms/green/review-2/forms-prose-auto-comparison.json` for all five pairs. the installed webview break photograph, the full counter reads and the trace results are in the same directory.

the two megabyte traces in that directory start at different paragraphs. the review traced the repeated style passes to the viewport loop, which also ran on main. see [the geometry record](a-reader-geometry-write-restyles-the-whole-text.md) for the cost of an individual pass.

**owner.** whoever restores hyphenation remeasures it on main with the viewport fix.

**resolved when** on ordinary prose at 260 kb and 520 kb on the emulator, no sample of a build with `hyphens: auto`, first frame or settled, crosses 400 ms where its paired main sample does not, its median paired difference lies within main's spread, and its megabyte cost is stated.
