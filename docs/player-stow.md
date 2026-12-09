# player stow

**promise.** on a phone the player bar exists only when it has an episode or a fault to present, and a flick puts it away. while it is away, a ring on the nexus disc witnesses the sound. the palette's pinned sign opens now playing from every state. account is the last sign in the strip. baseline `ecb19f703`. owner decisions of 2026-12-09 are marked **(owner)**.

## what the listener sees

| thing | rule |
| --- | --- |
| bar | present for `Stopped`, `Starting`, `Advancing`, `Active`, `NotResponding`, `UpdateRequired` and a failed queue read. absent for `Empty`, `Finished` and an unread or reported queue **(owner)**. nothing is reserved at launch; the bar arrives when the read lands **(owner)**. the sheet and the keyboard hide it as today. |
| stow | a downward drag of 24 css px on the bar, or `hide bar` in the sheet, stows it. the choice lasts the tab session, per account **(owner)**. stowing never stops, pauses or mutes. a shorter drag returns the bar. |
| return | `show bar` in the sheet, or any play the listener starts: the four existing `onExplicitPlay` sites (play, queue select-and-play, resume, retry). that includes a headset or lock-screen play in the browser, which runs `resume`, and the outcome slips' `retry`. one rule on both viewports **(owner)**. auto-advance, a start the app never commanded and the sign leave the choice alone **(owner)**. |
| ring | while the disc is on screen and the mode has a bar, exactly one of bar and ring stands. the ring therefore also stands while the keyboard hides an unstowed bar. it carries the rule's progress and cold pose. a fault shows a dot and no arc. |
| sign | pinned at the legend's end on the blank root page; `results` takes the seat when typed, as it took account's. a tap closes the palette and opens now playing on the player. it works in every mode **(owner)**. it wears the rail's glyph and marker. closing a sheet opened with no bar returns focus to the pane, as today's fallback does. |
| account | the last sign in the scrolling strip, after import **(owner)**. its menu and its sheet are unchanged. |
| desktop | no behaviour change, save one repair: an account change now reads that account's stored choice. the choice is one per tab, so a window hidden on desktop and then narrowed to the phone's width is stowed there too. |

## content owners

each owner fixes what good looks like before green, as one table of states × themes in the pr description, and the cases assert it.

**legend designer.** sign: accessible name `now playing`, `aria-haspopup="dialog"`, description from `playerStatus`. the marker is the rail's: a dot while sounding, `!` on a fault, never colour alone. no artwork: the legend is line glyphs. good means the seat never moves between modes and the strip opens at its start with account off-screen at 390 css px.

**stow designer.** ring: a 2 px open arc in the disc's 3 px margin whose gap holds the pane count; played in the accent, the rest a hairline, cold in `--edge-strong` with the rule's timings; gilt in elvish, system colours in forced-colors. disc description while the ring stands: `playerStatus`'s line, else `player bar hidden`. sheet row: `hide bar` / `show bar`, one seat after the utilities, present whenever the mode has a bar. motion: the bar follows the finger from the first move past 8 px; on commit it leaves downward and the disc glides to its new rest in `--duration-base`, `--ease-snap`. reduced motion keeps every change and removes all travel. good means the line reads as becoming the ring, and nothing moves that the listener did not move, except the engine-driven changes named under trade-offs.

**doherty.** each gesture paints its first response in the frame it lands. stow, return and sign-to-sheet each complete within 400 ms wall clock, unthrottled. an observation over 400 ms fails.

## capability and state

one owner, `lib/player/presentation.tsx`, holds how the player is presented. the bar mode stays `barModel`'s pure reading. nothing else stores presentation.

```ts
interface PlayerPresentation {
  visible: boolean;                        // the listener's choice on both viewports
  sheet: "Player" | "Queue" | null;        // now playing on the phone; replaces sheetOpen + sheetTarget
  show(options: { focus: boolean }): void;
  hide(): Promise<void> | undefined;        // native snapshot update, when animated
  openSheet(target: "Player" | "Queue"): void;
  closeSheet(): void;
  regionId: string; railRef; regionRef;    // unchanged
}
// lib/player/barModel.ts
miniKeys(mode: BarMode): ReadonlySet<"upNext" | "disc"> | null   // null: the phone has no bar
playerStatus(session: PlayerSession): { failed: boolean; sounding: boolean; description: string | null }
```

