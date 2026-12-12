# the position: who moves the reader

baseline `2320c0ce0`. part two of [the reader](reader.md). basis: [frontend audit](reader-research/frontend-architecture.md), [issues audit](reader-research/issues.md). owner answers 12, 16, 19 to 22, 32, 33 and 34 in the index. revised twice after adversarial review on 2026-12-09; what the reviews cut and corrected is in the costs. answer 34 cut the capture rows on 2026-12-10. web and the installed webview; the public reader in one line. no wire, no server, no format revision, no new store.

**the grammar.** one owner moves the reader. a link moves it once. a press activates a link; a reload does not. an interrupted restore is an excursion from the place it sought.

## what is wrong

five things move the reader and none knows of the others: the runtime's restore, an arrival's `inspect`, `restoreView` on a visit change, the progress port's reconcile after a player command or a downloaded-position sync, and the handoff's `go there`. three more write its scroll from outside: the phone's selection dock, a capture's footer marker, and the pane canvas after a reorder. a link reaches the reader after the saved place has been restored, so the reader moves twice. every boot offers every pane's address target again (`store.tsx:218-225`), so every reload follows the link again. input stops only a claim that is pending; a reflow or a reconcile that comes later still moves a reader the user has moved. a phone pane that returns after another device has read on restores its own older place and, at the next scroll, [saves it over the newer one](issues/pane-return-overwrites-a-newer-place.md). the two pane bodies repeat about 110 lines of ports and arrival; the x posts cut deletes the capture's.

## capability and content

| feature | designer | contract |
| --- | --- | --- |
| **arrival** | interaction | pressing a link moves the reader once, to the passage, with the saved place kept as the way back. when the link resolves before the document is ready, no other place is painted first. a link still resolving when the user moves the reader is dropped: its passage is painted where it lies. |
| **reload** | interaction | reloading, or reopening the app, opens the reader at the saved place. a link in the address is painted where it lies and is not followed. |
| **pane switch** | interaction | on a phone, leaving a pane and coming back returns the reader to the same place, to the pixel, in the same mode, with the same way back and the same painted passage. if another device has read on meanwhile, a reading pane opens at the newer place, and a pane on an excursion returns to it with the newer place held. |
| **first scroll** | interaction | a scroll before the restore lands is kept. the place the restore sought becomes the way back, under the existing return control. the restore lands when the positioner answers that it landed, not when it first writes. |
| **elsewhere** | interaction | unchanged: a newer place from another device is followed while this reader is hidden and reading with nothing unsaved; otherwise it is held, with `go there` and `stay here`, in reading and on an excursion alike. |

no new copy.

## rules

