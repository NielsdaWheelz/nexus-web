# reader defect-record audit (docs/issues)

scope and method. 896 records in docs/issues. 408 filenames matched the keyword set; i dropped about 110 of those unread as search-backend, chat, postgres, docker, feed, metadata or release-infra (brave-search-*, production-search-*, restored-search-*, docker-*, librarian-* and the like), and added 36 more found by scanning the 488 non-matching names. 324 records were opened and classified; 295 were judged relevant (29 judged OUT and listed for transparency). depth: the first ~2,200 characters for the first 50, 800-1,300 characters for the rest (long records are evidence ledgers; problem, seam and acceptance sit in the opening), so this is not a full read of every byte as asked. about 40 android/lab-harness and release-gate records were classified from the title and first lines only. each record has one primary class; many have a secondary one. the appendix is sorted by class and doubles as the member list.

caveats that matter for the owner's thesis. (1) these are unresolved records; the owner's own rule is "delete resolved ones" (global CLAUDE.md), so the file shows what is open, not what was ever wrong. it is a stock, not a flow. (2) the owner records at a very fine grain: one epub, one hash, one fixture per file. counts overstate defect volume. 48 ingestion records are mostly 48 books, not 48 bugs. (3) many records are `status: open` for lack of independent proof, not for user-visible failure ("source-unproved, whole proposal unapplied"). (4) dates in the records run 2026-09-12 to 2026-12-09. the reader was rewritten on 2026-10-05 (reader-pr2-over-line-budget.md; oversized-pane-bodies-have-no-obvious-split.md: MediaPaneBody went from a 7.1k-line function to ~600 lines over lib/documentReader). the "old architecture" is, in the record, about two months old.

## 1. taxonomy of root-cause classes

counts are over 295 relevant rows (324 read rows minus 29 judged OUT). "core" = excluding QUAL.

| code | class | n | one-line definition |
|---|---|---|---|
| QUAL | test, lab, release-gate and qualification infrastructure | 60 | defect is in proof, not product: emulators, cdp, NOT_RUN journeys, paired apk/web release |
| ING | ingestion fidelity of source structure | 48 | epub/web source -> notes, contents, sections, assets; publisher errors; unprovable ownership |
| STATE | state ownership and lifecycle across components | 38 | two owners of one fact, remount rebuilds, races, focus lost, pane error boundary |
| POS | position, scroll restoration, layout timing | 28 | late restores, clamps, content-visibility, reading line, return mementos |
| PERF | latency, memory and budget limits | 23 | document map, reader read, media detail, 320-448 MiB caps |
| ANC | identity and re-anchoring after reprocessing | 21 | fragment/span/chunk ids change; highlights, cursors, citations, passage bindings |
| SHELF | downloaded/offline reader as a second implementation | 14 | ShelfReader and the android offline store diverge from the hosted reader |
| PRES | presentation, theming, typography | 14 | inks, fonts, leaf, copy |
| DIV | desktop/phone/webview divergence | 13 | classification query, touch targets, keyboard resize, Back, webview quirks |
| PLAY | transcript/podcast playback and resume | 11 | resume, duration, fences, csp (adjacent to reading) |
| DEC | deferred product decision / unbuilt design | 8 | owner deferred, recorded as issue |
| CAN | canonical-text coordinate disagreement (python vs browser) | 6 | libxml text != DOM text, so marks and selections go unavailable |
| AUTH | visibility/contract semantics | 6 | what a citation or passage may reveal or keep |
| A11Y | keyboard, focus, naming | 5 | document-scope shortcuts, focus to body |

members: see appendix (sorted by class). exemplars and sub-structure:

- QUAL (60): 29 android/lab harness (android-uiautomator-dump-*, lab-android-*, android-emulator-netsim-abort), 20 release-* gates, 11 other unproven-on-device or unobservable journeys (inline-pane-list-physical-touch, playback-scrollbar-drag-unverified, offline-installed-release-qualification). the product consequence: a rendered phone journey is expensive, so many reader claims are held at "source review only".
- ING (48): three sub-kinds. (a) extractor classification gaps: epub-norton-paragraph-footnotes-unclassified (1,455 of 1,498 pairs), epub-corpus-confirmed-notes (9,878 pairs, 57 editions), epub-oriental-heritage-note-collections (3,304), gutenberg-inline-footnotes-not-classified, epub-parsoid-note-markers-unclassified, wikisource-note-links-unbound-after-extraction. (b) structure/contents inference: epub-internal-chapter-contents-not-detected (135 Moby-Dick chapters, no headings, no sections), epub-contents-union-overpromotes-source-headings (75 toc entries -> 149 sections), epub-navigation-heading-becomes-book-parent, epub-final-chapter-includes-advertising-tail. (c) source authority unprovable or publisher wrong: epub-appendix-global-note-ownership-unproved, epub-notes-divider-scope-unproved, epub-split-epigraph-ownership-unproved, epub-sir-gawain-repeated-note-destination (31 of 33 hrefs to one note), epub-publisher-note-links-contradict-printed-entries, epub-pillow-original-note-links-disagree. (c) is roughly 16 records and cannot be closed by code.
- STATE (38): "two owners of one fact": annotation-cancel-retains-reference-query (editor clone vs useReferenceInput), reader-section-labels-ignore-proved-ends (server proves ends, client re-derives from last start), nexus-local-highlight-facts-lack-source (local vs server projection), highlight-row-reads-excerpt-twice, fresh-highlight-note-shows-its-attachment-as-a-link (suppression keyed to map seed), reader-citation-renames-the-wire; "remount rebuilds": connections-return-waits-for-remote-anchor, unreadable-media-connections-counts-stay-loading; boundary failures: pane-chrome-publish-loop, pane-body-drops-gestures-before-hydration, media-invalid-id-crashes-the-pane, workspace-restore-fails-on-deleted-media-pane, reader-annotation-verbs-stop-on-an-answered-defect (a 500 raises the pane error boundary).
- POS (28): restore races (reader-phone-first-scroll-undone, restored-arrivals-reapply-on-reload, hosted-passage-return-misses-saved-cursor, pane-return-anchor-searches-the-collection-bar, connections-return-waits-for-remote-anchor); layout timing (index-scroll-extent-uses-guessed-row-heights, authored-inline-image-has-no-reserved-height, connections-late-anchor-shift-not-attributed, pane-resize-clamped-anchor, player-queue-writes-absolute-scroll-offsets); reading-line semantics (reader-end-clamped-jump-retains-previous-section-label, running-head-yields-to-clipped-heading, pdf-page-navigation-rounding, reader-lead-content-can-write-transcript-position, reader-responsive-scroll-drift, pdf-restore-confuses-fixed-and-fit-scale).
- PERF (23): server read path for big books: epub-alter-map-latency (7.7-9.1 s, 15 MB map), epub-alter-reader-latency, epub-full-note-latency (254-707 ms vs 250; firefox note click 7.5 s), media-detail-read-delays-reader-startup (9 s of postgres JIT), reader-document-map-repeats-mounted-evidence (25.7 MB, 40% redundant), reader-alignment-repeated-owner-reads (503 SQL statements for 12 spans), api-reader-search-memory-margin-remains-small (OOM kill while opening complete Montaigne), public-epub-manifest-read-cost, public-share-pdf-open-burst-exceeds-waf-limit.
- ANC (21): web-publication-invalidates-saved-reader-cursors, epub-reprocessing-can-replace-reader-fragment-identity, reindex-invalidates-saved-evidence-targets, highlight-reanchor-needs-unchanged-context, public-highlight-link-after-article-refresh, passage-binding-unicode-version, reader-picker-passage-bindings, oracle-anchor-span-identity, oracle-verse-anchors-cross-content-chunks, pdf-chunk-reveal-geometry-is-only-estimated, source-reveal-loses-pdf-and-time-extents, agents-cannot-cite-pdf-text.
- SHELF (14): the downloaded reader lacks the hosted reader's evidence pane (offline-reader-lacks-source-apparatus-inspection), phone ribbon (downloaded-reader-reserves-phone-map-rail), consumption capture (offline-shelf-reading-is-not-recorded), queue surface (offline-shelf-playback-controls); and its asset/CSP/store paths are separate (downloaded-artwork-blocked-by-csp, offline-store-corruption wipes on malformed json, android-incomplete-reading-copy).
- DIV (13): phone-landscape-exceeds-mobile-layout-cutoff (915 px phone classed desktop), android-webview-fine-pointer-targets (webview reports fine pointer, so 44 px targets never apply), phone-action-sheet-dies-on-late-keyboard-resize (150 ms guess), mobile-page-menus-ignore-back, mobile-browser-back-does-not-restore-workspace-pane, mobile-selection-native-edge-autoscroll, bottom-docks-lifted-above-nexus.
- CAN (6): article-table-text-canonicalization, epub-long-text-whitespace-projection, stored-carriage-returns-unmarkable, source-table-caption-coordinate-drift, epub-svg-presentational-text-counted, passive-mobile-whitespace-copy.

