# the reader: three hard cuts

baseline `2320c0ce0`. [the science](reading-science.md) · [nine audits](reader-research/) · [specimen](https://claude.ai/artifact/Dr6Q9f4PwASyVxkWMWJYMT). the owner approved the verdict on 2026-12-09 and ruled the fourteen answers at the end the same day. two rounds of adversarial review followed, the second by another model, and each contract was revised against its own; what they cut and corrected is in each contract's costs. the owner ruled answers 15 to 18 on what the first round reopened, and 19 to 33 on what the second opened. answer 34, on 2026-12-10, cut the position's capture rows. the page's prs 1 to 6 and the coordinates' 1 to 3 have landed.

**the verdict.** the reader core (`lib/documentReader`) is nine weeks old and stays. three debts are rewritten: a column of generic web prose inside private-press chrome; five things that move the reader and no one that owns it; two programs that must compute the same text and do not. the address space, `(fragment, code-point offset)` into canonical text plus a quote, stays.

## the parts

| part | contract | grammar | model | starts |
| --- | --- | --- | --- | --- |
| **the page** | [reader-page.md](reader-page.md) | the reader sets a size. the kind sets a form. the room sets the colour. a page turn carries one line. | none: no state machine | now |
| **the position** | [reader-position.md](reader-position.md) | one owner moves the reader. a link moves it once. a press activates a link; a reload does not. | [ReaderPosition](models/ReaderPosition.tla) | after the page's pr 6 |
| **the coordinates** | [reader-coordinates.md](reader-coordinates.md) | one function makes the text. the browser's tree is the tree. a quote decides where a mark sits. | none: pure functions, a count and a rehearsal | now (prs 1 to 3) |
| study | deferred | — | — | [record](issues/study-loop-is-deferred.md) |

## rules for all three

1. **hard cut.** each pr deletes what it replaces in the same diff. no flag, no fallback, no reader of an old shape.
2. **one owner per file at a time.** a file named by two prs is edited in the order below, never at once. against an in-flight branch, the second to land resolves.
3. **400 ms.** every interaction a contract names gives its first correct usable result within 400 ms, every sample, cold and warm, desk and handset. a spinner does not count.
4. **proof is temporary.** red, green, refactor, delete: journeys live in `apps/web/.nexus-lab/cases` and run through `./scripts/lab` in a dedicated checkout; a handset journey runs where the handset is attached. evidence is hashed outside scratch. the journeys are deleted before merge and `./scripts/test` is rerun on the cleaned head. models stay.
5. **each pr passes alone** and reports net handwritten lines and branches against its base. the three contracts together must be net negative.
6. **each feature has a designer** named in its contract, who fixes the content inside the schema and signs the journeys that show it.

## order and shared files

the page's first six prs land first: they are visible and delete the most. the position's owner lands before the turn and the cursor, so both are built once, on its `shift`. the coordinates' first three prs run beside the page and the owner; its server, its cut and its client release together, last.

`page 1–6 → the position's measurement → the cold-open fix → the unchanged reload → position 2 → page 7 → page 8 → page 9`. the measurement is not a pr; [the position's proof](reader-position.md#proof-and-delivery) says what it ran and what it named. the cold-open fix is one small pr against [its record](issues/reader-cold-open-paints-the-wrong-place.md), so position 2's journeys land on painted text. the unchanged reload is one small pr against [its record](issues/reader-reloads-unchanged-after-first-sync.md): it removes a rebuild of the text surface from every open that loads the page, and it is the trigger journey 4 was written from. `position 3` follows page 7 and coordinates 3; `position 6` is the position's last. positions 1, 4 and 5 are cut (answer 34). coordinates: `1 → 2 → 3`, then `4 → 5`, with 5 after page 8.

the fore-edge plan (`fore-edge/2-instrument`) claims a turn after page 4 and before page 6, with all of the position's prs after it. the index has not admitted it. its pr 2 and position 2 both edit both pane bodies, `scrollport.ts`, `DocumentReader.tsx` and the two surfaces. if its turn holds, its pr 2 deletes the capture's footer marker before position 2 is written. if it slips, the second to land resolves (rule 2).

| file | page | position | coordinates | in flight |
| --- | --- | --- | --- | --- |
| `lib/documentReader/text/TextSurface.tsx` | 2, 4, 6, 7, 8 | 2 | 5 | — |
| `lib/documentReader/text/paint.ts` | 2 | — | 5 | apparatus/4-pencil, apparatus/5-arrival, apparatus/5-arrival-desk |
| `lib/documentReader/text/geometry.ts` | 7 | 2 | 5 | — |
| `lib/documentReader/scrollport.ts` | 7, 8 | 2 | — | fore-edge/1-return, fore-edge/2-instrument |
| `lib/documentReader/runtime.ts` | 7 | 2 | — | — |
| `lib/documentReader/DocumentReader.tsx` | 3, 4, 6 | 2 | — | apparatus/4-pencil, apparatus/5-arrival, apparatus/5-arrival-desk |
| `lib/documentReader/pdf/PdfSurface.tsx` | 3 | 2 | — | apparatus/4-pencil, apparatus/5-arrival, apparatus/5-arrival-desk |
| `lib/documentReader/documentReader.module.css` | 2, 3, 4, 6, 8 | — | — | apparatus/4-pencil, apparatus/5-arrival, apparatus/5-arrival-desk |
| `media/[id]/MediaPaneBody.tsx` | 2, 4, 6, 7 | 2, 3, 6 | — | apparatus/3-entries, apparatus/4-pencil, apparatus/5-arrival, apparatus/5-arrival-desk, feat/footnotes |
| `x/captures/[id]/CapturePaneBody.tsx` | 4, 7 | 2, 3, 6 | — | — |
| `media/[id]/chrome.tsx` | 2, 3, 4 | — | — | — |
| `settings/reader/SettingsReaderPaneBody.tsx` | 2, 3, 4 | — | — | — |
| `media/[id]/Transcript.tsx`, `media.module.css` | 6; 4 | — | — | — |
| `app/s/PublicShareReader.tsx` | 3, 4 | 2, 3 | 5 | apparatus/4-pencil, apparatus/5-arrival, apparatus/5-arrival-desk |
| `lib/reader/ReaderContext.tsx` | 2, 3, 4 | — | — | — |
| `media/[id]/SelectionDock.tsx` | — | 2, 6 | — | apparatus/4-pencil, apparatus/5-arrival, apparatus/5-arrival-desk |
| `lib/documentReader/chrome/CompactAnnotations.tsx` | — | 6 | — | — |
| `lib/documentReader/annotations.ts` | — | 3, 6 | 2, 3 | apparatus/4-pencil, apparatus/5-arrival, apparatus/5-arrival-desk |
| `media/[id]/useAnnotationVerbs.ts` | — | 6 | 3 | apparatus/4-pencil, apparatus/5-arrival, apparatus/5-arrival-desk |
| `apps/web/eslint.config.mjs` | — | 6 | 2 | — |
| `lib/authored/BrowserWorkspace.tsx` | 4 | 3 | — | — |
| `lib/workspace/store.tsx` | — | 3 | — | — |
| `apps/android/.../MainActivity.kt` | — | 3, if journey 6 needs it | — | — |
| `AuthenticatedShell.tsx`, `lib/authored/BrowserAdmittedWorkspace.tsx`, `lib/native/DeviceWorkspace.tsx` | 4 | — | — | — |
| `lib/authored/binding.ts` | 5 | — | — | — |
| `lib/authored/BrowserEarlyRead.tsx` | 4 | — | — | — |
| `lib/authored/client.ts`, `sync.ts` | — | — | 2 | — |
| `app/globals.css`, `app/layout.tsx`, `lib/reader/typography.ts` | 3, 4; 4; 1, 4 | — | — | apparatus/4-pencil, apparatus/5-arrival, apparatus/5-arrival-desk |
| `lib/api/wire.gen.ts`, `rust/server/src/wire_gen.rs`, `python/nexus/api/edge.py`, `DeviceSession.kt` | 5 | — | — | apparatus/3-entries, apparatus/4-pencil, apparatus/5-arrival, apparatus/5-arrival-desk, apparatus/6-by-work, apparatus/7-link, feat/footnotes, feat/menus, feat/menus-k |
| `node/authored/src/types.ts`, `schema.ts`, `lib/authored/signOut.ts` | 4 | — | — | — |
| `node/authored/src/identity.ts`, `queries.ts` | — | — | 2 | — |
| `node/authored/helper.mjs` (generated) | — | — | 2, 5 | whatever touches `node/authored/src` |
| `python/nexus/services/text_quote.py`, `authored/__init__.py` | — | — | 2, 3 | — |
| `python/nexus/services/html_apparatus.py`, `reader_publication.py` | — | — | 2, 4 | — |
| `docker/Dockerfile.backend` | — | — | 1, 4 | — |
| `lib/security/csp.ts` | — | — | 5 | — |

## what the three delete

- the server reader profile: table, routes, schema, compare-and-set, conflict holds, settings pane. rust migration row 40.
- the reader theme, the face choice, the leading and width sliders, the hyphenation toggle, the three focus modes.
- the runtime's restore fields, `fresh` and `cold`, the visit hook, the reader's restore-visit arrival, boot's re-offer of every link, two writes to the reader's scroll from outside its owner, the core's imports of the notes and the resources.
- the typescript canonicalizer, the excerpt's private walker, five of six quote normalizers and two of three context rules, the python text walk, every lxml parse and write of stored html, the capture upload's slice check.

## decisions and their costs

| decision | cost |
| --- | --- |
| three contracts and an index, not one document | a reader of one must follow links to the other two for shared files |
| study is deferred | the largest measured gain in the science (retrieval with feedback, g = 0.50) is not built. the reader gets more beautiful and more correct, not more instructive |
| reader state is device state | the size is set per browser and starts again at step 0. a pane's visit lives in memory and dies with a reload |
| the html5 parser is adopted whatever the count says | a one-way migration of stored text and its dependent stores, with the app closed while it runs; a wrong one is a restore of the backup taken as it closes |
| windowed delivery and identity across an article refresh wait for rust | a large book is still one response; a refreshed article still strands its highlights until rows 17 and 33 |
| the first reviews cut more than they added | gone from the drafts: the form control and verse, the settle, marking from the cursor, the css generator and contrast gate, the durable visit, the typed identity, one pane host, block stamps. each is a cost in its contract |
| the second review added more than it cut | the coordinates gained a serializer, a placement fallback, a question asked at every display of a mark, a second proof pass and a closed app; the page gained files and lost only a rename; the position gained a revision on the visit, activations as values, three more writers to own and two prs. the three contracts are 13,800 words where the first round left about 8,600. each addition is priced where it lands |
| sidenotes inside the column's margin are cut from this pass | on a wide pane a footnote still opens in the side pane |
| no durable tests | the proof of each pr survives only as a model, hashed evidence and prose |

## not yet verified

- no count or rehearsal has run yet; of the journeys, only the position's journey 4 has run: in its first form on the base, on the emulator and desk chromium, and its forced case in the injection round. it was red. every number in the contracts about the corpus is a prediction, and the coordinates' cut rests on two of them: that no capture or transcript fragment changes in text or tree, and that every stored fragment has a fixed point.
- the specimen's dark and solar rooms have not been looked at on a handset.
- the reviews read the code; of the journeys, the present reader has been run only against the position's journey 4, in its first form and in the injection round's forced case, and it was red.
- the second round's code citations were checked against this checkout by a separate pass: none in the coordinates' review was wrong, one in the page's was stale, and of the position's none was wrong and seven were partly right; the pass found a writer that review missed, the pane canvas. the design advice was weighed, not proved.
- the position's model was rerun after its measurement: 450,591 states, ten mutations, each caught. the two traces the review claimed against the first model are two of those mutations, and the measured undo is two more. the model still has one pane, and its layout has no pixels.
- whether a restored webview keeps the history mark that makes a link fresh once is unknown until the position's journey 6 runs.

## non-goals

a study loop. css multicolumn or paginated layout. reflowed pdf or a dark pdf page. publisher css. a second text face. font personalization. a notes size separate from the reading size. volume-key paging. verse. block stamps. rewriting authored highlights. any new server table.

## amendments this makes

- **[the leaf](leaf.md)** has merged. its seven amendments are now edits inside the page's prs: the door tokens in `Leaf.module.css` (pr 3); the constant `readerType` in `Leaf.tsx`, `--reader-measure` over `--reader-column`, signs on `--reader-glyph`, and the proof row's extremes in `leaf.md` (pr 4). `.reader-display` stays the leaf's. the 14px ruling quoted in the ios focus-zoom record is history and stays as written.
- **[rust migration](rust-migration-prs.md#changes-after-the-baseline).** row 40 is retired. rows 17, 21, 33, 36, 37 and 38 are amended.
- **[reader-research/presentation.md](reader-research/presentation.md).** its claim that the android bundle remaps fonts to system stacks was wrong and is corrected in place.
- **issue records.** each pr deletes the records its journey shows resolved; each contract lists them. new: [press-second-ink-is-faint](issues/press-second-ink-is-faint.md), [study-loop-is-deferred](issues/study-loop-is-deferred.md), [pane-return-overwrites-a-newer-place](issues/pane-return-overwrites-a-newer-place.md), [two-panes-one-work-last-save-wins](issues/two-panes-one-work-last-save-wins.md).

## owner answers, 2026-12-09

1. **documents.** three contracts and one index. (a fourth, study, was planned and then deferred by answer 11.)
2. **the wire.** the text rule ships now as a second shared rust rule. windowed delivery and identity across refresh become amendments to migration rows.
3. **size.** one step, resolved per device class. step 0 is 21px on a desk and 18px on a phone; floors 19 and 14.
4. **colour.** the page follows the room. the reader theme is deleted.
5. **settings.** size only. one face. leading and measure are derived. hyphenation is held. focus dimming is deleted and the paragraph cursor replaces it.
6. **writing panes** follow the same step, floor included.
7. **face.** literata.
8. **phone paging.** a tap in the lower third turns the page; a tap elsewhere toggles chrome.
9. **coordinates.** the html5 parser, regardless of the census. (the recommendation was to let the census decide.)
10. **state.** on the device only.
11. **study.** "defer all study features; i'm not convinced of them yet."
12. **link or place.** the saved place; a link is used once.
13. **lost anchors.** a highlight that cannot be re-anchored is kept, unplaced, and listed.
14. **captures** take the dock. (superseded by answer 34.)

after the first reviews, the same day:

15. **coordinates, again.** adopt regardless, with the review's bill in view: sixteen stores, a one-time pin override, a paid reindex of every changed media. (the recommendation was again to decide after the census.)
16. **early scroll.** a scroll before the restore lands is an excursion from the saved place.
17. **public links** wear the visitor's room; with no cookie, the press.
18. **the reviews' cuts stand:** no form control or verse, no settle, no marking from the cursor, no css generator or contrast gate.

after the second round, the same day. the recommendation was taken unless noted.

19. **a slow link** is dropped by the first movement; it is pressed again to be followed.
20. **a reading pane that returns** opens at a newer place without asking. an excursion is kept and asks.
21. **two panes on one work** stay as they are: the last to move is saved. the review refused to ship without a fix; it is [recorded](issues/two-panes-one-work-last-save-wins.md).
22. **a duplicated tab** does not follow its link.
23. **the solar's marks** hold Lc 13 against its paper; no second ink.
24. **the folio** reads minutes, and no percent.
25. **a pdf does not turn.**
26. **`k`** is the cursor's in a book and an essay, and the player's in a talk and a pdf.
27. **an unplaced mark keeps its last span;** placed is asked where its words are shown, and never stored. no schema change. (the recommendation was a nullable column. the option first offered, a zero-width span, is refused by the table's own check and was withdrawn.)
28. **the cut** runs with the app closed and waits on any family it cannot prove.
29. **surroundings.** the words are trusted where they still sit or occur once.
30. **a changed capture or transcript** stops the cut and reopens the contract. read since as text or tree: the new serializer respells nearly every one (`it&#x27;s` becomes `it's`), and a respelling is rewritten in place. the owner confirmed that reading on 2026-12-09.
31. **the stored profile** is dropped, not carried into a step.
32. **find** paints and does not move when its source changes.
33. **the core's edge is cut** after all. (the recommendation was to leave it.) a capture keeps its list of highlights. (its dialogs stay too: answer 34.)

on 2026-12-10, after the x posts plan ruled the capture pane deleted:

34. **the capture rows,** the position's 1, 4 and 5, all of which build on the capture pane, are cut: "cut all three." the recommendation. the capture pane gains no find, ribbon or dock and is not rewired; the surviving rows carry its body across by the smallest change that keeps it working until the x posts cut deletes it. there is no shared pane hook.
