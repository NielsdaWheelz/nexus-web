# frontend reader architecture: audit

scope: `apps/web/src/lib/documentReader/**`, the three hosts (`app/(authenticated)/media/[id]/**`, `app/(authenticated)/x/captures/[id]/CapturePaneBody.tsx`, `app/s/**`), `lib/reader/**`, `lib/offline/**` as the reader uses it, `lib/mobileShell/**`, `android/main.tsx`. read-only. paths below are relative to `apps/web/src` unless they start with a repo top-level directory.

the headline is chronological. the core (`lib/documentReader`) is new. it landed in one PR on 2026-10-04 (f57a80e2f, "add the shared document reader; move the public reader and the offline shelf onto it (#526)"). it is already the rewrite. the old, sloppy part is the host. `MediaPaneBody.tsx` dates from 2026-01-21 (468da77c8) and has had 239 commits since june. by contrast, `lib/documentReader` has had 128 commits in that period. anyone proposing a total rewrite should know that the last rewrite produced the part worth keeping.

## 1. module map

dependency direction, roughly top to bottom:

```
android/main.tsx ─┐                       (vite entry; same bundle, no reader code of its own)
app routes ───────┴─> hosts
  media/[id]/MediaPaneBody.tsx (1031)  ── god host for media (epub/web/pdf/transcript)
  x/captures/[id]/CapturePaneBody.tsx (326) ── second host; imports media/[id]/hostedReader + Embeds + evidence/model
  s/PublicShareReader.tsx (347) ── anonymous host, progress: null
     │  build ports (source, progress, host{navigation, scrollport, onIntent}) + render props
     v
lib/reader/{sourceArrival, deviceProgress, ReaderContext}   lib/offline/{readerEdition, PinProvider, EditionOverlay}
     │                                                       lib/mobileShell/{viewport, chrome, readerTap}
     v
lib/documentReader/
  DocumentReader.tsx  (view + useDocumentReader + StatusStrip + shared types)
   ├─ runtime.ts ── navigator.ts, progress.ts, model.ts, location.ts, ports.ts
   ├─ scrollport.ts
   ├─ selection.ts
   ├─ text/{TextSurface, geometry, paint, excerpt, find, linkTarget}
   ├─ pdf/{PdfSurface, geometry, find, destination, pdfjs}
   ├─ annotations.ts  (local highlight store binding, capture/placement)
   └─ chrome/{ReaderNavigation, MapRail, Contents, CompactAnnotations, ReaderAnnotation}
lib/canonicalText/domTextCursor.ts ── node/authored/src/canonical.ts (shared TS package)
components/HtmlRenderer.tsx (the only dangerouslySetInnerHTML)
```

direction is mostly clean inside the core. `model.ts`, `location.ts` and `ports.ts` are leaves. `runtime` composes `navigator` and `progress`. surfaces depend on the runtime through the `SurfaceHandle`/`Positioner` contract.

violations and knowledge leaks:
- **the view and the runtime are mutually entangled.** `DocumentReader.tsx` is the view, the hook that mounts the runtime, *and* the home of the shared vocabulary (`Mark`, `Decorations`, `Inspection`, `SelectionNotice`, `rejectedSelectionFact`). chrome modules import types from the view module (`chrome/MapRail.tsx:12`, `chrome/CompactAnnotations.tsx:30`). the view downcasts the public interface back to the implementation: `const runtime = props.reader as ReaderRuntime;` (`DocumentReader.tsx:263`). so `Reader` is a facade the view itself does not trust.
- **the capture host imports the media host's internals.** `CapturePaneBody.tsx:45-48` imports `hostedReader`, `Embeds` and `evidence/model` from `app/(authenticated)/media/[id]/`. `hostedReader.ts` is a library that lives under a route directory.
- **`chrome/CompactAnnotations.tsx` is not chrome.** it is a 288-line annotation application (drafts, commits, linked work, chat, three dialogs) that sits in the core package and imports the notes editor, the resource graph, the work guard and the writing runtime (`CompactAnnotations.tsx:18-33`). the core therefore depends upward on the authoring stack.
- **`lib/documentReader/annotations.ts` knows the authored store's query shapes and batch intents** (`capture_passage`, `capture_source`, `highlight`). that is a host concern sitting in the core.
- **ReaderContext knows about progress.** the profile-sync provider also drains device cursors and relays position events (`lib/reader/ReaderContext.tsx:151-165`).
- **peripheral reach-ins.** `components/player/PlayerKeys.tsx` imports `readerScrollport` (the module WeakSet). `components/player/PlayerChapters.tsx` calls `readerDocument` and `transcriptUnitAtTime` directly. so the player re-derives reader structure outside the reader.

