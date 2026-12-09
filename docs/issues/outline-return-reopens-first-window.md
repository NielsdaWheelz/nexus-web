# back to a long outline reopens its first 48 rows

priority: deferred navigation inconvenience: show more items again. prioritize if long outlines make it recurrent; the 48-row capacity limit itself remains intentional.

problem: an outline that showed more than one window (60 rows typed in place, or
`show more items`) is rebuilt on back with a fresh controller whose root request
reads the first 48 rows (`useLocalOutlineRoot`'s default request,
`apps/web/src/components/notes/LocalOutline.tsx`). the pane's return memento
places its eye-line anchor correctly, but when the remembered position sat near or
past row 48 the shorter content clamps the scroll, or the anchor row is not shown
at all and the raw scroll offset stands in.

impact: back from a note opened low on a long page lands the page short of where
it was. rows past the first window must be shown again by hand. session fold
state and occurrence anchors survive return; this record concerns only the
window's extent.

evidence: run `20261102-120747-44125980ad46` (case `outline-zoom-08-return`):
before leaving, rows 1–60 shown and row 40 at 120px; after back, rows 1–48 and
`show more items`, row 40 at 149px with the scroll at its maximum. the case now
holds row 40 low in the port, where 48 rows suffice.

proposed fix: retain the root request's window (cursor or anchor) with the visit,
beside the pending input the visit already retains, so the remounted outline
reopens the window it showed.

resolved when: a lab case scrolls a 60-row page to row 55, opens its bullet, goes
back and sees row 55 at its former offset.

## journal observation, 2026-12-09

firefox on leaf runtime `b392f14c6` followed a kept note from the november 24
journal visit, then returned to the same day with a different outline window.
before leaving, `scrollTop` was 1,442 and the note's open row was visible.
after back, `scrollTop` was 2,466 and the window began at numbered line 24,
with an earlier-writing gap in place of the kept note. the trace lacks the
saved eye-line identity and its requested range. the relationship to the
long-page bug remains unconfirmed. compare the same eye-line identity and
offset on both sides of back before attributing the displacement.

evidence is in `final-b392-1-web/playwright-firefox` under the macbook leaf
evidence directory. the `folds: the journal and page share an edge` trace sha256
is `830dddb899f0ef65b299bcf69f54a3b9111a3a11d259186276ed1e30d06c7768`.
the focused replay `journal-fold-replay-1-web` passed both fold returns on
the same runtime. both restored the same first visible row at 56 px. its
attachments record the row identities and the window before either attempt
paged to the kept note.
