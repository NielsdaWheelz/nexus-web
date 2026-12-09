# the reading surface as it stands: an audit from source

scope: `apps/web` at `main` (ecb19f703), plus uncommitted issue records in the working tree. every value was read from source. nothing was rendered. paths are relative to `apps/web/src/` unless they start with `docs/` or `python/`. contrast numbers were computed by scratch scripts that are not kept: wcag 2.x and apca-w3 0.0.98g for contrast, oklch and oklab ΔE for distance.

## 1. design language and vocabulary

### the metaphor

the app presents itself as a press and a study. it never imitates paper texture. it borrows the press's vocabulary and its manners instead. the tokens are named after bookbinding: `--paper`, `--paper-ink`, `--paper-rule`, `--finish`, eight binding `--cloth-*` colours with their `--cloth-ink-*`, and `--stamp-*` (globals.css:21-45). a highlight's ink is "its wash's pigment carried toward the room's ink" (globals.css:217-222). loading shows as a *ruling*, hairlines set at the reader's line pitch (documentReader.module.css:463-466). finishing a work prints an explicit, "here ends *title*" (media/[id]/HereEnds.tsx:29). notices follow a scribal grammar: an obelus for unsettled, a diesis for at risk, and weight is never carried by colour alone (docs/foot.md:5,17). the player clock is a "folio" (lib/player/barModel.ts:4). reader-role type sets old-style proportional figures (globals.css:175).

### terms

| term | meaning in code and docs | source |
|---|---|---|
| room | the app theme, stored in the `nx-theme` cookie. there are three: Study (`light`), Press (`dark`, the default) and Solar (`elvish`). rooms nest through `data-theme`. | lib/theme/room.ts:3-17; globals.css:229-232 |
| solar | the ornamented room: green twilight, aged brass, moon-metal, tengwar inscriptions, a lunar phase variable and an ornament dimmer that drops to 0 under forced colours or high contrast | globals.css:351-448 |
| reader theme | separate from the room. the reader profile's `theme` is light or dark only and is applied as `data-theme` on the reader frame | DocumentReader.tsx:325; documentReader.module.css:17-37 |
| margin | (a) a type role for hosts beside a text: 13px, leading 1.35, excerpts scaled to .875 and capped at 16px (globals.css:155-162). (b) the connections view that stacks rows against their passages, "contract M" (lib/margin/stackMargin.ts:1). (c) the proposed notes margin track (docs/issues/notes-margin-on-wide-panes.md) | as cited |
| reader role | `data-type-role="reader"`: authored notes, chat and excerpts set in the reader profile's face, size and leading | globals.css:164-187; lib/reader/typography.ts:20-24 |
| leaf | a page as a physical unit. the *facing leaf* is a deferred recto preview in the palette (docs/issues/headword-facing-leaf.md:10,30). "the leaf" is also a missing contract that would own the page for writing panes. `docs/leaf.md` is referenced but absent from the tree | docs/issues/writing-panes-have-no-leaf.md:3-13 |
| foot | where phone notices live: "a sentence at the foot of the page, drawn out of the nexus disc". this is approved design that is not yet in code | docs/foot.md:5,30 |
| nexus | the launcher. on desktop it is a palette (the headword page). on phone it is a bottom disc showing the asterism: a tap opens the switchboard, a horizontal swipe changes pane | components/nexus/Nexus.tsx:3; components/switchboard/NexusButton.tsx:3-5 |
| headword | the desktop nexus palette, with ranked name bands and a passage concordance. each row's title is a headword | components/nexus/desktop/Headword.module.css:1,74 |
| asterism | the brand mark (⁂), also used as a lit/unlit state cue | lib/brand.ts; components/AsterismMark.tsx:8 |
| plate | a theme preview in appearance settings. it has no meaning in the reader | settings/appearance/page.module.css:1-6 |
| lectern | the ordered reading and listening queue | lectern/LecternPaneBody.tsx:3 |
| here ends | the explicit printed at the end of a finished work, with sittings, a date span and active time | media/[id]/HereEnds.tsx:15-37 |
| ruling, slip, apparatus | ruling is the loading hairlines. a slip is one notice row. apparatus is a document's notes and source references (`data-reader-apparatus-item-id`) | components/feedback/Ruling.tsx:3-11; components/feedback/stage.ts:91; lib/documentReader/text/paint.ts:28 |

### bundled typefaces (app/fonts, app/layout.tsx)

| face | axes | loaded | used for |
|---|---|---|---|
| Inter | 100–900 variable | preloaded, swap (layout.tsx:44-50) | all ui chrome (`--font-sans`, globals.css:14-16; body 493-507) |
| JetBrains Mono | 400–800 | demand (layout.tsx:56-63) | code, and the "apparatus voice" at 11px mono (globals.css:121) |
| EB Garamond | 400–800, roman and italic | demand (65-81) | Study pane names at 24px weight 500 (globals.css:305-307), the Solar's `--font-serif` (409-410), the HereEnds title (HereEnds.module.css:10), public share titles (s/publicShare.module.css:51,85), oracle body |
| Cormorant | 300, roman and italic | demand (84-100) | the Solar display face at ≥20px only (globals.css:411-415, 206-211) |
| IM Fell English, UnifrakturMaguntia | 400 | demand | oracle only (globals.css:475-478) |

