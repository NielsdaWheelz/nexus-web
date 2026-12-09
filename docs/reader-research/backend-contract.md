# server-side reader model and wire contract

audit of `nexus-web` at `main` (`ecb19f703` plus uncommitted docs from other sessions). read-only. paths are repo-relative; `py/` abbreviates `python/nexus/`. line numbers are as read on 2026-12-09.

the one-sentence summary: the server's reader model is a **coordinate system**, not a document format. everything durable (highlights, passages, cursors, citations, apparatus, sections, pieces, embeds) is stored as `(fragment uuid, codepoint offset)` into an immutable `canonical_text` that is a deterministic function of sanitized html *and of pinned library versions*; html is a decoration carried alongside. a redesign of the reader can change rendering freely; it cannot change that coordinate function without a migration of every stored offset.

## 1. conceptual model

### the objects, as the code uses them

**media** (`py/db/models.py:308-341`). the item. `kind ∈ {web_article, epub, text_part, pdf, video, podcast_episode}` (`models.py:53-61`). identity: uuid, lives until teardown (`MediaTeardownIntent`, `models.py:563-571`). `processing_status` gates readability (`ready_for_reading`). carries `plain_text` (pdf only, used for quote matching) and `page_count`.

**publication / generation** (`ReaderPublication`, `models.py:660-676`; owner `py/services/reader_publication.py`). one row per media (web, epub, pdf, text_part) holding a monotone `generation` (bigint), `source_issues`, `content_extent ∈ {complete, excerpt, unknown}`, and source attempt. the docstring is explicit: "index and metadata work do not advance this clock" (`reader_publication.py:1-7`). generation bumps on every body replacement (`replace_reader_publication`, `:155-233`, bump at `:221`) and on composition changes (`advance_reader_publications`, `:69-94`). **epubs are publish-once**: `replace_reader_publication` refuses a second epub publication with `E_REPAIR_NOT_ALLOWED` (`:192-195`). transcripts and x captures have **no** publication row; their identity is a hash (below).

there is no "edition" table. "edition" exists only in the offline spec (`docs/downloaded-resources.md:25`: "an *edition* binds that space to immutable component digests") and in the pin tables (`migrations/alembic/versions/0360_pin_publications.py`). so: generation = coordinate space; edition = bytes; overlay = annotations. that three-way split is the cleanest idea in the codebase and a redesign should keep it.

**document identity** (the string a reader is fenced on). computed, never stored:
- epub/web/pdf: `"g{generation}"` (`py/services/reader_document.py:504, 717`).
- web with x embeds: `"g{gen}:x{sha256(occurrence:capture)[:24]}"` (`x_document_identity`, `:521-531`).
- transcript: `"t" + sha256(unit ids)[:24]` (`transcript_identity`, `:1032-1034`) — content-addressed by segment-fragment ids.
- standalone x capture: `"capture:{id}:" + sha256(...)` (`:1329`).
- piece (text_part): `"g{scope.body_generation}"` (`:958`).

