# reader engineering, state of the art, december 2026

scope: architecture precedents, web-platform features, and a recommended shape for the reader of a single-user reading-and-notes app (next.js/react/ts; desktop chromium/firefox/safari plus android 14+ webview; rust backend with shared wasm rules; epub, articles, transcripts with audio, pdf, poetry; the server already emits sanitized html fragments, canonical text, and stable passage addresses).

provenance. support data comes from `@mdn/browser-compat-data` (bcd) `main`, fetched 2026-12-09, unless noted otherwise. browser versions on that date, per bcd's `browsers/*.json`:

- chrome 159 is current (released 2026-12-08); 160 is beta.
- firefox 162 is current (2026-12-08); the esr is 153.
- safari 27.2 is current (2026-10-26); 27.3 is in beta with no release date.
- bcd lists android webview as "mirror", i.e. the same as chrome for android. on android 14+ the webview updates through the play store, so in practice it tracks chrome stable [from memory].

claims without a fetched source are marked [from memory].

## part 1: architecture precedents

### readium (ts-toolkit, navigator, locator model, readium css)

**core abstraction.** readium separates three things: the publication (a manifest of resources), the navigator (it renders one resource at a time and emits positions), and the **locator**. a locator is `{href, type, title?, locations{fragments[], progression, totalProgression, position, …extensions}, text{before, highlight, after}}`.

- `locations` holds "one or more alternative expressions of the location".
- `text` gives context "for highlights".
- `href` "must not point to the fragment of a resource".
- fragments are typed by media type: html `id`, media-fragment `t=67`, pdf `page=12`.

that typing is how one locator spans text, audio and pdf.

**what it gets right.** the locator stores several redundant expressions of one position. that redundancy is the main lesson of the whole field.

**rendering.** the ts navigator keeps a pool of iframes keyed by href. from its source (`FramePoolManager.ts`, @readium/navigator 2.5.5):

- each resource is loaded as a **blob url**.
- it preloads `i-2..i+2` in parallel and destroys frames outside `i±5`.
- it revokes all blobs when switching scroll and paginated modes, "so that cssproperties are not stale".

**readium css** is injected into each frame in a fixed cascade: `ReadiumCSS-before.css`, then the author css (or `-default.css` for unstyled books), then `ReadiumCSS-after.css`. user settings are `--USER__*` custom properties and flags on `html`, with precedence "user > publisher > rs". the preferences surface (colours, filters, font family, size, weight, width, opsz, alignment, hyphens, spacing, column count, line-length constraints, scroll padding, ios patches) is about 40 fields.

**where it hurts.**

- each setting must be "applied by any means necessary" against hostile publisher css.
- text alignment "requires dom traversal" because css can't select the affected elements.
- they "strongly advise against providing users with an hyphenation-specific setting" on blink.
- the iframe-per-resource model forces cross-frame messaging (the `navigator-html-injectables` package exists for that) and blob-url lifetime management.
- the ts-toolkit warns that "breaking changes can ship in minor versions".

**lesson.** most of readium's complexity buys **fidelity to arbitrary publisher css and scripts**. your server already normalizes content, so you can decline that bargain.

### foliate-js

**core abstraction.** format loaders (`epub.js`, `mobi.js`, `fb2.js`, `comic-book.js`) implement a common "book" interface. a `view.js` facade picks one of two renderers: `paginator.js` for reflowable content, `fixed-layout.js` for pdf, cbz and pre-paginated content. `overlayer.js` draws annotations as **svg on top of the page**, and **hit-testing uses the client rects of ranges**, not the svg elements. modules "depend on interfaces rather than each other", with no build step.

**what it gets right.**

- one module, two renderers. reflowable and fixed layout are different problems, and foliate does not pretend otherwise.
- the overlay sits outside the content dom, so annotations never mutate text.
- progress is computed from section byte size plus a per-section `fraction`. that is cheap and honest.

**where it hurts.**

- the paginator "uses the same pagination strategy as epub.js: css multi-column", and the author says of it: "it's slow, some css styles do not work as expected, and other bugs".
- scrolled mode has "no support for continuous scrolling".
- search is "extremely slow".
- the library is "not stable".
- it has no scripted epub support and insists on csp.

### epub.js

**core abstraction.** a `Book` (package, spine) is rendered by a `Rendition` through a manager:

- the "default" manager "only displays a single section at a time".
- the "continuous" manager preloads neighbours, is smoother, and is "less performant".

content goes into iframes. scripted content is sandboxed, and `allowScriptedContent` "makes the sandbox insecure". positions are epubcfi, and annotations live in a separate marks pane [from memory].