no bundled face sets reader body text. the frame always sets `--reader-font-family` from the profile (typography.ts:13), and that value names only system families, so EB Garamond never reaches the reader column even in the Solar. the firefox popup alone remaps every `--font-*` variable to a system stack (packagedFonts.css, imported only by `extension/popup.tsx:5`). the android bundle declares the six real faces (`android/fonts.css`, imported at `android/main.tsx:8`); a phone shows a system serif in the reader only because the profile's stack names no bundled family. (corrected 2026-12-09; the first draft said the android bundle remapped too.)

### the aesthetic

the app is reaching for a private press: warm off-white paper, umber ink, a brass accent (`#7d5e35` on light, `#c4a472` on dark), hairlines over boxes, italic running heads, an explicit at the end. the reader column itself is plainer than that language. it is a 2010s web-article column (block paragraphs, a tinted callout blockquote, ui-weight semibold headings) wrapped in bookish chrome.

## 2. token system

### reader frame tokens (documentReader.module.css:17-37)

these govern the text surface itself.

| token | light | oklch | dark | oklch |
|---|---|---|---|---|
| --reader-bg | #faf8f3 | 97.9% .007 89 | #15140f | 19.1% .010 98 |
| --reader-bg-secondary | #f3efe6 | 95.3% .013 87 | #1f1d18 | 23.1% .010 89 |
| --reader-text | #1a1916 | 21.3% .006 92 | #ebe5d6 | 92.3% .021 89 |
| --reader-text-secondary | #4a463e | 39.5% .014 85 | #c2baa7 | 79.0% .028 88 |
| --reader-text-muted | #7a7468 | 56.1% .019 85 | #8a8270 | 60.9% .028 87 |
| --reader-border | #d8d3c9 | 86.8% .015 85 | #2e2c25 | 29.3% .013 94 |
| --reader-border-subtle | #ece8df | | #1f1d18 | |
| --reader-accent | #7d5e35 | 50.4% .070 73 | #c4a472 | 73.6% .076 78 |

`--reader-accent-hover` and `--reader-surface` are read by HtmlRenderer.module.css:50,77 but never declared in the frame, so they fall back to room tokens (`--accent-hover`, `--surface-2`). the frame's `data-theme` also matches the room selectors in globals.css:224-227 and 295-349, so a light reader frame becomes a nested Study room and redeclares every `--ink`, `--surface-*` and `--highlight-*` inside itself. the one exception is the Solar's extra tokens, which leak through (solar-rules-reach-nested-reader-frames.md).

### room tokens (globals.css)

| token | Press (default, :231-292) | Study (:295-349) | Solar (:352-439) |
|---|---|---|---|
| --surface-canvas | #0e0e10 | #faf8f3 | #15201b |
| --surface-1 / -2 / -3 | #161618 / #1c1c1f / #23232a | #fff / #f4f4f0 / #ededea | #1a2620 / #1f2d26 / #26352d |
| --ink / -muted / -faint | #ededef / #a3a3a8 / #6f6f76 | #1a1a1c / #525258 / #7a7a80 | #ece5d1 / #adb8a8 / #8fa295 |
| --ink-machine | #c4ccd6 | #3c4a57 | #a3b9bd |
| --edge / -subtle / -strong | #2c2c30 / #1f1f23 / #44444a | #d4d4cf / #e8e8e3 / #87878d | #33443b / #243128 / #647c6e |
| --accent / hover / active | #c4a472 / #d4b687 / #b8965f | #7d5e35 / #634a29 / #4a371d | #c9a95f / #ddbe79 / #ab8b45 |
| --paper / -off / -rule | #d8ceb6 / #cbc0a6 / #b2a583 | #f1e9d6 / #e6dcc5 / #cbbe9f | #d5d0b6 / #c8c3a7 / #aeab8a |
| --body-font-size | 16px | 15px | 16px |
| --tracking-body | .008em | 0 | .006em |
| --stroke-hairline | 1.5px | 1px | 1.25px |
| grain | .035 fractal noise | none | .05 noise plus a star field |

the Press and Solar ui neutrals have a cool hue (oklch hue 286), while every reader and paper colour is warm (hue 85–98). in the default room the reader sits in chrome of a different colour temperature.

### highlight washes

| colour | light (globals.css:300-304; documentReader.module.css:364-378) | dark (globals.css:239-243; documentReader.module.css:379-393) |
|---|---|---|
| yellow | rgba(255,235,59,.40) | rgba(249,226,175,.40) |
| green | rgba(76,175,80,.35) | rgba(166,227,161,.35) |
| blue | rgba(33,150,243,.35) | rgba(137,180,250,.35) |
| pink | rgba(233,30,99,.35) | rgba(243,139,168,.35) |
| purple | rgba(156,39,176,.35) | rgba(203,166,247,.35) |

the light set is material-design primaries. the dark set is catppuccin-mocha pastels. hover is rgba(125,94,53,.16). focus is a 2px umber underline, `rgb(125,94,53)` in both themes. source inspection is a 2px accent underline, dotted when coarse (documentReader.module.css:394-409). find-all is rgba(255,235,59,.4) and find-active is rgba(255,193,7,.65) with a double underline. these are literal and theme-independent (globals.css:656-666). `::selection` is accent at 28% (globals.css:577-579).

