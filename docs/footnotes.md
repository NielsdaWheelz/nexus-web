# footnotes: the number and the words

**promise.** a footnote in the connections pane is its number and its words, once each. press the number in the page and the pane shows the note. press the number on the note and the page shows where it was called. nothing else is printed, and a press waits on nothing.

**status.** the owner approved the [specimen](https://claude.ai/artifact/BS3GxYp2mR9RzAULRG3gh1) and requested landing after reviewing the open gates. macbook qualification used product commit `473083b6e` and integrated main `aac860eb2`. the [code budget](issues/footnotes-code-budget.md), [latency gates](issues/epub-full-note-latency.md) and [installed offline upgrade](issues/footnotes-offline-upgrade.md) remain open. owner answers are marked **(owner)**.

**scope.** source-reference rows in the reader's connections pane (`media/[id]/evidence`), their chip, their wire and the read that feeds them. out: the public share reader's note dialog, the capture pane, note extraction, the menus rewrite, the fold.

**goals.** (1) one row per note, mark and words once. (2) a press on a call shows its words inside 400 ms, every sample. (3) the author's notes and the librarian's citations are told apart. (4) less code: a note is drawn today by about 210 lines in three places (`SourceNote.tsx`, `ResourceOutlineSourceRow`, `rootItem`); it ends under 70 in one, and the read adds about 80 to the store. that is net negative. it is not fivefold.

## why today's row fails

*the iliad*, note 1, as the pane prints it:

| printed | what it is | where |
| --- | --- | --- |
| `no text · Fitzgerald, Ford` | the row's subject is the call, which has no words; then the book's credits | `reader_evidence.py:169`, `ResourceBody.tsx:43`, `evidence/model.ts:77` |
| `source text · 1` | a button that fetches the body; `1` is its mark | `evidence/SourceNote.tsx:58` |
| `The Iliad · Fitzgerald, Ford` | the body, drawn as a second resource row titled with the book being read | `ResourceOutlineRow.tsx:160` |
| `1 The immense story…` | the body's html, its mark included | `SourceNote.tsx:104` |
| `1` | the body's own label | `ResourceOutlineRow.tsx:166` |
| `view in source` | a link to the body's home | `SourceNote.tsx:118` |
| `The Iliad · 1` | the outer row's source and location | `ResourceOutlineRow.tsx:230` |

the mark is printed four times, the title twice, the credits twice. the words are behind a press and a request that takes [254 to 707 ms at the server](issues/epub-full-note-latency.md). when a press on `¹` opens the pane, nothing marks the row it opened for: `data-active` has no style.

cause: a note has resource identity (`reader_apparatus_item:{id}`) so that it can be linked and cited. the pane draws it as a generic resource, which prints every attribute a resource can have, and draws the stored shape (call → edge → body) as two rows. the server attributes a body to its source only when that source is the book being read (`reader_apparatus.py:532`), the one case where saying so is noise. one chip counts the author's notes and the librarian's citations of the book together (`evidence/model.ts:29`, `:43`).

## words

| word | meaning |
| --- | --- |
| call | the mark in the running text: `¹`. stored as a `*_ref` apparatus item. |
| body | the note's words, where the book prints them: `footnote`, `endnote`, `sidenote`, `margin_note`, `bibliography_entry`. |
| note | a call and its bodies in authored order. what a row shows. a body nothing calls is a note with no call. |
| owner | the apparatus item a row stands for: the call, or the body nothing calls. |
| mark | a call's or a body's printed label, less brackets and a closing `.`, `)` or `:`. `[12]` and `12.` are both `12`. |
| home | a body's own place in the book. |
| footnote | any note the author attached: all five kinds, bibliography citations included **(owner)**. |
| citation | a place where a librarian answer cited this book. |

## rules

1. **one note, one row.**
2. **the mark is printed once,** hung in the gutter. a body whose own mark is the same does not print it. a body whose mark differs keeps it ([caesar's `27` calls `37.`](issues/epub-caesar-source-note-number.md)). a mark longer than three characters is not hung: the type sign stays and the body prints whole.
3. **a row states nothing its host states.** in a book's own pane: no title, no credits, no location.
4. **the words are held before the press.** three things want a note's words: the reading place at rest (the owners within one viewport of it, pane open or shut), a shown row at rest, and a press on a call. rest is 150 ms, the list's own number. a press where the place has rested waits on nothing ([reader](reader.md) rule 3).
5. **the mark is the row's one link and goes to the call (owner).** a note with no call goes home. a call the page cannot place has no link, as any such row.
6. **a press on a call opens the pane at its note (owner):** the pane opens, `footnotes` is switched on if it was off, the margin view holds while the call is on screen, and the row is armed. on a phone the pane is the full screen, as today.
7. **footnotes are listed in `all` with everything else (owner).**
8. **`footnotes` and `citations` are two chips (owner).**
9. **shown words are the publication's.** the server sends a body whole and states both marks; the row hangs one. a note with no body the server can give reads `this note’s text is missing.` and its mark still works.
10. **a note runs its full height (owner).** the [fold stays deferred](issues/connections-quote-fold-deferred.md).
11. **one owner of the read.** the media annotations store owns the map, so it owns the notes. no row fetches.

## the machine

each owner, in the store ([Notes.tla](models/Notes.tla)):

| state | in `notes` | row shows | leaves by |
| --- | --- | --- | --- |
| none | no entry | the pending rule | **want** → wanted. the only state a row or the place can want from |
| wanted | `loading` | the pending rule | **flush**: the turn ends; every wanted owner leaves in one request, 32 to a chunk → flying |
| flying | `loading` | the pending rule | **answer** → held, whether or not the answer names it · **fail** → failed |
| held | `ready` | the words, or rule 9's line when there are none | — |
| failed | `failed` | the house failure line with `retry`; `the text changed.` for a changed publication | **retry**, a press → wanted |

**epoch.** notes belong to one accepted map of one binding. the store's epoch moves when `bind` changes the mounted publication identity or apparatus/edition stamp, and when an accepted map's identity differs from the one before. then every owner is none. metadata and navigation can reload a mounted document under the same identity and stamp. a map for a newer publication cannot supply notes until that publication is mounted. a request carries the map's identity and remembers its epoch; an answer from another epoch is dropped. requests ride their own abort controller, aborted when the epoch moves and never by the map's read, which aborts its own on every start.

**a changed publication.** the first live `E_READER_CONTENT_CHANGED` fails the request's owners and starts one map reread. other chunks can fail without restarting it. new passive wants against that stale map settle as failed without a request. a new identity moves the epoch. against the same map a press can ask again, but only after the reread finishes can a press authorize another reread.

**landing.** an answer replaces `state.notes` and nothing else. it does not run `project`, which would re-place every root and repaint the page's marks.

checked with tlc 2.19, three owners, two epochs, two repair tickets per epoch, and single-owner abstract chunks: 647,193 states, 48,944 distinct, no error. a second run admits two owners in one chunk and examines 25,317 states, 2,832 distinct, with the same invariants and liveness properties.

| invariant | says | the mutation that breaks it |
| --- | --- | --- |
| `OneFlight` | an owner is in the air exactly when one request of this epoch carries it | an owner wanted while flying · a failure or abort that forgets its owners · an owner the answer omits left flying |
| `OwnWords` | held words belong to the publication on the page | a stale answer kept |
| `Quiet` | without a press, an epoch asks for an owner once | a row that wants a failed owner by itself |
| `OneRepair` | a stale repair ticket starts one map read | another chunk restarts the repair |
| `PressAfterStale` | a stale epoch sends only explicitly pressed owners | an unseen row bypasses the stale gate |
| `Settles` (liveness) | a wanted owner is answered, fails, or its epoch ends | — |
| `RepairSettles` (liveness) | a map repair finishes or its epoch ends | — |

the model checks abstract chunk interleavings and assumes a fair response or failure. it does not prove the latency budget, the edition transport, or account behaviour.

**list rest.** observed motion restarts the note timer and preserves the one-second layout deadline from that motion. a due timer waits for a frame to publish eligibility. pending scroll offsets take precedence over a due timer. after 150 ms the frame can admit passive note reads, and after one second it can lift height reservations. a call press bypasses the list clock. tlc checked 534 distinct states. ignoring pending offsets admitted a premature read, and releasing layout at note rest lifted the hold early. the model assumes timers do not fire early and treats equal sampled offsets as no observed movement. [list rest model](models/EvidenceListRest.tla)

## capability and content

```
  1  The immense story of Homer’s reception is very well told in
     Howard Clark, Homer’s Readers: A Historical Introduction to
     the Iliad and the Odyssey (Newark, 1981).
```

each designer fixes the content inside the schema and signs the journeys that show it. the typographer's and interaction designer's column is the specimen's second drawing.

| part | designer | good is |
| --- | --- | --- |
| **mark** | typographer | in the leading column, in place of the type sign. the reading face, lining tabular figures, `--ink-muted`, `--ink` on hover. it takes the body's size, line height and top padding, so the two share a baseline by construction. it ends 6 px short of the column's edge and runs left into the row's gutter: the rows bleed through the list's padding and carry it themselves, inside `.outline`, so nothing clips it. `.outline` is not padded; every outline in the app shares it. the target is the column's: 44 px on a coarse pointer. |
| **body** | typographer | the excerpt's type rule, exactly as a quote in the same pane, in `--ink`: 16 on 21.6 in a desk margin, the reader's own 18 on 27 on a phone. book form inside a note: no gap between paragraphs or bodies; all but the first indented 1em. the hung marks separate notes. a raised or lowered figure in a body takes no line height, so it cannot deepen the first line and move the baseline. |
| **withholding** | typographer | a pure function. when a body's mark equals the call's and the body's first token, less the same punctuation, is that mark, the token is not printed. otherwise the body prints whole. the body's mark is the extractor's (`html_apparatus.py:5467`), so `1.5 million` is safe and the row guesses nothing. |
| **armed row** | interaction | the house's armed row: `--surface-2` and a 2 px inset accent bar (`Collection.module.css:100`), painted from the list's edge so a hung mark sits on it. the specimen draws the bar at the column's edge; this rule moves it. it arms the pane's current row of any kind: one current row, one look. |
| **beside the call** | typographer | in the margin a row's first line is centred on its passage's line, as a quote's is today. a call is a raised figure and its own box is not its line: the line is read from the text just before the call when the two share a line, else from the call. |
| **chips** | interaction | `highlights · footnotes · citations · links · librarian links`. footnotes keeps `NotebookTabs`; citations takes `MessageSquareQuote`, a new `Icon.Citation`. five fit one row at 360 px (about 253 of 336). |
| **menu** | interaction | the row's menu gains `go to note`, first and alone in its section, under the `Locate` glyph: the reader moves to the first body's home. it is absent when that is where the mark already goes. |
| **links in a body** | interaction | act as links in the page do. today's binding is kept. |
| **words** | content | `footnotes`, `citations`, `go to note`, `this note’s text is missing.` the row and its tick on the map rail are named `footnote 1`; today both say `Passage`. the tick has no preview. the rail's word for it is `footnote`, not `citation`. |

## contracts

**wire.** the revision follows `edge.py:35`: it moves once a release, in the first merged change that breaks the released client. pr 1 breaks nothing. pr 2 does (a route goes), so it carries the bump unless one has landed since the release. pr 3 rides it or bumps by the same rule.

```
pr 2  GET /media/{media_id}/reader-notes?expected_identity=&ids=      1..32 owner ids
        → ReaderApparatusDetailOut[]    one per owner found, in the order asked.
        an id that owns nothing here, or lies outside a scoped reading, is absent.
        E_READER_CONTENT_CHANGED as today.
pr 2  GET /media/{media_id}/reader-apparatus/{item_id}                 deleted
pr 2  ReaderEvidenceCountsOut, ReaderEvidenceOut.counts                deleted: nothing reads them
pr 3  ReaderEvidenceSourceReferenceOut   location_label → mark (stated for every owner; today only
        with an attribution, reader_evidence.py:179); label reads `footnote 1`; excerpt deleted
pr 3  ReaderEvidenceSourceTargetOut      gains mark: the body's own label, or null. never the kind-name
        fallback the item's label takes today. item.ref, content and resolution remain
pr 3  ReaderEvidenceOut.apparatus_source and the nested generic row fields      deleted
```

`content` stays the union it is: `Html | Text | Unavailable`.

**downloaded editions.** one file per owner, with the name and shape it has now (`pin_publication.py:554`): the old route's path as an opaque key, one `ReaderApparatusDetailOut` as the body. saved books keep working and `routes/pins.py` is untouched. pr 3's field changes reach new pins only. a book saved before it has no `mark` on its roots or its notes: missing is null. its row shows the type sign, prints the body whole and keeps its old name.

**server.** `get_reader_apparatus_detail` becomes `get_reader_notes(ids)`: one admission, one publication check, one fragment index, one query for the asked owners' targets, one pass of `_source_body_html` over them. the route and the pin are its two callers. pr 2 also deletes both counts computations. pr 3 sends the root's mark and label without an excerpt, omits the map's attribution, and uses the root label without a tick preview. a pdf call's native link can cover nearby prose, so its mark requires exactly one bracketed number in the retained label. home uses the returned resolution in the current reading; the target keeps its ref for row identity and the pin's dependency scan.

**client.**
- `media/[id]/annotations.ts`: `MediaAnnotationsState` gains `notes: ReadonlyMap<string, Section<Targets>>`, keyed by owner ref, in the `Section` union the file has. the store gains `wantNotes(refs)` and `retryNote(ref)`, the machine above, and the edition read beside the map's (`overlay()` at the time of asking; one local read per owner). `project` carries `notes` through. failures pass through the map's own handler. no module state.
- `evidence/model.ts`: `near(roots, doc, structure, viewport)`, pure: the source-reference owners whose extent starts within one viewport span of the viewport. a pdf owner's start is its page's. the margin's measure (`EvidencePane.tsx:203`) calls the same span test.
- `MediaPaneBody.tsx`: one effect wants `near(…)` when the viewport has rested 150 ms; `openEvidence` wants the pressed owner at once.
- rows: a source-reference row wants its owner once it is `shown` and the list reports it settled. the evidence row reads `outline.settled` itself; the shell's `rested` (`ResourceOutlineRow.tsx:387`) is private. a hidden or measuring row asks nothing (`EvidenceRow.tsx:57`), and neither does a fling.
- `evidence/Note.tsx` (pr 3) replaces `SourceNote.tsx`: a function of one owner's `Section` and the call's mark. it draws the bodies in book form, withholds the mark, binds links as today. no disclosure, no fetch.
- `ResourceOutlineRow.tsx` (pr 3): `Presentation` gains `marker`, drawn in the bullet in place of the type sign. the bullet is already the row's link to its activation, and stays the shell's button when there is none. `ResourceOutlineNoteRow` replaces `ResourceOutlineSourceRow`. the shell is otherwise unchanged.
- `lib/margin/useMarginLayout.ts` (pr 3): a row with no `<mark>` is centred by its primary's line height. a block has no line rect, so this is a line-height read beside the existing test (`:136`). the pane's measure (`EvidencePane.tsx:209`) hands a source reference the line of the text before its call, not the call's raised box, which sits 6 to 7 px high (the designer's estimate).

**composition.** route and pin → `get_reader_notes` → sql. host → store → pane → row → `Note`. the store is constructed once per media pane, as now; rows receive state and two verbs.

**the 400 ms.**

| press | waits on | budget |
| --- | --- | --- |
| where the place has rested | the pane's open and the row's paint | no request for the pressed note |
| before the place has rested | one request, sent in the press's own turn | 200 ms at the server, 200 for the network and the paint |

a rest's request has no reader waiting on it. it shares the gate because a press can ride it. a press before the map has landed names no owner: its row asks when the map lands and it has rested. no budget covers a book still opening.

## boundaries

serial: prs 1 and 2 both edit `annotations.ts` and `evidence/model.ts`.

| pr | does | files | starts |
| --- | --- | --- | --- |
| **1 the chip** | rule 8. client only: no server, no wire | `evidence/model.ts` (`Filter` declared here, no longer `keyof` the wire's counts; `FILTERS`, labels, glyphs, `factFacet`, `facets`, `markerFacet`, `revealFacet`; `rootCounts` deleted), `EvidencePane.tsx` (the totals literal), `annotations.ts` (the tick's tone; the dead counts line), `lib/ui/icons.tsx`, `lib/documentReader/chrome/MapRail.tsx` (the word) | now **(owner)** |
| **2 the read** | rules 4 and 11, the machine. the row looks as it does today and opens with its words held | `services/{reader_apparatus,reader_evidence,reader_document_map,pin_publication}.py`, `api/routes/reader.py`, `schemas/reader_document_map.py`, `api/edge.py`, the generated wire; `annotations.ts`, `evidence/{model.ts, SourceNote.tsx, EvidenceRow.tsx, EvidencePane.tsx}` (two props and the span test), `MediaPaneBody.tsx` | now **(owner)**; after pr 1, by this plan |
| **3 the row** | rules 1, 2, 3, 5, 6, 9 | `services/{reader_evidence,reader_evidence_markers,reader_apparatus,reader_document_map}.py`, the schema and wire; `evidence/{SourceNote.tsx → Note.tsx, EvidenceRow.tsx, EvidencePane.tsx, EvidencePane.module.css, model.ts}`, `annotations.ts`, `components/resources/{ResourceOutlineRow.tsx, ResourceOutline.module.css}`, `lib/margin/useMarginLayout.ts`, the menu's one row, `api/edge.py` if the bump is its | last **(owner)**. the specimen is approved. page-4 and menus had not merged when the owner asked for the whole plan (2026-12-10), so pr 3 is built on main as it stands, `go to note` joins the menu the row has now, and the second to land resolves |

**in flight** ([reader](reader.md) rule 2: the second to land resolves). `reader/page-4-size` edits `EvidencePane.tsx`, `useEvidenceWindow.ts`, `MediaPaneBody.tsx` and, uncommitted, `lib/ui/icons.tsx`. `reader/coordinates-2-quote` edits `MediaPaneBody.tsx`. `feat/menus` is its plan and models so far; its pr c will rewrite `ResourceOutlineRow` and `EvidenceRow` and merge the bullet's menu with `…`, and will carry `go to note` into that menu. the apparatus (`docs/apparatus.md`, a plan not yet on main) shares `EvidenceRow.tsx`, `EvidencePane.tsx`, `model.ts` and `ResourceOutlineRow.tsx` on the same rule.

each pr deletes what it replaces and passes alone. pr 1 is about even. pr 2 adds the machine and removes the row's read and the counts. pr 3 removes the disclosure, `ResourceOutlineSourceRow`, `rootItem`, and the `sourceText` set with its saved-view field and effects. 2 and 3 together are negative, or pr 3 does not merge.

## proof and delivery

red, green, refactor, delete: journeys run through `./scripts/lab` in a dedicated checkout, are hashed outside scratch and deleted before merge; `./scripts/test` runs on the cleaned head. the house keeps no test suite, so nothing is kept but the model.

**specimen, before pr 3 (owner).** today's row; the new pane in each room at 360 (a phone), 552 and 832 px; the states; the mark in detail; the pane beside the page. the owner approved the specimen. live checks use 720 px in place of 832 px (owner), the desk's companion maximum.

**gate, pr 2's first commit.** `get_reader_notes` for 1 owner and for 32 answers within 200 ms at the server, cold and warm, on *the iliad*, alter's hebrew bible, a pdf with numbered citations and a web article with an embedded post. the 64-owner chunk missed, including after the bounded query of 2026-11-30 (the asked targets' html only, 1.8 kB against 383 kB; withdrawn then for an unrelated hash difference). ordinary 64-owner reads on the large epub took 133 to 194 ms. the article checks its viewer-specific x manifest from the canonical text plan without loading bodies. if 1 owner still misses, return the server result to the owner. the supervisor authorized finishing the client for review if the article still misses.

| # | pr | acceptance | red today |
| --- | --- | --- | --- |
| 1 | 1 | a book with footnotes and three librarian citations: two chips, two counts; switching `footnotes` off leaves the three; a press on `¹` switches it back on. five chips sit in one row on a handset | one chip, one count |
| 2 | 2 | pane shut, the place at rest, press `¹`: the row has its words inside 400 ms, every sample, desk and handset. no request carries the pressed owner after the press | a request after the press |
| 3 | 2 | arrive at a new place and press at once: words inside 400 ms, every sample | 254 to 707 ms at the server |
| 4 | 2 | page through a chapter of notes with the pane shut: one request per rest, none for an owner already held. fling through `all`: none until the list rests | one request per press |
| 5 | 2 | a downloaded edition, saved before this pr, with the network off: journey 2, no request | — |
| 6 | 2 | the publication changes under a request in the air: the old answer is not shown. the server refuses a stale identity: one map read follows, then nothing until a press | — |
| 7 | 2 | add a highlight while notes are held: no note is asked again and the page's marks do not repaint for an answer | — |
| 8 | 3 | *the iliad*, margin view: the row beside call 1 reads `1` and the note. the mark appears once. no title, credits or location. *Homer’s Readers* is italic. mark and first line share a baseline to the pixel, and the first line is centred on the call's line within a pixel. photographed as the specimen | the mark four times |
| 9 | 3 | press the mark: the page shows the call. a modified press forks a pane as any link does. press `¹`: the row is armed | two links, neither on the mark; no armed row |
| 10 | 3 | the menu's `go to note`: the reader is at the body's home | `view in source` printed on the row |
| 11 | 3 | a link inside a body opens as it would in the page | only after the disclosure |
| 12 | 3 | `all` and the margin, two hundred footnote rows: a held row never changes height; a row not yet held grows once | each row grows on a press |
| 13 | 3 | a missing body: rule 9's line; the mark works. caesar's `27`: the gutter reads `27`, the body opens `37.`. a pdf's `[12]`: the gutter reads `12`, once. a note opening `1.5 million`: printed whole. `(Clark 1981)`: no hung mark. the rail's tick reads `footnote 1` | `no text`; `Passage` |

## decisions and their costs

| decision | cost |
| --- | --- |
| a press opens the pane (owner) | on a phone the page is covered to deliver one sentence |
| footnotes stay in `all` (owner) | alter lists 12,040 rows beside the reader's own. the chip is the relief |
| no fold (owner) | commentary-length notes crowd the margin and sit below their lines |
| every author's note is a footnote (owner) | a bibliography citation sits under a chip named `footnotes` |
| two chips (owner) | none found. a pane's hidden set lives for one visit (`paneReturnMemento.tsx:197`) and no build outlives it, so no saved view carries the old meaning |
| the host wants notes at every rest | one request per rest in an annotated book, though most notes are never pressed |
| each request carries at most 32 owners | a dense viewport can take two or more requests per rest. 64 leaves too little room in the server budget |
| passive requests follow 150 ms of list rest, height reservations last 1 s | layout can keep a reserved height after a resting row has its words. one clock publishes both milestones |
| an embedded article is fenced by the canonical text plan | the plan still reads the viewer's manifest. the note read can skip materializing the article's units |
| notes are read by id, not by chapter or with the map | the host decides what is near. a chapter read would be cacheable and would change every saved edition. bodies in the map would add megabytes to a read that is already 25 mb for alter |
| the row trusts the extractor's mark | a note that opens `1 Samuel` and was labelled `1` loses its first word, as it is mislabelled today. the repair is the extractor's |
| a body is set as a quote is | on a phone a note is 18 px on a 290 px measure: about thirty characters a line |
| book form inside a note | a second body reads as a second paragraph |
| the margin centres every row's first line | link rows beside the page move a few pixels |
| a call's line is read from the text before it | one more range read for each footnote row in a measure. a call that opens a line, and a pdf's call, keep the call's own box and sit a few pixels high |
| every current row is armed, not footnotes alone | highlight, link and librarian rows gain a wash and a bar they never had |
| the rows carry the list's gutter | the armed wash and the row's focus ring span the pane |
| edition files keep the old route's path as their name | a name outlives its route. renaming it would re-cut every saved book |
| the counts leave the wire | none found: no client, apk or extension reads them |
| the row keeps the shared shell | the footnote and menus changes meet in `ResourceOutlineRow`. the second to land carries `go to note` into the resulting menu |
| three serial prs | the row, the part the owner asked for, lands last |
| the mark's ink is `--ink-muted` | the room's rubric would be handsomer and would spend a colour nothing else uses yet |

## considered and rejected

- **a card at the call.** rejected by the owner.
- **a read per row** through `usePaneFreeServerValue`. it is the house's read, and it would send one request per mounted row, each paying the full cost.
- **slicing bodies from the mounted text.** the body is often on the device already. a part of a book, a pdf and a far chapter are not, so it would be a second path.
- **a cache module beside the store.** a second owner of what the map's owner already knows how to bind, refresh and read from an edition.
- **guessing the mark from the body's text.** it strips `1.` from `1.5 million`. the extractor already states the body's mark.
- **widening the gutter for long marks.** body edges go ragged from row to row.
- **`open in notes`** as the menu's word. `notes` already means the reader's own.

## non-goals

a card or hover preview. the fold. the public share reader. the capture pane. the [downloaded shelf reader](issues/offline-reader-lacks-source-apparatus-inspection.md). any extraction defect. new menu machinery. a tone of its own for footnote ticks on the map rail.

## records

- [epub full note latency](issues/epub-full-note-latency.md): pr 2's gate is its measure. it closes on journeys 2 and 3.
- the read and row together still add code. [footnote code budget](issues/footnotes-code-budget.md)
- the installed offline update from a pre-read edition awaits a live replay. [offline upgrade](issues/footnotes-offline-upgrade.md)
- [connections quote fold deferred](issues/connections-quote-fold-deferred.md): unchanged; rule 10 leans on it.
- [reader document map repeats mounted evidence](issues/reader-document-map-repeats-mounted-evidence.md): prs 2 and 3 take four fields from each note in the map.

## owner answers, 2026-12-09 and 12-10

1. you press `¹` with the side pane shut: **the pane opens and scrolls to the note**, as today.
2. `all` on a book with two thousand footnotes: **they are listed**, as today.
3. you press the number on a note: **the page goes to the superscript.** the note's own place moves to the menu.
4. nine hundred footnotes and three librarian citations: **each gets its own chip**, `footnotes` and `citations`.
5. a page of paragraph-long notes: **print whole.** the fold stays deferred.
6. `(Clark 1981)` and its bibliography entry: **under `footnotes`.** five chips.
7. three worktrees are rewriting these files: **the chip and the read now, the row last.**
8. the look: **specimen first.**
9. the specimen: **approved. implement the whole plan now.**

## review

adversarial review, 2026-12-10, a fresh opus reader against the source at `821835309`: **HOLD.** each defect was checked against the source before it was folded.

| defect | remedy here |
| --- | --- |
| identity had the wrong owner: `refresh` does not rebind | the epoch |
| the map's read aborts the store's one controller, stranding note requests | their own controller |
| an absent id had no state; a failed owner could be wanted in a loop | absent is held; failed leaves by a press; `Quiet` |
| an answer through `project` re-places 12,040 roots and repaints the page | landing |
| the wire revision moved in the wrong prs | `edge.py`'s rule |
| missed consumers: the capture map's counts, the pin's key and route type, the rail's label and preview | contracts; downloaded editions |
| prs 1 and 2 were not disjoint; the in-flight branches were misdescribed | serial; in flight |
| journey 2 failed by design on a phone, where the list is `all` | journeys 2 and 4; rows want at rest |
| the 400 ms had no budget, no settle time, no pdf rule, no repair | the 400 ms; the gate |
| withholding stripped `1.` from `1.5 million` and missed `[12]` | the extractor's mark |
| glyphs came from a specimen scheduled later; kept tests had no runner; `mark` was gated on attribution | the specimen is drawn; nothing is kept; contracts |

a confirm pass on this text found the eleven remedied and two gaps, both folded: a row at rest must also be shown, and a book saved before pr 3 has no `mark`. it also corrected four details: `Filter` was typed by the wire's counts, the body's `mark` must skip the kind-name fallback, the margin change needs a line-height read, and two starts were credited to the owner that are this plan's.

the designer's sheet for pr 3 (2026-12-10) found one more: the margin took a call's line from the call's own raised box. it is folded under *beside the call*, with the sheet's three additions (every current row arms; the rows carry the gutter; raised figures take no line height) and their costs.

unchecked by the review: all timing, the chip widths, and the model run (no runtime). the designer found three more in the drawing: the arrival was unstyled, the margin top-aligned a note's line, and the gutter clipped a hung mark.

**pr 1, 2026-12-10.** four opus readers (contract, behaviour, cut, proof), each finding tried by a skeptic: seven found, none stood. the contract and cut readers found nothing. what the proof readers found true and outside the range is carried forward: the cost of two chips was overstated here (corrected above); the touch timings ran in desk chromium, unthrottled, and the first probe put one reveal at 431.5 ms on a path pr 1 does not touch, the phone's pane reopening; red evidence was not hashed and the journeys' sources were not kept. pr 2's proof times the press from a shut pane on the handset, records the commit and the presented frame, hashes red and keeps the journeys' sources beside the evidence.

**read and row, 2026-12-10.** adversarial source review found duplicate stale map repairs, a generation-only bypass for a web article's manifest fence, a mismatch between the mounted document and newly accepted map, and passive note reads during motion inside a stable overscan window. the repairs coalesce stale chunks, compare the complete authorized identity, retire notes on a binding mismatch, and publish the note-rest milestone 150 ms after the last list motion. the same clock keeps the existing one-second height reservation. review also found a quadratic marker scan on first open and an already-admitted target reread. the placement pass indexes pdf markers and measures each extent once. the note response carries the admitted target resolution and ref in place of generic nested-row metadata.

## qualification, 2026-12-10

macbook lab `20261210-104628-3e0bebd2d86d` exercised product pin `4276c0dda` through the reader's normal entry points. the temporary journeys and their hashed evidence were stored outside the checkout for qualification. the negative controls found duplicate note words, no body-home menu, a call-line error of 41.9 css px and passive reads during wheel motion. the finite model and seven mutations exercised the state machine independently of the browser.

the live specimen covers both rooms at 360, 552 and 720 px and the desk beside a page at 1440 px. it includes the predecessor at 552 px and records the resting, hover, focus and armed states and the mark on fine and coarse pointers. the no-link specimen uses a real imported note with a valid unanchorable map resolution supplied by the harness.

desktop chromium verified the independent chips, scoped owner omission, stale siblings and explicit retry, stable highlight marks, the row’s mark and words, call and home navigation, modified press, body links, height stability and edge marks. the row uses imported test publications for those checks. a focused chromium run with the exact list hook saw 23 trusted wheel events and 31 owner requests after 154.4 ms of rest. `473083b6e` passed the full-app trusted wheel case, four closed-pane rest batches with zero on return, and the three published librarian citation records remaining visible after hiding footnotes. the full-app wheel replay admitted 53 new owners in two batches beginning 177.6 ms after the final scroll.

the second macbook lab `20261210-114551-87e4a7478313` verified that a held successful note reply cannot land across a real generation change. it imported the actual iliad and verified its first note's single mark, italic phrase, shared baseline and call-line alignment within 0.25 css px. the android emulator delivered words with the row on ten presses, with five 400 ms misses and one duplicate request following a same-publication reload. `473083b6e` preserves held and in-flight notes when the publication identity and apparatus stamp match. the exact predecessor reproduced the duplicate in the transport table. the repair passed all 16 cases, including true generation, stamp and edition changes.

the same-stamp android replay showed its held words at 337.9 ms with zero owner requests. one sample completed. the independent `473083b6e` browser lab `20261210-123849-d976d1e2a547` passed all three follow-ups. a successful old reply stayed invisible across a real generation change. a delayed body in `all` grew once, from 28 to 92.375 css px. the mounted pdf printed `12` once in its gutter, and the mark's keyboard action and the row menu moved between the call and home.

the offline lab prepared and verified both origin-bound android builds. its last attempt stopped at the predecessor's sign-in handoff before any offline assertion. a previous lab reached a ready edition on the predecessor before its upgrade harness failed. the offline issue records the boundaries and the exact installed replay still needed. [offline upgrade](issues/footnotes-offline-upgrade.md)

the [latency record](issues/epub-full-note-latency.md) keeps the timing samples and their preconditions. the server's 150-note fixture missed seven times. desktop presses with an accepted map met the 400 ms budget in the corrected run. an earlier press at 705.8 ms landed before the map was accepted and is retained in the same record.

the clean `4276c0dda` and `473083b6e` checkouts ran `./scripts/test` on macbook through the android and extension web builds, generated wire and citation comparisons, rust, and python checks. the authored-helper byte comparison failed at the known arm64 host boundary. the exact artifact comparison passed on x86_64 linux. a separate `4276c0dda` macbook checkout passed the remaining lint, web and extension typechecks, and migration checks at head `0367`. `473083b6e` passed its changed-file lint and web and extension typechecks. the first macbook browser lab removed its owned runtime, and the 102 independent evidence hashes matched on reopening. the detached browser checkout was removed after macbook's reboot released docker's handles. [helper byte check](issues/helper-bundle-is-reproducible-on-one-platform.md) [checkout cleanup](issues/lab-rehearsal-docker-open-files.md)
