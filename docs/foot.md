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

1. **place.** `anchorOf` decides, in this order. the top modal draws risks and notices from its own layer. notices from the pane or a different layer wait. where a foot exists and the row's pane has no dock: the foot. otherwise as today. a foot exists exactly where the disc is mounted, so desktop, share capture and the public reader keep their rooms.
2. **the foot** is the disc's own box. the frame's block end is the face's; its inline end is 8px from the face; its inline start never passes 8px from the far safe edge. it reserves no space and moves no content. a frame does not retreat with chrome; the bead does, with the disc. under an overlay keyboard that covers the disc it stands 8px above the keyboard.
3. **docks.** a dock is a full-width control at a pane's floor. it mounts one brow, a pane anchor at its top edge, and that pane's notices stand there. the list is closed: the chat composer, on every platform, as shipped; and on a phone the reader's status stack while it has content, and the selection band. a new dock adds one line.
4. **turns.** in every room the bead is drawn only while no frame is, in the frame's place. so feedback never shoves or overlaps feedback, and a frame has one inline end for its whole life.
5. **hands.** one put-away per frame: plain rows close, kept rows fold. it is the control, escape, a touch that lifts within 4px and 300 ms outside a verb, or a touch pushed down or toward the inline end past the existing thresholds. the stationary tap completes the put-away in one settlement. the other gestures play the exit. a press or a hover holds every clock in the frame, and a longer touch that lifts in place leaves it standing. a plain row's verb closes its row once run. `mod+.` reaches the room. focus leaves a frame for its origin, as today.
6. **clocks.** with `read = 2000 + 60 × characters` of the sentence: plain stands `clamp(read, 2500, 7000)` ms; with a verb, 4000 more, never under 8000 or over 10000. held stands `clamp(read, 4000, 8000)`, then folds. risk has none. a clock runs only while its row stands in a room, in a visible document, with no hold on its frame, as today. typing no longer stops it.
7. **silence.** typing defers nothing and dims nothing. outline announcements go to a live region and never to the stage. the disc's swipe names its landing through `say`.
8. **feel.** each occurrence the stage speaks for a row it draws is felt once: `Tick` for plain, `Knock` for kept, the heavier when several land together. one that arrives in a hidden document is dropped, not deferred. a folded row's new attempt is spoken as today and not felt. folding, unfolding and exits are silent to the hand.
9. **one size.** no pointer media query in the stage or its css, and the frame sets its controls' boxes itself (verbs 40px tall and 44px wide at least, 44px targets by hit slop), over `Control.module.css`'s coarse-pointer minimum.
10. **the 400 ms rule.** every input reaches its first correct, usable result within 400 ms: an act → its notice drawn where rule 1 puts it; put-away → frame gone; bead → rows standing and operable; verb → its effect begun and the row closing. news raised behind a modal it does not belong to waits for the modal, as today; that is not an input's result.

## the machine

a row's life in one room. typing no longer holds back a row. the stationary tap folds or removes the row in the same step as its put-away, subject to the same exit rules as the animated actions. the bead and frame take turns under rule 4.

| phase | drawn | ends |
| --- | --- | --- |
| **standing** | in the frame | plain: clock → leaving `Expired`; put-away, its verb, or its retraction → leaving `Dismissed`; its fact said again → standing, whole clock. held: clock or put-away → leaving `Tucking`; turned to risk → no clock. risk: put-away → leaving `Tucking`; calmed → held, whole clock. any kept row: its last owner gone → leaving `Dismissed`. |
| **leaving** | in the frame, exiting | exit played, or its frame lost to a modal → gone, or folded when `Tucking`. `Expired` and a hand arrives → standing, whole clock. plain and said again → standing. `Dismissed` and an owner returns → standing. turned to risk → standing. a put-away never turns `Dismissed` into `Tucking`. |
| **folded** | as the bead | bead → every folded row of the room stands, whole clocks. owner gone → gone. turned to risk → standing. |