### measured contrast

| pair | light wcag | light apca Lc | dark wcag | dark apca Lc |
|---|---|---|---|---|
| body text on paper | 16.56 | 100.3 | 14.67 | −90.5 |
| secondary on paper | 8.85 | 87.6 | 9.55 | −64.7 |
| muted on paper | 4.37 | 68.1 | 4.84 | −35.3 |
| link (accent) on paper | 5.61 | 75.6 | 7.82 | −54.9 |
| link underline (`--reader-border`) vs paper | 1.41 | 19.0 | 1.32 | ~0 |
| link colour vs body colour (hand-derived from the luminances) | ≈2.9 | | ≈1.9 | |
| blockquote text on its tint | 8.18 | 82.3 | 8.72 | −63.7 |
| body on yellow | 15.51 | 95.9 | 4.51 | −67.0 |
| body on green | 11.99 | 80.0 | 5.79 | −73.4 |
| body on blue | 11.48 | 77.5 | 6.93 | −77.6 |
| body on pink | 9.64 | 68.3 | 7.25 | −78.5 |
| body on purple | 9.31 | 66.4 | 6.80 | −77.2 |
| focus-mode dimmed text | 2.19 | 41.6 | 2.39 | −14.6 |
| find-active hit, body text | 12.34 | 81.8 | 2.75 | −50.6 |
| focus underline vs paper | 5.61 | 75.6 | 3.09 | −21.4 |
| selection wash, body text | 11.19 | 76.1 | 8.61 | −82.3 |

how visible the mark itself is against paper (oklab ΔE×100; under about 10 is faint):

- light reader: yellow 9.0, green 12.6, blue 13.8, pink 18.3, purple 19.2. by luminance, yellow is 1.07:1.
- dark reader: yellow 32.4, then 22–26 for the rest.
- pdf marks on a white page with the Press or Solar room's dark pastels: yellow 4.4, green 6.4, purple 8.5, blue 9.0, pink 10.0. this is the arithmetic behind pdf-highlights-fade-in-dark-rooms.md.

room text on canvas:

- Study: ink 16.37, muted 7.31, faint 4.02, accent 5.61.
- Press: ink 16.49, muted 7.68, faint 3.87 (Lc −26.9), accent 8.17.
- Solar: ink 13.31, muted 8.13, faint 6.19, accent 7.43.
- Press paper-ink on paper: 9.70 (Lc 74). paper-muted: 3.90.

takeaways:

- body contrast is very high in both themes. dark body at 14.7:1 on near-black is past the point where halation helps nobody.
- muted text in dark is Lc −35, below apca's floor for body or fluent text.
- links differ from body text by hue alone: 2.9:1 light, 1.9:1 dark, with underlines at 1.3–1.4:1.
- dark yellow and dark find-active cut body contrast to 4.5 and 2.75.
- the light yellow highlight barely separates from cream paper.

## 3. reading typography as rendered

profile defaults come from python/nexus/services/reader_profile.py:13-21. the server bounds are python/nexus/schemas/reader.py:105-114. the public share reader carries its own profile (s/PublicShareReader.tsx:49-57).