**fragment** (`models.py:679-692`; ddl `migrations/alembic/versions/0306_baseline_schema.sql:815`). "an immutable render unit owned by media or an x capture." columns: `idx`, `canonical_text`, `html_sanitized`, `t_start_ms/t_end_ms`, `speaker_label`; generated `canonical_text_tsv` and `canonical_text_word_count`. identity: uuid. **lifetime: one publication.** rows are never updated in coordinate-changing ways; replacement deletes and inserts new uuids (web: `py/services/web_article.py:281-301`, every fragment deleted and a single new `idx=0` row inserted). on the wire a fragment is a **unit** (`ReaderUnitOut`, `py/schemas/reader_document.py:75-85`). granularity varies by kind: epub one per retained spine document, web article exactly one, transcript one per segment, x capture one per post (owned by the capture, `media_id` null); pdf and text_part have **none** (pdf text lives in `media.plain_text`; a piece clips its source's fragments). synonyms: fragment, unit, "source fragment", "canonical text unit" (`schemas/reader.py:315`), "render unit". the public share replaces unit ids with ordinals (`reader_document.py` module docstring, `schemas/reader_document.py:1-5`).

**canonical text** (`py/services/canonicalize.py:1-23`). "the coordinate system every stored offset anchors on." nfc; whitespace runs → one space; newline at each block boundary and `<br>`; trimmed lines, collapsed blank lines; `script/style/noscript/template`, `hidden`, `aria-hidden="true"` contribute nothing. block set at `:49-52`. invariant stated in the docstring: after publication canonical text is immutable, and it is a function of python 3.12's unicodedata 15.0, lxml 6.1.0/libxml2 2.14.6 and `regex`; any upgrade must first prove every stored fragment recanonicalizes to itself. a **second implementation** lives in typescript, `node/authored/src/canonical.ts:5` (`CANONICAL_BLOCKS`, same list) with its own unicode-15 nfc tables (`unicode15.ts`), used by the client dom walk and frozen excerpts. offsets are **codepoints**, not utf-16 (`schemas/reader_point.py:1`, `excerpt.ts:54-58`).

**blocks** (`FragmentBlock`, `models.py:1080-1088`). `(fragment_id, block_idx, start_offset, end_offset)` — "block boundary index for context window computation." not on the reader wire. **tables** (`FragmentTable`, `models.py:1091-1099`; `py/services/fragment_tables.py`) record table extents and element-only dom paths so excerpts can prove containment without reparsing html.

**sections, toc, landmarks, page list** (navigation). epub: `epub_nav_locations` (`models.py:1032-1052`) are the reader's *sections*, each with start `(fragment_idx, start_offset)`, optional proved end, `source ∈ {Publisher, Heading, Both, InferredNumberedEntry, ImplicitOpening}` (`schemas/reader.py:336-338`), `href_fragment` (the source anchor) and dom cuts. `epub_toc_nodes` (`models.py:1013-1029`) are the publisher's contents, independently linked to sections; `nav_type` distinguishes toc/landmarks/page-list. web articles get sections from headings. the navigation model is validated at `schemas/reader.py:369-410`: fragment order is dense, every target lies within its fragment's `char_count`, a toc node linked to a section must share its exact target. section extents are "proved" (`py/services/reader_structure.py:1-7`): a missing end stays unknown rather than guessed. transcript navigation is chapters with time ranges plus an optional search extent (`schemas/reader_document.py:178-190`).

**navigation key**. a sha256 over the whole navigation model, dom cuts and an epoch constant (`py/services/reader_text_slice.py:58-76`), returned beside the epub document as `navigation_key` (`reader_document.py:435-436`). it lets navigation repair change without a generation bump — and therefore without invalidating offsets.

**apparatus** (notes). three tables: `reader_apparatus_states` (status ∈ ready/empty/partial/unsupported/failed, plus `note_groups`), `reader_apparatus_items` (11 kinds: `footnote_ref, endnote_ref, bibliography_ref, sidenote_ref, margin_note_ref, footnote, endnote, bibliography_entry, sidenote, margin_note, reference_section`), `reader_apparatus_edges` (relations `points_to_note, points_to_endnote, points_to_sidenote, points_to_margin_note, cites_bibliography_entry, backlink_to_marker, contains_reference`) — ddl `0306_baseline_schema.sql:1715` onward; pydantic `py/schemas/reader_apparatus.py:12-29, 78-102`. an item's location is a `RetrievalLocator` with `locator_status ∈ {exact, container, missing}` and `confidence ∈ {exact, strong, probable}`; invariant: `locator is None ⇔ status == missing` (`reader_apparatus.py:97-102`). identity: `id` uuid plus `stable_key`; "a retry keeps matched item ids" (`py/services/reader_apparatus.py:1-10`). items are resource refs (`reader_apparatus_item:{id}`), so they can be linked and cited. note regions: `NoteBodyRegion` (one fragment, nonempty) and `NoteGroupRegion` (`Declared | Inferred`) (`schemas/reader_apparatus.py:32-75`). note bodies are *in the canonical text* of their host fragment, not a separate document; the detail endpoint copies their html out.

**embeds** (`DocumentEmbed`, `models.py:695-730`). source-authored inline embeds (x posts, video) with both source and canonical offsets and an `occurrence_key`. x embeds' text is excluded from canonical text but their block boundary remains (`canonicalize.py:19-22`).

**pieces / contained works** (`MediaPart`, `models.py:355-372`). a `text_part` media pinned to `(source_media_id, source_generation)` and exact cuts `(fragment_idx, offset, dom_path, dom_edge)` at both ends. an accepted part **pins** its root generation: source replacement refuses while pinned (`reader_publication.py:1-7`, `require_unpinned_source` at `:80, :171`). a piece's units carry `source_start_offset` and the document carries provenance (`schemas/reader_document.py:137-170`); a piece cursor must stay inside its interval (`py/services/consumption/reader_cursor.py:506-532`).

**reader point / locator / target**. at least five overlapping shapes for "a place in the text":
- `ReaderPointOut {unit_id: str, offset}` — reader document coordinates; unit id is a fragment uuid string, an x occurrence id, or (public) an ordinal (`schemas/reader_point.py:6-10`).
- `NavigationTextPointOut {fragment_id: UUID, offset}` and `NavigationTextRangeOut` — navigation coordinates (`schemas/reader.py:322-333`).
- `ResolvedHighlightReaderTarget` — `WebTextOffsets | EpubTextOffsets | TranscriptTextOffsets(+time_range) | PdfPageGeometry` (`schemas/reader.py:41-102`).
- `RetrievalLocator` / authored `Locator` — 12 variants including `web_text_offsets`, `epub_fragment_offsets` (with optional `section_id`), `x_capture_offsets`, `pdf_page_geometry` (with `projection`), `pdf_page`, `transcript_time_range`, `audio/video_time_range`, `note_block_offsets`, `highlight_annotation_offsets`, `message_offsets`, `external_url` (`node/authored/src/types.ts:81-92`).
- `ReaderResumeState` — the cursor locator, five kinds (below).
the code itself calls these "locator", "target", "point", "anchor", "selector" and "locator_hint" more or less interchangeably. this is the most visible piece of historical sediment.

**evidence**. two meanings. (a) *index evidence*: `evidence_spans` and `content_chunks` (`0306_baseline_schema.sql:765` and nearby) — derived, replaced on reindex, `resolver_kind ∈ {web, epub, pdf, transcript, note}`. (b) *captured evidence*: `CapturedEvidence {quote, source, target, completion_ref}` (`py/schemas/resource_evidence.py:103-115`) frozen into a citation edge snapshot; "a historical read never asks the current target for replacement words" (`py/services/resource_items/evidence.py:1-8`). the document map's *evidence* section (`schemas/reader_document_map.py:179-198`) is the per-media projection of highlights, source references and connections, each with a resolution `Resolved{anchor, order_key} | Unavailable{Missing | Unanchorable | Stale}` (`:27, :51-71`).

**highlight** (`models.py:733-794`). an authored, account-owned, local-first crdt resource (`HighlightState`, `node/authored/src/types.ts:103`) whose server rows are a *projection* ("highlights are written only as authored commands", `schemas/highlights.py:1`; writer `py/services/authored/projections.py:360-440`). columns: `color` (5 values, `schemas/highlight_color.py:5`), `exact/prefix/suffix`, `excerpt_preview`, optional annotation (`annotation_body_pm_json` prosemirror json + `annotation_body_text`), `authored_visible`. anchor subtypes: `highlight_fragment_anchors(fragment_id, start, end)` with `start >= 0 and end > start` (`0306_baseline_schema.sql`, `ck_hfa_offsets_valid`) or `highlight_pdf_anchors + highlight_pdf_quads`. note: the projection row **does not store the publication generation**; the authored `SelectionCapture` does (`publication: {kind:"reader", generation}`, `types.ts:78, 95`). overlapping highlights stay distinct (`py/services/highlights.py:1-9`).

**annotation**. not a separate object: the highlight's optional private rich body ("each owns one private rich annotation", `highlights.py:6`; only the owner sees it, `:41-61`). it is itself quotable via `highlight_annotation_offsets` with a `body_sha256` fence (`highlights.py:64-74`).

**passage anchor** (`PassageAnchor`, `models.py:258-273`; authored `PassageState`, `types.ts:107`). a user-owned, *unmarked* durable passage identity: "owner, normalized quote and key are immutable; only the selector's locator_hint is replaceable." id = uuidv5(account, `passage:{len}:{source_ref}{sha256(json{exact,prefix,suffix})}`) (`node/authored/src/identity.ts:29-39`). this is what cards, agent citations and links use (`docs/cards.md:13, 74`).

**excerpt** (`FrozenExcerpt`, `node/authored/src/excerpt.ts:9-26`; python mirror `py/schemas/reader_excerpts.py:139`). a frozen structural copy of the selected words with context: `structure ∈ captured|unknown|plain`, `lang`, `dir`, a tree of ~40 node kinds (paragraphs, headings, emphasis, lists with `start/reversed/value`, table cells with spans and scope, `media_gap` for images/svg/embeds), a selection range by `(path, offset)`, and `source_extent {reading_ref, document_identity, fragment_id, start, end}`. stored in every highlight's and passage's capture and in `excerpt_preview`. this is the thing that lets a citation render the author's words after the source is gone.

**cursor** (`reader_media_state`, `0306_baseline_schema.sql:1770`; `reader_capture_state`, migration `0361_capture_cursors.py`). one row per `(user, media)` or `(user, capture)`: `cursor jsonb`, `revision bigint`. section 5.

**reader profile** (`reader_profiles`, `0306_baseline_schema.sql:1783`). section 6.

### invariants enforced (as opposed to assumed)

- canonical text immutable after publication — enforced by convention plus the html-repair proof (`reader_publication.py:374-654`), which refuses unless canonical text, named anchors, apparatus spans and x slots are byte-equal before and after, and every retained quote, captured location and cursor resolves identically (`:444-453, :608-653`).
- epub publish-once (`reader_publication.py:192-195`).
- pinned source cannot be republished (`:171`).
- every navigation target lies inside a published fragment (`schemas/reader.py:380-410`).
- source issues correspond exactly to `data-reader-source-warning` image markers and untargeted local toc nodes (`reader_publication.py:305-371`).
- quote matching is unique-or-nothing, never first-hit (`py/services/text_quote.py:1-8`; `locator_resolver.py:30-43`).
- cursor writes are compare-and-set on revision; unresolved cursors need explicit adoption (`reader_cursor.py:478-545`).
- profile writes are field-wise compare-and-set (`reader_profile.py:30-52`).

assumed but not enforced: that the python and typescript canonicalizers agree (only tests and the excerpt kernel's drift assertions, e.g. `canonical.ts` "Canonical NFC grapheme boundary drifted"); that unicode versions agree across hosts (refuted, `docs/issues/passage-binding-unicode-version.md`); that fragment ids survive reprocessing (refuted for web, `docs/issues/web-publication-invalidates-saved-reader-cursors.md`).

## 2. ingestion to reading copy, per kind

this section rests partly on a delegated read of the ingest code; i spot-checked the allowlists (`py/services/sanitize_html.py:43-90`) and the whitespace rule (`canonicalize.py:236-244`). claims marked (i) were inferred from code, not executed.

### shared machinery

**one sanitizer, two policies** (`py/services/sanitize_html.py`). verbatim:

```python
_WEB_TAGS = "p br strong em b i u s cite blockquote pre code ul ol li h1 h2 h3 h4 h5 h6 hr a img"
            " table caption thead tbody tr th td sup sub xref"
            " div span section article header footer nav aside figure figcaption"
_WEB_ATTRS = {"a": {href, title}, "img": {src, alt}, "th"/"td": {colspan, rowspan}}
_EPUB_TAGS = "p br strong em b i u s blockquote pre code ul ol li dl dt dd h1 h2 h3 h4 h5 h6 hr a"
             " img table caption thead tbody tfoot tr th td sup sub xref div span section article"
             " header footer nav aside figure figcaption main"
_EPUB_GLOBAL_ATTRS = "id title lang dir xml:lang aria-labelledby data-reader-source-warning"
                     " data-reader-apparatus-item-id data-reader-apparatus-kind data-reader-apparatus-confidence"
_EPUB_ATTRS = {"a": {href, title, name}, "img": {src, srcset, alt, title, width, height},
               "th": {colspan, rowspan, scope}, "td": {colspan, rowspan}}
```

epub additionally keeps scrubbed inline svg (`svg g image path ... text tspan`, `:87-90`). dropped-with-content: `script style iframe form object embed svg meta link base template noscript` (web) and `script iframe object embed form meta base link style template foreignobject animate set feimage title desc metadata` (epub). anything else is unwrapped, keeping its text; in epub an unknown element *with an id* becomes a `span` to keep the anchor. `class` and `style` are never kept, in either policy. web keeps `id` (and `a[name]`) if well-formed but drops `lang`/`dir`. both policies end with `normalize_html5_shape` (`py/services/html_tree.py:80-130`) so libxml2 and an html5 browser build the same tree — this is what makes server and client offsets agree.

**canonical text** (`canonicalize.py`). block set (`:49-52`); whitespace `[\s ]+ → " "` in every text node, **including inside `<pre>`** (`:236-244`): code and preformatted line breaks do not exist in canonical text, only in html. `<br>` → `\n`; blank lines capped at one (`\n\n`). (i) whether two paragraphs are separated by `\n` or `\n\n` depends on whitespace between them in the source. `img alt` contributes nothing; ruby, mathml token text, `del`, `small` etc. are unwrapped so their text counts inline. offsets are python `str` indices, i.e. codepoints; the client maps them onto dom utf-16 via `apps/web/src/lib/canonicalText/domTextCursor.ts`. invariant `canonical_text == generate_canonical_text(html_sanitized)` is re-asserted at epub retention, web structure capture and html repair.

**blocks and tables.** `fragment_blocks` are written only for epub (split at `\n\n`) and are consumed only by search chunking. `fragment_tables` are written for epub, web, x and html repair, and used to decide whether a piece's cut falls inside a table (clipped tables are marked `data-nexus-incomplete-table` at read time).

### per kind

**epub** (`py/services/epub_ingest.py`). one fragment per readable spine item, in spine order; duplicates, zero-byte and blank-after-sanitize chapters are skipped, so `idx` is dense over survivors, not the raw spine index. ids are `uuid7`. package images become `/api/media/{media_id}/assets/{asset_key}` (png, jpeg, gif, svg+xml, webp; svg re-sanitized); **external http(s) images lose `src`** (not proxied); a missing image becomes a `data-reader-source-warning` placeholder (`span role=img` with an aria label) and a `MissingImage` source issue. internal links become package path + `#frag`. a `<body id>` becomes a leading `span id`. document-level `<html lang>`/`<body lang>` are lost (only body inner html is kept); `media.language` comes from the opf. **publisher css is discarded entirely.** note bodies stay in place in the chapter and in canonical text; markers and bodies are stamped with `data-reader-apparatus-*`; bodies are additionally sanitized into `reader_apparatus_items.body_html_sanitized/body_text`. navigation rows (`epub_nav_locations`, `epub_toc_nodes`) carry offsets and dom cuts.

**web article** (fetch, browser capture, feed, email). extraction in node: `node/ingest/ingest.mjs` (protocol 2: url and content-type in argv, bytes on stdin, json out), which tries a wikisource extractor, a single `<main>`, then readability with `keepClasses: true` (`node/ingest/article_extraction.mjs`), preserving in-document `#id` links; python calls it as a subprocess with a 40 s timeout (`web_article.py:356-397`). python then extracts embeds into `figure[data-nexus-document-embed-*]` placeholders, extracts apparatus, sanitizes (web policy), mints heading ids `nexus-web-heading-{idx}-{ordinal}-{slug}` where none exist, and canonicalizes. **exactly one fragment**, `idx=0`. external images are proxied through `/api/media/image?url=`. lost: svg, mathml structure, `dl/dt/dd`, `small/mark/q/abbr/del/ins`, `lang/dir`, `srcset`, dimensions, list `start`. browser captures go through the extension's bundled copy of the same extractor and the same `prepare_article`. email uses its html part, else `<pre>escape(text)</pre>` — whose line breaks then vanish from canonical text.

**x capture.** posts rendered as `<p>` with `<br>` per newline, links and `figure img` per attachment, then the web pipeline. the fragment is owned by the **capture** (`media_id = NULL`, `x_post_capture_id`, `idx=0`); media reach captures through `x_post_media`/`x_thread_posts`; images through `/api/x/captures/{id}/assets/{key}`.

**transcript** (podcast, video). sources: rss sidecars (vtt/srt/json/text, speaker from `<v>`), deepgram utterances, youtube captions. normalization: nfc + whitespace collapse + strip per segment; empty or non-positive-duration segments dropped; sorted by start time (`py/services/transcript_segments.py:34-71`). **one fragment per segment**, `html_sanitized = <p>{escaped text}</p>`, times and `speaker_label` set (`:84-110`). no sanitizer, blocks, tables or apparatus. a parallel `podcast_transcript_segments` table exists. (i) nothing checks that `generate_canonical_text("<p>…</p>")` equals the segment's normalized text, though both are nfc plus `\s` collapse.

**pdf.** **no fragments.** pymupdf text per page, normalized (cr→lf, form feed → blank line, nbsp → space, intra-line whitespace collapsed; **no nfc**) into `media.plain_text`, pages joined by `\n\n`, one `pdf_page_text_spans` row per page with label, size and rotation. the reader gets only a file url; selection geometry is computed by the client's pdf.js.

**contained work (text_part).** no body rows: a `media_parts` row with fragment/offset/dom-cut ends pinned to `source_generation`; html is clipped from source fragments at read time (`py/services/reader_text_slice.py`), with a `source_start_offset` per unit.

### what the client can rely on

only the allowlisted tags; no `class` or `style` anywhere, so typography is entirely the client's. headings, paragraphs, lists (without numbering attributes), tables (epub with `tfoot`/`scope`), figures and captions, inline emphasis, `sup/sub`, `code/pre` (whose whitespace is preserved in html only), `lang/dir/xml:lang` per element in epub only, svg in epub only. server-added attributes are `data-reader-apparatus-item-id|kind|confidence`, `data-reader-source-warning` and `data-nexus-document-embed-id|kind`; read-time additions include `data-nexus-incomplete-table` and x image attributes (`reader_document.py:187-243`). verse is whatever `<br>` and block structure the source used; indentation classes and small caps are gone. the frozen excerpt model can express `ol start/reversed` and `li value` (`excerpt.ts:19-20`), but the sanitizer strips those attributes, so they are always defaults: a small sign that the excerpt schema was designed ahead of the reading copy.

## 3. the wire

all json bodies are wrapped `{"data": ...}`. routes, request and response shapes:

| endpoint | request | response | notes |
| --- | --- | --- | --- |
| `GET /media/{id}/reader` (`py/api/routes/reader.py:83-94`) | none | `{data: ReaderDocumentOut, navigation_key: str|null}` (`schemas/reader_document.py:216-228`) | the **whole publication in one response**. prepared into a gzip temp file inside a repeatable-read snapshot, then streamed in 64 kib chunks with a content-length (`reader.py:46-80`). no pagination, no windowing, no etag. |
| `GET /media/{id}/document-map` (`reader.py:97-113`) | no query params allowed (rejected, `:103-108`) | `Data[ReaderDocumentMapOut]` (`schemas/reader_document_map.py:222-237`) | highlights, source references, connections, embeds, markers (`position ∈ [0,1]`), counts, `evidence_version`. also staged to gzip. |
| `GET /media/{id}/reader-apparatus/{item_id}?expected_identity=` (`reader.py:116-133`) | `expected_identity` required | `Data[ReaderApparatusDetailOut]` (`schemas/reader_document_map.py:127-139`) | full targets for one note marker, html bodies included; fenced on document identity. |
| `GET /media/{id}/reader-state?expected_identity=` (`reader.py:136-143`) | optional identity fence | `Data[ReaderCursorSnapshot]` | |
| `PUT /media/{id}/reader-state` (`reader.py:146-150`) | `CursorWrite` (`schemas/reader.py:288-297`) | `Data[ReaderCursorSnapshot]` | 409 `E_READER_STATE_CONFLICT` with `details.current`; 409 `E_READER_CONTENT_CHANGED` on generation mismatch. |
| `GET /media/{id}/file` (`reader.py:153-166`) | | `{url, expires_at}` | signed pdf/epub original. |
| `GET/PATCH /me/reader-profile` (`py/api/routes/me.py:71-87`) | `ReaderProfilePatch {expected, changes}` | `Data[ReaderProfileOut]` | 409 `E_READER_PROFILE_CONFLICT` with `details.current`. |
| `GET /x/captures/{id}/reader`, `/reader-state` (GET/PUT), `/document-map`, `/assets/{key}` (`py/api/routes/x_captures.py:45-95, 135`) | `CaptureCursorWrite` | capture document / snapshot / map | standalone x captures. |
| `GET /media/{id}/assets/{asset_key}`, `GET /media/image` (`py/api/routes/media_assets.py:36, 53`) | | bytes | epub resources and the image proxy. |
| public: `GET /public/resource-share...` `""`, `/document`, `/assets/{ordinal}`, `/apparatus/{ordinal}`, `/file` (`py/api/routes/public_resource_shares.py:67-103`) | token | summary, projected document, ordinal assets/notes, pdf bytes | units addressed by ordinal; no private bindings; media family locked so "no read mixes generations" (`py/services/public_resource_sharing.py:1-11`). |
| offline: `POST /pins/check`, `GET /pins/manifest`, `GET /pins/...component` (`py/api/routes/pins.py:38-55`), `GET /offline-catalog` | see `docs/downloaded-resources.md:26-29` | | the edition reuses `write_hosted_reader(pin_assets=True)` (`reader_document.py:382-437`), which rewrites the pdf url to `/api/media/{id}/file`. |
| highlights, passages, cards: `POST /authored/changes`, `GET /authored/changes`, `GET /authored/snapshot`, `POST /authored/scope-text` (`py/api/routes/authored.py:113-163`) | crdt `Change` batches (`node/authored/src/types.ts:110`) | feed of `FeedChange` | **there is no highlight crud endpoint.** highlights are authored resources replicated by command log; the server projects them into `highlights*` tables. |

**`ReaderDocumentOut`** is a discriminated union on `kind` (`schemas/reader_document.py:216-223`):

```python
class ReaderUnitOut(_Out):
    id: str; idx: int; html_sanitized: str; canonical_text: str; char_count: int
    href_path: str | None; t_start_ms: int | None; t_end_ms: int | None
    speaker_label: str | None; x_post: ReaderXPostOut | None = None

class ReaderTextBodyOut(_Out):
    identity: str; title: str; units: list[ReaderUnitOut]
    sections: list[ReaderSectionOut]   # {id,label,depth,at:ReaderPointOut,anchor_id}
    toc_nodes: list[ReaderTocNodeOut]  # {id,label,at|None,section_id|None,children}
    source_issues: list[SourceIssue]; embeds: list[DocumentEmbedOut]
    citation_occurrences: list[ReaderCitationOccurrenceOut]
    x_capture: ReaderXCaptureOut | None = None; x_article_content: XArticleContent | None
```

variants: `ReaderTextDocumentOut` (`web_article|epub`, `publication_generation: int|None`), `ReaderCaptureDocumentOut`, `ReaderPartDocumentOut` (`text_part`, units with `source_start_offset`, `provenance{source_media_id, source_generation, extent}`), `ReaderTranscriptDocumentOut` (`transcript_coverage: partial|full`, `transcript_navigation{key, chapters}`), `ReaderPdfDocumentOut` (`page_count`, `file{url, expires_at}`; no text at all). note that each unit ships **both** `html_sanitized` and `canonical_text` — the payload carries every book's text twice. epub documents are streamed one fragment row at a time on the server (`reader_document.py:480-518`) but the client still receives one json.

**limits stated.** `QUOTE_MAX_CODE_POINTS = 256`, context 128 (cursor quote context, `schemas/reader.py:22-23`); pdf highlight `MAX_QUADS = 512`, `MAX_EXACT_CODEPOINTS = 2000` (`py/services/pdf_highlight_geometry.py:12-14`); `MAX_SOURCE_ISSUES = 10_000` (`py/schemas/source_issues.py:63`); apparatus upserts bounded at 128 rows / 512 kib (`reader_apparatus.py:1-10`); context window 64 normalized codepoints (`text_quote.py:28`); pins/check ≤ 64 entries (`downloaded-resources.md:26`). no reader-document size cap. latency budgets exist only in issues: 3 s reader open, 4 s reading copy (`docs/issues/epub-alter-reader-latency.md`, `epub-reading-copy-storage-latency.md`; *alter* measured 3.0–3.5 s and 9.9–12.5 s).

**caching and revision semantics.** no http caching. freshness is carried by explicit identities: document `identity` (coordinate space), `publication_generation` (fence for writes and offsets), `navigation_key` (epub/piece navigation proof), `transcript_navigation.key`, map `evidence_version` (bumps when the viewer's readable annotations change, `schemas/reader_document_map.py:222-225`; invalidated through the media `annotations` lane, `highlights.py:171-231`). offline pin heads record a closed input vector of 30+ tables, each bumping a resource lane in the writer's transaction (`0360_pin_publications.py:10-40`).

## 4. addresses

**the text address** is `(fragment_id, start_offset, end_offset)`, half-open, codepoints into `canonical_text`, plus a **quote selector** `{exact, prefix, suffix}` with prefix/suffix = 64 normalized codepoints (`text_quote.py:28`). both are always stored; the offsets locate, the quote proves. epub locators may add `section_id`; pdf adds geometry; transcripts add times.

**the passage identity** is different: it is the *quote*, not the offsets. `anchor_key = sha256(canonical json {exact, prefix, suffix})` after nfc/whitespace normalization (`py/services/passage_anchors.py:9-22`; `node/authored/src/identity.ts:29-39`); the locator is a replaceable `locator_hint` (`models.py:258-262`). so passages survive reindexing by construction, while highlights' projection rows survive only while their fragment does.

**resolution.** `resolve_passage_selector` (`py/services/locator_resolver.py:375-450`) matches a normalized quote against the owner's *current* text scope; `unique` yields a locator, `ambiguous`/`no_match` yield nothing; the hint contributes only geometry the text cannot recompute (pdf quads on the same page, `:480-488`; times are recomputed from the matched fragment, `:440-442`). `current_locator` (`py/services/resource_items/locations.py:1371-1600`) is the per-kind proof that a frozen target still names the same words: text offsets by exact word equality at the stored offsets; notes and annotations by unique requote; pdf boxes only when `source_identity` (`g{gen}`) is unchanged, otherwise a unique quote recovers the **page only, never the old boxes** (`:1547-1578`); time ranges by identity or exact unit bounds and words (`:1579-1599`).

**"exact-only anchor relocation"** — the phrase is not in the code. the nearest code facts: (a) the server **never rewrites a highlight's projection** to a new location: "relocation belongs to the client that holds the saved quote, never to a server rewrite of the projection" (`py/services/highlights.py:7-8`); a highlight whose fragment is gone projects as `fragment_id: None` (`:355-372`) and the map marks it `Unavailable{Stale}` (`py/services/reader_evidence.py:252-271`). (b) relocation, wherever it happens, is unique-match-or-unresolved; context is a filter, not a tie-breaker, so a changed neighbourhood loses the highlight even when the words survive once (`docs/issues/highlight-reanchor-needs-unchanged-context.md`). (c) the offline spec's rule: "auto-relocate only for proven identical geometry/content or unique exact quote and context. an ambiguous match stays unresolved" (`docs/downloaded-resources.md:57`). (d) `docs/reauthoring.md:1079` records "saved references: unique exact-word relocation".

**pdf geometry**: canonical page space, cropbox top-left origin, x right, y down, unrotated; each quad becomes its axis-aligned bounding rect quantized to 0.001 pt; ordered top, left, bottom, right (`pdf_highlight_geometry.py:1-7`). page text for matching is `media.plain_text` partitioned by `pdf_page_text_spans(start_offset, end_offset, page_label, page_width, page_height, page_rotation_degrees)` (`models.py:797-809`). a target is admitted only when quads lie inside the page box (`py/services/reader_locations.py:275-293`). pdf highlights have **no text offsets** at all.

**transcript time**: fragments carry `t_start_ms < t_end_ms` (ddl checks on `fragments`); a highlight target can carry a `time_range` (`schemas/reader.py:84-87`); `transcript_time_range` locators are proved by identity or exact unit bounds + words (`locations.py:1579-1599`). transcript highlights use the fragment-offset anchor (`_TEXT_MEDIA_KINDS` includes video and podcast, `reader_locations.py:22`); afaict the authored locator type for them is `web_text_offsets` with `media_kind`, since `HighlightLocator` has no transcript variant (`types.ts:94`) — idk, unverified against the client.

**what reprocessing does today.**
- web refresh: all fragments deleted, one new uuid (`web_article.py:281-301`); "highlights and credits survive for re-anchoring" (`:285-288`) — meaning the authored record survives; the projection anchor dangles until a client re-saves it. cursors are remapped only when x embeds are involved (`docs/issues/web-publication-invalidates-saved-reader-cursors.md`). public highlight links 404 after refresh (`docs/issues/public-highlight-link-after-article-refresh.md`).
- epub: cannot be republished at all (`reader_publication.py:192-195`). navigation and apparatus repairs re-derive from the package against the *retained* bodies, reuse the retained fragment ids and assert canonical text unchanged; they replace only nav/toc/apparatus rows and do not bump generation (per the delegated read: `epub_ingest.py:482-483, 804, 843-844`). `docs/issues/epub-reprocessing-can-replace-reader-fragment-identity.md` notes `_parse` mints fresh ids, so any future republication must preserve identity explicitly.
- pdf: text and page spans replaced, generation bumped; highlight quads are unaffected rows but are only trusted while `g{gen}` is unchanged.
- reviewed html repair: allowed only when coordinates provably do not move (`reader_publication.py:374-654`).
- transcript replacement: replaces segments and fragments and retracts the content index (`py/services/transcripts/current.py:1-8`); identity changes with the unit ids.
- reindex: replaces `evidence_spans`/`content_chunks`; captured citations survive because they carry owner, words and locator (`docs/issues/reindex-invalidates-saved-evidence-targets.md`, 2026-10-28 note).

## 5. reading position

**model** (`py/schemas/reader.py:182-297`). one register per `(user, media)` (`reader_media_state`, `0306_baseline_schema.sql:1770`) holding `cursor jsonb` and `revision`. stored as `Positioned{locator}` or `Unresolved{previous_locator, capture_id, source_revision_id, excerpt, offset_in_excerpt, from_generation}`; null is a revisioned Empty tombstone. wire snapshot is `Empty{revision ≥ 0} | Positioned{revision ≥ 1, locator} | Unresolved{...}` (`:233-285`). the locator (`ReaderResumeState`) is one of:

```python
PdfReaderResumeState(kind="pdf", page≥1, page_progression∈[0,1]?, zoom∈[0.25,4]?, position?)
WebReaderResumeState(kind="web", target{fragment_id}, locations, text)
TranscriptReaderResumeState(kind="transcript", target{fragment_id}, locations, text)
EpubReaderResumeState(kind="epub", target{fragment_id: UUID, href_path, anchor_id?}, locations, text)
XReaderResumeState(kind="x", occurrence_id, capture_id, fragment_id, source_revision_id, locations, text)
# locations = {text_offset?, progression?, total_progression?, position?}
# text = {quote ≤256, quote_prefix ≤128, quote_suffix ≤128}
```

a cursor is therefore *both* an offset and a quote: the redundancy is what lets the server freeze an unresolved position honestly.

**write rules** (`reader_cursor.py:478-545`, `py/services/consumption/state.py:93-140`): equal locator converges (returns current, flagged unaccepted if the base was stale); otherwise `base_revision` must equal current revision, else 409 with current. `Unresolved` is replaced only with `adopt_unresolved=true` ("only the explicit read-from-here action", `schemas/reader.py:296-297`). x and piece writes must name `expected_reader_generation`; web writes always lock the publication row so a source replacement's remap cannot interleave (`state.py:100-114`). `fence` bumps revision without moving the bookmark (`reader_cursor.py:548-558`) to retire in-flight saves.

**what the server validates**: kind matches media (`:489-494`); web fragment id is canonical lowercase and owned and offset ≤ char_count (`:619-639`); epub fragment is owned, `href_path` equals its `epub_fragment_sources.package_href`, and either offset ≤ char_count or `anchor_id` names an element in the fragment (`:596-616`); x occurrence matches current composition (`:579-593`); piece offset within its displayed interval (`:506-532`). progression fields are range-checked only.

**device versus canonical**. the server knows one account cursor. device-local position, pending writes, conflicts and "this device / account" choices are client state (`apps/web/src/lib/reader/deviceProgress.ts:13-29`: `ProgressView` kinds Canonical/Pending/Conflict), specified in `docs/downloaded-resources.md:58` ("compare-and-set against the canonical base and expected publication... divergent progress preserves both... never adopt an unresolved locator through mere navigation"). rust pr 39 moves exactly this (`docs/rust-migration-prs.md:83`).

**remap on republication**: only x compositions are remapped, via a unique-quote match against the new units, else `Unresolved` with the frozen excerpt (`reader_cursor.py:346-417` for captures; `capture_x_cursor_remap`/`remap_x_cursors`, `:78-305`).

## 6. reader profile

seven fields, account-wide (one row per user, `reader_profiles`, pk `user_id`, `0306_baseline_schema.sql:1783`); "there is one account profile" (`docs/downloaded-resources.md:59`).

| field | values | default (`py/services/reader_profile.py:11-19`) |
| --- | --- | --- |
| `theme` | `light`, `dark` | `light` |
| `font_family` | `serif`, `sans` | `serif` |
| `font_size_px` | int 12–28 | 16 |
| `line_height` | 1.2–2.2, `numeric(3,2)` | 1.5 |
| `column_width_ch` | int 40–120 | 65 |
| `focus_mode` | `off`, `distraction_free`, `paragraph`, `sentence` | `off` |
| `hyphenation` | `auto`, `off` | `auto` |

validated three times: pydantic (`schemas/reader.py:105-150`, strict, no numeric strings, no nulls, `expected` and `changes` must name the same fields), db check constraints, and the default authority (columns have no server default; `READER_PROFILE_DEFAULTS` is "the one preference-default authority", `reader_profile.py:10`). patch semantics: per touched field, current must equal `expected` or already equal `changes`, else 409 with current (`:30-52`). a missing row is seeded from defaults on first patch. themes are two enum values; there is no theme object, no per-book or per-kind override, no margins, no justification, no paragraph spacing, no letter spacing. font families are abstract names; the client maps them to stacks (`apps/web/src/lib/reader/typography.ts:7`, where `sans` names a literal `Inter` that is never defined, `docs/issues/reader-sans-profile-names-a-literal-inter.md`).

## 7. durable promises and the identity each depends on

| promise | identity it depends on | breaks if |
| --- | --- | --- |
| saved highlights paint where they were made | authored `SelectionCapture{locator(fragment uuid, offsets), quote, excerpt, publication.generation}` + projection `highlight_fragment_anchors`; pdf: page + quads in canonical page space | fragment uuids or canonical text change; pdf page geometry changes |
| highlight annotations | highlight id; `body_sha256` for quotes into the annotation | — (owner-private, independent of source) |
| notes citing passages, links | passage anchor id = uuidv5(account, source_ref, sha256(normalized exact/prefix/suffix)) | normalization changes (nfc version, whitespace class) — already observed across unicode 15/17 (`docs/issues/passage-binding-unicode-version.md`) |
| cards (`docs/cards.md:13, 28`) | card answer is a `ResourceRef` to `note_block`, `highlight` or `passage_anchor`; reviews render the frozen excerpt (`ReaderExcerpt`) with a link back | any of the above |
| chat/agent citations | `CapturedEvidence` snapshot on the edge: owner ref, words, locator, `source_identity` `g{gen}` (`evidence.py:1-8`) | canonical coordinates move without the words (offsets) — recoverable by unique requote except pdf boxes |
| cursors | `(user, media)` + locator by fragment uuid/offset + quote context | fragment uuids change without remap (web today) |
| reading-copy offsets of apparatus, sections, toc, embeds, pieces | `(fragment_idx or fragment_id, canonical offset)`, piece pinned to `source_generation` | any recanonicalization |
| public shares | `resource_grants.share_token` → subject (media or highlight); units by ordinal; highlight subject requires its anchor to resolve now (`public-highlight-link-after-article-refresh.md`) | anchor dangling; ordinals reordering |
| offline copies | edition = document identity + component digests; overlay keyed by identity; cursor(ref, publication) | identity strings change shape; `write_hosted_reader` output changes without an edition bump |
| agent tools | `ResourceRef` strings (`scheme:uuid`, 17 schemes, `identity.ts:6`), locator json grammar (`py/schemas/retrieval.py`), `resolve_passage_selector` semantics | renaming locator fields (note the existing uppercase-uuid disagreement, `docs/issues/retrieval-locator-identity.md`) |
| content-index citations, oracle anchors | evidence span / chunk ids (derived) | reindex — by design; captured snapshots are the durable layer |

the common substrate is **fragment uuid + codepoint offset + normalized quote**, and behind it the frozen canonicalizer. a redesign may change html, units, rendering, pagination and wire envelopes; it may not change `canonical_text` for an existing fragment, the quote normalization, or the resource-ref grammar, without a census-and-rewrite migration of authored state on every device (authored state is a replicated crdt log, so the rewrite is a *command* every replica must accept, not a sql update).

## 8. what a from-scratch design would change, and at what cost

**worth changing.**

1. *one address type.* five point/range/locator shapes and three naming schemes (`fragment_id` vs `unit_id` vs ordinal) describe one concept. a single `TextPosition{unit, offset}` plus `TextRange`, with kind-specific extensions (geometry, time) as separate optional facets, would absorb most of the adapter code in `reader_evidence.py`, `locations.py` and `locator_resolver.py`. cost: wire and authored-format change; authored locators are persisted in every replica and in edge snapshots, so old variants must remain readable forever (read-old, write-new). moderate.

2. *stable unit identity across reprocessing.* today fragment uuid = publication-scoped. a content-addressed or `(media, ordinal-in-source, content hash)` identity, or an explicit old→new correspondence table written by the publisher, would let web refresh preserve highlights and cursors without quote heuristics. this is the actual fix for four open issues (web cursors, public highlight links, highlight reanchor context, epub reprocessing). cost: a publisher-side correspondence step; existing rows keep uuids. low-to-moderate, and it is additive.

3. *windowed document delivery.* `GET /media/{id}/reader` sends every unit with html and canonical text twice over. a manifest (identity, units with char counts, sections, toc) plus per-unit bodies would cut cold-open cost and make the offline edition a natural set of components. the offline spec already wants immutable members. cost: client virtualization; the server already streams fragments row-by-row, so the server half is small.

4. *drop canonical text from the wire* if the client recomputes it, or drop it from storage if the server can — but not both. today both sides compute it (python and typescript), and both are pinned to unicode 15 tables. a single shared implementation (the rust core the migration intends: "a small rust library holds the rules that must agree across hosts", `docs/rust-migration.md:3, 43`) is the right home. cost: proving byte-identical output on every stored fragment before cutting over; the docstring already demands this (`canonicalize.py:14-17`).

5. *profile as a typed preference set with room for per-kind overrides* (pdf zoom vs text typography already leak into the cursor: `zoom` lives in `PdfReaderResumeState`). cost: trivial; seven columns.

**what the rust plan already intends to change.** milestone 4 moves the document, contents map, footnotes and private images (pr 33), captures (34), pdf locations (35), public reader (36), navigation repair with "require the inspected generation" (37), citation resolution "retain captured owner, words and locator" (38), cursors with device reconciliation (39), profile with device field-merge (40), downloadable editions (46-48) (`docs/rust-migration-prs.md:73-92`). milestone 5 moves highlight bounds/annotation (pr 52) and passage capture (49). the plan's stance is preservation, not redesign: "if both pass, keep the existing identity" (`docs/rust-migration-coverage.md:79`); "give durable things durable identities... test their current resolver... before proposing a new identity" (`docs/rust-migration.md:62`). the one intended structural change is moving shared rules (canonicalization, quote normalization, card scheduling) into one rust library called natively and via wasm (`rust-migration.md:43`), which would retire the python/typescript duplication. nothing reader-related exists in `rust/server/src` yet (only libraries/admission/library index).

**essential versus accidental.**
- essential: immutable coordinates for saved work; quote + offset redundancy; unique-or-unresolved matching; generation fencing of writes; the generation/edition/overlay split; captured evidence that never re-reads current words; owner-private annotations.
- accidental: fragment uuids scoped to one publication; web articles as one giant fragment (all highlights in a long article share one unit, and any refresh changes it); epub publish-once as a substitute for an identity-preserving republication; duplicated canonicalizers; per-kind cursor locator schemas; `html_sanitized` and `canonical_text` both on the wire; the `prefix/suffix` as match filters rather than tie-breakers; the highlight projection's missing generation column.

## 9. open reader debts that are model problems, not bugs

- `web-publication-invalidates-saved-reader-cursors.md`, `public-highlight-link-after-article-refresh.md`, `highlight-reanchor-needs-unchanged-context.md`, `epub-reprocessing-can-replace-reader-fragment-identity.md` — all one problem: unit identity does not survive republication and there is no correspondence owner.
- `passage-binding-unicode-version.md` — passage identity depends on the host's unicode version; the identity function is not actually a function.
- `epub-long-text-whitespace-projection.md` — canonicalization depends on libxml callback boundaries; the coordinate function leaks parser internals.
- `epub-retained-inline-text-order-differs-from-source.md`, `reader-epub-source-only-anchors.md`, `reader-epub-source-correspondence-drift.md` — retained html is not provably faithful to source, and fixing it would move coordinates; the model has no fenced "recoordinate with remap" operation.
- `epub-svg-presentational-text-counted.md` — canonical text counts invisible text; "what is text" is defined by sanitizer structure, not rendering.
- `reindex-invalidates-saved-evidence-targets.md`, `oracle-anchor-span-identity.md`, `oracle-verse-anchors-cross-content-chunks.md` — derived index ids used as durable references; resolution cannot cross fragment/chunk boundaries.
- `pdf-highlight-matching-mixes-publication-snapshots.md`, `agents-cannot-cite-pdf-text.md`, `source-reveal-loses-pdf-and-time-extents.md`, `pdf-chunk-reveal-geometry-is-only-estimated.md` — pdf has no text coordinate system of its own; geometry and text live in separate, unfenced tables.
- `retrieval-locator-identity.md`, `reader-citation-renames-the-wire.md` — locator grammar has two validators and multiple spellings.
- `media-passage-words-vanish-with-their-source.md` — the contract for passage words after source deletion is unwritten.
- `apparatus-source-order-inverts-nested-notes.md` — cites `docs/modules/reader-implementation.md:278` as the product contract; that file was deleted in `fb4cae805` (2026-11-30), so the apparatus ordering contract now exists only in code.
- `epub-alter-reader-latency.md`, `epub-reading-copy-storage-latency.md`, `public-epub-manifest-read-cost.md`, `resource-reader-loads-full-body-before-limit.md` — whole-document reads are the unit of transfer everywhere.
- `reader-sans-profile-names-a-literal-inter.md`, `reader-serif-has-no-bundled-face-on-android.md`, `reader-profile-refuses-changes-offline.md`, `browser-reader-profile-reload.md` — the profile names abstract families with no server-side or bundled meaning, and has no offline merge yet.
