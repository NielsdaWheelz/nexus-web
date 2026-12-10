# the coordinates: one text, one rule

baseline `2320c0ce0`. part three of [the reader](reader.md). basis: [backend contract audit](reader-research/backend-contract.md), [podcast resume](podcast-resume.md) for the binding. owner answers 2, 9, 13, 15 and 27 to 30 in the index. revised twice after adversarial review on 2026-12-09, each time against the code; what the reviews cut and corrected is in the costs. server, web, the installed webview and the public reader. no wire shape change, no format revision, no schema change. one stored-data migration.

**the grammar.** an address is a fragment and a code-point offset into its canonical text. one function makes that text. the browser's tree is the tree. where offsets and a quote disagree, the quote decides.

## what is wrong

python makes canonical text by walking libxml2's tree of the stored html. the browser builds an html5 tree from the same string and typescript walks that. the trees differ wherever the two parsers repair misnesting differently: under tables most often, and also at a heading inside a heading, a `p` closed by a block inside an inline, an `image` outside svg and a `pre`'s leading newline. libxml2 also hands text over in pieces, at every carriage return and at 524,288 characters, and python collapses whitespace in each piece alone. where the two texts differ the client refuses the whole unit: no mark, no selection, no position. a third walker proves excerpts and a fourth cuts them. quotes are normalized by six functions on three unicode versions, and their context is cut three ways, so one passage can mint two ids. the server stores a highlight's offsets as sent and never reads its quote. nothing has ever compared the two texts over the stored corpus.

## capability and content

| feature | designer | contract |
| --- | --- | --- |
| **marking** | interaction | every unit of every stored text can be marked and found. an excerpt of svg text or of part of a table is still refused, and a unit the browser itself has altered refuses whole, as now. |
| **one passage, one id** | — | the same words captured on the desk, the handset, by the librarian and by the picker are one passage. |
| **a mark sits on its words** | interaction | on the page, in the highlights list and in search. a mark whose quote is not found keeps its quote, colour and notes, stays in its source's list as unplaced, and is named in the cut's evidence. no new copy. |

## the rule

`rust/text`. it is the present python rule on the browser's tree, with whitespace collapsed per text node.

1. **tree.** the stored string parsed as an html5 fragment in a `div`, scripting on, as a browser parses it. its events are the finished tree in document order: elements with their namespace (html, svg, mathml) and their attributes named as html writes them; text nodes as the parser leaves them, a leading U+FEFF among them; comments; a `template`'s contents as its children. the `div` emits nothing.
2. **skip** `script`, `style`, `noscript`, `template`; an element with `hidden` in any value; one whose `aria-hidden`, lowercased, is `true`; all inherited. a comment gives no text and still parts the texts beside it. an x-post embed figure keeps its boundary newline, loses its subtree and adds no closing one.
3. **blocks** are the 25 tags of `canonicalize.py:50-53`. a visible block's open and close each append `\n` unless the text is empty or ends in one. `br` appends `\n`.
4. **text.** in each text node, every run of whitespace (unicode `White_Space` and U+001C to U+001F, 29 code points) becomes one space. `pre` too.
5. **then** nfc over the whole text, by unicode 15.0's tables, scalars unassigned in 15.0 untouched; then every whitespace run holding two or more newlines becomes `\n\n`; then both ends and each line are trimmed.
6. **written back,** a tree is html's own fragment serialization with two additions: a carriage return in text or in an attribute's value is written `&#13;`, and a `pre`, `textarea` or `listing` whose text begins with a newline gets one more. **a string is storable when `serialize(events(s)) = s` and no element sits more than 511 deep,** a child of the `div` being 1: then the tree the server computes on is the tree a browser builds from what it is sent, stored or transformed. html's parser is not idempotent. a tree it returns can write a string that reads back as another tree: an `a` reopened across a table, a `form` opened under an open form's child, foreign content that changes namespace. so `serialize(events(·))` is never stored unchecked. `fixpoint` writes and reads again until the string stops changing, and returns it with its events. it returns nothing after 128 passes, and nothing for a tree deeper than 511. the depth is the least a browser keeps: webkit keeps 511 levels, chromium and firefox 512, and each hangs a deeper element on an ancestor, so the tree is no longer the server's and its text can move. the passes are a cap, not a law: a misnested `a` or `nobr` moves at most eight levels a read, so 64 reads carry one across the deepest tree allowed, and the cap is twice that. every writer stores what `fixpoint` returns and takes its text from the events returned with it. the sanitizer then asks its policy of that tree, and refuses unless every element is one its variant keeps, every attribute one that variant keeps on that element, and every link and source of a scheme that variant allows. it asks and never rewrites: its walk proxies, absolutizes and drops sources, and is not idempotent.

the grapheme batches, the long-cluster refusal and the client's drift error go: one pass has no batch to overflow. the pass is linear; pr 1 times it on a megabyte of combining marks.

## rules

