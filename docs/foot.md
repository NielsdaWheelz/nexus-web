# the foot: notices beside the nexus

nexus baseline `ecb19f703`. [prototype](https://claude.ai/artifact/1e6kt97QhCLsPZjSmZMYLK), approved by the owner 2026-12-09 and since revised to this document (the bead's turns, the verb floor, desktop frames); the owner signed those three revisions on 2026-12-09. it covers nexus web and its installed webview, and adds one op to the android bridge. no wire, server, schema or format change. the stage's store (owners, handoff, weights, rooms, speech, one settle pass) is kept; its phone rendering, its clocks and three of its rules are replaced.

**the grammar.** a notice is a sentence at the foot of the page, drawn out of the nexus disc and returned to it. what passes is unsigned. what is kept wears a dagger: † unsettled, ‡ at risk. what the reader did and could see happen says nothing.

the three weights keep their code names: `Plain` passes, `Held` is unsettled, `Risk` is at risk.

## capability and content

each row names the designer who owns its content. the schema is fixed here; proportions, ink, easing and copy inside it are the designer's, and the designer signs the journeys that show them.

| feature | designer | contract |
| --- | --- | --- |
| **row** | typographer | a sign (kept rows only), the sentence (fact, then reason in muted ink), and up to two verbs in accent ink. one verb stands beside the sentence; two stand beneath it, flush to the inline end. the sentence wraps and is never cut; a word breaks only when it alone overflows. a row is 42px at least, the height of the disc's face (a constrained modal keeps its compact rows, as today). no per-row close or tuck. |
| **frame** | typographer | the disc's face as a surface: `--surface-2`, `--edge-strong`, `--shadow-2`, radius of half a single row. a shell around a scroller: rows stack newest on top, three rows and then the scroller scrolls; the shell never scrolls or clips. width is its content's, at most 22rem. at the foot it is end-aligned to the disc; elsewhere it keeps its shipped alignment. |
| **signs** | glyph | `Icon.Obelus` and `Icon.Diesis`, drawn in the lexicon like its other `nexus-` glyphs, one gloss each. warning ink and danger ink. legible at 15px on press, study and solar, and not a latin cross: the designer starts from the prototype's geometry and may thicken the crossbar or flare the foot. weight is never carried by colour alone. |
| **bead** | glyph | folded rows: a 30px face inside a 44px target, in the frame's place and alignment, holding the heavier sign of what it folds and a count above one. named `show notice` or `show 3 notices`. |
| **put away** | interaction | one control per frame, on the shell, straddling its block-start, inline-start corner, where no verb stands. always in the accessibility tree. painted under keyboard focus, and under hover where the device hovers (`@media (hover: hover)`); unpainted, it takes no pointer events. named `put away`. an existing glyph. |
| **clocks** | interaction | rule 6. a plain row's first verb is underlined by the time it has left, exactly: the line is driven from the view's clock, stops when the clock stops and restarts when it does. reduced motion draws no line. |
| **motion** | motion | at the foot the frame unfurls from the disc in at most 240 ms and retracts in at most 150 ms; elsewhere it rises and fades. a row joining a standing frame fades in above the others. the first frame of an arrival already shows the row. reduced motion: opacity only. |
| **hands** | interaction | rule 5. |
| **feel** | haptics | two kinds, `Tick` and `Knock`, mapped to platform constants in kotlin. the designer picks the constants on the installed phone. |

copy is unchanged. which acts earn a sentence at all is the next round's work: [issue](issues/refusals-earn-a-sentence-too-often.md).

## rules

1. **place.** `anchorOf` decides, in this order. under a modal: as today. where a foot exists and the row's pane has no dock: the foot. otherwise as today. a foot exists exactly where the disc is mounted, so desktop, share capture and the public reader keep their rooms.
2. **the foot** is the disc's own box. the frame's block end is the face's; its inline end is 8px from the face; its inline start never passes 8px from the far safe edge. it reserves no space and moves no content. a frame does not retreat with chrome; the bead does, with the disc. under an overlay keyboard that covers the disc it stands 8px above the keyboard.
3. **docks.** a dock is a full-width control at a pane's floor. it mounts one brow, a pane anchor at its top edge, and that pane's notices stand there. the list is closed: the chat composer, on every platform, as shipped; and on a phone the reader's status stack while it has content, and the selection band. a new dock adds one line.
4. **turns.** in every room the bead is drawn only while no frame is, in the frame's place. so feedback never shoves or overlaps feedback, and a frame has one inline end for its whole life.
5. **hands.** one put-away per frame: plain rows close, kept rows fold. it is the control, escape, a touch that lifts within 4px and 300 ms outside a verb, or a touch pushed down or toward the inline end past the existing thresholds. a press or a hover holds every clock in the frame, and a longer touch that lifts in place leaves it standing. a plain row's verb closes its row once run. `mod+.` reaches the room. focus leaves a frame for its origin, as today.
6. **clocks.** with `read = 2000 + 60 × characters` of the sentence: plain stands `clamp(read, 2500, 7000)` ms; with a verb, 4000 more, never under 8000 or over 10000. held stands `clamp(read, 4000, 8000)`, then folds. risk has none. a clock runs only while its row stands in a room, in a visible document, with no hold on its frame, as today. typing no longer stops it.
7. **silence.** typing defers nothing and dims nothing. outline announcements go to a live region and never to the stage. the disc's swipe names its landing through `say`.
8. **feel.** each occurrence the stage speaks for a row it draws is felt once: `Tick` for plain, `Knock` for kept, the heavier when several land together. one that arrives in a hidden document is dropped, not deferred. a folded row's new attempt is spoken as today and not felt. folding, unfolding and exits are silent to the hand.
9. **one size.** no pointer media query in the stage or its css, and the frame sets its controls' boxes itself (verbs 40px tall and 44px wide at least, 44px targets by hit slop), over `Control.module.css`'s coarse-pointer minimum.
10. **the 400 ms rule.** every input reaches its first correct, usable result within 400 ms: an act → its notice drawn where rule 1 puts it; put-away → frame gone; bead → rows standing and operable; verb → its effect begun and the row closing. news raised behind a modal it does not belong to waits for the modal, as today; that is not an input's result.

## the machine

a row's life in one room. this is the shipped machine with one transition removed (a row held back while the reader types) and one drawing rule added (rule 4).

| phase | drawn | ends |
| --- | --- | --- |
| **standing** | in the frame | plain: clock → leaving `Expired`; put-away, its verb, or its retraction → leaving `Dismissed`; its fact said again → standing, whole clock. held: clock or put-away → leaving `Tucking`; turned to risk → no clock. risk: put-away → leaving `Tucking`; calmed → held, whole clock. any kept row: its last owner gone → leaving `Dismissed`. |
| **leaving** | in the frame, exiting | exit played, or its frame lost to a modal → gone, or folded when `Tucking`. `Expired` and a hand arrives → standing, whole clock. plain and said again → standing. `Dismissed` and an owner returns → standing. turned to risk → standing. a put-away never turns `Dismissed` into `Tucking`. |
| **folded** | as the bead | bead → every folded row of the room stands, whole clocks. owner gone → gone. turned to risk → standing. |

the [model](models/Foot.tla) has two plain rows, two kept rows whose owners turn risk on and off, a hand, a modal and seven acts of the world, with fair clocks and exits. tlc 2026.12.06 on the dev host checked 13,802 distinct states (116,203 generated, depth 13). each weight keeps to its own phases and exits (`Legal`); nothing stands or stays folded without an owner to end it (`Owned`); and once the world rests every plain row has left, every row not at risk has left the frame, and what is folded is in reach unless a risk still stands (`Settles`).

`Clear` (the bead and a frame never share ground) and `Quiet` (under a modal the foot is empty) also hold, but by definition: what is drawn is a function of the room's rows, which is the point of rule 4. their evidence is a mutation. with the prototype's first arrangement (the bead always drawn, the frame keeping the inline end it took on mounting) `Clear` fails in four steps: a plain row stands, a held row joins it, the held row's clock folds it, and a bead appears under a frame that stands hard by the disc. the prototype avoided this with a held row that waited to fold until it stood alone, which is a fourth phase and an exit atomic across rows. a second mutation removes the guard in `leave` (`stage.ts:256`) and `Owned` fails: a kept row's owner goes, a put-away turns its dismissal into a fold, and a row nobody can end sits in the bead.

the model abstracts wall time, several rooms and a row changing rooms (a dock mounting, the disc unmounting), succession (a plain row replacing the plain row beneath it), handoff between owners, speech, and a risk row's place in a modal's room. the journeys cover those.

## contracts

**stage** (`components/feedback/stage.ts`, the functional core; timers and listeners stay in `connect` and `settle`'s shell).

```ts
export type Anchor = { kind: "Root" } | { kind: "Foot" } | { kind: "Pane"; paneId: string } | { kind: "Modal"; layer: Layer };
export type World = { modal: Layer | null; inView: ReadonlySet<string>; panes: ReadonlySet<string>; active: string | null; single: boolean;
  foot: boolean;                  // a foot room is registered
  docks: ReadonlySet<string> };   // panes with a room registered with floor false
export function anchorOf(row: Row, world: World): Anchor | null {
  if (world.modal) return row.weight === "Risk" || row.modal === world.modal ? { kind: "Modal", layer: world.modal } : null;
  const paneId = world.single ? world.active
    : row.address.kind === "Pane" && world.inView.has(row.address.paneId) ? row.address.paneId : null;
  if (world.foot && !(paneId !== null && world.docks.has(paneId))) return { kind: "Foot" };
  return paneId !== null && world.panes.has(paneId) ? { kind: "Pane", paneId } : { kind: "Root" };
}
export type SlipView = { id: number; row: Row; leaving: Leaving | null; replaced: Line | null;
  clock: { life: number; remaining: number; running: boolean } | null };   // read at settle, so `remaining` is as of now
export type Feel = "Tick" | "Knock";
export function createStage(deps: { feel: (kind: Feel) => void }): Stage;
```

- `lifetime` implements rule 6 and stays private; the view carries the clock.
- `Room` keeps the `floor` it was registered with. a foot room is pruned from the view when empty and hosts no live region, like a pane room. `reachable` finds it like any room.
- `feel` is called once after `settle`'s speech pass, for the rows that pass marked spoken that are not folded, when `!document.hidden`.
- deleted: `tuck`; `TYPING_PAUSE_MS`, `TYPING_WAIT_MS`, `typing`, `typed`, `pause`, the `yields` clause, `Slip.raised`, the `input` and `focusout` listeners, `StageView.typing`, and the `pause()` in `workspace`. `Slip.shown` stays: it orders arrivals.
- unchanged: `say`, `hold`, `own`, `dismiss`, `sweep`, `restore`, `gone`, `holdRoom`, `releaseRoom`, `anchor`, `workspace`, `delivered`, `connect`, and every producer (`useOutcome`, `<Hold>`). no call site of `say` or `hold` changes except the two in rule 7.

**presentation** (`components/feedback/Slips.tsx`, `Slips.module.css`).

```ts
export function StageAnchor(props:
  | { kind: "Root" } | { kind: "Foot" }
  | { kind: "Pane"; paneId: string; floor: true }
  | { kind: "Pane"; paneId: string; below?: HTMLElement | null }   // a brow
  | { kind: "Modal"; panel: HTMLElement | null; content: RefObject<HTMLElement | null>; motionElement?: RefObject<HTMLElement | null> }): ReactNode;
```

- a brow draws its own box: absolute, the full inline size of its dock, no height, at the dock's block start. its dock must be positioned. callers write one element and no wrapper.
- the foot anchor registers no projection (`registerStageAnchor`) and its group uses neither `--stage-floor` nor percentages of its 48px parent. the frame is `max-content` wide, at most `min(22rem, 100vw − max(16px, var(--viewport-safe-right)) − 53px − max(8px, var(--viewport-safe-left)))`, with `inset-inline-end: calc(100% + 5px)`.
- `Room` renders `slips.length > 0 ? <Frame/> : tucked.length > 0 ? <Bead/> : null`. `Tab` becomes `Bead`; its press-cancel logic stays. `Room.target` gives the foot the root's focus home (`findActivePaneLandmarkFocusTarget`), so escape on the bead and a withdrawn control have somewhere to go.
- `Frame` is the shell: the scroller with the rows, then the put-away control, in that tab order. the three-row cap and its hold logic move to the scroller. `Slip` loses its close and tuck buttons and wraps each verb, so the underline needs nothing of `Fact.tsx`.
- the underline is one web animation on the first verb's wrapper, set in a layout effect from `clock`: duration `life`, `currentTime = life − remaining`, paused unless `running`.
- `useSwipe` gains the inline axis and the tap of rule 5. it stays touch-only.
- one skin for every room. room kinds differ only in where the group stands: foot as above; pane, root and modal as shipped, less the reserved tab slot (`--stage-tab-width`). `ModalAnchor.fits` uses 44 + 24 wide and 42 + 26 tall.
- deleted: `data-typing` and its rules, the `@media (any-pointer: coarse)` block, `.close`, `.tab`, the held-stripe, the 600 ms fade.

**shell.**

- `NexusButton` mounts `<StageAnchor kind="Foot" />` inside `.nexusWrapper`, after the button, so the foot shares the disc's box, layer and offsets by construction. chrome retreat applies to the button, as today; one rule in `Switchboard.module.css`, keyed on the button's `data-mobile-chrome-visibility`, hides the foot's bead with it. its chip (`chip` state, `.toast`, `SWIPE_CHIP_MS`) is deleted; `onSwipe` returns nothing, and `Nexus.tsx` says `last pane`, `first pane` or the landed pane's title.
- while the disc is unmounted (`Nexus.tsx:18`, the switchboard opening before hydration) there is no foot and rows stand in the pane's room. once the switchboard stands it is a modal, and the foot draws nothing.
- `viewport.tsx` writes one more root property in `measure`, `--stage-keyboard-inset` (`stageKeyboardPx`). the foot's group stands at `max(3px, var(--stage-keyboard-inset) − var(--mobile-nexus-bottom-offset) − 4px)` above the wrapper's floor. android and firefox resize the layout viewport, so the term is zero there and the foot simply rides with the disc.
- `registerBottomSurface("Nexus", …)` and every content clearance are untouched.
- `LocalOutline.tsx:261–266` becomes one `<Announcement level="Polite">` with one occurrence per `announcementId`.

**docks.** `DocumentReader` mounts a brow in its status stack while the stack is in the phone's overlay composition (`data-reader-overlay`) and a `ResizeObserver` reports its content box taller than zero. off the phone the stack stands in flow at the reader's head, inside a clip, and takes no brow. `SelectionDock` mounts one in `.mobileComposer`, which becomes `position: relative`. `Librarian` drops its `.composerAnchor` wrapper. both new brows take `usePaneRuntime()?.paneId` and mount nothing without one. `scrollport.ts` stops writing `--reader-feedback-occlusion-bottom` on the pane row (`:89`, `:297`; it is nonzero only in the overlay composition) and `--stage-floor` loses the term; the port's own property stays.

**native.**

```ts
// lib/native/client.ts — no bridge, no effect; a refused op's rejection is caught and dropped.
export function haptic(kind: "Tick" | "Knock"): void;
```

`AppBridge.kt` gains `"haptic"`: `performHapticFeedback`, `Tick` → `CLOCK_TICK`, `Knock` → `REJECT` from api 30 and `LONG_PRESS` below, an unknown kind throws, the reply is empty. no permission, no `navigator.vibrate`. `FeedbackProvider` constructs the stage with it: `useState(() => createStage({ feel: haptic }))`.

## boundaries

ranks: a ∥ b, then c, then d, then e, then f, then g. prs of one rank share no file. a pr may edit another's file; every such crossing is named. each pr leaves typecheck, lint, `check-icons` and the android bundle green, and the product coherent: after c the new grammar stands in the shipped places; after e it stands at the foot. the owner signed the three revisions before c started.

an in-flight [player stow](player-stow.md), not on main, also edits `NexusButton.tsx`, `Switchboard.module.css`, `Nexus.tsx` and `viewport.tsx`; the two land independently and the second resolves those files. its ring lives in the disc's 3px margin and the foot begins 8px from the face. [bottom-docks-lifted-above-nexus](issues/bottom-docks-lifted-above-nexus.md) proposes seating the disc in a dock's foot row; rule 3 holds either way, and if it lands the outline command row becomes a dock and mounts a brow.

| pr | owns | output |
| --- | --- | --- |
| **a. silence** | `components/notes/LocalOutline.tsx` | rule 7's announcements. |
| **b. clocks** | `components/feedback/stage.ts`; crossing: `Slips.tsx:289,308,343,357,398` and `Slips.module.css:100,105` (c), the `typing` prop and its two rules | rule 6, `SlipView.clock`, the typing machinery deleted. |
| **c. grammar** | `components/feedback/{Slips.tsx,Slips.module.css}`, `lib/ui/icons.tsx`; crossing: `stage.ts` (b), `tuck` deleted | row, frame, signs, bead, put-away, underline, rules 4, 5 and 9, on every platform. |
| **d. docks** | `lib/documentReader/{DocumentReader.tsx,scrollport.ts}`, `app/(authenticated)/media/[id]/{SelectionDock.tsx,media.module.css}`, `components/chat/{Librarian.tsx,ChatSurface.module.css}`; crossing: `Slips.tsx` and `Slips.module.css` (c), the brow's box and the `--stage-floor` term | rule 3. independent of the foot: rooms already prefer a pane's latest anchor. |
| **e. foot** | `components/switchboard/{NexusButton.tsx,Switchboard.module.css}`, `components/nexus/Nexus.tsx`, `lib/nexus/policy.ts`, `lib/mobileShell/viewport.tsx`; crossing: `stage.ts` (b) for `Foot`, `World.foot`, `World.docks`, `Room.floor`, `anchorOf`; `Slips.tsx` and its css (c) for the foot anchor, its focus home and rule 2 | rules 1 and 2; the chip deleted. |
| **f. feel** | `lib/native/client.ts`, `components/feedback/Feedback.tsx`, android `AppBridge.kt`; crossing: `stage.ts` (b) for `feel` | rule 8. separable: cutting it changes nothing else. needs an apk release. |
| **g. close** | `docs/` | issues updated, temporary journeys deleted. |

dependencies run one way: producers → `Feedback.tsx` → `stage.ts`; `Slips.tsx` → `stage.ts`; shell and docks → `StageAnchor`. `stage.ts` imports nothing new and learns of the hand only through `feel`.

## proof and delivery

1. **red.** on macbook, with dev-server's detached rehearsal script and a synthetic account, record journeys 1–8 and 10 failing on the baseline. a broken fixture is inconclusive.
2. **green.** land a–f. every journey passes on firefox at 390×844 and on a paired webview; journeys 1, 5, 7 and 9 pass once on the installed phone.
3. **refactor.** report runtime lines and branch sites before and after for `stage.ts` (503, 96), `Slips.tsx` (529, 102), `Slips.module.css` (289), `NexusButton.tsx` (145, 26) and the touched sites elsewhere: negative in sum, reported either way. time each rule-10 input from the input event to the first frame that shows its result, five warm samples per platform, the typing case included. **every sample ≤ 400 ms.** report host, build and worst sample.
4. **finish.** land g. hash and reopen named red, green, post-refactor and timing evidence outside scratch. delete the temporary journeys after the final candidate passes. keep the model and this table. deployment and the apk release are separate decisions.

| journey | observable pass |
| --- | --- |
| 1. the foot | on a phone, in a pane without a dock, outdent a top-level line: the row stands with its block end on the disc face's and its inline end 8px from it, within 400 ms. no element outside the foot changes box. it leaves by rule 6 within 100 ms of the computed time. every box is the same with a coarse pointer emulated and not. |
| 2. typing | type without pause and paste a file mid-word: the refusal is drawn at full opacity within 400 ms while keys continue, and leaves on its clock while they still do. |
| 3. silence | move a line up, indent, cut: no frame mounts; the outline's live region carries each announcement once. |
| 4. turns | lose a save's reply: a † row stands, then folds, and a † bead stands in the frame's place. raise a plain row: the bead is gone and the frame stands there; it leaves and the bead is back. tap the bead: the row stands. fail a save: ‡, which outlasts 30 s; put it away: a ‡ bead counting 2. resolve an owner while folded: the count drops. sampled every frame, a frame and a bead are never both in a room. |
| 5. hands | touch tap outside a verb: gone within 150 ms. push toward the disc, and down: gone. press 600 ms and lift: it stands and its clock resumes. `undo` stands 8 s at least, its underline reaches nothing within 100 ms of the row leaving, a hold included, and it runs and closes its row. mouse hover holds and paints the control, which covers no verb; click puts away; text in the frame selects. on touch the control is never painted and takes no tap. escape puts away; `mod+.` reaches; escape on the bead returns focus to the pane. |
| 6. docks | in chat a notice stands on the composer's brow. in a phone reader whose status strip stands, on the strip's brow, chrome shown and hidden, its box unclipped and every strip verb hit-testable. with a selection open, on the band's brow. in a plain pane a two-verb row rises from the foot over text only. on desktop a reader with a strip stands its notices where the baseline did. |
| 7. shell | with the outline keyboard up the foot stands beside the disc above the accessory row; with the player up, above the player. raising, folding and leaving change no box of the reader, the player or the chrome, and reveal no chrome. hiding chrome hides the bead and no frame. |
| 8. modal | fail inside an open sheet: the notice stands in the modal's room in the new grammar. a pane row raised behind the sheet draws nothing until it closes, then stands at the foot. a risk moves to the sheet. with the switchboard open the foot draws nothing. |
| 9. feel | in the paired webview the page posts one `haptic` frame to the bridge per occurrence: `Tick` for a refusal, `Knock` for an unsettled and an at-risk row, none for put-away, the bead, a folded row's new attempt, or a hidden document. on the installed phone the two are told apart by hand. |
| 10. swipe | swipe the disc onto a pane without a dock: its title stands at the foot; a second such swipe replaces it in place; at the edge it says `last pane`. landing on chat, the title stands on the composer's brow. no `.toast` exists. |
| 11. presentation | press, study, solar; 320px; text at 200% (no word broken, every verb reachable); reduced motion; forced colours; a screen-reader pass of journeys 1, 4 and 5. |
| 12. desktop | pane, root and modal rooms stand their frames where the baseline did, in the new grammar; the bead in the frame's place with no reserved slot; a refusal raised while typing is drawn at once. |

## decisions and their costs

- **the bead and the frame take turns.** this departs from the approved prototype, where a frame stood beside the bead at a second offset and a held row waited to fold. cost: while anything stands the folded count is unseen, and under a standing risk a folded row is two gestures away.
- **one put-away per frame.** cost: one row of several cannot be closed alone, on desktop too, and putting away a mixed frame closes an `undo` with it.
- **a tap puts away.** as approved. cost: a near miss on a verb closes its row. the verb's slop is the mitigation; swipe-only was the alternative and leaves a standing risk with no evident exit.
- **docks keep a second place** (owner). chat, a phone reader showing its strip and an open selection do not use the foot. a swipe that lands on such a pane names it on the brow.
- **two docks in one pane:** the later-mounted brow wins. a selection opened under a standing strip puts notices on the band's brow, where a tall one can cover the strip. ordering brows by position needs a layout read in the core.
- **typing stops nothing.** cost: on desktop a frame can stand over the line being typed for its clock, at full opacity, and a notice that arrives mid-sentence may leave unread. kept rows fold and stay reachable; the outline's chatter is gone.
- **shorter clocks for bare sentences.** a 25-character refusal stands 3.5 s where it stood 5; a 55-character one, 5.3 s. a press still holds.
- **verb rows keep the shipped 8 s floor.** this departs from the prototype's bare "a verb adds 4 s" at the short end. a screen reader's reading focus holds no clock, now or before ([issue](issues/feedback-device-accessibility-qualification.md)), so an `undo` must not come due sooner than it does today.
- **the swipe's pane name stands by the reading clock,** 2.5 s for a short title, not the prototype's 0.9 s or the chip's 0.6 s. a shorter clock is a fourth weight.
- **feel follows weight, not meaning.** a landed swipe and a refusal tick alike. telling yes from no needs a tone on `say` and a pass over its ~170 call sites.
- **the bead retreats with the disc,** as approved. cost: in a reader with its chrome hidden a folded row, an at-risk one included, is unseen until the chrome returns.
- **desktop uses the new grammar.** the owner signed the desktop frames along with the bead's turns and the verb floor.
- **ios's overlay keyboard is handled by one css expression and is not qualified.** no ios device is in the matrix.
- **the 5× cut is not met.** this is a small net deletion, by my estimate under 100 lines of 1,466. the remainder is owners, handoff, speech and modal placement, which earn their size and are out of scope.
- **an apk older than f feels nothing** and fails nothing.
- **deleting the journeys** gives up continuous coverage of them.

## non-goals

modal placement and the tall sheet ([issue](issues/phone-slip-covers-reopened-sheet.md) stays open); where docks and the disc rest ([issue](issues/bottom-docks-lifted-above-nexus.md)); which acts earn a notice; os notifications ([issue](issues/card-reminder-notification-says-only-cards-due.md)); in-flow feedback (`Fact`, `Ruling`); the stage's owners, handoff and speech; the disc's own behaviour; desktop placement; sound; a notice history; a user setting for notice time; ios haptics.

## amendments

- reauthoring, 2026-10-10, "simpler toasts that keep pause and persistent notices": kept. pause is a press or a hover, no longer typing. persistence is the bead.
- reauthoring, 2026-11-02, dialog slips: unchanged. rule 3 applies its "clear fixed action controls" to panes.
- [android-webview-fine-pointer-targets](issues/android-webview-fine-pointer-targets.md): the stage's share is resolved by rule 9; the record stays for other controls.
- [feedback-device-accessibility-qualification](issues/feedback-device-accessibility-qualification.md): `NexusButton.tsx` joins its owners; journey 7 on the installed phone is its remaining observation.
- [feedback-notice-compresses-enlarged-text](issues/feedback-notice-compresses-enlarged-text.md): journey 11 covers slips; the in-flow part stays.

## owner answers, 2026-12-09

1. approved the prototype; desktop takes the clocks and the silence, not the place; daggers, not `?` and `!`; os notifications are a separate change.
2. a pane's notices stand on its dock's brow, not over the dock and not capped to the band.
3. one grammar everywhere.
4. haptics ship in this cut, as its last pr.
5. signed the bead and frame taking turns, the eight-second verb floor, and the new desktop frames.

## review

an independent opus reviewer read the code against this document once and ran nothing. two blockers, nine majors, ten minors.

- **blockers, both folded.** a reader brow on desktop would have moved notices to the reader's head and into a clip (hence the overlay-only brow and the desktop case in journey 6). the underline could not be built from a total lifetime (hence `SlipView.clock` and a row-owned line).
- **majors, all folded:** the foot's missing focus home; projection lifting the foot above the disc; widths resolving against a 48px box; a brow with no box in a flex row and an unowned stylesheet; the coarse-pointer control minimum defeating rule 9; a put-away control that would scroll, clip and cover a verb; a swipe that lands on a dock; `Clear` and `Quiet` holding by definition, and a model move the code never makes (the model now turns risk on and off and repeats a fact). one was answered differently from its proposed fix: for the shorter verb clocks the reviewer offered detecting a screen reader's focus; the shipped floor is kept instead, because that focus is not observable from the page.
- **minors,** folded except one: two docks in one pane keep mount order, stated above as a cost.