cycles: no import cycles that i could see by reading (`DocumentReader` imports `runtime`, and `runtime` does not import the view). i did not run a cycle tool. the *conceptual* cycle is the one in the first bullet above.

modules that know too much: `MediaPaneBody.tsx` (edition choice, both progress ports, reload invalidation, the arrival resolution switch, evidence delivery, find, chrome, activity, lane facts); `useAnnotationVerbs.ts` and `useSelectionComposer.ts` (both own mobile selection activation); `progress.ts` (a correct but dense state machine; see §7).

## 2. concepts

**document.** `ReaderDocument` = `TextDocument | PdfDocument` (`model.ts`). `TextDocument.format` is one of `"web" | "epub" | "transcript"`. x captures map to `"web"`. `text_part` maps to web or epub by `source_format`. there is exactly one wire→model function, `readerDocument(out, navigationKey)`, shared by every host. this is the best single decision in the code.

**units.** a `TextUnit` is a mounted section: an epub fragment, a web body, a transcript cue, or an x post. "fragment" is the server's word; "unit" is the client's. x posts and parts carry `sourceStartOffset`, with local offset = source offset − `sourceStartOffset`. displayed order is `SourceRange[]`, and x child posts are inserted at `insertion_offset`. so a unit is *not* a source fragment. the server, and every locator, speak fragments. that translation (`sourceUnit`, `localPoint`/`localRange`, `sourceTarget`/`localTarget` in `model.ts`) is load-bearing.

**coordinates.** codepoint offsets into each unit's canonical text, half-open. canonical text is defined in `node/authored/src/canonical.ts` (block set, whitespace, NFC per grapheme) and mirrored in python (the reader document map, metrics and citation services all use it). the client verifies it at runtime: `text/geometry.ts` builds a `DomTextCursor` only when the rendered text equals the canonical text. a unit that disagrees is silently unpaintable.

**positions.** this is where the vocabulary sprawls. i count twelve position-ish types:

| name | where | meaning |
|---|---|---|
| `ReaderPoint` | model.ts | text unit+offset, pdf page point, time |
| `ReaderTarget` | model.ts | 10 kinds: point, range, anchor, time, quads, pdf, pdfMatch, pdf_find, edge, (+evidence_item via destination) |
| `ReaderDestination` | location.ts | `{source_identity, target}`, portable, `?loc=` json |
| `Locator` | model.ts `locatorAt` | wire progress locator: pdf/x/epub/web/transcript + 40-char quote, 24-char prefix/suffix |
| `SourceLocator` | wire | annotation selection locators: `pdf_page_geometry`, `x_capture_offsets`, `epub_fragment_offsets`, `web_text_offsets` |
| `CursorSnapshot` | model.ts | saved progress row |
| `Placement` | navigator | where the reading line sits, for reflow |
| `Inspection` / `ActiveInspection` | DocumentReader / annotations | arrival paint: anchors + pages + precision |
| `Passage` | DocumentReader | active passage paint |
| `MarkAnchor` | DocumentReader | text range or pdf quads |
| `DraftAnchor`, `TextRange` | DocumentReader | composer variants |
| `SourcePoint` / live location | hostedReader | server-resolved source positions |

there are near-duplicates. two functions named `targetOfLocator` take different inputs: `model.ts:460` takes the progress `Locator`, and `media/[id]/hostedReader.ts:142` takes a `SourceLocator`. `Inspection`, `Passage` and `MarkAnchor` are three spellings of "paint these ranges".

**identity.** `doc.identity` is a string. canonical publications are `g<generation>` (`model.ts:120`, `readingPublicationIdentity`). parts and transcripts use a raw identity string. generation is recovered by slicing the string in five places: `runtime.ts:273`, `runtime.ts:328`, `MediaPaneBody.tsx:476`, `MediaPaneBody.tsx:1000`, and `deviceProgress.ts:227` (regex). only `runtime.ts:273` guards with `startsWith("g")`. the two MediaPaneBody sites would compute `NaN` for a non-generation identity. afaict 476 is gated by `media.reader_generation !== null`, so it is probably unreachable for parts, but nothing enforces that.