## 2. hot seams

ranked by number of records pointing at them (approximate; records often touch two).

1. epub/web ingestion: epub_ingest.py, epub_structure.py, html_apparatus.py, sanitize_html.py, canonicalize.py. ~52 records (all of ING plus epub-reindex-heading-context, restored-search-assets-unavailable). evidence: epub-corpus-confirmed-notes, epub-internal-chapter-contents-not-detected, epub-contents-union-overpromotes-source-headings, apparatus-source-order-inverts-nested-notes, epub-note-id-name-alias-duplicates-target.
2. identity of anchors across republish and reindex: fragment ids, span/chunk ids, cursor offsets, 64-char context windows. ~25 records (ANC plus reader-epub-source-correspondence-drift, reader-epub-source-only-anchors, epub-retained-inline-text-order-differs-from-source, web-ingest-replaces-authored-heading-anchors). evidence: web-publication-invalidates-saved-reader-cursors, epub-reprocessing-can-replace-reader-fragment-identity, reindex-invalidates-saved-evidence-targets, highlight-reanchor-needs-unchanged-context.
3. server read path and document map (document-map build, /reader, media detail, memory caps). ~23-25 records. evidence: epub-alter-map-latency, reader-document-map-repeats-mounted-evidence, media-detail-read-delays-reader-startup, api-reader-search-memory-margin-remains-small.
4. position restoration across owners: paneReturnMemento.tsx, hostedReader.ts (InspectionView), progress.ts, workspace store arrival delivery, EvidencePane follow. ~16 records. evidence: reader-phone-first-scroll-undone, restored-arrivals-reapply-on-reload, pane-return-anchor-searches-the-collection-bar, connections-return-waits-for-remote-anchor, mobile-reader-return-loses-inspection-target ("restoration precedes the durable reading cursor").
5. connections / evidence pane and annotations store (EvidencePane.tsx, annotations.ts, MediaPaneBody store.bind). ~18 records: connections-*, highlight-row-*, capture-highlights-lack-remote-invalidation, unreadable-media-connections-counts-stay-loading, fresh-highlight-note-shows-its-attachment-as-a-link, scan-status-failure-card-covers-annotation.
6. lib/documentReader geometry.ts / PdfSurface.tsx / reading line. ~14 records: pdf-* (5), reader-end-clamped-jump..., running-head-yields..., reader-lead-content-can-write-transcript-position, article-table-text-canonicalization, passive-mobile-whitespace-copy, reader-responsive-scroll-drift.
7. the shelf (downloaded) reader: ShelfReader.tsx, OfflineStore.kt, offline csp. ~15 records (SHELF plus android-second-reader-admission, offline-pdf-reader-open-failure).
8. android webview and mobile shell: viewport classification (renderEnvironment/provider.tsx), overlay.ts history, ActionMenu/MobileSheet, csp.ts, `--mobile-content-bottom-clearance`. ~18 records (DIV plus bottom-docks, phone-*, podcast-http-audio-blocked-by-csp).
9. selection and annotation composition inside the reader (SelectionDock.tsx, HighlightAnnotation.tsx, NoteEditor.tsx, useAnnotationVerbs.ts, useReferenceInput.ts). ~13 records: annotation-*, reader-passage-field-note-or-question-ambiguous, reader-passage-reference-throws-position-out-of-range, selection-swallows-in-pane-link-clicks, reader-annotation-verbs-stop-on-an-answered-defect.
10. pane host and error boundaries: paneRenderRegistry, paneChrome publish, AuthenticatedWorkspaceErrorBoundary, MediaPaneBody size. ~8 records: pane-chrome-publish-loop, pane-body-drops-gestures-before-hydration, media-invalid-id-crashes-the-pane, workspace-restore-fails-on-deleted-media-pane, oversized-pane-bodies-have-no-obvious-split, writing-panes-have-no-leaf.

## 3. architecture vs domain vs unfinished

method: for each class, would a redesign delete the records, would any design face them, or does the record just describe work not yet done. i am sceptical of all three bins. the record does not cleanly sort.

architecture (a redesign could dissolve):

- CAN + part of ANC (about 25 records). two canonicalizers: python libxml walks produce canonical text and offsets; the browser builds a DOM text cursor and `geometry.ts` refuses any cursor whose emitted text differs ("marks and canonical selection are unavailable throughout this article"). every html5 reparenting quirk (tables, CR, whitespace callbacks, svg text) becomes a per-article outage. likewise passage bindings are computed by python 3.12 (unicode 15), node 22 (unicode 17) and a picker with a different window rule (passage-binding-unicode-version, reader-picker-passage-bindings): one capture, several permanent ids. one canonicalizer executed on both sides, or anchors stored against DOM structure, deletes this class. caveat: the stored-offset contract is also what makes highlights portable and searchable, so the redesign is a migration, not a patch (see epub-long-text-whitespace-projection: "do not silently recanonicalize stored offsets").
- position owners (about 16 POS/STATE records). five independent restorers: return memento, durable cursor, arrival delivery, inspection view, connections `follow`. records show them racing (phone first scroll undone by a late restore; reload re-applying arrivals "over its durable reading position"; remote anchor waits for a map read because remount rebuilds the annotations store). one owner of "where the reader is" with an explicit precedence would dissolve most. caveat: pixel/layout timing (images without reserved height, content-visibility guesses, native clamp, momentum cancellation by `scrollTop +=`) is browser physics and survives any design.
- SHELF (14) and part of DIV: the packaged app bundles `apps/web/src` into the apk, and the downloaded reader is a second host (ShelfReader) over the same `documentReader` primitive, without evidence pane, ribbon, consumption capture or queue. each hosted feature needs a shelf twin or an explicit omission, and fixes ship only with an apk ("the phone's bundled interface keeps the old pane until an apk containing that revision is built"). one host with capability flags would dissolve most of SHELF. caveat: offline-first is a deliberate owner requirement, so the second host is a cost of a goal, not sloppiness.
- STATE (38): the repeated pattern is "owner A and owner B each hold the fact" (editor clone vs reference draft; map seed vs local link id; client section lookup vs server extents; local vs server projection). that is design-level, but each instance is small and independently fixable; i would not call it a reader-wide architectural failure. the pane error boundary raising on any same-system defect (reader-annotation-verbs-stop-on-an-answered-defect, pane-chrome-publish-loop) is one policy decision that multiplies severity.
- PERF, document-map part (about 12): monolithic whole-book map and eager full reads (25.7 MB map; 12 spans cost 503 statements; resource-reader-loads-full-body-before-limit) are a design choice. the owner has since cut payloads 40% and accepted deferral (release-epub-structure.md). a paged/windowed map is the redesign. caveat: memory caps (320-448 MiB api/worker on one host) are a deployment constraint the redesign must also respect.

intrinsic to the domain (any design faces them):

