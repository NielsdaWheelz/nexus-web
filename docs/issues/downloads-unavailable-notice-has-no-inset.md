# the downloads pane's unavailable notice has no inset

problem: when downloads are unavailable, `DownloadsPaneBody` returns a bare
`Fact` (`apps/web/src/app/(authenticated)/downloads/DownloadsPaneBody.tsx:38`).
the line starts at the pane's left edge, 32 px left of the header's title and
flush against whatever stands beside the pane.

impact: cosmetic. on the desk the neighbour is often a spine, so the sentence
touches its divider. the defect predates the desk: the file is unchanged since
`a1940a88d`.

evidence: the desk's lab screenshot of 2026-12-10 (`spine-focus.png`, a 1440
window, downloads shown with `Desk Alder` shelved to its left): the notice
begins at x 268, the header's title at x 300.

resolved when the notice sits on the pane body's usual inset, as the other
panes' empty states do.
