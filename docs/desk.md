# the desk: every pane in its place, and no strip

**promise.** the desk shows every pane you have, once, in one row, in your order. a shown pane shows its page. a shelved pane stands where it is as a spine with its name on it. press a spine and it opens where it stands, in the frame of the press. the desk never scrolls sideways, so the window's edge cuts no page. a pane leaves the desk only when you shelve or close it, or when you open something and the room is gone. then the pane you used longest ago is shelved, in place, where you can see it.

**status.** built on 2026-12-10 on `feat/desk` and merged with main twice, as it moved during the build: `35d3e03dc` (#1239, the reader's size steps) and `837beae29` (#1241, the server's reader profile removed); not pushed, no pull request. the plan was written against `821835309`. model checked. owner answers of 2026-12-09 and 2026-12-10 are marked **(owner)**; the owner gave the go for code on 2026-12-10. the plan was held twice in review and the build was reviewed at every step ([review](#review)). what was not observed is in [records](#records). [prototype](https://claude.ai/artifact/H9Xd5XDhQvAJcBDardD4Vu) shows the look and the hands, not the store.

**reading of the request.** "pane tabs" is the strip of pane chips above the desk. the view tabs inside a pane (`components/ui/Tabs.tsx`) stay.

**scope.**
- in: the strip, the sideways canvas, which panes show, their order and widths, the current pane's mark, the pane keys, the palette's state word for a pane, where the companion's resize handle stands and what its drag stores.
- out: a phone's presentation, a pane's header identity and body, the rest of the companion, the wire, the server, rebinding of keys.

## why today's strip fails

the strip is a second drawing of the desk. every pane is on screen twice, or on the strip and off the screen. the feature's cost is the cost of keeping two drawings agreed.

- **said twice.** a chip is 6.5 to 12.5 rem and cuts its name (`WorkspacePaneStrip.module.css:33-34,72`). the header says it whole, 20 px below.
- **one name, two panes.** two panes on one book have the same chip.
- **four underlines in 40 px.** current, in-view bracket (`:101-103`), hover (`:75-81`), dashes for minimized (`:84`).
- **a window in a window.** minimize, maximize and a maximized mode with its own restore (`lib/workspace/store.tsx:93,433-452`).
- **cut pages.** the desk scrolls sideways. that costs a wheel hijack, a header-drag pan, a held pane, edge fades and a feed of spans (`usePaneCanvas.ts`, 415 lines).
- **it needs a manual.** the strip's spoken description is 56 words (`lib/shortcuts.ts:65`).
- **agreement code.** hovering one drawing lights the other (`WorkspaceHost.tsx:274-289`).

28 commits have touched the strip's file since 2026-04-28. each restyled the second drawing. a phone has never had one.

## words

| word | meaning |
| --- | --- |
| pane | still the only noun. |
| desk | the row of panes on a desktop, once its width is measured. a phone has no desk: it shows the current pane. with no desk nothing is derived, shelved or refused room. |
| shown / shelved | derived, never stored. on a desk every pane is one or the other: a page or a spine. |
| stored open | the wire's `visibility: "visible"`; `"minimized"` is stored shelved. the last arrangement wrote it. a narrow window can shelve a pane that is stored open; a wider one shows it again. |
| spine | what a shelved pane draws: its kind, its name reading downward, a close. 28 px; 44 where any pointer is coarse. |
| current | the one shown pane that holds the keys and the browser title. "active" leaves the copy. |
| companion | a pane's inspector column (`WorkspaceSecondaryPane`), 280 to 720 px. |
| short measure | 45 of the reader column's 65 characters, plus the column's 64 px of padding: 515 px at the default 21 px face, 472 at the smallest step and 665 at the largest. never under 320. read once, when the workspace opens (see [the reader's size](#decisions-and-their-costs)). |
| need | what a shown pane must be able to have: the short measure, plus 280 if its companion is out. |
| room | the desk has room for a set of panes when their needs and one spine for every other pane fit its width. |
| slot | the width the desk gives a shown pane, companion included. |
| rule | the hairline after a shown pane that has a shown pane somewhere to its right. drag it and the two trade width. |
| arrangement | a command that changes what the desk may show. rule 10 lists them. |

## target behaviour

1. **one row, your order.** every pane is on the desk once: a slot or a spine.
2. **always full, never sideways.** shown panes divide the width the spines leave, in proportion to their weights. a pane's weight is its stored width, or the reader's column if it has none, plus its companion's width if out. no slot is under 320 px, or 600 with a companion out. the pane's own rail (the reader's map, 32 px) comes out of its 320.
3. **room.** with seven panes and no companion, a 1200 px desk has room for two, a 1680 desk for three, a 2320 desk for four, at the default face. (the plan said five, at the 18 px face main had before its size steps.)
4. **open.** press a spine, or arrive at a shelved pane any other way: a link that targets it, the palette, a fork, a deep link, the keys. it becomes current where it stands. while the desk lacks room, the shown pane used longest ago is shelved. the pane you came from is the most recent, so it stays wherever there is room for both.
5. **a companion needs room too (owner).** a companion that comes out, by its control or by going back to a visit that had one, makes the least recent other panes yield until there is room. sending it back in opens nothing.
6. **shelve.** the pane becomes a spine. the others take its width. nothing else opens. the desk keeps one pane shown: on the only shown pane the verb is dimmed with `the desk keeps one pane open.`, and the key says the same on the feedback line.
7. **open alone.** shelves every other pane. it replaces maximize. no mode, no restore **(owner)**.
8. **close.** removes the pane. closing the only shown pane opens its neighbour: the next, else the one before. undo is the palette's recently closed, as today **(owner)**.
9. **who is current next.** when the current pane is shelved or closed, the most recently used shown pane is current.
10. **the window.** a narrower window shelves panes without storing it: it shows the current pane, then stored-open panes in order of last use while there is room. the wider window shows them again. pressing in a shown pane, moving, dragging a rule and navigating shelve nothing either (a navigation that drops a companion aside). an **arrangement** does: opening a shelved pane, a new pane, shelve, open alone, close, a companion coming out or going in. it acts on what the desk shows and stores that, so a pane the laptop displaced stays shelved on the monitor **(owner)**.
11. **after a reload** the desk has no memory of use. the current pane counts first, then the others by nearness to it in the row, the right one first at a tie.
12. **a phone** shows the current pane and draws no spines. nothing done there shelves a pane. it has no shelve and no open alone, by verb or by key. the same holds on a desktop before its width is known.
13. **move.** drag a spine, or a shown pane by its header's empty part, along the row. a spine-shaped ghost follows the pointer and a caret shows where it will stand. the others do not move until the drop. only the order changes.
14. **width.** every boundary has one handle, and it trades width between the two things it stands between.
    - a rule: the two panes beside it, each stopping at its floor. spines between them stay put.
    - a companion's handle, on its leading edge: the companion and its page, inside their slot.
    - nothing else moves, nothing leaves the desk. both take `←/→` by 16 px, as `ResizeHandle` does today. a pane keeps its width when it navigates.
15. **current.** press in a shown pane and it is current; nothing moves. with two or more shown, a ribbon hangs from the top edge of the current one, in the accent (gilt in solar). its name is in ink, the others muted, as today.
16. **spine.**
    - the kind's glyph sits in the header band. the name reads downward.
    - spoken, two panes with one name add their detail and `pane i of n`, by the palette's rule (`components/nexus/NexusPaneList.tsx:19-22`). seen, their places tell them apart.
    - ink is muted; full on hover or focus. a close sits at the foot on hover or focus, always where a pointer is coarse.
    - a spine has two acts. press opens; `shift`-press forks, as a link does. its close, or a middle-press, closes. it has no menu.
    - the tooltip is the whole name.
    - focus alone opens nothing.
    - **too many.** the one pane that must show keeps 320 px. the spines share the rest evenly. under 20 px a spine drops its name and glyph. every spine stays a tab-reachable button with its spoken name.
17. **keys (owner).** the app's chords carry `ctrl` (`⌘` on a mac) and are fixed, like every shortcut today.
    - `ctrl+shift+→` / `←`: the next or previous pane in the row, opened if shelved.
    - `ctrl+shift+↓` shelves the current pane. `ctrl+shift+↑` opens it alone. all four are dead while typing or under a menu or dialog.
    - a run of spines is one tab stop (`lib/ui/rovingIndex.ts`). `←/→`, `home`, `end` move in it. `enter` opens. `delete` or `backspace` closes.
18. **verbs.** `shelve · open alone · close` join the header's menu on a desk. each shown pane's header carries a close: visible on the current pane, on hover or focus on the others.
19. **focus.** after open, shelve, open alone or a close of a shown pane, focus is in the current pane. after a close from a spine, focus is on the next spine, else the one before, else the current pane.
20. **motion.** the row re-divides in the frame of the press. a pane that newly shows fades in over 150 ms. nothing slides. reduced motion drops the fade.
21. **doherty.** every arrangement paints the new row and the target's header within 400 ms. a pane shown before is still mounted (`WorkspaceHost.tsx:74-76,345-346`), so its page is there in the same frame.
22. **first paint.** before the width is known, the row draws the stored-open panes as flex shares of their weights and the rest as spines. where stored is shown, which every arrangement leaves, the same panes stand in the same places when the width arrives; a pane with no stored width may shift by the column probe's correction.

## the machine

stored (all on the wire today, none changed): the order, each pane's `visibility`, `primary_width_px` and `secondary`, and `active_primary_pane_id`. in memory: `lastUsed` (pane ids, last used first) and `desk`.

one rule, `settle`, runs in the store's `commit`. it compares the state before with the state a command proposes. with no desk it returns the proposal. it also returns the proposal, the same object, when all of these hold: the same panes, the same `visibility` on each, the same companions out, and a current pane that was shown before. otherwise the command is an arrangement:
1. panes that were stored open but not shown before the command are stored shelved, except the new current pane.
2. stored-open panes are kept in order of last use, current first, while there is room. the rest are stored shelved.

so every path that activates a pane gets rule 4 without knowing it.

| event | proposal | after `settle` |
| --- | --- | --- |
| press in a shown pane | it is current | unchanged: no `visibility` stored, nothing moved |
| open a shelved pane p | p visible and current | shown + p, least recent shelved until room |
| a companion comes out on p | p's `secondary` visible | as above |
| a companion goes in, or a navigation drops it | `secondary` collapsed or null | shown; panes the window hid are stored shelved |
| shelve p | p minimized; current by rule 9 | shown − p |
| open alone p | only p visible | {p} |
| close p | p removed; current by rule 9, else the neighbour made visible | shown − p, or the neighbour |
| move, drag a rule or a companion's handle, navigate | order, widths, visit | unchanged |
| the window changes; the desk is first measured | nothing is committed | nothing; `shown` is recomputed |

a command that lands with no desk (a phone; a desktop before its first measure) stores what it says and shelves nothing. a companion comes out from a control in its own slot, whose press has already made the pane current; one brought out on another pane is ranked by last use like any pane.

**model.** [Desk](models/Desk.tla), tlc 2.19 on the dev host. four panes, a phone, three desk widths, companions, reloads: 63,856 distinct states to depth 12; with `Widths = {0, 6, 8, 10, 13}`, where all four fit, 84,100. five panes passed only on the model before the press and reload cases (603,655 states); on this one the run was stopped as too slow. these hold:

- `Sound`: the current pane is stored open (the server demands it, `python/nexus/schemas/workspace_session.py:122`).
- `ShownFits`: the desk shows the current pane, only stored-open panes, and no more than it has room for, companions counted. one pane shows whatever the room.
- `Committed`: after an arrangement on a desk, stored is shown.
- `TurnMovesNothing`: making a shown pane current stores nothing and changes no pane's place.
- `NothingOpensByItself`: a pane comes onto the desk only when named, when the window changes, after a reload, or to replace the only shown pane at its close.
- `OnlyTheNamedLeaves`: shelve and close take one pane and no other.
- `LeastRecentYields`, `Beside`: a pane or a companion displaces the least recent; the pane you came from stays where there is room for both.
- `RoundTrip`: a window change stores nothing; a reload changes only the order of use.
- `PhoneKeepsTheDesk`: nothing done on a phone clears a flag.

| mutation | fails |
| --- | --- |
| any pane yields, not the least recent | `LeastRecentYields`, 3 states |
| open does not store what the desk shows | `Committed`, 3 states |
| close does not store what the desk shows | `NothingOpensByItself`, 5 states: narrow, close, and a hidden pane returns |
| a companion goes in unstored | `NothingOpensByItself`, 5 states |
| a press in a shown pane arranges | `TurnMovesNothing`, 5 states: narrow, press, and the hidden pane is lost to the wider window |
| the window change stores | `RoundTrip`, 3 states |
| shelve the only shown pane | `Sound`, 2 states |
| a phone evicts like a desk | `PhoneKeepsTheDesk`, 2 states |
| a companion is free | `ShownFits`, 3 states |

- **what it found.** storing on open is a choice: with that mutation and `Committed` dropped, nothing else fails. the owner chose it (rule 10). storing on a press is not a choice: it breaks rule 10's round trip.
- **what it leaves out.** the order and the widths (no rule reads them), so also the narrowing of spines; undo; focus; the palette. a reload may seed any order of use, which covers rule 11's.

## architecture

```
host (shell)      measures the desk, draws the row, forwards hands, moves focus to spines
  │ setDesk, commands
store             owns state, lastUsed, desk; commit = settle, then publish shown and slots
  │ pure calls
desk.ts (core)    need, shown, used, settle, slots, resized — no react, no dom
```

- the core is pure and total. the store is the only writer. the host is the only reader of geometry.
- `shown` and `slots` are derived once, in the store's published value. the host, the palette and the feedback stage read them.
- nothing else may read `visibility` to decide what is on the desk. `targetActivation.ts:106` keeps its stored preference; it picks a pane, it does not draw one.
- order of use has one owner. the palette's own list goes (`useNexusController.ts:242-254`).

## contracts

paths are under `apps/web/src/`.

**`lib/workspace/desk.ts`** (new, pure):

```ts
export const FLOOR_PX = 320;
/** a measured desk. null: a phone, or not yet measured. */
export interface Desk { readonly widthPx: number; readonly spinePx: number; readonly shortPx: number }
/** shown ids, last used first in every case. current, then stored-open panes by lastUsed
 *  while needs + spinePx for every other pane fit widthPx. always includes current.
 *  with no desk: every stored-open pane. */
export function shown(state: WorkspaceState, lastUsed: readonly string[], desk: Desk | null): readonly string[]
/** lastUsed after a commit: the current id, the surviving ids in order, then new ids.
 *  from []: the seed of rule 11. */
export function used(state: WorkspaceState, lastUsed: readonly string[]): readonly string[]
/** the store's one rule (see the machine). returns `proposal` itself when it changes no
 *  visibility, so commit's early return (store.tsx:278) still fires. */
export function settle(before: WorkspaceState, proposal: WorkspaceState, lastUsedBefore: readonly string[], desk: Desk | null): WorkspaceState
/** whole px per shown pane, summing to left = widthPx − spines × spinePx. proportional to
 *  weight (largest remainder), none under its floor (FLOOR_PX, + COMPANION_MIN_WIDTH_PX with a companion out).
 *  one shown pane: min(widthPx, max(FLOOR_PX, left)); under 600 its companion is a sheet. */
export function slots(state: WorkspaceState, shown: readonly string[], desk: Desk, columnPx: number): ReadonlyMap<string, number>
export interface Drawn { readonly primaryPx: number; readonly companionPx: number | null }
export type Resize =
  | { readonly kind: "Rule"; readonly leftId: string; readonly rightId: string; readonly leftPx: number }
  | { readonly kind: "Companion"; readonly paneId: string; readonly companionPx: number };
/** what every shown pane draws after one drag, in whole px. every slot is as it is now, but
 *  for a Rule: left's is leftPx and right's takes the difference, both clamped to their floors.
 *  companionPx is null when none is out or the slot is under 600 (a sheet keeps its stored
 *  width), else min(stored, slot − FLOOR_PX); for a Companion
 *  drag, the pane's is the given width clamped to [COMPANION_MIN_WIDTH_PX, slot − FLOOR_PX].
 *  primaryPx is the slot less companionPx. */
export function resized(now: ReadonlyMap<string, number>, state: WorkspaceState, change: Resize): ReadonlyMap<string, Drawn>
```

storing `Drawn` for every shown pane makes the weights equal the pixels, so the next layout moves nothing. a lone companion patch would change its pane's weight and re-divide the desk.

`lib/workspace/paneSizing.ts` is deleted with `primaryWidth` and `estimatePrimaryWidthPx` (main's #1239 removed the profile they read). the host computes the short measure in one line from the store's `columnWidthPx`.

`lib/workspace/model.ts`: `moveTo` keeps `primary_width_px` on every move. a width is now the pane's share of the desk, not a fit to a resource. the companion still survives only within one resource.

**`lib/workspace/store.tsx`:**
- `Data` gains `desk: Desk | null`, `lastUsed`, and the derived `shown` and `slots` (`slots` is empty with no desk), recomputed on a commit and on `setDesk`. `columnWidthPx` is the width the store was created with and never changes: `setColumnWidth` is deleted. `lastUsed` starts as `used(state, [])`.
- `commit` calls `settle`, then `used`.
- commands:

  | command | replaces | result |
  | --- | --- | --- |
  | `setDesk(desk \| null)` | – | publishes only when a field changed; stores nothing |
  | `shelvePane(paneId)` | `minimizePane` | `"Shelved" \| "OnlyShownPane" \| "NotShown"`; with no desk no pane is shown, so `"NotShown"` |
  | `openPaneAlone(paneId)` | `maximizePane`, `restoreCanvas` | `WorkspaceSelection \| null`; null with no desk |
  | `resizePanes(change: Resize)` | `resizePrimaryPane` | one commit of `resized(…)`: `primary_width_px` and the companion's `width_px` for every shown pane; nothing with no desk |
  | `activateAdjacentPane` | itself | walks every pane, not the visible ones |
- `updateSecondaryPane` with a `width_px`, on a desk and a shown pane, stores `resized(…, { kind: "Companion" … })` with the rest of its patch. `Companion.tsx` calls it as today.
- `shelvePane`, `openPaneAlone` and `closePane` of a shown pane set `pendingPaneFocus` to the current pane, as `activatePane` does (`:429`). the host's existing claim moves focus.
- `withoutPane` takes the shown ids and picks the successor by rule 9.
- `desktopMaximized` is deleted.

**`components/workspace/WorkspaceHost.tsx`:**
- **measure.** one `useLayoutEffect` reads the row's width and calls `setDesk({ widthPx, spinePx, shortPx })`, widths rounded, where `shortPx` is `max(FLOOR_PX, ceil((columnWidthPx − 64) × 45 / 65) + 64)`; `spinePx` is the computed `--pane-spine-width`. a `ResizeObserver` repeats it, at most once a frame. it sets a desk only when `getBrowserViewportKind()`, read in the effect, says desktop; else `setDesk(null)`. the hook's value is "desktop" on every device until hydration ends (`lib/renderEnvironment/provider.tsx:57-61`), and the installed app's deep link commits in that window (`store.tsx:829-831,897`).
- **row.** `WorkspacePaneCanvas` stays (it restores scroll offsets across keyed moves) and loses `maximized` and `onWheel`. each pane keeps one keyed wrap, in order. the wrap holds a `PaneSpine` if the pane is shelved, and always the slot: the element around `PaneShell`, `hidden` and `inert` when shelved.
- **slot width.** `width: slots.get(id)`. before the desk is measured: `flex: <weight> 1 0`, `min-width: FLOOR_PX`, and `slotPx` null.
- **presented.** `isPresented` is `shown.includes(id)`; on a phone, and until the viewport is hydrated, the current pane. it replaces the canvas's in-view set (`:376,386`) and the old `isVisible`: a pane's body has one such fact, not two.
- **activation.** today's `onPointerDown` and `onFocusCapture` (`:347-356`) go on the slot, never on the wrap or the spine. on the wrap, focusing a spine would open it.
- **rules.** a `ResizeHandle` on the trailing edge of each shown pane that has a shown pane to its right, spines between or not. `onResize(px)` calls `resizePanes({ kind: "Rule", leftId, rightId, leftPx: px })`.
- **drag.** the strip's `DndContext`, sensors and `DragOverlay` move here; `SortableContext` does not. the wrap is a `useDraggable` node that takes its listeners and never its attributes (they would make the wrap a second tab stop). the listeners run only from `[data-spine]` or the empty part of `[data-pane-header]` (the test at `usePaneCanvas.ts:350-351`). the insertion index is the count of other wraps whose midpoint is left of the pointer. siblings take no transform. the drop calls `movePane`.
- **spine focus.** the host owns the roving run. its close handler notes the next spine (else the one before) and focuses it after the commit; with no spine left, it leaves `pendingPaneFocus` to do its work.
- **stage.** `inView: shown` (the current pane on a phone), `single: phone or one shown`.
- gone: the strip, `usePaneCanvas`, brushing, edge fades, the scroll-into-view effect.

**`components/workspace/PaneSpine.tsx`** (new) and its css:

```ts
interface PaneSpineProps {
  readonly paneId: string; readonly name: string; readonly spokenName: string;
  readonly glyph: ReactNode; readonly tabStop: boolean;
  readonly onOpen: (event: React.MouseEvent | React.KeyboardEvent) => void;
  readonly onClose: () => void;
}
```

two buttons: the stand (opens; `data-spine-stand`, `aria-keyshortcuts="Delete"`) and the close (`tabIndex={-1}`). `flex: 0 1 var(--pane-spine-width)`, `min-width: 0`; one container query at 20 px drops the name and the glyph.

**`components/workspace/PaneShell.tsx`:**
- props lose `isMaximized`, `availableWidthPx`, `columnWidthPx`, `onChromeMouseDown`; gain `slotPx: number | null` (null on a phone and before the desk is measured).
- today's maximized branch becomes the only desktop branch: the primary is `1fr`; the companion is a column when `slotPx` is null or at least `FLOOR_PX + COMPANION_MIN_WIDTH_PX`, else a sheet; its max is `slotPx − FLOOR_PX`, between 280 and 720.
- the resize handle block and its css go. off a phone the close joins `paneActions` and the three verbs join `menuActions`.

**`components/workspace/{ResizeHandle,Companion}.tsx`:** `ResizeHandle` gains `edge: "leading" | "trailing"`; on a leading edge a drag toward the start widens. the companion's handle moves from its trailing edge (`Companion.module.css:8`, `Companion.tsx:598-604`) to its leading edge, where it no longer shares an edge with the rule.
- the ribbon is css on `[data-active]` under a row attribute that says two or more are shown.

**`lib/shortcuts.ts`:** `pane-shelve` (`ArrowDown`, shift) and `pane-alone` (`ArrowUp`, shift) join `pane-next` and `pane-previous`. the host holds the one listener over the four, inline: it has one caller, so `adjacentPaneKeybindings.ts` goes. it says the refusal on `"OnlyShownPane"` and does nothing on `"NotShown"` or null. `formatShortcut` learns `↑` and `↓`. `PANE_STRIP_DESCRIPTION` and `PANE_STRIP_SHORTCUTS` go; `SPINE_SHORTCUTS` lists the focused-spine keys for settings.

**palette.** `lib/nexus/model.ts`: `NexusPane.visibility` becomes `shelved: boolean`: there is a desk and the pane is not in `shown`. with no desk nothing is shelved, so a phone's palette gives no pane a state word. `lib/nexus/rows.ts`: the state word is `shelved`. `useNexusController.ts` reads `lastUsed` and deletes `mru`.

**dead with the canvas, deleted:** the pdf's published width (`PdfState.widthPx` and its measurement); `Icon.Maximize`, `Icon.Restore`; `route.width`, `STANDARD_WIDTH`, `READER_WIDTH` (`lib/panes/paneRouteModel.ts:132-146,207,234`); `intrinsicWidthPx` (`lib/panes/paneChrome.tsx:146`) and its two publishers (`media/[id]/chrome.tsx:115`, `x/captures/[id]/CapturePaneBody.tsx:287`).

## content

a lexicographer owns the final words; every act keeps one row. casing follows the surface it joins.

| where | words |
| --- | --- |
| header menu | `Shelve` · `Open alone` · `Close`, cased like `Refresh` and `Share…` beside them |
| blocked reason, feedback line | `the desk keeps one pane open.` |
| spine, spoken | `{name}, shelved`; with a twin: `{name}, {detail}, pane {i} of {n}, shelved` |
| spine close, header close, spoken | `Close {name}` |
| rule, spoken | `Resize {left} and {right}` |
| run of spines, spoken | `Shelved panes` |
| settings | `Shelve pane`: "Shelves the current pane, except while typing or using a menu or dialog." `Open pane alone`: "Shelves every other pane, except while…" `Next pane`: "Moves to the next pane and opens it if shelved, except while…" |
| palette state | `shelved` |

a spine designer fixes what good looks like before green, as one table: three rooms × {one shown, two, three with spines between, a companion out, thirty spines} × {1280, 1680}, plus forced colours, reduced motion and a coarse pointer. good: every name legible at rest in its room; no spine brighter than the page; the ribbon is the only accent on the desk at rest.

## files

one pr, hard cut, three owners with no file in common. k's contracts above are fixed first so s and p build against them.

| owner | changes | deletes |
| --- | --- | --- |
| **k** core | new `lib/workspace/desk.ts`; `lib/workspace/{store.tsx,model.ts}`; `lib/shortcuts.ts`; `lib/panes/{paneRouteModel.ts,paneChrome.tsx}` | `lib/workspace/paneControls.ts`; `lib/workspace/adjacentPaneKeybindings.ts`; `lib/workspace/paneSizing.ts`; `primaryWidth`; `desktopMaximized`, `maximizePane`, `restoreCanvas`, `minimizePane`, `resizePrimaryPane`; the strip constants; route widths |
| **s** shell | `components/workspace/{WorkspaceHost.tsx,WorkspaceHost.module.css,WorkspacePaneCanvas.tsx,PaneShell.tsx,PaneShell.module.css,ResizeHandle.tsx,ResizeHandle.module.css,Companion.tsx,Companion.module.css}`; new `PaneSpine.{tsx,module.css}`; `components/ui/SurfaceHeader.tsx` (drops `onMouseDown`); `components/feedback/stage.ts` (a comment); `app/globals.css` (`--pane-spine-width` replaces `--pane-strip-height`); the two `intrinsicWidthPx` publishers | `components/workspace/WorkspacePaneStrip.{tsx,module.css}`; `components/workspace/usePaneCanvas.ts` |
| **p** palette, settings | `lib/nexus/{model,rows}.ts`; `components/nexus/useNexusController.ts`; `app/(authenticated)/settings/keybindings/KeybindingsPaneBody.tsx` | the palette's `mru` |

986 lines go as whole files. in all, an estimate: −1,300, +550.

## acceptance

lab chromium, by role and name. fixture: seven panes, the first and third stored open, the rest stored shelved, the nav out, unless a row says otherwise. a **red** row fails on the base; a **guard** passes on the base and must still pass. every row passes twice in a row on the target.

| # | base | journey | asserts |
| --- | --- | --- | --- |
| 1 | red | 1440 × 900 | the row's scroll width equals its width. each name is on screen once. no toolbar named "Workspace panes". |
| 2 | red | press a spine | at the next frame the row has re-divided, the least recent pane is a spine in its old place, and the pane you came from is shown. |
| 3 | red | shelve, open alone, close | after each, shown is what it was, less or plus the pane named. the only shown pane refuses shelve with its line. |
| 4 | guard | after the first save settles: 1440 → 1040 → 1440 | the same panes are shown at the end. no workspace save was sent. |
| 5 | guard | at 1040 press in the shown pane, then 1440 | both stored-open panes are shown. |
| 6 | red | 1920 with three stored open; 1440; close the shown pane that is not current; 1920 | the pane the narrowing hid is a spine. |
| 7 | guard | 1920; 390 × 844; open a third from the palette; 1920 | all three are shown. |
| 8 | red | bring a companion out at 1440 | the other pane is a spine. the companion is a column. sending it back in opens nothing. |
| 9 | red | keys only | `ctrl+shift+→` walks all seven. `ctrl+shift+↓` and `↑` act. tab reaches the run of spines once and opens nothing; arrows open nothing; `enter` and `delete` act. focus lands by rule 19. |
| 10 | red | drag a spine to the front; drag a header; drag a rule 900 px; press the close on a spine | only the order changes. the rule stops at the floors and no third pane moves. the close opens nothing first. |
| 11 | guard | follow a link in one of two shown panes | the other pane's width is the same. |
| 12 | guard | at 1920 open a second pane beside a book mid-chapter | the book's first visible line is the same line after the re-wrap. |
| 13 | guard | a pdf beside another pane at 1440 | the page is reachable whole inside its slot, with no sideways scroll of the row. |
| 14 | guard, red | reload at 1440; reload with three stored open | the row at first paint has the same panes in the same places as after it. the current pane and its nearest neighbour are shown and the third is a spine. |
| 15 | red | thirty panes at 1040 | one pane shows at 320 px or more. every spine is reachable and spoken. |
| 16 | red | palette | a shelved pane says `shelved`. |
| 17 | red | with a companion out, drag its handle 100 px toward the page | the companion is 100 px wider, the page 100 narrower, and no other pane moves. |
| 18 | red | 390 × 844, cold load, three stored open; the palette | no pane says it is shelved or minimized (the base says `minimized` of the four stored shelved). `ctrl+shift+↓` shelves nothing. |

also: the slowest press-to-row in journeys 2 and 8 is recorded and under 400 ms. `./scripts/test` passes. tlc repeats the model.

a review of the cases found six rows sound, eleven weak and one wrong: an assertion true before its act, a wait that hid the frame it claimed, a width never measured. all were strengthened before the last runs, and three rows were added:

| # | base | journey | asserts |
| --- | --- | --- | --- |
| 19 | – | focus a pane's search field; all four chords | the title, the shown panes and the spines do not change. the field keeps focus. |
| 20 | – | 390 × 844; the header and its menu | no `Shelve`, no `Open alone`, no desk close. |
| 21 | – | one library open twice, both shelved | each spine's spoken name carries its detail and `pane i of n`. |
| 22 | – | a book beside another pane; step its size up twice and down once | the text changes size. no pane's width changes, to the pixel. the same panes show and the same spines stand. |

## proof and delivery

the lab runs in a second checkout at the revision under test, with its own synthetic account, and nobody edits that checkout during a run (`./scripts/lab --help`). the macbook mandate and `rehearse-worktree` are retired (dev-server `d060b87`, nexus #1216).

0. **rebaseline.** re-read the owned files at the base and the lines cited here. reproduce [pane-resize-clamped-anchor](issues/pane-resize-clamped-anchor.md). read the forced-colours current mark (`PaneShell.module.css:322`) before drawing the ribbon.
1. **red.** write the eighteen journeys in `apps/web/.nexus-lab/cases/desk-*.ts` and a throwaway `bun test` table for `desk.ts` (each model property as a row; `slots` and `resized` at their floors and in whole pixels). record each red row failing and each guard passing on the base.
2. **green.** k, then s and p against k's contracts.
3. **refactor.** apply the house rules. report the line budget. get an independent adversarial review of the diff.
4. **finish.** delete the lab cases and the table test. update the records. the model and this doc remain.

**as built.** red: nineteen cases on the base `86298d372`; eleven red at their first target-only assertion, seven guards passing, and 18 failing as a guard because the base's phone palette said `minimized` (it is a red row). green: the core, shell and palette were written without sight of the cases and passed them with one product change, 18's. the final commit `bee22e150` passed all twenty-two cases in two full runs, the fifth and seventh of seven, so not twice in a row as the bar above asks: four runs each lost one or two cases, different ones each time, in the fixture's page load, to `net::ERR_NETWORK_CHANGED` from other labs' docker networks on the shared host, and one run never logged in for the same cause. no run failed an assertion about the desk. before the last one-line change the tree passed twice in a row. press to first frame, seven samples each: a spine 64 to 163 ms and once 312 ms while the model checker ran beside it; a companion 40 to 109 ms. the model was re-run on the final tree: 63,856 states, no error. `./scripts/test` passes on it, with both packages built and the css token and icon checks. 

**after main moved.** main's #1239 touched eight of the desk's files and four conflicted. the merge kept both: the desk's deletions, the reader's steps, and #1239's contract by the rule under [the reader's size](#decisions-and-their-costs). journey 11's link and journey 16's window were adapted to main's app, and journey 22 added. the merged tree passed all twenty-three cases twice in a row, and the final commit `832bd3807`, one line later, twice in a row again; over those runs a spine's press drew in 52 to 123 ms and a companion's in 49 to 117 ms. a reviewer feared the `hydrated` gate now blanked shown panes for a frame at load; measured over fourteen frames it does not, and a phone never holds more than one pane's body, so the gate stays. main then moved once more: #1241 touches no file the desk changed, and merged clean at `109fe0f90`. on that tree `./scripts/test` passes and the twenty-three cases passed twice in a row again, a spine's press in 83 and 117 ms and a companion's in 159 and 104. line budget against main: +1,130 −1,703 in `apps/web/src`, 47 files. the cases and the table test are deleted.  step 0's reproduction of [pane-resize-clamped-anchor](issues/pane-resize-clamped-anchor.md) was not done: it needs firefox and a library of two hundred entries, and the lab is chromium; journey 12 guards the reader's first line instead. evidence is in `~/.local/state/nexus/desk/` on the build host, outside the repo.

## decisions and their costs

- **delete the strip; do not restyle it.** cost: a shelved pane's name reads sideways, slower than a line. ten spines take 280 px.
- **no sideways scroll (owner).** cost: a laptop shows two panes. today it holds any number and shows the same two or three, cut.
- **widths are shares (owner).** fixed widths could not hold two readers on a 1440 laptop: 626 + 437 + 140 > 1200. cost: an arrangement re-divides the desk and a page narrower than its column re-wraps. the reader's place must hold; [pane-resize-clamped-anchor](issues/pane-resize-clamped-anchor.md) is open and more exposed.
- **the least recent yields (owner).** cost: position does not tell you who yields.
- **a companion counts (owner).** cost: on a laptop, bringing a companion out beside a second pane shelves that pane, and sending it back does not return it. going back to a visit that had a companion can do the same; it is not brought back collapsed, which would be a second rule **(owner)**.
- **stored is shown (owner).** cost: plug in a monitor and the displaced pane stays a spine.
- **a press is not an arrangement.** else the first click on a narrowed window would make its shelving permanent. cost: `settle` has a condition, not a bare "current changed".
- **open alone has no restore (owner).** cost: back to three panes is two presses. no double press on a header opens alone: too easy to do by accident with no way back.
- **undo stays in the palette (owner).** cost: a mis-close costs three steps.
- **arrow keys, fixed (owner).** the question first offered `shift+↓/↑`, rebindable. both were this plan's errors: the app's chords carry `ctrl` or `⌘` (`lib/shortcuts.ts:203`) and its settings say "Shortcuts are fixed." cost: none can be rebound; with a selection in a page, `ctrl+shift+↑/↓` no longer extend it.
- **the keys walk every pane.** cost: walking past spines opens each, and each opening can shelve another.
- **the wire keeps `minimized` (owner).** cost: two words for one state.
- **spines are quiet (owner).**
- **one pr (owner).** the strip and the spines cannot both be on main, and the palette's word and the settings page must change with them. a core landed first would have no caller. cost: the pr is not small.
- **one handle per boundary, and every width drag stores what every shown pane draws.** so a handle follows the pointer and nothing jumps after. the companion's handle moves to its leading edge: on its trailing edge it would share the rule's, and its drag would re-divide the desk. cost: a companion squeezed by its slot keeps the squeezed width; the companion's handle changes sides.
- **a pane keeps its width when it navigates.** today a new resource resets it (`model.ts:75`); on a shared desk that would re-wrap every pane at a link.
- **rails come out of the 320.** the store does not know a rail's width. cost: at its floor, a reader's text has 288 px.
- **find results are not counted.** they are the pane's own chrome (`Companion.tsx:180-194`), unseen by the store. cost: in a slot under 600 px they cover the page as a sheet.
- **route maximum and intrinsic widths go.** a slot is given, as in today's maximized pane. a pdf already fits itself to its pane (`PdfSurface.tsx:127,259`, by the reviewer's reading; journey 13 checks it).
- **who is current next is by last use, not by position.** today it is the next visible pane (`store.tsx:168-169,671`). cost: a change of habit.
- **first paint is css shares of what is stored.** cost: a state stored on a monitor and loaded on a laptop overflows the row, clipped, until the width arrives.
- **a spine has two acts and no menu.** open alone is one step further: open, then the key or the header's menu. a hold on a spine is free for the drag.
- **no desk, no desk verbs.** a phone, and a desktop before its first measure, refuse shelve and open alone and derive nothing. the host asks the browser for its width class in the effect, because the hook says "desktop" on every device until hydration ends.
- **too many spines narrow; they do not scroll or stack.** cost: past about thirty on a laptop a spine is a sliver with a tooltip. seen in the lab: thirty panes in an 800 px desk are twenty-nine blank slivers of 16 px, named only by hover, focus or the palette; in a 1,680 px desk all thirty keep their names. the one shown pane, at its 320 px floor, truncates its own title.
- **the reader's size: the desk reads the column once.** main's #1239 landed during the build with the contract "an open pane keeps its width through a step change". on the desk a step could move panes two ways: through the weight of a pane never sized, and through the short measure, which decides how many panes show. so the store keeps the column width it was created with, and both read that. a step moves nothing; a reload takes the new measure. main's own device for this, a per-pane default width frozen at opening, went with the canvas. cost: after a step up, a pane at its need holds fewer than 45 characters until a reload (from the smallest face to the largest, about 29). a window that crosses the phone's width, or a tablet turned, keeps the measure of the class it opened in, about 13% short on the desk.
- **the ribbon overlaps the back button's box by 12 px.** the header's gutter is narrower than a mark large enough to read as the current pane's. presses pass through it and the chevron stays clear. cost: the button's hover fill shows behind the ribbon's foot.
- **no reorder key on the desk.** the palette's list keeps it.
- **tests are deleted at finish.** the model is the durable proof of the rules. cost: nothing in the repo re-checks the shell.
- **illegal states stay representable on the wire** (no stored-open pane, a shelved current pane). the server refuses them and `settle` cannot produce them. a wire change would make them unrepresentable; it is not worth a migration.

## considered and rejected

a quieter strip (still a second drawing). sliding panes that stack at the edges, as in matuschak's notes: the spine comes from there, the sideways scroll does not. an overview mode. a list in the rail. one merged header with chips. an unlabelled ruler. a strip that hides itself. the palette only. squeezing a pane shut with its rule. a companion that turns into a covering sheet when a pane opens beside it. building key rebinding for two chords.

## non-goals

rows and grids. groups. torn-off windows. pinned panes. saved arrangements. a preview on hovering a spine. sliding. an undo slip. a reset on double-pressing a rule. stored recency. a wire rename. rebinding.

## records

- closed by the cut: [pane-current-state-has-two-names](issues/pane-current-state-has-two-names.md); [pane-canvas-reads-geometry-twice](issues/pane-canvas-reads-geometry-twice.md).
- touched: [release-pane-controls](issues/release-pane-controls.md) loses its strip clause. [release-lit-rule](issues/release-lit-rule.md): the rule is no longer lit by brushing.
- touched: [outline-reference-zoom-pane-position](issues/outline-reference-zoom-pane-position.md) (two of its three suspects are deleted; not re-observed), [key-chords-spelled-three-ways](issues/key-chords-spelled-three-ways.md), `docs/seat.md`.
- opened: [desk-unobserved-inputs](issues/desk-unobserved-inputs.md): touch, a screen reader's speech, forced colours, reduced motion, the solar room, the fade, firefox and webkit, the frame cost with heavy panes. [downloads-unavailable-notice-has-no-inset](issues/downloads-unavailable-notice-has-no-inset.md), older than the desk, seen beside a spine.
- observed in the lab, so no longer open: real pane bodies, a book re-wrapping beside a new pane, a pdf in a narrow slot.

## review

two adversarial reviewers (opus), each fresh, read the plan against the code at the base and re-ran the model. both held it. the first confirmed that `settle` in `commit` is safe for `admit`, the return memento, autosave and `pendingPaneFocus`, and that the repo keeps no tests.

**first pass.**

| finding | disposition |
| --- | --- |
| **blocker.** the wrap's activation handlers would open a spine on focus, on drag start and before its own close | handlers on the slot; rule 16, journeys 9 and 10 |
| many spines had no geometry; the one slot could go negative | rule 16 "too many", `slots`, journey 15 |
| a press or a navigation counted as an arrangement, against rule 10 | the `settle` condition; `TurnMovesNothing` and two mutations; journey 5 |
| the chords were misstated and nothing is rebindable | rule 17; decision "arrow keys" |
| nobody owned focus after shelve, close, open alone | rule 19; store and host contracts |
| first paint drew one pane, then re-divided | rule 22; journey 14 |
| `trade` could count a companion twice; a link re-divided the row | `Drawn`; `moveTo` keeps the width; journey 11 |
| two owners of the order of use | the palette's `mru` goes |
| journeys 4, 6, 7 could not pass as written; find results; the double press; the drag strategy; five citations | all taken |
| name the proof host: macbook | taken, then undone: the mandate had been retired |
| drop the one-pane waiver from `ShownFits` | not taken: the current pane must show whatever the room. the narrowing is geometry the model leaves out |

**second pass**, on the revision. no blocker. it walked every caller of `commit` and found `settle` right on each; found the focus contract sound, the keys free of clashes, the deletions complete and no file shared by two owners; and found the model true to the prose.

| finding | disposition |
| --- | --- |
| the installed app at 390 px measured a desk during hydration and would shelve panes on a deep link | the host reads the width class in the effect; journey 18 |
| the companion's handle and the rule shared an edge, and a companion drag re-divided the desk | rule 14; `Resize`, `resized`; the handle changes sides; journey 17 |
| nothing forbade shelve or open alone with no desk | both refuse with no desk; rule 12 |
| four journeys could not fail on the base | red and guard rows; a stated fixture |
| nothing drove `isPresented` once the canvas's in-view set went | host contract, "presented" |
| rule 10 against the machine on navigation; `shown`'s order with no desk; `settle` returning the same object; whole pixels; hold against the touch drag; dnd attributes on the wrap; a companion out on a pane not current; the column probe; "stores nothing" | all taken |
| cut the spine's menu and the second narrowing threshold | taken |
| cut the header drag and the designer's table | not taken: a shown pane must move by hand, and the table is the owner's instruction |

the text after the second pass has had no independent read.

**the build**, 2026-12-10. each step was reviewed by fresh opus reviewers, one lens each, and every finding went to a skeptic told to refute it.

| step | result |
| --- | --- |
| core and store | no blocker, no major. one reviewer rebuilt `ShownAt` and `Settle` from the model and compared them with `desk.ts` on every state of one to five panes, 33.9 million checks: equal. six minors fixed: a dead export (`need`, now only a word), rounding that belonged to the host, a redundant guard, two vacuous rows in the throwaway table, and the sheet case missing from this plan's `resized`. |
| shell and palette | no blocker, no major. eighteen minors fixed, three refuted. the ones a hand would feel: a spine's close ignored the mac's delete key; a header close was invisible but live on a touch-only desk; pane bodies were admitted before the desk was measured. the rest were leftovers of the cut. |
| the cases | six rows sound, eleven weak, one wrong; all strengthened and three added (above). the green worker's edits to the cases weakened nothing. |
| the look, from eleven lab stills | six defects fixed: a foot line under every spine that made the run a toolbar, a ribbon too small to be the mark, a hovered spine equal to its divider, no divider before the desk's verbs, a ghost fainter than a hovered spine, a close shown after a mouse press. one refused: the view tabs' brass underline is also an accent at rest, and changing it is app-wide. |
| refactor | seventeen cuts proposed, each checked by a second reader; fifteen applied, two refused by the worker because they changed timing or a portal's focus. the desk's key hook was inlined into the host and `"NoDesk"` merged into `"NotShown"`. a load-time blink was found by reading and fixed: the fade ran on mount, so every server-painted pane dropped to nothing at hydration. |
| the refactor commit | two readers compared it with its parent, one by 300,000 random states through the old and new `slots` and `resized`: no disagreement. one minor fixed: a widened phone no longer faded in its new panes. |
| the merge with main | two readers compared it with both parents. nothing lost, nothing brought back. three minors: the short measure scaled the column's padding and held 43 characters, fixed; the plan's lines on the measure were stale, corrected; a feared blank frame at load, measured and refuted. the two costs of reading the column once are under decisions. |

## owner answers

2026-12-09, all as recommended:
1. the desk stops scrolling sideways.
2. when room is short, the least recently used shown pane yields.
3. widths are shares.
4. maximize becomes `open alone`, with no restore.
5. spines are quiet.
6. the wire keeps `minimized`.

2026-12-10:
7. a companion counts toward the room; the least recent pane yields to it.
8. a pane displaced on a narrow desk stays shelved on a wider one.
9. undo of a close stays in the palette. no undo line.
10. the arrow cluster: down shelves, up opens alone. asked as `shift+↓/↑`, rebindable; both details were wrong (see decisions).

2026-12-10, after the review, all as recommended:
11. the chords are `ctrl/⌘+shift+↓/↑`, fixed. no rebinding.
12. a companion restored by going back makes the least recent pane yield, like any other.
13. one pr, three file-disjoint owners.
