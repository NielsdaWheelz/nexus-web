# the legend: one instrument for what you hold

**promise.** what you hold goes where you tap. in a reader you hold a passage; in the nexus you hold words, or a passage brought from a reader. a legend of signs names the places and a field takes your words. on a phone a held passage costs one row, 48 px beside the disc, where it cost 158 px lifted 60. the row is the same five signs in the same order on every platform. nothing in it moves for feedback, and nothing in it asks to be dismissed.

**baseline.** proof step 0 pins main `782f24b76`. it contains [the foot](foot.md) pr g (#1224), [player stow](player-stow.md) pr 2 (#1221), and [the seat](seat.md) pr d (#1229). the selection brow mounts first. the foot row uses `viewport.registerSeat`, and the nexus strip has a fixed end for now playing or results. [prototype](https://claude.ai/artifact/EzfbxpNLLSTZyKhRpTUwSp): the grammar is the owner's; the prototype's faked undo, its remove in the fan, its release on scroll and its `whole sentence` are not in this cut.

**scope.** nexus web and its installed webview. no wire, server, schema, format or native change. kept whole: the composer's draft engine and its failure taxonomy (`useSelectionComposer`), the capture-freezing protocol (`prepareInteraction`, `selectionActivation`, the dock's `applyPress`, `transfer`, `selectionFocus`), `NoteEditor`, bounds sessions, the phone band's escape and back handling (`dismissMobile`). `HighlightAnnotation` gains one prop, `FloatingActionSurface` one, and the reader's `MarkEvent` one meaning. replaced: the dock's presentation on both platforms, its vocabulary, the phone's colour popover, the card dialog in the reader, the nexus `use this text` page.

## words

| word | meaning |
| --- | --- |
| subject | what a reader pane holds: **fresh** (a selection captured in this draft, marked or not), **reopened** (the reader's own highlight, tapped; a library member's opens as evidence and never reaches the bar), or **orphaned** (rule 11). |
| sign | one control of the legend: a glyph, and on a phone a caption. |
| legend | the row of signs. in the reader's band it is 48 px on the disc's line; in the nexus it is 56 px as shipped. |
| field | the draft editor. its words have no home until a sign sends them. |
| lit | the sign `enter` sends to, and the place the field's placeholder names. `aria-pressed`. |
| slip | the held thing shown above the legend: the passage, or a reopened mark's own note. |
| fan | five colour swatches floating above the highlight sign. |
| held | what the nexus was opened over: a reader's passage, or selected text. |
| tap on the page | a click on the reader's text that opens no link, hits no mark and leaves no selection standing. the reader's surfaces report it. a scroll is not one; nor is a press on the disc, on chrome or in another pane. |

## capability and content

each row names the designer who owns its content. the schema is fixed here; proportions, ink, easing and copy inside it are the designer's, who fixes what good looks like before green as one table of states × widths in the pr description. the journeys assert it.

| feature | designer | contract and what good is |
| --- | --- | --- |
| **legend** | typographer | five equal signs: a 20 px glyph over a `--text-xs` caption, targets ≥ 44 px. states: resting, lit, busy (`aria-busy`), unavailable (dimmed, `aria-disabled`, in place). desktop: the same five as 16 px bare glyphs with tooltips, and one muted key line under the field. good: no new number; every metric is the shipped nexus legend's or the seat's. at 320 px five signs and the seat fit. a caption that cannot fit its sign is dropped by a container query and the accessible name stands; the row never wraps or grows. |
| **words** | lexicographer | the two tables below. good: one word per act on every surface this cut owns (caption, tooltip, menu row, command row, shortcut label, accessible name); captions ≤ 9 letters, lowercase. a word names the act; a glyph names the place. a refusal is a fact, then what to do. |
| **signs** | glyph | `Icon.Card`: one new drawing, gloss `a question kept for later`. it is also the `/cards` place sign, which borrows `Icon.Note` today. good: told from `Note`, `Page` and `Copy` at 16 px on press, study and solar; not anki's star. `ask` wears `Icon.Chat` on every surface; `Icon.Send` leaves the nexus legend. the highlight sign wears the colour it will lay down, or the mark's. |
| **fan** | interaction | swatches in the shipped order, 44 px targets, floating, taking no room. hold opens it under the finger; the swatch under the finger is previewed; lifting on a swatch picks, on the sign leaves it open, elsewhere closes. a tap on a marked sign opens it. keyboard: `ContextMenu`, `shift+F10` or `ArrowUp` opens, arrows move, `enter` picks, `escape` closes. mouse: right-click or hold. the current colour is checked and enabled. one `HOLD_MS` for fan and nexus; the designer may lower it for both, never fork it. |
| **slip** | typographer | passage: two lines, clamped, its colour at the inline start. note: the mark's own editor, five lines then scrolls. nexus: the held words, two lines, a source label for a passage, one control `use as words`. good: no slip at rest. |
| **field** | typographer | the shipped editor, one to five lines then scrolls. the placeholder names the lit place. a clear control stands in it only while it holds words. |
| **ink** | motion | a new mark wipes across its lines, inline start to end, in at most 220 ms in all; the first frame already shows ink; the last frame is the mark's own paint. reduced motion: at once. recolour and removal do not animate. |

**acts.**

| act | word | accessible name | glyph | where |
| --- | --- | --- | --- | --- |
| mark the passage | `highlight` | `highlight yellow`; marked: `highlighted yellow, change colour` | `Highlight` on its colour | reader |
| keep words on the passage | `note` | fresh: `note on this passage`; reopened: `open its note` | `Note` | reader, compact |
| ask the librarian | `ask` | `ask the librarian` | `Chat` | reader, compact, nexus, action catalog, shortcut list |
| make a card | `card` | `make a card` | `Card` | reader, compact |
| keep words in today | `note` | `note to today` | `Today`, add badge | nexus, shortcut list |
| start a page | `page` | `new page` | `Page`, add badge | nexus |
| the rest | `more` | `more for this passage` | `More` | reader |

**sentences.** placeholders: `note…`, `ask about this passage…`, `question for a card…`. adjusting: `select the passage, then apply.` with `cancel` and `apply`. notice: `card added.` with `undo`. new refusals: `asking isn’t available here.`; `a pdf passage can’t be quoted yet. highlight it first.` every other refusal keeps its shipped sentence. the nexus legend's group is named `send to` while it holds anything.

gone from every surface this cut owns: `save highlight`, `ask librarian`, `add linked todo`, `add linked card`, `undo linked item`, `redo linked item`, `choose highlight colour`, `close passage composer`, `note or question about passage`, `question about passage`, `passage actions`, `to today`, `save to today`, `save note to today`, `quick note`, and with pr e `use this text`. two survive elsewhere and are named: `save annotation`, on `HighlightAnnotation`'s own button where another host draws it, and `add to today`, on the share page.

## rules

