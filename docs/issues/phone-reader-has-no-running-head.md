# a phone's reader has no running head

read in the source and seen in photographs at 390 css px on 2026-12-10; not observed on a physical handset.

**problem.** on a phone the reader shows no running head: no contents, no section title, no percent, no previous or next section, and for a pdf no page label, page input or zoom state.

**cause.** `588fc79b5` (2026-12-08, the journal's running head) removed `PaneChrome.navigation` and the row of `PaneShell` that drew it. `media/[id]/chrome.tsx` went on passing `navigation: isMobile ? navigation : undefined`, an excess property nothing read, and returns `head: isMobile ? undefined : navigation`. before that, `b1fe0ebc5` had put the phone's head in the pane's controls surface, which retreats with the header.

**what was tried.** the reader page's size row mounted the reader's own head on phones (`10e0423c9`) and cut it on review. `.head` sits outside the scroller and was padded by `--mobile-pane-content-offset`, which the mobile viewport computes from the header's frame whether or not the header is shown. the column then never passes under the retreating header: with the chrome hidden a header-high strip of empty paper stays above the head, and a text with sections behaves differently from one without.

**impact.** on a phone a book's sections are reached only by scrolling, and a pdf's page cannot be entered. the reader page's row 9 (the folio) has nowhere to draw on a phone.

**resolved when.** the phone draws the head as a top surface registered with the mobile viewport, so it retreats and returns with the pane header; a designer signs its photographs; and a journey on the handset steps a section and enters a pdf page with the chrome shown and hidden, with the column passing under the retreated chrome as it does today. no owner yet.