**destinations vs anchors.** a destination is navigable and portable (URL). an "anchor" means three different things: the `anchor` ReaderTarget kind (an html id inside a unit, used for footnote and epub links; `anchors.ts`, 19 lines), the `MarkAnchor` of a highlight, and the composer's `DraftAnchor`.

**annotations.** these are the local highlights. their authority is `AuthoredStore`, which is local-first and synced. `createReaderAnnotations` (lib annotations.ts) queries the store, resolves embeds, and fills clipped quotes, then `placeSelection` places each one. placement tries exact offsets first and falls back to quote plus prefix/suffix relocation. the outputs are `Mark`s (painted) and unplaced entries (listed). `createMediaAnnotations` (`media/[id]/annotations.ts`) wraps that with remote document-map roots. so on media there are two annotation sources merged in the host; on captures, one.

**apparatus.** epub notes, citations and references. these are inline structures in units that render through callbacks (`renderCitation`, the references render). `NoteRef` decorations mutate `data-reader-apparatus-item-id` onto existing `<a>`s (`text/paint.ts:28`). the public reader opens notes in a Dialog; the media host has its own evidence pane.

**document map / evidence.** this is server-computed: `markers` (position, kind, tone) plus `evidence.roots` (highlight / source reference / embed / link items with a resolution). it feeds `MapRail` (desktop) and `EvidencePane` (`media/[id]/evidence`, about 1250 lines). "evidence", "document map", "markers", "connections" and "source evidence" are used close to interchangeably in labels.

**progress views.** `ProgressView` kinds are `Canonical`, `Pending`, `ContentChanged`, `SourceUnavailable`, `Conflict` and `DeviceUnresolved`, plus `ProgressUnobserved` (`ports.ts:33`) and the sync's derived `Handoff` (`Newer`/`Conflict`). "cursor", "position", "progress", "held place" and "reading position" all name the same thing in different files.

## 3. life of a read (hosted media, text kind)

1. **route.** `CapturePaneBody`/`MediaPaneBody` → `MediaRoute`. `usePinnedEdition(ref, visitId, destinationIdentity)` decides between hosted and a saved offline edition (`EditionLease`), with states `loading | unavailable | saved | hosted`. state lives in IndexedDB (`lib/offline/browserDatabase`) and the PinProvider context.
2. **ports.** `MediaPane` builds:
   - `source`: `hostedSource` (fetch with `requestWithRetry`, wire→`readerDocument`) or `editionReader(lease)`.
   - `progress`: `retainedProgress(store, ref, ...)` for hosted. it chooses `hostedProgress` unless dirty device rows exist, in which case it uses `deviceProgress` (AuthoredStore rows). for a lease it is `deviceProgress` with a predecessor transfer.
   - `host`: `scrollport` (registers with pane scroll, mobile chrome and mobile viewport), `navigation` (href + activate), `onIntent` (supersedes arrival and find).