1. **one commander.** only the owner commands the reader port, and only the surface's positioner carries a command out; one command may take several writes. the user is the other mover. everything else that moved the port becomes a command: the dock lifting a selection into view, a page turn, a cursor step. a movement nobody commanded (a focus, the browser's own find, scroll anchoring, a capture's footer marker until it is deleted) is observed, not commanded. the pane canvas leaves a reader port alone after a reorder; the owner re-applies its place.
2. **claims are offered.** the workspace offers links, the entry's memento offers the visit, the progress port offers the saved place and a place from elsewhere. `inspect` is the user's jump: contents, a typed find or a step through its hits, a map tick, a footnote, home and end, a link inside the text. nothing automatic calls it. a find that reveals again because the source changed paints and does not move.
3. **precedence,** highest first. acts: input; a jump, return, adopt or a ruling on a held place; a fresh link. automatic: the entry's visit; the saved place; the start.
4. **automatic claims stop at the first movement.** after input, nothing automatic moves the reader while it is shown. input is intent, and the movement it starts is input: a wheel against a clamped end counts, and so do a fling's momentum and a scroll the browser delivers late from that gesture. a gesture begun before the text is painted is not input: nothing moved, and the claim lands as if it had not happened.
5. **an activation is a value.** it is minted at an ingress, names one pane entry, and is consumed once. the ingresses are three: a press or an open inside the app; the shell's `nexus:navigate`, one per intent; and boot, for the one pane the incoming address was merged into, unless this history entry has already followed that address. the owner leaves that mark in the entry's `history.state` when the link is spent. a fork and a step through pane history deliver a visit, never an activation. every other restored pane gets none.
6. **a link is spent** when it lands, when it cannot be resolved or found, when a later activation replaces it, or when the user moves the reader before it lands. a spent link is painted where it lies.
7. **a link still resolving does not hold the reader.** if it has not resolved when the document is ready to place, the reader opens at the next claim.
8. **an excursion's movement writes no saved place** and reports no reading position. the saved place is written only while reading (on movement, on adopt, on hide) and by a ruling.
9. **a held place blocks saving** until the reader rules on it. the progress port owns revisions and rulings and decides follow or hold when a place arrives, as now.
10. **a visit is as old as the saved place it saw.** it records that revision. at bind, a newer one is a place from elsewhere: a reading visit yields to it; an exploring visit is restored and the place is held.
11. **layout preserves, it does not claim.** a resize, a zoom, a step change, a late image, a face arriving, an occlusion change or a pane reorder re-applies the current logical place: while a claim settles, its target; after it lands, still its target while the port stands where the positioner left it, so a landing clamped short of its target, or a landing at an edge (the start, the end), is still owed it; once the port is anywhere else, whoever moved it (input, a focus, scroll anchoring), the place the port last stood at. once the claim has landed, a layout change never puts back a place the port has since left.
12. **hidden means hidden.** `visibilitychange` and `pagehide` are away; `blur` is not. hidden lasts until the read that showing starts has answered, as now.
13. **the positioner answers every command:** landed, with the placement it measured; refused, the target is not in this text; or superseded. landed means the frame in which the positioner answers paints the target on the reading line, not only that its box reports there.
14. **400 ms** from open, reload, pane switch or a resolved link press to the settled place, usable. bind needs the document and the first read of the saved place, asked for together. a slow read is a slow open, never an open somewhere else first.
15. **a pdf's current page** is the last page reaching past the reading line whose top is at or above the line or within 2 css px below it. the reader accepts a page-top landing within that tolerance and reads the page as arrived. when no top qualifies, the current page is the first page reaching past the line.

## the owner

states: `unbound`, `settling(claim, from)`, `reading`, `exploring(origin)`. `from` is where a bound reader stood when the claim arrived, or nothing. a page turn, a cursor step that leaves the port and a reveal are input the owner carries out: one command, then every consequence of input.