| property | desktop | phone | source | owner |
|---|---|---|---|---|
| family, serif | `Iowan Old Style, Palatino Linotype, Book Antiqua, Palatino, Georgia, Times New Roman, serif` | same | lib/reader/typography.ts:6 | profile (binary choice) |
| family, sans | `Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`. the literal `Inter` misses the bundled face (reader-sans-profile-names-a-literal-inter.md) | same | typography.ts:7 | profile |
| serif resolves to (afaict) | macos/ios: Iowan Old Style. windows: Palatino Linotype. linux: Georgia only if ms core fonts are installed, otherwise Liberation, DejaVu or Noto Serif through fontconfig | android: generic `serif`, i.e. Noto Serif | | |
| sans resolves to (afaict) | mac: SF Pro. windows: Segoe UI. linux: the distro ui sans | Roboto | | |
| size | default 16px; range 12–28, integer steps | same | typography.ts:14; documentReader.module.css:220 | profile |
| line height | default 1.5; range 1.2–2.2, step .1 | same | typography.ts:15; documentReader.module.css:225 | profile |
| measure | `max-width: 65ch` (range 40–120ch) including 16px padding each side, so the content box is 65ch − 32px | the pane width wins: 390 − 32 = 358px | documentReader.module.css:85-88,215-217 | profile; padding hard-coded |
| characters per line (estimate) | at 16px, ch ≈ 8–8.8px, so 65ch ≈ 520–570px and the content is 488–538px. at a mean advance of about 7.3px that is roughly 66–73 cpl. at 28px, roughly 72–78 | 390pt-wide phone at 16px: about 49 cpl. at 18px: about 43. 360px wide at 16px: about 45 | arithmetic only; true ch depends on the resolved face | |
| default pane width | 65 × 16 × .5 + 32 = 552px, an estimate that seeds the pane | n/a | lib/workspace/paneSizing.ts:6-10 | derived |
| paragraphs | block style: `margin: 0 0 calc(line-height × 1em)`, so one full blank line. no indent and no option for one | same | components/HtmlRenderer.module.css:33-35 | hard-coded (follows leading) |
| unit (chapter, fragment, segment) gap | 24px (`--space-6`), with `content-visibility: auto` | same | documentReader.module.css:229-233 | hard-coded |
| alignment | `text-align: left`. no justify option | same | HtmlRenderer.module.css:5 | hard-coded |
| hyphenation | none | `hyphens: auto` only when the viewport is ≤600px and the profile says auto. language comes from `<html lang="en">` | documentReader.module.css:429-433; layout.tsx:137 | profile switch; breakpoint hard-coded |
| text-wrap | none on body or headings. `balance` only on `.reader-display` and HereEnds | | globals.css:204; HereEnds.module.css:19 | |
| font features | none set on the column, so face defaults apply. note bodies in the reader role get `oldstyle-nums proportional-nums`. the running head gets `lining-nums tabular-nums`. the body has `-webkit-font-smoothing: antialiased` and inherits a small letter-spacing from the room (.008em in Press) | | globals.css:175,500,504; ReaderNavigation.module.css:95 | hard-coded |
| headings | source h*n* is shifted to h*n+1* (TextSurface.tsx:445; HtmlRenderer.tsx:23-29), then sized in **rem**: h2 24px, h3 20px, h4–h6 inherit 1em. weight 600, line height 1.35, margins 1.5em above and .5em below | same | HtmlRenderer.module.css:9-31 | hard-coded, **not scaled by profile size** |
| block quote | 1em vertical margin, padding .5em 1em, 3px accent left rule, tinted `--reader-bg-secondary` box, secondary text colour | same | HtmlRenderer.module.css:66-72 | hard-coded |
| lists | `padding-left: 1.5em`, `li` margin .25em, list margin 0 0 1em | same | :55-63 | hard-coded |
| code | JetBrains Mono at .9em on a tinted, 4px-radius chip. `pre` gets 1em padding, a 6px radius and horizontal scroll | system mono | :75-94 | hard-coded |
| tables | `width: 100%`, collapsed 1px borders, .5em cells, tinted semibold `th`. the reader column has no scroll wrapper; show notes does (media.module.css:358-362) | overflow risk | :105-121 | hard-coded |
| images | `max-width: 100%`, 1em margin, 4px radius | same | :97-102; documentReader.module.css:331-334 | hard-coded |
| figures and captions | no rules. ua defaults apply (`figure { margin: 1em 40px }`) afaict | 40px side indents on a phone | none | |
| footnote markers | no `sup` rule, so the ua `vertical-align: super; font-size: smaller` disturbs leading. note references are apparatus links. i could not trace their preview presentation | | none | |
| links | accent colour, underline in `--reader-border` at 2px offset. on hover the underline takes the accent | same | HtmlRenderer.module.css:42-52 | hard-coded |
| hr | 2em margin, 1px border-colour rule | | :124-128 | |
| verse | no handling: no hanging indent, no `white-space` preservation. it relies on source markup | wrapped lines lose verse structure | none | |
| strong | 600 | | :37-39 | |
| transcript rows | each segment is a unit with a 12px start pad (documentReader.module.css:235-238). above it sits a 13px sans line in muted ink: `m:ss · Speaker`, with the time an accent-coloured seek link (TextSurface.tsx:424-443; css :336-350). the current segment gets a 2px left rule in secondary ink, which turns accent while playing (warm, 80ms) and fades back over 600ms (:240-254). afaict the reader does not follow-scroll during playback: the segment is only marked. show notes are set in reader type at the column width (media.module.css:341-356) | same | | hard-coded |
| pdf | pdf.js `PDFViewer` with text layer mode 1 and no auto-linking (pdf/PdfSurface.tsx:397-406). the stock `pdf_viewer.css` is imported (layout.tsx:4), so pages keep pdf.js's own frame and gap. zoom runs 0.5–2.0 in steps of .25, null means fit width (lib/documentReader/model.ts:174). the page is never inverted for dark: a dark reader shows white pages on #15140f. marks are room-ink rectangles with `mix-blend-mode: multiply` (documentReader.module.css:510-523; PdfSurface.tsx:305) | same; the pane sizes to content (documentReader.module.css:437-442) | | profile irrelevant except theme |
| HereEnds | EB Garamond 30px weight 500, line height 1.15, centred, 50ch | same | HereEnds.module.css:1-24 | hard-coded |
| reader role (notes, chat, excerpts) | profile family, size `min(size, max(14px, size × .875), 16px)` beside a text, leading from the margin role or the profile | | globals.css:168-185; components/resources/ReaderExcerpt.module.css:1-14 | profile plus role |

desktop and phone diverge in only three places: hyphenation (≤600px), the available width, and the packaged-font remap on android. the typography is otherwise identical. nothing about size or leading adapts to viewing distance or measure.

## 4. reader profile settings surface

seven fields: theme, font_family, font_size_px, line_height, column_width_ch, focus_mode, hyphenation (python/nexus/schemas/reader.py:105-114). the controls are in `settings/reader/SettingsReaderPaneBody.tsx`.

