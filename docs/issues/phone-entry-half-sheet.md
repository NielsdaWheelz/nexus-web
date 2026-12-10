# a tap on a mark covers the phone's page to show one entry

status: deferred by the owner, 2026-12-10, while ruling on [the apparatus](../apparatus.md).

on a phone a tap on a footnote number, on another reader's highlight or on a
librarian's pencil opens the connections pane full screen at its entry. the page
and the tapped words are covered; back is one more gesture per entry.

the apparatus prototype (artifact MkXEhU5ovA5NJFQcLfaWXJ, board `phone`) drew a
half-height sheet holding that one entry, with the page visible above. the owner
chose full screen for pencil, to match the footnote ruling of 2026-12-09.

if reopened: one presentation for every tap on a mark, footnotes included, or two
taps on one page behave differently. `MobileSheet` exists (`Companion.tsx:608-642`)
and is used only on a narrow desktop pane; a phone is `FullScreen`
(`companionPresentation.ts:5`, `PaneShell.tsx:135-140`).

resolved when the owner rules for a sheet on phones and it ships for all three
kinds of mark, or closes this as not wanted.