- **derived, never stored.** `bar = phone ∧ visible ∧ miniKeys(mode) ≠ null ∧ sheet = null ∧ ¬typing`. `ring = disc on screen ∧ miniKeys(mode) ≠ null ∧ (¬visible ∨ typing)`. absence and stow join the surfaces' existing `suppressed`, so the slot is hidden, inert and unregistered and the disc drops; an empty footer would still hold it up.
- **storage.** `sessionStorage["nexus:player:<accountId>"]`, `shown | hidden`, default shown. the old `nexus:desktop-player:` key is not read; it was session-scoped. the provider re-reads on an account change: today `explicitChoice` is never reset, so a second account inherits the first one's choice.
- **transitions.** `visible` changes only in `show`, `hide` and an account change. `sheet` closes on a viewport or account change and when a target opens from it, as today. the model treats a choice as one step. in the browser, issuing it writes the tab choice and replaces the only callback authorized to publish it. a later choice or account change retires that callback. a drag keeps its final offset through capture, and its completion can clear only that drag's offset.
- **model.** [PlayerStow.tla](models/PlayerStow.tla), tlc `2026.12.06.053005`, the committed draft checked 110 distinct states. the two-account model checks 1,180 distinct states. `TypeOK Witness Spare PhoneOnly Door Reveals Sticky AccountChoice KeepsOtherAccounts` hold. each mutation fails its own property: `TypingRing=FALSE` → `Witness`, `PlayShows=FALSE` → `Reveals`, `SignShows=TRUE` → `Sticky`, `IdleBar=TRUE` → `Spare`, `SignIdle=FALSE` → `Door`, `SwapReads=FALSE` → `AccountChoice`, `EngineShows=TRUE` and `SwapWrites=TRUE` → `Sticky`. each step records its cause so an engine start cannot satisfy the property by looking like an explicit play. the model abstracts the engine into modes, folds a reload into a switch to the same account, and assumes successful session storage. every write changes at most the active account's choice. an account switch reads its destination and writes nothing. writing it found the keyboard case: a ring tied to stowing alone leaves a typing listener with sound and no witness. scope: with the reader's chrome put away the disc is gone too, and sound has no witness. that is the reader's existing contract.

## work split

paths are relative to `apps/web/src/`. two prs in order; pr 2 needs pr 1's contract. within a pr the rows share no file, and the first row publishes its contract before the second starts. no wire, schema, migration or native change.

**pr 1 · `feat/player-legend`.** complete alone: nothing is stowable yet, so nothing can strand.

| owner | exclusive files and cut |
| --- | --- |
| presentation | `lib/player/presentation.tsx`, `lib/player/barModel.ts`, `components/player/GlobalPlayerSurfaces.tsx`. publish first: `sheet`, `openSheet`, `closeSheet` and `playerStatus`, the rail's status reading moved. delete the surfaces' `sheetOpen`/`sheetTarget` pair. `miniKeys` returns null for the absent modes; null joins `suppressed`. |
| legend | `components/switchboard/SwitchboardTask.tsx`, `components/nexus/useNexusController.ts`, `components/appnav/AppNav.tsx` and its css, new `components/player/PlayerGlyph.tsx` and css. move `AccountMenu` to the strip's end. the sign is a plain `onClick`, as account's trigger is, calling a new controller exit `nowPlaying()`: the close guard, `openSheet("Player")`, then `finishNavigation(null)` so the palette does not reclaim focus. `PlayerGlyph` is the rail's icon and marker, moved; the rail and the sign are its two callers. |

**pr 2 · `feat/player-stow`.**