in `stage.ts`, an absent slip is gone, `row.tucked` is folded, and a slip
with a `leaving` reason is leaving. the remaining slips are standing. a
standing slip can wait without a room. `anchorOf` assigns its room and
`settle` decides whether its clock can run. pointer, press and focus holds all
correspond to the model's hand. `Room` draws the frame or the bead from that
room's view.

the [model](models/Foot.tla) has two plain rows, two kept rows whose owners turn risk on and off, a hand, a modal and seven acts of the world, with fair clocks and exits. the macbook run of the immediate-tap model checked 13,802 distinct states (124,659 generated, depth 13). each weight keeps to its own phases and exits (`Legal`); nothing stands or stays folded without an owner to end it (`Owned`); and once the world rests every plain row has left, every row not at risk has left the frame, and what is folded is in reach unless a risk still stands (`Settles`).

`Clear` (the bead and a frame never share ground) and `Quiet` (under a modal the foot is empty) also hold, but by definition: what is drawn is a function of the room's rows, which is the point of rule 4. their evidence is a mutation. with the prototype's first arrangement (the bead always drawn, the frame keeping the inline end it took on mounting) `Clear` fails in four steps: a plain row stands, a held row joins it, the held row's clock folds it, and a bead appears under a frame that stands hard by the disc. the prototype avoided this with a held row that waited to fold until it stood alone, which is a fourth phase and an exit atomic across rows. a second mutation removes the guard in `stage.ts`'s `leave` and `Owned` fails: a kept row's owner goes, a put-away turns its dismissal into a fold, and a row nobody can end sits in the bead.

the model abstracts wall time, several rooms and a row changing rooms (a dock mounting, the disc unmounting), succession (a plain row replacing the plain row beneath it), handoff between owners, speech, and a risk row's place in a modal's room. the journeys cover those.

the clock's clamp gives the reading bounds for every sentence. each settle
starts a timer only for a visible, standing, unheld row in a mounted room and
subtracts elapsed run time when stopping it. the underline uses that same
remaining time. the speech pass marks each attempt before delivering a pulse,
so another settle cannot replay it. the pass reduces simultaneous arrivals to
one pulse, with `Knock` winning, and consumes hidden arrivals without a pulse.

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
export type SweepMotion = "Animated" | "Immediate";
export function createStage(deps: { feel: (kind: Feel) => void }): Stage;
```

- `lifetime` implements rule 6 and stays private; the view carries the clock.
- `Room` keeps the `floor` it was registered with. a foot room is pruned from the view when empty and hosts no live region, like a pane room. `reachable` finds it like any room.
- `feel` is called once after `settle`'s speech pass, for the rows that pass marked spoken that are not folded, when `!document.hidden`.
- deleted: `tuck`; `TYPING_PAUSE_MS`, `TYPING_WAIT_MS`, `typing`, `typed`, `pause`, the `yields` clause, `Slip.raised`, the `input` and `focusout` listeners, `StageView.typing`, and the `pause()` in `workspace`. `Slip.shown` stays: it orders arrivals.
- `sweep(room, motion)` puts away all standing rows in one settlement. `Immediate` completes their exits in the same settlement and applies the same guard to ownerless rows. `Animated` leaves completion to the existing animation handler.
- `say` accepts the initiating modal or the page, alongside the pane address. `useOutcome` binds the rendered layer. a controller outside its dialog binds the exact layer at admission and asynchronous owners retain that outcome with their command. a `Hold` takes its mounted owner's layer or the exact layer supplied by an account-owned command. `topModal` decides exposure when the stage settles.
- unchanged stage contracts: `own`, `dismiss`, `restore`, `gone`, `holdRoom`, `releaseRoom`, `anchor`, `workspace`, `delivered`, and `connect`.

**presentation** (`components/feedback/Slips.tsx`, `Slips.module.css`).

```ts
export function StageAnchor(props:
  | { kind: "Root" } | { kind: "Foot" }
  | { kind: "Pane"; paneId: string; floor: true }
  | { kind: "Pane"; paneId: string; below?: HTMLElement | null }   // a brow
  | { kind: "Modal"; panel: HTMLElement | null; content: RefObject<HTMLElement | null>; motionElement?: RefObject<HTMLElement | null> }): ReactNode;
