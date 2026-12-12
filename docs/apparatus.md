# the apparatus: every quote is a door

**promise.** a quote anywhere in nexus opens its book at those words. beside a book, each entry says first which words it is about. what the librarian marked is in pencil on the page, and its switch hides it. a long quote is cut by lines and opens over its neighbours, moving nothing.

**status, 2026-12-11.** seven slices have local implementations. the production census skipped the eighth. browser arrival, physical page turn, reader timings and the 20 physical first-scroll trials passed. the owner deferred speech and accessibility checks for this pass.

the plan was written against main `821835309`. the owner approved the [prototype](https://claude.ai/artifact/MkXEhU5ovA5NJFQcLfaWXJ). the costs record where the design changed. owner rulings are marked **(owner)** and listed at the end, along with the changes from three reviews.

**scope.** the reader's connections pane and its page; the places a saved quote is drawn in a row, a note, an answer, a card; the librarian's link tool; the read that feeds the pane. one wire field. no table, no migration. out: captures (`x/captures`), the public reader, search rows, the palette's drawing, slips, footnote rows (the footnotes plan, branch `feat/footnotes`, owns them).

## what is wrong

- **an entry hides its subject.** a citation or librarian row draws the far end only (`evidence/EvidenceRow.tsx:115-131`). the near end is coordinates (`reader_evidence.py:316`).
- **the page is mute.** only highlights are painted (`media/[id]/annotations.ts:164`). a cited sentence looks like any other; on a phone it cannot be found.
- **a quote is mostly a dead end.** three blocks wrap the selected words in a link (`ResourceOutlineRow.tsx:198`, `CardsPaneBody.tsx:254`, `ReferenceFigure.tsx:98`), named `open …`, so a screen reader never hears the quote (`ResourceOutlineRow.tsx:191`). four draw the whole capture and link something else. a highlight in an outline row or in find opens `/highlights/<id>` (`localResource.ts:36`).
- **arrival does not point.** arriving at a highlight or a passage scrolls and paints; its entry stays dark (`MediaPaneBody.tsx:620-650`, `:674`).
- **rows grow under the eye.** a row shows a compact excerpt, then swaps in the full one (`ExcerptDisclosure.tsx:91`). nothing is clamped.
- **the librarian signs your name.** it links words only by first making a yellow highlight (`tools/writes.py:387`, `:435`). a link on a passage inside a work is not read by that work's map (`resource_graph/order.py:25-32`).

## words

| word | meaning |
| --- | --- |
| passage | saved words with one address: a highlight, a `passage_anchor`, a cited span. |
| entry | one row of the connections pane. |
| near, far | an entry's end in the work being read; its other end. |
| extent | where near words lie in the mounted text: a range, or a pdf's quads. a page with no quads and a time range are not extents here. |
| lemma | near words on one line: opening words, `…`, closing words. |
| gloss | what the entry says about them: your annotation, the librarian's reason, `cited in`. |
| pencil | the librarian's mark on the page. |
| door | where a drawn passage leads: its words, in its source. |
| lift | a clamped passage opened whole over what is below it. |
| marked | the pane's one active row, as a footnote's (`data-active`). |

## rules

1. **a quote is a door.** a drawn passage is text, never a link. a press on it that leaves no selection follows its door in this pane; shift forks a pane. its host draws one short real link to the same place (the row's bullet or title, a card's source line, a figure's attribution), and that link carries the name. a table excerpt or a source that cannot be opened has no door and says why, as today.
2. **your highlight opens its book (owner).** the three link sites that still open `/highlights/<id>` (an outline row with no reading, the outline's controller, find) open the source at the words. the highlight's pane is the link only when the source is authored and not on this device. `annotate` and `#annotation` are unchanged.
3. **arrival points (owner).** when a followed link lands on words an entry is about, that entry is marked and its facet shown. where the pane presents as a column, the pane opens. as a sheet or full screen, it stays shut. a reload reveals nothing.
4. **an entry leads with its near words.** a highlight's entry leads with its quote: a lemma in the margin view, clamped in `all`. a citation's or a librarian link's leads with a lemma in both views, then `]`, then its gloss. an entry whose extent equals the one above it prints `]` alone. no extent, no lemma.
5. **a press on a lemma shows the words.** on screen: they are painted and nothing moves. off screen: a jump, as a map tick; the saved place holds.
6. **ink follows the hand, and marks never compose** ([page](reader-page.md)). yours is the fill. pencil is drawn once per extent, for entries that hold a librarian's fact (its citation, its link; a `discovery` is not the librarian's and draws none) and whose near end is an extent and not a highlight. under your fill no pencil is drawn.
7. **pencil if and only if its row.** `citations` and `librarian links` hide their rows and their pencil together. an entry of several facets shows, with its pencil, while any is on. your fill is never switched. map ticks are unchanged.
8. **an entry lights its words.** a fine pointer over an entry paints its words with the shipped hover paint, as a highlight's row does today. nothing answers from the page.
9. **a press on pencil opens its entry.** the pane opens at the first entry on that extent; on a phone, full screen (owner). a press that hits your fill goes to your fill. pencil takes no tap in the phone's page-turn zone, once [page](reader-page.md) pr 7 makes one: until then pencil takes every tap. in forced colours no pencil is registered and none takes a press; the rows stand.
10. **one drawing, two densities, and the lemma.** `clamped`: a highlight in `all`, a far end, a quote in a note or an answer. `whole`: a card, the highlight's pane, the lift. the lemma is near words on the entry's own line: they are a slice of the page and not an excerpt, so the entry draws them, cut by the passage's `lemma()`.
11. **the fold (owner).** a clamped passage is cut by lines and fades at the end of its last line: no `…`, `overflow: clip`. `more` is a sibling control on its own line, present only when more than that line's height is hidden: a passage one line over its clamp is drawn whole. a table excerpt whose whole can be read counts as cut. `more` lifts the passage whole, from its own first line, over what is below; with no room below, upward. nothing moves. `less`, escape, a press outside or a late answer after closing end it. reverses #883's `no line clamp`.
12. **context is the door's.** a drawn passage is its selected words. surrounding words are not drawn; the press shows them in place.
13. **the librarian links words (owner).** its link tool takes a quote as an end and saves a passage. it makes no highlight in order to link. `highlight.create` stays for a request to highlight. a quote in a pdf or an x capture is refused.
14. **the reader asks by work.** the map returns each of the viewer's `assistant` edges with an end at one of the viewer's passages in this reading, placed at that passage. no other origin.
15. **400 ms.** [reader](reader.md) rule 3 for: `more` → the lift with the words at hand; `less`, escape; pointer → words painted, next frame; a press on pencil → the pane at its entry; a switch → rows and pencil gone in one frame; a lemma press. a door's arrival is [position](reader-position.md) rule 14; its entry is marked within 400 ms of landing when the map is in hand, else when it answers.

## capability and content

each designer fixes what good is, inside the schema, as one table of states × widths (360, 552, 832) × rooms (press, study, solar) in the pr description, before green.

| feature | designer | schema | what good is |
| --- | --- | --- | --- |
| **passage** | typographer | clamp lines, 2–4: far end 3, highlight in `all` 3, note 4, answer 4. lemma: `head` and `tail` in words by `Intl.Segmenter` in the words' language, two a side, in one `<bdi>` that carries their direction (two isolates would leave the `…` to set it, and an arabic lemma would print tail first). | the margin excerpt's type rule ([page](reader-page.md) journey 3). a lemma never wraps at 280 px. on the 2026-11-01 fixture: 13 of 16 rows beside their passage and a mean row of 3.17 margin lines (59.9 px at that day's 14/18.9; 68.5 px at today's 16/21.6), asserted at pr 3, when the margin view takes the lemma; pr 1 records its figures. |
| **pencil** | typographer | `text-decoration` in `--ink-machine`; one new token, `--ink-machine-page`, for a pdf. differs from each shipped line (door 1 px accent, focus and arrival 2 px accent, the coarse arrival's 2 px dotted accent, find 3 px) in at least two of ink, weight, style, offset: it is dotted, 1 px, at .28 em. | the page's floor for a mark against its canvas, by APCA, in each room ([page](reader-page.md), the floors). a ceiling: 100 pencilled words in any 1,000 consecutive words, a gate on the census and not a limit at run time. photographed at 14 px on a phone beside a door and a find hit. |
| **entry** | lexicographer | `lemma ] gloss`; then the far end: title, clamped quote. | one bracket. nothing the host says is repeated. names begin with the words: `…, show in text`. a highlight's lemma wears its fill, takes `]` and no press. |
| **gloss** | editor | the tool's `rationale`, now ≤ 280 characters. | one sentence naming the relation, about the pair and true read from either end; it quotes neither end and names neither title. deliverable: the tool's description and four worked examples. |
| **lift** | interaction | inside its row, absolute; inline size of its quote; block size ≤ 60% of the pane, scrolling within. | focus enters; escape returns it to `more`. the states of the full read are drawn as the disclosure draws them: pending, refused with retry, reload, absent. |

## contracts

```ts
// components/resources/Passage.tsx: the one drawing of saved words.
export type Whole = { readonly kind: "read"; readonly item: ResourceItem } | { readonly kind: "held"; readonly excerpt: ExcerptView };
export type Density = { readonly kind: "clamped"; readonly lines: 2 | 3 | 4; readonly whole: Whole } | { readonly kind: "whole" };
export type PassageDoor = { readonly target: WorkspaceTarget; readonly entry?: Extract<WorkspacePaneEntry, { kind: "InspectSource" }> };
export function Passage(props: { excerpt: ExcerptView; color: HighlightColor | null; density: Density; door: PassageDoor | null }): ReactNode;
export function lemma(text: string, locale: string | undefined, head: number, tail: number): { head: string; tail: string | null }; // pure

// lib/documentReader/DocumentReader.tsx. `Ink` is taken by InkStroke.tsx.
export type MarkInk = { readonly kind: "fill"; readonly color: HighlightColor } | { readonly kind: "pencil" };
export interface Mark { readonly id: string; readonly ink: MarkInk; readonly anchor: MarkAnchor }
```

- **passage.** draws `selectedExcerpt(excerpt)` through `ReaderExcerpt`. the press follows `door` through `activateTargetLink` unless the selection intersects the passage. `clamped` reads nothing on mount: the cut is a max block size of `lines` × line height with a mask, tested by measuring after layout and again when the face loads. the lift's words come from `whole`: `read` mounts `useFullExcerpt` (`ExcerptDisclosure.tsx:31-93`) wherever `FullResourceBody` reads today and keeps its conflict, refusal and withdrawal; `held` draws the words in hand with no request (a frozen answer quote, a historical row); a held table excerpt has no cells, so no `more`. a connection's far end reads: it was held only to spare a read per row on mount, and the lift reads on `more`. the clamped box is its own formatting context: beside a row's `⋯` it is the narrower box, and the lift takes that box's inline size. while lifted the row is pinned in its window (`ResourceOutlineRow.tsx:338`) and raised above its neighbours. `ExcerptDisclosure.tsx` stays: search, the palette and the picker import it. only `FullResourceBody` goes; its last caller, the reader's annotation quote, becomes a `Passage`.
- **doors.** `ResourceOutlineRow.tsx:255,273`, `outlineController.ts:2889` and `useNexusFind.ts:99` pass the highlight's own source as its reading. `localResourceHref` is not changed: `annotate` depends on it. `suppressSelectionActivation` suppresses only when the selection intersects the link. `useLiveReferenceLink` keeps the href's own target when the reference has no locator.
- **entries.** `EvidenceRow` gives each entry with an extent a lead; `ResourceOutlineRow`'s presentation gains `lead`. near words: a range sliced by code point from the unit's text; a pdf locator's `exact`; a highlight's quote. a lemma that is not a highlight's is a button, and its press is the map tick's.
- **facets.** `hidden` becomes state in `MediaPaneBody` under its own pane-visit key and reaches the pane as props. `usePaneVisitData` has no subscription, so two readers of one key cannot share it. arrival's un-hide moves to the host.
- **pencil.** `Mark.color` becomes `Mark.ink` at its producers (`lib/documentReader/annotations.ts:359,361`, `media/[id]/annotations.ts:164`, `useAnnotationVerbs.ts:268`, `PublicShareReader.tsx:165`, `CompactAnnotations.tsx:113`). the store emits one pencil mark per extent with its entries' facets. the host drops a pencil whose facets are all hidden. `paint.ts`: a segment paints its topmost fill, else `hl-pencil`: one name, one priority, one css rule. `PdfSurface`: a pencil quad draws a rule and no fill. `onMarks`: any fill under the press takes it as today; else the first pencil opens its entry, with no chooser. `EvidenceRow`'s hover takes any mark id.
- **arrival.** after an open arrival lands on a range, the host finds the entries whose extent equals it. if any: un-hide, mark the first through `requestEvidence` with the arrival's context, so a newer arrival or a closed pane retires it, and ask for the pane only where it is a column. the place is held through the pane's opening by position rule 11.
- **the wire.** `ReaderEvidenceRootOut` gains `near: str | None`, the near passage's ref. a root with `near` is keyed `<edge id>:<near>` by `evidence_root_key`, by `first_facts`, by the markers and by the web's `evidenceRootKey`; its resolution comes from the near passage and is never null. shipped clients would merge such roots by far ref, so the revision moves by `edge.py`'s rule.
- **by work.** a second read beside `read_incident_connections`, built on the owner rollup that already reads passages (`connections.py:113-159`), limited to origin `assistant` and scheme `passage_anchor`. it yields `(edge, near, other)`, twice for an edge with both ends here. a passage names its source: a part of a contained work reads its source's passages and keeps those that resolve inside it.
- **the link.**

```py
# services/tools/contract.py. CardQuote is renamed Quote and shared. a plain union: the schema is anyOf, told by the const tag.
class EdgeResource(_Closed): type: Literal["resource"]; uri: str    # media | page | note_block | highlight
class EdgeQuote(_Closed):    type: Literal["quote"]; quote: Quote
class EdgeCreateInput(_Closed): kind: EdgeKind | None; rationale: str; source: EdgeResource | EdgeQuote; target: EdgeResource | EdgeQuote
```

  `edge_create` locks the account, lowers each quote with `prepare_citation` as `card_create` does, commits the captures in one `authored.server_command`, then `create_edge`. `_ASSISTANT_ENDPOINTS` gains `passage_anchor`. the receipt's subjects come from the result's `source_uri` and `target_uri` (`presentation.py:191-197`); quote text is never a stored target key. the input limit and the refusals become `card.create`'s. `edge_create` and its undo call `invalidate_evidence` for each near owner. a passage outlives an undone link, in search too, as a card's does.
- **composition.** the map is the one read. the store turns roots into entries and marks. the host owns facets and filters marks. the reader paints. the pane draws entries. `Passage` draws quotes. no layer reads another's state.

**models.** the [pencil projection](models/ApparatusPencil.tla) checks fill precedence, one pencil per visible extent, opening its first visible entry, and hover without a pencil hit in forced colours. tlc checked 256 states and caught all four faults introduced to test the invariants.

the [arrival reveal](models/ApparatusReveal.tla) moves from exact landing through map admission to an offered and settled reveal. a retained map may stand while a new edition reads. an offer can open a column so its row can mount. a newer arrival, a closed pane, or a restored visit retires the offer. settlement marks only a shown row for the current activation. tlc checked 338 distinct states and caught a retired reply, opening a sheet, discarding a pending reveal on the retained map, and marking a row before it shows. the rewrite has [its own model](models/Rewrite.tla).

the [passage lift](models/PassageLift.tla) opens with the words in hand. a full read belongs to the lift that asked for it. a refusal suppresses its quote while a retry runs. the press that dismisses a lift cannot follow another quote. tlc checked 6,369 distinct states. accepting a late answer, retaining refused words, and letting a dismissing press follow each produced a counterexample.

## boundaries

| pr | owns | after |
| --- | --- | --- |
| **1 passage** | new `components/resources/Passage.tsx` and css; `ExcerptDisclosure.tsx` (the swap); `ResourceOutlineRow.tsx` and `ResourceOutline.module.css`; `components/notes/OutlineEditorRow.tsx` and css; `components/chat/ReferenceFigure.tsx`; `cards/CardsPaneBody.tsx`; `highlights/[id]/HighlightPaneBody.tsx`; `lib/documentReader/chrome/ReaderAnnotation.tsx` (its quote) | — |
| **2 doors** | `ResourceOutlineRow.tsx` (two lines), `lib/notes/outlineController.ts`, `lib/nexus/useNexusFind.ts`, `lib/ui/targetActivation.ts`, `components/chat/LiveReference.tsx` | 1 |
| **3 entries** | `media/[id]/evidence/{EvidenceRow.tsx, EvidencePane.tsx, model.ts, EvidencePane.module.css}`, `MediaPaneBody.tsx` (facets, the lemma's press), `ResourceOutlineRow.tsx` (`lead`) | 1; footnotes 1 to 3 |
| **4 pencil** | `lib/documentReader/{DocumentReader.tsx, text/paint.ts, pdf/PdfSurface.tsx, documentReader.module.css, annotations.ts}`, `app/globals.css` (one token); `media/[id]/{annotations.ts, MediaPaneBody.tsx, useAnnotationVerbs.ts}`, `evidence/EvidenceRow.tsx`; `app/s/PublicShareReader.tsx`, `chrome/CompactAnnotations.tsx` | 3 |
| **5 arrival** | `media/[id]/MediaPaneBody.tsx` | 4; position 2 and 3 |
| **6 by work** | `resource_graph/connections.py`, `reader_evidence.py`, `reader_evidence_markers.py`, `reader_document_map.py`, `schemas/reader_document_map.py`, `api/edge.py` and the generated wire; `evidence/model.ts`, `media/[id]/annotations.ts`, `hostedReader.ts` (the key) | footnotes 2 and 3 |
| **7 the link** | `resource_graph/edges.py`, `tools/{contract.py, writes.py, presentation.py}` | 4 and 6 released |
| **8 the rewrite** | a model; a `cli.py` command with preview and apply, as `epub-repair` | 7 released; the census |

each pr passes `./scripts/test` alone and reports net handwritten lines and branches. step 0 rebaselines every file: this plan edits files that page 2 to 6, position 1 to 6, coordinates 3 to 5, footnotes 1 to 3 and `feat/menus` pr c also edit (`ResourceOutlineRow`, `EvidenceRow`, `OutlineEditorRow`, `CardsPaneBody`, `MediaPaneBody`, `annotations.ts`, `paint.ts`, `PdfSurface`, `DocumentReader`, `PublicShareReader`, `CompactAnnotations`, `reader_evidence.py`, `reader_document_map.py`). the second to land resolves ([reader](reader.md) rule 2). coordinates 3 and 4 hard-cut `normalize_quote_text` and `passage_binding`, which `resolve_quote` and `passage_ref` call: pr 7 uses what stands then.

**the rewrite (owner).** the librarian's old yellow highlights become pencil. it deletes authored highlights, which [reader](reader.md) lists as a non-goal of its own three contracts; this is a separate cut.

- **what converts.** a highlight a successful, unreverted `nexus.highlight.create` receipt names; which is as written: its only dot is its creation's and nothing has deleted it, both registers carry that change's stamp, and its annotation is empty; whose every edge has origin `assistant`, with at least one; and which nothing else names. that last is an inventory in the manner of `0327`: card answers, message retrievals, view states, saved panes, grants, receipt arguments. a highlight in an x capture does not convert.
- **how.** per account, under the account lock, in one transaction, with the owner's apps closed: capture the passage from the highlight's own selection; move each edge's end; drop an edge the move would duplicate, checked in both directions, and the moved edges' view states; delete the highlight through the authored command, over the dots the test read. receipts are not stamped. the server cannot see a device's outbox or how far it has read, so closed apps are the operator's word and not a check, as in [reader](reader.md) answer 28. the rest stay yellow and are listed with the reason.
- **what is accepted.** a device with an unseen edit to a converted highlight revives it on sync: yellow, with no links, and pencil on the same words. restoring a backup from before brings the yellow back, with no converter left. a pinned edition shows no pencil for a converted link until it is pinned again.
- **the [model](models/Rewrite.tla)**: one highlight, its link, the server and one device whose edit is unmade, in its outbox or merged. the store's rule is observed-remove: a highlight shows while it holds a dot its last delete did not see, so a late edit revives it and nothing can rank a delete over an edit. invariants: the link never stands on nothing; a merged edit is never hidden; no outbox is held; a converted highlight is seen again only as the accepted revival. tlc 2.19: 10 distinct states, depth 5, no error. four mutations each break one: converting a touched highlight, or testing in one transaction and converting in another, hides a merged edit; deleting before moving leaves the link on nothing; refusing a late change at the server holds that device's outbox for good.

## hard cuts

- `FullResourceBody`, with its compact-then-full swap. `SelectedQuote` with its `open …` name, and the cards' and the figure's quote links.
- the highlight pane's `view in source`.
- `EdgeCreateInput.source_uri`, `target_uri`.
- `EvidencePane`'s `hidden` state.
- the journeys and every test, before merge.

## proof

**step 0, before any code.**
- a census, read-only, on production: `assistant` edges by end schemes; citations that already end at a passage (they must stay unread by rule 14); the librarian's highlights and how many convert; for the densest work, pencilled words per thousand. if none convert, pr 8 is not written. above the designer's ceiling, stop and ask.
- on a restore: no database check refuses `passage_anchor` on an assistant edge (`0306:1833` should have gone with its column in `0340`).
- pencil in the handset's webview and in webkit. it painted in firefox 157 and chromium 156 (`~/.cache/nexus-reader/pencil-check/`); webkit did not launch on the desk.
- whether a press on `more` closes an open menu (`overlay.ts` was not read).

**production census, 2026-12-10.** schema `0364` has no assistant edges, passage-end
edges, or highlight-create receipts. the rewrite is skipped. 797 discovery
facts end at spans. the 100 ordinal citations include 14 outgoing media
citations, which place a point, and two incoming media citations, which open
the whole work. there are no frozen incoming media citations. the x-only
incidence cannot resolve to media text or pdf quads. the production density is
zero pencilled words per 1,000. the counts-only queries and verified results
are in `~/.local/state/nexus-web/apparatus/census/`.

**preflight results.** the production edge catalog has no endpoint-scheme
check. a fresh macbook lab restored its seeded database and admitted the
assistant edge again between the same two passages. the dotted rule painted in
the android webview emulator. chromium, firefox and webkit painted it through
the reader's own painter, preserving fill and find precedence. webkit required
nonnegative highlight priorities for the line, so the same relative ordering
is shifted for every engine. pressing `more` dismissed the actions menu, and
pressing actions dismissed the lift.

the pencil's token contrast against the canvas is lc 74.8 in the press,
86.8 in the study, 60.5 in the solar and 90.9 on white pdf paper, as
magnitudes. the calculations are in
`~/.local/state/nexus-web/apparatus/4-pencil/contrast/`.

| # | journey | red today |
| --- | --- | --- |
| 1 | a sentence the librarian cited: pencil under it; its entry leads with the lemma; pointer on the entry paints the words. the same sentence cited five times: one pencil, one lemma, four `]` | no ink, no near words |
| 2 | switch `citations` off: rows and pencil go in one frame; your highlights stay. an entry holding a citation and a librarian link stays until both are off | ink never follows |
| 3 | press a lemma whose words are on screen: nothing moves. off screen: the words reach the reading line, the saved place holds, return works | no lemma |
| 4 | a 600-word quote in a margin entry, an answer and a note: clamped, faded, `more`. lifted: whole, over its neighbours, no row moves by a pixel. by keyboard: focus enters and returns. at the pane's foot: upward. the full read refused: its retry | full height |
| 5 | a card and the highlight's pane draw the quote whole. a press follows; a drag selects and does not | the pane's quote is not a door |
| 6 | your highlight in an outline row with no reading, and in find: the book opens at the words. shift: beside. `annotate` still opens the note | `/highlights/<id>` |
| 7 | on a desk, follow a quote: the words, then the pane with the entry marked; the reading paragraph holds through the opening. hide its facet first: it returns. reload: nothing opens. narrow the pane to a sheet: it stays shut | the entry stays dark |
| 8 | on a phone: follow a quote, the pane stays shut. tap pencil: the pane, full screen, its entry leading with the lemma. tap pencil over your highlight: the legend. tap pencil in the turn zone: the page turns | no pencil |
| 9 | a saved passage attached to an answer: its figure opens the passage | the top of the source |
| 10 | select words in the page, then press a quote in the margin: it follows. select inside the quote: it does not | the press is swallowed |
| 11 | ask the librarian to link two sentences in two books: no highlight; each book shows pencil and an entry with the other's words, on a second device too. two sentences in one book: two entries. undo: both go | two yellow highlights |
| 12 | a part of an anthology shows its own linked passages and none of its siblings'. three sentences linked to one book: three entries | — |
| 13 | presentation: every state in the designers' tables, at 200% text, with a screen reader (the quote is heard; the link is short), in forced colours (rows, no pencil, no press), a pdf in the press room | — |
| 14 | the rewrite on a restore: each converted link is pencil with both ends; each skipped one is yellow and listed; a device with an unseen edit ends as the plan says | — |

red, green, refactor, delete, through `./scripts/lab`; five cold and five warm, desk and handset, each inside rule 15. no test is kept: this repository has no runner and tracks no test, so a kept one would be a file nobody runs. each journey's cases and evidence stay outside the repository, named in its pull request.

## decisions and their costs

| decision | cost |
| --- | --- |
| the lift, not growth (owner) | one quote open at a time; it covers what is under it, the neighbours a reader may want to compare |
| full screen on a phone (owner) | the page is covered to show one entry. the half sheet is [deferred](issues/phone-entry-half-sheet.md) |
| arrival opens the pane (owner; advised shut) | the column narrows after you land, on every followed quote with an entry. under [the desk](desk.md), a companion that comes out can shelve the pane you used longest ago |
| the old links are rewritten (owner; advised leaving them) | the one piece that deletes authored data. a touched highlight stays yellow; an offline edit revives one. if the census finds a handful, undoing them by hand from the librarian's writes is cheaper than pr 8 |
| pencil is a line | the fifth line in the page. a floor and two differences are required; whether it reads as a note and not as a link is the designer's to prove |
| pencil is dotted | the prototype's was solid. at 1 px the eye loses hue, and in the press and the solar the machine's ink is brighter than the door's: the dots are what make it quieter. a door inside pencilled words draws two lines, touching at 14 px |
| a discovery draws no pencil | `librarian links` hides some rows that never had ink |
| a lemma is two words a side | korean is often cut at 204 px; at 200% text a lemma can lose its end to the clip. a row sharing the words above prints `]` alone and has no press of its own |
| pencil takes the press | an idle click on a pencilled sentence opens the pane |
| citations accumulate | every sentence any answer cited stays pencilled until its switch is off |
| your fill is not switched | the prototype's `highlights` switch cleared the page; this does not. rule 7 holds for pencil only |
| the page does not light the pane | the prototype did. it is agreement code between two drawings, and the entry is beside its words or one press away |
| no flash on arrival | the prototype's wash is not built; the shipped arrival paint is the sign |
| the title is not a second door | title and quote lead to the same words; the work's start is reached from the work |
| a quote in a note is a door too | in the editor a press on a row's words edits its reference and shift ranges rows. on a quote those now follow and fork; the citation line and the row's edge keep the editor's gestures. two lines of `outlineController.ts` |
| a press follows at once | a double-click no longer selects a word in a quote: its first click has already left. to select, drag |
| a press that closes a lift does not follow | one more press to reach the quote beside it. a press that begins on a selection inside a quote does not follow either |
| `more` has its own line | 24 px under each cut quote, 44 on a phone. the prototype put it in the source line |
| a bounded preview can report missing selected words | their height cannot be measured before a read. `more` is visible if those words can be read, even when the preview fits. a complete preview still uses the line rule. |
| a quote one line over is drawn whole | rows of one clamp differ by a line |
| the lift is as wide as its quote | beside a row's `⋯` every lifted line is 26 px short, 46 on a phone. in exchange nothing measures the gap |
| the lift is placed twice | at `more` and when the whole words land; near the pane's foot it can move up once |
| one drawing | the quote in a note loses its italic. a quote with no colour has no wash, and in forced colours no `Highlight` |
| an outline never scrolls sideways | `overflow-x: clip`, so a lift is not cut at the last row; a thing wider than its column is cut |
| context is never drawn | a three-word highlight shows three words in a note |
| near words are read from the page | no bytes on the wire. a time range and a page-only pdf locator get no lemma and no pencil |
| passages only, `assistant` only | [evidence spans, your own links on bare words, a link orphaned by deleting its highlight, x captures](issues/apparatus-covers-passages-only.md) are not covered |
| a contained work reads its source's passages | a passage of a part whose text has changed is not listed anywhere |
| glosses are not clamped | an old reason of 750 characters runs about twenty-four margin lines. one written from one side reads wrong at the other |
| one wire field | the revision moves; paired release |
| eight prs | 5 waits on position; 3 and 6 on footnotes; 7 and 8 on releases |

## non-goals

a half sheet. a hover card. a line from entry to words. folding footnotes: their plan's rule 10 stands, and its record of the fold is closed here. captures and the public reader. search rows, the palette's drawing, slips, map labels and ticks. evidence spans by work. ink for your own links on bare words. citing pdf or x text. unifying `focused`, `active` and the arrival paint. rewriting the reveal request. deleting `selected_truncated_before` or `CompactAnnotationLayer`: dead, and in files other plans move.

## records

- the arrival journeys verified one-time reveal, reload of a saved closed pane, and closed handset arrivals.
- a real quote press landed on paragraph 47 at `b13266584`. the paragraph
  held through six measured frames as connections opened and the reading
  viewport narrowed from 862 to 502 px. reusing the original scroll offset
  in the narrowed pane reached paragraph 34. the private apparatus
  qualification report records the measurements.
- an immediate reload kept the inspector closed while the outgoing save
  was held before its local transaction. all six live browser cases passed at
  `b13266584`, including a copied tab and a later save from another tab.
- [the fivefold size reduction](issues/apparatus-size-target.md) remains open.
- the librarian's real two-quote write committed within 400 ms in all ten
  macbook trials at `b13266584`. the maximum was 289.0 ms cold and 214.0 ms
  warm. each trial checked both readers' passages, the receipt, and undo.
  the exact runtime and hashes are in the private apparatus qualification report.
- [spoken quote and link qualification](issues/apparatus-spoken-qualification.md) is deferred for this pass at the owner's request.
- closed by their journeys: [connections quote fold deferred and highlight row reads excerpt twice (4), librarian passage reference opens without revealing (9), selection swallows in-pane link clicks (10)](#proof).
- amended by pr 4: [forced colours flatten highlights](issues/forced-colours-flatten-highlights.md).
- rust migration rows 49, 52 and 78 gain a line each when pr 7 lands: the link's passage capture, what librarian creation means, the nested ends of a receipt.

## what the reviews changed

three reviews, 2026-12-10, each by another model reading the code. the first draft was wrong in these ways:

- it shared `hidden` through a pane-visit key that has no subscription. the host owns it now.
- it deleted `ExcerptDisclosure.tsx`, which search, the palette and the picker import, and named the wrong full read.
- it keyed by-work roots by far ref: three sentences linked to one book would have merged into one entry, and an unplaced one would have answered 500. hence `near`, the key and the wire.
- it had no origin filter: every quote ever sent to the librarian would have become a pencilled citation.
- it matched a part's passages to nothing, and an x post's to nothing.
- it changed `localResourceHref`, which would have silenced `annotate` on a capture.
- it gave the tool a discriminated union, which compiles to `oneOf`; strict providers take `anyOf`.
- it made a whole quote one link. a quote is text now, with one short link beside it.
- it drew the lemma only in the margin view, where it is least needed, and not on a phone.
- it hid your own fill with a switch, lit the pane from the page, sent the title to the work and stamped receipts: all cut.
- it called the rewrite safe. it is not; its accepted losses are stated and it has a model.
- it made the rewrite wait for every replica to reach the head. the server cannot see one; the precondition is closed apps.

a design panel for pr 1 followed, the same day: three designers, two critics, one sheet kept outside the repo. it found that `Passage`'s four props could not feed the full read (hence `whole`), that `more` must sit on its own line and wait for more than its own height, that a table excerpt needs `more` to be seen at all, and that the fixture's bar is the lemma's and not the clamp's. the supervisor cut the sheet's measuring of the `⋯` gap, its second placement rule and its freeze of the fold under focus.

a second panel, for pr 3 and 4, found that near words are a slice of the page and not an excerpt (so the lemma is the entry's and not a density), that two isolates misorder an arabic lemma, that the fixture's figure was set in a type #1239 retired, that the phone has no turn zone yet, and that a gloss written from one end misreads at the other.

the first draft also kept unit and server tests. the repository tracks none and runs none; that sentence is cut.

the reviews' own citations have one review pass on record.

## owner answers

2026-12-10, on the verdict:
1. the librarian's marks show as pencil at rest, hidden by the switch that hides their rows.
2. your own highlight, clicked anywhere, opens its book at the words with its entry marked. its own pane is the fallback.
3. the librarian links words in pencil and makes no highlight in your name.

2026-12-10, on four scenes:
4. `more` opens over its neighbours.
5. a tap on pencil on a phone opens the pane full screen.
6. an arrival opens the pane with the entry marked; a phone stays shut. (advised: shut.)
7. the old yellow links convert to pencil. (advised: leave them.)
