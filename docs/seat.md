# the seat: docks beside the nexus

**promise.** on a phone no dock is lifted by the nexus disc. a dock rests on the floor and leaves the disc an empty seat at the right end of its foot. the disc does not move for a dock. the librarian and the selection band each gain about 52 css px, the reader's strip 40 or more (from source, unmeasured).

**baseline (owner).** this lands after [the foot](foot.md) pr g and [player stow](player-stow.md) pr 2. the predecessor worktrees are `feat/foot` and `feat/player-stow`. this was read against main `8af5dd060`, `feat/foot` at `41bbc523d` and both specs' stated final states, so it names symbols and selectors, never lines. step 0 requires both predecessors on main before runtime work or qualification begins. [baseline blocker](issues/seat-predecessors.md).

## words

| word | meaning |
| --- | --- |
| band | full-width chrome of fixed height holding no pane content: safe area, a covering keyboard, the player bar, the outline command row. bands stack from the viewport's bottom. |
| floor | for one element, the top of the *visible* bands under it, as a distance up from its own block end. the disc is never a band. |
| disc | the nexus button's 48 px box, 12 px above the *shown* bands. untouched by this cut. |
| dock | a pane's content-bearing control at its foot, of varying height. the closed list is the foot's rule 3: chat composer, phone selection band, reader status strip. |
| foot | a dock's last 60 px: a 12 px chin on the floor, then a foot row at least 48 px tall. the row's block range is the disc's. |
| seat | the room at a foot row's right end that the disc and its 12 px gap take. |

## rules

1. **still.** the disc's box is a function of shown bands alone. no dock height, draft, fact or seat reaches it. `--mobile-nexus-bottom-offset` is not edited.
2. **rest.** a dock's block end stands on its floor. the disc lifts no dock.
3. **clear.** at rest no dock content lies under the disc. a foot row's content stays at least 12 px left of the disc. its end controls are 48 px tall and end-aligned. with the disc shown and the bands settled, the controls' block range matches the disc's. the composer's draft scrolls above its foot row, never through it.
4. **tall enough.** a dock that shows anything is at least its foot, so its brow never stands below the disc's top.
5. **tap.** a seat follows the disc's registration, never its visibility: the reader's tap changes no seat and so no dock height. floors follow visibility, as content clearance does today.
6. **scrollers keep the disc.** `--mobile-content-bottom-clearance`, `--reader-content-inset-bottom`, `--reader-occlusion-bottom`, `--stage-bottom-clearance` and anchored-surface clamps are untouched.
7. **bands are not docks.** the outline command row stays as shipped on 2026-11-24: the disc 12 px above it **(owner)**. `registerOutlineAccessory` is untouched.
8. **the 400 ms rule.** with the keyboard up, a tap on the disc paints the sheet and a tap on send is acknowledged, each within 400 ms of `pointerup`.

## contracts

**shell** (`lib/mobileShell/viewport.tsx`). one new fact, the floor, and one new projection, the seat, both computed in `measure` from boxes it already reads.

```ts
export interface MobileViewport {
  // …unchanged members
  /** A ref callback for a dock's foot row. While mounted the shell writes the element's
   *  `--nexus-seat`: css px from its right edge to 12px left of the registered disc's box;
   *  0px while no disc is registered or the element ends left of that line. */
  registerSeat(element: HTMLElement): () => void;
}
```

in `measure`:

- `floor` = the visible bottom boxes without the `Nexus` frame: the visible `Player` frame, if any, and `platformBand`.
- `seatOf(box)` = `disc ? max(0, ceil(box.right − disc.left + gap)) : 0`, with `disc = frameBox(Nexus frame)` and `gap` read once a pass from `--nexus-gap`.
- content surfaces: one more property, `--mobile-floor` = `envelope(floor, box, "Bottom")`, removed on release.
- seat rows: `--nexus-seat` = `seatOf(row box)`.
- reader ports: `ReaderGeometry` gains `floorBottom` and `seat`, the same two functions of the port's box, published as `--reader-floor-bottom` and `--reader-seat` and added to `READER_PROPERTIES`. a change in either is an `Occlusion` change.

`registerSeat` adds to a `Set`, observes the element and calls `refreshGeometry` as every registration does, and on release removes the property. it closes over the shell, so call sites pass `viewport.registerSeat` straight to `ref`.

