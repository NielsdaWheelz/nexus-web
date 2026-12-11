# the page: what the reader looks like

baseline `2320c0ce0`. part one of [the reader](reader.md). basis: [reading science](reading-science.md) §1–2, [presentation audit](reader-research/presentation.md), [specimen](https://claude.ai/artifact/Dr6Q9f4PwASyVxkWMWJYMT). owner answers 3 to 8, 10, 17, 18, 23 to 26 and 31 in the index. revised twice after adversarial review on 2026-12-09; what the reviews cut and corrected is in the costs. web, the installed webview and the public reader. one server deletion, one wire revision, one apk release. one cookie.

**the grammar.** the reader sets a size and nothing else. the kind sets a form. the room sets the colour. a page turn carries one line. a place is a paragraph.

## capability and content

| feature | designer | contract |
| --- | --- | --- |
| **face** | typographer | literata 3.103, variable in weight (350–700) and optical size (12–48), roman and italic, bundled on web and in the installed bundle: latin with extended-a, so a polish or czech name sets whole. the only face of reading text. inter stays the voice of apparatus: times, post metadata, the running head's numbers (the folio's digits and a pdf's page label, page input and zoom state; the head's section title is the book's own words and sets in literata). the rooms' display faces are untouched. the press room sets literata at weight 380. |
| **size** | typographer | seven steps, −2 to +4, default 0. each is a size and a whole-pixel line, per device class (table below). the measure is 31em of text, about 65 characters, or the pane less its margins. ragged right. writing panes, excerpts and the librarian read the same step, as they read the profile now. |
| **the control** | interaction | `text size`, a row of seven ordinal segments, each a literata `A` on a fixed ramp with a tick under the default, in the reader's view menu and in the appearance settings beside the room. arrows stop at either end. on a desk a choice leaves the menu open with focus on its segment, and the menu opens with focus on the row's ticked segment. on a phone the menu's row is `text size` alone: it closes the menu and opens a short sheet headed `text size`, the seven segments under it, beneath the sheet's own soft scrim, so the column shows above it; the sheet closes if the window leaves the phone's class, as the menu does; a choice there is taken at once and the sheet stays open. it is never disabled, and absent from a pdf's menu, where a step changes nothing. the appearance pane sets one sample paragraph at the live step. the paragraph on the reading line does not move when it changes. |
| **form** | typographer | set by kind; no control. `book` (epub): paragraphs indent 1.5em and touch; the first of a chapter, or after a heading or a break, is flush. `essay` (article, thread): no indent, one line between. `talk` (transcript): the speaker is a line of small capitals above its paragraph; from 52rem of pane the time stands in a gutter inside the unit, else above the paragraph. |
| **headings** | typographer | in the reader frame the three ranks a text renders (`h2`, `h3`, `h4` and below: a source's first level is already shifted down one) are 1.5em, 1.25em, 1em. every heading box, with its margins, is a whole number of lines when it sets on one. the third rank is italic at body size. |
| **palette** | colourist | paper and inks are the room's. each room defines five marks at one luminance, a sideline ink for each, one find colour with the ink set on it, and a rubric. marks are opaque. floors and values below. a pdf page stays white in every room and wears the light room's marks. the solar room's set is drawn here. |
| **doors** | typographer | a link in reading text is ink with a 1px accent underline, offset .2em: the leaf's rule, with the leaf's hover, an `--accent-muted` wash and a 2px line. both read `--door-line` and `--door-offset`. it has no colour transition, so it turns with the text on a room switch. inside a mark its underline wears the ink, as a browser paints a highlight's decorations, and its hover shows as the 2px line alone, because the mark paints over the wash. |
| **the turn** | interaction | space and page down turn forward, shift+space and page up back. forward, the last whole line of the page becomes the first; back, the first becomes the last. a rubric tick marks the carried line for 600 ms. on a phone a tap in the lower third of the visible port turns forward; a tap elsewhere toggles chrome. a pdf does not turn. |
| **the cursor** | interaction | on a desk, in a book or an essay, `j` and `k` move a rubric sign down and up by paragraph, from the one on the reading line. no dimming. |
| **folio** | interaction | the folio reads `n min left` in place of its percent: the document's text after the reading line at 1,400 characters a minute, rounded up. absent at the end, for a pdf and for a talk. |

| step | −2 | −1 | 0 | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| desk (size/line, px) | 19/28 | 20/30 | 21/32 | 22/33 | 24/36 | 26/39 | 28/42 |
| phone | 14/21 | 16/24 | 18/27 | 19/28 | 20/30 | 22/33 | 24/36 |

**the column's type,** fixed by the typographer with the face and set where each file is owned:

| property | value | set by |
| --- | --- | --- |
| weight | `--reader-weight`: 400, and 380 in the press room, on reading text alone: the column's own rule sets it, the role does not, so a writing pane, an excerpt and a quote stay 400 and no measurement depends on the room. inter's apparatus in the frame stays 400 | pr 3 |
| optical size, variation settings, synthesis | the browser's defaults: nothing is set | — |
| tracking | 0 on the column and the role: the room's tracking turns ligatures off | prs 4, 6 |
| kerning | `normal` | prs 4, 6 |
| figures | old-style proportional in text; lining tabular in a table | pr 6 |
| a talk's speaker | `all-small-caps`, tracked .05em. the italic has no small capitals | pr 6 |
| `sup`, `sub` | `line-height: 0`, so a note mark does not open its line | pr 6; pr 7 proves it |
| the stack | `var(--font-literata), "Iowan Old Style", Georgia, "Noto Serif", serif`. a `var()` inside a custom property resolves on the element that declares it, so `--reader-font-family` is declared at `:root` and again on every role element, and is valid wherever `--font-literata` is defined at or above that element: `:root` in the workspace, the page's wrapper on the public reader, whose root value is invalid and unread. a dialog is drawn outside that wrapper and carries the face's variable itself. no consumer names a fallback | pr 1; pr 4 carries it under this rule |

a css pixel is about 0.021° on a desk and 0.028° in the phone's hand; the floors hold an x-height of 0.2°. phone is the app's existing mobile query, so [its landscape miss](issues/phone-landscape-exceeds-mobile-layout-cutoff.md) carries over.

**the floors,** by APCA, magnitudes. `--ink` on a mark holds Lc 75 in every room. a mark against `--surface-canvas` holds Lc 15 in the press and on paper, and Lc 13 in the solar: with the solar's ink no colour can hold both, and 13.3 is the most its canvas allows. so a mark's luminance, apca's screen luminance and not wcag's, lies in 0.068–0.094 in the press, 0.589–0.688 on paper and 0.0649–0.0663 in the solar. a sideline ink holds Lc 45 on paper. find and the rubric hold Lc 60 on paper, and `--ink-on-find` on find holds 75. every value lies in sRGB.

**the set,** each mark with its sideline ink:

| | press | paper | solar |
| --- | --- | --- | --- |
| yellow | `#695725` `#fad86f` | `#e4d48d` `#b68b16` | `#624f25` `#f9d783` |
| green | `#376241` `#6ccd83` | `#a6e1b1` `#21763c` | `#38593c` `#82c88c` |
| blue | `#305d7d` `#85c9fc` | `#abd9fb` `#2677b2` | `#27576d` `#8bcbec` |
| pink | `#7c4a5b` `#ffb5cd` | `#fcc5d6` `#c45480` | `#72444f` `#fcb8c8` |
| purple | `#62517d` `#b793ec` | `#ddccfb` `#633f90` | `#594b71` `#b298e3` |
| `--find`, `--ink-on-find` | `#91dde1` `#0e0e10` | `#06717a` `#faf8f3` | `#9ee8de` `#15201b` |
| `--rubric` | `#fea387` | `#9e2e21` | `#fdaa86` |

the page set, `--highlight-page-*`, `--find-page` and `--accent-page`, is paper's marks, paper's find and paper's accent, declared once and by no room.

**find is told from a mark by form, not hue.** a hit is a 3px line in `--find` at the door's offset, with no fill. the current hit is inverse: a `--find` fill under `--ink-on-find`. on a pdf a fill would hide the page's glyphs, so both are drawn in `--find-page`: a hit is the line, the current hit the line in a 2px box. in forced colours the browser decides: chromium fills every highlight with the system's colour and draws no line on it, and firefox paints only what is declared in system colours, so both find highlights are declared so and a hit is not told from the current hit there (`docs/issues/forced-colours-flatten-highlights.md`).

**marks never compose.** in a text a crossing is painted in the topmost mark's colour, as `text/paint.ts` paints it now. on a pdf one layer per page holds every mark and multiplies once against the page; the marks inside do not blend, so a crossing is the topmost mark's own colour and the page's black holds its floor on it. a hovered pdf mark gains a 1px line in `--accent-page`, not a filter, and the pdf's inspection box is drawn in it too. it holds Lc 80 on the white page and 54 on a mark, where the press's own accent would hold 46 and 21. a hovered mark in a text reads `--accent-muted`, a focused one a 2px `--accent` underline.

## rules

1. **the table is css.** fourteen rules in `globals.css` set the step's tokens at the root. step 0 is the default of each class; the other twelve are written `:root[data-size="n"]`, so each outranks a default wherever it sits, and the phone's follow the desk's. no script holds a size. a script that needs a height asks for lines.
2. **first paint is right.** the step is a cookie, `nx-size`, written as the room's is (`path=/`, one year, `samesite=lax`) and read where the room's is read: `app/layout.tsx` for the public and sign-in pages, the shell's inline script for the workspace, hosted and installed alike. the workspace has no server render. an absent or unknown value writes no attribute and reads as step 0. a second open tab keeps its step until it reloads, as it keeps its room.
3. **the reader carries nothing of its own.** no inline size, no `data-theme`, no profile prop. every consumer inherits the root's tokens. a script that caches a measurement keys it on `useTypeKey`, which changes with the step and with the device class.
4. **marks are the room's tokens.** `::highlight()` reads them, as the inspection mark already reads the accent. marks, swatches, map ticks, excerpts, outline sidelines and find read one set. a mark, its excerpt and its swatch's fill wear the mark. its tick, its swatch's ring, the dock's bar for the chosen colour and its outline sideline wear its sideline ink: in the press a 5px tick in the mark's own colour sits at Lc 17. the marker carries the colour's name from the annotation to the rail. pr 3 confirms on the handset that a token paints as a highlight's background, through a live room switch, before it deletes the literals.
5. **form rules live in the frame's own stylesheet,** under `.frame[data-form]`, and stop at an embed. an excerpt, a note or a preview that renders the same html is not indented. what follows a heading or a break is judged across unit boundaries: the surface stamps the unit.
6. **hyphenation** is on in the phone class for a book or an essay whose frame names a language. the host page's `lang` never counts.
7. **a turn is input.** it is an event to [the position's owner](reader-position.md), which moves the port once through the surface's positioner and treats it as a wheel. turn and cursor keys are heard on the reader port, never the document; never with alt, ctrl or meta, shift only on space; never from an editable or a button. a key the reader acts on is consumed, and the player ignores a consumed key. where the reader has no use for a key (`k` in a talk or a pdf), the player keeps it.
8. **400 ms** to change a step, turn a page or move the cursor.

## contracts

```ts
// lib/theme/size.ts, beside room.ts
export const STEPS = [-2, -1, 0, 1, 2, 3, 4] as const;
export type Step = (typeof STEPS)[number];
export const SIZE_COOKIE = "nx-size";
export function parseStep(value: string | undefined): Step;   // anything else is 0
export function setStep(step: Step): void;                    // cookie, data-size (none at 0), subscribers
export function useStep(): Step;
export function useTypeKey(): string;                         // step and device class
// lib/reader/typography.ts, all of it
export const readerType = { "data-type-role": "reader" } as const;
```

```css
/* globals.css */
:root { --reader-font-size-px: 21px; --reader-line: 32px; --reader-line-height: calc(32 / 21);
        --reader-column: 31em; --reader-glyph: 16px; --unit-lines: 1; }
:root[data-size="-2"] { --reader-font-size-px: 19px; --reader-line: 28px; --reader-line-height: calc(28 / 19); --reader-glyph: 14px; }
@media (max-width: 768px), (max-width: 900px) and (orientation: landscape) and (pointer: coarse) {
  :root { --reader-font-size-px: 18px; --reader-line: 27px; --reader-line-height: calc(27 / 18); --reader-glyph: 14px; }
  :root[data-size="-2"] { --reader-font-size-px: 14px; --reader-line: 21px; --reader-line-height: calc(21 / 14); --reader-glyph: 14px; }
}
```

- **the reader role** keeps its rule: the margin's scale and cap, and leading as a number at every level. it reads `--reader-glyph` for its signs (16px from 20px of size); `data-type-scale` and its rule go, the margin's 14px override stays. `--reader-measure` is `calc(var(--reader-column) + var(--outline-text-start))`. the reading column alone sets `line-height: var(--reader-line)`; the frame's apparatus stays outside the role.
- **the measure** is the column's content box. its padding and the pane's are outside it, so a pane's default is the measure plus both. a step change re-sets the text inside an open pane and never resizes it. stored pane widths are kept. since the desk (`docs/desk.md`) a pane's width is its share of the row, and the default is the weight of a pane never sized: it is taken once, when the workspace opens, not per pane, so a step moves no pane and shelves none.
- **the pane probe** measures `--reader-column` at the reader size. `estimatePrimaryWidthPx` goes; the probe already measures before paint.
- **a unit's reserved height** is `--unit-lines` (its length over 65, set inline; one line at least. an image adds nothing to the estimate: a unit seen once keeps its rendered height) times `--reader-line`, in css.
- **`ReaderContext.tsx`** keeps the pin-cursor observer, the cursor drain with its wake, retry and lock, and the cross-tab position relay. it exports no profile.
- **frame** carries `data-form` (from the document's format, inline) and `lang` (a new `DocumentReader` prop, from `media.language`; a capture and the public reader have none).
- **a talk's unit** keeps its time and speaker outside `[data-reader-text]`, each in its own element; the time stays the seek link.
- **turn.** a turn is the owner's `shift` event, by a distance the surface measures first, from `lineEdges(rects, top, bottom)` in `text/geometry.ts`, pure: it groups the rects of the text that meets the port into lines (two rects are one line when they overlap by more than half the shorter) and returns the first and last lines wholly inside the bounds, which are `readScrollport(port).bounds`. forward, the last whole line's top goes to the top; back, the first whole line's bottom goes to the bottom. with fewer than two whole lines the distance is the port less one line. the port clamps at either end; the tick is drawn where the carried line lands, and not at all when nothing moved or no line was carried. the tap's verb reaches the shell where each pane body registers its port with `chrome.registerReaderScrollport`; the tap keeps its selection, control and delayed-click guards. the public reader gets no tap turn. a capture takes the tap as it takes the keys, from the core; withholding it would cost an optional verb and a branch in `chrome.tsx` for a pane the x posts cut deletes.
- **cursor.** `lib/documentReader/text/cursor.ts`: the current block and `step(±1)`. a block is the innermost block element that holds text. the sign is one element the surface places beside the block's first line. any movement that is not the cursor's clears it, so the next step starts from the reading line. a step to a block outside the port is one `shift`; a step past either end does nothing. desk is the css class, not a prop. session state of one reader; never saved.
- **renamed:** `--reader-column-width-ch` to `--reader-column`, in its five stylesheets. every other token keeps its name and type.

## boundaries

| pr | owns | output | after |
| --- | --- | --- | --- |
| **1 face** | `app/fonts/` (two woff2, README rows, `licenses/Literata-OFL.txt`), `app/s/page.tsx` (the public reader's face; the roman is preloaded there and on no other page), `app/workspaceFonts.css` (the workspace's faces, hosted and installed, and the share capture's), `app/packagedFonts.css` (the system stand-in for the popup and the browser entry), `lib/reader/typography.ts` (the serif stack) | the serif profile is literata in the public reader, the workspace and the handset, nothing off origin. the workspace loads it with its shell: [its first cold read](browser-workspace.md) keeps system faces. the sans choice lives until pr 4 | — |
| **2 focus** | `text/paint.ts` (`paintFocus`), `text/TextSurface.tsx`, `documentReader.module.css` (the `reader-focus` rules), `MediaPaneBody.tsx` (`data-focus-mode`), `media/[id]/chrome.tsx` (the chord), `ReaderContext.tsx` (`setFocusMode`), `settings/reader/SettingsReaderPaneBody.tsx` (its control) | focus modes are gone | 1 |
| **3 palette** | `globals.css` (marks, find, rubric per room; the light set once as `--highlight-page-*`; door tokens; `--reader-weight` per room), `documentReader.module.css` (the reading text's weight, frame theme blocks, token remaps, the frame's background and overlay, literal mark blocks, the hover and focus literals, the pdf mark and find rules), `DocumentReader.tsx` (`data-theme`), `media/[id]/chrome.tsx` (theme choice), `ReaderContext.tsx` (`setTheme`), `SettingsReaderPaneBody.tsx` (theme control), `media/[id]/annotations.ts` and `chrome/MapRail.tsx` (the marker's colour), `chrome/chrome.module.css` (the tick), `media/[id]/media.module.css` (the swatch's ring), `pdf/PdfSurface.tsx` (the page set, the mark layer), `messageInspection.module.css`, `OutlineEditorRow.module.css`, `HtmlRenderer.module.css` and `components/notes/Leaf.module.css` (the door), `app/s/PublicShareReader.tsx` and `publicShare.module.css` (forced light; the callout's face) | one palette per room; the reader theme is gone | 2 |
| **4 size** | new `lib/theme/size.ts`; `lib/theme/cookie.ts`, `app/layout.tsx`, `android/index.html`; `globals.css` (step rules, the role, `--reader-measure`); `lib/reader/typography.ts` (its stack moves, unchanged, to `--reader-font-family` in the role) and what calls it: `components/notes/Leaf.tsx`, `LocalOutline.tsx`, `notes/[blockId]/NotePaneBody.tsx`, `ReaderExcerpt.tsx`, `Librarian.tsx`, `ImportPage.tsx`, `DocumentReader.tsx`, `PublicShareReader.tsx`, `media/[id]/chrome.tsx`; the shell, its two callers and the profile's two fetchers: `AuthenticatedShell.tsx`, `lib/authored/BrowserAdmittedWorkspace.tsx`, `lib/native/DeviceWorkspace.tsx`; `lib/authored/BrowserWorkspace.tsx`, `lib/native/settingsRefresh.tsx`, and the record they wrote it into: `lib/authored/binding.ts` (the browser binding is `account` and `workspace`); a note's read before the shell: `lib/authored/BrowserEarlyRead.tsx` (the role); the measurers: `text/TextSurface.tsx` (unit height), `daily/JournalPaneBody.tsx`, `lib/notes/journalWindow.ts`, `evidence/EvidencePane.tsx`, `evidence/useEvidenceWindow.ts`; `MediaPaneBody.tsx`, `CapturePaneBody.tsx`; `ReaderContext.tsx`, `ReaderProfileContext.tsx` (deleted); `lib/workspace/paneSizing.ts`; the renamed token's readers: `(authenticated)/layout.module.css`, `media.module.css`, `ChatSurface.module.css`, `documentReader.module.css`; the stylesheets that read the size, the leading or the face with a fallback for their absence, which `:root` now ends (the fallback goes; a ruling's pitch is `--reader-line`): `LibrarianSearch.module.css`, `MarkdownMessage.module.css`, `ReaderExcerpt.module.css`, `HtmlRenderer.module.css`, `ImportPage.module.css`, `HighlightPaneBody.module.css`, `publicShare.module.css`, `ReaderNavigation.module.css` (the running head names its faces: it no longer inherits one by the token's absence); `lib/ui/icons.tsx` (the settings glyph); `docs/reader-position.md` (rule 11 names a step change); `settings/reader/*` (deleted), `settings/appearance/SettingsAppearancePaneBody.tsx`, the control: new `lib/theme/sizeChoices.tsx` and its stylesheet, `components/ui/ActionMenu.tsx` and `lib/ui/actionDescriptor.ts` (a choice's glyph; an ordinal choice; a choice row as one stop), `components/ui/RadioGroup.tsx` (ordinal), `components/ui/Segments.module.css` (the thumb's edge), `paneRenderRegistry.tsx`, `paneRouteModel.ts`, `paths.ts`, `destinations.ts`, `WorkspaceHost.tsx`; `node/authored/src/types.ts` (lane union), `node/authored/src/schema.ts` (one idempotent delete of `profile` rows, after the table is made), `lib/authored/signOut.ts`; `docs/leaf.md` (its proof row's extremes), `docs/issues/notes-focus-zoom-on-ios-below-16px.md` (the size is a step) | one step per device, right at first paint, in every reading and writing pane. the role sits only on text that is read or written; a surface that wants the reading face for one element reads the token there. no client reads the profile; the server still serves it, and the installed app's bootstrap and its kotlin binding still carry it unread | 3; inline-note-images |
| **5 profile** | python: `schemas/reader.py`, `services/reader_profile.py`, `db/models.py`, `api/routes/me.py`, `errors.py`, `db/retries.py`, `api/edge.py` (`WIRE_REVISION`), the next free migration; `wire.gen.ts`, `wire_gen.rs`; `app/api/native/bootstrap/route.ts`, `lib/native/contracts.ts`; `extension/nexusClient.ts`, `deploy/cloudflare/email-worker/worker.js` (the revision); `apps/android/.../DeviceSession.kt` | the server profile is gone | 4; inline-note-images |
| **6 forms** | `documentReader.module.css` (form, column, unit, transcript, post rules), `HtmlRenderer.module.css` (what the frame takes over), `DocumentReader.tsx` (`data-form`, `lang`), `MediaPaneBody.tsx` (`lang`), `text/TextSurface.tsx` (a talk's unit; the break stamp), `media/[id]/Transcript.tsx` | three forms and the heading scale | 4 |
| **7 the turn** | `lib/documentReader/runtime.ts` (the verb, over the owner's `shift`), `scrollport.ts` (keys), `text/geometry.ts` (`lineEdges`), `text/TextSurface.tsx` (the distance, the tick), `lib/mobileShell/readerTap.ts`, `lib/mobileShell/chrome.tsx`, `media/[id]/MediaPaneBody.tsx` and `x/captures/[id]/CapturePaneBody.tsx` (the tap's verb, at the port's registration) | whole-line turns | 6; position 2 |
| **8 the cursor** | new `text/cursor.ts`, `text/TextSurface.tsx` (the sign), `documentReader.module.css` (its style), `scrollport.ts` (keys), `components/player/PlayerKeys.tsx` (a consumed key) | `j`, `k` | 7 |
| **9 folio** | `chrome/ReaderNavigation.tsx`, `ReaderNavigation.module.css` | minutes left; the running head on the em scale | 8 |

pr 4 is wide and shallow: about forty files, most by a line. it cannot be split without a release in which two sources set the size. prs 4 and 5 each pass `./scripts/test` alone: 4 stops every client read while the server still answers; 5 removes the answer. `WIRE_REVISION` moves once between releases (`edge.py:35–39`): pr 5 reads the last released value at merge and shares its bump with whatever else moved the wire in that interval.

## hard cuts

- `reader_profiles`, `GET` and `PATCH /me/reader-profile`, `E_READER_PROFILE_CONFLICT`, `READER_PROFILE_DEFAULTS`, the per-field compare-and-set, the `profile` device lane and its rows, the two holds, `ReaderProfileContext`, `PUBLIC_PROFILE`, `reader_profile` in the binding, bootstrap, native and kotlin contracts.
- the reader settings pane, its destination and its path.
- `theme`, `font_family`, `font_size_px`, `line_height`, `column_width_ch`, `focus_mode`, `hyphenation` and every control, chord and attribute that set them; `READER_FONT_STACKS`, `readerSurfaceStyle`, `data-type-scale`; `paintFocus` and the `reader-focus` highlight; `data-focus-mode`; `estimatePrimaryWidthPx`.
- `.frame[data-theme]` token blocks and the frame's remaps onto them, the ten literal mark blocks and their stale webview comment, the three duplicated `--highlight-*` triples, the five `color-mix` sideline derivations, the literal find colours, the always-yellow tick, the brass literals of the hovered and focused mark, a pdf mark's own blend mode and its hover filter.
- records resolved: reader-serif-has-no-bundled-face-on-android, reader-sans-profile-names-a-literal-inter, reader-settings-leave-the-document, reader-profile-refuses-changes-offline, browser-reader-profile-reload, reader-theme-failed-save-observation-void-on-web, distraction-free-focus-mode-paints-nothing, highlight-swatches-ignore-dark-reader-inks, pdf-highlights-fade-in-dark-rooms, map-rail-ticks-ignore-highlight-colour, solar-rules-reach-nested-reader-frames. each is deleted by the pr whose journey shows it gone.

## proof and delivery

per pr: red on the baseline, green, refactor with line and branch counts, photographs of each room and device class signed by the feature's designer, delete the journeys. timing: five cold and five warm samples on desk chromium and on the handset, the step change, every sample within rule 8, on the largest stored epub chapter once the restored corpus names it and until then on a chapter of 260 kB (calibre's default split). a step lays out every mounted unit whole, so its time grows with the chapter, and on a megabyte in one unit it passes 400 ms ([size-step-over-400ms-on-a-megabyte-chapter](issues/size-step-over-400ms-on-a-megabyte-chapter.md)): there pr 4 owes that its step is no slower than the size change it replaces.

| # | journey | red today because |
| --- | --- | --- |
| 1 | on web and handset the column's first family is the bundled face, `document.fonts.check` passes and a roman and an italic glyph measure as literata's; the network log shows no font off origin | the handset falls to a system serif |
| 2 | the column computes weight 380 in the press room and 400 in the others, and a time in the frame 400 in all three, through a live room switch; in each room, sampled pixels of ink on each mark and of each mark on paper meet the room's floors, before and after a live room switch; sampled pixels of each sideline, of find and of the rubric meet theirs; a mark, its swatch's fill and its excerpt are one colour, and its tick, its swatch's ring and its outline sideline are its sideline ink; a pink and a blue mark give a pink and a blue tick; a find hit is a line and the current hit an inverse, beside a mark and over one, and a hit on a paragraph's last line shows all three pixels of its line; on a pdf, a mark, a find hit and the current hit are legible in the press room and wear the page's colours, not the room's, and the crossing of two marks is the upper mark's colour; the shared callout sets in the reading face; a public link opened with no cookie paints the press room, one opened with the solar cookie the solar | two palettes; ticks always yellow; pdf marks fade |
| 3 | with `nx-size=-2` a phone's first paint computes 14px on 21px and a desk's 19px on 28px, on the workspace and on a public link; an absent and a garbage cookie compute step 0; no layout shift follows. the journal, a note (in its pane and in its read before the shell) and the librarian compute the column's size; a margin excerpt computes 16px at 1.35 on a desk and 14px on the phone | 16px everywhere, set by script |
| 4 | choose a step in the view menu: the reader and an open journal change and the journal's offscreen heights re-measure, the paragraph on the reading line is the same, the evidence margin re-measures, the appearance pane shows the step, the menu is still open with focus on the chosen segment and no pane has changed width. right arrow at +4 stays at +4. on a phone, `text size` closes the menu and opens the short sheet; a choice keeps it open and the column re-sets in view above it; the scrim closes it and focus returns. a pdf's menu has no size row. narrow the window through the phone query at one pane width: the same re-measure | settings open a different pane |
| 5 | after pr 4, with the server unchanged, no request names the profile and the settings destination is gone. after pr 5, `GET /me/reader-profile` is 404 on the current wire and a real previous apk is told to update. a handset upgraded straight from the old apk with a pending `profile` row signs out with no warning | all exist |
| 6 | a book indents, and its first paragraph after a heading in the unit before is flush; an essay spaces; a talk shows speaker and time apart from its words and hangs the time at 52rem of pane; a book's excerpt in a note does not indent, nor does an embed inside a book; a phone hyphenates a book that names its language, and neither a thread nor a book that names none | one stylesheet; no forms |
| 7 | space turns with one programmatic move; the old page's last whole line is the new page's first, superscripts and all; shift+space undoes it; a page that is one tall figure turns by the port less a line; at the end a turn does nothing; on the handset a lower-third tap turns, a tap above toggles chrome, and a tap on a link or a selection does neither | native scroll; any tap toggles |
| 8 | `j` twice puts the sign on the third paragraph from the reading line; wheel two screens, then `k`: the sign is on the paragraph above the reading line; `k` in a book does not pause playing audio; `k` in a talk, in a pdf and outside the reader pauses | no cursor |
| 9 | the folio reads minutes left, falls as the reader advances, reads `1 min left` under a minute and nothing at the end; a screen reader hears the same words | a percent |

## decisions and their costs

| decision | cost |
| --- | --- |
| the profile's hyphenation goes with the profile in pr 4; hyphenation by language arrives in pr 6 | a phone's column does not hyphenate between the two. a release cut between them ships ragged. carrying the old rule would hyphenate by the page's language, which rule 6 forbids |
| the browser binding drops `reader_profile` in pr 4, with the request that filled it; no code rewrites the stored record | a browser already signed in keeps the old profile as an unread property of its stored binding until it signs out. about a hundred bytes, read by nothing |
| size is a cookie, not a device row | it is outside the authored store and per browser. it survives a web sign-out, as the room does; a handset's sign-out clears every cookie, the size with the room |
| the stored profile is dropped, not migrated | every device starts at step 0, in literata. a size, face, leading or width chosen before is not carried |
| the solar holds a mark at Lc 13 against its paper | under the Lc 15 of the other rooms. hue carries the difference there. the alternative is a second ink for marked words in one room |
| no form control; verse waits | a poem in an epub sets as a book, and a wrong default cannot be overridden, until rust row 21 compiles the publisher's marks. the override was drafted and cut on review: it needed a device lane, a read before first placement and a panel |
| no settle | after a wheel or a touch scroll the top line may be cut; only a turn lands on a line. the settle was drafted and cut: it was a second automatic mover |
| the cursor points and does not mark | marking still starts from a selection. `h` was drafted and cut: it had no path to the composer |
| enable highlight rules only in the reader or find pane that can paint them | the first mark of a new colour restyles the port once. the extra recalculation took medians of 52 ms of renderer thread time at 260 kb and 337 ms at a megabyte on the android emulator, with five pairs at each size. opening a marked chapter restyles it again when the marks arrive, which can consume the saving on a megabyte chapter. marks enable hover and focus alongside their colours, so moving among them leaves the gate alone. a name enabled by a selection or an inspection stays enabled until the next painter rebuild, including when a mark is saved or deleted or the chapter changes. every restyle resolves those names until then. find restyles its pane on open and close |
| five marks at one luminance | a deuteranope cannot tell a blue mark from a purple one in the column, and barely green from pink: no five hues at one luminance do better. the sideline inks step in lightness, so the tick, the swatch's ring and the outline sideline carry the difference, with the swatch's order and label. in the column nothing does. spreading the marks across their window would lift the worst pair from under one just-noticeable step to about four in the press and on paper, and cannot in the solar |
| the solar's marks sit on their floors | its window is 0.0014 wide. every solar pair clears its floor by under Lc 0.3, and 8-bit colour leaves no more without moving the room's paper or ink |
| an open pane keeps its width through a step change | at a larger step its lines run shorter than 65 characters until the reader widens the pane. deriving the width again would shift its neighbours and close the menu under the pointer |
| headings take the em scale in pr 6 | between pr 4 and pr 6 a heading keeps its fixed size. from about step +3 the body sets larger than a chapter's heading. a release cut between them ships that |
| the phone's size control is a second sheet | one tap more than on a desk. the menu's sheet closes before the short one opens, and the text is covered for a moment between them. the scrim is the sheet primitive's and reads heavier in the study than in the press |
| the segmented control's thumb gains an edge | every segmented control in the product changes with it. in the study the current segment showed only as a darker glyph |
| no generator and no contrast gate | the floors are proven once, by sampled pixels and the colourist's signature. nothing durable stops a later edit from breaking them |
| the public reader wears the visitor's room | a stranger with no cookie sees the press, dark. today a public link is forced light |
| the room's inks are not moved | the press room's second ink reads Lc 52 on its canvas, under the Lc 60 that apparatus wants. [recorded](issues/press-second-ink-is-faint.md) |
| writing panes take the phone's floor | at step −2 on a phone an editable sets 14px, where ios safari may zoom on focus. [recorded](issues/notes-focus-zoom-on-ios-below-16px.md), unverified; the owner's handset is android |
| every pane's default width grows | the column is 31em at 21px, about 650px of text, against about 560px now. a stored width is not widened |
| the server cut breaks the released apk | it stops at bootstrap and is told to update. one wire revision, one apk release, with pr 5; the extension and the email worker move with it |
| one delete statement stays in the device schema | it runs at every store open, on both hosts, and finds nothing after the first. removing it would strand a device upgraded across the gap |
| inside a book or an essay `k` is the cursor's | it no longer pauses there, as space already does not. in a talk and a pdf it still does |
| a pdf does not turn | its keys scroll natively and a tap toggles chrome, as now: it has no lines to carry |
| pdf landings and the page label share 2 css px | while scrolling the label changes up to 2 px early, and changes back when the next page's top leaves that tolerance |
| the pdf zoom box gives way on narrow phones, then the page field can shrink to its control minimum | the total is hidden below 360 px and fits four digits from 360 to 430 px. the 10,000-page total ellipsizes at 414–428 px in the dark room and 414–427 px in the light room, where the wide row returns |
| an out-of-range pdf entry grows the running head | its message moves the paper down 21 px on a phone, as on a desk |
| page entry returns focus to the pdf port | the port shows its focus ring until the next tap |
| the pdf field selects its page number | android raises its selection toolbar and handles over the row |
| the phone's header and running head retreat together | while shown they cover 112 px of a 360 px landscape viewport |
| a text with no sections has no folio | it has no running head today and gets none |
| the folio's percent is gone | minutes replace it; the section gauge still shows progress |
| hyphenation follows the device class, not the column | a narrow desk pane rags without it |
| the turn is instant with a tick | no sense of travel |
| a turned page lands on a real line, not a grid | images and headings may sit off any grid; the turn measures the lines in view at each press |
| one token is renamed, the rest kept | `--reader-font-size-px` keeps a suffix it no longer needs; the family token keeps its name |
| the popup gets no reading face | it draws no reading text; its bundle maps the face to a system serif |
| the face is trimmed to what the page sets | 155 KB roman, 127 KB italic. no weight under 350 or over 700, no optical size under 12 or over 48: a request outside clamps. greek and cyrillic fall back to the system serif, a run at a time. vietnamese falls back letter by letter, so its words mix two faces. small capitals inside italic are scaled capitals |
| the face swaps in | text is never hidden. on a cold device the column re-breaks when the roman arrives, and the lines that hold italic again when the italic does. a column placed before then may move its reading line until [the position's](reader-position.md) rule 11 holds: it counts a face arriving as layout. pr 1 measured one cold open at a saved place: the paragraph and the line held |
| literata is a web face | at a device pixel ratio of 1 on linux, chromium sets a web face on whole-pixel advances, so word and letter spacing is visibly uneven where the system serif's was not. at 2 it is even. the handset and a scaled desk are unaffected; a stranger's public link on such a screen is not. `text-rendering: geometricPrecision` evened it in headless chromium; the typographer rules on it before pr 4 or pr 6 adopts it |
| the public reader preloads the roman alone | the italic loads at its first italic run and re-breaks the lines that hold it. no other server-rendered page pays for the face |
| a note read before the shell is not in literata | [the browser workspace](browser-workspace.md) paints a first cold read in system faces. the note sets at the step, in the stack's system serif, and takes the face when the shell loads it: lines may re-break once. a reader column never paints before the shell |

## non-goals

justification. a size control on the public reader. a second face or a sans choice. leading or width controls. a reader theme. dimming. a form control. verse. the settle. marking from the cursor. line numbers. sidenotes in the column's margin. a dark pdf page. a pdf turn. volume keys. a back-turn tap. a second ink for marked words. moving the room's inks. a folio for a text with no sections.