- ING (48). epub in the wild is a pile of publisher conventions; the record's own corpus audit is 57 editions, 9,878 pairs, and finds publisher errors (epub-sir-gawain-repeated-note-destination, epub-duino-elegies-misdirected-return, epub-pillow-original-note-links-disagree) and sources where authority is unprovable. a new reader would hit the same shapes. the architecture-shaped piece is narrow: the owner demands exact proof and a "fresh import" and "retained repair" path for every rule, doubling every acceptance. that is a standards choice.
- ANC re-anchoring after content change: text-quote selectors versus edited text is a known hard problem; "unique exact survives, ambiguous stays unanchored" (highlight-reanchor-needs-unchanged-context) is the standard trade. pdf geometry versus text offsets (pdf-chunk-reveal-geometry-is-only-estimated) too.
- webview and OS quirks in DIV (fine pointer reported on touch, no click after drag-dismiss, handle-drag autoscroll, ime resize timing, iOS zoom under 16px). the owner's own controls ("plain whole-document webview control also failed the owner's finger check", mobile-selection-native-edge-autoscroll) show the platform is at fault. but a hand-rolled 150 ms quiet interval and a 900 px landscape cutoff are design guesses.
- large-book latency: alter's hebrew bible is 15 MB of map. any design pays something; the records measure a weak lab host (macbook rehearsal, relayed storage), so budgets may be pessimistic.

plain unfinished work:

- PRES (14), A11Y (5), DEC (8): a missing bundled serif, literal `Inter`, yellow-only ticks, pale pdf ink, disabled-for-current swatch, the now-removed distraction-free mode that painted nothing, settings that leave the document. none is structural. DEC is deliberate deferral ("deferred by the owner").
- QUAL (60): mostly unrun journeys and flaky emulators. not defects in the reader, though they reflect a cost of the bundled-webview architecture (proof needs a real handset) and the owner's evidence standard. the 29 lab-harness records would exist under any design that ships an android webview.
- PLAY (11) is a separate subsystem that shares the pane; podcast-resume is mostly physical-handset qualification.

verdict on "old and sloppy": not old (two months), not sloppy in process (hashes, run ids, line numbers, acceptance criteria on nearly every record). the defect mass sits in (1) ingestion fidelity, which is domain-hard, and (2) coordination among position/state owners and between the hosted and shelf hosts, which is design debt. the structural debts are real but localised: three of them (canonicalizer duality, position ownership, second host) account for perhaps 70-80 core records of 235, about a third. i see no evidence in the record that the reader surface (`lib/documentReader`) is itself badly structured; reader-pr2-over-line-budget shows it overran its own line budget (4,519 vs 4,200) because "the primitive grew past its plan". a reasonable reading: a young, rigorously documented rewrite whose hardest unsolved parts are data, not components.

## 4. the twenty records a replacement designer should read first

1. article-table-text-canonicalization.md: the python/browser text disagreement made concrete; whole-article outage of marks and selection.
2. epub-long-text-whitespace-projection.md: libxml callback boundaries leak into the coordinate contract; shows why stored offsets cannot be recanonicalized.
3. stored-carriage-returns-unmarkable.md: third instance of the same class; fixed for new ingests only, stored rows unexamined.
4. web-publication-invalidates-saved-reader-cursors.md: refresh replaces fragment ids with no remap; the identity model's central gap.
5. epub-reprocessing-can-replace-reader-fragment-identity.md: same gap for epub; states the invariant "never reset positions or discard anchors".
6. highlight-reanchor-needs-unchanged-context.md: quote re-anchoring policy and its silent-loss mode.
7. reindex-invalidates-saved-evidence-targets.md: normal reindex nulls citations and edges; anchors depend on index identities.
8. passage-binding-unicode-version.md: one capture, two permanent ids by unicode version across runtimes.
9. reader-picker-passage-bindings.md: second route to duplicate edges for one passage (window normalisation order).
10. pane-return-anchor-searches-the-collection-bar.md: return memento anchor root bug, with the content-visibility interaction; fix landed, acceptance pending.
11. connections-return-waits-for-remote-anchor.md: remount rebuilds annotations store; wait is the map latency (1-14 s). the cleanest case for one position owner and persistent state.
12. reader-phone-first-scroll-undone.md: late restore beats first user scroll; intermittent, the signature race.
13. restored-arrivals-reapply-on-reload.md: arrival delivery overrides durable position on every reload; owner decision owed.
14. reader-lead-content-can-write-transcript-position.md: capture projects a point with nothing visible; progress is derived from geometry, not intent.
15. offline-reader-lacks-source-apparatus-inspection.md: what the second host omits; read with downloaded-reader-reserves-phone-map-rail.md and offline-shelf-reading-is-not-recorded.md.
16. epub-internal-chapter-contents-not-detected.md: no headings, 135 chapters in linked paragraphs, index titles differ from body titles in 20 cases; why structure inference needs source-specific evidence.
17. epub-corpus-confirmed-notes.md: scale and method of the note audit (9,878 pairs / 57 editions) and the fresh-vs-retained dual acceptance.
18. reader-document-map-repeats-mounted-evidence.md: payload anatomy of the whole-book map (25.7 MB, 7 MB unused placement, 3.4 MB ticks the client rebuilds).
19. reader-section-labels-ignore-proved-ends.md: server proves section extents, client drops them; the clearest "same fact derived twice".
20. phone-landscape-exceeds-mobile-layout-cutoff.md: viewport classification by width decides the entire reader chrome; a 915 px phone is a desktop.
honourable mentions: apparatus-source-order-inverts-nested-notes, source-reveal-loses-pdf-and-time-extents, oversized-pane-bodies-have-no-obvious-split, bottom-docks-lifted-above-nexus, android-webview-fine-pointer-targets, pdf-restore-confuses-fixed-and-fit-scale, reader-pr2-over-line-budget.

## 5. recurring user-visible symptoms

phone (android webview, bundled apk):
- reading place: first scroll after open snaps to top (reader-phone-first-scroll-undone, ~1 in 4); return from a passage lands at the top (hosted-passage-return-misses-saved-cursor); returning to a reader loses its inspection view (mobile-reader-return-loses-inspection-target).
- downloaded reader: reserves a 32 px desktop map rail; title overlaps the return label; header leaves the frame after a map jump; "couldn't open that passage" after ordinary swipes (offline-reader-positioning-notice); pdf reader failed once to open cold (offline-pdf-reader-open-failure); a short or empty download is marked ready (android-incomplete-reading-copy); artwork never displays (csp); offline reading is not counted; cold offline cannot resume queue.
- touch and selection: native selection handle does not autoscroll; whitespace-only copy possible; targets below 44 px because webview reports fine pointer; a lone embed in an annotation is hard to delete.
- keyboard: soft keyboard dismissal kills an action sheet 150 ms later; landscape keyboard buries pane controls; docks float 60 px above the keyboard (bottom-docks-lifted-above-nexus); iOS zoom hazard at 14 px profile.
- navigation: Back leaves the page with a menu open (mobile-page-menus-ignore-back); browser Back does not restore the pane (mobile-browser-back-does-not-restore-workspace-pane); landscape at 915 px gets desktop chrome.
- type: serif profile falls to generic platform serif; sans is not the bundled Inter.
- release: fixes to web do not reach the phone until an apk is built (release-annotation-emptying, release-selection-annotation-icon).
- pdf: workspace skeleton stalls after navigation (android-webview-workspace-readiness-stall).