| property | written on | meaning |
| --- | --- | --- |
| `--mobile-floor` | each content surface, inherited beneath it; `:root` default `var(--viewport-safe-bottom)` | visible bands under its block end, projected into it |
| `--nexus-seat` | each seat row; the reader strip; `:root` default `0px` | the seat, measured from that element's right edge |
| `--reader-floor-bottom`, `--reader-seat` | the reader port | the same two facts for the port's box |
| `--nexus-size: 48px`, `--nexus-gap: 12px` | `:root` in `globals.css` | the disc's only two numbers. `Switchboard.module.css` and the foot's `.footAnchor` read them; the literals and `--nexus-bottom-gap` are deleted |

**why one pass settles.** a floor consumer pads inside a box whose block end the padding cannot move. each consumer already assumes its block end is its surface's, as it does for clearance today. a seat is horizontal. it reads a row's right edge and the disc's left edge. no property written in the pass moves either. the disc reads neither. subtracting the same 12 px chin from the two band edges preserves their difference, so exact vertical alignment requires equal shown and visible band edges. the projection holds no state between passes. the foot and stow keep their existing state models.

**docks.** all three keep the foot schema. phone rules sit in each file's existing phone block.

| dock | owner files | cut |
| --- | --- | --- |
| chat composer | `components/chat/{ChatSurface.module.css,ChatComposer.tsx,ChatComposer.module.css}` | `.surface` pads `var(--mobile-floor)`; its query becomes the house phone query, so landscape phones get a floor at last. `ChatComposer` wraps rule, passage, line and facts in one `.draft` element. on phones `.composerSlot` and `.composer` become flex columns that pass the dock's cap down: `.composer` is `inline-size: 100%` and `min-block-size: 0`, `.draft` is `min-block-size: 0` and scrolls, and `.row` is its unshrinking sibling with `ref={viewport.registerSeat}`, `padding-right: var(--nexus-seat)` and `min-block-size: var(--nexus-size)`. `.composerSlot` keeps its own overflow as the last resort, for a cap smaller than the foot. `.composer`'s chin is `--nexus-gap`; `.send` is `--nexus-size` tall, end-aligned, without its negative margin. desktop css is untouched. |
| selection band | `app/(authenticated)/media/[id]/{SelectionDock.tsx,media.module.css}` | `.mobileComposer` pads `calc(var(--mobile-floor) + var(--nexus-gap))`. the band's last row takes the ref and `data-dock-foot`: `.selectionInputRow` with a draft open, `.selectionRefinement` when refining without one. a marked row pads `var(--nexus-seat)` on the right, is `--nexus-size` tall at least, and its end controls (`more` and `close`, or `apply selection` and `cancel`) are `--nexus-size` tall and end-aligned with no block padding around them; a `.selectionDetails` holding the marked row drops its block-end padding. |
| reader strip | `lib/documentReader/{DocumentReader.tsx,scrollport.ts,documentReader.module.css}` | `syncFeedback` sets the strip's `bottom` from `--reader-floor-bottom` in place of `--reader-occlusion-bottom`, and writes the strip's `--nexus-seat` as `max(0, seat − (portBounds.right − bounds.right))` from boxes it already holds, before it reads the strip's height; cleanup removes it. an overlay strip with content pads `padding-right: max(var(--space-4), var(--nexus-seat))`, has a `--nexus-gap` chin, is `calc(var(--nexus-size) + var(--nexus-gap))` tall at least, and centres its facts. *with content* is not `:not(:empty)`: the foot mounts its brow as the strip's last child and unmounts it only when the strip's content box is 0, so a minimum keyed on `:empty` would hold a dismissed strip open for good. `DocumentReader` marks the strip `data-docked` while the brow is mounted, and the rule's selector is `:not([data-docked]):not(:empty)` or `[data-docked]:has(> :not(:last-child))`. the port's bottom padding is unchanged. the reader still learns the shell only through its port. |

**designers.** each fixes what good looks like before green, as one table of states × widths in the pr description; the cases assert it.

- **composer designer.** states: empty, one line, eight lines, quoted passage, refusal fact, picker wrapped, send busy. good: send's block range matches the shown disc's once the bands settle. the horizontal gap is at least 12 px and exactly 12 px where the seat sets the boundary. the picker wraps upward and stays visible. the row reads as one surface with the draft.
- **reader designer.** band states: fresh, saved, refining with and without a draft, failed. strip states: one fact, two facts, a fact with two verbs. good: the note's line and every verb clear the disc by at least 12 px. every control stays a 44 px target at least. a one-fact strip's fact sits on the disc's centre line.