| state | event | next | writes |
| --- | --- | --- | --- |
| unbound | bind | settling(a fresh resolved link, else the visit, else the saved place, else start) | — |
| settling(link) | landed | exploring. origin: the excursion's own if it stood in one, else the saved place, else none | place, visit; the link is spent |
| settling(visit) | landed | the visit's mode and origin | place, visit |
| settling(saved or start) | landed | reading | place, visit |
| settling(c) | input | exploring, or reading when there is no origin. origin by claim: a link, as if it had landed; a reading visit, its place; an exploring visit, its origin; the saved place, itself; start, none | place, visit; the saved place only if reading; a link is spent |
| settling(link) | refused, or replaced by a press not yet resolved | where it stood, in place; if it stood nowhere, settling(the next claim) | the link is spent; on refusal the existing notice |
| settling(visit or saved) | refused | settling(the next claim) | the visit is dropped; the existing notice |
| reading | input | reading | place, saved place, visit; a link still resolving is spent |
| exploring | input | exploring | place, visit; a link still resolving is spent |
| reading, exploring | jump | exploring(origin kept, else the current placement) | place, visit; a link still resolving is spent |
| exploring(o) | return | reading at o | place, visit; a link still resolving is spent |
| exploring | adopt (`continue`, `read from here`, a talk's `read from` a point) | reading | saved place := the place or the point; visit |
| any | an activation | unchanged; it replaces any link before it and begins to resolve | — |
| bound | a fresh link resolves | settling(link) from where it stood | — |
| any | a fresh link fails | unchanged | the link is spent; the existing notice |
| reading, hidden | elsewhere(p) | reading at p | place, saved place, visit |
| otherwise | elsewhere(p) | unchanged; p is held, in place of any held before | — |
| reading or exploring, p held | `go there` | reading at p | place, visit; the port adopts p's revision; a link still resolving is spent |
| reading, p held | `stay here` | reading | saved place := place |
| exploring(o), p held | `stay here` | exploring(o) | saved place := o, or the place when there is no o |
| bound | hide | unchanged | saved place, if reading, moved and nothing held |
| hidden | show | unchanged | — |
| bound | the entry's visit changes under the mounted reader | the old entry keeps its visit; then as bind for the new one | — |
| bound | unmount | unbound; the visit is kept | — |
| bound | reload | unbound; the visit is gone; the saved place is read again | — |

the rows for elsewhere, the two rulings, hide and show are the progress port's, as it behaves today; they reach the owner only as a place to follow. a bind whose visit names another publication identity drops the visit. a return whose origin cannot be found keeps the existing "your held place isn't in this version" notice. a fork copies the visit and no link. a movement of the port that is neither a command nor input (a focus, the browser's own find, scroll anchoring, a capture's footer marker) is observed, not obeyed. bound and not settling, the owner takes the measured placement as its place and nothing else: mode, origin and saved place hold, and a link still resolving is not spent. while settling, the claim lands over it.

the [model](models/ReaderPosition.tla) covers three places, two activations that resolve at once, late or never, a target that cannot be found, one other device, hide and show, unmount and reload, a fling's coast, an observed movement, and a layout change that holds a place from when it is raised to when it is applied. tlc 2.19 explored 450,591 distinct states to depth 16 on 2026-12-11.

- `LinkOnce`: no activation moves the reader twice.
- `ClaimIsLive`: the positioner only ever places a link that is activated, resolved and unused.
- `InputWins`: after the reader moves, nothing automatic moves it while it is shown, and no link pressed before the move.
- `SavedPlaceSurvives`: on an excursion nothing but a ruling changes the saved place.
- `Returns`: after an unmount and nothing but the restore, the reader has the same place, mode and way back; after a reload it is reading at the saved place.
- `HandoffHolds`: a held place is not overwritten before the reader rules on it.
- `AnchorFresh`: what a layout change holds is never older than the port's last movement, so it never puts back a place the port has left (rule 11).
- `Lands`: under fair placement no claim hangs. `OriginOnlyExploring` holds by construction and exists to fail under mutation.

ten mutations each produce a counterexample: a restored session offering its address as a fresh link (`LinkOnce`; today's behaviour), movement in an excursion writing the saved place, input that does not stop a claim, a return that keeps its origin, saving over a held place, a restored excursion that loses its way back (`Returns`), a new unresolved press that leaves the old link's claim standing (`ClaimIsLive`), a link that lands after the user has moved (`InputWins`), and the two undos the measurement saw: a fling's coast that leaves a raised layout change holding the place before it, and a focus after landing that does the same (`AnchorFresh` both; the coast's, applied, fails `InputWins` too). the second is a proxy: the base holds the restore's target from landing and re-applies it at any later layout change, while the mutation catches only a change raised before the focus. the second review found the link traces as ones the first model allowed, and showed the first model's `Returns` blind to a lost origin. `InputWins` alone cannot see the focus: it came before any input. the kept run without `AnchorFresh` does show `InputWins` failing, on a drift after input; the measured focus came before input.

the model's places are logical: it has no pixels and no paint, so a landing that is not painted (rule 13) is outside it. layout while a claim settles is not modelled, so rule 11's settling clause is unchecked. it has one pane, jumps that always land and no visit change inside a mount. it treats a place that arrived while unmounted as known; rule 10 is how the code comes to know it.

## contracts

```ts
// lib/documentReader/position.ts: the owner. absorbs runtime.ts's restore and navigator.ts's mode.
export type Claim =
  | { readonly kind: "link"; readonly activation: string; readonly target: ReaderTarget }
  | { readonly kind: "visit"; readonly visit: ReaderVisit }
  | { readonly kind: "saved"; readonly place: Locator }
  | { readonly kind: "start" };
export interface ReaderVisit {                    // what a pane entry keeps across an unmount, in memory
  readonly identity: string;
  readonly revision: string | null;               // of the saved place it last saw
  readonly place: Placement;                      // exact: the reading line's pixel offset survives
  readonly mode: "reading" | "exploring";
  readonly origin: Origin | null;
  readonly paint: Inspection | null;              // the passage a link painted
}
export type Origin =
  | { readonly kind: "placement"; readonly placement: Placement }  // a jump inside this visit: exact
  | { readonly kind: "saved"; readonly place: Locator };           // a link or an interrupted restore
export type Standing =
  | { readonly state: "reading"; readonly place: Placement }
  | { readonly state: "exploring"; readonly place: Placement; readonly origin: Origin | null };
export type Position =
  | { readonly state: "unbound" }
  | { readonly state: "settling"; readonly request: number; readonly claim: Claim; readonly from: Standing | null }
  | Standing;
export type PositionEvent =
  | { readonly kind: "bind"; readonly saved: Locator | null; readonly revision: string | null; readonly visit: ReaderVisit | null }
  | { readonly kind: "activation"; readonly id: string }                                    // replaces any link before it
  | { readonly kind: "link"; readonly activation: string; readonly target: ReaderTarget | null }   // resolved, or null: failed
  | { readonly kind: "landed"; readonly request: number; readonly placement: Placement }
  | { readonly kind: "refused"; readonly request: number }
  | { readonly kind: "input"; readonly placement: Placement }        // intent, and where the port now is
  | { readonly kind: "shift"; readonly by: number }                  // a turn, a cursor step, a reveal
  | { readonly kind: "jump"; readonly target: ReaderTarget }
  | { readonly kind: "return" }
  | { readonly kind: "adopt"; readonly at: Locator | null }
  | { readonly kind: "follow"; readonly place: Locator }             // from the progress port: followed, or `go there`
  | { readonly kind: "layout" }
  | { readonly kind: "visit"; readonly visit: ReaderVisit | null }   // the entry changed under a mounted reader
  | { readonly kind: "unmount" };
export type Effect =
  | { readonly kind: "place"; readonly request: number; readonly to: ReaderTarget | Locator | Placement | "start"; readonly paint: Inspection | null }
  | { readonly kind: "shift"; readonly request: number; readonly by: number }
  | { readonly kind: "paint"; readonly inspection: Inspection | null }
  | { readonly kind: "save"; readonly place: Locator }               // to the progress port, which refuses while it holds a place
  | { readonly kind: "remember"; readonly visit: ReaderVisit }       // to the entry's memento
  | { readonly kind: "spend"; readonly activation: string }          // to the workspace: mark the history entry
  | { readonly kind: "notice"; readonly reason: "unavailable" | "origin-gone" };
export function decide(position: Position, event: PositionEvent): readonly [Position, readonly Effect[]]; // pure, total
```

- `decide` is the functional core: total over the table, with no clock, dom or store. the shell runs the positioner and writes the effects. a `landed` or `refused` whose request is not the one settling is dropped.
- **the progress port** keeps its reconcile, compare-and-set and handoff. it stops calling the navigator: a followed place and `go there` are `follow` events. it reads the owner's state to decide follow or hold, and tells `bind` the revision it loaded.
- **the workspace** mints activations at the three ingresses of rule 5 and nowhere else. boot knows which pane the incoming address was merged into and reads the history entry's mark for it.
- **paint** belongs to the visit. a link's passage stays painted until the reader returns, adopts or follows another link, as now. find's own state is find's and is not kept across a pane switch.
- **the two bodies** keep their own wiring. each chooses its source and progress port by lease, seeds the reader's entry with `useReaderVisit`, registers the port through `ReaderHost.scrollport(element, geometryChanged) => release` and routes the reader's `onIntent` to its arrival's `supersede`. each calls `useSourceArrival` with the reader's `restored` as `ready` and its own `apply`. the media body also keeps the port in a ref, `readerScrollport`, for the dock. prs 2 and 3 edit each body in place; the capture body changes only where a call it makes changes.
- **the share reader** keeps its own host. its one mark is an activation minted at its boot, under the same history mark.
- **the core's edge.** `lib/documentReader` is the page: its model, surfaces, navigation and chrome. it may import ui and feedback primitives, find, the html renderer and the type constant. it does not import `@/lib/notes`, `@/lib/resources`, `@/components/notes`, `@/components/resources` or `@/lib/reader/sourceArrival`. three modules cross that line today and move to `lib/reader/annotations/`: the annotation model, its row and the capture's list. one `no-restricted-imports` entry holds the line after.

## boundaries

| pr | owns | output | after |
| --- | --- | --- | --- |
| **1 one wiring** | cut by answer 34 | — | — |
| **2 the owner** | new `lib/documentReader/position.ts`; `runtime.ts`, `navigator.ts`, `scrollport.ts`, `progress.ts`, `ports.ts`, `DocumentReader.tsx`, `text/TextSurface.tsx`, `text/geometry.ts`, `pdf/PdfSurface.tsx`; its callers: `media/[id]/hostedReader.ts` (the visit and its revision), `media/[id]/MediaPaneBody.tsx` and `x/captures/[id]/CapturePaneBody.tsx` (the entry, the port's registration, and the `restored` they hand the arrival as `ready`, which means "the first claim has settled" until pr 3 cuts the wait), `lib/reader/deviceProgress.ts` (the device and retained progress ports), `lib/workspace/paneReturnMemento.tsx`, `app/s/PublicShareReader.tsx` (its entry); the other writers: `media/[id]/SelectionDock.tsx`, `components/workspace/WorkspacePaneCanvas.tsx`; `lib/find/useFind.ts` (a source change paints) | `decide` and its shell; one commander; rules 1, 4 and 8 to 13, rule 11 as the measurement amended it | page 6; the cold-open fix; the unchanged reload |
| **3 activations** | `lib/workspace/store.tsx` (boot, `nexus:navigate`), `lib/workspace/model.ts`, `lib/authored/BrowserWorkspace.tsx` (the incoming pane), `lib/host/policy.tsx` (the mark), `lib/reader/sourceArrival.ts` (the reader's branches), `hostedReader.ts`, `PublicShareReader.tsx`; the deliveries that call `inspect` today, and their `onIntent`: `MediaPaneBody.tsx`, `CapturePaneBody.tsx`, `lib/documentReader/annotations.ts` | rules 2 and 5 to 7 | 2; page 7; coordinates 3 |
| **4 a capture's find and ribbon** | cut by answer 34 | — | — |
| **5 a capture's dock** | cut by answer 34 | — | — |
| **6 the core's edge** | moved to new `lib/reader/annotations/`: `lib/documentReader/annotations.ts`, `chrome/ReaderAnnotation.tsx`, `chrome/CompactAnnotations.tsx` (if still used; else deleted), with the rules they use from `chrome/chrome.module.css`; `lib/reader/locationJson.ts` inlined into `lib/documentReader/location.ts`, its one importer; every importer of the three: `media/[id]/annotations.ts`, `useAnnotationVerbs.ts`, `useSelectionComposer.ts`, `selectionDrafts.ts`, `SelectionDock.tsx`, `MediaPaneBody.tsx`, `evidence/EvidenceRow.tsx`, `x/captures/[id]/CapturePaneBody.tsx` (if still there), `lib/chat/readerIntent.ts`, `lib/resourceGraph/links.ts`; `eslint.config.mjs` (the line) | nothing under `lib/documentReader` imports the notes, the resources or the arrival; nothing a reader sees changes | 3; coordinates 3 |

each pr passes `./scripts/test` alone, android build included. pr 3 adds `MainActivity.kt` only if journey 6 shows the launch intent read twice.

## hard cuts

- `runtime.ts`: `restore`, `freshUsed`, `entryView`, `restoreOnce`, the single veto, `install` (no caller). `ReaderEntry.fresh` and `.cold`.
- `hostedReader.ts`: `useReaderVisit`. `sourceArrival.ts`: the reader's wait on `restored` and its `RestoreVisit` branches. the purpose itself stays: the note pane and the librarian read it.
- `store.tsx`: boot seeding every pane's target as an open.
- `progress.ts`: `hooks.remote` applying a snapshot through the navigator.
- two outside writers: the dock's `scrollTop`, the canvas's restore of a reader port.
- `lib/reader/locationJson.ts`.
- records: restored-arrivals-reapply-on-reload is resolved by rule 5 and pane-return-overwrites-a-newer-place by rule 10. these are re-run and closed or kept on what they show: reader-phone-first-scroll-undone (journey 4), mobile-reader-return-loses-inspection-target (journey 3), workspace-deep-link-reverts-during-reader-jump, source-target-resolution-can-reorder-arrivals. the kept-target fix stops a focus scroll after landing being put back: a restore lands, a tab focus scrolls the port to a link near the document's start and a type step follows about two seconds later; main put the old place back within half a second of the tab, before the step, in every run, and the branch kept the new place in 5 of 5 on desk and 5 of 5 on the emulator (`~/.local/state/nexus-web/reader/kept-target/`). a scroll between a layout change and the frame that re-applies it is [its own record](issues/reader-layout-change-undoes-a-scroll-before-its-frame.md). the retirement cases it never ran are [a record](issues/reader-target-retirement-cases-never-run.md). reader-layout-change-fights-a-fling waits on its injection round, then pr 2. the unchanged-reload fix keeps the document when all its displayed fields match. hosted-passage-return-misses-saved-cursor has no known cause (a return to a saved locator lands at the top); pr 2 reproduces and fixes it before crediting it. downloaded-reader-inspection-header is pr 2's: journey 3 runs once more on a downloaded edition, and the record is closed or kept on what it shows.

## proof and delivery

**before pr 2 was written,** the movers of the text port were instrumented on its base, `6ce325a19`, after the page's pr 6, and journey 4 ran with cpu throttle set to four times, measured 4.2 on the android emulator and 3.8 on desk chromium, ten or twenty runs a set. the census covered every code writer of the text port by reading; by running it covered the restore, the layout re-application, input, momentum, anchoring, a focus and a stand-in for find, and every write was tagged. the other commanders, the dock, the canvas, the pdf and the capture pane were not run. the evidence is `~/.local/state/nexus-web/reader/position-0-measure/`, hashed. the cause is layout. every one of the seven undos was a layout change, arriving as a fling coasted or its scroll arrived late, that put back the place the port stood at one frame before: the base counts the touch as input and not the movement it starts. all seven came while reading: the page received each fling after the restore had landed, even one sent while it ran. no run put a fling that moved the text into the port before the restore landed, so the base's behaviour there is unmeasured. thirty swipes on the emulator reached the port after the restore's write and before the port's first animation frame, so before any paint, and moved nothing; the base landed the restore, showed no return control, and in thirteen saved a place six characters off. rule 4 now makes the fling input and a gesture begun before paint not input, and rule 11 forbids a layout change to put back a place the port has left. the reload that raised the measured layout change now keeps the text surface. rule 11's defect still stands for other layout changes, so journey 4 forces one. [the first-scroll record](issues/reader-phone-first-scroll-undone.md) has the measurements. the same runs showed a cold open that paints a chapter past the saved place while the positioner reports it landed: rule 13 now says landed means painted. the cold-open fix made a released unit keep its measured size. its evidence is in `~/.local/state/nexus-web/reader/cold-open-fix/`. an injection round (`~/.local/state/nexus-web/reader/position-0-inject/`) named the trigger, a reload that changes nothing after the first sync, and showed that not re-applying a place the port has left stops the undo wherever a held placement met a scroll: forced, 17 of 17 emulator runs (16 of 16 by journey 4's own counting) and 10 of 10 on the desk against none; natural, 8 of 8 frames against 0 of 4. it leaves a real layout change during a fling unanswered, and the base answers one by writing against the fling; what should happen then is unproved ([its record](issues/reader-layout-change-fights-a-fling.md)). `ReaderPosition.tla` gained a layout change that holds a place from when it is raised to when it is applied, a fling's coast and an observed movement; a coast or a focus that leaves the held place standing fails `AnchorFresh`.

each journey counts the owner's commands by reason through a temporary probe, and fails if the port moves without a command or an input, unless the move is scroll anchoring: a move with no script write that keeps the paragraph on the reading line within 1 px. it also fails if a command for layout moves the reading line to a place the port has left. no journey moves the port by focus, by the browser's own find or by a capture's footer marker; the focus an arrival gives the text does not scroll.

| # | journey | red today because |
| --- | --- | --- |
| 1 | press a link whose target resolves locally, into a work with a saved place: one command; return lands on the saved place. the same into a work never opened: one command and no return control, whether the link resolves at once or late | two moves; the return can miss |
| 2 | the same with resolution delayed two seconds: the reader is usable at the saved place within 400 ms, then moves once; return lands on the saved place. scroll during the two seconds: no move follows and the passage is painted | the arrival waits on the restore, then moves |
| 3 | on the handset, follow a link, switch pane, switch back: the same line at the same pixel, the same way back, the passage still painted | the inspection target is lost |
| 4 | on a handset at four times cpu throttle, twenty runs of each half: a fling after the restore lands, and a fling as it runs, for which the probe holds the positioner's answer once the target is painted, to make the window. while the fling coasts the probe forces a layout change that leaves the text where it was (the measurement's was a reload that changed nothing). a run belongs to a half by when the page receives the fling's first touch, before or after the positioner answers landed, and counts only if the fling moved the text, the probe began the layout change after the fling's last touch, and a scroll of the fling's own, not a script write, came after that; a half with fewer than fifteen counted runs is inconclusive, not green. the fling stands if the text on the reading line never moves back against it and, two seconds after its last scroll, the port is where that scroll left it, within 1 px. after landing: the fling stands, it is saved, and there is no return control. as it runs: the fling stands, nothing is saved, and the return control leads to the saved place. then twenty swipes timed to the port's first animation frame, which the probe may hold back to make the window; a swipe counts if its first touch reached the port after the restore's write and before that frame, and fewer than fifteen counted is inconclusive: the claim lands, the swipe saves nothing, and there is no return control | after landing, the layout change puts back the place the port stood at one frame before. as it runs, the base is unmeasured. before paint, the base lands the restore and saves a six-character drift (13 of 30) |
| 5 | follow a link, scroll on, reload: the reader opens at the saved place; no command to the link | the link is followed again |
| 6 | paste the linked address into a new tab: one command to the passage. then each of these gives none: reload; the browser's session restored; a step back to it through history; a return from the page cache; a second restored pane on the same address. on the handset an app link gives one, cold and warm; relaunching from the launcher after it gives none | boot cannot tell them apart |
| 7 | read on the desk, hide the tab, read further on the handset, show the tab: the desk is at the handset's place. repeat with the desk shown: the desk holds the place, saves nothing until ruled, and both verbs work, in reading and on an excursion | passes today; the regression case for rules 9 and 12 |
| 8 | on the handset read to one paragraph, switch pane, read further on the desk, switch back: the handset opens at the desk's place and its next scroll does not undo it. the same from an excursion: it returns to the excursion with the desk's place held | the older place is restored and saved over the newer |
| 9 | open a book cold at a saved place, so the column is placed before its face arrives; open the pane menu and resize the pane mid-read; reorder two panes; seek the player beside an open book; select on the phone so the dock lifts the port: the reading paragraph holds, or moves by one command, and the mode and saved place do not change | a reflow or a reconcile can move it; the dock and the canvas write outside any owner |

each within 400 ms, five cold and five warm, desk and handset. the refactor reports lines and branches of `runtime.ts`, `navigator.ts`, `sourceArrival.ts` and the two pane bodies against the base.

## decisions and their costs

| decision | cost |
| --- | --- |
| the visit stays in memory | an excursion does not survive a reload or the app being killed: the reader reopens at the saved place and the link is painted, not followed. a durable visit was drafted and cut on review: it outranked a newer place from another device and merged tabs and history entries |
| an interrupted restore becomes an excursion | a reader who scrolls early sees a return control they did not ask for. until they return or adopt, nothing they read is saved or counted as reading, and a reload reopens at the old place. the alternative, saving the early scroll, overwrites the place they came for |
| a gesture begun before the text is painted is not input | a reader who swipes before the text is painted is taken to where the claim lands. intent needs something on screen to be about. counting from the moment the port exists would make the thirty swipes the measurement saw reach the port after the restore's write and before the port's first animation frame, none of which moved the text, into input: each would put the reader on an excursion, with a return control, for a touch that scrolled nothing. the measurement's paint mark was the port's first animation frame, where its tall mark fired; every one of the thirty began before it |
| after landing, layout keeps where the port stands, whoever moved it | a movement the browser makes after landing (a focus, anchoring) becomes the place layout preserves. it leans on rule 13: a landing that is not painted would be preserved. the alternative, snapping back to the claim's target, hides the element the reader just focused |
| reading reached by a link is not saved until adopted | as today. a work first opened from a link has no way back, only `read from here` |
| a slow link does not hold the reader | on a slow network the reader opens at the saved place and then moves: two paints |
| a link still resolving is dropped by the first movement | a reader who scrolls while a slow link resolves is not taken to the passage. it is painted, and the link must be pressed again |
| a fresh link preempts a reader the user has moved | a link pressed by mistake costs one return, and none at all from a work with no saved place |
| a reading pane yields to a newer place when it returns | its own older place is gone without a prompt. only an excursion is kept and asked about |
| freshness is a mark in the history entry | a duplicated tab does not follow its link. whether a restored webview keeps the mark is unknown until journey 6 runs |
| the open waits for the saved place | on a slow network the open is as slow as that read |
| identity stays a string | five grammars and six parsers remain. typing it inside the client would have stranded nothing stored; it was cut as scope |
| the capture rows are cut, by the owner's ruling | a capture has no find, no ribbon and no dock, and keeps its two dialogs, until the x posts cut deletes its pane; if that cut slips, for as long. [compact-reader-second-passage-grammar](issues/compact-reader-second-passage-grammar.md) stays open until then |
| two bodies, no shared wiring | prs 2 and 3 carry two bodies across instead of one hook: each edit to the entry, the port's registration and the arrival is made twice and kept in step by hand, once in a body that is to be deleted |
| a capture's footer marker is left alone | it moves the port outside the owner until the fore-edge's pr 2 or the x posts cut deletes it. the owner observes it: the place follows, nothing is saved, the mode holds. no journey covers it |
| `blur` is no longer away | a shown but unfocused window holds a newer place instead of following it |
| pr 6 moves the compact surface only if it is still used | `CompactAnnotations.tsx` has one user, the capture body. the x posts cut deletes the body and leaves the surface with none; pr 6 then deletes it instead of moving it. if pr 6 comes first, it moves whole, dialogs included |
| the core's edge is cut, by the owner's ruling | a pr of seventeen files that changes nothing a reader sees, last in the order so each file moves after its other editors are done. the html renderer stays an import of the core: four other callers share it |
| two panes on one work are left as they are | on one device the last pane to save wins, silently. [recorded](issues/two-panes-one-work-last-save-wins.md) |

## non-goals

a typed identity. a durable visit. two panes on one work. the progress port's reconcile rule and its copy. how connections follow the reader. the pdf surface's zoom drift. section labels at clamped ends. moving the html renderer. a find kept across a pane switch. opening before the saved place is read. a capture's find, ribbon and dock.