desktop (chromium, firefox, webkit):
- fling stops after about ten rows in lists (index-scroll-extent-uses-guessed-row-heights, owner-reported); pane return lands 200-600 px low; resizing across the breakpoint clamps anchors; pdf drifts 21 px on responsive round trip; webkit shows the previous page number by under 1 px.
- slowness: connections wait 1-14 s on remote anchors; map build 7-9 s; epub note click 7.5 s in firefox on a warm piece; media detail 9 s from postgres JIT.
- contents and notes: wrong or missing chapters (Moby-Dick), notes shown as plain links (thousands), clustered "31 destinations near 0%" map in firefox.
- marks: whole article unmarkable when canonical text differs; every map tick yellow; swatches and pdf ink mismatch the reader room; highlights lost after article refresh if neighbours changed.
- focus and keys: focus falls to body after failed activation, link removal and sidebar delete; single-key `g`, `n` shortcuts at document scope; focused highlight takes no keyboard focus.
- chrome: intermittent "this pane stopped unexpectedly" in firefox (pane-chrome-publish-loop); pane offscreen at 200% text zoom; reader settings change blind (leaves the document).

## 6. what the record says the owner values or decided in passing

- exactness over plausibility. "do not add a book-specific override." (epub-appendix-global-note-ownership-unproved.md). "never guess between a filename and a fragment." (epub-normalized-href-reserved-delimiters.md). "no title blacklist, file-count heuristic, or macbook-only filtering." (epub-contents-union-overpromotes-source-headings.md). "never reset positions or discard anchors to admit recovery." (epub-reprocessing-can-replace-reader-fragment-identity.md). "do not infer original numbers from the stored answer or silently rewrite historical rows." (chat-citation-historical-integrity.md).
- no second mechanism. "do not add a second memento or keep every mobile reader mounted." (mobile-reader-return-loses-inspection-target.md). "do not add a second activation path or guessed delay." (android-webview-post-drag-menu-reopen.md). "keep one native cursor; do not add a shelf queue replica." (offline-shelf-playback-controls.md). "no new focus controller or product delay seam." (annotation-focus-outlives-intent.md).
- size discipline. the rewrite had gates: `lib/documentReader` <= 4,200 lines, reader scope <= 9,000 (reader-pr2-over-line-budget.md). the sweep verifiers' judgement: no split of the remaining big panes "without inventing abstractions, which would trade size for indirection and leave the reader worse off." (oversized-pane-bodies-have-no-obvious-split.md).
- state is not unavailability. "the pattern the owner rejected for the reader theme: current state presented as unavailability." (highlight-colours-disable-current-colour.md).
- reader face follows the profile everywhere. owner ruling 2026-11-17, "profile everywhere", and "the owner's profile will be 14px" (notes-focus-zoom-on-ios-below-16px.md); "the owner's handset is android." the notes pages are to follow the reader profile (reader-serif-has-no-bundled-face-on-android.md).
- deferral is written down, not hidden. "deferred by the owner 2026-11-14 in the headword interview ('record ... as issues, in detail; they shouldn't be in this spec if they're not going to be implemented now')" (headword-facing-leaf.md). also notes-margin-on-wide-panes, notes-rubricated-opening, notes-typed-caret, connections-quote-fold-deferred.
- scope waivers. "the owner explicitly waived the physical touch/typing/back ... checks ... accepting live repair"; "no broad device matrix is required for this prototype." (outline-android-touch-journey-unproven.md). "the owner removed this from release qualification on 2026-11-24" (epub-norton-outside-publisher-examples.md). "the owner accepted deferring response-time improvements and production storage timing on 2026-11-25" (release-epub-structure.md). pdf citation by agents: "on 2026-12-05 the owner accepted that limit for the cards release" (agents-cannot-cite-pdf-text.md).
- product direction. "videos belong in the persistent player and the same playback queue as episodes." (persistent-video-playback.md). css custom highlights over `<mark>` elements: "owner decision r4" (reader-focused-highlight-takes-no-keyboard-focus.md). removing a work erases its history, "the stacks change preserves erasure" (removing-a-work-erases-its-reading-history.md). eight decisions on the leaf ruled 2026-12-08 (writing-panes-have-no-leaf.md).
- lived use. owner-reported symptom: "desktop flings repeatedly stopping after roughly ten rows" (index-scroll-extent-uses-guessed-row-heights.md). owner finger test on a samsung (mobile-selection-native-edge-autoscroll.md). the owner reads on an android phone and mac; reading is read offline "the reader who reads most away from a connection" (offline-shelf-reading-is-not-recorded.md).
- evidence style. records cite hashes, run ids and acceptance criteria; "source review only" is stated as such. unresolved-by-proof beats resolved-by-assumption.

## appendix: relevant records

codes as in section 1. OUT rows are records read and judged not about the reading experience (listed for transparency, excluded from counts). rows sorted by class then name. problem and seam are my condensed reading of each record's opening.