widths for both: 320, 360, 384, 412 portrait; 832×384 landscape, where a centred column ends left of the disc and its seat is 0. text at 200%. press, study, solar.

## boundaries

ranks: a, then b ∥ c, then d. prs of one rank share no file. each leaves typecheck, lint and `check-css-tokens` green and the product coherent: a changes no pixel, b repairs the librarian, c the reader.

| pr | owns | output |
| --- | --- | --- |
| **a. shell** | `lib/mobileShell/viewport.tsx`, `app/globals.css`, `components/switchboard/Switchboard.module.css`, the disc gap and the disc's share of the `53px` width deduction in `components/feedback/Slips.module.css` | the contract above, unconsumed by docks. |
| **b. librarian** | the composer's three files | rules 2–4 in chat. |
| **c. reader** | the band's and the strip's five files | rules 2–5 in the reader. |
| **d. close** | `docs/` | records below; temporary cases deleted. |

budget: at most +60 handwritten runtime lines in sum, reported per pr with any excess explained. the 5× cut does not apply: this adds one capability and deletes three literals.

## proof and delivery

0. **rebaseline.** confirm foot g and stow 2 are on main. re-read `measure`, `NexusButton`, `Librarian`, `SelectionDock`, `syncFeedback`, and grep every reader of `--nexus-bottom-gap`. confirm the disc's shown bands reach the same edge as the docks' visible floor in each settled, disc-shown case requiring alignment. if that fails, or `registerBottomSurface("Nexus", …)`, the content-surface loop, `syncFeedback`'s boxes or the docks' brows differ from what those specs promised, stop and amend this spec first. remove the baseline blocker record and its link once this step passes.
1. **red.** on macbook through dev-server's `scripts/rehearse-worktree` with a synthetic account, cases under `apps/web/.nexus-lab/cases/`, by accessible name and role, asserting control boxes and centres, never raw row boxes. compare against independently measured band and viewport edges, with 1 css px tolerance for rounded geometry. record the red cases failing on the baseline and the controls passing. a broken fixture is inconclusive.
2. **green.** land a–c. every case passes twice in a row in lab chromium with verified coarse touch and overlay scrollbars, the keyboard stood in for by the layout viewport's height. cases 1, 4 and 8 also pass on the packaged android emulator with gboard **(owner)**. verify gboard is visible against the app window in the keyboard-up phases of case 1, while editing the note in case 4, and before each timed tap in case 8. check draftless refinement and the keyboard-down phases in their ordinary focus state.
3. **refactor.** house rules, the line count, an independent adversarial review of the diff, then delete the cases and rerun the static checks on the cleaned head.
4. **finish.** land d. hash and reopen named red, green and timing evidence outside scratch; report check and cleanup outcomes separately.

at rebaseline also check the 832×384 column at 200% text. a zero seat requires the row's right edge to clear the disc's left edge by 12 px, and the current librarian column scales with the reader font. check that the notices inside `composerSlot` leave at least 60 px to the composer foot whenever the dock's cap can fit it. the foot snapshot puts some facts beside the composer in that slot.