1. **one function each.** `canonicalize` is the only code that turns markup into canonical text. `normalize` is the only normalizer, `quote_context` the only maker of context, with one body for its free and prepared forms. `place` the only placer, and `passage_id` the only minter.
2. **one parser and one serializer for stored html.** `html_tree.parse` builds its lxml tree from `events`, foreign elements under their namespace; `html_tree.serialize` writes one back through `serialize` and returns its fixed point, raising when it has none; a transform's own checks (the clip's text, the public policy's text) run on what it returns. every server read and write of stored html goes through them: the clip, the part document, link rewriting, the public policy, heading anchors, pin publication, the text scope, part discovery, apparatus, public sharing, transcript publication. only the sanitizer parses anything else, and only unsanitized input. cuts stay paths, now paths in that tree.
3. **publication asserts,** per fragment, at every writer, and refuses otherwise: the html is storable, and `canonicalize(events(html)).text = canonical_text`. a writer has both from `fixpoint`: the string it returned, and `canonicalize` of the events returned with it.
4. **the quote decides.** an anchor's span is the mark's last known place: a hint. `place` believes the hint first: if the text there reads the quote, the mark is there. otherwise it believes the occurrences of the quote whose context fits; if there are none, every occurrence. of those it returns the only one, else `Many`; with no occurrence, `None`. a blank quote is `Empty`, and its hint stands only under its own, non-null generation.
5. **the server places what it stores.** projection calls `place` over the mark's whole source, read in the transaction that writes the anchor. admission checks that a capture exists and agrees with its selector; it neither slices by offsets nor refuses a mark for where it sits. `One` writes the span found. `Many` and `None` write the range the selection names. **placed is asked, never stored.** a stored span says where the mark last sat, not that its words are there. membership and order read it as now: the part that holds the mark, the grant that covers it, where it sorts. wherever a mark's words or its exact place are shown, the reader of the span asks `reads`, and shows the mark unplaced, by the quote it carries, when the answer is no. a read does not search: every write does, so a span either reads its quote or the mark was unplaced when last written.
6. **the client places at paint** by the same function. it offers the hinted unit first. a result other than the hint counts only when the reading is a whole publication. in a part, a mark whose hint does not read is unlocated, as now, and so is a passage arriving there: a part's units reach the client trimmed at their cuts.
7. **validation never normalizes.** it checks a carried passage id against the carried tuple as written. text is normalized once, at capture, so a tuple captured under an older table cannot fail and block the queue.
8. **the client checks a unit** by text: it emits the unit's dom as events, runs `canonicalize`, and accepts when the text equals the unit's. adjacent dom text nodes are one event. a refusal is counted in reader state.
9. **each host loads the rule with its first caller.** the page compiles it beside the store, in `openAuthoredStore`, and awaits both; a read painted before the store does not call it; the authored worker awaits it in `worker.ts`, in the open, before it dispatches an operation that reads text (`protocol`, `close` and `retire` do not wait: a rule that will not load must not pose as a stale build or block a sign-out); a load that fails is forgotten, so the next `ready` tries again; the node helper, a new process per call, compiles it from bytes in its bundle. the public reader loads it when it first needs it. no call site waits: on the page every caller runs behind the open store, which has awaited the rule.
10. **one revision.** native and wasm come from one crate revision, the one the release's source sha already names.
11. **400 ms** from the end of a selection to a usable dock, and from a find keystroke to selectable results, on the largest stored chapter. the rule adds at most 50 ms, cold, to reader open, the highlights pane, the worker's first merge and one helper call.

## contracts

```rust
// rust/text/src/canonical.rs
pub enum Ns { Html, Svg, MathMl }
pub struct Attr { pub name: String, pub value: String }
pub enum Ev { Open { ns: Ns, tag: String, attrs: Vec<Attr> }, Close, Text(String), Comment(String) }
pub struct Run { pub at: u32, pub len: u32, pub event: u32, pub lo: u32, pub hi: u32 }
pub struct Canon {
    pub text: String,
    pub bounds: Vec<u32>,   // start, end per Open, in order. code points
    pub runs: Vec<Run>,     // sorted by `at`, then by source order
}
pub fn canonicalize(events: &[Ev]) -> Canon;   // pure. native and wasm
pub fn events(html: &str) -> Vec<Ev>;          // html5ever. native only
pub fn serialize(events: &[Ev]) -> String;     // rule 6 of the text. native only
pub fn fixpoint(html: &str) -> Option<(String, Vec<Ev>)>;   // rule 6: the string `serialize(events(·))` leaves alone, and its events. None past 128 passes or 511 deep. native only
// rust/text/src/quote.rs. native and wasm
pub struct Norm { pub text: String, pub bounds: Vec<u32> }   // bounds[i]: the lowest raw code point normalized i came from, and one past the end
pub fn normalize(text: &str) -> Norm;                         // nfc by 15.0; whitespace runs to one space; trimmed
pub struct Normalizer;                                        // nfc and whitespace runs in pieces, untrimmed: push(text, last) -> chunk, start, edits. bound for wasm alone: no server code normalizes in pieces
pub fn quote_context(text: &str, start: u32, end: u32) -> (String, String);   // 64 normalized code points each side of a raw range, trimmed, inside `text`
pub struct Source { pub text: String, pub fragment: u32, pub base: u32, pub start_cut: bool, pub end_cut: bool }
pub struct Span { pub fragment: u32, pub start: u32, pub end: u32 }           // raw code points of the fragment's text
pub enum Placed { One(Span), Many, None, Empty }
pub struct Sources;
impl Sources {
  pub fn new(sources: Vec<Source>) -> Self;
  pub fn context(&self, span: Span) -> (String, String);
  pub fn place(&self, hint: Option<Span>, exact: &str, prefix: &str, suffix: &str) -> Placed;
}
pub fn passage_id(account: Uuid, source_ref: &str, exact: &str, prefix: &str, suffix: &str) -> Uuid;
```