| control | widget | bounds and step | default | line |
|---|---|---|---|---|
| Theme | segmented: Light, Dark | | light | :36-45 |
| Font | segmented: Serif, Sans-serif, each label set in its own stack | | serif | :46-55 |
| Font size | `<input type=range>`, label "Font size (16px)" | 12–28, step 1 | 16 | :56-66 |
| Line height | range | 1.2–2.2, step .1 | 1.5 | :67-78 |
| Column width | range | 40–120 ch, step 1 | 65 | :79-91 |
| Focus mode | segmented: Off, Distraction-free, Paragraph, Sentence | | off | :92-98 |
| Hyphenation on narrow screens | toggle | auto/off | auto | :99-103 |

the labels are 12px in `--ink-muted`, weight 500, and the form is `max-content` wide (settings/reader/page.module.css:13-24).

- **where it lives:** a separate settings pane that replaces the document (reader-settings-leave-the-document.md). you tune it blind.
- **from the reader:** the pane's view menu offers only Reader theme (light/dark) and a link to Reader settings (media/[id]/chrome.tsx:80-100). cmd/ctrl+shift+F cycles focus mode (:157-159).
- **save behaviour:** every slider `onChange` queues a server patch with optimistic apply and conflict holds across devices (lib/reader/ReaderContext.tsx:169-202). edits are refused offline (reader-profile-refuses-changes-offline.md).
- **Distraction-free does nothing.** `data-focus-mode` is written on the layout (MediaPaneBody.tsx:951), but no stylesheet or script reads `distraction_free`. only paragraph and sentence dim text (text/paint.ts:184-227).
- the public share reader uses **18px / 1.6 / 68ch** (s/PublicShareReader.tsx:49-57). a logged-out reader gets more generous type than the owner's own default.

## 5. layout and chrome

- **pane:**
  - the pane has a header band of `max(60px, 3.75rem)` (globals.css:131; components/ui/SurfaceHeader.module.css:8-11) carrying the title, byline, resource actions, find and the view menu, all in room tokens.
  - inside the reader frame, the desktop *running head* is section navigation (lib/documentReader/chrome/ReaderNavigation.module.css). it shows:
    - a contents sign
    - the section title in the reader face, **italic, 13px, `--ink-muted`**, ellipsised, which fades out when yielded (:56-83)
    - prev/next section arrows
    - a folio of tabular lining figures, 5ch wide (:88-96)
    - a 1px gauge with a 2px accent fill for progress within the section (:112-127)
  - for a pdf the head carries a page field, the total, zoom out, a fit button showing the percentage, and zoom in.
  - container queries hide the folio below 20rem, the total below 21.5rem and the word "page" below 23.5rem.
- **status lane:** sentences in 15px sans ("you're away from your place", "read from here") above the text (DocumentReader.tsx:331-338,371-434).
- **map rail (desktop only):**
  - 32px wide, right of the reader, on `--surface-2` (chrome/MapRail.tsx:18; chrome.module.css:4-118).
  - a centre hairline at 15.5px, then two lanes: highlight ticks 11px wide at x=3, all `--highlight-yellow` (map-rail-ticks-ignore-highlight-colour.md), and evidence ticks at x=18.
  - the visible band is 12px of accent at 18% opacity. the current position is a 14×2px accent bar.
  - hit regions are 24px, with a bracket for clustered destinations.
- **phone position:** the phone replaces the rail with a 2px *position ribbon* on the bottom edge showing the visible band in accent (MapRail.tsx:229-247; chrome.module.css:149-164).
- **contents and connections:**
  - the companion column sits beside the pane: min 280, default 360, max 720px (lib/panes/paneSecondaryModel.ts:36-43), with a 1px `--edge-subtle` left border on the canvas colour (components/workspace/Companion.module.css:2-10).
  - in a maximised pane narrower than 320 + rail + 280 it becomes a sheet (components/workspace/PaneShell.tsx:137-140). on phone it is full screen.
  - contents rows are 13px and accent-coloured, with the current row semibold on a tint (chrome.module.css:120-191).
  - connections uses the margin type role.
- **selection dock (desktop):**
  - a `FloatingActionSurface` anchored to the selection: `--surface-2`, a hairline border, 8px radius, `--shadow-3`, an arrow, and a 150ms fade (components/ui/FloatingActionSurface.module.css:6-14,42-60). it is at most 24rem wide (media.module.css:93-101).
  - its contents (SelectionDock.tsx:419-479):
    - a highlight button with a 3px colour bar
    - a colour chevron opening a popover of five 32px swatches (44px on coarse pointers)
    - annotate
    - save ("enter saves and closes · shift-enter inserts a line")
    - ask librarian (mod-enter)
    - copy, share
    - "more" (linked todo/card, undo/redo, adjust bounds, delete)
    - an inline note editor with the placeholder "note or question about passage…"
  - nearly every action is an **icon-only button with a tooltip**.