3. **runtime.** `useDocumentReader(key, options, enabled, observationDemand)` creates `createReaderRuntime` per key. it wires window `blur`/`pagehide`/`visibilitychange` → `away` and `focus`/`pageshow`/`online` → `revalidate`. state lives in the runtime closure: `state`, `surface`, `loading` controller, `restore {fresh, saved, inputCount}`, `entryView`, `expectedGeneration`, `input {at, direction}`, `isAway`.
4. **load.** `runtime.load()` calls the source and publishes `document: ready {doc, structure}`. a same-identity refresh merges into the displayed doc, keeping coordinates. in parallel, `progress.load` starts (`hostedProgress` maps 409→Stale and `E_READER_CONTENT_CHANGED`→ContentChanged).
5. **render.** `DocumentReaderView` picks `TextSurface` or `PdfSurface`. `TextSurface` mounts every unit as `<section data-reader-unit>` with `contain-intrinsic-size` estimated from text length, and renders html through `HtmlRenderer`. after mount it imperatively rewrites `<a>` hrefs, creates embed slots inside server html and portals `EmbedCard`s into them, and starts IntersectionObservers for hydration and paint.
6. **attach.** the surface registers a `SurfaceHandle` with the runtime. text attaches synchronously. pdf attaches only after pdf.js opens, which is async.
7. **restore.** `restoreOnce()` fires when the document *and* a surface exist. priority: fresh target → pane-visit view → saved cursor → cold target → start. it is vetoed if `inputCount` moved (the user scrolled first). the navigator positions: `realize()` forces `content-visibility: visible` on the target unit, then a 12-attempt rAF loop with a double-frame release check runs (`TextSurface.tsx:174-195`).
8. **arrival.** in parallel, `useSourceArrival` reads the pane's source target (`?loc=`, a highlight, a passage, a source locator). it waits for `ready: restored`, then runs the host's `apply` switch (`MediaPaneBody.tsx:649-795`, about 146 lines; duplicated in `CapturePaneBody.tsx:183-235`). that switch resolves locally or by `POST /api/resource-items/source-targets/resolve`, calls `reader.inspect`, and `setInspection` to paint. phases are `Pending → Applied | Retired`, persisted in pane visit data.
9. **scroll.** `useScrollport` handlers (scroll/wheel/touch/key/pointer) call `runtime.input` or `runtime.seek`. rAF measurement calls `runtime.viewport()`, which captures a `Placement` by binary search under the reading line (`scroll-padding-top`, minus the `--reader-occlusion-*` css vars written by `mobileShell/viewport.tsx`). if input happened within `READER_INTENT_MS = 1000` (`runtime.ts:184,513`), the move counts as the reader's and `sync.report(locatorAt(...))` is called.
10. **save.** `progress.ts` debounces at 500ms idle with a 5s cap (`progress.ts:14-15,200`). one save is in flight, the latest locator wins, a failed save is resent once, and unreadable results go `Unobserved` with `movementPaused`. hosted: a PUT with the base revision. device: an AuthoredStore `cursor` row plus `window` `nexus:reader-cursor`. `ReaderContext` drains rows inside the profile-sync lock, PUTs with `expected_identity`, and emits `nexus:reader-position-stored/-synced` on `window` and `BroadcastChannel`. `useDevicePositionObservation` hears that and `revalidate`s, which may produce a `Handoff`.
11. **select.** `selection.ts` uses window capture-phase pointer/key/contextmenu/click listeners. `geometry.selection()` + `excerpt.ts` produce `SelectionNotice` `Observed`/`Admitted` (`Captured | Rejected{CrossUnit, CrossPage, UnsupportedExcerpt, PartialTable}`). the host's `onSelection` forks desktop and mobile (`useAnnotationVerbs`) into `useSelectionComposer` → `SelectionDock`. `captureSelection` builds the `SourceLocator`, and `createHighlight` writes a batch to AuthoredStore. the store subscription re-runs `createReaderAnnotations` → `placeSelection` → `Mark`s → `Decorations` → `paint.ts`, which registers `StaticRange`s in `CSS.highlights`.
12. **leave.** `away` flushes progress. unmount aborts the loaders. the pane visit snapshot (`useReaderVisit`) keeps the view for return.

places state is held for one read: the runtime closure, the navigator closure, the progress closure, React state in the host (inspection, composer open state, drafts via `useResourceDraft`/`useEditorDraft`), pane visit data (saved view, arrival phases), AuthoredStore (highlights, device cursor rows, pending commands), IndexedDB (pins, edition members), the server (cursor, revision), the DOM (css vars on the scrollport and pane row, `data-*` attributes, rewritten hrefs, `content-visibility`), module globals (`paint.ts:25` `shares` map, `scrollport.ts:11` `readerPorts` WeakSet, the geometry cursor LRU), `window` CustomEvents, and a `BroadcastChannel`. that is about twelve homes for one reading session.

## 4. per content kind

shared by every kind: `readerDocument`, runtime, navigator, progress, scrollport, selection, location codec, annotation placement, MapRail and ReaderNavigation (section variant or page variant).