- **a run** says canonical code points `[at, at + len)` come from utf-16 units `[lo, hi)` of event `event`. three kinds: text, where the code points are the source's own and a range inside the run is cut by counting code points; a collapsed run, one space from many units; a made newline, whose event is the open, close or `br` that made it, with `lo = hi = 0`. a code point composed from several source scalars has one run for each, at the same `at`.
- **both mappings are today's,** restated on runs. canonical to source: the source spans of every run that meets the range, in document order; spans that do not touch stay separate ranges, as `domTextRanges.ts` returns them now. source to canonical: the run holding the point; inside a collapsed or composed run a start goes to `at`, an end to `at + len`. a range that meets only made newlines selects nothing.
- **events are a parser's.** `canonicalize` and `serialize` take a balanced list whose tag and attribute names a parser made: `events`, or a walk of a tree. they panic on another, and `serialize` writes a name as given. a walked tree also keeps what a parse guarantees: a void element has no children, and no carriage return sits in a comment or in the text of a raw-text element, where `&#13;` would be five characters. `serialize` panics on such a carriage return.
- **an interval keeps its edge space.** `Normalizer` does not trim: where the text it is given begins or ends in whitespace, its output begins or ends in one space. a piece of a longer text is cut there, and at a cut that space is context, the fact `place` reads from the raw slice. `normalize` is the same text trimmed. the scope store's chunks have always held the space. its scanner trimmed it away at a cut and accepted a letter there until pr 3, which makes it refuse one, as `place` does.
- **a `Norm`'s bounds can step back** where nfc reordered or composed marks, since each is the lowest source of its code point. a raw range taken from them is checked by normalizing it, as `place` does.
- **`bounds`** are python's of today (`canonicalize.py:149-156, 215-232, 287-291, 345-366`): taken after trimming and composition; an element with no text sits where the next text begins; a slot keeps its side of its boundary.
- **`place`** is asked of sources prepared once. `Sources` is built from every source offered, copies and indexes each one once, and answers any number of quotes: the python binding and the wasm export give it as an object with `place` as its method, and no caller passes text per quote. it takes each source as a slice of a fragment's text at `base`, cut or whole at each end. it matches under `normalize` on both sides and returns raw ranges whose normal form is the quote. at a cut end, context running past the slice need only agree inside it. whitespace at a cut end is inside it: where a slice begins with whitespace, the context shows a space before the slice's first word, and likewise at its end. two slices that hold one occurrence hold one occurrence. a result other than the hint counts only when every source was offered. this is `match_quote_in_sources` of today with a hint and the fallback of rule 4, and one refusal more: today's matcher overlooks the space at a cut end when the context runs past the slice, and accepts a letter there.
- **the scoped store's scanner is not `place`.** `ScopeQuoteScanner` reads the store's persisted normalized chunks, which `place` cannot take, and answers for a scope, which is not every source: a passage is in a scope when its quote sits there with its context, and only then. rule 4's fallback is not its to apply. it keeps `place`'s rule at a cut end and nothing else changes in it; the excerpt and search gates of `queries.ts` and a pdf's passage arrival go on calling it. on the page, where the live text is in hand, a passage's arrival asks `place` as a mark's paint does: in the reader (`annotations.ts`), in a note's body (`LocalNote.tsx`) and in an annotation's body (`HighlightPaneBody.tsx`). a body is one whole source, so rule 4's fallback counts there, as it does for the server that minted the locator.
- **`quote_context`** takes the text the caller may read. a part's capture stops at the part's bounds. the scoped reader cuts the chosen interval from the fragment and prepares that slice once per batch.
- **`passage_id`** is today's recipe, unchanged: sha-256 of the json object `exact`, `prefix`, `suffix` as `JSON.stringify` writes it, then uuid v5 of `passage:<byte length of source_ref>:<source_ref><hash>` in the account's namespace. it hashes what it is given. an existing binding still wins.
- **across the wasm boundary:** one call per unit; events go in as a tag table, one text buffer and one `Uint32Array`; `bounds` and `runs` return flat.
- **the crate** is new and sits beside `rust/podcast-resume`, built and bound the same way: a native python package `nexus_text`, a wasm bundle. android builds neither; the webview's wasm serves the handset.
- **python.** structure capture (elements, anchors, apparatus stamps, embed slots, table bounds, paths) reads `events` and `bounds`; it no longer walks. `source_excerpt.py` reads `runs`. the sax target, its transforms and its native projection go.
- **typescript.** `node/authored/src/rules.ts` exports `ready` and the functions above, each landing with the pr of its first caller: `normalize`, the streaming `Normalizer`, `quote_context` and `passage_id` in pr 2, `Sources` with its `place` method in pr 3, `canonicalize` in pr 5; the wasm exports no function the typescript does not call. the package exports it as `@nexus/authored/rules`, the only path by which the application reaches it. the authored package imports nothing else for text, and normalizes no quote or passage by the host's `String.prototype.normalize`: a raw range is checked by normalizing its slice, as `place` does, and where that fails the passage is unplaced. (`unicode15.ts` keeps the host's forms for the panel filter's case folding and for the walker pr 5 removes; neither is a quote.) the node helper compiles its embedded bytes synchronously (those bytes are reproducible only on x86_64 gnu linux with the pinned toolchain, see [the platform issue](issues/helper-bundle-is-reproducible-on-one-platform.md)); the worker begins its load when it starts, before its first operation asks for it. a quote holding a lone surrogate is refused at capture. every pr that touches `node/authored/src` regenerates `helper.mjs`, which the test script compares byte for byte.
- **the dom adapter** (`lib/canonicalText`) shrinks to an emitter over a root with an exclusion predicate (embed chrome, nested units) and the two mappings. the reader, the excerpt proof and chat find share it.
- **an anchor** is `(highlight, fragment, start, end)`, always a range, as its table's check requires. `reads(slice, exact) -> bool`, in `text_quote.py`, is the one question a display asks: the slice at the span and the quote are equal after `normalize`. the display readers are the highlights list (`highlights.py`), the map's ticks (`reader_document_map.py`), the locator resolver and a capture's evidence locations (`resource_items/locations.py`); each selects the slice with the span. on the wire an unplaced mark takes the form each response already has for one, and no response gains a shape: the highlights list's `FragmentAnchorOut` carries its fragment and null offsets, a pairing it already allows; the map's evidence is its `Unavailable` with reason `Stale`, so there is no tick; the locator resolver and a capture's evidence locations answer their `unavailable` with `location_unavailable`. the span stays in storage, where membership and order read it. the membership readers are not touched: `auth/permissions.py`, `media_text_scope.py`, `resource_grants.py`, `resource_graph/owners.py`, `x_source.py`, `search/projection.py`, `search/sources.py` (its locator carries the hint and the quote, and the client places).
- **the public reader's** content policy gains `wasm-unsafe-eval`. its html policy keeps `caption` and comments: dropping one joins the texts beside it, and the policy's own text check then refuses the unit.