- **selection dock (phone):** an in-flow bottom band on `--surface-2` with a top hairline and 44px controls. it holds the colour row, refinement controls, the note editor row, more, and close (media.module.css:81-91,103-113; SelectionDock.tsx:485-487). because it occupies layout, the reader measures a smaller scrollport.
- **phone shell:**
  - mobile means `max-width: 768px`, or `max-width: 900px` in coarse landscape (lib/renderEnvironment/provider.tsx:14-15). a pixel 7 in landscape (915px) misses this (phone-landscape-exceeds-mobile-layout-cutoff.md).
  - safe areas come from `env(safe-area-inset-*)`, consumed once (globals.css:134-148). viewport.tsx writes `--mobile-header-height`, `--mobile-pane-content-offset`, `--mobile-content-bottom-clearance`, `--reader-content-inset-*` and `--reader-occlusion-*` (lib/mobileShell/viewport.tsx:112-181).
  - chrome auto-hide works by **tap, not scroll**: a plain reader tap (8px slop) toggles the top bar, controls, player and nexus disc. scrolling never changes it (lib/mobileShell/chrome.tsx:3-6; lib/mobileShell/readerTap.ts:6).
  - chrome travels with translate plus fade over 220ms `--ease-snap`, without reflowing text (lib/mobileShell/chrome.css:1-25).
  - the composer docks sit about 60px above the keyboard, because one clearance variable merges the floor with the disc (bottom-docks-lifted-above-nexus.md).
- **scroll indicator:** custom 3px bars on touch at 70% opacity while scrolling, fading over 220ms. native scrollbars are hidden on touch. fine pointers get an 8px webkit scrollbar, a brass rod in the Solar (documentReader.module.css:140-207; globals.css:583-638).
- **z-order:**

| layer | z | source |
|---|---|---|
| reader scroll indicator, pdf marks | 1 | documentReader.module.css |
| pdf inspection, overlay status | 2 | documentReader.module.css |
| rail ticks, current mark | 2, 3 | chrome.module.css |
| sticky pane chrome | 2 | PaneShell.module.css:160-162 |
| pane chrome overlays | 11–12 | PaneShell.module.css:252,358 |
| mobile chrome | 100 | globals.css:123 |
| popovers, floating surfaces | 900 | globals.css:124 |
| modals | 1000 + depth | globals.css:125 |

## 6. interaction inventory

- **keyboard (reader pane active, not typing):**

| key | effect | source |
|---|---|---|
| Space / shift+Space, arrows, PageUp/PageDown | native scroll. the runtime only records direction | lib/documentReader/scrollport.ts:225-250 |
| Home / End | jump to the document's start or end | scrollport.ts:237-241 |
| cmd/ctrl+shift+F | cycle focus mode: off → distraction-free → paragraph → sentence | media/[id]/chrome.tsx:33,157-160 |
| shift+Esc | focus mode off | chrome.tsx:162-168 |
| `g`, then 500ms | toggle the inspector (contents) | chrome.tsx:178-184 |
| `g e` / `g c` | connections / chat about this document | chrome.tsx:171-177 |
| shift+G | chat | chrome.tsx:180 |
| mod+F or `/` | search this pane (find) | lib/shortcuts.ts:33-39 |
| mod+K | nexus | lib/shortcuts.ts:5-11 |
| shift+←/→ | previous/next pane | lib/shortcuts.ts:40-53 |
| in the dock | Enter saves, shift+Enter adds a newline, mod+Enter asks the librarian, Tab moves into the dock while a selection is visible | SelectionDock.tsx:221-239,416,429 |
| page field | Enter / Esc | chrome/ReaderNavigation.tsx:204-216 |

  the issue records cite an `n` key and older line numbers (reader-character-shortcuts-ignore-focus.md). current source has no `n` binding, and the g-chords now check `isEditableTarget` and overlay ownership (chrome.tsx:155-156). that record looks partly stale.
- **pointer and touch:**
  - selecting text opens the dock. long-press selection is admitted through the trusted `contextmenu` (lib/documentReader/selection.ts:141-147).
  - clicking an existing mark opens its dock. overlapping marks open a chooser (SelectionDock.tsx:497-508).
  - hovering a mark on desktop paints `hl-hover`.
  - a phone tap toggles chrome.
  - map rail regions jump to a position or open a destination menu.
  - a timestamp seeks the player and reads from that segment.
  - the nexus disc swipes horizontally between panes.
  - dragging a selection to the screen edge does not auto-scroll in the android webview. this was waived.
  - any live selection suppresses in-pane link activation (selection-swallows-in-pane-link-clicks.md, a hypothesis).
- **transient surfaces:**
  - the selection dock, the colour popover, the more menu, the mark chooser, the edit-highlight dialog, the copy-passage dialog
  - the reading-options popover ("read from here")
  - the map menu
  - the inspector sheet on phone, 220ms `--ease-bloom` slide (components/ui/MobileSheet.module.css:43,197-205)
  - slips on the feedback stage
  - conflict holds for reader settings
- **motion:** the tokens are snap `cubic-bezier(.2,0,0,1)`, glide `(.4,0,.2,1)` and bloom `(.16,1,.3,1)`, at 80/150/220/600ms (globals.css:104-110). `prefers-reduced-motion` zeroes all four durations globally (:455-462), and the sheets, disclosures, slips and scroll indicator opt out explicitly. nothing in the reading column animates except the playback rule.

## 7. defects and tensions (issue records)

one line each:

