# journal pane reports an error across navigation

in a fresh signed firefox profile, open a dated journal, write a note, reopen
it, link it from another date, and navigate between the two dates. on
`106592a5f` this sequence logged `pane failed: Error` from
`PaneRouteErrorBoundary` in mac run `20261129-213737-f4ce69b2edb9`. the
candidate at `eb96b8860` plus the clipboard deletion also logged two error
events during navigation. the departing document's error arguments were
unavailable. the pasted occurrence and annotation both survived reload.

capture the original error and affected pane before navigation tears down its
document. identify whether the failure affects an active pane or only a
departing one. resolve when the same writes and navigation preserve both the
saved data and a usable pane without a boundary failure.