## the cut

a stored-data migration, run once by `python/scripts/recanonicalize.py`, deleted when verified. it moves every fragment to rule 3. **nothing is skipped:** an unmigrated article would fail the outline's own assertion on every open.

**the count** (pr 1; read-only; a restored backup). it needs the crate and today's python rule, which pr 4 deletes:

- fragments whose html or text changes, by owner (a media, a capture, a transcript) and by kind (html alone, text). a text change has one of two causes. `tree`: today's python rule, walking the new tree's events, gives the new text, so the two parsers alone account for it: a repair, a carriage return, a long node. `rule`: it does not. **`rule` is empty,** or the crate is wrong. each text change carries its first differing code point and the text around it.
- fragments with no fixed point: over the cap, each with its depth and its last two strings; deeper than 511. none is expected over the cap. one is an html `plaintext`, a cycle or a deep misnesting, and is read before the rule is blamed.
- fragments whose first write reads back as another tree, the ones `fixpoint` takes a third pass for: each with the first event at which the two reads differ, by its path in the first write, and whether its text differs. `reparse` is a column beside the first difference, not one of its values. and the most passes any storable fragment took.
- every row of the table below that touches a changed fragment, each store counted alone; changed media by pinned and unpinned; server manifests of changed media.
- every stored passage: is its id the one `passage_id` mints from its stored tuple, and is its tuple already normal. every anchor: what `place` returns for it on today's text.

**a capture or transcript fragment whose text or tree changes stops the cut.** both are immutable by contract (`models.py:680`, `authored/scope.py:291`): nothing advances when one changes, so its identity, cursor and caches must stay true. one that is only respelled, its first write already its fixed point, is rewritten in place: a browser builds the same tree from the old string and the new, and the rehearsal shows each of its stores, re-derived from the new html, equal to what is stored. one whose stores differ stops the cut too. the count is expected to find respellings (a transcript's `&#x27;` and `&quot;`, a capture's no-break space and bare attributes), no changed text and no `reparse`. if it finds either, this contract is revised before pr 4.