1. **reader-serif-has-no-bundled-face-on-android.** the serif stack names nothing android ships, so phones get generic Noto Serif. bundled EB Garamond was rejected for its small x-height.
2. **reader-sans-profile-names-a-literal-inter.** "Sans" misses the bundled Inter (it exists only as `--font-inter`), so readers get system-ui.
3. **reader-settings-leave-the-document.** settings replace the text. the proposal is an in-place "Aa" popover, a sheet on phone.
4. **release-mobile-reader-chrome.** taps, selection, find, keyboard and player clearance on android 0.3.6 are NOT_RUN.
5. **notes-margin-on-wide-panes.** wide notes panes stretch lines or waste half the width. the proposal keeps the measure and adds a margin track.
6. **bottom-docks-lifted-above-nexus.** composers float about 60px above the keyboard, about a fifth of the screen on 384×832.
7. **writing-panes-have-no-leaf.** page and note bodies have no page owner: the title at the edge, text 36px in, no right or top pad.
8. **headword-facing-leaf.** a deferred palette preview: 960px spread, 400px leaf, absent below 1040px.
9. **highlight-swatches-ignore-dark-reader-inks.** swatches, map ticks and excerpts use room inks, not reader inks.
10. **pdf-highlights-fade-in-dark-rooms.** room pastels multiplied on a white page nearly vanish (ΔE 4–10 above).
11. **selection-dock-does-not-follow-scroll.** chat-answer selections freeze the dock. the reader side is fixed.
12. **reader-responsive-scroll-drift.** a zoomed pdf drifts about 21px after a desktop→phone→desktop resize.
13. **reader-phone-first-scroll-undone.** a late restore snaps the phone reader to the top after the first scroll (1 in 4, 1 in 10 runs).
14. **map-rail-ticks-ignore-highlight-colour.** every tick is yellow.
15. **highlight-colours-disable-current-colour.** the current swatch is shown as disabled, so "selected" reads as "blocked".
16. **reader-character-shortcuts-ignore-focus.** single-character keys at document scope. partly stale, see §6.
17. **reader-focused-highlight-takes-no-keyboard-focus.** a deep-linked passage gets only an underline: no focus, no announcement.
18. **solar-rules-reach-nested-reader-frames.** a light reader inside the Solar inherits dark `color-scheme`, brass scrollbars and gilt tokens.
19. **downloaded-reader-header-overlap.** a long title overlaps the return label on phone.
20. **downloaded-reader-reserves-phone-map-rail.** the shelf reader keeps a 32px rail on phones.
21. **mobile-selection-native-edge-autoscroll.** a webview limit, waived.
22. **selection-swallows-in-pane-link-clicks.** any selection blocks link clicks (hypothesis).
23. **phone-landscape-exceeds-mobile-layout-cutoff.** 915px landscape phones get the desktop layout.
24. **phone-landscape-keyboard-overlaps-pane-controls.** the pinned header eats taps with the keyboard up.
25–28. **reader-theme-failed-save-observation-void-on-web, browser-reader-profile-reload, reader-profile-refuses-changes-offline, release-transcript-reader.** proof debts, plus an offline asymmetry: rooms change offline, reader settings do not.
29. **release-selection-annotation-icon.** the annotate icon needs an apk release.
30. **hosted-reader-map-clusters-at-start.** a stale first measurement clusters every destination near 0%.
31. **passive-mobile-whitespace-copy.** the passive bar can copy whitespace.
32–33. **pdf-page-navigation-rounding, pdf-restore-confuses-fixed-and-fit-scale.** sub-pixel arrival shows the previous page. a fit-equal zoom stays in fit mode.
34. **offline-css-minifier-rejects-highlight-syntax.** a build-tool problem.
35. **reader-section-labels-ignore-proved-ends.** section labels and section-scoped find are wrong after bounded sections.

grouped by cause:

- **two theme authorities.** rooms (3, cookie) and reader themes (2, profile) are independent, and tokens leak across nested `data-theme`: 9, 10, 14, 18, 27. the out-of-box pairing (Press room, light reader) is itself a symptom.
- **no owned reading face.** the profile names faces the platform may not have: 1, 2. it compounds because notes and chat inherit the reader role.
- **phone geometry.** one clearance variable carries two facts, and the cutoffs are arbitrary: 6, 23, 24, 19, 20, 4.
- **no page or measure owner outside the reader:** 5, 7, 8.
- **selection and dock lifecycle:** 11, 22, 31, 21, 29.
- **pdf coordinates and measurement timing:** 12, 13, 30, 32, 33.
- **state semantics and accessibility:** 15, 16, 17.
- **settings ergonomics:** 3, and the dead Distraction-free option found here.

## 8. a typographer's and interaction designer's read

### ten most consequential departures from good practice

1. **the text face is a lottery.** the body is whatever serif the os has: Iowan, Palatino, Georgia, Liberation or Noto. x-heights run from roughly .45 to .54 em across those faces (approximate, from published metrics), so "16px" is optically a 15–18% spread. Noto Serif on android is a different voice from Iowan on a mac. the app ships five display and ui faces and no text face. a redesign should bundle one screen text serif with a generous x-height and a true italic, and probably a matched sans. it should use it everywhere the reader role reaches, android included.

2. **headings ignore the reader's size.** heading sizes are rem constants (HtmlRenderer.module.css:21-31), and the level shift turns a book's h1 into 24px and h2 into 20px. at the 28px maximum, chapter titles are smaller than the text. from h3 down they differ from body only by weight 600 in a face that may have no semibold, so the browser synthesises it on system fonts. the hierarchy should be relative (em), built from space, case and size, and use real weights.