```

- a brow draws its own box: absolute, the full inline size of its dock, no height, at the dock's block start. its dock must be positioned. callers write one element and no wrapper. the optional `below` element receives the notice clearance; the compact chat uses it to lift its jump-to-latest control while the composer stays fixed.
- the foot anchor registers no projection (`registerStageAnchor`) and its group uses neither `--stage-floor` nor percentages of its 48px parent. the frame is `max-content` wide, at most `min(22rem, 100vw − max(16px, var(--viewport-safe-right)) − 53px − max(8px, var(--viewport-safe-left)))`, with `inset-inline-end: calc(100% + 5px)`.
- `Room` renders `slips.length > 0 ? <Frame/> : tucked.length > 0 ? <Bead/> : null`. `Tab` becomes `Bead`; its press-cancel logic stays. `Room.target` gives the foot the root's focus home (`findActivePaneLandmarkFocusTarget`), so escape on the bead and a withdrawn control have somewhere to go.
- `Frame` is the shell: the scroller with the rows, then the put-away control, in that tab order. the three-row cap and its hold logic move to the scroller. `Slip` loses its close and tuck buttons and wraps each verb, so the underline needs nothing of `Fact.tsx`.
- the underline is one web animation on the first verb's wrapper, set in a layout effect from `clock`: duration `life`, `currentTime = life − remaining`, paused unless `running`.
- `useSwipe` gains the inline axis and the tap of rule 5. it stays touch-only. the frame owns a touch on its noninteractive body without taking editor focus, and the outline's outside-press handler keeps its accessory published for that gesture.
- one skin for every room. room kinds differ only in where the group stands: foot as above; pane, root and modal as shipped, less the reserved tab slot (`--stage-tab-width`). `ModalAnchor.fits` uses 44 + 24 wide and 42 + 26 tall.
- deleted: `data-typing` and its rules, the `@media (any-pointer: coarse)` block, `.close`, `.tab`, the held-stripe, the 600 ms fade.

**shell.**

- `NexusButton` mounts `<StageAnchor kind="Foot" />` inside `.nexusWrapper`, after the button, so the foot shares the disc's box, layer and offsets by construction. chrome retreat applies to the button, as today; one rule in `Switchboard.module.css`, keyed on the button's `data-mobile-chrome-visibility`, hides the foot's bead with it. its chip (`chip` state, `.toast`, `SWIPE_CHIP_MS`) is deleted; `onSwipe` returns nothing, and `Nexus.tsx` says `last pane`, `first pane` or the landed pane's title.
- while the disc is unmounted (`Nexus.tsx:18`, the switchboard opening before hydration) there is no foot and rows stand in the pane's room. once the switchboard stands it is a modal, and the foot draws nothing.
- `viewport.tsx` writes one more root property in `measure`, `--stage-keyboard-inset` (`stageKeyboardPx`). the foot's group stands at `max(3px, var(--stage-keyboard-inset) − var(--mobile-nexus-bottom-offset) − 4px)` above the wrapper's floor. android and firefox resize the layout viewport, so the term is zero there and the foot simply rides with the disc.
- `registerBottomSurface("Nexus", …)` and every content clearance are untouched.
- `LocalOutline.tsx:261–266` becomes one `<Announcement level="Polite">` with one occurrence per `announcementId`. the pending outline input reports a successful indent after its confirmed local receipt to the same owner, which words the announcement. a superseding input or pane change revokes the lease for that announcement.
- a browser-owned link's click, enter or middle click closes a plain row and restores its source focus. a workspace-owned link that transfers focus leaves it at its destination. `VerbControl` reports which behavior ran.

**docks.** the hosted reader supplies a brow through the view's optional `brow` slot. `DocumentReader` mounts it in its status stack while the stack is in the phone's overlay composition (`data-reader-overlay`) and a `ResizeObserver` reports its content box taller than zero. off the phone the stack stands in flow at the reader's head, inside a clip, and takes no brow. `SelectionDock` mounts one in `.mobileComposer`, which becomes `position: relative`. `Librarian` drops its `.composerAnchor` wrapper. the hosts supply brows only for a pane. the public reader supplies none. `scrollport.ts` stops writing `--reader-feedback-occlusion-bottom` on the pane row (`:89`, `:297`; it is nonzero only in the overlay composition) and `--stage-floor` loses the term; the port's own property stays.

**native.**

```ts
// lib/native/client.ts — no bridge, no effect; a refused op's rejection is caught and dropped.
export function haptic(kind: "Tick" | "Knock"): void;
```

`AppBridge.kt` gains `"haptic"`: `performHapticFeedback`, `Tick` → `CLOCK_TICK`, `Knock` → `REJECT` from api 30 and `LONG_PRESS` below, an unknown kind throws, the reply is empty. no permission, no `navigator.vibrate`. `FeedbackProvider` constructs the stage with it: `useState(() => createStage({ feel: haptic }))`.

## boundaries

ranks: a ∥ b, then c, then d, then e, then f, then g. prs of one rank share no file. a pr may edit another's file; every such crossing is named. each pr leaves typecheck, lint, `check-icons` and the android bundle green, and the product coherent: after c the new grammar stands in the shipped places; after e it stands at the foot. the owner signed the three revisions before c started.

the parallel player stow worktree's `docs/player-stow.md` also covers `NexusButton.tsx`, `Switchboard.module.css`, `Nexus.tsx` and `viewport.tsx`; the two land independently and the second resolves those files. its ring lives in the disc's 3px margin and the foot begins 8px from the face. `docs/issues/bottom-docks-lifted-above-nexus.md` in the original worktree proposes seating the disc in a dock's foot row; rule 3 holds either way, and if it lands the outline command row becomes a dock and mounts a brow.

| pr | owns | output |
| --- | --- | --- |
| **a. silence** | `components/notes/LocalOutline.tsx`, `lib/notes/{outlineController,outlinePending}.ts` | rule 7's announcements. |
| **b. clocks** | `components/feedback/stage.ts`; crossing: `Slips.tsx:289,308,343,357,398` and `Slips.module.css:100,105` (c), the `typing` prop and its two rules | rule 6, `SlipView.clock`, the typing machinery deleted. |
| **c. grammar** | `components/feedback/{Fact.tsx,Slips.tsx,Slips.module.css}`, `lib/ui/icons.tsx`; crossing: `stage.ts` (b), `tuck` deleted | row, frame, signs, bead, put-away, underline, rules 4, 5 and 9, on every platform. |
| **d. docks** | `lib/documentReader/{DocumentReader.tsx,scrollport.ts}`, `app/(authenticated)/media/[id]/{SelectionDock.tsx,media.module.css,Transcript.tsx}`, `app/(authenticated)/x/captures/[id]/CapturePaneBody.tsx`, `components/chat/{Librarian.tsx,ChatSurface.module.css}`; crossing: `Slips.tsx` and `Slips.module.css` (c), the brow's box and the `--stage-floor` term | rule 3. independent of the foot: rooms already prefer a pane's latest anchor. |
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
| 11. presentation | press, study, solar; 320px; text at 200% (no word broken, every verb reachable); reduced motion; forced colours. |
| 12. desktop | pane, root and modal rooms stand their frames where the baseline did, in the new grammar; the bead in the frame's place with no reserved slot; a refusal raised while typing is drawn at once. |

## decisions and their costs

- **the bead and the frame take turns.** this departs from the approved prototype, where a frame stood beside the bead at a second offset and a held row waited to fold. cost: while anything stands the folded count is unseen, and under a standing risk a folded row is two gestures away.
- **one put-away per frame.** cost: one row of several cannot be closed alone, on desktop too, and putting away a mixed frame closes an `undo` with it.
- **a tap puts away.** as approved. cost: a near miss on a verb closes its row. the verb's slop is the mitigation; swipe-only was the alternative and leaves a standing risk with no evident exit.
- **docks keep a second place** (owner). chat, a phone reader showing its strip and an open selection do not use the foot. a swipe that lands on such a pane names it on the brow.
- **two docks in one pane:** the later-mounted brow wins. a selection opened under a standing strip puts notices on the band's brow, where a tall one can cover the strip. ordering brows by position needs a layout read in the core.
- **typing stops nothing.** cost: on desktop a frame can stand over the line being typed for its clock, at full opacity, and a notice that arrives mid-sentence may leave unread. kept rows fold and stay reachable; the outline's chatter is gone.
- **shorter clocks for bare sentences.** a 25-character refusal stands 3.5 s where it stood 5; a 55-character one, 5.3 s. a press still holds.
- **verb rows keep the shipped 8 s floor.** this departs from the prototype's bare "a verb adds 4 s" at the short end. a screen reader's virtual focus can leave the clock running ([issue](issues/feedback-device-accessibility-qualification.md)), so an `undo` must not come due sooner than it does today.
- **the swipe's pane name stands by the reading clock,** 2.5 s for a short title, not the prototype's 0.9 s or the chip's 0.6 s. a shorter clock is a fourth weight.
- **feel follows weight, not meaning.** a landed swipe and a refusal tick alike. telling yes from no needs a tone on `say` and a pass over its ~170 call sites.
- **the bead retreats with the disc,** as approved. cost: in a reader with its chrome hidden a folded row, an at-risk one included, is unseen until the chrome returns.
- **desktop uses the new grammar.** the owner signed the desktop frames along with the bead's turns and the verb floor. removing the old tab's reserved slot shifts the center of a wide frame 28px within the same room.
- **ios's overlay keyboard is handled by one css expression and is not qualified.** no ios device is in the matrix.
- **runtime grew by 150 lines across the touched files.** the gesture, scroll and clock presentation account for most of the growth. the stage's ownership, handoff and speech stay in scope only where a rule changes them.
- **an apk older than f feels nothing** and fails nothing.
- **deleting the journeys** gives up continuous coverage of them.

- **a scrollable frame keeps native vertical panning.** tapping or pushing toward the inline end still puts it away. a downward push reliably dismisses a frame that fits.
- **a stationary tap has an immediate exit.** swipes, escape and the control retain the animation. a tap's fold and bead appear in the same settlement, without waiting for a webview animation callback.
- **a word wider than a full line can break.** at 320px and 200% text, this keeps the entire sentence readable and its verbs reachable.
- **a pane's brow has to mount before it owns a notice.** a cold chat body can show the swipe name at the foot while loading, then take the same notice onto its composer.
- **modal attribution follows the operation or holder.** async replies retain the initiating layer even after it closes. a result from a closed layer can stand in its pane or workspace once the modal stack clears. risk still goes to the top modal.

## non-goals

modal placement and the tall sheet ([issue](issues/phone-slip-covers-reopened-sheet.md) stays open); where docks and the disc rest; which acts earn a notice; os notifications ([issue](issues/card-reminder-notification-says-only-cards-due.md)); in-flow feedback (`Fact`, `Ruling`); the stage's owners, handoff and speech; the disc's own behaviour; desktop placement; sound; a notice history; a user setting for notice time; ios haptics.

## amendments

- reauthoring, 2026-10-10, "simpler toasts that keep pause and persistent notices": kept. pause is a press or a hover, no longer typing. persistence is the bead.
- reauthoring, 2026-11-02, dialog slips: unchanged. rule 3 applies its "clear fixed action controls" to panes.
- [android-webview-fine-pointer-targets](issues/android-webview-fine-pointer-targets.md): the stage's share is resolved by rule 9; the record stays for other controls.
- [feedback-device-accessibility-qualification](issues/feedback-device-accessibility-qualification.md): `NexusButton.tsx` joins its owners. manual talkback qualification was waived for this cut.
- [foot-physical-haptics](issues/foot-physical-haptics.md): the installed phone's pulse distinction requires a tactile observation.
- [feedback-notice-compresses-enlarged-text](issues/feedback-notice-compresses-enlarged-text.md): journey 11 covers slips; the in-flow part stays.

## owner answers, 2026-12-09

1. approved the prototype; desktop takes the clocks and the silence, not the place; daggers, not `?` and `!`; os notifications are a separate change.
2. a pane's notices stand on its dock's brow, not over the dock and not capped to the band.
3. one grammar everywhere.
4. haptics ship in this cut, as its last pr.
5. signed the bead and frame taking turns, the eight-second verb floor, and the new desktop frames.
6. waived manual accessibility and talkback qualification for this cut.

## review

an independent opus reviewer read the code against this document once and ran nothing. two blockers, nine majors, ten minors.

- **blockers, both folded.** a reader brow on desktop would have moved notices to the reader's head and into a clip (hence the overlay-only brow and the desktop case in journey 6). the underline could not be built from a total lifetime (hence `SlipView.clock` and a row-owned line).
- **majors, all folded:** the foot's missing focus home; projection lifting the foot above the disc; widths resolving against a 48px box; a brow with no box in a flex row and an unowned stylesheet; the coarse-pointer control minimum defeating rule 9; a put-away control that would scroll, clip and cover a verb; a swipe that lands on a dock; `Clear` and `Quiet` holding by definition, and a model move the code never makes (the model now turns risk on and off and repeats a fact). one was answered differently from its proposed fix: for the shorter verb clocks the reviewer offered detecting a screen reader's focus; the shipped floor is kept instead, because that focus is not observable from the page.
- **minors,** folded except one: two docks in one pane keep mount order, stated above as a cost.

## qualification

runtime `576e88bb705a07fa0ae842224ba34f5c574110f0` passes `./scripts/test` on
macbook with node 22. its receipt confirms checkout removal. the macbook tlc
run covered 13,802 distinct states and produced the expected counterexamples
for both mutations. the stock firefox geometry check on `41bbc523d` passed
12 cases at 390px and 320px, including enlarged text, safe insets and an
overlay keyboard.

the pinned baseline failed journeys 1–8 and 10 on firefox. the paste case
proved the same refusal eventually appeared when typing stopped, after it
had been absent for 807 ms while keys continued.

at `41bbc523d` firefox passed all 17 applicable browser cases across the
post-refactor and focused player runs. chromium passed all 18 applicable cases
across the post-refactor, focused player and focused dock runs. both played the test
episode, landed in the reader and measured unchanged reader, header, player and
disc boxes through the frame and bead turns. the modal cases cover a real sheet
write refusal, a held pane occurrence's updated attempt, risk and the
switchboard.

on macbook firefox at 390 × 844, a fresh plain refusal and a fresh held
reading-brief notice both entered the unrelated nexus sheet on `576e88bb7`.
on `c34c18475` both waited while the sheet was open and drew at the foot after
it closed. a real 409 library creation refusal drew in its own sheet on both
revisions.

runtime `c34c18475` also passes `./scripts/test` on macbook. a bounded
notice-origin model checked 111 distinct states across the page and two sheet
identities. sampling the visible sheet at completion reproduces the leak in
a four-state trace. the model and repository-check receipts confirm both
checkouts were removed.

the exact `576e88bb7` firefox replay passed 13 cases, skipped two platform
cases and recorded an outdent expiry deviation of 234.62 ms. the refusal had
drawn at the specified disc edge. a focused replay of the same build passed,
observing expiry at 5233.32 ms for a 5240 ms reading time, with no hover or
visibility changes. the cause of the original variance remains open.
[expiry variance](issues/foot-firefox-expiry-variance.md)

the native-link addition at `3cdab2889` passed six isolated firefox cases.
trusted click, enter and middle click each opened one tab and closed the row,
then restored source focus. blocked and consumed actions kept the row, and
workspace activation kept its destination focus. all three native gestures
stranded the row on the previous revision. evidence is in the linux host's
`~/.local/state/dev-server/evidence/nexus-foot-link-3cdab2889`.

the focused indent test on `41bbc523d` moved the line under its predecessor
and observed zero indent publications. `765f7675b` published one local indent
announcement for the same operation. move, cut and quiet outdent checks passed
in both runs, with no frame for those successful operations. the exact
`3857ec46f` api 35 replay also passed with native outline input and one local
publication each for move, indent and cut.

an api 34 webview touch tap dismissed a notice at `3cdab2889` and also lost
editor focus, shifting the reader and disc by 248px. the notice gesture let
the browser transfer focus and the outline treated the same press as an
outside withdrawal. trusted firefox input at `3857ec46f` held editor focus,
accessory and boxes while dismissing, and preserved link taps and mouse text
selection. the isolated fixture verified the scrollable frame's `pan-y`
setting and no accidental sweep. it could not exercise native scrolling.
evidence is in the linux host's
`~/.local/state/dev-server/evidence/nexus-foot-touch-focus-3857ec46f`.

stock api 35 webview passed the real keyboard case at `3857ec46f`. the same
editor kept focus and the keyboard remained visible through a real paste
refusal, touch dismissal and the fold of a held test row. the reader, disc and
outline accessory boxes stayed fixed. api 34's known coarse-pointer report
prevented that emulator from mounting the accessory.

the first full paired webview run built an apk from `41bbc523d`. nine cases passed,
including the lost save reply and retry, real sheet refusal, notice brow
placement, verb clock, chrome retreat, modal and desktop placement. two cases
were skipped and nine stopped on fixture inputs or selectors. the lab removed
its runtime, disposable apk and adb mappings. its detached checkout stayed
open in docker desktop.

the exact `3cdab2889` apk passed the paired bridge case. the webview received
android acknowledgments for `Tick` on a refusal and a swipe, and `Knock` on
unsettled and at-risk writes. put-away, fold, unfold, a new folded attempt,
resolution, a hidden occurrence and visibility restore sent no pulse. the
fixture simulated visibility at the document boundary.

five warm samples per action on macbook, reported in milliseconds. firefox
and chromium ran at 390×844 css px. the paired api 34 webview had an unforced
viewport of about 412×842 css px with the keyboard closed. firefox samples are
from `576e88bb7`. chromium and the paired verb samples are from `41bbc523d`.
the remaining paired samples are from `3cdab2889`, except the outdent on stock
api 35 at `3153d533e`.

| input | firefox worst | chromium worst | paired webview worst |
| --- | ---: | ---: | ---: |
| outdent | 17.0 | 13.2 | 37.9 |
| paste while typing, including full opacity | 326.0 | 249.5 | 377.4 |
| put away | 136.0 | 104.2 | 161.5 |
| restore from the bead | 11.0 | 26.4 | 31.8 |
| start a verb | 8.0 | 19.8 | 23.3 |

the single sampled touch tap took 5.0 ms in the final firefox replay and
136.3 ms in the earlier chromium replay. escape took 132.0 ms and 135.7 ms
respectively. the api 35
`3857ec46f` run recorded a 264 ms tap, above the 150 ms hand criterion and
within the general 400 ms threshold. five warm api 35 taps on that revision
took 167.8–197.9 ms. the stage published the exit 1.3–3.1 ms after handling
the input; the 110 ms css animation and its paint scheduling consumed most of
the budget. `3153d533e` shortened whole-frame dismissal and folding to 40 ms.
stock firefox verified the declared durations, reduced-motion fade and exit
events across 24 combinations in the linux host's
`~/.local/state/dev-server/evidence/nexus-foot-frame-motion-3153d533e`.

the 40 ms trial passed five plain taps at a worst of 129.5 ms. two of its
five kept folds missed 150 ms. in the slowest the stage published the fold
at 50.5 ms, the webview delivered both animation events around 244 ms, and the
frame left at 245 ms. `576e88bb7` completes a stationary tap in the stage's
put-away settlement and restores the original animation durations for other
exits. a trusted firefox touch confirmed one publication with the frame gone,
the kept rows folded and editor focus intact. an owner already leaving on
dismissal stayed gone. evidence is in the linux host's
`~/.local/state/dev-server/evidence/nexus-foot-tap-settle-576e88bb7`.

on exact `576e88bb7`, the stock api 35 webview passed five plain stationary
taps at a worst of 36.7 ms and five kept folds at a worst of 31.7 ms. each fold
mounted a hit-testable bead in the frame removal mutation. all ten completed
without an exit animation event. swipes, the 600 ms hold, and escape passed;
escape took 384.5 ms. the real keyboard case again kept focus, accessory and
all three boxes through dismissal and folding.

counts use physical lines and a syntax count of alternatives, loops and
short-circuit operations. css contributes lines only.

| file | lines before → after | branch sites before → after |
| --- | ---: | ---: |
| `stage.ts` | 503 → 498 | 155 → 157 |
| `Slips.tsx` | 529 → 609 | 133 → 172 |
| `Slips.module.css` | 289 → 316 | |
| `NexusButton.tsx` | 145 → 134 | 35 → 32 |
| all touched runtime files | 9,641 → 9,791 | 4,000 → 4,058 |

the per-file counts are in the linux host's
`~/.local/state/dev-server/evidence/nexus-foot-runtime-metrics-576e88bb7`.

evidence on macbook lives under `~/.local/state/dev-server/evidence/` in
`nexus-foot-model-564d09aa9`, `nexus-foot-model-96179743e`, `nexus-foot-red-ecb19f703-02`,
`nexus-foot-red-paste-ecb19f703-01`, `nexus-foot-checks-41bbc523d`,
`nexus-foot-checks-3cdab2889-02`, `nexus-foot-checks-3857ec46f`, `nexus-foot-checks-3153d533e`,
`nexus-foot-checks-576e88bb7`,
`nexus-foot-indent-red-41bbc523d-02`,
`nexus-foot-indent-green-765f7675b`,
`nexus-foot-post-refactor-41bbc523d`, `nexus-foot-player-41bbc523d-02`,
`nexus-foot-chromium-docks-41bbc523d`, `nexus-foot-android-final-41bbc523d-04`,
`nexus-foot-android-exact-3cdab2889-02`, `nexus-foot-android-keys-3cdab2889`,
`nexus-foot-android-api35-3857ec46-02`, `nexus-foot-android-api35-timing-3857ec46`,
`nexus-foot-android-api35-exit-3153d533e`, `nexus-foot-final-firefox-576e88bb7-02`,
`nexus-foot-final-firefox-576e88bb7-j1` and `nexus-foot-android-api35-stationary-576e88bb7-03`.
the temporary journey sources, packs and runners were removed from the git
worktree and macbook staging. the browser and android labs removed their
owned runtimes. both disposable
emulators and their adb mappings were removed. docker desktop retained some
detached checkouts after runtime teardown.