| record | class | seam | problem |
|---|---|---|---|
| apparatus-source-order-inverts-nested-notes.md | ING | html_apparatus._source_order_key | sibling-count sum misorders nested lists |
| article-image-proxy-denied-wikimedia.md | ING | media_assets / safe_fetch | upstream 403 breaks article images |
| epub-anonymous-inline-heading-correspondence.md | ING | canonicalize / epub_structure | span-role headings have no contents jump |
| epub-appendix-global-note-ownership-unproved.md | ING | epub division inference | appendix ownership of 1,089 notes unprovable from source |
| epub-author-section-includes-conversion-metadata.md | ING | epub structure extents | author section swallows converter metadata |
| epub-caesar-and-christ-note-dividers.md | ING | apparatus note-end detection | 15 notes with unproved endings |
| epub-caesar-source-note-number.md | ING | source label mismatch | marker prints 27, note is 37 |
| epub-consider-the-lobster-unresolved-notes.md | ING | apparatus classification | 33 of 212 note links unresolved |
| epub-contents-union-overpromotes-source-headings.md | ING | epub_structure union with toc | 75 toc entries become 149 sections |
| epub-corpus-confirmed-notes.md | ING | apparatus extraction | 9,878 real notes opened as plain links |
| epub-duino-elegies-misdirected-return.md | ING | publisher link error | note return lands on previous marker |
| epub-edition-frontmatter-scope-unproved.md | ING | division scope | edition title scope unprovable |
| epub-empty-bleak-house-source.md | ING | corpus | zero-byte source file |
| epub-final-chapter-includes-advertising-tail.md | ING | section extents | last chapter includes back ads |
| epub-import-progress-counts-files-as-chapters.md | ING | epub_ingest progress vocabulary | spine files reported as chapters |
| epub-internal-chapter-contents-not-detected.md | ING | epub_structure | Norton Moby-Dick 135 chapters have no sections (no headings, linked paragraphs) |
| epub-list-item-shared-note-bodies.md | ING | importer note body split | two targets get one combined body |
| epub-missing-images-abort-readable-books.md | ING | epub_ingest image manifest | absent images abort whole book |
| epub-navigation-heading-becomes-book-parent.md | ING | _assign_parents | nav h1 becomes false book parent |
| epub-navigation-outside-retained-spine.md | ING | nav destinations | toc targets with no retained fragment |
| epub-normalized-href-reserved-delimiters.md | ING | _rewrite_resource_url | # ? in filenames indistinguishable from fragment |
| epub-norton-outside-publisher-examples.md | ING | note rule evidence | rules evidenced by one publisher |
| epub-norton-paragraph-footnotes-unclassified.md | ING | html_apparatus classify | 1,498 Norton notes absent from installed copy |
| epub-note-id-name-alias-duplicates-target.md | ING | html_apparatus identity | id and name aliases make duplicate targets |
| epub-notes-divider-scope-unproved.md | ING | backmatter grouping | NOTES division scope unprovable |
| epub-oriental-heritage-note-collections.md | ING | note collections | 3,304 notes left as links |
| epub-parsoid-note-markers-unclassified.md | ING | epub vs web marker index | same markup works in web, not epub |
| epub-pillow-original-note-links-disagree.md | ING | source defect | two inconsistent note links |
| epub-publisher-note-links-contradict-printed-entries.md | ING | source defects | six publisher links wrong |
| epub-retained-percent-member-links.md | ING | stored hrefs | percent filenames ambiguous after single decode |
| epub-sanitizer-keeps-bodyless-root-attributes.md | ING | sanitize_html | handler attr survives on frameset root (inert) |
| epub-sanitizer-keeps-brace-tag-names.md | ING | sanitize_html | x}a tags survive (inert) |
| epub-secret-agent-dagger-note-unclassified.md | ING | duplicate page destinations | dagger links to repeated note page |
| epub-sir-gawain-repeated-note-destination.md | ING | publisher defect | 31 of 33 markers point at one note |
| epub-split-epigraph-ownership-unproved.md | ING | chapter scope | epigraph belongs to which chapter |
| epub-split-note-pages-unproved.md | ING | note page classification | 13 note bodies refused |
| epub-svg-nested-assets.md | ING | epub_ingest svg sanitize | nested image href dropped |
| epub-toc-section-point.md | ING | db vs publisher linkage | toc section and point can disagree |
| epub-unsafe-nav-targets-have-no-source-issue.md | ING | source issue collector | escaping nav hrefs invisible |
| gutenberg-inline-footnotes-not-classified.md | ING | html_apparatus classify | [n] anchors not notes |
| old-web-publications-lack-index-heading-normalization.md | ING | content_indexing | stored web bodies lack heading ids |
| published-epub-refresh-copy-misleads.md | ING | RefreshSourceAction copy | offers impossible refresh |
| reader-chapter-production-correspondence-unverified.md | ING | production epub repair census | 27 of 239 epubs fail source correspondence |
| reader-epub-source-correspondence-drift.md | ING | epub_ingest equality | 17 epubs reject on text drift |
| reader-epub-source-only-anchors.md | ING | epub_ingest rejects publication | source-only anchor names |
| restored-search-assets-unavailable.md | ING | epub assets route | 134 asset 500s |
| web-ingest-replaces-authored-heading-anchors.md | ING | sanitize_html drops ids | authored anchors lost, replacements minted |
| wikisource-note-links-unbound-after-extraction.md | ING | extractArticle | cite_note targets lost |
| annotation-cancel-retains-reference-query.md | STATE | HighlightAnnotation vs useReferenceInput | cancelled annotation revives old @ query |
| annotation-focus-outlives-intent.md | STATE | HighlightAnnotation open/focus | late open steals focus from newer input |
| browse-deep-link-restores-old-pane.md | STATE | workspace entry admission | deep link restores previous media pane |
| browser-reader-profile-reload.md | STATE | ReaderContext / settingsRefresh | offline reopen of reader settings unproved |
| capture-highlights-lack-remote-invalidation.md | STATE | highlights evidence lane | capture highlight changes do not invalidate other client's map |
| connections-linked-highlight-facets.md | STATE | EvidencePane entryFacets | linked highlight not counted under both facets |
| evidence-window-sticky-never-releases.md | STATE | useEvidenceWindow | sticky row stays mounted |
| fresh-highlight-note-shows-its-attachment-as-a-link.md | STATE | ResourceOutlineRow suppression by map seed | new note attachment briefly renders as duplicate link |
| highlight-delete-is-not-idempotent.md | STATE | highlights delete 404 | retried delete says failed |
| highlight-row-pending-scope-reads-as-gone.md | STATE | AuthoredRow / excerptQuery | pending read can call writing deleted |
| highlight-row-reads-excerpt-twice.md | STATE | AuthoredRow vs annotations fill | duplicate excerpt reads |
| media-invalid-id-crashes-the-pane.md | STATE | media chrome ResourceRef | malformed id shows crash region |
| media-note-receive.md | STATE | annotations.ts receive order | fixed; residual uncertainty |
| media-pane-contract-leftovers.md | STATE | MediaPaneBody wire leftovers | dead fields |
| media-ready-reader-does-not-observe-indexing.md | STATE | useMediaProcessingStatus | stale preparing message |
| nexus-local-highlight-facts-lack-source.md | STATE | authoredItem preview.source null | local palette row lacks source title |
| outline-citation-crosses-resolve-batches.md | STATE | HighlightCitations 100-ref groups | citation line flickers across batch boundary |
| oversized-pane-bodies-have-no-obvious-split.md | STATE | MediaPaneBody 7.1k lines (replaced by ~600 + lib/documentReader) | recorded size debt |
| pane-body-drops-gestures-before-hydration.md | STATE | paneRenderRegistry lazy Suspense | server markup replaced; early gestures lost |
| pane-chrome-publish-loop.md | STATE | usePublish layout effect | React #185 replaces pane intermittently |
| pdf-reader-close-exception.md | STATE | PdfSurface teardown | UnknownErrorException on close |
| reader-annotation-verbs-stop-on-an-answered-defect.md | STATE | useAnnotationVerbs fail | 500 on recolour kills pane |
| reader-citation-renames-the-wire.md | STATE | toReaderCitationData | mapper renames wire fields |
| reader-connections-chord-reset.md | STATE | keyboard effect deps | chord discarded by chrome update |
| reader-contents-publishes-after-navigation.md | STATE | inspector default tab before toc read | Evidence flashes before Contents |
| reader-embed-target-metadata-stays-stale.md | STATE | document embeds | mounted card keeps old title |
| reader-passage-field-note-or-question-ambiguous.md | STATE | SelectionDock single field | one input two destinations |
| reader-passage-reference-throws-position-out-of-range.md | STATE | NoteEditor updateState | RangeError after accepting @ |
| reader-progress-load-failure-is-invisible.md | STATE | progress.ts LoadFailed | fenced saving with no visible cause |
| reader-section-labels-ignore-proved-ends.md | STATE | reader_document drops end | client last-start lookup |
| reader-sidebar-removal-focus-recovery.md | STATE | resource action navigation | focus to body after delete |
| reader-unavailable-part-thread-annotations.md | STATE | retained part/thread to owner | empty offline list |
| scan-status-failure-card-covers-annotation.md | STATE | connections feedback | error card steals taps |
| selection-swallows-in-pane-link-clicks.md | STATE | suppressSelectionActivation | unrelated selection blocks link |
| source-target-resolution-can-reorder-arrivals.md | STATE | hostedReader.ts | old resolution beats new |
| unreadable-media-connections-counts-stay-loading.md | STATE | annotations readRemote | counts never settle |
| workspace-reload-before-metadata-save.md | STATE | workspace metadata 200ms flush | duplicate panes on early reload |
| workspace-restore-fails-on-deleted-media-pane.md | STATE | workspace boundary | deleted media pane takes down workspace |
| authored-inline-image-has-no-reserved-height.md | POS | body.ts image serializer | late image shifts content |
| collection-height-can-remain-stale-after-viewport-growth.md | POS | collection.ts ceiling | picker stays short |
| connections-late-anchor-shift-not-attributed.md | POS | connections window / prepared content | late +/-21px shift unattributed |
| connections-return-waits-for-remote-anchor.md | POS | pane return memento vs document map read | return shows wrong rows until map lands (up to 14s) |
| focus-note-tall-body-caret.md | POS | outlineController focusNote | end caret may be offscreen for tall note |
| hosted-passage-return-misses-saved-cursor.md | POS | hostedReader return | return goes to top, saved cursor lost |
| hosted-reader-map-clusters-at-start.md | POS | document map in firefox | 31 destinations cluster at 0% |
| index-scroll-extent-uses-guessed-row-heights.md | POS | content-visibility intrinsic size 52px | flings stop after ~10 rows |
| index-scrolling-native-acceptance.md | POS | native fling proof | passes; record of acceptance |
| mobile-reader-return-loses-inspection-target.md | POS | hostedReader InspectionView | return must restore inspection per pane; unqualified |
| outline-reference-zoom-pane-position.md | POS | pane rail horizontal scroll at 200% text zoom | active pane offscreen |
| outline-removal-scrolls-day-to-top.md | POS | historical probe | old jump not reproduced |
| pane-canvas-reads-geometry-twice.md | POS | usePaneCanvas | two geometry readers |
| pane-resize-clamped-anchor.md | POS | paneReturnMemento sampleTravel | second displacement after native clamp |
| pane-return-anchor-searches-the-collection-bar.md | POS | usePaneReturnScrollport anchor root | return lands 200-600px low; fix landed, acceptance pending |
| pdf-page-navigation-rounding.md | POS | PdfSurface 2px arrival | webkit shows previous page number |
| pdf-restore-confuses-fixed-and-fit-scale.md | POS | PdfSurface setZoom | fixed vs fit mode conflated |
| player-queue-writes-absolute-scroll-offsets.md | POS | useQueueWindow scrollTop += | cancels momentum scroll |
| reader-end-clamped-jump-retains-previous-section-label.md | POS | geometry.ts reading line | last section unreachable by line |
| reader-lead-content-can-write-transcript-position.md | POS | geometry.ts capture | show notes scroll writes transcript progress |
| reader-phone-first-scroll-undone.md | POS | late position restore | first scroll returns to 0 (1 in 4) |
| reader-responsive-scroll-drift.md | POS | responsive padding | 21px drift desktop-mobile-desktop |
| reader-state-scroll-is-not-reported.md | POS | DocumentReader state scroller | foot not lit in long failed state |
| reader-timed-connections-follow-the-document-start.md | POS | evidence model time projection | repaired; unobserved |
| restored-arrivals-reapply-on-reload.md | POS | workspace store seeds InspectSource | reload moves reader back to arrival |
| running-head-yields-to-clipped-heading.md | POS | ReaderNavigation offsetAt | title hides while heading clipped |
| selection-dock-does-not-follow-scroll.md | POS | chat AssistantMessage rects | stale rect (reader half fixed) |
| workspace-deep-link-reverts-during-reader-jump.md | POS | workspace cold bootstrap | url reverts to epub |
| api-keats-reader-search-memory-limit.md | PERF | api memory | reader+search near 384MiB cap |
| api-reader-search-memory-margin-remains-small.md | PERF | api cgroup | OOM-kill opening complete Montaigne |
| authored-passage-open-latency.md | PERF | authored index / exact-ref lookup | indexed annotation opens in 444-546 ms vs 400 target |
| browser-read-deadline-does-not-cover-response-body.md | PERF | apiFetch / useResource | ordinary reads have no total deadline |
| epub-alter-map-latency.md | PERF | reader document map build | 7.7-9.1s map for large book |
| epub-alter-reader-latency.md | PERF | reader read endpoint | 3.0-3.5s open vs 3s budget |
| epub-asset-response-allocation-and-client-lifetime.md | PERF | epub_assets response buffering | whole object buffered; no aggregate byte budget |
| epub-full-note-latency.md | PERF | note read / apparatus html | 254-707 ms vs 250 ms; browser click 7.5s warm |
| epub-lexical-search-latency-under-load.md | PERF | keyword search | 2.7s under load |
| epub-reading-copy-storage-latency.md | PERF | reading_copy zip / storage | 9.9-12.5s vs 4s |
| fresh-client-lectern-startup-delay.md | PERF | startup dependency chain | 11.7s to lectern rows on fresh profile |
| large-kjv-normal-import-exceeds-parser-budget.md | PERF | epub parser 30s limit | 4.3MB book refused |
| media-detail-read-delays-reader-startup.md | PERF | media._rows SQL JIT | 9s postgres JIT stalls reader startup |
| media-detail-restarts-after-first-observation.md | PERF | useMediaProcessingStatus token | second detail read; 511-547ms |
| podcast-viewport-transition-delays-bootstrap.md | PERF | bootstrap | 16s delay after resize |
| public-epub-manifest-read-cost.md | PERF | public_resource_sharing manifest | 7-12s public read |
| public-share-pdf-open-burst-exceeds-waf-limit.md | PERF | pdf.js range burst vs 600/min WAF | scanned pdfs over 600 pages fail on public link |
| read-latency-unmeasured.md | PERF | serverState/useServerList | no latency distribution |
| reader-alignment-repeated-owner-reads.md | PERF | document map alignment | 503 SQL statements per map |
| reader-document-map-repeats-mounted-evidence.md | PERF | document map payload | 25.7MB map; 40% redundant |
| resource-reader-loads-full-body-before-limit.md | PERF | tools reads / media_read_map | whole pdf loaded before slice |
| saved-passage-refill-latency.md | PERF | strict retrieval placement | 434-572 ms, 112 statements |
| url-article-readability-memory-on-dense-pages.md | PERF | node readability jsdom | 5,000-note page OOM |
| agents-cannot-cite-pdf-text.md | ANC | text_quote resolver / fragments vs pdf page geometry | pdf text lives outside fragments so agent quotes cannot resolve; two anchor models |
| document-embed-source-offsets.md | ANC | schema leftover columns | dead offset pair |
| epub-reindex-heading-context.md | ANC | content_indexing blocks | reindex drops heading paths and citation labels |
| epub-reprocessing-can-replace-reader-fragment-identity.md | ANC | epub_ingest fresh fragment ids | republish may orphan cursors and anchors |
| epub-retained-inline-text-order-differs-from-source.md | ANC | retained html vs source | retained text order differs; repair would move wording |
| highlight-passages-list-twice-in-search.md | ANC | passage per highlight vs search rows | one highlight may yield two search results |
| highlight-reanchor-needs-unchanged-context.md | ANC | find_quote_candidates | refresh drops highlights if neighbours changed |
| librarian-passage-reference-opens-without-revealing.md | ANC | LiveReference locator null | passage ref opens without reveal |
| oracle-anchor-chips-typographic-after-corpus-reindex.md | ANC | oracle anchors lazy heal | reindex orphans anchors |
| oracle-anchor-span-identity.md | ANC | chunk id plus span id copy | anchor can show another passage |
| oracle-resolved-blake-anchor-has-no-captured-location.md | ANC | canonical quote match | quote differs from edition |
| oracle-verse-anchors-cross-content-chunks.md | ANC | corpus matcher per chunk | all 21 verse anchors fail across line chunks |
| passage-binding-unicode-version.md | ANC | python 3.12 vs node 22 unicode normalization | same capture yields different permanent ids |
| passage-link-to-own-source.md | ANC | links.ts stub preparation | link to own source fails on duplicate stubs |
| pdf-chunk-reveal-geometry-is-only-estimated.md | ANC | content_chunking proportional band | cited pdf text painted as estimated band |
| pdf-highlight-matching-mixes-publication-snapshots.md | ANC | pdf_highlights / media_read_map | cached text with replaced spans |
| public-highlight-link-after-article-refresh.md | ANC | public_resource_sharing / fragment anchor | public link 404 after refresh |
| reader-picker-passage-bindings.md | ANC | picker vs reader 64 char windows | two permanent anchors for one passage |
| reindex-invalidates-saved-evidence-targets.md | ANC | content_indexing replaces span ids | citations and edges nulled |
| source-reveal-loses-pdf-and-time-extents.md | ANC | hostedReader evidence paint | pdf and timed ranges not painted |
| web-publication-invalidates-saved-reader-cursors.md | ANC | web_article publish | cursor not remapped on refresh |
| android-incomplete-reading-copy.md | SHELF | android OfflineStore.publish | empty/short zip marked downloaded; shelf offers unreadable copy |
| android-second-reader-admission.md | SHELF | native shelf / reader endpoint | second article reader refuses before request after first download |
| downloaded-artwork-blocked-by-csp.md | SHELF | csp.ts APP img-src | blob: artwork refused in android webview |
| downloaded-reader-header-overlap.md | SHELF | ShelfReader header | long title overlaps return label on phone |
| downloaded-reader-inspection-header.md | SHELF | ShelfReader layout | header leaves frame after map selection |
| downloaded-reader-reserves-phone-map-rail.md | SHELF | ShelfReader MapRail vs hosted PositionRibbon | shelf keeps desktop rail on phone, 32px lost |
| native-transcript-busy-refusal-blocks-retry.md | SHELF | Transfers.kt 409 mapping | transcript download 409 not retryable |
| offline-css-minifier-rejects-highlight-syntax.md | SHELF | lightningcss build:shelf | ::highlight warned in shelf build |
| offline-pdf-reader-open-failure.md | SHELF | shelf PdfSurface cold start | packaged pdf reader failed once; not reproduced |
| offline-reader-lacks-source-apparatus-inspection.md | SHELF | ShelfReader no evidence pane | offline notes only via retained links |
| offline-reader-positioning-notice.md | SHELF | DocumentReader error mapping | two causes share one notice; swipes show 'couldn't open passage' |
| offline-shelf-playback-controls.md | SHELF | shelf has no queue surface | cold offline cannot resume queue |
| offline-shelf-reading-is-not-recorded.md | SHELF | ShelfReader no consumption capture | offline reading uncounted |
| offline-store-corruption.md | SHELF | OfflineStore.wipe | malformed state wipes downloads |
| companion-nested-note-centering.md | PRES | ResourceOutline first-line geometry | nested note and control baselines independent |
| distraction-free-focus-mode-paints-nothing.md | PRES | focus mode painter | mode had no effect. removed by reader page pr 2 |
| folded-provenance-slivers-at-200-percent.md | PRES | row anatomy | 9px provenance |
| highlight-colours-disable-current-colour.md | PRES | HighlightColourPicker | current colour marked unavailable |
| highlight-swatches-ignore-dark-reader-inks.md | PRES | reader theme vs room tokens | swatch and map ink mismatch |
| map-rail-ticks-ignore-highlight-colour.md | PRES | MapRail | every tick yellow |
| pdf-highlights-fade-in-dark-rooms.md | PRES | .pdfMark multiply | pale ink on white page |
| quotation-figures-differ.md | PRES | ResourceQuotation vs ReferenceFigure | two renderings of one highlight |
| read-failure-line-assumes-plural-noun.md | PRES | failure.ts copy | 'record load when...' grammar |
| reader-sans-profile-names-a-literal-inter.md | PRES | typography.ts stack | sans profile not bundled Inter |
| reader-serif-has-no-bundled-face-on-android.md | PRES | typography.ts serif stack | generic serif on android |
| reader-settings-leave-the-document.md | PRES | reader view menu | settings tuned blind |
| solar-rules-reach-nested-reader-frames.md | PRES | globals.css inheritance | brass scrollbars in light reader |
| writing-panes-have-no-leaf.md | PRES | page/note panes no owner of reading surface | bare div; five symptoms three causes |
| android-media-inline-actions-unavailable.md | DIV | android webview media pane | inline play action absent on api35 webview; cause unknown |
| android-webview-fine-pointer-targets.md | DIV | Control.module.css coarse-pointer query | webview reports fine pointer; 44px touch targets not applied |
| android-webview-post-drag-menu-reopen.md | DIV | MobileSheet / webview touch | tap reaches glyph, no click follows after drag dismissal |
| android-webview-workspace-readiness-stall.md | DIV | hosted workspace in webview | workspace skeleton never resolves after cdp navigation; force-stop clears |
| annotation-lone-embed-touch-target.md | DIV | NoteEditor embed node view | lone embed hard to remove by touch |
| bottom-docks-lifted-above-nexus.md | DIV | mobileShell clearance variable | one css variable carries floor and disc; docks float 60px high |
| mobile-browser-back-does-not-restore-workspace-pane.md | DIV | workspace history contract | browser back stays in reader on phone |
| mobile-page-menus-ignore-back.md | DIV | overlay syncHistory | Back leaves page with menu open |
| mobile-selection-native-edge-autoscroll.md | DIV | android webview selection | handle drag does not autoscroll |
| notes-focus-zoom-on-ios-below-16px.md | DIV | contenteditable at 14px profile | iOS zoom hazard |
| phone-action-sheet-dies-on-late-keyboard-resize.md | DIV | ActionMenu 150ms quiet interval | sheet closes after keyboard resize |
| phone-landscape-exceeds-mobile-layout-cutoff.md | DIV | renderEnvironment 900px query | 915px phone classified desktop |
| phone-landscape-keyboard-overlaps-pane-controls.md | DIV | pinned appnav | controls unreachable with ime |
| chromium-seek-grows-duration.md | PLAY | browserEngine durationMs | duration grows 2s |
| long-episode-progress-duration-overflow.md | PLAY | consumption projection int4 | 2.1M-second overflow |
| mobile-play-command-click-not-admitted.md | PLAY | mobile chapter play | click starts nothing |
| native-progress-fence-discards-unconfirmed-samples.md | PLAY | ListeningRecorder | fence can drop unacked progress |
| native-progress-fence-unavailable-classification.md | PLAY | nativeEngine | unavailable holder escalates to defect |
| podcast-http-audio-blocked-by-csp.md | PLAY | csp media-src https | http enclosures silently fail |
| podcast-resume-estimated-duration.md | PLAY | NexusPlaybackService clamp | seek clamped to feed duration |
| podcast-resume-installed-cutover.md | PLAY | playback journal cut | needs physical handset |
| podcast-resume-loaded-stream-timeout.md | PLAY | browserEngine vs android | divergent timeout behaviour |
| podcast-resume-native-cold-start.md | PLAY | media3 start time | 1.2-2.1s cold start |
| podcast-resume-stale-checkpoint.md | PLAY | restore epoch compare | stale checkpoint after remote seek |
| article-table-text-canonicalization.md | CAN | python canonical text vs browser DOM cursor | raw table text reparented by browser; marks unavailable article-wide |
| epub-long-text-whitespace-projection.md | CAN | canonicalize libxml data callbacks | 2MiB paragraph fails structural capture |
| epub-svg-presentational-text-counted.md | CAN | canonical text vs painted svg | invisible svg text counted and highlightable |
| passive-mobile-whitespace-copy.md | CAN | geometry.ts / SelectionDock | whitespace-only selection copies |
| source-table-caption-coordinate-drift.md | CAN | canonical text newline | 13,385 vs 13,383 chars |
| stored-carriage-returns-unmarkable.md | CAN | libxml CR vs browser LF | unit unmarkable |
| citation-abstract-ignores-current-visibility.md | AUTH | resource_graph citations | revoked viewer still sees current abstract |
| citation-excerpts-persist-search-emphasis-markup.md | AUTH | search projection to citation snapshot | <b> search markup stored as exact excerpt |
| forward-words-count-jumps.md | AUTH | consumption record | unvalidated word positions |
| highlight-annotation-target-forgets-viewer.md | AUTH | read_passage_sources viewer arg | reader cannot pick another's-visible annotation passage |
| media-passage-words-vanish-with-their-source.md | AUTH | resource_items passage resolution | passage words lost after source delete |
| public-share-failed-media-reads-not-ready.md | AUTH | share gate ProjectionNotReady | failed media says still preparing |
| connections-removal-loses-neighbour-focus.md | A11Y | ResourceOutlineRow | focus to body |
| find-result-activation-failure-drops-focus.md | A11Y | FindBar/useFind | failed activation drops focus to body |
| pane-current-state-has-two-names.md | A11Y | strip vs nexus wording | active vs current |
| reader-character-shortcuts-ignore-focus.md | A11Y | chrome.tsx g/e/c, n | document-scope single-key shortcuts |
| reader-focused-highlight-takes-no-keyboard-focus.md | A11Y | css custom highlights | no focus on arrival |
| connections-quote-fold-deferred.md | DEC | connections row height | deferred by owner |
| headword-facing-leaf.md | DEC | palette recto | deferred by owner |
| notes-margin-on-wide-panes.md | DEC | notes layout | deferred margin design |
| notes-rubricated-opening.md | DEC | notes ornament | deferred |
| notes-typed-caret.md | DEC | notes face | deferred |
| persistent-video-playback.md | DEC | YouTubeEmbedFrame | owner decision deferred |
| reader-pr2-over-line-budget.md | DEC | reader rewrite budget | 4,519 lines vs 4,200 gate |
| thumb-index-quotation-slip.md | DEC | palette capture | unapproved proposal |
| android-0-3-11-installed-qualification.md | QUAL | release | waived |
| android-adb-reverse-removal-abort.md | QUAL | lab | adb daemon abort |
| android-api35-handoff-qualification.md | QUAL | lab | handoff unqualified |
| android-app-link-default-selection.md | QUAL | android intent policy | app-link default selection disabled on handset; unqualified |
| android-authored-provisioning-reset-race.md | QUAL | lab | reset race |
| android-baseline-drift-during-pane-qualification.md | QUAL | lab | resources vanished |
| android-debug-origin-disagrees-with-bff-csrf-origin.md | QUAL | lab | origin mismatch |
| android-emulator-netsim-abort.md | QUAL | lab | emulator abort |
| android-expired-session-needed-one-retry.md | QUAL | lab | retry |
| android-isolated-login-dev-overlay.md | QUAL | lab | overlay |
| android-lab-auth-foreground.md | QUAL | lab | foreground unproved |
| android-lab-chrome-crash-dialog.md | QUAL | lab | chrome 113 crash |
| android-lab-download-requeues.md | QUAL | lab download queue | copy stays queued |
| android-lab-ime-baseline-ambiguity.md | QUAL | lab | ime baseline |
| android-lab-transport-resets.md | QUAL | lab | transport resets |
| android-offline-restart-qualification.md | QUAL | native startup / workspace readiness | offline restart stalls in lab; unattributed |
| android-owned-emulator-exit.md | QUAL | lab | emulator exit |
| android-playwright-load-attachment.md | QUAL | lab | setup risk |
| android-playwright-masked-screenshot.md | QUAL | lab | screenshot method missing |
| android-qa-first-launch-crash.md | QUAL | lab | framework crash |
| android-uiautomator-dump-rejection.md | QUAL | lab | dump rejected |
| android-uiautomator-dump-teardown.md | QUAL | lab | dump crash |
| compact-actions-external-article-qualification.md | QUAL | compact actions / brave | external article case unproven (provider 402) |
| hosted-reload-may-keep-old-shell.md | QUAL | service worker activation | old shell kept |
| inline-pane-list-physical-touch.md | QUAL | NexusPaneList | human touch unqualified |
| inline-pane-list-spoken-accessibility.md | QUAL | NexusPaneList | screen reader unqualified |
| lab-android-cdp-missing-page.md | QUAL | lab | cdp no page |
| lab-android-cdp-websocket-handshake.md | QUAL | lab | ws timeout |
| lab-android-fresh-launch-process-missing.md | QUAL | lab | process lost |
| lab-android-sign-in-no-handoff.md | QUAL | lab | sign-in busy |
| lab-android-stale-task-startup.md | QUAL | lab | install race |
| lab-android-target-loss.md | QUAL | lab | target closes |
| lab-android-timeout-leaves-owned-mappings.md | QUAL | lab | mappings leak |
| native-lab-download-readiness.md | QUAL | lab | not ready in 60s |
| offline-installed-release-qualification.md | QUAL | release | journeys NOT_RUN |
| outline-android-touch-journey-unproven.md | QUAL | outline | waived by owner |
| phone-reader-fails-before-search-rollout.md | QUAL | reader load | reading reopens with couldn't load; unattributed |
| playback-scrollbar-drag-unverified.md | QUAL | playback rail overhang | headless renders no scrollbar |
| reader-profile-refuses-changes-offline.md | QUAL | ReaderProvider intend | offline refusal by code reading only |
| reader-theme-failed-save-observation-void-on-web.md | QUAL | ResourceActionsProvider online flag | cannot observe |
| release-annotation-emptying.md | QUAL | apk bundles web | release note |
| release-connections-scroll.md | QUAL | release gate | known limits listed |
| release-contents-works.md | QUAL | wire pairing | release note |
| release-epub-structure.md | QUAL | release gate | memory reserve; drain jobs |
| release-highlight-annotations.md | QUAL | release gate | remaining cases |
| release-highlight-excerpts.md | QUAL | release cutover | frozen excerpt migration |
| release-index-scrolling.md | QUAL | release | wire pairing |
| release-mobile-editor.md | QUAL | release | installed gboard |
| release-mobile-reader-chrome.md | QUAL | release | activated-phone journeys NOT_RUN |
| release-offline-episodes.md | QUAL | release | populated-downloads preservation unobserved |
| release-offline-startup.md | QUAL | release | deployed acceptance |
| release-pane-controls.md | QUAL | release | no physical hybrid pointer |
| release-reader-linked-passages.md | QUAL | release | foreign linked passages |
| release-reader-navigation-feedback.md | QUAL | release | production smoke NOT_RUN |
| release-reader-opening.md | QUAL | release | contract pieces |
| release-reader-python-ingest.md | QUAL | release | corpus census |
| release-running-head.md | QUAL | release | hardware checks pending |
| release-selection-annotation-icon.md | QUAL | apk bundles web | delivery pairing |
| release-source-citations.md | QUAL | release | outstanding |
| release-transcript-reader.md | QUAL | release | journeys NOT_RUN |
| collapsed-count-chip-scales-out-of-its-fixed-width-rail.md | OUT | imports rail | retired |
| epub-contributors-production-repair-pending.md | OUT | metadata credits | source-person matches unresolved (metadata, not reading) |
| historical-note-index-failures-need-owned-recovery.md | OUT | note indexing | old failed index states |
| journal-pressure-offline-render.md | OUT | journal | offline render stall |
| lectern-rows-of-removed-media-linger.md | OUT | lectern | residual rows |
| lectern-writes-fail-under-concurrent-commits.md | OUT | lectern serializable txn | 40001 under concurrent commits |
| media-unit-build-rejects-source-text.md | OUT | llm prompt validator | units missing |
| native-lectern-refresh-body-proof.md | OUT | suggestions refresh | unknown failed body |
| native-oversized-work-editor-fails-its-pane.md | OUT | AuthoredStore 16MiB | large note crashes pane |
| nexus-phone-busy-after-hybrid.md | OUT | palette | busy indicator |
| note-body-attrs-exceed-browser-schema.md | OUT | note body grammar | prosemirror drops attrs |
| note-editor-external-replace-doubles-overlap.md | OUT | NoteEditor | replacement bug repaired |
| note-editor-references-lack-media-kind.md | OUT | authored stubs | no media kind |
| note-format-toolbar-overlaps-pane-chrome.md | OUT | NoteEditor toolbar | toolbar under pane chrome |
| notes-unsaved-draft-new-pane.md | OUT | notes draft | unsaved note 404 in new pane |
| oracle-read-storm-http-parse-error.md | OUT | http transport | pooled socket corruption |
| oracle-readings-list-order-can-invert-folios.md | OUT | oracle | list order |
| passage-attachment-prompt-has-no-source.md | OUT | chat prompt | passage lacks source label |
| phone-sheet-stray-focus-paint.md | OUT | switchboard | focus paint |
| phone-slip-covers-reopened-sheet.md | OUT | switchboard slip | slip steals tap |
| preview-description-shows-html-tags.md | OUT | podcast description | literal <p> |
| release-notes-home.md | OUT | release | format 7 |
| release-notes-reslice.md | OUT | release | census pending |
| release-selection-chat.md | OUT | release | pointer |
| removing-a-work-erases-its-reading-history.md | OUT | consumption teardown | history deleted with work |
| resource-outline-note-toolbar-covers-menu.md | OUT | NoteEditor toolbar | z-index hypothesis |
| standalone-note-without-children-shows-earlier-writing.md | OUT | OutlineViewport gap | phantom 'earlier writing' |
| text-binding-retains-obsolete-watch.md | OUT | notes texts watches | stale watch |
| webkit-lectern-navigation-fetch.md | OUT | lectern fetch | webkit page error |