1. **one row.** highlight · note · ask · card · more, in that order, for every subject on every platform. a sign changes state, never its order or meaning. the type is a five-tuple.
2. **a tap sends; a hold elaborates.** the only hold is the fan.
3. **type, then tap where it goes.** a sign that takes words sends the field's words to its place. `enter` sends to the lit sign; `shift+enter` breaks a line; `mod+enter` asks, as in the nexus. the reader has no `alt+enter`.
4. **what each sign does.**

   | sign | fresh, no words | fresh, words | reopened |
   | --- | --- | --- | --- |
   | highlight | marks in the sticky colour; the mark replaces the native selection. once marked, opens the fan. | the same. words stay. | opens the fan. |
   | note | opens the field, lit; again closes it. | one command: the mark if none, and its note. the bar leaves. | with a note: opens it in the slip, where it saves as it is typed. with none: opens its first note in the slip; note again, or `enter`, saves it. the bar leaves if no other work remains. the field's words stay where they are. |
   | ask | opens the librarian holding the passage. nothing is sent. | hands the exact words and passage to the librarian for one auto-send. the bar leaves when the librarian takes them. a refusal before handoff says why and keeps the draft. the librarian owns later refusal and keeps the question there. the document gains no mark. | the same; the mark is the quotation. |
   | card | opens the field, lit; again closes it. | one command: the question note, the mark if none, the link, the role, the answer. says `card added.` the bar leaves. | the same, the mark as answer. |
   | more | copy passage · share · adjust selection | the same | copy · share · adjust selection or relocate · delete highlight (danger) |

5. **the subject's life.** the bar has no close control. it leaves when the selection collapses before the bar was touched; on a tap on the page after; when a note, an ask or a card completes and no independent or later work remains; on `escape` or back. while anything is at stake (words in the field, an unsaved first note, a link, a reference or an attachment in progress, a commit in flight) a tap on the page does nothing: only a completed send, clearing, or `escape` with the shipped loss confirmation releases it. a new subject cannot replace words without that confirmation. scrolling never releases. a bar belongs to its pane: leave the pane and it waits; return and it stands.
6. **feedback takes no room.** the bar draws no notice. a refused tap says its reason through `say`. a standing condition (the text changed, the mark was deleted under words, a save that failed) is a `<Hold>`, at risk while words are unsaved. both stand on the band's brow on a phone and in the pane's room on desktop. the marks a reader makes and sees are not announced to the eye; a live region says `highlighted`, `noted`, `copied`. one fact stays in place: the slip's editor says its own mark is gone, as shipped.
7. **every tap answers.** a sign acts or says why not. no path through `submit`, `sendChat` or the card returns in silence, a press whose range will not fix included.
8. **colour.** the sticky colour is the last one picked from the fan on this device, yellow at first. only a pick moves it. a slide can never delete: the fan holds colours only.
9. **room.** at rest the band is its legend. the legend never changes height. the field and the slip add rows only on the reader's own released tap; when the field opens, the legend rises by the field's height. on a phone the field is mounted while closed, collapsed to nothing, so a tap can focus it in its own task. the band's last row is its foot row under the seat's schema: the legend when the field is closed, the field when it is open. the disc stands at its end.
10. **adjusting.** on a phone `adjust selection` turns the legend's row into its sentence, `cancel` and `apply`, at the same height. if enlarged text cannot fit, the full instruction stays available to assistive technology and the visible text is clipped with an ellipsis. the five signs return on either. desktop keeps its shipped re-selection and bounds session.
11. **orphans.** a mark deleted under words leaves the words. all five signs refuse with `this highlight was deleted.`, whose notice offers `copy text`. clearing the field releases the bar. a mark deleted with nothing at stake takes the bar with it. a mark that goes while a commit runs is judged when the commit settles; until then the signs refuse as for any running commit.
12. **the nexus holds.** opened over a reader's subject or over selected text, the nexus shows it as a slip. a slot pairs only if its place takes everything the nexus holds: `note` and `ask` take a slip; `page` takes words alone, so it does not pair while a slip is held. `use as words` moves the slip's text into the field and lets go of the passage. backspace in an empty field lets go. with a slip and an empty field the page above is the shipped blank page. the reader's own draft is kept, frozen, behind the nexus, and the nexus never sends its field's words.

    | held | `note` writes to today | `ask` |
    | --- | --- | --- |
    | passage, fresh, bound | one note: the gloss, then the passage embedded as a saved passage. no mark. | the reader's own ask with the gloss as its words: sent with the quotation, or with no gloss the librarian opened holding it. it opens beside the reader, as the reader's does; a refusal is said in the reader's sentence. |
    | passage, fresh, unbound (every pdf selection today) | does not pair; a tap says `a pdf passage can’t be quoted yet. highlight it first.` | as above. |
    | passage, a mark | one note: the gloss, then the highlight embedded. | as above; the mark is the quotation. |
    | text | one note: the gloss, a line break, the text. | the shipped text ask: the gloss, a blank line, the text. |

13. **the 400 ms rule.** every input reaches its first correct, usable result within 400 ms: a selection → the legend; a tap on highlight → ink; a hold → the fan; note or card → the field focused and the keyboard asked for, in the tap's own task; a send → the bar gone or its notice; more → its menu; the disc → the nexus with its slip. an unresolved send shows truthful pending feedback on the brow or in the pane by the deadline and then settles under the same draft-custody rules.

## the machine

one pane's instrument. `useSelectionComposer` already holds this state; the cut names it and removes its silent edges.

| state | values | changed by |
| --- | --- | --- |
| subject | none, fresh, reopened, orphaned | a selection; a tapped mark; a deletion; leaving (rule 5) |
| frozen | no while the native selection is live | the first press on the bar, if its range can be fixed (`prepareInteraction`) |
| marked, noted | facts of the subject's highlight | a settled mark or note; a deletion here or elsewhere |
| field | closed, or open and lit note, ask or card | note and card with no words; desktop opens it lit note (fresh) or ask (reopened) |
| words | empty, some | typing; a completed send; clearing |
| floating | none, fan, menu | highlight, more; a pick; any touch elsewhere |
| mode | legend, adjust | `adjust selection`; apply or cancel |
| commit | idle, mark, note, card | a sign; its settlement |
| trouble | none, a failed commit (retry on the brow), a mark lost while a commit ran (decided when it settles) | settlement; retry; a deletion |

the [model](models/Legend.tla) is the phone's instrument with a finger, a page, presses that may fail to fix their range, commits that settle at any moment, a retry that runs with its failure still standing, and a mark that can be deleted here, or from elsewhere at any moment: a finger down, a menu open, a commit running. tlc 2026.12.06 on the dev host checked 3,134 distinct states (16,801 generated, depth 22). every state is one the bar can draw (`Legal`); a pressed sign always acts or answers (`Answers`); a bar with nothing at stake can always be released, and words can always be cleared (`Free`); nothing takes or gives room under a finger that is down (`Still`); words leave only sent, cleared or discarded on purpose (`Kept`).

`Still` has two stated exemptions, both the subject itself going: the bar's departure, and a mark deleted from another pane or device. without the second it fails in six steps: a noted mark, a recolour running, a finger down, the mark deleted elsewhere, and its note leaves the slip.

three mutations fail, which is why three rules exist. with a refusal or failure given a row inside the bar, `Still` fails in five steps: select, press, tap highlight, press again, the commit fails under the finger. the shipped band avoids this by reserving 44 px forever; rule 6 avoids it by giving feedback no room. with a tap that cannot act allowed to do nothing, `Answers` fails in two: select, then press on a range that will not fix. that is `submit`'s silent return today (rule 7). with a tap on the page releasing a bar that holds words, `Kept` fails in five (rule 5). the checker also found a hole in this spec's first draft: on a mark deleted under words, `note` tried to open a note that no longer existed. rule 11 closes it. the second review found the model looking away from a deletion during a commit. modelled, it needs the engine to look again when the commit settles, which the shipped effect never does.