**the rehearsal** (pr 4's red; the script's dry run on the same backup, with pr 4's adapters):

- for every unchanged fragment, each store re-derived under the rule equals what is stored: blocks, tables, navigation, apparatus, embeds, and `bounds` against every stored anchor row. no difference.
- for every changed media, the apply's plan: each row's new value, each row named below, and every family that would stop.
- for every epub, regeneration from the retained file reproduces the cut's bodies.
- for every fragment, what the sanitizer's question says of its fixed point: none refused, or each named by variant and by the first element or attribute it names.

the owner has ruled the parser is adopted whatever these say. they decide what the apply must handle. **every named row is disposed by the owner before the release, and the apply stops before its first write on any class it has no rule for.** production is counted again under the fence; the backup is not trusted to match it.

**apply.** the app is closed while it runs, and a backup is taken as it closes. a family is a source and its parts, locked in id order, written in one transaction. a family already at rule 3 has only its anchors placed again, so the script may be run again after a stop. a family that cannot be proved is rolled back and named, and the release waits on it.

| store | disposition |
| --- | --- |
| `fragments.html_sanitized`, `canonical_text` | written in place; fragment ids kept |
| `fragment_blocks`, `fragment_tables` | the media's rows deleted, then written by their writers from the new bodies |
| `epub_toc_nodes`, `epub_nav_locations` | re-derived from the retained file (`derive_epub_navigation`). an id that hashes an offset or a path changes when its input does; an id that is an href does not |
| `reader_apparatus_items`, note groups | epub: re-derived from the retained file (`derive_retained_epub_apparatus`). web: by the article's writer from its retained source |
| `document_embeds` offsets | x: re-derived from slots. others: the bounds of the figure that carries the embed's occurrence key. decisions keep their keys |
| `highlight_fragment_anchors` | every anchor, on changed media or not, placed again by `place` from the stored quote, with its old range carried through the alignment as the hint. a mark `place` cannot place keeps that carried range. authored selections are not rewritten |
| `reader_media_state.cursor` | by `reader_cursor`'s own remapper (the same text, the whole unit, a ±64 window, the embed's occurrence), given the old text read before the write; else unresolved and named |
| `media_parts` of a changed source | offsets through a code-point alignment of old text to new; a cut moves to the one element of the stored tree that its old element became, and is not carried when there is none or more than one (a mark set on the old element and read back after `fixpoint` finds it across every pass). a part is carried only when the html5 tree of its old clip equals the tree of its new one, elements and text. it is then proved and re-pinned at the new generation (`_set_extent`), and what follows a body change runs directly: `update_part` would compare and find nothing changed |
| `media_part_candidates` of a changed source | dropped; discovery runs again |
| section witness | recorded for the final generation (`record_section_witness`) |
| chunks, evidence spans, embeddings, claims, search rows | one index job per changed media, inserted in its family's transaction. the indexer clears the old rows, and with them every unauthored edge to an old chunk or span and its view state |
| the publication generation | advanced once per changed source. for a pinned source, by an override of `require_unpinned_source` that exists only in this script |
| downloaded editions | nothing written: the pin triggers see the fragment write and the next pin check rebuilds the edition. a grant to a part alone is refused the old extent until then |
| saved references, question attachments, citation snapshots, passage and oracle anchors, message retrievals, evidence admissions, device visits | untouched. each reads as after any refresh: a reference with no quote keeps its offsets, a snapshot that checked a literal slice reads as changed, a visit of an old generation is dropped. the count prints each |
| stored passage ids | untouched. a passage whose stored tuple is not the rule's normal form keeps its id and is named |
| pdf text and geometry | untouched: not canonical text |

a family with no retained source, or whose regeneration does not reproduce its bodies, is one the apply has no rule for.

**verify.** rule 3 holds for every fragment. the index queue is drained and each search family answers by its own ids. every part of a changed source opens. twenty sampled highlights, every unplaced one and every unresolved place are reopened by hand. a handset that holds the old edition of a changed media and a pending mark on it syncs: the mark is placed by its quote, the edition is replaced, and it reopens offline. evidence, with the exact script and its plan, is hashed outside scratch.

## the count

| lab result | count |
| --- | ---: |
| fragments counted | 10 |
| text changes with cause `tree` / `rule` | 3 / 0 |
| html-only changes | 3 (two article fragments and one transcript respelling) |
| unchanged fragments | 2 (both svg) |
| first-write reparses | 2 |
| depth refusals | 1 (512 levels) |
| pass-cap refusals | 1 (plaintext) |
| most passes for a storable string | 3 |
| changed media pinned by a part / unpinned | 0 / 2 |

the affected stores held one block, one highlight anchor, two authored passages and one server manifest. postgres refused a write with sqlstate `25006`.

these are lab counts and the restored corpus still needs its own run.

run from the checkout root with `NEXUS_RESTORED_DATABASE_URL` set to the restored backup's database connection string.

```sh
uv run --locked --project python python python/scripts/recanonicalize.py \
  --database-url "$NEXUS_RESTORED_DATABASE_URL"
```

the script emits json lines in one repeatable-read, read-only transaction. a text change is `tree` when today's python rule, driven by the new tree's events, gives the new text, and `rule` otherwise. each text change includes its first differing code-point offset and the surrounding text for review. the server's saved workspace visits are counted from their current and history hrefs.

## boundaries