- **epub.** a `TextDocument` with `format: "epub"`. units are spine fragments, sections come from the toc (`Section.at`, which may be null), apparatus notes are `NoteRef`s, image hydration goes through `source.hydrate`, and the locator is `epub_fragment_offsets`. most of the 176 reader-ish `docs/issues` files are epub corpus problems (note classification, toc correspondence). that is server ingest, not client.
- **web.** `format: "web"`, usually one unit, embeds portaled into server html slots, locator `web_text_offsets`.
- **transcript.** `format: "transcript"`. units are cues. sections come from `transcriptChapterAtPoint`, which requires unique whole-cue membership. adds `time` targets, a `playback` prop (`useTranscriptPlayback` maps player `positionMs` → cue), and `readFrom` (navigator jumps and re-engages follow). `HostedReaderView` is memoized so clock ticks re-render only on a cue change. show notes are rewritten with `DOMParser` to inject timestamp links (`Transcript.tsx:145`). that contradicts `HtmlRenderer`'s claim that html renders "as given". `PlayerChapters` re-derives transcript structure outside the reader.
- **pdf.** fully forked surface: `PdfSurface.tsx` (884) on pdf.js `PDFViewer`, loaded at runtime from `/pdfjs` or an injected root. host byte ranges come through `PDFDataRangeTransport` (`PdfSurface.tsx:72-90`), and a failed open refreshes the file once. marks are absolutely positioned divs under the textLayer, not CSS highlights. find is a subclassed `PDFFindController` (`pdf/find.ts:40`), and links are intercepted through a subclassed `PDFLinkService` (`pdf/find.ts:34`) that reroutes `goToPage`/`goToDestination` into `runtime.inspect`. link destinations are prepared async (Preparing/Ready/Unavailable). page views: `page_top`, `xyz`, `fit_*`. zoom is runtime state. pdf `pdfMatch` positioning waits up to 60 frames.
- **x capture.** the model is a `TextDocument` with `format: "web"`. units carry an `xPost` owner, child posts are inserted at `insertion_offset`, and the locator is `x_capture_offsets` keyed by fragment. but it has a **separate host** (`CapturePaneBody.tsx`), its own **arrival switch**, its own **404-after-capture retry loop** (`CapturePaneBody.tsx:128-157`), and a **different annotation UI**: `useCompactAnnotations` dialogs instead of the media dock and composer. the post-actions render callback is also capture-specific.

net: the core forks cleanly by surface (text vs pdf). the host forks by route (media vs capture vs public), and that is where the duplication lives.

## 5. desktop vs phone

the core barely knows. `isMobile` reaches the core only as a view prop. it disables hover in `TextSurface.tsx:483` and `PdfSurface.tsx:874`. two css rules read mobile vars (`documentReader.module.css:503-504`). that is good.

the phone lives in three other places:
- **geometry: `lib/mobileShell/viewport.tsx`** (363). one rAF pass measures header, controls, player, nexus, keyboard and safe area, and writes `--reader-content-inset-*` and `--reader-occlusion-*` onto each registered reader scrollport. it calls `geometryChanged("Occlusion" | "Layout")`, and the reader turns that into `runtime.reflow`. the reader's reading line therefore depends on css vars written by a sibling module. that contract is undocumented in the reader.
- **tap-to-toggle chrome: `lib/mobileShell/chrome.tsx` + `readerTap.ts`.** window-capture pointer listeners with a slop of 8px, a `completed`/`pending` set to survive WebView delivering several gestures before their clicks, and a `setTimeout(0)` so React handlers can `preventDefault` first (`readerTap.ts:74-83`). the state is `Shown | Hidden | Held`.
- **host forks.** 69 `mobile`/`isMobile` references in `media/[id]`: `SelectionDock` docked composer vs desktop `FloatingActionSurface`, mobile selection activation (twice, see §8), `MapRail` on desktop vs `PositionRibbon` on phone, ReaderNavigation in the pane head vs the pane nav, and `usePaneLayout` rail only on desktop.

"mobile" means viewport width, not platform: `(max-width: 768px), (max-width: 900px) and (orientation: landscape) and (pointer: coarse)` (`lib/renderEnvironment/provider.tsx:15`). android is a webview running the same vite bundle (`android/main.tsx`, 47 lines). it has no reader-specific code. the custom scroll indicator in `scrollport.ts` exists because the webview suppresses nested scrollbars. the public reader hardcodes `isMobile={false}` (`PublicShareReader.tsx:303`), so phone visitors to shares get desktop selection semantics.

## 6. rendering mechanics

- **text.** server-sanitized html goes through `HtmlRenderer` (no client sanitizing; it projects heading levels by regex). all units are mounted. `content-visibility: auto` with estimated `contain-intrinsic-size` windows long books, so the browser skips layout off-screen. `realize()` temporarily forces the target unit visible while positioning, then releases it after two frames.
- **text geometry.** `DomTextCursor` maps canonical codepoints to DOM text nodes, using the shared canonical tokenizer, and is cached LRU-8. `capture` binary-searches units and then offsets under the reading line using `getClientRects`. `scrollTo`/`arrived` use a 2px tolerance.
- **marks.** the CSS Custom Highlight API. `StaticRange`s are bucketed into shared highlight names through a module-level `shares` map, and a sweep line over mark boundaries resolves overlaps (topmost first). a WebKit crash workaround clears and re-registers every `CSS.highlights` entry (`paint.ts:49`). hit-testing is `caretPositionFromPoint` plus a grapheme scan (`paint.ts:234`), because highlights are not elements. paint is limited to an IntersectionObserver near-window (rootMargin 100%). focus mode dims non-current sentences with `Intl.Segmenter`.
- **pdf.** pdf.js renders canvas and textLayer. marks are positioned divs computed from page-space quads through `pdf/geometry.ts` rotation math.
- **imperative DOM under React.** link rewriting (mutate and restore on cleanup), note attributes, and embed slot elements created inside server html then portaled into. all of these rely on React never re-rendering the `HtmlRenderer` subtree with different html while the mutations are live. that holds today because the html prop is stable per unit. it is an unstated invariant.

