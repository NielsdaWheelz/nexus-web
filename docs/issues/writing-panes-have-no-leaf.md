# the writing panes have type and no page

on `ecb19f703`, from source; the app was not run. five symptoms, three causes.
the owner approved the diagnosis and ruled eight decisions on 2026-12-08; the
[contract](../leaf.md) records them and awaits the owner's read. implementation
and live acceptance remain open.

**no owner for the page.** a page or note body renders a bare
`<div {...readerType(profile)}>` (`pages/[pageId]/PagePaneBody.tsx:67`,
`notes/[blockId]/NotePaneBody.tsx:103`): the title starts at the pane's edge, row
words 36px in, with no right or top padding. the register centres its own column
and the journal pads its furniture but not its rows. the outline was a centred
76ch column with 8–24px padding until `c11f07e49` (#827); the doc that stated the
rule was deleted in `fb4cae805`. the note's opening is 1.125em
(`components/notes/AuthoredPaneRoot.module.css:23`).

**chrome built for lists.** `page`, `pageNew` and `dailyDate` map to the notes
section and only media and previews are resource headers
(`lib/panes/paneRouteModel.ts:112,117`), so the bodies' resource-header
publications are discarded and the header's one visible word is `Notes` while the
title yields to the paper. the journal stacks header, a `dates`/`today` row and
the band before its first word.

**a graph drawn as a tree, with no memory.** `opened` is born empty in a
per-visit draft (`components/notes/LocalOutline.tsx:111`); every branch is shut
on each visit. a shut branch shows a standing chevron beside its sign.

**doors that do not open.** a link mark sits in contenteditable. the pane's
anchor delegate follows an in-app address; a web address is left to the browser,
which does nothing there. inline mentions are plain text
(`components/notes/NoteEditor.tsx:1155`). links are accent with no underline.

impact: the main writing surface reads as unfinished, hides its structure on
every visit and cannot follow its own links.

resolved when the nine journeys in the contract pass on chromium, firefox and a
paired webview, with the photographs and timings it names.

## 2026-12-09 qualification

the seven implementation slices are on `feat/leaf`. chromium and firefox
passed all 27 applicable temporary cases on `567b520a5` across the full and
focused replays. in both browsers the page and past journal reading lines moved
0 px while new branches opened. the [latency gate](leaf-action-latency.md) and
the paired webview's remaining journeys keep this issue open.