adversarial review strengthened the model. `SameRetry` preserves the failed
command kind and `RetryAvailable` keeps retry available after clearing the
field. `LossReasons` distinguishes a pending deletion's busy
reason from a settled orphan's deletion reason. `Answers` requires completion
of the modeled press, and `BlockedAnswers` requires a reason from the pressed
sign. asynchronous departure keeps physical contact until lift, so `Still`
checks its departure exemption explicitly. tlc 2026.12.06 on desktop checked
6,537 distinct states (36,466 generated). the original three mutations and
strict layout check produced counterexamples. swapping the retry command,
blocking retry after clearing the field, and opening the card field during a
pending deletion also produced counterexamples.

the draft-custody refinement represents two field bodies, one independent first-note body and whether the field revision changed after admission. `FrameShape` and `FrameKept` check the frame's custody through failure and retry. `LaterWordsKept` protects a later edit or clear, including same-text retyping. `IndependentDrafts` keeps a first note and a field submission from consuming each other. enter and the note sign share admission. tlc 2.19 on desktop checked 80,584 distinct states, 517,297 generated, to depth 27. all 14 mutations reached their intended counterexamples, including reconstructing a retry from current words, ignoring a later revision, cross-consumption and page release of a dirty first note.

the model abstracts colours, storage bytes, account recovery after the bar leaves, focus, multiple panes, desktop, the nexus handoff and wall time. the press properties check modeled transitions. the browser and webview journeys measure delivery and timing.

the [commit model](models/LegendCommit.tla) adds a second pane's deletion, relocation and recolour at the local write boundary. `ExactAnswer` binds a durable card to the highlight revision still present when its command lowers. `NoteLeavesColour` keeps a note write from reverting the highlight's colour. `NoRevival` keeps a write from reviving a mark whose deletion the write already observed. tlc 2.19 checked 114 distinct states (281 generated), to depth 7. removing each guard produced a four-state counterexample. the model leaves store delivery, retries and concurrent unseen feed changes to their own contracts.

## contracts

paths are relative to `apps/web/src/`. `media/` is `app/(authenticated)/media/[id]/`.

**the table** (`media/legend.ts`, new, pure: no react, no dom). both platforms draw from it; nothing else decides what a sign does.

```ts
export type Lit = "Note" | "Ask" | "Card";
export type Subject =
  | { kind: "Fresh"; marked: boolean }
  | { kind: "Reopened"; firstNote: boolean }
  | { kind: "Orphaned" };
export type Act =
  | { kind: "Mark"; color: HighlightColor } | { kind: "OpenFan" }
  | { kind: "OpenField"; lit: Lit } | { kind: "CloseField" }
  | { kind: "SaveNote" } | { kind: "OpenNote" } | { kind: "SaveFirstNote" }
  | { kind: "Ask" } | { kind: "MakeCard" } | { kind: "OpenMenu" };
export type Sign =
  | { state: "Ready"; act: Act; lit: boolean }
  | { state: "Refused"; reason: string; busy: boolean };   // drawn in place; a tap says the reason
export type Legend = readonly [highlight: Sign, note: Sign, ask: Sign, card: Sign, more: Sign];
export function legend(input: {
  subject: Subject; words: boolean; field: Lit | null; sticky: HighlightColor;
  commit: "Mark" | "Note" | "Card" | null;         // the draft's operation
  blocked: string | null;                           // the shipped `blockedReason`, unchanged in content
  canAsk: boolean; history: boolean;                // `can_quote`; local writing is open
}): Legend;
```

**the engine** (`media/useSelectionComposer.ts`). one command pipeline and one failure taxonomy; the card joins it.

```ts
type Settled =
  | { kind: "Done"; id: string }                    // the highlight's id, minted by `submit` as today
  | { kind: "Refused"; line: Line }                 // nothing ran; the dock says the line
  | { kind: "Held" };                               // it failed; the draft's issue is already a <Hold>
```

