# the leaf: one paper for the writing panes

baseline `ecb19f703`. [diagnosis](issues/writing-panes-have-no-leaf.md). [specimen](https://claude.ai/artifact/ENnQCGJPU3DbzAsXWch4KU). the owner approved the verdict and specimen and ruled the eight answers at the end on 2026-12-08; this contract awaits the owner's read. it amends [outline links](outline-links.md) (branch `fix/outline-links`) in one rule and shares files with it and with [the work margin](work-margin.md); both are listed at the end. web and installed webview. no wire, server, link-schema or format-revision change. one new device lane.

**the grammar.** a leaf is the paper of a writing pane. it owns the measure, the margins and one text edge. the header names only what has scrolled off. a link is a door. a fold is remembered. a line wears one sign. past the measure, the spare width is a margin for the line's tail.

## capability and content

each row names the designer who owns its content inside the schema fixed below, and who signs off the journeys that show it.

| feature | designer | contract |
| --- | --- | --- |
| **leaf** | typographer | register, journal, page, note, habits, cards. words begin on one edge in all six. the column is the reader profile's measure, centred when the pane is wider. margins follow pane width: 8–24px left of the sign column, 16–40px right. one line of air above the opening, four below the last line. body type stays the profile's. |
| **type** | typographer | three sizes: opening 1.5em on 1.25 lines (title, band date, habits year, cards), day name 1.25em roman, body 1em. a note's opening paragraph is body size. between items, `max(2px, .125em)` above and below on a fine pointer. the elvish room keeps its own display face and sizes. |
| **running head** | interaction | no section word on a page, a note, a new page or the journal. the header title is empty while the paper shows its own opening, then carries it. journal: the title is the reading day's name; one header control, a calendar glyph named `dates`, opens the existing dialog, which already holds `today`. it stays in the header on a narrow phone. |
| **doors** | interaction | every link in a leaf is ink with a 1px accent underline, offset .2em; hover washes it and thickens the line. a primary press follows: a web address in a new tab, `mailto:` to the mail client, an in-app address in the pane, shift in a new pane. alt and the middle button are left to the browser. a drag that selects text follows nothing. on a coarse pointer the tap neither moves the caret nor raises the keyboard. an inline mention is a door to its resource. no new copy. |
| **signs** | glyph | a shut note with children wears a halo: a filled disc behind its dot, in the dot's ink at about a fifth strength; a 1px ring in forced colours. it must not read as a work sign at 14px beside the work margin's rings. the specimen's stroke ring does, so it is cut. any other sign (work, page, day, source) keeps its chevron standing while shut with children. a row with nothing structural under it shows no fold sign at rest. the chevron appears on hover, focus and selection, as now; `aria-expanded` on it stays the name. |
| **folds** | interaction | a bullet under its parent stays as the reader left it, on this device, wherever that pair is next shown. first sight: a note with children stands open; a page, day, source or highlight stays shut; a note already open elsewhere in the outline stays shut. one failure fact, `couldn’t keep that fold.` |
| **margin** | typographer | at 52rem of pane and wider, an 11rem track stands 24px right of the column and each row's trailing cell (the work tail, `see above`, the repeat count) stands in it, wrapping as phrases. a wrapped tail grows its row. children never move there. below 52rem nothing changes. |

## rules

1. **one owner.** only `Leaf` sets a writing pane's measure, inline margins and head and foot air. a pane body supplies content.
2. **one edge.** everything in a leaf that is not an outline or work row starts `--outline-text-start` in from the leaf's content edge. rows hang their fold and sign cells in that gutter.
3. **one measure.** `--reader-measure` is defined once, on the reader role. `Leaf` and the editor's `.view` read it; outside the role `.view` falls back to 76ch.
4. **the route decides the header.** `page`, `pageNew`, `note` and `dailyDate` are section headers with no context. their section stays `notes`. a body never publishes a header kind the route will discard.
5. **a press on a door follows.** there is no caret-line mode. editing a link's text is done from the keyboard or by selecting across it.
6. **a fold's identity** is `(parent ref, link id)`. rows without a link (root, seed, gap, embed-owned, pending) are session-only.
7. **first sight** is decided once per occurrence per visit: `kind = body ∧ ¬terminal ∧ children proven present ∧ no other occurrence of its note is open in this outline`, counting rows already decided in the same rebuild. an unknown proof counts as absent. so first sight opens each note at most once and shows each link at most twice.
8. **memory is written only by a press** and holds the pressed value, `open` or `shut`. nothing derives a write.
9. **a return stands alone.** (amends outline links.) the return line is shown only once the bullet's structural read has settled empty. while that read is pending, or when it holds a child, no return is drawn; the parent stands directly above.
10. **the 400 ms rule.** open a leaf, toggle a fold, follow a door, open dates: first correct usable result within 400 ms, every sample.

## folds

per session, in the visit draft as now: `opened: Set<row_id>` and one new set `seen: Set<row_id>`. both survive a controller remount inside the visit.

| event | guard | effect |
| --- | --- | --- |
| **see** | a settled, link-keyed row is projected and not in `seen` | `seen` gains it; `opened` gains it if `memory.get(edge) ?? firstSight(row)` |
| **press** | any of the eight writers of `opened` changes a settled, link-keyed row: toggle, fold chord, and the open an indent, drop, paste, split, undo or reveal needs | `opened` changes; `seen` gains it; `memory.set(edge, value)` |
| **settle** | a pending row in `opened` gains its link | `seen` gains it; `memory.set(edge, true)` |
| **end of visit** | the draft is dropped | memory stands |

seeing only ever adds to `opened`. two occurrences of one edge, two panes and two tabs each keep their own `opened` and do not follow each other live; all agree from memory at their next first sight. two tabs hold separate copies of memory, loaded at account open; the last device write wins per edge. no filter-mode change: the filter reads `opened` and writes nothing.

the [fold model](models/FoldMemory.tla) covers two tabs, two occurrences, link settlement, two queued writes per tab, failure and end of visit. seeing an occurrence preserves all device and tab memory. every kept value comes from a press or from an earlier press on a linkless row that settled open. tab writes remain ordered per edge and the last device write wins. tlc explored 97,756 distinct states. letting a read write memory or letting first sight adopt a second open occurrence each produced a counterexample. the [amended outline-links model](models/OutlineLinks.tla) checked 15,472 distinct states over all 64 graphs on four vertices. the unconditional return violated soundness while a child read was loading.

## contracts

**leaf** (`components/notes/Leaf.tsx`, `Leaf.module.css`). the only new component.

```tsx
/** the paper of a writing pane: the reader's type, its measure and margins, its text edge. */
export function Leaf(props: ComponentProps<"div">): ReactElement; // spreads readerType(profile); forwards ref
```

```css
@property --outline-pad { syntax: "<length>"; inherits: true; initial-value: 0px; }   /* as its siblings */
[data-type-role="reader"] {            /* globals.css, beside the outline tokens */
  --outline-text-start: calc(var(--outline-disclose) + var(--outline-sign));   /* moved from .outline */
  --reader-measure: calc(var(--reader-column-width-ch, 65ch) + var(--outline-text-start));
  --outline-pad: max(2px, .125em);     /* fine pointer; coarse unchanged */
}
.leaf {
  box-sizing: content-box; max-inline-size: var(--reader-measure); margin-inline: auto;
  padding: 1lh clamp(var(--space-4), 6%, var(--space-10)) 4lh clamp(var(--space-2), 3%, var(--space-6));
}
@container primaryPane (min-width: 52rem) {            /* pr 7 */
  .leaf { --leaf-gap: var(--space-6); --leaf-track: 11rem;
    padding-inline-end: calc(var(--space-6) + var(--leaf-gap) + var(--leaf-track)); }
  .leaf [data-leaf-tail] { flex: none; inline-size: var(--leaf-track); white-space: normal;
    margin-inline: var(--leaf-gap) calc(-1 * (var(--leaf-gap) + var(--leaf-track))); }
}
```

the tail stays in flow with a margin box of zero width: the words keep the column, the tail overhangs into the leaf's end padding, and the row's height includes it. the journal's `.day` clips its block axis only, so the overhang shows.

**doors** (`NoteEditor.tsx`): native listeners on the editor root see events inside prosemirror node views. the editor owns suppression of a click from a drag that changed the selection. it matches the pointer's press and release. a stationary fine-pointer click follows even if the browser moves the selection. capture prevents the compatibility `mousedown` from a touch on that anchor to keep the caret down. after the pane's capture delegate, an uncanceled primary `click` with no alt opens an external web address in a new tab or assigns the location for `mailto:`. an inline mention reuses the editor's portal map and the block embed's resource read. a routable mention is an anchor through `localResourceHref` and `activateTargetLink`. unread or unroutable mentions stay plain.

the [door gesture model](models/DoorGesture.tla) checks press, motion, range change, release, cancellation and click. tlc explored 10,554 distinct states. canceling a stationary click on any standing range and dropping release protection for a real drag each produced a counterexample. the check covers the current release with a pointer id and stable modifiers. queued clicks from superseded gestures and clicks without pointer ids are outside that result.

**header** (`lib/panes/paneRouteModel.ts:200`, the header condition, not the section map): one set `NO_CONTEXT = {xCapture, highlight, page, pageNew, note, dailyDate}`. **yield** (`lib/panes/paneChrome.tsx`): `usePaneTitleYield(name: HTMLElement | null)`. a changed element re-measures and keeps the header armed; only unmount resets the store. the journal passes its current head (band or reading day's heading) and its own observer goes.

the [title yield model](models/TitleYield.tla) follows mounting, changing or withdrawing the observed heading, attention, measurement and unmount. attention arms the current visit, and only the current observer can change its yield. tlc checked 127 distinct states with three observer identities. resets on heading changes and measurements from retired observers each produced a counterexample.

the [canonical root model](models/CanonicalRoot.tla) checks observation, admission, deletion and restoration inside one visit. tlc checked 522 distinct states over three frontend-known revisions. withdrawing the observer when a previously admitted root went missing prevented recovery. removing the current-answer check allowed a stale publication. recovery assumes fair completion of current reads and admissions.

**fold memory** (`lib/notes/foldMemory.ts`), constructed once per store in `lib/authored/provider.tsx`, read through `useFoldMemory(): FoldMemory | null` (null until loaded; an outline waits for it as it waits for its first window).

```ts
export interface FoldMemory {
  /** the kept choice for a bullet under its parent; undefined when none is kept. */
  get(parent_ref: string, link_id: string): boolean | undefined;
  /** keep a choice. the tab's copy changes at once; the device write follows, in order per key. */
  set(parent_ref: string, link_id: string, open: boolean): void;
}
export function openFoldMemory(store: AuthoredStore, fail: (fact: Fact) => void): Promise<FoldMemory>;
```

device row, in the existing `device_work` table: lane `"fold"` (one new member of `DeviceLane`), key `` `${parent_ref}/${link_id}` ``, body `{"open": boolean}`, status `clean`. loaded whole with `deviceRows("fold", {prefix: ""})`; the key and status filters stop at 120 rows. written through the existing `updateDeviceWork`, which retries its compare-and-swap on `revision`. a write that throws is reported once through `fail`; the tab's copy stands. never replicated; dies with the account database at sign-out; `clean` rows do not hold sign-out. both hosts pass lanes as strings, so no native change. rows are never pruned: one per edge ever pressed, about 100 bytes, never read once its link is gone.

**controller** (`lib/notes/outlineController.ts`): one private method through which all eight writers change `opened`, which also writes memory for a settled link-keyed row; the `see` step where a row's `open` is computed in `rebuild` (`:1474`, where `parent_ref`, the link and `children.available` are in hand); `firstSight(row)`. no new read: an adopted open row requests its window through the existing branch in `rebuild`. the node view (`:2324`, attributes set near `:2380`) puts `data-fold="shut"` on the leading cell when the row is shut and `children.available === true`, and `data-leaf-tail` on the trailing cell.

## boundaries

seven prs, landed in this order. `1 ∥ 2`; the rest are serial. files crossed by more than one of them, always in sequence and in different rules or hunks: `outlineController.ts` (2, 4, 5, 6, 7), `Leaf.module.css` (2, 7), `journal.module.css` (2, 3, 7), the six pane bodies (2, 3). files shared with the two in-flight specs: `OutlineEditorRow.*`, `outlineController.ts`, `LocalOutline.tsx`, `JournalPaneBody.tsx`, `PagePaneBody.tsx`, `NotePaneBody.tsx`, `paneRouteModel.ts` with outline links; `AuthoredPaneRoot.*`, `OutlineEditorRow.*`, `dailyWork.module.css`, `JournalPaneBody.tsx` with the work margin. where a row says *after*, the dependency is semantic. elsewhere the specs land independently and the second to land resolves the shared file, as the work margin already rules.

| pr | owns | output | after |
| --- | --- | --- | --- |
| **1. doors** | `components/notes/NoteEditor.tsx` | rule 5: the two listeners, the mention anchor. | none |
| **2. leaf and type** | new `Leaf.tsx`/`.module.css`; `app/globals.css` (tokens, `.reader-display`, new `.reader-heading`); the wrapper element in the six pane bodies; `journal.module.css`, `NotesPaneBody.module.css`, `habits.module.css`, `cards.module.css`, `dailyWork.module.css` (furniture paddings only); `AuthoredPaneRoot.module.css` (`.title`, `.note`); `NoteEditor.module.css` (`.view`, `.view a`, `.outline`); `outlineController.ts` `rootPitch` | rules 1–3 and the door's look. `rootPitch` adds twice the computed `--outline-pad` to the line height. | none |
| **3. running head** | `lib/panes/paneRouteModel.ts`; `lib/panes/paneChrome.tsx` and its four callers (`AuthoredPaneRoot.tsx`, `FeedTitlePage.tsx`, `HabitsPaneBody.tsx`, `CardsPaneBody.tsx`); the chrome publication in `PagePaneBody`, `NotePaneBody`, `JournalPaneBody`; `journal.module.css` (navigation rules) | rule 4. journal `displayTitle` is the day name; `primaryAction` is a `dates` command with `keepOnNarrowHeader`; `JournalDates` returns focus to the command's `triggerEl`. | 2 |
| **4. signs** | `outlineController.ts` (leading-cell attribute), `OutlineEditorRow.module.css` (halo, chevron rule) | the signs row above. | outline links slice 2; work margin b |
| **5. fold memory** | `node/authored/src/types.ts` (`DeviceLane`), new `lib/notes/foldMemory.ts`, `lib/authored/provider.tsx`, `outlineController.ts` (writer method, see), `LocalOutline.tsx` (session `seen`, pass memory) | rules 6 and 8 with `firstSight = false`. | outline links slice 2 |
| **6. first sight** | `outlineController.ts` (`firstSight`) | rule 7. rule 9 belongs to outline links slice 2, which owns the return line and its model; if slice 2 has landed as written, this pr carries rule 9 and the model recheck. | 5 |
| **7. margin** | `Leaf.module.css` (the container block), `outlineController.ts` (trailing-cell attribute), `journal.module.css` (`.day` overflow), the tail hosts of work rows | the track. | 2; work margin b, d, e |

dependencies run one way: pane bodies → `Leaf`; controller → `foldMemory` → the authored store. `Leaf` knows nothing of outlines; `foldMemory` knows nothing of rows.

**hard cuts.** the `header: {kind: "Resource"}` publications in `PagePaneBody` and `NotePaneBody` (discarded today). the journal's `navigation` publication, its `seen` observer, `.runningName` and the `.navigation` selector. `.note { font-size: 1.125em }` and both `:has(> .sign:not(:empty))` conditions (the note is always the three-column grid). `.register`'s measure rule and its `PaneSurface` wrapper. `.pane`'s measure, margin and padding in `cards.module.css`. the `--space-2` and `--space-6` furniture paddings in `habits.module.css`, `journal.module.css` and `dailyWork.module.css`. `.journalName` and `.dayName`'s size. every repeat of `calc(var(--outline-disclose) + var(--outline-sign))` in the files pr 2 owns. the `.control[aria-expanded="false"]` clause. no fallback, flag or compatibility path for any of them.

## proof and delivery

the repo has no durable test suite, by decision. journeys are temporary playwright cases in `apps/web/.nexus-lab/cases`, run through `./scripts/lab`; notes are seeded through the ui or `nexus.services.authored.server_command`.

1. **red.** on macbook, with dev-server's detached rehearsal script and a synthetic account, record each journey failing on the baseline. a broken fixture is inconclusive.
2. **green.** land 1–7 in order. every journey passes on chromium, firefox and a paired webview.
3. **refactor.** report before and after runtime lines and branch sites for the files above. time five cold and five warm samples of each rule-10 input per platform, on a page of 60 rows with 20 open branches three deep. **every sample ≤ 400 ms.** report dataset, host, build and worst sample.
4. **finish.** photograph the six leaves at 360, 552, 832 and 1100px in press and study, and the journal once in elvish. hash and reopen named red, green, post-refactor, timing, photographs and cleanup evidence outside scratch. delete the temporary journeys after the final candidate passes. keep this table. run `./scripts/test`. close the issues on evidence. deployment is a separate decision.

| journey | observable pass |
| --- | --- |
| 1. one edge | in each of the six panes at each width, the opening's left edge and a first-level row's first glyph share an x within half a pixel. the right margin is never under 16px. past the measure the column is centred. no horizontal scroll at 320px. an agenda row's tail and an outline row's tail end on the same x. |
| 2. head | page, note, new page and journal show no `Notes`; the rail still marks notes. at rest the header title is transparent; scroll the opening off and it reads the title. the journal has one band before its first word; its header reads the reading day once that heading leaves and stays armed across days; the calendar opens dates, focus returns to it, and it stays in the header at 360px. |
| 3. doors | a web link in a bullet opens one new tab at its address, with and without the row focused. an in-app link and an inline mention follow in the pane; shift forks; back returns. a drag across a link opens nothing. on touch a tap on a link or a mention leaves the keyboard down, and a long press still selects. |
| 4. folds kept | indent a child, reload: the parent is open. shut it, reload: shut. open a note under a page in the journal, then open that page: the note is open there. remount a pane inside its visit after another pane shut the same bullet: memory still says shut. sign out and in: forgotten. a second browser profile is unaffected. 200 kept folds all load. |
| 5. first sight | a fresh account's page with notes nested three deep and one linked page: the notes stand open, the page row shut. a childless note has no halo and is shut. six notes all linked to each other open 31 rows or fewer. on a page pane the reading line moves no more than a pixel while branches load above it; in the journal the same is measured on arrival at a past day, and a failure there holds first sight back for the journal alone. |
| 6. signs | a shut note with children shows a halo and no chevron until hover. a shut todo with children shows its chevron. a return-only bullet shows neither. forced colours draws a ring. |
| 7. return alone | a bullet with children, opened: no return line, during the read and after. a singly linked bullet, opened: the return line, once its read settles. give it a child: the return leaves. remove the child: it comes back. |
| 8. margin | at 832px a todo's tail and a repeat count stand in the track; the words run at least 34rem; a three-line tail grows its row and overlaps nothing; the same holds in a past journal day. at 800px they are at the row's end as before. an embedded outline in the inspector is unchanged at any width. |
| 9. presentation | press, study, elvish; coarse pointer; reduced motion; forced colours; a profile at 12px and at 28px, and at 40ch and 120ch. |

## decisions and their costs

- **always follow.** a click meant to place the caret inside a link follows it. the specimen's caret-line mode is cut. following a door from the keyboard inside editable text is not added.
- **a drag owns only its release.** a real fine-pointer drag with a changed selection cancels its click. a stationary firefox click can change the selection in another row and still follows. a touch can follow while an older selection stands. only a mouse event from a touch on that door loses its native caret action.
- **touch presses keep pan and pinch.** the leaf and the fold menu commands give up double-tap zoom so the webview can deliver a tap promptly.
- **a touch fold has its own target.** the chevron taps in primary writing panes. the halo still stands alone on a shut note, and the adjacent bullet keeps its own action. beside the 52rem track, the chevron borrows 4px of left padding until a full 24px slot fits. its hit area keeps 24px, separate from the work sign's 44px target.
- **the journal's `today` is two presses** from the header, one from the rail. the band date is not a second dates trigger. the day name yields on its top edge, as a page title does, not on any intersection.
- **folds are per device.** what you open on the desk is shut on the phone until first sight opens it. syncing a fold is a replicated field on the link; not bought.
- **a moved bullet starts at first sight** under its new parent. if the store revives an existing destination link, that exact edge can have a kept choice.
- **nothing follows live:** not a second occurrence, pane or tab.
- **fold rows are never pruned.** ten thousand presses cost about a megabyte, read once at account open.
- **first sight costs one live query per open branch, level by level.** no batched tree read is added; the viewport already sleeps branches out of view. if a rule-10 sample fails, batching `outline_windows` is the remedy and needs its own decision.
- **ready explicit folds take precedence.** passive window admissions wait behind a ready explicit fold. viewport refreshes keep their loading feedback. work already in admission finishes first, and closing a branch or retiring an embed keeps its place on the same chain.
- **two passive siblings can share admission.** they need proofs from one revision and at most two new documents between them. a failed shared snapshot sends the two proofs through individual admission so the right branch owns any error.
- **each store adapter offers one passive window read at a time.** a new direct read keeps its order with writes and with the passive read already in the store queue. other passive reads can fill later. the [dispatch model](models/OutlineReadDispatch.tla) checks this ordering, cancellation and eventual settlement with finite arrivals and fair execution.
- **the first window holds one row.** page and note use the journal's small opening read. the viewport requests the remaining rows as needed, so the first row can appear while the rest of the paper fills.
- **existing pages and notes open from their outline proof.** the window reports availability and supplies the immutable page date when the editor is admitted. a missing root keeps its observer to admit a later restore. a new-page visit keeps its creation read and editor through the first save. workspace and recent titles retain their own observation.
- **writing refreshes share exact state selections.** a synchronous wave reads up to 32 refs at a time. a failed shared selection rereads each still-current ref, so failure in one document cannot hide a change in another.
- **which occurrence of a shared note opens** depends on load order. the gate bounds a clique; it is not a canonical choice.
- **the clique journey enters through one edge.** an open note contributes at most its degree minus its arrival edge. a six-note clique with one page link can show at most 26 rows. giving the page a link to every note adds five arrival rows and five to the sum of note degrees. when its six siblings all open, that graph shows 36 rows. the outline keeps those links.
- **the halo replaces the approved ring,** because the work margin now draws todos as rings.
- **a highlight's citation stays under its excerpt.** the owner's answer 8 included it. it is mounted in the row's body cell, and css alone can only set it beside the excerpt's last line; moving it needs a second mount. left in the [margin issue](issues/notes-margin-on-wide-panes.md).
- **the display role shrinks everywhere,** habits and cards included. day names drop from 1.3125em to 1.25em and stay roman, because a day's own title is already italic. the specimen drew them italic.
- **editors inside a reader role follow the profile's measure** in place of 76ch.
- **at 52rem the column may be narrower than the measure** for a large profile; the track does not wait for it.
- **a return no longer lists the arrival edge under a bullet with children.**
- **no checked-in photographs.** the invariant's guard is structural: six bodies render `Leaf`, and its stylesheet is the statement.
- **deleting the journeys** gives up continuous coverage of them.
- **runtime size grew.** across the 42 scoped typescript and css files, physical lines went from 15,139 to 15,808 and branch sites from 5,983 to 6,384. the count includes the affected outline and work rules. the requested fivefold reduction remains unmet.

## non-goals

a notes size separate from the reader profile; hover previews; a link popover; pressing blank paper to append; a new fold gesture beyond taps, the hold menu and the keyboard; register copy; the elvish display sizes; naming other homes in the margin; moving children or citations into the margin; synced or pruned folds; a batched tree read; any change to links, storage or the wire.

## amendments

- *outline links, “expand an authored bullet”*: “the first disclosed line is a read-only return” → rule 9. “every ordinary linked bullet can gain a chevron” stands; only a proven structural parent shows a fold sign at rest.
- *the work margin*: its contracts stand. pr 7 moves the tail's cell on a wide leaf, pr 4 leaves `WorkSign` alone, and pr 2 removes the end padding its rows carry inside a leaf.
- [notes margin on wide panes](issues/notes-margin-on-wide-panes.md): ruled in as pr 7, without `also under …` and without the citation.

## owner answers, 2026-12-08

1. all eight rulings of the verdict are in this spec.
2. a press on a link always follows.
3. a fold belongs to the bullet under its parent.
4. the journal's one header control is dates.
5. the return line shows only when alone.
6. all six paper panes take the leaf.
7. the whole display role drops to 1.5em.
8. the margin carries the line's own apparatus.

**review.** an adversarial read against the code and both sibling specs, 2026-12-08, changed: fold writes (from a derived pass to presses only), the lane load (the status filter stops at 120 rows), first sight's gate (incidence is stale when `open` is computed), the track's layout (absolute tails overlapped and were clipped in the journal), the yield hook (an element swap disarmed the header), the mention anchor (`routeFor` skips x-capture routing), the sign (ring → halo), and the claim that no file is crossed twice. nothing here has been run.

on 2026-12-09 the owner authorized [focused window batching](issues/leaf-action-latency.md)
if profiling confirms that window reads account for the slow samples.