| case | kind | observable pass |
| --- | --- | --- |
| 1. composer rests | red | keyboard up: send's block range is the disc's within 1 px, 12 px between their boxes, and the dock's block end is the keyboard's top. keyboard down with the bar: the same on the bar's top. bar stowed: the same on the safe inset once the transition ends. |
| 2. still | control | grow a draft from one line to eight, attach a passage, raise a refusal, wrap the picker, stow the bar: the disc keeps 12 px above the shown bands and no dock state moves it. |
| 3. long draft | red | eight lines and a passage, keyboard up: send keeps case 1's box, the caret is on screen above the row, and no draft text intersects the disc. |
| 4. band rests | red | select text in a reader: `more` and `close` have the disc's block range and are hit at their centres. the rightmost control ends 12 px left of the disc where the seat sets its boundary. the note line and other controls clear the disc by at least 12 px. refining without a draft: `apply selection` and `cancel` likewise. |
| 5. strip rests | red | a reader away from its place: the strip's block end is the bar's top, or the safe inset with no bar. its top is at or above the disc's. every verb is hit and stays at least 12 px left of the disc. the rightmost verb meets that boundary where its row extends to the seat. a notice on its brow does not intersect the disc. hide chrome by tap: the strip's height is unchanged. return to the place: the strip leaves no bar and the port's `--reader-feedback-height` is 0. |
| 6. neighbours | control | `latest`, the last answer's foot controls and a notice on the composer's brow are each hit at their centre. a list pane and a strip-less reader keep the baseline's bottom clearance and last-row reach. the outline row up: the disc 12 px above it. |
| 7. widths | red | the designers' tables at every width, 200% text and the three themes. at 832×384 the composer's seat is 0 and its dock clears the bar. |
| 8. time | control | keyboard up: `pointerup` on the disc to the sheet's first painted frame, and `pointerup` on send to its acknowledgement (send busy, or the question in the transcript), each within 400 ms, five warm samples each, worst reported. after the sheet closes, include the returned composer in case 1's green geometry checks. |

rule to case: still 2; rest 1, 4, 5; clear 1, 3, 4, 5; tall enough 5; tap 5; scrollers and bands 6; 400 ms 8.

## decisions and their costs

- **beside, not above** (owner, 2026-12-09). cost: send stands 12 px from the disc. a missed disc is cheap; a missed send posts half a question.
- **docks adopt the disc's numbers.** cost: the composer's foot grows 8 px, a one-fact strip grows to 60, and the band's two end controls grow from 44 to 48.
- **the seat costs line length.** the picker has 60 px less and wraps sooner; at 384 px the band's note line is about 212 px.
- **the composer's draft scrolls above its row** on phones, by one wrapper element. the cheaper sticky row hid the caret behind itself. cost: phone and desktop composers differ in which element scrolls first. where the dock's cap is smaller than the foot, in landscape with the keyboard up, the slot scrolls as it does today.
- **the band's row is not pinned.** a band taller than its pane, reachable in landscape with the keyboard up, can scroll its foot row away and its details under the disc. recorded, not repaired.
- **the seat is measured, not derived from tokens.** the pane body is inset by the safe area, columns centre on wide phones, and the public share reader has no disc; a css formula would encode all three in every dock. cost: about twelve shell lines and one ref per dock.
- **seats follow registration.** with chrome hidden a dock keeps an empty seat; the alternative reflows the strip on every tap. an open palette unregisters the disc as today, so seats collapse beneath the sheet and return when it closes.
- **the outline row is a band** (owner). seven commands and a seat need 412 px; the handset has 384. cost: one named exception, and the disc still stands over the text while outlining.
- **the strip is in** (owner). cost: `syncFeedback` is touched; the port's end padding over-reserves by at most the disc's 60 px at the document's end.
- **the dock lands before the disc on stow.** the stow's transition names the bar and the disc, not docks; the disc arrives one `--duration-base` later. naming docks is the stow designer's call.
- **ios is unqualified.** the floor counts an overlay keyboard exactly as clearance does today; nothing here was read on a device.
- **lab and emulator only** (owner). the handset is a recorded follow-up.
- **deleting the cases** gives up continuous coverage.
- **withdrawn:** the seated disc dropping its shadow. two docks share the face's surface; the shadow is what separates them.

## non-goals

the disc's placement, gestures, ring and foot; the outline row; the mini-player's return on blur; scroll clearance; desktop; ios qualification; the reader's end padding; any notice rule.

## records

- delete [bottom-docks-lifted-above-nexus](issues/bottom-docks-lifted-above-nexus.md) at d.
- add `issues/dock-seat-handset.md`: cases 1, 4, 5 and 8 on the installed handset with gboard.
- add `issues/selection-band-row-not-pinned.md`: the landscape overflow above.
- the foot's rule 3 says a dock stands "on the disc's band". after this cut it stands on the floor beside the disc. wording only; `anchorOf` and the brows are unchanged. its owner amends it.
- the foot's reader brow lives inside the strip. the strip's foot rule keys on real content for that reason; a change to where the brow mounts must revisit it.

## owner answers, 2026-12-09

1. seat the disc beside docks; do not float it above them.
2. leave the outline row as shipped.
3. include the reader's status strip.
4. land after the foot and player stow.
5. prove on lab chromium and the android emulator.