| pr | owns | output | after |
| --- | --- | --- | --- |
| **1 the crate and the count** | new `rust/text`; `python/pyproject.toml`, `python/uv.lock`, `docker/Dockerfile.backend`, `.dockerignore`, `python/scripts/worker_checkout_image.py`, `docs/rust-library-index.md`; new `python/scripts/recanonicalize.py` (the count); this contract gains `## the count` | the rule, native, with one caller; the counts | — |
| **2 quote** | the crate's `build-wasm` (the normalizer, the context and the id) and `rust/text/src/quote.rs` (the streaming normalizer's edges); `apps/web/package.json`, `.gitignore`, `eslint.config.mjs`, `scripts/gen-authored-helper.mjs`, `vite.authored.config.ts`, `deploy/web/*`, `README.md`; new `node/authored/src/rules.ts` and its export in `node/authored/package.json`; `identity.ts`, `scope.ts`, `validate.ts`, `queries.ts`, `helper.ts`, `helper.mjs`; `lib/authored/sync.ts`, `lib/authored/client.ts` (`openAuthoredStore`: the await, both hosts), `lib/authored/worker.ts` (the await before dispatch), `lib/documentReader/pdf/find.ts`, `lib/documentReader/annotations.ts` (context, the scope normalizer), `lib/resourceGraph/links.ts`, `highlights/[id]/HighlightPaneBody.tsx`, `notes/[blockId]/LocalNote.tsx`, `media/[id]/useAnnotationVerbs.ts` (the quote comparison), `media/[id]/MediaPaneBody.tsx` (the evidence's quote check); python: `text_quote.py` (the normalizer), `quote_capture.py`, `search/pickers.py`, `passage_anchors.py`, `locator_resolver.py`, `reader_publication.py`, `html_apparatus.py`, `reader_locations.py`, `media_read_map.py`, `resource_items/evidence.py`, `resource_items/locations.py`, `chat/retrievals.py`, `authored/__init__.py` (the binding) | six normalizers and three contexts are one; ids agree across hosts; the scope store's persisted chunks stay, because the one normalizer writes the same chunks | 1 |
| **3 placement** | `rust/text/src/quote.rs`, `bindings.rs`, `rust/text/build-wasm` and `node/authored/src/rules.ts` (`Sources`, `place`); `text_quote.py` (the matcher becomes `place`), `authored/__init__.py` (admission), `authored/projections.py`; `text_quote.py` (`reads`) and the display readers of a span: `highlights.py`, `reader_document_map.py`, `locator_resolver.py`, `resource_items/locations.py`; `html_apparatus.py`, `media_read_map.py`, `reader_evidence.py`, `reader_locations.py`, `resource_items/evidence.py`, `python/scripts/recanonicalize.py` (callers of what is deleted, and the unavailable forms); the offset locators' bounds in `schemas`; `lib/documentReader/annotations.ts` (`placeSelection`), `media/[id]/useAnnotationVerbs.ts`, `notes/[blockId]/LocalNote.tsx`, `highlights/[id]/HighlightPaneBody.tsx`; `node/authored/src/scope.ts` (the scanner's cut end) and `helper.mjs` | rules 4 to 6; an unplaced mark stays in its list, for a media, a part and a capture | 2 |
| **4 server and the cut** | `canonicalize.py`, `html_tree.py`, `reader_text_slice.py`, `reader_document.py`, `public_html.py`, `epub_read.py`, `epub_ingest.py`, `epub_structure.py`, `web_article.py`, `web_article_structure.py`, `html_apparatus.py`, `document_embeds.py`, `document_embed_extraction.py`, `fragment_tables.py`, `source_excerpt.py`, `reader_publication.py`, `pin_publication.py`, `media_text_scope.py`, `part_discovery.py`, `reader_apparatus.py`, `public_resource_sharing.py`, `transcript_segments.py` (stores what `fixpoint` returns), `sanitize_html.py` (the question of rule 6, every variant), `content_indexing.py` (the anchor assertion); `recanonicalize.py` (rehearsal, apply; then deleted), `docker/Dockerfile.backend` (the script, for this release) | rules 2 and 3; the cut, applied | 1; 3 |
| **5 client** | `rust/text/build-wasm` and `node/authored/src/rules.ts` (`canonicalize`); `apps/web/src/lib/canonicalText/*`, `lib/documentReader/text/geometry.ts`, `text/excerpt.ts`, `text/paint.ts`, `text/TextSurface.tsx`; `node/authored/src/canonical.ts` (the text half), `excerpt.ts`, `helper.mjs`; `lib/security/csp.ts`, `app/s/PublicShareReader.tsx`; `components/chat/useChatScroll.ts` | rule 8; the typescript walkers are gone | 4; page 8; inline-note-images |

pr 4's code and its data release together, and pr 5 with them. an installed bundle from before the release keeps working: where the old halves agreed, each new half agrees with the other's old one, because a comment still parts its texts.

## hard cuts

- python: the sax target, the three transforms and the native projection in `canonicalize.py`; every `fragment_fromstring` and `lxml.html` parse of stored html outside `html_tree.parse`, and lxml's serializer for it; `normalize_for_match` (its normalizer in pr 2; what is left of it, `match_text` with its nfc pass and cut padding and `project_note_match`, with the matcher in pr 3: until then that nfc pass is python 3.12's unicode 15.0, the rule's own table, held by the pin in `pyproject.toml`); `normalize_quote_text`; `_source_windows`' hand-driven walk; the capture admission's slice check.
- typescript: the text canonicalizer in `canonical.ts` (its json serialization stays), `normalizeQuote` in `identity.ts`, `ScopeTextNormalizer` and `normalizeScopeText`, the reader's `collapse` and relocation loop, `canonicalSource` in `excerpt.ts`, about 190 of `domTextCursor.ts`'s 249 lines.
- the node helper's `passage_binding` op.
- records, each deleted by the pr whose journey shows it gone: article-table-text-canonicalization, source-table-caption-coordinate-drift, stored-carriage-returns-unmarkable, epub-long-text-whitespace-projection, reader-picker-passage-bindings. passage-binding-unicode-version is resolved for new captures and kept for the split passages the count names.