| owner | exclusive files and cut |
| --- | --- |
| stow | `lib/player/presentation.tsx`, `components/player/GlobalPlayerSurfaces.tsx` and css, new `components/player/useBarMode.ts`, new `components/player/stow.css`, `app/(authenticated)/AuthenticatedShell.tsx`, `lib/ui/dragGesture.ts`, `components/ui/MobileSheet.tsx`, `lib/mobileShell/viewport.tsx`. publish first: `useBarMode()`, the session-and-summary reading moved out of the surfaces, and `useTypingSuppressed()` in `viewport.tsx`, the mini's keyboard suppression with its held press. the phone honours `visible`; rename the storage key and re-read it per account. delete the desktop gate on `onExplicitPlay`. lift the sheet header's drag into `useDismissDrag({ dismissPx, admit, travel, onDismiss })`: `admit` refuses a press or names its capture target, the pressed control or else the surface, and a moved gesture's click is suppressed in capture, as the header does now. the sheet (96 px) and the mini (24 px, `touch-action: none`, travel on `translate`) are its two callers. add the sheet row to the surfaces' sheet children. on the phone, with the sheet closed, `show` and `hide` commit inside `document.startViewTransition` with `flushSync`; with it open they commit plainly. the mini and the disc carry their names on local classes; `stow.css` is a global sheet imported by the surfaces, as `chrome.css` is by `chrome.tsx`, and holds the unnamed root and the `::view-transition` rules, which take no pointer events. |
| witness | new `components/player/PlayerWitness.tsx` and css, `components/player/PlayerRule.tsx`, `components/switchboard/NexusButton.tsx`, `components/switchboard/Switchboard.module.css` (the disc's `view-transition-name` only), `components/nexus/Nexus.tsx`. export the edge's fraction as `usePlayedFraction(clock)`. `NexusButton` takes a `witness` child and an optional description; `Nexus` passes `PlayerWitness`, which reads `useBarMode`, `useTypingSuppressed` and the presentation. only the ring's leaf reads the timeline, and it is mounted only while the ring stands. |

**hard cut.** no flag, no fallback path, no old key, no second sheet state. a browser without view transitions commits at once: motion is the only thing it lacks. budget, not estimate: pr 1 at most +70 handwritten lines net, pr 2 at most +200; report the count and explain any excess.

**records to change with the code.** [early tap](issues/switchboard-early-tap-closes-account-sheet.md): the fixed-end target is now the sign; repeat the immediate tap there. add `issues/player-stow-handset.md` for the owner's deferred checks, including whether the installed app's lock-screen play returns a stowed bar. [account condition](issues/account-condition-mute-on-phones.md) stays open.

## acceptance

lab emulation only **(owner)**: the disposable lab's chromium at 390×844 with touch, cases under `apps/web/.nexus-lab/cases/`, run through `scripts/lab`. cases use accessible names and roles, never class names. each case also times its own gesture against the 400 ms rule.

1. **red.** write a pr's cases first and record each failing on the baseline. the two controls must pass there.
   - *absent* (pr 1). an empty queue shows no `media player` region and the disc rests at the safe inset plus 12 px. the same holds after a queue finishes; the sign then opens a sheet reading `queue finished`.
   - *legend* (pr 1). blank palette: the pinned end control is `now playing`; `account` is the strip's last control and its sheet still opens. ten immediate sign taps with no waits each leave the palette closed, the `now playing` dialog open and focus inside it.
   - *stow* (pr 2). with a stopped episode, a 30 px drag removes the bar, drops the disc by the bar's height and stands the ring; a 10 px drag changes nothing and opens no sheet; a tap still opens the sheet. a reload keeps it stowed. `show bar` returns it; `hide bar` stows it with focus still on the row.
   - *sticky* (pr 2). stowed and playing: sign, pause, close the sheet. still stowed. seek to the end with the sheet's rule and let the next episode start. still stowed.
   - *reveal* (pr 2). stowed: play from an episode row, and separately resume from the sheet's disc, then close the sheet. each time the bar stands and the ring is gone.
   - *typing* (pr 2). unstowed and playing: focus a pane text field. the bar hides and the ring stands. blur reverses both.
   - *reader* (pr 2). in a reader pane, stow and return leave the first visible line where it was.
   - *control: sheets* (both). the palette and the player sheet dismiss on a 100 px handle drag and refuse a click after a moved gesture.
   - *control: desktop* (both). at 1280 px the rail button, `hide player` and reveal-on-play behave as on the baseline.
2. **green.** all cases pass twice in a row. `./scripts/test` passes. tlc repeats the results above from the committed model.
3. **refactor.** bring the code to the house rules, count the lines against the budget, take an independent adversarial review, then delete the cases and rerun the static checks on the cleaned head. keep the model.

## trade-offs and non-goals

- stowed and playing, an in-app pause is disc, sign, pause, close: four gestures. the headset and the notification remain.
- pausing and resuming while stowed returns the bar each time, and so does a `retry` that only saves a place. the owner chose one rule on both viewports over a phone exception.
- the installed app's lock-screen play may never reach the web command, so it may not return the bar. unverified; an owner check.
- engine-driven changes are instant: the bar's arrival at launch shrinks the pane by its height once, and a finishing queue removes the bar without travel. only the listener's own stow and return animate.
- the sign is one tap further than a bar toggle when you only want the bar back. it buys a sign that is never dead.
- handset flick feel, android back, talkback and the webview's view transition are unproved until the owner's checks.
- not in this cut: a dismiss button on the mini; stop-on-hide; a flick up on the disc or the mini (it takes the gesture [the pane scrub](issues/thumb-index-scrub.md) wants); artwork in the legend; a stored first-frame hint; any surface for the account's condition; video; haptics.

## qualification

the pinned chromium baseline at `ecb19f703` retained the bar and its geometry for empty, unread and finished queues. it had no pinned player sign. the sheet-drag and desktop controls passed. the legend candidate at `b2281a5ba` passed eight cases twice. that candidate lacked stow, the visibility row and the typing witness. the episode-row reveal baseline at `adb6e982e` reached the real episode row and failed at the missing stow gesture. the baseline cannot enter stowed state, so later pause, advance and reveal behavior is established by the candidate journeys.

the scoped runtime changes are +59 lines for legend and +226 for stow. the stow excess buys interruption handling and first-frame feedback. the gesture keeps custody when its pressed control disappears, and an earlier native snapshot completion can retire neither a newer visibility choice nor a newer drag. the return cue uses the browser's active transition state. there is no second application presentation state.

on macbook, unthrottled chromium at 390 × 844 with touch passed all 22 cases twice on `41ce59d6f`. all 108 timed observations met 400 ms. the slowest was the elvish stow release at 328.5 ms. the frame checks observed the first move past 8 px and a visible response to return and sign activation. five room and motion screenshots per run were archived. the lab removed its owned runtime. docker retained an open handle to the clean detached checkout.

on the same runtime, `./scripts/test` passed using node 22. tlc passed the original model and the expanded committed model. its nine final logs were reopened and hashed. the check and its detached checkout cleanup each passed. evidence is under `~/.local/state/dev-server/evidence/nexus-player-stow-*` on macbook.
