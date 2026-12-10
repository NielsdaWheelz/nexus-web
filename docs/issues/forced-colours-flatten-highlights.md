# forced colours flatten every highlight

**problem.** in forced-colours mode nothing the page declares on a `::highlight()` tells one highlight from another. chromium fills every custom highlight with the system's `Highlight`, whatever is declared, and paints no text decoration on it. firefox paints a highlight only where it is declared in system colours, and no decoration either.

**impact.** in forced colours alone. in chromium a mark, a find hit and the current hit look the same. in firefox the two find highlights look the same and marks are not painted. nothing regressed: the mode behaved so before the palette. pencil is withheld in forced colours, so it adds no slab.

**evidence.** 2026-12-09, chromium and firefox 157 under playwright's `forcedColors: "active"`: a page with one mark, one `nexus-find-all` range underlined 3px and one `nexus-find-active` range with an underline and an overline. chromium painted three identical fills and no line. firefox painted the two find ranges alike and left the mark bare. in chromium only `forced-color-adjust: none` on the text itself lifted the fill, which would also take the reader's text out of the colours the user forced.

**resolved when** the current hit is told from another hit, and a mark from both, by something forced colours leaves standing, in chromium's and firefox's forced-colours emulation.