## 7. state machines hidden in flags, refs, effects and callbacks

- **navigator** (`navigator.ts`). modes `Reading`/`Exploring`, `origin` (placement | saved), `originUnavailable`, `positioning`, `failure`, request kind (inspect/entry/return/apply/reflow), and `reflowTarget`. a failed jump rolls back to its departure. this one is explicit and good.
- **progress** (`progress.ts`). idle → due (min of idle and max-wait) → inFlight → (ok | Resending → Said | Unobserved+movementPaused) → fence (`prepareFence`/`reconcileFence`) → generation → Handoff. `movementPaused` is assigned in eight places (`progress.ts:126,233,409,447,454,467,503,542,566`). the policy is explicit in comments, but the transitions are imperative assignments in closures, not a transition table.
- **runtime restore.** `restore {fresh, saved, inputCount}` + `freshUsed` + `entryView` + the 1000ms intent window + `expectedGeneration` fence on reload. this is implicit. its correctness depends on ordering between surface attach, document ready and user input.
- **selection** (`selection.ts`). pointer down/up, click suppression after a selection, touch long-press via `contextmenu`, `Observed` → `Admitted`. window-level.
- **mobile selection activation.** candidate / activation / inputHeld exist in **both** `useAnnotationVerbs.ts` and `useSelectionComposer.ts`, plus `SelectionDock`'s own press tracking (pointer moving over 8px cancels). that is three layers of gesture state for one gesture.
- **reader tap** (`readerTap.ts`). candidate / completed set / pending timers.
- **mobile chrome** (`chrome.tsx`). `shown` + `holds` counter → Shown/Hidden/Held.
- **pdf links.** Preparing/Ready/Unavailable per annotation layer render. surface attach is async after open.
- **source arrival.** Pending/Applied/Retired, persisted, plus a focus lease, `supersede({preserveSignal, retireFailure})`, and the host apply switch's return codes (`Applied`/`Unavailable`/`Cancelled`/`FailureHandled`).
- **annotation fill.** a clipped-quote fill with a `generation` / `again` re-run loop.
- **capture 404 retry.** `checking` / `again` flags plus `retriedSequence` ref, keyed on the AuthoredStore command sequence (`CapturePaneBody.tsx:126-157`).
- **compact annotations.** `Open` = selection | annotation | choose, `Issue` = TooLarge | Unsaved, plus `busy`, `defect`, `skipReturn`, `lastAnnotation` ref, and `currentInput` ref for stale-commit detection (`CompactAnnotations.tsx:38-131`).
- **media reload invalidation.** an effect compares metadata, generation, navigationKey and child publication signatures (`MediaPaneBody.tsx` around 476).

the pattern: the core's machines are named and mostly local. the host's are emergent from `useRef` + `useEffect` + callback timing.

## 8. honest appraisal

**survivors.** keep these, as code or as specification:
- `readerDocument` as the single wire→model mapping, and the unit/source-fragment offset translation in `model.ts`.
- `location.ts`: a strict destination codec (exact key sets, duplicate-key rejection).
- the port separation (`ReaderSource`, `ReaderProgressPort`, `ReaderHost`, `ReaderNavigationPort`). this is the only reason offline editions, public shares and captures could reuse the core.
- navigator semantics: origin, rollback, inspect vs reading, the reflow target.
- the progress policy: CAS revision, single flight, latest wins, resend once, `Unobserved` pauses movement rather than lying.
- canonical-text cursors with runtime verification, and excerpt validation against canonical text.
- CSS Custom Highlight painting with caret hit-testing. it is fast, adds no DOM, and survives `content-visibility`.
- `content-visibility` windowing instead of a virtual list. it keeps find-in-page, selection and anchors native.