3. **the default is timid, and two defaults disagree.** 16px, 1.5 and 65ch, with padding inside the measure, is the floor of desktop practice for long-form serif on a laptop. a logged-out share gets 18/1.6/68. the owner reads a worse page than a stranger does.

4. **links are distinguished by hue alone.** link and body ink differ by about 2.9:1 (light) and 1.9:1 (dark), and the underline is drawn in border colour at 1.3–1.4:1 against the paper. this is the same failure the owner already named (italic vs roman vanishing in peripheral vision). colour distinctions near equal luminance disappear too. an underline at body-ink contrast, or a weight or small-caps cue, would fix it.

5. **the theme model is incoherent.** there are three rooms and two reader themes. the default Press room puts a #faf8f3 page inside #0e0e10 cool-grey chrome. that surround is both bright-adapted-glare and the wrong temperature. there is no sepia or low-contrast option. dark body at 14.7:1 is harsh, and dark muted text at Lc −35 is too faint. highlights, swatches, rail ticks, pdf marks and excerpts each pick room or reader inks inconsistently. one reading-surface palette per room, derived rather than duplicated, would collapse issues 9, 10, 14 and 18 at once.

6. **highlights are poorly tuned to the paper.** the light set is material primaries at 35–40% alpha over cream. yellow, the default colour, separates from the paper by ΔE 9 and luminance 1.07:1, so it is the faintest mark in the set. dark yellow cuts body contrast to 4.5:1. on pdfs in dark rooms the marks nearly vanish. the swatch that is already applied renders as disabled. the palette should be designed in oklch at equal visual weight per theme, so body text stays at or above about 7:1 on every mark.

7. **settings are remote, coarse and partly fictional.** tuning happens in another pane, slider by slider, with a server write per step. "Distraction-free" does nothing. the ranges permit illegible extremes (12px, 1.2 leading, 120ch), while the levers that matter for books are absent: justification with hyphenation, indented paragraphs, a second face, and a size ramp in optical rather than linear steps. an in-place "Aa" sheet with a live preview and fewer, better-bounded choices is the conventional and correct answer.

8. **hyphenation is keyed to the wrong thing.** it turns on below a 600px *viewport*, not a narrow *measure*, so a 360px desktop pane never hyphenates and a 1400px pane holding a 40ch column never does either. the language is hard-coded through `<html lang="en">`, so a french epub is hyphenated as english or not at all. it should key on measure and the document's language.

9. **block rhythm is web furniture, not book.** the pieces:
   - paragraphs are separated by a full blank line with no indent option
   - blockquotes are tinted callout boxes with a brass rule and dimmed text
   - tables are forced to 100% width with no scroll
   - figures keep the ua's 40px side margins
   - `sup` uses the ua's raised small type, which opens the leading on every footnote line
   - verse has no hanging indent
   - images get rounded corners

   a book wants indented paragraphs (or space, by document class), quotations as indented type, superior figures via `font-variant-position`, and verse that survives wrapping.

10. **the passage tools speak in icons, and the dim mode hurts.** the desktop dock is a row of seven or more glyphs explained by tooltips, against the owner's stated preference for labelled, minimal controls, and invisible on touch. focus mode dims the surrounding text to about 2.2:1, which defeats rereading and regression saccades. transcripts mark the playing segment but do not follow it, and the speaker sits in 13px muted sans after the timestamp, so speaker changes do not scan.

### five things done unusually well that a redesign should keep

1. **typography as a typed contract.** size, leading and measure in `ch` are server-bounded profile fields, projected as `--reader-*` properties, and inherited by the reader and margin roles. notes, chat and excerpts speak in the reader's voice at a calculated scale (globals.css:155-185). it is a single typographic authority. redesign the values, not the mechanism.
2. **marks without dom surgery.** highlights, find, focus dimming and source inspection all use the css custom highlight api with static ranges that survive reflow. forced-colours is handled (documentReader.module.css:256-261; globals.css:668-674). this is the right substrate for a beautiful mark system.
3. **a real running head.** an italic section title in the text face, a tabular folio, a hairline progress gauge, and container queries that drop elements by priority (ReaderNavigation.module.css). it is a book's head, not an app toolbar.
4. **phone chrome that respects the reader.** a tap toggles the chrome and scrolling never does. chrome moves by transform without reflowing the text. safe areas are consumed once. reduced motion zeroes every duration token. that is better than most e-reading apps.
5. **ritual and plain speech.** the ruling at line pitch while loading, "here ends" with a reading record, position facts as sentences with verbs ("you're away from your place · return · read from here"), and the two-lane map rail of passages. this is the part of the design that already feels like a private press. keep it, and bring the text column up to its standard.

## what source alone could not settle

- the faces that actually render, true `ch` widths, and so the exact characters per line. the estimates above assume a mean advance of about .46em.
- whether publisher epub css survives sanitising. afaict only HtmlRenderer's rules apply.
- how footnote previews are presented.
- whether any non-reader code follow-scrolls transcripts.
- pdf.js's default page frame and gap values. they live in the vendored `pdf_viewer.css`, not in the app.
- per-webview hyphenation support.
- `docs/leaf.md`, which is referenced but absent.