## proof and delivery

| # | journey | red today because |
| --- | --- | --- |
| 1 | in the recorded table article, mark a phrase in a cell and a phrase after the table; reload; both sit on their words | the unit refuses |
| 2 | the same for the stored carriage-return article and the long-text epub | the unit refuses |
| 3 | capture one phrase holding a no-break space run and a combining pair, beside a double newline, on desk chromium, the handset, through the librarian and through the picker: one passage id | ids can split |
| 4 | signed out, open a public link to a highlight in a unit with a captioned table: the page opens and the mark paints | the caption is unwrapped into the table and the browser moves it |
| 5 | in a contained work cut mid-paragraph, and in one cut between two adjacent images, mark the kept words; the part shows the same images after the cut; open the whole book at that mark | passes today; the regression case for rule 2 |
| 6 | upload a selection whose offsets do not read its quote: the highlights list and search show the quoted words. upload one whose quote is nowhere: it stays in its list, unplaced, for a media, a part and a capture, with no tick on the map, and nothing after it in the queue is blocked. a highlights list of two hundred marks answers within 400 ms | the server stores what it is sent; a capture refuses the upload |
| 7 | offline on the handset, mark and find in a downloaded edition | passes today; kept for the wasm in the bundle |
| 8 | the count; the rehearsal; apply on the restored backup, stopped once and run again; rule 3 over every fragment; the verify list | no such proof exists |
| 9 | for every fragment the count names as changed and for a fixed set (text in a table, an svg `use`, a template, crlf, a numeric carriage return, a comment between spaces, a `pre` that opens with a newline, an element 511 deep, a link in a link across a table), the events the page emits from the browser's own parse equal native `events`, on chromium and the handset | nothing compares the trees |
| 10 | select `b` in `a😀b`, the accented letter of a three-scalar cluster, a word across a collapsed run, and a made newline alone: the first three capture exactly those words, the last nothing | passes today; the regression case for runs |
| 11 | a tuple captured by the previous build, uploaded after pr 2: accepted, and the commands behind it apply | passes today; the regression case for rule 7 |

timing: rule 11, five cold and five warm, desk and handset, on a web article at the capture cap until the restored corpus names the largest stored chapter. a pr before 5 owes that no path of rule 11 is slower than on its base, same device, same document; where the spread between runs is wider than the 50 ms it must resolve, it reports the spread. the 400 ms from a selection to its dock on the handset is owed by pr 5: the time is in its walkers ([selection-to-dock-over-400ms-on-a-cap-sized-article](issues/selection-to-dock-over-400ms-on-a-cap-sized-article.md)). the refactor reports the wasm's compressed size, and lines and branches of `canonicalize.py`, `canonicalText/*` and `node/authored/src/{canonical,excerpt,identity,scope}.ts` against the base.

## decisions and their costs