**accidental complexity.**
- the host layer, and specifically the fact that the "reader" exports a kit, not a component. each host re-derives arrival resolution, evidence mapping, reload invalidation and annotation UI.
- position-type sprawl (§2): twelve types, two `targetOfLocator`s.
- a `window` CustomEvent bus for progress (`nexus:reader-cursor`, `-position-stored`, `-position-synced`), on top of BroadcastChannel and the AuthoredStore subscription. there are three transports for one fact.
- 47 `window.`/`document.` `addEventListener` sites across the core, hosts and mobile shell.

**duplication.**
- the arrival apply switch: `MediaPaneBody.tsx:649-795` and `CapturePaneBody.tsx:183-235`.
- annotation UIs: media (`SelectionDock` 535 + `useSelectionComposer` 602 + `useAnnotationVerbs` 469 + `HighlightColourPicker` + `selectionDrafts`) vs capture (`CompactAnnotations` 288). the two have different affordances for the same act.
- quote normalization: `lib/documentReader/annotations.ts:86-105` (`passageOf`), `MediaPaneBody.tsx:762`, and the server `text_quote`.
- generation parsing in five sites.
- mobile selection activation in two hooks.

**dead code.** `CompactAnnotationLayer` and `ReaderAnnotationProps` (`CompactAnnotations.tsx:47,277`) have no importers. its doc comment describes a host arrangement that no longer exists (the offline shelf from #526, i think). i did not sweep for every dead export. idk how much more there is.

**timing dependence.** rAF positioning loops (12 frames for text, 8 for pdf, 60 for a pdf match), the 1000ms intent window that decides whether a scroll counts as reading, the microtask-published geometry listeners, the double-frame `realize` release, async pdf attach gating restore, the `setTimeout(0)` in tap detection, and `queueMicrotask` focus reads. ten timing primitives in `lib/documentReader` alone. none of these are wrong per se. all of them are untested (§9).

**five worst seams.**
1. **host as god object.** `MediaPaneBody.tsx` (1031 lines, 239 commits since june) is the integration point for every feature that touches reading. every new feature lands here.
2. **selection → annotation pipeline.** window-capture listeners in `selection.ts`, two hooks re-implementing mobile activation, `SelectionDock` press tracking, and two whole annotation UIs. this is the most gesture-sensitive code in the app (webview long-press, native handles, the soft keyboard) and has the most layers.
3. **identity is a string with structure.** generation, part and transcript identities are distinguished by string prefix, parsed ad hoc in five places, and compared for equality everywhere (`doc.identity !== ...` gates in every async continuation).
4. **progress spread across five owners.** `progress.ts` (policy), `hostedReader.hostedProgress` (http), `deviceProgress.ts` (local rows, remap, transfer), `ReaderContext.tsx` (drain loop inside the profile-sync lock) and window events (wake/observe). the policy is good. the topology is not.
5. **geometry as an ambient contract.** reading-line position = `scroll-padding-top` − css vars written by `mobileShell/viewport.tsx`, plus feedback occlusion written by `scrollport.ts`. occlusion changes arrive as callbacks and turn into reflows. there are no types, and reader docs don't describe it.

honourable mention: **zero tests.** see §9.

**essential vs self-inflicted.**
- essential:
  - codepoint coordinates shared with a python server.
  - x posts' source-vs-display offset translation.
  - long epubs needing windowing.
  - pdf.js integration, including link and find interception.
  - multi-device progress with offline editions, conflicts and content changes.
  - webview selection quirks.
  - chrome occlusion on phones.
  - highlights that must survive re-publication (quote relocation).
- self-inflicted:
  - the host god component and the duplicate hosts.
  - string identity.
  - the event bus.
  - duplicated gesture machines.
  - the type sprawl.
  - a core package that imports the authoring stack.
  - deleting the test suite.

my rough split: 60% essential, 40% self-inflicted by line count. the self-inflicted 40% sits almost entirely outside `lib/documentReader`.

## 9. sizes and tests

lines (wc, TS/TSX unless noted):
- `lib/documentReader`, about 7740 TS plus 1013 css:
  - core: 3980 (runtime 638, progress 584, annotations 568, model 549, DocumentReader 466, navigator 349, scrollport 317, selection 220, location 109, ports 76, navigation 65, navigationFeedback 20, anchors 19)
  - text/: 1478 (TextSurface 508, geometry 403, paint 331, excerpt 118, find 102, linkTarget 16)
  - pdf/: 1358 (PdfSurface 884, find 257, geometry 118, destination 51, pdfjs 48)
  - chrome/: 922
- `media/[id]`: about 4480 plus evidence 1250 plus css 436.
- capture host 326. public share 443 plus css 135.
- `lib/reader` 952; `lib/offline` 1339; `lib/mobileShell` 679; `lib/canonicalText` 338; `lib/find` 607.
- total for the reader-relevant set: about 18.7k lines including css.

tests: **none.** there are zero `*.test.*`/`*.spec.*` files in the repo. the suite was removed on 2026-09-17 in 022d7f661 ("remove the test suite and synthetic release gates", 294 files, −36k lines). that commit deleted `lib/reader/readerDocumentPosition.unit.test.ts`, `canonicalWebPaneFind.unit.test.ts`, `pdfReaderRuntime.unit.test.ts`, and `testdata/reader-document-position.json`, a **cross-language fixture** shared with `python/tests/kernel/test_reader_document_positions.py`, also deleted. the whole core (#526) landed two weeks *after* that and has never had a test. what remains is `apps/web/scripts/lab/` (1319 lines of playwright harness, mostly `search.ts`) for manual or campaign runs. `docs/issues` holds 896 records, and 176 have reader/epub/pdf/highlight/selection/scroll/position in the filename.

## 10. ten facts a replacement designer would most regret not knowing

1. **the core is two months old and already the rewrite** (#526, 2026-10-04). the mess is the host layer from january. a "total rewrite" that replaces `lib/documentReader` throws away the good part. a rewrite of the hosts and the annotation pipeline addresses the actual rot.
2. **coordinates are codepoints over canonical text defined in two languages.** `node/authored/src/canonical.ts` is mirrored by python services. the parity fixture was deleted with the tests. any new renderer must reproduce canonical text exactly, or highlights become silently unpaintable (`text/geometry.ts` refuses mismatched units).
3. **units ≠ source fragments.** x posts and parts have `sourceStartOffset` and inserted children. every locator on the wire is in source-fragment space, and every paint is in unit space.
4. **`content-visibility` windowing is why the reader works on long epubs on a phone,** and why positioning needs `realize()` plus rAF retries. a virtual list would break native find, selection and anchor links; that trade was made deliberately.
5. **progress is a CAS protocol with offline transfer,** not "save scroll position". it has revisions, `expected_identity`, predecessor-edition transfer by quote remap, `Unobserved` semantics, and the rule that the reader moves itself to a newer position only while the reader is away. the 1000ms intent window decides what counts as reading. get that wrong and devices overwrite each other.
6. **highlight painting uses `CSS.highlights` with a WebKit crash workaround and caret-based hit-testing.** pdf uses divs. two paint systems, two hit-test systems, one `Mark` type.
7. **the phone's reading line is defined by css vars written by `mobileShell/viewport.tsx`,** and the android app is the same web bundle in a webview with a viewport-width notion of "mobile". there is no native reader to coordinate with, but webview gesture quirks (delayed clicks, long-press via contextmenu, suppressed scrollbars) are baked into `readerTap.ts`, `selection.ts` and `scrollport.ts`.
8. **server html is mutated after render** (link rewrite, note attributes, embed slots, transcript show-notes `DOMParser`). there is no client sanitizer; `HtmlRenderer` trusts the server.
9. **three hosts, two annotation UIs, one arrival protocol implemented twice.** arrival intents persist in pane visit data and outlive renders. they must be superseded on user navigation (`onIntent`) or the reader yanks the user back.
10. **there are no tests,** but the hardest logic (model mapping, location codec, progress policy, navigator, placement, excerpt validation) is pure or nearly pure and was written behind ports. the cheapest high-leverage move before any rewrite is to restore the cross-language position fixture and unit-test `model.ts`, `location.ts`, `progress.ts` and `navigator.ts`.

## could not determine

- whether any import cycles exist mechanically (read by eye only).
- whether the `NaN` generation parse at `MediaPaneBody.tsx:476/1000` is reachable for part or transcript identities.
- the full dead-export inventory beyond `CompactAnnotationLayer`.
- runtime behaviour of any of this (no builds or browsers were allowed). latency and correctness claims are from code and comments, not observation.
- `lib/find/useFind.ts`, `media/[id]/Embeds.tsx`, `HostedContents.tsx` and `evidence/*` were skimmed or sized only.