- `submit` resolves `Settled` where it resolved `{ id } | null`. `ensure()` and the reference path read `Done`.
- `Command` gains `{ kind: "Card" }`. `submit` runs `captureCard` with the id it minted, under the same operation, issues and retry as `Save`, and closes the draft on completion as `Save` does. `card()` resolves `Settled`.
- `release(): boolean` leaves iff no refinement session is live, no bounds session is active, no operation runs, and `guard.hasWork` is false for the owners `canAbandon` already names (the draft, the slip's editor, the attachment owner). it never asks.
- `prepare` takes its colour from `stickyColour()` in place of the literal `"yellow"`. a settled `Highlight` whose colour came from the fan calls `keepColour`.
- `observeSelection`, after its shipped guard for a control's own focus: a session that is not explicit and has no `selectionActivation`, whose observed selection collapses with no input held, ends through `cancelReselection`, which already drops an empty draft.
- deletion. the shipped effect skips a draft whose operation runs and never looks again; it also runs when an operation settles. it and `highlightDeleted` close a draft with nothing at stake and mark the rest as today (rule 11).
- `linkedTodoPassage()` becomes `cardAnswer(): CardAnswer | null`.
- in pr d, with the bar: `sendChat` returns `Line | null` and `chatIssue` leaves `selectionDrafts.ts`; `setColor`, `cardAnswer`'s export and `dismiss`'s `"outside-click"` reason are deleted. `bodyRole` stays: it is the fact rule 4 turns on.
- in pr e: `sendChat` takes an optional gloss, which stands in for the field's words in every check and leaves the draft open.

**colour** (`lib/documentReader/stickyColour.ts`, new). `stickyColour(accountId): HighlightColor`, `keepColour(accountId, color): void`, over `localStorage` key `nexus:highlight-colour:<account>`; an absent, unreadable or unknown value reads yellow.

**cards** (`lib/resourceGraph/links.ts`). `captureLinkedWork`, `LinkedWorkKind` and `LinkedTodoPassage` become:

```ts
export type CardAnswer =
  | { kind: "highlight"; ref: string; revision: string }
  | { kind: "selection"; id: string; capture: Capture; color: HighlightColor; source: SourceLabel | null };
export async function captureCard(history: OutlineHistory, answer: CardAnswer, question: NoteBody):
  Promise<{ result: Promise<LocalCommit>; undo(): boolean }>;
```

pr c extracts `highlightIntents(store, accountId, { id, capture, color, source, annotation }): Promise<Intent[]>` from `createHighlight` in `lib/documentReader/annotations.ts`. both call it, so a card's mark is bound to its passage like any other; today it is not. the todo branch and the text-to-body loop are deleted. `components/notes/LinkedTodoDialog.tsx` becomes `CardDialog.tsx`, card only, building its body from its textarea, for the compact reader alone after pr d. the newest card's notice alone carries `undo`. `OutlineHistory.captureLinkedNote` returns the result and an undo bound to the reserved group. the caller retains it through a commit retry. invoking it checks the durable group is still the undoable top. the today todo caller continues to use the result.

**the legend** (`components/ui/Legend.tsx`, `Legend.module.css`, new: the nexus strip's markup and its `.legend`, `.strip`, `.sign`, `.paired`, `.action`, `.actionGlyph`, `.add`, `.legendEnd` rules, moved).

```ts
export function Legend(props: { label: string; children: ReactNode; end?: ReactNode; ref?: Ref<HTMLDivElement>; stripRef?: Ref<HTMLDivElement>; onStripScroll?: UIEventHandler<HTMLDivElement>; onFocusCapture?: FocusEventHandler<HTMLDivElement> }): ReactNode;   // role="group"; height from --legend-size, default 3.5rem
export function LegendSign(props: ComponentProps<"button"> & {
  glyph: ReactNode; caption?: string; badge?: ReactNode; lit?: boolean; paired?: boolean; busy?: boolean; refused?: string | null }): ReactNode;
```

`usePalettePress`, `HOLD_MS` and `HOLD_SLOP_PX` move to `lib/ui/usePress.ts` as `usePress({ active, admits, resetOn })`. `admits: () => boolean` is the guard its handlers test: the nexus passes `() => isTopmostInteractionOwner("Nexus")`, the reader its pane's activity. `tap` keeps its contract. a hold reports its pointer identity or keyboard origin. the fan opts into timed mouse hold, while the nexus keeps its pointer admission. both use the shared 400 ms hold threshold. measure rendering from hold completion.

**the dock** (`media/SelectionDock.tsx`, `media/ColourFan.tsx`, `media/media.module.css`).

- `SelectionDock` keeps its freeze handlers (`pointerDown`, `click`, `focus`, `apply`, the window listeners) and the phone overlay's dismissal contract. it gains `onMarked?: (id: string, passage: Passage, color: HighlightColor) => void`. a durable mark reports its exact admitted extent and colour, including after retry. the dock clears the native selection if it still spans that extent.
- `renderComposer` becomes: the slip, `<Legend>` drawn from `legend(…)`, the field. on a phone `--legend-size` is `var(--nexus-size)`, the brow stays first, and the band's last row alone takes `viewport.registerSeat`, `data-dock-foot` and the seat's padding. this includes the adjustment row in either draft state. the band's floor and chin remain `calc(var(--mobile-floor) + var(--nexus-gap))`. bound excess height in the slip or editor so the accessible foot remains on the disc's line. the legend and the field carry `data-passage-interaction`; a sign's press reaches `prepareInteraction` through the band's `pointerDown`, as a button's does today.
- release is one path on both platforms. `MarkEvent`'s `activate` may carry no marks: the text and pdf surfaces, whose click funnels already pass over a link, a prevented click, a modified click and a standing selection, report the click that hit nothing (`lib/documentReader/{DocumentReader.tsx,text/TextSurface.tsx,pdf/PdfSurface.tsx}`). the text surface reports it only where `isInteractiveTarget` is false, as the pdf surface's funnel already requires. the pdf also requires a hit on a rendered page. `preventDefault` stays for a click that hit a mark. `useAnnotationVerbs.onMarks`, after its bounds guard, answers an empty activation with `composer.release()` before changing focus, retiring the selection, or opening a menu. the compact reader already ignores one.
- `components/ui/FloatingActionSurface.tsx` gains `persistent?: () => boolean`. given it, the layer takes the phone band's overlay options, `dismissOnOutside: false` and `workspaceNavigation: "allow"`, and the function is its `eligible`. the passage popover passes: focus is in the popover, in the reader's scrollport, or on nothing. so a press on chrome neither closes the popover nor is blocked by it, and while focus is in chrome the popover owns no key. its `onDismiss` sends escape to `dismiss("escape")`. the dock's `containsPoint` goes with the outside dismissal.
- `HighlightAnnotation` gains `hostCommits?: { draft(value: FirstNote | null): void; submit(): void; saved(): void }`. the host prewarms the existing editor on a reopened mark. `FirstNote` reports draft, saving or retained state and provides save, abandon and copy. enter and the note sign use the same admission. a first note has draft, saving and retained states. the visit retains its exact failed commit, and the account’s single recovery notice stands on the visible owner’s brow. `saved` follows clearance of the committed draft, then the matching bar attempts ordinary guarded release. confirmed replacement and dismissal call the note's own abandon operation. the host draws the note sign in place of its save and cancel buttons.
- `ColourFan.tsx` holds the fan and `Colours`, which stays for the `edit highlight` dialog, the current colour pressed and never disabled.

```ts
export default function ColourFan(props: {
  anchor: RefObject<HTMLElement | null>; current: HighlightColor | null;
  opened: { by: "Hold"; pointer: number } | { by: "Tap" } | null;      // a hold tracks its pointer until it lifts
  onPick(color: HighlightColor): void; onClose(): void }): ReactNode;
```

- deleted: `HighlightColourPicker.tsx` with `HighlightButton`, the chevrons trigger and `.colourPopover`; `primaryAction`; `SelectionAction`'s floppy; the phone's `more` and close in `.selectionSecondary`; `.selectionDetails` and its reserved row; `.selectionInputRow`; `.dock[data-mobile]`; every in-flow `Field` of the dock; `usePassageCopy`'s check glyph; the dock's use of the card dialog and its undo and redo rows.

**ink** (`media/InkStroke.tsx`, new). the host learns a new mark from the dock's `onMarked`, withholds its id from the reader's `Decorations` while the stroke runs, and draws the stroke from `reader.measurePassage(passage).lines`. text and pdf alike. unmounted at the end, or at once if the passage cannot be measured.

**held** (`lib/passage/held.tsx`, new). the one port between a pane and the nexus. the reader owns its own ask and its own citation; the nexus only calls them.

```ts
export type Held =
  | { kind: "Text"; text: string }
  | { kind: "Passage"; text: string; source: string | null;
      ask(gloss: string): Line | null;                                           // the reader's own ask; a line: refused, and why
      cite: ((runtime: WritingRuntime) => Promise<{ ref: string; intents: Intent[] }>) | null };  // null: unbound (rule 12)
export function HeldProvider(props: { children: ReactNode }): ReactNode;          // mounted in AuthenticatedShell
export function useOfferHeld(paneId: string, take: (() => Extract<Held, { kind: "Passage" }> | null) | null): void;
export function useTakeHeld(): (activePaneId: string | null) => Held | null;     // the active pane's offer, else the document's selected text
export function heldBody(gloss: string, held: Held, citeRef: string | null): NoteBody;   // pure; rule 12's `note` column
```

- the reader's `take` runs `prepareInteraction()` first, so the nexus gets the same frozen capture any sign would, then reads the draft. it is called in `openIntent`, before the nexus mounts. `cite` is `boundCapture`'s `capture_passage` for a bound selection, `{ ref: "highlight:<id>", intents: [] }` for a mark, null otherwise. the embed is a `resource_embed` with `{ resource_ref, field: null, label }`, as the editor's own attachment embed. `ask` identifies the captured opening and passage and refuses if they were replaced. it calls the engine's `sendChat` with the gloss for its question; it does not close the reader's draft, which leaves afterwards only by `release()`.
- `useNexusController`: `useText: string | null` becomes `held: Held | null`. `letGo()` and `useAsWords()` are added. `runLegend`, `runTextAction` and `beginCapture` pass `held`; a passage's ask calls `held.ask(gloss)`, says a returned line in the live nexus modal, and otherwise closes the nexus: the librarian is already open beside the reader. a text's ask is the shipped `ComposeChat`.
- `lib/notes/api.ts`: `captureToday(runtime, localDate, noteId, body: NoteBody, prelude: readonly Intent[])`.
- `lib/nexus/rows.ts`: each `TEXT_ACTIONS` row gains `holds: boolean`. deleted: the `Continuation:UseText` row, the `UseText` page's rows, the `UseTextPage` type and target, its `NexusPages` case and its three `DesktopNexus` labels.
- `SwitchboardTask` and `DesktopNexus` draw the slip above the field. on the phone `holding` is words in the field or a slip. it selects the send strip. the existing typed state still selects the results body, catchword and sheet mode. a slip alone keeps the blank body. retain the inner strip's scroll restoration and the fixed end's now-playing or results sign.

**dependencies** run one way. `legend.ts` imports types only. `SelectionDock` → `legend.ts`, `useSelectionComposer`, `Legend`, `usePress`, `ColourFan`. `useSelectionComposer` → `links.ts`, `lib/notes/work` (the history it already reaches through the dialog), `stickyColour`, `held`. the nexus → `held`, `Legend`, `usePress`. `held` imports no reader and no nexus module. `Legend` and `usePress` import neither. apps/web has no unit runner and none is added: the model and the journeys are the proof.

## boundaries

ranks: a ∥ b ∥ c, then d, then e ∥ f, then g. prs of one rank share no file. a pr may edit another's file; every such crossing is named. each leaves typecheck, lint, `lint:icons`, `lint:css-tokens` and the android bundle green, and the product coherent. the owner signed `Icon.Card` on 2026-12-09. the approved drawing is the landscape index card with a question mark, svg sha256 `39de6def31b88298040058d7f869d7b6de0b73d01d5a1fd63318af766cfbbb00`.

| pr | owns | output |
| --- | --- | --- |
| **a. words** | `lib/ui/icons.tsx`, `lib/navigation/destinations.ts`, `lib/nexus/{query,rows}.ts`, `components/nexus/NexusPages.tsx`, `lib/actions/catalog.ts`, `lib/shortcuts.ts` | `Icon.Card`; the nexus, the catalog and the shortcut list speak the acts table; `TEXT_ACTIONS` reads `note`, `ask`, `page` and `ask` wears `Icon.Chat`. no reader change. |
| **b. legend** | new `components/ui/Legend.{tsx,module.css}`, new `lib/ui/usePress.ts`, `components/switchboard/{SwitchboardTask.tsx,Switchboard.module.css}` | the primitive, with the nexus as its first caller. no pixel changes. |
| **c. cut** | `media/{useSelectionComposer.ts,selectionDrafts.ts}`, `lib/resourceGraph/links.ts`, `lib/notes/structure.ts`, `lib/documentReader/annotations.ts`, `components/notes/LinkedTodoDialog.tsx` → `CardDialog.tsx`, `lib/documentReader/chrome/CompactAnnotations.tsx`, new `lib/documentReader/stickyColour.ts`, new `media/legend.ts`; crossing: `SelectionDock.tsx` (d), call sites only: the todo row and both history rows deleted, the card row passes a `CardAnswer` and no longer skips a mark, results read as `Settled` | the engine's contract, less what d deletes: everything the shipped dock calls still exists, some of it retyped. todo gone from both passage surfaces; the card accepts a mark and binds it through `highlightIntents`; the sticky colour; `Settled`, `release`, the card command, the second look at a deletion; the compact reader's buttons read `note`, `ask`, `card` and its card says `card added.` with `undo`. `legend.ts` lands unconsumed. |
| **d. bar** | `media/{SelectionDock.tsx,ColourFan.tsx,media.module.css,selectionDrafts.ts,useAnnotationVerbs.ts}`, `HighlightColourPicker.tsx` deleted; crossing: `useSelectionComposer.ts` (c) for `sendChat`'s line and the deletions, `components/notes/HighlightAnnotation.tsx` for `hostCommits`, `components/ui/FloatingActionSurface.tsx` for `persistent`, `lib/documentReader/{DocumentReader.tsx,text/TextSurface.tsx,pdf/PdfSurface.tsx}` for the empty activation | rules 1–9 and 11 on both platforms, rule 10 on the phone. |
| **e. held** | new `lib/passage/held.tsx`, `components/nexus/{useNexusController.ts,desktop/DesktopNexus.tsx}`, `lib/nexus/model.ts`, `lib/notes/api.ts`, `app/(authenticated)/AuthenticatedShell.tsx`; crossing: `rows.ts` and `NexusPages.tsx` (a), `SwitchboardTask.tsx` (b) for the slip and the group's name, `useSelectionComposer.ts` (c) for the offer and the gloss, `app/share/ShareCapture.tsx` for `captureToday`'s call | rule 12. separable: cutting it changes nothing else. |
| **f. ink** | new `media/InkStroke.tsx`; crossing: `media.module.css` (d) and `media/MediaPaneBody.tsx`, which takes the dock's `onMarked` and owns the decorations | the stroke. separable. |
| **g. close** | `docs/` | records below; temporary journeys deleted. |

## proof and delivery

0. **rebaseline.** confirm foot g, stow 2 and seat d are on main. re-read `SelectionDock`, `media.module.css`, `SwitchboardTask`, `useNexusController`, `viewport.registerSeat`. rebaseline confirmed the brow, seat and nexus strip contracts at `782f24b76`. the amended contracts above name their shipped interfaces.
1. **red.** on desktop (owner, 2026-12-09) through the task-local linux adaptation of dev-server's `scripts/rehearse-worktree` pinned at `82647221b5`, with a synthetic account, cases under `apps/web/.nexus-lab/cases/`, by accessible name and role. the adapter selects the linux docker context and quiets unrelated mount warnings from lsof while retaining both mount and open-file checks. record every journey but 9 and 17 failing on the baseline; 9 passes as the control and 17 is a presentation pass at green. a broken fixture is inconclusive. journey 10 needs one local commit held and one failed. the authored store is a SharedWorker behind a message port and the lab has no fault hook, so the fixture wraps the page's port in an init script. if it cannot raise `LocalCommitError`, check the failure by hand on the dev build. no product file carries a seam.
2. **green.** land a–f. every journey passes twice in a row in lab chromium with touch at 390×844 and on the packaged android emulator; 3, 4 and 14 once on the installed phone, since the fan and the keyboard are where a webview lies.
3. **refactor.** house rules; an independent adversarial review of the diff; report runtime lines and branch sites before and after for `SelectionDock.tsx` (541), `useSelectionComposer.ts` (602), `HighlightColourPicker.tsx` (137), `LinkedTodoDialog.tsx` (86), `media.module.css` (458), `SwitchboardTask.tsx` (446), `rows.ts` (484), `CompactAnnotations.tsx` (328). time each rule-13 input from its event to the first frame showing its result, five warm samples per platform. **every sample ≤ 400 ms.** report host, build and worst sample.
4. **finish.** land g. hash and reopen named red, green, post-refactor and timing evidence outside scratch; report check and cleanup outcomes separately. delete the journeys after the final candidate passes. keep the model and this table. deployment and the apk release are separate decisions; an installed build shows none of this until one ships.

| journey | observable pass |
| --- | --- |
| 1. rest | on a phone, select a sentence: within 400 ms the band is its brow and one 48 px row of five captioned signs whose centres share the disc's line; the signs end 12 px short of the disc. no other row exists. scroll the page: the band stands. tap the text: the band is gone and the reader's box is the baseline's. |
| 2. mark | tap highlight: the mark stands in the sticky colour and the selection's handles are gone; no notice; the bar stays; sampled every frame, no sign's box changed. tap the page: the bar leaves. tap a link in the page instead: it opens. tap a button in the text (a post's action, a citation): it acts and the bar stands. with handles still up (`more` opened and closed), record whether one tap on the page releases or two. |
| 3. fan | hold highlight: five swatches stand above it and the legend's boxes are unchanged. slide to blue and lift: the mark is blue. the next selection's sign wears blue, and still does after reload. hold and lift on the sign: the fan stays; tap pink. on a marked passage a tap opens the fan with its colour checked and enabled. no swatch deletes. |
| 4. note | select, tap note: the field is focused, lit and says `note…`; the keyboard is up. type, tap note: one command holds the highlight and its note; the bar leaves. tap the mark: the slip shows the note; tap note: its editor has focus and what is typed there is saved without a send. on a mark with no note: tap note, type, tap note: the note exists and the bar left once it did; the same by `enter`; no `save annotation` button was drawn. with a first note half typed, tap the page: the bar stands; `escape`, confirm, reopen the mark: the discarded words are not there. with a card question already in the field, saving a first note by note or enter keeps the full question editable and saves only the note. |
| 5. ask | no words: the librarian opens holding the passage, focused, nothing sent. with words: the question goes with the quotation. the document has no new mark. a cold or stale model selection refuses before handoff and keeps the question. if model admission is lost after handoff, the librarian reports the reason and retains the seeded words. |
| 6. card | select, tap card, type two lines, tap card: one note, one highlight bound to its passage, one link, role card, the answer the highlight; `card added.` stands with `undo`; undo removes all four. from a mark: the answer is that mark and no second highlight exists. a second card retracts the first notice. a stale notice or a notice whose card is no longer undoable never undoes another group's work. |
| 7. type, then tap | with note lit, type and tap ask: the words reach the librarian and no note exists. type and tap card: they are the question. desktop: `enter` sends to the lit sign, `mod+enter` asks. |
| 8. words hold | with words, tap the page and scroll it: the bar and the words stand. select other text: the shipped confirmation. clear the field, tap the page: it leaves. `escape` and android back with words: the confirmation. back while adjusting: the adjustment is cancelled. |
| 9. freeze | the shipped selection journeys: handles adjusted then a sign tapped acts on the adjusted range; a control's own focus does not lose it; tab from the page to the bar keeps it; starting a new range while adjusting keeps the session. |
| 10. answers | with a commit held in flight, tap each sign: each acts or a notice on the brow states the reason. press a sign over a range that will not fix: it says `select a passage first.` hold a send past 400 ms and check its pending acknowledgement. fail a commit after editing: the notice stands on the brow with `retry`, the words are kept, and no box of the bar changed while a finger was down. retry after editing or clearing uses the original frame and preserves later edits. delete a mark under words, here and from a second pane: every sign refuses with the same sentence; clearing releases. delete it from a second pane while its card is held in flight: once the commit settles the same sentence stands. delete a mark with no words: the bar leaves. |
| 11. adjust and more | on a phone, `adjust selection`: the row is the sentence, `cancel` and `apply` at the legend's height; apply returns five signs. `more` on a mark offers `delete highlight` in danger ink. |
| 12. no todo | no passage surface offers a todo: the reader's `more`, the compact reader's dialogs, their strings. the compact reader's buttons read `note`, `ask`, `card`. |
| 13. one name | the nexus's typed legend reads `note · ask · page`; `ask` wears one glyph in the nexus, the reader, the action catalog and the command rows; `/cards` wears `Icon.Card`; none of the gone strings is in a file this cut owns. |
| 14. held | over a reader selection, tap the disc: the bar was not released, and the nexus shows the passage and its source; `note` and `ask` pair, `page` does not. type a gloss, tap note: today holds one note, the gloss then the passage; opening the embed lands on the exact selection; the document has no new mark. `ask` with a gloss: the librarian opens beside the reader with both, sent; with none: opened holding the passage, nothing sent; words left in the reader's field are still in its bar. over a pdf selection: `note` says its sentence and writes nothing; after highlighting it, the embed is the highlight and opens at its place. `use as words`: the text is in the field and all three pair. backspace in an empty field: the slip is gone. over text selected in a note: the text slip, and `note` writes gloss, break, text. closing the nexus: the reader's bar still holds its passage. desktop, by key and by a mouse press on a nexus control: the same passage is held. |
| 15. ink | a new mark's first frame shows ink and its last equals the mark; it ends within 220 ms; at no frame are the stroke and the mark both drawn. reduced motion: at once. |
| 16. desktop | the same five as bare glyphs in order; the field open, lit note on a selection and ask on a mark; right-click and hold open the fan; copy and share are in `more`; a click on the page with words leaves the popover standing; a press on the pane strip acts at once, and the popover neither blocked it nor closed; in another pane and back, the popover stands; with focus in a chrome field, `escape` does not close it and the player's keys still work. |
| 17. presentation | press, study, solar; 320, 360, 384, 412 portrait; text at 200% (the row keeps its height, a caption that cannot fit is absent, every sign is reachable and named); forced colours; a screen-reader pass of 1–6: each sign's name, its lit state, a refusal's reason. |

### desktop rehearsal evidence

the results here are the retained record. local rehearsal files were removed at closure.

baseline `782f24b76` passed the freeze control on desktop. the red replays show the old rest row, mark, fan, note, ask, card, cross-sign send, release, responses, adjustment, todo, vocabulary, nexus and desktop behaviour diverging from the new journeys. cases interrupted during workspace entry were inconclusive. the runs were `nexus-legend-red-782f24b76-desktop-03` and `nexus-legend-red-782f24b76-desktop-04`.

on desktop at runtime `83685df6b`, chromium 156 at 390 × 844 passed 58 of 62 case executions. 28 cases passed twice. a seat case and a cleared-card retry each passed once and stopped once during workspace entry. a targeted replay passed the first two cases twice. the pdf import stayed in preparation on both attempts. with a published pdf fixture at `c48d686aa`, both replays refused the fresh citation without writing, then saved one highlight embed. activating the embed once opened the exact quads on page 2, despite the repeated quote on page 1. selected text from a note passed twice, including dismissal and today capture with a gloss. first-note retry, busy enter, deletion from a second pane, and the ink handoff each passed twice at `83685df6b`. the two ink handoffs took 166.6 and 200.0 ms.

all eight timed inputs passed five warm samples each. the worst was hold at 332.3 ms. the other maxima were selection 37.9, highlight 172.8, note focus 44.5, card focus 48.5, note send 29.7, more 241.2 and disc 151.0 ms. the browser measures actual editor focus. installed keyboard visibility belongs to android qualification. the receipt in `nexus-legend-green-83685df6b-desktop-02` records the check and cleanup separately. the named evidence was reopened and hash-checked. the checkout was removed.

the `c48d686aa` replay again passed all 40 warm samples. the maxima were selection 39.4, highlight 129.8, hold 326.4, note focus 23.9, card focus 41.5, note send 30.2, more 213.1 and disc 125.0 ms. both pdf replays and the timings were reopened and hash-checked under `nexus-legend-final-c48d686aa-desktop`.

runtime `4df1d433e` passed all 40 warm samples. the maxima were selection 36.2, highlight 112.9, hold 345.8, note focus 27.2, card focus 41.3, note send 30.2, more 277.4 and disc 141.8 ms. the full replay passed 65 of 72 executions. six misses came from intercepted setup clicks or ambiguous locators. one note saved after another pane's recolour passed once and failed to show its note after reopening once. the two dedicated ask cases passed twice each. the loaded stale model kept the draft in the reader. typed rejection after handoff kept the quoted question editable in the librarian and made no run, note or highlight. the receipts were reopened and hash-checked under `nexus-legend-final-4df1d433e-desktop` and `nexus-legend-reader-ask-4df1d433e.BKLy5Y`. the detached checkout was removed.

targeted replays on the same runtime passed the published-link tap, lift on the highlight sign, pink selection, checked swatch, bare-mark deletion, empty ask and selected-note capture twice. a stale undo refused while the next card was held. the next card then reversed only its own note and edge. a second pane's card retired the first notice, and a card queued behind deletion kept its question with no new card write. the durable note-body probe preserved a recolour from the other pane. these were the `nexus-legend-native-replay-4df1d433e-desktop` and `nexus-legend-cross-pane-*4df1d433e.*` runs.

### packaged android evidence

the exact `4df1d433e` apk signed in on the stock-resolution android 16 emulator, with webview 133 at 412 × 839 css px. all 35 warm samples across seven gates met 400 ms. the slowest was hold at 343.6 ms. six close-handle taps restored a reachable note sign. the focus checks saw focus during the trusted tap and the real ime after it. the cold sample maximum was 798.6 ms. the bar was already gone when the fixture reached the native highlight timing tap. adb later went offline before the packaged journey matrix. package uninstall and mapping removal could not be confirmed. the read-only emulator, private adb server and detached checkout were removed. receipts and diagnostics were reopened and hash-checked under `nexus-legend-native-final-4df1d433e-desktop`.

### source size after review

physical lines and typescript syntax sites at runtime revision `4df1d433e`, compared with `782f24b76`. sites count conditionals, case/default clauses, loops, catch clauses, short-circuit operators and optional chains. css has no typescript sites.

| file | lines | sites |
| --- | ---: | ---: |
| `SelectionDock.tsx` | 541 → 567 | 366 → 377 |
| `useSelectionComposer.ts` | 602 → 729 | 435 → 507 |
| `HighlightColourPicker.tsx` | 137 → 0 | 39 → 0 |
| `LinkedTodoDialog.tsx` | 86 → 0 | 33 → 0 |
| `media.module.css` | 458 → 401 | — |
| `SwitchboardTask.tsx` | 446 → 364 | 257 → 209 |
| `rows.ts` | 484 → 477 | 158 → 156 |
| `CompactAnnotations.tsx` | 328 → 329 | 208 → 199 |
| total | 3,082 → 2,867 | 1,496 → 1,448 |

## decisions and their costs

- **one row of five everywhere.** cost: desktop loses one-click copy and share; they are in `more`. `mod+c` still copies a live selection.
- **no close control.** cost: with words in the field the bar cannot be tapped away; the reader clears or sends. on desktop a press on the page no longer raises the loss confirmation. it holds.
- **a tap releases; a scroll does not.** i told the owner the bar would leave on scroll. a scroll begins as the event a selection begins with, and releasing on it strands a live selection without its bar. cost: after a mark the bar stands while you read on, until a tap. on desktop a press on chrome or in another pane no longer closes the popover: it waits on its pane as the phone's band does, and only a click on the page, `escape` or a new subject ends it. while focus is in chrome the popover stands but takes no key: `escape` there does not close it. one unknown: whether a webview delivers the click that dismisses a standing selection. if it does not, that tap clears the handles and the next releases; journey 2 records which.
- **the reader reports the tap that hit nothing.** `MarkEvent` gains a meaning and two surfaces a line each, so the dock does not guess what a click meant. cost: the cut reaches into `lib/documentReader`, which i had kept out.
- **highlight never takes words.** the prototype let it. cost: a coloured note is two acts, a pick and then note. the gain is that each sign does one thing.
- **on a reopened mark, note opens its note (owner).** cost: words typed in the field first stay in the field when note is tapped. the lit sign and the placeholder say so before the first key. a first note is saved by the note sign, not as it is typed: that is `HighlightAnnotation`'s shipped rule for creation, and it costs the component one prop where i had promised none.
- **on a phone a question is typed in the librarian,** not the bar: ask with an empty field leaves at once, as the nexus's places do (owner). cost: no draft of a question beside the text on a phone, short of opening the field by note or card first.
- **the reader's `enter` on a reopened mark asks.** it did nothing. cost: an `enter` meant as a line break sends a question; `shift+enter` breaks.
- **no `alt+enter` in the reader.** i said otherwise earlier. `enter` already notes when note is lit, and a second chord for the lit place teaches nothing.
- **remove stays in `more`, with no undo (owner).** `delete_resource` has no inverse. the fan holds colours only.
- **a card from a mark (owner).** amends cards.md. "own" holds by construction: only the reader's own marks reach the bar. cost: one mark can answer many cards; deleting it shows `answer missing` on each.
- **the compact reader keeps its dialogs (owner).** cost: a second passage grammar survives on x captures, recorded.
- **the nexus's `ask` over a passage is the reader's ask.** it opens beside the reader. cost: the nexus's choice of where a place opens does not apply to it.
- **the nexus's `note` over a passage makes no mark (owner).** cost: `note` in the reader marks and `note` in the nexus does not. the word is the act; the glyph, `Note` or `Today`, is the place.
- **a pdf passage cannot be quoted into today.** a geometric selection has no saved-passage binding, as cards.md already found. the nexus refuses and says to highlight first; it never marks on its own. cost: one more step for pdf, until pdf passages can be bound.
- **a whole highlight embedded in a note opens its saved source location.** the note editor supplies the existing reading address for inline and block embeds. reaching the highlight's detail now takes its separate annotation or detail link.
- **`page` does not pair while a slip is held.** cost: a page from held text is two taps, `use as words` then page. the alternative drops the slip in silence.
- **the legend is 48 px in the band and 56 px in the nexus.** one component, one custom property. the band's row is the disc's, so the disc reads as the row's sixth sign. cost: two heights for one name.
- **one 400 ms hold threshold.** the menus plan sets the shared threshold for the fan and nexus. time the first usable frame from hold completion in the browser and webview.
- **the wipe runs for 160 ms.** the first browser replay measured a 233.3 ms handoff with a 200 ms wipe. the final line's animation event now owns the handoff. the shorter animation leaves room for the browser's start and delivery frames.
- **one recovery notice per durable write.** a visible passage supplies the account notice's place, exact retry and draft copy action. on leaving the pane the account takes its presentation back. preparation failures still belong to the passage. this adds one explicit address to the feedback contract.
- **the reopened note belongs to the visit.** the composer identifies its protected work by the same visit and highlight as the note editor. hiding an editor can no longer release its first note if another pane deletes the mark.
- **the local write checks its answer.** a reopened card binds the exact capture revision when it lowers. saving a highlight's note keeps the live colour. a note or recolour refuses a deletion already in the snapshot. a committed card may later lose its answer, and concurrent touches the deletion never observed still merge. the first note reaches the shared document after commit. when independent work holds that same slip open, its creation has no editor undo step. later edits keep their undo.
- **one card notice across panes.** the new exact undo control takes the last card's place and keeps its own pane address. a focused prior control goes away when another card commits.
- **`Still` has two exemptions.** a note that settles while a finger rests on another sign takes the bar away under it, and a mark deleted elsewhere changes the slip. local commits settle in milliseconds; deferring either to the lift costs a pointer ledger in the engine.
- **the engine is cut in two prs.** c adds and d deletes, so the shipped dock stands on the new engine for one pr. cost: for that pr the engine carries `setColor`, `chatIssue` and the outside-click reason beside their replacements.
- **this lands last of four.** foot, stow and seat each edit a file this cut rewrites. cost: it waits. landed first, the seat's band row and the foot's brow would need rewording, and stow's legend sign would land on a moved strip.
- **the 5× cut remains unmet.** the eight measured files lose 215 source lines. the complete web change adds 684, including shared press admission, ink, held passage routing and exact draft recovery. a stronger cut needs a smaller feature surface or a separate simplification of the shipped selection and authored-writing machinery.
- **handset qualification is deferred.** if a webview cancels the pointer after its own long press, the fan stays open for a tap. the installed-phone replay must establish whether the slide works on that build.
- **the share page keeps `add to today`.** it is a fourth surface and not in this cut. cost: the today act has two names until it is.
- **journey 10 may be half manual.** the lab cannot fault a local commit today and no product seam is added for it.
- **deleting the journeys** gives up continuous coverage.

## non-goals

todos in the outline and the work surfaces; the compact reader's grammar; undo for a deleted highlight; `whole sentence`; haptics on a mark; binding pdf passages; the share page; the disc's placement and the seat; the desktop popover following scroll ([issue](issues/selection-dock-does-not-follow-scroll.md)); a model-drafted card question; one-tap ask prompts; the highlight palette's light and dark colours; ios qualification; `NoteEditor`; the freeze protocol's internals; which chords are spelled how ([issue](issues/key-chords-spelled-three-ways.md)).

## records

- the cut closes `reader-passage-field-note-or-question-ambiguous`, `thumb-index-quotation-slip` and `highlight-colours-disable-current-colour`. the note sign supersedes `release-selection-annotation-icon`. installed-phone evidence is tracked in [handset qualification](issues/legend-handset-qualification.md).
- add: `issues/compact-reader-second-passage-grammar.md`; `issues/deleted-highlight-has-no-undo.md`; `issues/passage-whole-sentence.md`; `issues/pdf-passage-cannot-be-quoted.md`; `issues/share-page-says-add-to-today.md`; `issues/legend-handset-qualification.md` for journeys 1–8 on the installed phone after an apk ships.
- amend cards.md, capture by hand: the reader's `card` sign replaces `add linked card`; the question is typed in the field; a highlight of the reader's own may be the answer.
- amend unified-work.md, nexus capture and linking: the reader no longer captures a linked todo (owner, 2026-12-09).
- amend seat.md: its band row names `.selectionInputRow` and its case 4 taps `close`. after this cut the foot row is the band's last row and there is no close. the schema is unchanged.
- [reader-pr2-over-line-budget](issues/reader-pr2-over-line-budget.md): add this cut's measured delta for the hosted pane.

## review

adversarial opus passes on 2026-12-09, one reviewer. every finding was checked against the code before it was folded; all held.

**first pass: revise.** three blockers, thirteen further findings.

- the overlay dismisses on pointerdown and the disc opens on pointerup, so releasing on an outside press closed the draft before the nexus could take it, and a scroll released a live selection. release became a tap on the page; the phone's overlay is untouched and back keeps its shipped meanings.
- a pdf selection has no passage binding. `cite` is nullable and the nexus refuses.
- the card minted its own highlight id beside `submit`'s. `CardAnswer` carries the id.
- the collapse rule would have ended adjusting sessions and tab-to-bar. it is narrowed to sessions that are not explicit and hold no activation.
- a mark's first note is saved explicitly by `HighlightAnnotation`, and `release` ignored its words. the note sign saves it; `release` asks the guard.
- library members' marks never reach the bar. `own` and its refusal are deleted.
- the held ask went through a second path that always sends. the reader owns its ask.
- pr c deleted what the shipped dock still called. c retypes, d deletes, and held moves a rank later.
- stray strings and a second `captureToday` caller sat in files no pr owned. they are assigned or named.
- the model gained presses that fail to fix, deletion from elsewhere, and a slip that knows what it shows.

**second pass: revise.** the three blockers closed; ten of seventeen findings closed and seven partial; one new blocker, seven further findings.

- on desktop, counting every press off the page as inside the popover left it standing over a pane strip it also blocked. the popover takes the phone band's overlay options: it neither closes on chrome nor blocks it.
- a click listener on the scrollport could not tell a tap from a link, an apparatus mark or a control. the reader's surfaces report the tap that hit nothing.
- the first note could be saved by the host but not abandoned, and its save could refuse in silence. the prop carries both, and a reason.
- c was not additions only, the builder it leaned on did not exist, and `chatIssue` had no owner. named.
- the model looked away from a deletion during a commit, where the shipped effect never looks again. modelled; the engine looks when the commit settles.
- the nexus's ask lost its refusal, and ink had no way to learn a new mark. the ask returns its line; the dock tells the host.

**third pass, on the second fold alone: accept.** no blocker; three majors and three minors, each the reviewer's own fix, folded.

- on the text surface a button in the text would have counted as a tap on the page. the surface reports only non-interactive targets.
- a popover that stands through presses on chrome also kept escape, the player's keys and pane focus. it is eligible only while focus is in the reader or the popover; the dead tab clause is gone.
- a first note saved by `enter` could not end the bar. the component tells the host when the commit completes.
- clearing the selection on a settled mark could clear a newer one; a gloss ask still checked the field's words; the model's retry was instantaneous and `more` opened on a lost mark. all three corrected, the model rerun.

the third fold has not been read again.

## owner answers, 2026-12-09

1. cut the linked todo from passages. a flat ruled legend, not a floating capsule. ask with no words opens the librarian holding the passage.
2. the nexus takes the words, the signs, the shared legend and the held passage; `use this text` goes.
3. the compact reader is trimmed, not converted.
4. a card may be made from an own highlight.
5. remove stays in `more`, as shipped.
6. land after the foot's docks.
7. on a reopened mark, note opens that note.
8. the nexus's note over a passage quotes it and makes no mark.
9. of the extras, the ink stroke ships.