**where it hurts.**

- it is maintenance-stalled at "v0.3", with 486 open issues and no releases listed.
- cfi is precise but brittle. it encodes dom paths, so any re-ingestion that changes element structure invalidates it [from memory, consistent with hypothesis's experience below].
- location generation, which pre-computes cfis every n characters, is slow on large books [from memory].

### thorium

this is edrlab's electron desktop reader, "based on the readium desktop toolkit" (the repo page). the page gave no internals. [from memory] it is redux plus redux-saga, built on r2-navigator-js (iframe per resource, readium css), with annotations persisted locally and exported to w3c-annotation-like json.

**lesson [from memory].** a saga-heavy global store around an iframe navigator yields many cross-cutting async races: restore position, then apply settings, then re-paginate. this is the clearest argument for a small explicit reader state machine.

### hypothes.is client anchoring

**describe.** for every highlight, `describe()` emits up to four selectors, each in its own try/catch:

- `RangeSelector` (xpath plus offsets)
- `TextPositionSelector` (global character offsets)
- `TextQuoteSelector` (exact plus 32-char prefix and suffix)
- `MediaTimeSelector`

**anchor.** `anchor()` tries them "from simple to complex": range, then position, then quote, then media time. range and position results are rejected on "quote mismatch" and fall through to the next. the position selector's `start` becomes a **hint** for the quote search.

**fuzzy matching (current code, `match-quote.ts`).**

- library: `approx-string-match`, after an exact `indexOf` fast path.
- error budget: `min(256, quote.length/2)`.
- each candidate's score is a weighted average:

| component | weight | score |
|---|---|---|
| quote | 50 | `1 - errors/len` |
| prefix similarity | 20 | 1.0 if no prefix |
| suffix similarity | 20 | 1.0 if no suffix |
| position | 2 | closeness to the hint; a tie-breaker |

**painting.** html highlights wrap text in `<hypothesis-highlight>` elements, a tag chosen so page css won't hide them. pdf highlights are svg rects over the canvas with multiply blending. svg creation is deferred to avoid forced reflows, and unrendered pages are skipped.

**hard-won lessons** (2013 design post, still apt):

- the document exists twice, as a dom and as a string. the **bidirectional text-to-dom map** "was one of the biggest challenges".
- building the map costs seconds on long documents.
- the map must be rebuilt when the page changes.

### w3c web annotation model and text fragments

**web annotation** (recommendation, 2017-02-23) defines eight selectors (fragment, css, xpath, text quote, text position, data position, svg, range) plus `refinedBy`.

- `TextQuoteSelector.exact` is taken "after normalization": tags removed, entities decoded. prefix and suffix SHOULD be present.
- counting is in **unicode code points**, in logical order.
- `TextPositionSelector` is declared brittle; pair it with a **State** (`TimeState` / `HttpRequestState`) naming the version it applies to.
- several selectors on one target are alternatives for the same content.

**text fragments** (`#:~:text=[prefix-,]start[,end][,-suffix]`):

- case-insensitive.
- each term must lie within one block, though a match may span blocks.
- applied only on user-initiated navigation, only in the main frame.
- silently ignored if no match.
- support: `FragmentDirective` in chrome 81, firefox 131, safari 18.4.

**lesson.** text fragments are a good *export* format for public share links and an unusable *internal* citation format: they're lossy, first-match, and silently fail.

### pdf.js text and annotation layering

**text layer** (`text_layer.js`):

- one absolutely positioned `<span>` per text item, placed as **percentages of page size**.
- per-span `transform: matrix(...)`, with font size scaled to defeat browser minimum font sizes.
- widths are matched by a generated "text layer font" whose glyph advances copy the pdf font (`includeTextLayerFonts`), or by `measureText` as a fallback.
- `<br role=presentation>` at end of line.
- a hard cap of `MAX_TEXT_DIVS_TO_RENDER = 100000`, and it yields every 15 ms.

**draw layer** (`draw_layer.js`): highlights and outlines are svg drawn over the canvas, with boxes in percentages and `clipPathUnits="objectBoundingBox"`. the text layer uses `mix-blend-mode: multiply`, and selection lives in a separate layer so it can use a different blend.

**lessons.**

- pdf text is positioned glyph runs, not prose, so selection quality is bounded by the pdf.
- overlay rects, not dom wrapping, are the only sane painting model for fixed layout.
- the canonical text of a pdf must be derived from the **same** `getTextContent` stream the text layer uses, or offsets drift.

### readability and defuddle

**readability** (firefox reader view):

- `parse()` returns `{title, content, textContent, byline, dir, lang, siteName, publishedTime, …}`.
- it mutates the dom, so clone first.
- it explicitly does **not** sanitize: "we strongly recommend you use a sanitizer library like dompurify".

**defuddle** (mit, "work in progress") is a lenient replacement. it standardizes footnotes, math, code blocks and callouts into consistent html, uses mobile styles to detect clutter, extracts schema.org metadata, and has an async fallback to third-party apis that you should turn off (`useAsync: false`).

**lesson.** both are ingest-side heuristics. their value to a reader is the **standardization** pass: footnotes become a uniform structure, so a single footnote-inspection feature works across sources. that belongs in the rust ingester's output contract, whatever extractor runs upstream.

### prosemirror and lexical as document-model analogies

**prosemirror** has a schema-constrained tree of block nodes, but **inline content is a flat sequence of text with marks**: "the inline content is modeled as a flat sequence, with the markup attached as metadata". adjacent same-mark text always merges, which gives one canonical form.

positions are integers. each character counts one token, entering or leaving a non-leaf node counts one, and leaf nodes count one. `StepMap` and `Mapping` carry positions through edits.

**lexical** [from memory] is similar: a node tree with text nodes carrying format bitmasks, an editor state that is immutable per update, and a dom reconciler.

**lesson for a reader.** you don't need an editor, but you need its two invariants:

1. a canonical form, so equal content has equal representation.
2. a position space defined *over that form*, not over the dom.

your server's canonical text plus passage addresses already is that position space. the reader's job is to keep the dom a faithful view of it.

### the main choices, compared

**1. one normalized model versus per-format renderers.** the precedents converge on *one model of position* and *one renderer per layout family*, not per format. foliate has two renderers. readium has reflowable and fixed. hypothesis has html and pdf.

epub, articles, transcripts and poetry are all reflowable html, so one flow renderer serves them. pdf (and any fixed-layout epub) needs the fixed renderer. what must be unified is the **locator and the text index**, not the painting. poetry is the one reflowable kind that needs special *styling* (line preservation, hanging indents for turnovers), not a special renderer.

**2. content isolation.**

| option | security | styling control | selection / find | highlight api | perf |
|---|---|---|---|---|---|
| sandboxed iframe (no `allow-same-origin`) | strongest; opaque origin | total isolation, but every theme change must be injected per frame | selection is per-frame. browser find works. no cross-frame `Range` | a registry per document, so it must be driven inside the frame | n documents, blob or srcdoc lifecycle, postmessage for everything |
| same-origin iframe | weak: "allow-scripts + allow-same-origin" lets the frame "remove the sandbox attribute" | isolated | same as above, but scriptable from the parent | per-frame | as above |
| shadow dom | none by itself | style scoping. author names are inconsistently scoped across browsers ("`@property` declarations inside shadow roots are ignored") | needs `getComposedRanges` (chrome 137, firefox 142, safari 17). shadow-aware `setBaseAndExtent` is unlisted for safari | works, but `::highlight` must be styled inside the shadow tree [from memory] | cheap |
| sanitized html in the page | depends entirely on the sanitizer plus csp | full control; publisher css must be normalized server-side | native, single document | one registry, ranges are plain | cheapest |

the html sanitizer api (`Element.setHTML`, `Sanitizer`) ships in chrome 146 and firefox 148, and is **absent from safari**, where it is tracked as webkit bug 303808. mdn marks it "limited availability", page modified 2026-12-03.

verdict: content is server-sanitized and the user is single, so **insert into the page's light dom**. add a strict csp (`script-src 'self'`, no inline) as defence in depth. use `setHTML` where present. never depend on it. iframes buy isolation you already got at ingest, and they tax every other feature.

**3. scroll versus multicolumn pagination.** every engine that paginates (readium, epub.js, foliate) does it with css multicolumn and lists it as a source of bugs and slowness. known failure modes [from memory]:

- `vh` and fixed positioning break inside columns.
- tall images and `break-inside` are handled unreliably.
- page count comes from `scrollWidth` arithmetic.
- the scroll-anchoring interaction is wrong.
- each font change triggers a full relayout plus a position search.

a navigator can hide both modes behind `goTo(locator)` / `currentLocator()`, but the cost is permanent. recommendation: **scroll only**, plus an optional "page step" (scroll by viewport height minus one line, with `scroll-snap` off). this is decision #1 in the regret list.

**position that survives reflow, font change and re-ingestion.** store a stack, as readium and hypothesis do:

| layer | example | survives |
|---|---|---|
| block address plus code-point offset | `{passageId, start, end}` | reflow, font, theme |
| quote with ~32-char prefix and suffix | `{exact, prefix, suffix}` | re-ingestion with edits, re-anchored fuzzily |
| progression | `0..1` | display only. never authoritative |
| content version | hash of canonical text | tells you whether the first layer is trustworthy |

**4. highlight painting.**

| method | support | styling | hit-testing | perf / correctness | printing |
|---|---|---|---|---|---|
| css custom highlight api | `Highlight` chrome 105, firefox 140, safari 17.2. `::highlight` fully in firefox 149 (no `text-decoration` before 146, no `text-shadow` before 149). safari ignores it under `user-select:none` | only `color`, `background-color`, `text-decoration*`, `text-shadow`, `-webkit-text-stroke/fill`; "`background-image` is ignored". no padding, radius or borders | `highlightsFromPoint` in chrome 140, firefox 150, safari 27.3 (beta). otherwise use `caretPositionFromPoint` (chrome 128, firefox 20, safari 26.2) plus your own interval index | **zero dom mutation**, so the text-to-dom map and react stay intact. many ranges are cheap [from memory] | idk; behaviour in print not verified |
| wrapping spans (hypothesis) | universal | anything | trivial (event target) | mutates the dom: splits text nodes, invalidates offsets and the map, and fights react reconciliation. overlaps need nested wrappers | prints |
| overlay rects (foliate, pdf.js) | universal | anything (svg) | rect math | recompute on resize, font change and scroll containers. rects lag during reflow | prints if in flow |

verdict: use the **highlight api for reflowable text**, with `caretPositionFromPoint` hit-testing as the fallback. use **overlay rects for pdf**. reserve one non-highlight decoration, a margin marker, for "has note".

**5. long documents.**

- **chapter windowing:** render the current spine item plus neighbours, as readium's `i±2`. browser find can't see unrendered chapters, so ship **in-app find over the canonical text**. matches become locators and paint through the highlight api.
- **`content-visibility:auto` with `contain-intrinsic-size: auto <estimate>`:** chrome 85/117, firefox 125/117, safari 18/17. safari's find-in-page could not reach skipped content before safari 26. `auto` remembers the last rendered size, which reduces jumps.
- **scroll anchoring (`overflow-anchor`):** chrome 56, firefox 66, **safari 27 only**. so own the anchoring. before any mutation above the viewport, record `(anchorBlockId, offsetPx)`, then restore after layout.
- **position restore:** scroll to the block element, then correct with a `ResizeObserver` until stable or a timeout. estimated intrinsic sizes guarantee the first scroll lands wrong.
- **anchors and footnotes:** resolve inside the model (passage id to block), never via `location.hash`.

**6. state.** keep reader state in a small framework-free store or state machine: `idle → loading(doc) → restoring(locator) → reading(locator) ⇄ navigating(target)`, plus orthogonal `selection` and `settings`. react subscribes through `useSyncExternalStore` [from memory]. the content dom is mounted **imperatively** and never reconciled by react.

production readers decouple four channels:

- rendering is a pure function of `(doc, window, settings)`.
- navigation is commands in, locators out.
- selection: dom `selectionchange` → range → locator.
- persistence is a port that receives locator and annotation events, debounced.

thorium's saga tangle [from memory] and readium's frame-pool messaging show what happens when these share mutable state.

**7. offline and sync** (brief).

- **service worker:** cache document payloads immutably, keyed by content hash.
- **client storage:** an indexeddb outbox for annotation ops. use sqlite-wasm only if you want sql on the client. its `opfs-sahpool` vfs needs no coop/coep, but it is worker-only and has no transparent concurrency. the `opfs` vfs needs `SharedArrayBuffer`, hence coop/coep, which would constrain embedding and third-party media. `FileSystemSyncAccessHandle` ships in chrome 102, firefox 111, safari 15.2.
- **position:** a last-writer-wins register per document with server-assigned order.
- **annotations:** a create/update/delete log with client-generated ids, so it is idempotent. re-anchoring after re-ingestion runs **on the server**, through the shared rust rule, so every device sees the same result.

## part 2: platform features

matrix source: bcd main, 2026-12-09. webview = chrome unless noted. "fx" = firefox.

### typography

| feature | chrome | fx | safari | verdict |
|---|---|---|---|---|
| `text-wrap: balance` (longhand `text-wrap-style`) | 130 (shorthand 114, per mdn "widely available since march 2024") | 124 | 17.5 | **use** for headings. limited to ≤6 lines in chromium, ≤10 in firefox (mdn) |
| `text-wrap: pretty` | 130 | — | 26 | **use**, progressive (body paragraphs). absent in firefox is harmless |
| `hyphens: auto` | 88 desktop (55 android/mac) | 43 (unprefixed) | 17 (unprefixed; `-webkit-` since 5.1) | **use** with correct `lang` on blocks. readium warns about exposing it as a setting on blink |
| `hyphenate-limit-chars` | 109 | 137 | 27.3 (beta) | **use**, progressive (`6 3 2`-style) |
| `hanging-punctuation` | — | — | 10 partial, full 26.5 | **use** as a free safari nicety. no fallback |
| `font-size-adjust` (incl. `from-font`, two-value) | 127 | 3 (`from-font` 118) | 16.4 (`from-font` 17) | **use**. it stabilizes x-height across fallback faces and inline code |
| `font-optical-sizing` | 79 | 62 | 13.1 | **use** (`auto`) with an opsz-axis face |
| `text-box-trim` | 133 | 154 | 18.2 | **use with fallback**. firefox only since mid-2026. degrades to slightly loose spacing |
| `initial-letter` | 110 | — | `-webkit-` 9 | **avoid**, or purely decorative |
| `font-variant-numeric` | 52 | 34 | 9.1 | **use** (oldstyle numerals in prose, tabular in ui) |
| `text-autospace` | 140 (`normal`/`no-autospace` only) | 145 | 18.4 | **use**, progressive, for cjk/latin mixing |
| `word-break: keep-all` | 44 | 15 | 9 | **use** for `lang=ko`. `auto-phrase` (ja/ko, ml segmentation) is chrome 119 only |
| mathml core (`<math>`) | 109 | 4 | 5.1 | **use**. emit mathml from ingest and allowlist it in the sanitizer |

### colour, theming, layout

| feature | chrome | fx | safari | verdict |
|---|---|---|---|---|
| `light-dark()` | 123 | 120 | 17.5 | **use** with `color-scheme` |
| `oklch()` | 111 | 113 | 15.4 | **use** for theme tokens |
| `color-mix()` | 111 | 113 | 16.2 | **use** for highlight tints over any theme |
| relative colour (`from`) | 131 | 133 | 18 | **use** |
| `contrast-color()` | 147 | 146 | 26 | **use with fallback** |
| `@property` | 85 | 128 | 16.4 | **use** (ignored inside shadow roots, per chrome's css-names article) |
| `@container` size, plus `cq*` units | 105 | 110 | 16 | **use** for measure (line length) driven by pane width, not viewport |
| container style queries | 111 | 151 | 18 | **use with fallback** |
| scroll-state queries | 133 | — | — | **avoid** |
| `dvh/svh/lvh` | 108 | 101 | 15.4 | **use** |
| `env(safe-area-inset-*)` | [from memory] long supported. android edge-to-edge in webview depends on host config | | | **use**. verify on device |

### overlays, motion, scroll

| feature | chrome | fx | safari | verdict |
|---|---|---|---|---|
| `popover` | 114 | 125 | 17 | **use** for footnote popups and the selection menu (top layer, light dismiss) |
| `popover=hint` | 151 (partial from 133) | 153 (partial from 149) | 27.3 (beta) | **use with fallback** (`manual`) |
| anchor positioning (`anchor-name`) | 125 | 147 | 26 | **use with fallback**. a js rect calculation is the fallback for old safari and firefox |
| `position-try-fallbacks` (flip-block etc.) | 128 | 147 | 26 | **use with fallback** |
| `@starting-style` | 117 | 129 | 17.5 | **use**, progressive |
| `transition-behavior` | 117 | 129 (partial: `display` won't transition) | 17.4 | **use**, progressive |
| view transitions, same-document (`ViewTransition`) | 111 | 144 | 18 | **use sparingly** for pane and chapter swaps. never on scroll. honour reduced-motion |
| scroll-driven animations (`animation-timeline`) | 115 | 159 | 26 | **use** for cosmetic progress bars only. real progress comes from the locator |
| `scrollend` | baseline 2025 ("since december 2025") | | | **use**. keep a debounce fallback for safari <26.2 [from memory] |
| `scroll-snap-type` | 69 | 99 | 11 | **avoid** for prose. use only if paginated |
| `interpolate-size` | 129 | — | preview | **avoid** (harmless enhancement) |
| `content-visibility` | 85 | 125 | 18 (`auto` findable only from 26) | **use**, with explicit anchoring |
| `contain-intrinsic-size: auto` | 117 | 117 | 17 | **use** |
| `overflow-anchor` | 56 | 66 | 27 | **use**, but own anchoring anyway |
| `hidden=until-found` | 102 | 148 | 26.2 partial | **use with fallback** for collapsed sections you want findable |

### selection, input, device

| feature | chrome | fx | safari | verdict |
|---|---|---|---|---|
| `selectionchange` (document) | baseline widely, since 2017 | | | **use**. it fires on document, does not bubble |
| `Selection.getComposedRanges` | 137 | 142 | 17 | **use** only if content sits in shadow dom |
| `Selection.direction` | 137 | 126 | 17 | **use** (handle-drag ux) |
| `caretPositionFromPoint` | 128 | 20 | 26.2 | **use**, with a `caretRangeFromPoint` fallback (chrome 4, safari 5) |
| custom highlight api | 105 | 140 (full styling 149) | 17.2 | **use** |
| `highlightsFromPoint` | 140 | 150 | 27.3 (beta) | **use with fallback** |
| virtualkeyboard api | 94 (webview too) | — | — | **use with fallback**. android-only, for the note editor (`overlaysContent`) |
| screen wake lock | 84 | 126 | 16.4 (ios full 18.4) | **use** during audio, or on opt-in while reading |
| `prefers-reduced-motion` | 74 | 63 | 10.1 | **use** |
| `prefers-contrast` | 96 | 101 | 14.1 | **use** |
| `prefers-reduced-transparency` | 118 | flag | — | **use**, progressive |
| `forced-colors` | 89 | 89 | 16 | **use**. test highlights in forced colours |
| text fragments (`FragmentDirective`) | 81 | 131 | 18.4 | **use** only as export on public share links |
| sanitizer api | 146 | 148 | — | **avoid** depending on it. server sanitizes |

**android webview selection toolbar.** the native floating toolbar is an `ActionMode` of `TYPE_FLOATING`.

- `ActionMode.Callback2.onGetContentRect` lets the host tell it what not to occlude. it "may be called on a per-frame basis".
- coexist [from memory, not verified for webview specifically]: the android host overrides `startActionMode` on the webview subclass, keeps copy and select-all, and adds "highlight" and "note" items. tapping one calls into js (`evaluateJavascript`), which reads `getSelection()` and creates the locator.
- replace: suppressing the menu and drawing your own popover is possible but fights platform handles and text-classifier actions [from memory].
- recommendation: **coexist on android, own popover on desktop**. the js side is identical: selection → locator → command.

### audio, speech, transcripts

- **web speech synthesis:** chrome 33, firefox 49, safari 7, **android webview: not supported** (chromium bug 40417848). in android `pause()` behaves as `cancel()`. verdict: **avoid** as a core feature. if tts matters, bridge to android `TextToSpeech` natively.
- **media-synchronized highlighting:**
  - `VTTCue` ships in chrome 23, firefox 31, safari 6. it gives `cuechange` events if you attach a `<track>`.
  - simpler and more exact: the transcript blocks carry `[t0,t1)` from ingest. while playing, a `requestAnimationFrame` loop reads `currentTime` and binary-searches the active block. `timeupdate` fires too coarsely, about 4 hz [from memory].
  - paint the active block with a dedicated "playback" `Highlight` at low priority, which means zero dom mutation.
  - clicking text seeks. the locator's media fragment is `t=`.
  - verdict: **use own timing index**. vtt only as an import format.

### fonts and loading

| feature | chrome | fx | safari | verdict |
|---|---|---|---|---|
| woff2 | 36 | 39 | 10 | **use**, variable woff2 only |
| `font-display` | 60 | 58 | 11.1 | **use** `swap` for body. `optional` if you value no shift over the brand face |
| `unicode-range` | 1 | 36 | 3.1 | **use**. subset latin, latin-ext, greek and cyrillic |
| `size-adjust` | 92 | 92 | 17 | **use** for a metric-matched local fallback |
| `ascent-/descent-/line-gap-override` | 87 | 89 | preview only | **use with fallback**. safari ignores them, so line height can shift on swap in safari |
| `font-variation-settings` in `@font-face` | 140 | 62 | — | **avoid** in the descriptor. set axes on the property instead |

**candidate text faces** (google fonts `METADATA.pb`, fetched):

| face | licence | axes | subsets |
|---|---|---|---|
| literata (typetogether; designed as a long-form screen reading face) | ofl | opsz 7–72, wght 200–900 | latin, latin-ext, greek(+ext), cyrillic(+ext), vietnamese |
| source serif 4 | ofl | opsz 8–60, wght 200–900 | latin, cyrillic, greek, vietnamese |
| newsreader | ofl | opsz 6–72, wght 200–800 | latin, latin-ext, vietnamese |
| roboto serif | ofl | GRAD −50..100, opsz 8–144, wdth 50–150, wght 100–900 | latin, cyrillic, vietnamese |
| eb garamond | ofl | wght 400–800, no opsz | latin, greek, cyrillic, vietnamese |
| atkinson hyperlegible next (ui / accessibility) | ofl | wght 200–800 | latin, latin-ext |

notes on the faces:

- **roboto serif** is the only one here with **GRAD**. grade lets dark mode thin strokes against halation *without reflow*, because grade changes weight without changing advance widths [from memory, standard grade-axis design intent].
- **eb garamond** is beautiful and poor at small screen sizes without opsz.
- charter, iowan old style and palatino are system or proprietary, so don't self-host unless licensed [from memory].
- **pick one serif with opsz** (literata if you want broad scripts, source serif 4 for a cooler colour) plus one sans for ui. that is two variable woff2 files, subset by unicode-range.

## part 3: the gold-standard shape

the modules below share one invariant: **the canonical text is the coordinate system**. the dom, the pdf text layer, the audio clock and the server's passage index are all views of it.

**modules and contracts**

- **`model`** (rust → wasm, plus ts types). `DocumentView = { docId, contentHash, text, blocks[] }`.
  - each block is `{ id, kind, start, end, html, media?: [t0,t1), page?: n }`.
  - `text` is nfc and offsets are unicode code points. one wasm function converts code points to utf-16 indices.
  - the server guarantees `extract(html_i) == text[start_i..end_i]` under one specified extraction function (whitespace collapsing, `<br>`, footnote refs excluded or included, decided once). **this is the single contract between model and renderer**, and the server checks it at ingest.
- **`locator`** (pure, shared with rust). `Locator = { docId, contentHash, start, end, quote{exact,prefix,suffix}, progression }`.
  - `resolve(doc, loc)`: if the hash matches, use exact offsets. otherwise use the passage-relative offset verified by quote. otherwise fuzzy quote near the hint, hypothesis-weighted. otherwise orphan, explicitly.
  - agent citations and share links are locators. the url form is the docId plus an opaque locator token, and public pages additionally emit a `#:~:text=` fragment.
- **`renderer`**. there are two implementations of one interface, `mount(doc, window)`, `rangeFor(start,end) → Range | Rect[]`, `offsetAt(point|Node,offset) → codepoint`, and `visibleSpan() → [start,end)`.
  - the flow renderer handles epub, article, transcript and poetry. it uses light dom with imperative mounting, chapter windowing and `content-visibility`.
  - the fixed renderer handles pdf: pdf.js canvas plus text layer plus overlay. its canonical text is built from `getTextContent`.
- **`navigator`**. it owns scroll and window, and is a small state machine: `loading → restoring → reading ⇄ navigating`.
  - api: `goTo(locator)` and `current(): Locator`, emitted on `scrollend`.
  - it owns scroll anchoring itself, since safari's native anchoring only arrived in 27.
- **`annotations`**. it keeps an interval index over code points and paints through the css highlight api (flow) or svg rects (fixed). hit-testing uses `highlightsFromPoint` or `caretPositionFromPoint` plus the index. selection goes `selectionchange` → range → `offsetAt` → locator, and then to a popover (desktop) or an android `ActionMode` item.
- **`theme`**. css custom properties on one root: `light-dark`, oklch tokens, container-query measure, opsz/GRAD, `hyphens` with lang, `text-wrap: pretty`. settings are data and never touch content html.
- **ports**. `DocumentSource` (fetch, service-worker cache), `PositionStore` (lww per doc, debounced), `AnnotationStore` (op log, indexeddb outbox), and `MediaClock` (audio element or native bridge). react renders chrome only and subscribes to the navigator store.

**decisions most likely to be regretted if made wrongly**

1. **offset unit and extraction function.** if rust counts bytes or scalars, js counts utf-16 code units, and nobody pins whitespace and footnote-marker rules, every annotation slowly drifts. specify it once, test it with a property test over the corpus, and expose one wasm converter.
2. **scroll-only flow.** it is right for desktop and the phone today. if paginated page-turns become a requirement, multicolumn pagination has to be retrofitted under a navigator that assumed one scroll axis. keep `Locator`, never pixels, as the navigator's only currency, so the retrofit stays local.
3. **light dom over iframe.** this holds only while ingest owns *all* publisher css and sanitization. if you ever render raw epub css or scripts, you'll want readium's iframe model back, and the highlight, selection and popover code assumes a single document.

## sources

browser compatibility data, `mdn/browser-compat-data` main, fetched 2026-12-09:
- browsers: https://raw.githubusercontent.com/mdn/browser-compat-data/main/browsers/chrome.json · /firefox.json · /safari.json
- css properties (under `.../main/css/properties/`): text-wrap-style.json, hyphens.json, hyphenate-limit-chars.json, hanging-punctuation.json, font-size-adjust.json, font-optical-sizing.json, text-box-trim.json, initial-letter.json, text-autospace.json, word-break.json, font-variant-numeric.json, anchor-name.json, position-try-fallbacks.json, transition-behavior.json, animation-timeline.json, interpolate-size.json, content-visibility.json, contain-intrinsic-size.json, overflow-anchor.json, scroll-snap-type.json
- css at-rules (under `.../main/css/at-rules/`): starting-style.json, container.json, property.json, media.json, font-face.json
- css types and selectors: `.../main/css/types/color.json`, `.../main/css/types/length.json`, `.../main/css/selectors/highlight.json`
- apis (under `.../main/api/`): Highlight.json, HighlightRegistry.json, ViewTransition.json, Sanitizer.json, VirtualKeyboard.json, WakeLock.json, SpeechSynthesis.json, Selection.json, Document.json (partial read), FragmentDirective.json, VTTCue.json, FileSystemSyncAccessHandle.json
- html and mathml: `.../main/html/global_attributes.json`, `.../main/mathml/elements/math.json`

mdn pages:
- https://developer.mozilla.org/en-US/docs/Web/CSS/text-wrap (modified 2026-08-27)
- https://developer.mozilla.org/en-US/docs/Web/CSS/::highlight
- https://developer.mozilla.org/en-US/docs/Web/API/CSS_Custom_Highlight_API
- https://developer.mozilla.org/en-US/docs/Web/API/Element/setHTML (modified 2026-12-03)
- https://developer.mozilla.org/en-US/docs/Web/API/Document/scrollend_event (modified 2026-11-10)
- https://developer.mozilla.org/en-US/docs/Web/API/Document/selectionchange_event (modified 2026-10-26)
- https://developer.mozilla.org/en-US/docs/Web/API/Document/startViewTransition (modified 2026-11-10)
- https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment/Text_fragments (modified 2026-12-01)
- https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe

readium:
- https://readium.org/architecture/models/locators/
- https://github.com/readium/ts-toolkit
- https://cdn.jsdelivr.net/npm/@readium/navigator@2.5.5/src/epub/frame/FramePoolManager.ts
- https://cdn.jsdelivr.net/npm/@readium/navigator@2.5.5/src/epub/preferences/EpubPreferences.ts
- https://github.com/readium/readium-css
- https://readium.org/css/docs/CSS02-quickstart.html
- https://readium.org/css/docs/CSS12-user_prefs.html

other readers and annotation clients:
- foliate-js: https://github.com/johnfactotum/foliate-js
- epub.js: https://github.com/futurepress/epub.js
- thorium: https://github.com/edrlab/thorium-reader
- hypothesis: https://web.hypothes.is/blog/fuzzy-anchoring/
- hypothesis source: https://raw.githubusercontent.com/hypothesis/client/main/src/annotator/anchoring/html.ts · .../anchoring/match-quote.ts · .../annotator/highlighter.ts

standards and libraries:
- w3c web annotation data model: https://www.w3.org/TR/annotation-model/
- pdf.js: https://mozilla.github.io/pdf.js/api/draft/module-pdfjsLib.html
- pdf.js source: https://raw.githubusercontent.com/mozilla/pdf.js/master/src/display/text_layer.js · .../src/display/draw_layer.js
- readability: https://github.com/mozilla/readability
- defuddle: https://github.com/kepano/defuddle
- prosemirror guide: https://prosemirror.net/docs/guide/
- sqlite wasm persistence: https://sqlite.org/wasm/doc/trunk/persistence.md
- chrome css names across shadow dom: https://developer.chrome.com/docs/css-ui/css-names

android:
- https://developer.android.com/reference/android/view/ActionMode.Callback2
- https://developer.android.com/develop/ui/views/layout/webapps/webview

fonts (google fonts metadata):
- https://raw.githubusercontent.com/google/fonts/main/ofl/literata/METADATA.pb
- the same path pattern for sourceserif4, newsreader, robotoserif, ebgaramond, atkinsonhyperlegiblenext

webkit release context: https://webkit.org/blog/17967/news-from-wwdc26-webkit-in-saf (search result only, not fetched in full)