| decision | cost |
| --- | --- |
| the html5 parser whatever the count says | a one-way migration whose size is unknown until the count runs. the owner ruled it twice, the second time with the first review's bill in view. the second review lengthened the bill: a serializer of our own, a schema change, a closed app, eight more server files and a second proof pass. the recommendation both times was to let the count decide |
| the app is closed for the cut | no reading or writing while it runs; the rehearsal prints how long. a mixed corpus under the new server would fail to open |
| a family that cannot be proved stops the release | one unprovable part cut or one lost epub file holds everything until the owner disposes of it |
| a part is carried only on tree equality | a cut inside a table the parser rebuilds is not remapped; the owner cuts that part again |
| captures' and transcripts' text and tree are assumed unchanged | their html is respelled in place. a changed text, a moved tree or a store that re-derives differently reopens the contract |
| no block stamps | a unit the browser alters refuses whole, as today. stamps were drafted and cut on review: wrapper elements broke tables and the fixed point |
| lxml stays as the tree, fed by the html5 parser; the serializer is the rule's | lxml's serializer is not a fixed point of the browser's parser. two libraries still describe one tree until rust row 37 |
| a stored string is a fixed point, not merely written | html's parser can return a tree that does not survive being written and read. the first draft of rule 6 said it could not; pr 1's worker disproved it in chromium with a nested form. a writer pays passes in proportion to misnested depth, nearly always two. markup the parser moves or drops on a later read is moved or dropped at the writer, and the text is taken after. the reader sees the fixed point's tree, not the one a single read showed: nesting and a link's extent can differ, and the count's `reparse` column says whether any stored fragment's text did. a string with no fixed point in 128 passes is refused. none has been seen but an html `plaintext`, which never closes: each write's end tag reads back as text, so the string grows a tag a pass. both sanitizers drop the element. the cap is not proved |
| a tree deeper than 511 is refused | a browser would hang its deeper elements elsewhere. measured on 2026-12-09 with a fragment set by `innerHTML`: webkit 27.2 keeps 511 levels, chromium 156 and firefox 157 keep 512 and reorder the text past it. the bound counts from the fragment's root, so it holds only while stored html reaches the dom as a fragment and is never rendered into a document on the server |
| every string the server sends is a fixed point | a read-time transform (the clip, the public policy, link rewriting) pays a parse and a write more on every read, inside rule 11's budget, and refuses an output that has none |
| comments stay in the tree | the sanitizer never removed them. dropping them would change text wherever one sits between spaces |
| placed is asked, not stored | the owner's ruling, over a nullable column. no migration. a stored span can be stale and no type says so: four display readers each ask `reads`, and a fifth that forgets shows a mark on the wrong words. an unplaced mark keeps the part, the grants and the order of the place it last sat. a read does not search, so a mark whose words moved since its last write shows unplaced in a list while the page, which searches, may still paint it; after the cut only an article refresh moves text under a mark, and that strands marks today |
| a scope admits a passage by its context alone | where a passage's context fits nowhere and its quote occurs once, the page places it by rule 4 while scoped search and a part's excerpts do not show it, also when the scope is the whole publication. the scanner reads persisted chunks and has no fallback; giving it one needs `place` to say which of its steps answered |
| an unplaced mark answers each response's existing unavailable form | no wire shape changes. a saved citation whose activation carries `location_unavailable` says the source changed since it was quoted, also for a mark whose span was wrong when it was uploaded |
| in a part only the hint is asked | the client cannot ask the server's question of text trimmed at its cuts. a passage whose hint no longer reads opens unavailable in a part's reader, where the server, holding the part's whole text, places it. the first hint miss builds the part's normal form once |
| the page's collector releases prepared readings | on a 2 mib source, chromium's wasm arena grew by eight times the input size, then by twenty-nine times cumulatively after a hint miss. on wasm32 the ascii text and populated indexes account for about five times the input, or eighteen times with its normal form and scalar bounds. the collector releases the allocations. wasm keeps the arena at its peak |
| the hint is believed before the surroundings | this is what makes the question on read one slice. a mark stays where it last sat when its words are there, even if another copy of them has surroundings that fit better. the cut carries each hint through the alignment, so numbers alone do not land a mark on a stray copy; an upload from a client that had drifted could |
| context that fits nowhere is ignored | a mark whose surroundings the cut rewrote keeps its place when its quote is still at its hint or occurs once. a wrong context can no longer unplace a unique quote, for the librarian either |
| changed media get a new generation, pinned sources by override | every open reader of them reloads; their candidates are rediscovered and a rejected suggestion may return; sections whose ids hash an offset get new ids; a downloaded edition is rebuilt at the next pin check |
| changed media are reindexed | their chunks and spans get new ids; unauthored edges to the old ones and their view states are deleted; embeddings and model claims are regenerated at the usual price. the count prints each first |
| authored highlights are not rewritten | a stale selection is placed by its quote on every paint. one with no quote on a changed fragment cannot be checked; the count names them |
| stored passage ids are not rewritten | a passage split by an old unicode version or an old context stays split until its old capture is removed by hand |
| the server places highlight anchors | one read of the source's texts per source per projection batch |
| the helper compiles the rule on every call | it is one process per call. the cost is measured and sits under rule 11 |
| the migration script is deleted after the cut | it cannot be run on a later corpus; the backup taken at the fence is the recourse, and restoring it loses nothing only while the app is still closed |
| wasm on every page that reads | the public reader's content policy loosens by `wasm-unsafe-eval`; each host gains a load before first use |
| a second crate, not a renamed one | two native packages and two wasm bundles to build and version |
| persisted scope chunks are not renormalized | the streaming normalizer keeps the form the store holds: one space at an interval's edge, deltas back to the source. for composed text, which is what the server sends, it writes what `ScopeTextNormalizer` wrote for everything unicode 15.0 assigns; pr 2 proves it interval by interval. a reading holding a later character that composes or reorders keeps chunks the rule would not write, and a quote across it is not found in scope until the reading is hydrated again. dropping them once would need a store migration on both hosts and a kotlin change |
| the pane filter keeps its unicode tables | `unicode15.ts` and its generated file stay for case folding |
| `pre` still collapses its whitespace | what a code block shows is not what its offsets count |

## what waits for rust

recorded in [the migration rows](rust-migration-prs.md#changes-after-the-baseline): a manifest and windowed bodies instead of one response (row 33); a text's identity across a refresh, so a refreshed article keeps its highlights and places (row 17); publisher marks compiled to forms at preparation (row 21); the retirement of `canonicalize.py`'s last callers and of lxml as the tree (row 37).

## non-goals

a new address space. block stamps or block-structured payloads. clipping by interval. rewriting authored selections. remapping a cut the parser moved. changing a capture's or a transcript's text. pdf text. preserving `pre` whitespace. a kotlin binding. the pane filter's tables. changing what a fragment is.
