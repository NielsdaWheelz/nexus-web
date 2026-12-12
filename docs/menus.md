# menus: a thing's verbs, at once, the same everywhere

**promise.** press `…` on anything nexus shows you, right-click it, hold it, or press `shift+F10` on it. its menu is complete in the next frame. nothing in it loads, arrives, moves or closes by itself. when two places show the same thing and their facts agree, its own verbs have the same words, order, row kinds and blocked reasons. each place supplies its own lines. every verb names the state it makes, so a menu one open out of date still does what it says. a verb that cannot be undone asks first.

**status.** implementation and verification, 2026-12-12. baseline main `821835309`. s merged as `da2e4a4b3` and k as `4cb1a7a97`. the integrated a–z cutover still has [budget caps](issues/menus-adoption-budget.md) and [the handset check](issues/menus-handset.md) open. the composed phone reader is tracked in the [sheet timing issue](issues/phone-sheet-admission-outlasts-400ms.md). owner rulings are marked **(owner)**. the [prototype](https://claude.ai/artifact/3wk8ECkLqvLFoRsQN7fwVS) records the intended look and gestures.

**scope.**
- every menu on a thing: the surfaces listed under boundaries.
- the five menus not about a thing (account, members, player more, map rail, reader navigation) take the new menu with their own rows.
- the inline glyph bars on rows and headers draw from the same verbs.
- out of scope: the colour fan, the reader's `reading options` and the dock's `choose highlight`. they share no menu code today or tomorrow.

## why today's menus fail

a menu asks the server what can be done at the press (`GET /resource-items/{ref}/actions`, `no-store`, `lib/actions/useResourceActions.ts:66`), instead of showing what the client already rendered.
- **wait.** a spinner for up to 5 s (`components/ui/ActionMenu.tsx:50`).
- **jump.** the server's rows arrive late, below on desk and above on phones (`:750-804`).
- **vanish.** a 1/64 px freeze guards the late rows and closes the menu: 15 recorded misfires, no recorded true positive (`:358-368`).
- **drift.** surfaces compose up to four tiers, in three casings (`Open`, `make task`), with `delete` above `open`.
- **ugly.** the panel is in the page's own colour, with a 1.04:1 hover and a blank icon gutter.

history: august cached facts beside the items and died reconciling them (`b737c7bf5`). october fetched on every open (`b7bedcf52`). this plan keeps no cache beside the record, and makes staleness harmless at the write.

## words

| word | meaning |
| --- | --- |
| thing | anything a surface shows that has verbs. the kinds are listed under verbs. |
| record | the data the surface rendered the thing from. the menu reads it; there is no menu cache. |
| subject | a thing's record, its place and its reader, built when the gesture completes. |
| place | where the menu opened, with its `here` verbs. |
| verb | one act, named by the state it makes: `mark finished`, never "toggle finished". |
| choice | a chosen verb as data. |
| face | what an open menu shows: its verbs, or turned over to ask. |
| host | the one owner of menu state per window. |

## rules

1. **at once.** opening reads and waits on nothing. the first frame after the completing event holds every row the menu will ever hold, at full opacity. there is no spinner, late region or `more actions`.
2. **still.** while open, no row appears, leaves, reorders or resizes, and a popover keeps its first placement. there are two exceptions, both caused by you: the chosen row's blink and the turn-over.
   - a live line (account sync) changes its words inside a box sized at open.
   - a viewport change re-lays out a sheet and never closes it.
   - an outside scroll or resize closes a popover.
   - device facts are read once, at open. the page beneath may change; the menu does not.
3. **one projection.** rows are `verbs(subject, device)`: one pure function over one catalog. a surface declares its subject; it never adds, removes, reorders or relabels a thing's verbs. the menu is `go · here · own`:
   - `go` is `open · open beside`, and `open` goes where clicking the row goes. it is absent in the thing's own header, and where the row opens nowhere.
   - `here` is the place's verbs.
   - `own` depends on the thing's record and device facts. with equal facts the thing has the same own rows everywhere it appears, including a book's row, reader header and media chip.
   - `link to…` keeps its `make` slot and uses the subject's link source, including an exact passage when supplied by the place.
4. **fixed slots.** go · here · use · keep · make · about · danger, with separators between groups that are present. paired outcomes share a slot. a verb that never applies to a kind, or to this thing, is absent. one that applies but is blocked now is dimmed, with its reason on the line, and stays focusable.
5. **fresh at the next open (owner: every kind).**
   - after the menu's first frame, the open asks the subject's own reader for fresh facts, passively.
   - the answer lands in the record for the next open and never touches this one.
   - every write, applied or refused, ends with the same request, beside whatever invalidation its command already publishes.
   - a write's answer is never installed into the record (the model found why).
6. **verbs are absolute.**

   | class | at the write |
   | --- | --- |
   | set | makes the named state true. if it already holds, the server changes nothing. the line names the state either way (`marked finished.`). |
   | order | carries the list's `expected_revision`, as today. |
   | create | a client-made id, or a server that coalesces, so a resend is the same creation. |
   | destroy | turns over first (rule 10). media removal also sends the `acquisition_revision` the record was read at, and is refused if the item was filed again since. destroying what is already gone succeeds. |
   | device | local, applied at once. |
   | chooser | opens its own surface, which may read and may ask again. |
   | navigate | goes somewhere, and may fetch a link first (`download original`). |

   - a refusal speaks one line from the catalog, keyed by verb and error code. a 404 says `this item is gone.`; an unknown outcome says `it may not have gone through.`. then the thing revalidates.
   - a set resent after another device changed the same fact overrides that change: last write wins.
7. **a row never loads or edits.** choosers and navigations may. an edit verb moves focus into the thing's own editor. the todo's inline editor becomes `status…` and `due date…` **(owner)**.
8. **one gesture grammar.**
   - **open.**
     - a mouse pointer down on `…` opens beneath it.
     - a right-click on the thing opens at the pointer, with the pointer over the panel's padding, never a row.
     - `shift+F10` or the menu key opens under the thing with the first row lit.
     - touch opens on a tap on `…`, or a hold of `HOLD_MS` = 400 ms on the thing. that is one constant for every hold in nexus **(owner)**; `WorkSection`'s 800 ms undo linger is not a hold.
     - a `contextmenu` event that follows a touch press opens no menu. android webview fires one on a long press. a passage marked `data-menu-select` keeps the platform's text selection through any enclosing menu target.
     - the opening touch's compatibility click chooses nothing, even if webview reports a physical click with `detail = 0` and retargets it to the new panel (`suppressPointerReleaseClick`).
     - the innermost thing wins: a chip inside a row opens the chip's menu. a thing under the topmost overlay opens nothing (`usePress`'s `admits`, the interaction owner).
   - **choose.**
     - a mouse release on a row chooses once the pointer has moved 4 px or 250 ms have passed, so the opening press's own release chooses nothing.
     - touch chooses by a tap. a drag scrolls, or dismisses the sheet from its head.
     - one highlight is moved by pointer and keys: `↑ ↓` (they wrap), `home end page-up page-down`, and typing, which jumps to the first match (1 s buffer).
     - `enter` or `space` chooses. `escape` closes and returns focus to the opener, or to the row that took its place.
     - `tab` closes a popover and moves on; in a sheet it cycles.
     - on a phone, back, a swipe down or a scrim tap closes the sheet.
   - **exceptions.**
     - a chip inside reading text or an editor answers right-click and `shift+F10`; touch keeps the platform's selection hold there.
     - a draggable thing (bullet, queue entry) drags on hold-and-move and opens on hold-and-release-in-place.
     - on the phone nexus, a hold on a result or a destination opens its menu **(owner)**.
9. **the choice completes, then acknowledges.** the verb runs when the choice completes. the row blinks once (off 50 ms, on 70 ms), then the menu fades over 150 ms over the effect. outcomes speak through the existing feedback stage, with `undo` where an exact inverse exists.
10. **danger turns the menu over** **(owner).**
    - the face is the question, the consequence (it wraps), the destroying row, an 8 px gap, then `keep`, lit.
    - `keep` always occupies the exact rectangle of the chosen row, and the rest stacks upward from it. if that would cross the viewport top, the question and consequence go below `keep` instead.
    - for 250 ms pointer choice stays locked. destruction requires a fresh primary down after unlock and a matching release on the same row and face. `escape` keeps.
    - the result: nothing destroys from one press, a release, a double press, a held key, or a slow second press that drifts a few pixels.
11. **words.**
    - lowercase. quoted titles keep their case in curly quotes, cut at 24 characters.
    - `…` means the verb asks for more before acting.
    - one word per act on every surface: menu row, glyph's accessible name, palette and shortcut list. two acts never share a word: the queue's move is `move to next`, not `play next`.
    - words only in menus; glyphs live on bars **(owner)**.
12. **material.** the house predicate (`lib/ui/useIsMobileViewport.ts`) picks a sheet, which is modal and owns back; otherwise a popover **(owner)**. `aria-haspopup` follows the same predicate, so it is right before the open.

## verbs

this is the whole catalog: each kind's verbs in slot order, with the fact that shows each. `go` (rule 3) is omitted. a fact named `verbs.x` is new in the record (s). "→ blocked" gives the dimmed reason. the lexicographer owns the final words; every act here keeps one row. rebaseline re-derives this table from `lib/actions/catalog.ts`, `project.tsx`, `useAuthoredActions.ts`, `useMediaActions.ts`, `ImportActions.tsx`, `services/resource_items/actions.py` and every surface's own sections. any act found missing is added before red.

**every kind with a ref.** make: `link to…` (chooser: the existing `LinkItem` overlay). the source is the thing's ref, or the place's passage when the place supplies one.

**media** (book, article, pdf, epub, episode, video). record: `MediaSummaryOut`, which gains `verbs`.

| slot | verb | class | shown when |
| --- | --- | --- | --- |
| use | play · pause · resume · replay | device | `can_play`; the word follows the player's state for this media |
| use | play next · add to queue | create | `can_play`; → blocked by `queueBlock()` |
| use | open transcript · request transcript… · retry transcript | navigate · chooser · create | episode or video, by `verbs.transcript`. queued or running → blocked: `the transcript is being made.` unavailable → blocked: `no transcript is available.` |
| keep | mark finished · mark unread (episodes: mark played · mark unplayed) | set | `consumption.state` |
| keep | undo … | device | the runtime's consumption undo items for this thing. offline → blocked; sending → blocked |
| keep | add to lectern · remove from lectern | set | the lectern store. unread → blocked: `checking the lectern.` failed → blocked: `the lectern did not load.` pending → blocked: `busy.` |
| keep | libraries… | chooser | always |
| keep | add to all | set | `media_kind = "podcast_episode"` and `verbs.feed_entry = "NotInAll"`. a non-episode with `"NotInAll"` gets neither add to all nor remove from nexus… |
| keep | download · download transcript · remove download · retry download · retry update · retry missing content · cancel download | device | `verbs.downloadable` and the pin row, word by pin state as `projectDownloadActions` does today (`project.tsx:955-967`). loading → blocked; unsupported on this device → blocked; offline → blocked |
| make | ask the librarian · share… | create · chooser | the scheme's capability |
| about | metadata… | chooser | always. retry metadata moves inside it |
| about | open source · download original | navigate | `verbs.source_url` · `verbs.has_file` |
| about | refresh source | create | `verbs.refresh`. its `"Blocked"` arm dims it with the given reason. a pending admission shows `retry`, or `reload` for a stale build (`project.tsx:670-691`) |
| about | retry source processing · repair source · repair search | create | `verbs.recovery`. a creator's offer is shown blocked |
| danger | reset progress… | destroy | `verbs.progress_resettable` |
| danger | remove from all… | chooser | a feed entry in the viewer's All (`verbs.feed_entry = "InAll"`). it opens the existing `RemoveFeedEntry` dialog, which reads its own facts and asks |
| danger | remove from nexus… | destroy | not a feed entry. without `verbs.can_delete` → blocked: `only its owner can remove it.` |

**external media** (a search result not yet in nexus). record: `MediaSubject` `External`. it has no `go`. keep: add to lectern (acquires first) and libraries…, as `useMediaActions` offers today; a continuation in flight → blocked.

**library.** record: `LibraryOut`, which gains `mutable`.

| slot | verb | class | shown when |
| --- | --- | --- | --- |
| use | mark all finished… · mark all unread… | chooser | always |
| keep | add unfinished to lectern… | chooser | always |
| keep | undo … | device | consumption undo items for this library |
| make | ask the librarian · share… | create · chooser | capability |
| about | metadata… | chooser | always |
| about | library settings… | chooser | `mutable`; without `can_manage` → blocked |
| danger | leave library… | destroy | `can_leave` |
| danger | delete library… | destroy | `mutable`; without `can_delete` → blocked |

**podcast or feed.** record: `FeedIndexItemOut`, or `FeedDetailOut` in its header. both gain `verbs`.

| slot | verb | class | shown when |
| --- | --- | --- | --- |
| use | mark all finished… · mark all unread… | chooser | always |
| use | transcribe all episodes… | chooser | a podcast |
| keep | add unfinished to lectern… · libraries… | chooser | always |
| keep | undo … | device | consumption undo items for this feed |
| keep | subscribe… · unsubscribe… | chooser | `verbs.subscribed` |
| about | metadata… · podcast settings… | chooser | podcast settings for a podcast only |
| about | open feed · open site | navigate | `verbs.feed_url` · `verbs.website_url` |
| about | refresh feed | create | always |
| danger | remove items… | chooser | `verbs.has_entries`. its dialog chooses which, and asks |

**discovered podcast** (a search or browse candidate). record: the candidate plus its `useFeedActionFacts` result, which its containing view reads, not the press.
- unresolved: subscribe…; about: metadata…, open feed, open site.
- resolved to a canonical podcast: the row's thing becomes that podcast. the resolution gains `title` and `verbs` (s), so the row can build it.

**page, note, highlight.** record: the authored store's `ResourceProjection` (`node/authored/src/types.ts:128`).

| kind | slot | verbs |
| --- | --- | --- |
| page | make | rename (focuses the title) · ask the librarian · share… |
| page | danger | delete page… |
| note | use | edit (focuses the body) · status… · due date… (a todo) |
| note | keep | make task · stop tracking task · track task again · make daily · stop repeating daily · repeat daily again · stop reviewing · resume reviewing, by the note's work designation. a note with completion history cannot change its work type: → blocked: `use a new note to change work type while completion history exists.` (`useAuthoredActions.ts:124`) |
| note | about | habit history (a daily) |
| note | danger | delete note… |
| highlight | use | edit · edit note · adjust bounds. the owner only; absent for a capture's highlight (`useAuthoredActions.ts:189`) |
| highlight | danger | delete highlight… (owner) |

a failed authored commit blocks the authored writes: `saving failed.` (`useAuthoredActions.ts:94`).

**message.** record: the turn's `ChatRunResponse`. from search and nexus, `retry answer` (`can_retry`) navigates to the message. the transcript's `retry turn` starts a new attempt for the captured turn. danger: delete turn… (`can_delete`).

**upload** (a tab-local intake line). record: `IntakeLine` (`lib/imports/intake.tsx:103`).
- use: retry upload, after a failed upload.
- danger: remove upload…, for an unfinished upload.
- `dismiss` without asking for a settled line; `dismiss…` turns over for an unknown line or a waiting replay. this replaces both `window.confirm`s (`ImportActions.tsx:87`, `intake.tsx:794`).

**an import** that the server has accepted is its media thing, in the import place (here, below). an import without media shows `import details` and its upload's verbs.

**destination, ref.**
- a destination (a nexus place) has `go` only.
- a ref is a chip whose record is not in hand. it shows `go` and `link to…` only, and is never a blocked or loading menu.
- a media chip resolves its summary at render through `useMediaSummaryIds`, so it is a media thing.

**here, by place.** these are today's place verbs, kept. words are normalized by the lexicographer.

| place | verbs |
| --- | --- |
| outline row | open (a checked sign, whose click opens nothing) · answer to the note above · select item · collapse · expand · remove from this page / unlink from “x” · view creation (`OutlineEditorRow.tsx:176-185`, `ResourceOutlineRow.tsx:414-421`) |
| nexus result | open matching passage (unavailable → blocked) · show excerpt (`NexusRow.tsx:184-201`) |
| chat turn | copy answer · copy question · references · answer details, as specified in [the colloquy](colloquy.md) |
| passage (the dock's `more`) | copy passage · share · adjust selection or relocate · delete highlight… (`SelectionDock.tsx:404-417`) |
| queue entry | move to next · move earlier · move later (order) · remove from queue (`QueuePanel.tsx:66-75`) |
| a list with a playback source | play from here (`project.tsx:879-883`) |
| a feed inside a library | remove from “x”… (opens the existing `UnsubscribeFeed` dialog for that library, as `projectFeedLibraryRemovalAction` does) |
| a cover with a removal | the removal its surface passes today (`ResourceCover.tsx:41`) |
| import | import details · dismiss |
| header | the pane's own verbs, moved as they are from `PaneShell.tsx:410-453`, with their own blocked reasons (`:421-436`) **(owner)**; the `drawing` choice (`SurfaceHeader.tsx:142`) becomes two set verbs, `show drawing` and `hide drawing` |

the journal day's menu is its page's menu: `open page` is `go` and `edit title` is `rename`. a card's `open note` is `go`.

## capability and content

each designer fixes what good is before green, as one sheet in the pr: states × press, study, solar × fine, coarse, sheet. the cases assert it.

- **lexicographer: the catalog** (`lib/menus/catalog.ts`).
  - every verb's word, slot, class and order, and every here verb's word;
  - every blocked reason;
  - every refusal line (verb × error code);
  - every turn-over question and consequence, with media removal reusing `lib/media/removalCopy.ts`;
  - each glyph a verb has.

  good: each word is lowercase, at most three words, names an outcome, and is unique per act across the app. each reason and refusal states a fact in one line. the pr carries the verbs × kinds × places table, generated from the catalog.
- **typographer: material, rows, highlight.**
  - panel: `--surface-2` (press, solar) or `--surface-1` (study), 1 px `--edge`, `--shadow-4`, and a 4% inner top light in dark rooms. radius 12 over 6 padding. width is the content, clamped to 13–20 rem.
  - rows: `--text-sm`, weight 450. the trailing apparatus voice is in `--ink-muted`. heights: 30 fine, 44 coarse, 48 sheet.
  - highlight: `--accent` at 16% (20% in study), measuring ≥ 1.3:1. danger tints with `--danger`; disabled rows take a neutral wash.

  good: the panel separates from the page in every room, and no label wraps at 320 px.
- **interaction: hands, sheet head, choosers.**
  - the sheet head is a 40 px cover, the title in `--name-font` and the byline in apparatus.
  - a chooser opens where its menu stood, in the same material.

  good: every journey in proof passes by hand on the handset.
- **motion.**
  - popover: drawn at full opacity in its first frame, scaling from .98 to 1 over 80 ms from the anchor corner. out: a 150 ms fade.
  - turn: a 120 ms cross-fade.
  - menu sheets paint at their final position. they use `MobileSheet`'s viewport handling and dismissal.
  - hold: the pressed tint appears in the first frame and deepens from 120 ms.
  - reduced motion: no scale, no fade.

  good: the first frame after the gesture shows the menu, legible.

**doherty** (global hard rule).
- every input's first response paints in the first frame after it.
- for a press, right-click or key, the first response is the whole menu. it is usable within 400 ms, and in practice within two frames.
- a hold is a deliberate 400 ms gesture, not latency. its first response is the tint, in frame one. the menu is usable within 400 ms of the hold's completion (`touchstart.timeStamp + 400`).
- "usable" means the first row's centre hit-tests to that row, and the panel's computed opacity is ≥ 0.9.

## the machine

the host is a reducer, `step(state, event) → {state, effects}`. it replaces sixteen implicit invocation fields (`ActionMenu.tsx:62-80`), the host's hold timer and its session key.

| state | holds | entered by | left by |
| --- | --- | --- | --- |
| `Closed` | – | start; close | an admitted tap, right-click, key or completed hold sends `Open` |
| `Waiting` (`usePress`) | subject thunk, origin, down point, hold policy | a touch down on a thing | a move past 8 px or early release clears the press; elapsed hold opens an ordinary menu or arms a draggable thing |
| `Armed` (`usePress`) | subject thunk, origin, contact | a hold on a draggable thing | a move clears the press and the drag owns it; release in place opens the menu |
| `Open` | invocation id, face (`Verbs` or `Turned{row, until}`), lit row, opening gate, contact | `Open` from `Closed` | a choice, `escape`, back, an outside press, an outside scroll or resize (popover) → `Closed`; a danger choice changes the face to `Turned` |

- the shell evaluates `verbs(subject(), device())` synchronously on the admitted gesture. it sends `Open` and paints the captured frame in the same task. the reducer has no intermediate state for menu construction. the shell holds the captured menu, origin and reader while the reducer owns gesture state.
- gates:
  - the opening contact's 4 px move or 250 ms of elapsed time admits a mouse release.
  - on `Turned`, destruction needs a fresh primary down at or after 250 ms and its matching up on the same row. a held key cannot repeat a choice.
  - a terminal choice returns one close effect with its blink row and chosen operation row. the shell unmounts the face before running the operation.

**models.** tlc 2.19 on macbook.
- [MenuGesture](models/MenuGesture.tla) covers touch, mouse and keyboard on one thing: slop, hold, a draggable arm, the opening gate, the turn with jittered and slow double presses, and enter repeat. the k head checked 1,706 distinct states to depth 14. removing the post-unlock down guard admits an early press followed by release after unlock, violating `Deliberate`. `FlingSafe`, `OpeningInert`, `Deliberate` and `DragNoMenu` hold. each guard removed fails its property:

  | guard removed | fails |
  | --- | --- |
  | slop cancel | `FlingSafe`, 4 steps |
  | opening gate | `OpeningInert`, 3 steps: the right-click's own release chooses the row under it |
  | physical opening click | `OpeningInert`, 3 steps: a tapped overflow's compatibility click chooses the row under it |
  | turn gate | `Deliberate`: a jittered double click destroys |
  | keep in the chosen rectangle | `Deliberate`: a slow second click destroys |
  | keep lit | `Deliberate`: a held enter destroys |

  `Deliberate` lets a slow press that moves onto the destroying row destroy, because the model has no distances. rule 10's 8 px gap is the geometric guard, and journey 8 checks it.
- [MenuFacts](models/MenuFacts.tla) covers one thing's record and the menu painted from it, background reads, set and destroy writes, and resends of a write whose answer was lost. another device may finish it, file it again or delete it at any moment. the destroy premise is a counter that only re-filing moves, as `acquisition_revision` does. it checked 1,874,384 distinct states to depth 23. the bounded model permits quiescence after its last admitted operation, with its liveness properties still checked. `WordsHold`, `NoUnseenDestroy`, `Still`, `Monotone`, `OneOpenBehind`, `Revalidates` and `Answers` hold, the last two under weak fairness of the reader and the server. each mutation fails its property:

  | mutation | fails |
  | --- | --- |
  | toggle verbs | `WordsHold`, 5 steps: a stale `mark finished` unfinishes |
  | no destroy premise | `NoUnseenDestroy`, 5 steps: removal of an item filed again since |
  | parallel reads | `Monotone`, 9 steps |
  | install a write's answer | `Monotone`, 7 steps: a read already in flight lands later and takes the record back |
  | repaint the open menu | `Still`, 5 steps |
  | no read on open | `Revalidates` |

- [HoldClock](models/HoldClock.tla) checks tracked menu presses when either the timer or the frame arrives. `Idle → Waiting` captures a contact. a due wake opens an ordinary menu or moves a draggable press to `Armed`. release of the same held contact can open it. cancellation returns to `Idle`. a release carries the hardware timestamp, so an early release can arrive after the deadline. tlc checked 92 reachable states to depth 11 on macbook. removing the contact match, deadline or waiting guard respectively violates `Current`, `Deliberate` or `OneOpen`. this finite model covers delivered-input safety. browser and device probes measure scheduler progress and wall time.
- [CardsVisit](models/CardsVisit.tla) checks presentation, leaving a review, starting its designation write and settling after a new visit or account retirement. a receipt can close its own active visit. an accepted revision raises the next read's floor. tlc checked 822 reachable states to depth 13 on macbook.
- [IntakeDismiss](models/IntakeDismiss.tla) checks progress within a transfer, replacement by a new stage, and dismissal from a captured face. a dismissal uses its exact edition and requires the turned face for a retained or unknown request. `ExactChoice`, `Deliberate` and `OneRemoval` held in 773 reachable states to depth 13 on macbook.
- [MenuRoom](models/MenuRoom.tla) checks the lifetime of a popover or sheet opened inside a modal. opening captures the admitting modal and the source pane address. turning or replacing the opener preserves the room and address. closing the modal revokes its menu, even when the same component admits a new visit. an old callback cannot choose in a new invocation. the bounded run can wait once both visits and both openings are spent and every surface has closed. tlc checked all 271 reachable states with deadlock detection enabled. reparenting after opener replacement, ignoring a sheet's owner, dropping retirement on re-entry, accepting an old callback, and recomputing the source pane after detachment each produced a counterexample. the model assumes the browser drains the modal's retirement microtask before it delivers the next native input.
- [SourceRefresh](models/SourceRefresh.tla) checks the menu’s frozen choice against the retained admission. a fresh choice seals the shown attempt. sending blocks retry. an unknown answer retains that exact entry, and a stale retry may require a reload that the device must still permit. retiring the owner invalidates its retry and late reply. tlc checked 7,104 reachable states to depth 22 on macbook. removing the entry check, changing the sealed attempt, or dropping the live reload check each produced a counterexample. the model covers one refresh key, two entry identities and two attempt values.
- [MenuReloadHistory](models/MenuReloadHistory.tla) checks that a selected reload waits for the last sheet’s history traversal. the queued stack sync issues back. the browser delivers popstate, then the next frame restores the address and resolves the wait. the reload checks its original account and current remedy before it requests navigation. tlc checked 32 reachable states to depth 5 on macbook. skipping the wait collided in three steps. completion assumes the browser delivers the traversal and frame.
- **what it found.** the "install answer" mutation reversed the first draft, which installed write answers. a write now only asks the reader.
- **what the models abstract.**
  - geometry beyond named positions, wall time beyond gates, and focus.
  - more than one copy. two surfaces showing one thing have independent readers, so they can disagree until each surface's next read lands. journey 6 compares them after the reads settle.
  - reader mechanics. the model's reader coalesces into one later read. `serverState` aborts and restarts by generation (`serverState.tsx:617`), and `MediaSummaryProvider` drops answers invalidated in flight (`:116`). both install only the newest-started read, which is what `Monotone` needs. `Revalidates` is checked for the coalescing reader only.
  - the server's authority checks.
  - the local commit of authored verbs, which is the authored store's own protocol.

the installed kernel at `8129edabd` passed both journey 7 emulator repetitions on macbook, api 35 with webview `124.0.6367.219`. the five warm taps first hit-tested in frame one, at most 48.5 ms from input. the five warm holds hit-tested by frame two, at most 65.0 ms after the hold deadline. the signed input witnesses, apk digest, results and cleanup are in `k-qualification-8129edabd/native-steady-title-output` on macbook. the runner removed the owned device, listeners and lab before reopening the output hashes.

the same k head passed 34 signed chromium cases. the worst warm desktop press, right-click and key were 20.4, 21.8 and 30.3 ms respectively, each usable in frame one. warm touch taps and holds were at most 53.0 and 21.4 ms from completion. the minimum measured highlight contrast was 1.314:1 across 36 samples. the assets, check and cleanup are in `k-browser-final-8129edabd` on macbook.

the integrated `02c42870f` passed all 34 timing, gesture and material cases on macbook. both repetitions retained five warm samples per input. the maxima were 36.4 ms for desktop press, 26.6 ms for right-click, 20.0 ms for the opening key, 52.4 ms for touch taps and 18.8 ms after hold completion. every retained sample was usable in its first sampled frame. the minimum contrast was 1.3144:1 over 36 samples. `menu-cutover-timing-02c42870f` holds the signed evidence.

the same product revision passed both installed kernel repetitions in `integrated-native-02c42870f-v18/native-k`, including the keyboard and drag reopen. five warm taps were usable by the first sampled frame, at most 133.0 ms after input. five warm holds were usable by the second sampled frame, at most 49.5 ms after the hold deadline.

  `WordsHold` and `Still` hold by the design's construction. their mutations show each property is sensitive to its guard, which is the point.

## contracts

paths are relative to `apps/web/src/`. core means no react, dom or i/o. records that cross the api use generated wire types. the sketches here describe the required guarantees. the linked modules define the concrete types.

the rebaseline found these owners for the reused contracts:

| contract | owner |
| --- | --- |
| stored and external media identity | [`MediaSubject`](../apps/web/src/lib/media/mediaSummary.ts) |
| discovered podcast and its canonical lookup | [`MetadataSubject`](../apps/web/src/lib/actions/subjects.ts), [`FeedActionFacts`](../apps/web/src/lib/feeds/actionFacts.ts) |
| authored page, note, highlight and work state | [`ResourceProjection`](../node/authored/src/types.ts) |
| upload and exact recovery operation | [`IntakeLine`](../apps/web/src/lib/imports/intake.tsx) |
| passage and direct resource links | [`ItemLinkSource`](../apps/web/src/lib/resourceGraph/links.ts) |
| busy actions, receipts and undo | [`useActionRuntime`](../apps/web/src/lib/actions/ResourceActionsProvider.tsx), [`useConsumptionCommands`](../apps/web/src/lib/consumption/state.tsx) |
| queue readiness and revision | [`queueBlock`](../apps/web/src/lib/player/playerRuntime.tsx) |
| device pins and their offers | [`pinOffers`](../apps/web/src/lib/offline/pins.ts) |
| pending refresh and external acquisition | [`useMediaAdmissions`](../apps/web/src/lib/media/admissions.tsx), [`useMediaContinuationOwner`](../apps/web/src/lib/actions/mediaContinuation.tsx) |

**core: `lib/menus/catalog.ts`** (replaces `lib/actions/catalog.ts`).
```ts
export type Kind = "Media" | "External" | "Library" | "Feed" | "Discovery" | "Page" | "Note" | "Highlight"
  | "Message" | "Upload" | "Destination" | "Ref";
export type Slot = "Go" | "Use" | "Keep" | "Make" | "About" | "Danger";
type ErrorCode = Schema<"ApiErrorCode">;
type Ask = { readonly question: (title: string) => string; readonly consequence: string; readonly act: string };
type Common = { readonly word: string; readonly kinds: readonly Kind[]; readonly refusals?: Partial<Record<ErrorCode, string>> };
export type Verb =
  | Common & { readonly class: "Destroy"; readonly slot: "Danger"; readonly ask: Ask }
  | Common & { readonly class: "Set" | "Create" | "Device" | "Chooser" | "Navigate"; readonly slot: Slot; readonly glyph?: Glyph };
export const VERBS = { Open: {…}, OpenBeside: {…}, MarkFinished: {…}, … } as const satisfies Record<string, Verb>;
export type VerbId = keyof typeof VERBS;                       // declaration order is order within a slot
export type VerbOf<K extends Kind> = { [V in VerbId]: K extends (typeof VERBS)[V]["kinds"][number] ? V : never }[VerbId];
export const PAIRS = { Play: ["Play", "Pause", "Resume", "Replay"], Lectern: ["AddToLectern", "RemoveFromLectern"], … } as const;
export const HERE = { MoveToNext: {…}, MoveEarlier: {…}, … } as const satisfies Record<string, { word: string | ((name: string) => string) }>;
export type HereVerbId = keyof typeof HERE;
export const CAPABILITY: Record<Schema<"ResourceScheme">, { share: boolean; ask: boolean; link: boolean }>;   // the server's capabilities.py, as data
```
- a destroy without `ask` does not compile.
- the catalog is data. no function in it branches.

**core: `lib/menus/subject.ts`.**
```ts
type FeedKind = Schema<"FeedListItemOut">["kind"];
export type Thing =
  | { kind: "Media"; href: string; summary: Schema<"MediaSummaryOut"> }
  | { kind: "External"; media: Extract<MediaSubject, { kind: "External" }> }
  | { kind: "Library"; href: string; library: Schema<"LibraryOut"> }
  | { kind: "Feed"; href: string; feed: { id: string; kind: FeedKind; title: string; verbs: Schema<"FeedVerbsOut"> } }
  | { kind: "Discovery"; candidate: Extract<MetadataSubject, { kind: "DiscoveryPodcast" | "DiscoveryPodcastPreview" }>;
      facts: FeedActionFacts }
  | { kind: "Page"; href: string | null; record: ResourceProjection }
  | { kind: "Note"; href: string | null; record: ResourceProjection }
  | { kind: "Highlight"; href: string | null; record: ResourceProjection }
  | { kind: "Message"; turn: Schema<"ChatRunResponse"> }
  | { kind: "Upload"; line: IntakeLine }
  | { kind: "Destination"; href: string; title: string }
  | { kind: "Ref"; href: string; title: string; ref: string };
export type HereRow =
  | { kind: "Act"; verb: HereVerbId; name?: string; run: () => Promise<Outcome> }
  | { kind: "Blocked"; verb: HereVerbId; name?: string; reason: string };
export interface Place {
  kind: "List" | "Header" | "Queue" | "Outline" | "Turn" | "Passage" | "Chip" | "Cover" | "Result" | "Import";
  here: readonly HereRow[];
  link: ItemLinkSource | null;                                 // a passage's link source, else the thing's own
}
export interface Subject { thing: Thing; place: Place; revalidate: () => void }   // the surface's own reader, passive
export interface Device {                                      // read once, at open, by the host
  online: boolean;
  busy: ReadonlySet<string>;                                   // verbs in flight for this thing (`useBusyActionIds`)
  lectern: { kind: "Unread" } | { kind: "Failed" } | { kind: "Ready"; ids: ReadonlySet<string>; pending: ReadonlySet<string> };
  player: { media: string; state: "Playing" | "Buffering" | "Paused" | "Ended" } | null;
  queue: QueueBlock | null;                                    // `queueBlock()`
  pins: { kind: "Loading" } | { kind: "Unsupported" } | { kind: "Ready"; rows: ReadonlyMap<string, PinRow> };
  admissions: ReadonlyMap<string, AdmissionPending>;           // pending refresh and research, by media id
  undo: readonly ConsumptionUndoItem[];                        // `ctx.consumptionUndoItems`
  continuations: ReadonlyMap<string, MediaContinuation>;       // external acquisitions in flight
  writing: "Ready" | "Failed";                                 // the authored writer
  today: LocalDate;                                            // the account's day, for work verbs
}
```
- `href` is where clicking the row goes. the server's `activation` is not needed.
- a place that knows a pane's work history or playback source puts the verbs that need them (`habit history`, `play from here`) in `here`, built from that context.

**core: `lib/menus/verbs.ts`.**
```ts
type Own<K extends Kind> = { kind: K; thing: Extract<Thing, { kind: K }>; verb: VerbOf<K> };
export type Choice = { [K in Kind]: Own<K> }[Kind] | { kind: "Here"; run: () => Promise<Outcome> };
export type Row =
  | { kind: "Act"; word: string; choice: Choice }
  | { kind: "Turn"; word: string; ask: { question: string; consequence: string; act: string }; choice: Choice }
  | { kind: "Blocked"; word: string; reason: string }
  | { kind: "Line"; read: () => string; subscribe: (changed: () => void) => () => void };   // the account's sync line
type Group = readonly [Row, ...Row[]];
export interface Menu { head: { title: string; byline: string | null; cover: string | null }; groups: readonly [Group, ...Group[]] }
export function verbs(subject: Subject, device: Device): Menu;
```
- `choice.kind` is the top-level discriminant, so a switch on it narrows both `thing` and `verb`.
- `Act` and `Blocked` are disjoint, so a disabled row with a handler cannot be written.
- a thing's verb outside its kind does not compile.
- a menu and each group are non-empty by type.
- the five menus not about a thing build a `Menu` directly.

**core: `lib/menus/machine.ts`.**
```ts
type Point = { x: number; y: number };
export type HostState =
  | { kind: "Closed" }
  | { kind: "Open"; id: number; face: { kind: "Verbs" } | { kind: "Turned"; row: number; until: number };
      lit: number | null; opening: Opening | null; contact: Contact | null };
export type HostEvent = …;          // named input observations with an invocation id
export type Effect =
  | { kind: "SuppressClick"; pointer: number; button: number }
  | { kind: "Close"; selected: { blink: number; perform: number } | null };
export function step(state: HostState, event: HostEvent): { state: HostState; effects: readonly Effect[] };
```
- a right-click captures a small anchor around the pointer so the panel's padding receives the opening release.
- revalidation starts in a task after the second animation callback, so the hit-test and opacity probe runs first.

**shell: `components/menus/MenuHost.tsx`.** a provider mounted once in `app/(authenticated)/AuthenticatedShell.tsx`. it uses `useActionRuntime` and the device stores. it promises:
- at most one open menu per window;
- a changed face applied with `flushSync` and a highlight driven by focus. a timed press completes on the first due animation frame or timer;
- a transient popover through [`useOverlay`](../apps/web/src/lib/ui/overlay.ts), placed by `useAnchoredPosition` from a `DOMRect`. the host keeps its first placement;
- a sheet through `MobileSheet`, which is modal and closes on back;
- focus returned to the opener, or to the row that took its place.

**shell: `components/menus/useThingMenu.ts`.**
```ts
export function useThingMenu(build: () => Subject | Menu | null,
  options?: { touch?: "Hold" | "Drag" | "Select"; dragContact?: (event: PointerEvent) => boolean; returnFocus?: ReturnFocusTarget }
): { thing: HTMLAttributes<HTMLElement>; more: ButtonHTMLAttributes<HTMLButtonElement> };
```
- `thing` spreads onto the element showing the thing. a surface that already binds one of these events calls both handlers.
- `more` spreads onto `…`.
- `subject` is a thunk, so a row builds nothing until the gesture.
- an open handler stops propagation, so the innermost thing wins. it opens nothing unless the press is admitted (`usePress`'s `admits`, the interaction owner).
- a sortable surface reports the exact contact it admitted. its menu opens on hold and release in place. contacts the sorter does not admit use the ordinary timed hold.
- react delegates the events at its root, so rows bind no native listeners. the design draft's window-level delegation is dropped: it could not reach the pane and action runtimes, which live in react context.

**shell: `components/menus/Glyphs.tsx`.** `<Glyphs subject={…} show={["Play", "Lectern"]} />` draws one glyph button per pair, from the same rows the menu would show.
- a bar is not a menu, so it stays live: it subscribes to the device stores, and play turns to pause.
- it replaces the inline bar stack (`inlineActions`, `ActionButtons`, `MediaActions`, `FeedActions`, `ResourceActions`, `useMediaActions`, `useFeedActions`).

**shell: `lib/menus/perform/`.**
```ts
export type Outcome = { kind: "Done"; line: string; undo: (() => Promise<void>) | null } | { kind: "Refused"; line: string }
  | { kind: "Gone" } | { kind: "Unknown" };
export function perform(choice: Choice, ctx: ActionContext): Promise<Outcome>;   // index.ts: one switch on choice.kind
```
- one file per kind (`media.ts`, `library.ts`, `feed.ts`, `discovery.ts`, `external.ts`, `authored.ts`, `message.ts`, `upload.ts`, `index.ts`). each is a record from verb to run function, not a switch.
- they reuse the runtime's overlays, player commands, consumption, lectern and feeds commands as `project.tsx` calls them today.
- lectern writes read the order revision from the lectern store at run time, not from the menu. after any settle, `perform` calls the subject's `revalidate`.
- `ResourceActionsProvider` stays: it is the action runtime, with 60 importers. z moves into it the types it imports from deleted modules (`ActionId`, `actionOutcome`, `ActionCommand`, `ResourceActionFailure`, `ResourceActionUnknown`; `:28-33`) and deletes its confirmation dialog.

**freshness: each surface passes its own reader as `Subject.revalidate`.** there is no topic fan-out on open: `invalidateReads("Feeds")` alone refetches every retained media summary (`MediaSummaryProvider.tsx:269`), and topic refetches are not passive (`serverState.tsx:606`).

| kind | `revalidate` |
| --- | --- |
| media | `MediaSummaryProvider` `retry([id])`. k exports it as `useMediaRevalidate()`. it does nothing for an id no surface retains, which is then not shown anyway. |
| library, feed, discovered podcast, message | the containing read's `revalidate({ passive: true })` (`serverState.tsx:729`) |
| page, note, highlight | the authored replication's `wake()`, which k exposes on the store type (`node/authored/src/types.ts:308`; `lib/authored/{client,native}.ts`) |
| an accepted import's register | `publishImportsInvalidation()` (`lib/imports/api.ts:76`), after a dismiss |
| external, upload, destination, ref | nothing: there is no server record to refresh |

**server and wire** (python → `gen:wire` → `lib/api/wire.gen.ts` and `rust/server/src/wire_gen.rs`).
- **`MediaSummaryOut.verbs: MediaVerbsOut`.** the fields are:
  - `can_delete`, `acquisition_revision` (a string, as on the wire today), `progress_resettable`, `has_file`;
  - `source_url`, `downloadable`, `transcript`;
  - `feed_entry`: `"None" | "InAll" | "NotInAll"`. an entry is any `podcast_episode` or `EXISTS feed_entries`, as `_ROWS_SQL` decides (`services/media.py:107`). in-all means filed in any of the viewer's non-system libraries (All);
  - `refresh`: `{kind: "Admitted", expected_attempt_id} | {kind: "Blocked", reason: "PermissionDenied" | "TemporarilyUnavailable"} | null`;
  - `recovery`: the discriminated offers.

  all are computed set-based in `services/media.py`'s `_ROWS_SQL` read, which 12 callers share. activation and metadata retry are not in the record.
  - **gate:** s measures the p50 of a 200-item library listing before and after. a fact that costs more than +20% moves to its chooser, and the pr records which.
- **`LibraryOut.mutable`** (`schemas/library.py`), so a blocked delete is told apart from an absent one.
- **`FeedVerbsOut{subscribed, has_entries, feed_url, website_url}`** goes on `FeedIndexItemOut`, `FeedDetailOut` and `FeedActionCanonicalResolutionOut`, which also gains `title` and loses its own `subscribed`. `verbs.subscribed` is the one fact. the feed reader projects the same verb columns for details, index rows, and target resolution.
- **`finish` and `unread`** (`services/consumption/state.py:167,236`).
  - when `consumption.state`, the shown state, already holds, they skip the override write and its fence. a finish still applies `leave_lectern` (`MediaPaneBody.tsx:966`).
  - unread answers `UnreadOut` with a nullable `override_revision`. null means the item was already unread and has no override row.
  - a no-op finish answers a `Finish` whose `prior_status` is `"finished"`, so its undo only restores the lectern row if it removed one. `Finish` is still undo's body (`state.py:193`).
- **no change to lectern or library membership writes.** the lectern store holds the current revision and revalidates after a 409. deletion also advances the lectern revision. one exact media read after a refused add distinguishes a gone item from a live conflict. the write is sent once.
- **no chat change.** `ChatRunResponse` already carries `can_retry` and `can_delete` (`schemas/chat.py:194-195`).
- **`/feeds/action-facts/resolve` survives.** it is the record source for discovered podcasts.
- **deleted in z:** `GET /resource-items/{ref}/actions`, `ResourceActionsOut` and its action union, `services/resource_items/actions.py` (285 lines), and `highlight_action_facts` and `message_action_facts`, whose only callers are there. `media_facts` stays: the imports read it (`imports.py:575`).
- **offline catalog.** format 6 carries media verbs, library mutability and feed verbs. saved format 5 catalogs require an online rebuild.
- **wire revision.** `WIRE_REVISION` (`api/edge.py:35`) moved to 29 on 2026-12-08 (`efe294bfa`), after `android-v0.3.22` (2026-12-06). s and the original z draft rode 29. the composed cutover adopts main's apparatus revision 30 (`c8e75bdb9`). the android apk (`apps/android/app/build.gradle.kts:58`) and the extension (`extension/nexusClient.ts:5`) bake the revision in, so they are rebuilt after any move.

**composition.** construction runs one way:
1. adapters: surfaces, via `useThingMenu` and `Glyphs`;
2. the host (shell);
3. `step` and `verbs` (core);
4. `perform` and the subject's reader (shell);
5. the api client and stores (i/o).

nothing in core imports shell, and no store imports menus.

## boundaries

ranks run in order. adoption changes of one rank share no file, and every crossing is named. each rank leaves `./scripts/test` and the android bundle green and the product coherent, with its own red, green, refactor and adversarial review evidence. each rank hard-cuts its own surfaces.

s and k merge as they qualify. a through z stack on the merged kernel and land as one cutover after verification **(owner, 2026-12-10)**. main carries the kernel pilot until that cutover. record each adoption's raw delta and menu counts. the integrated cutover must delete at least 3,007 client lines and 450 server lines, including the seven planned net-negative adoptions and the z cut. count the cutover against the exact main revision it includes. report the fixed-k tree comparison separately so changes that landed on main while the cutover was in flight stay visible. use `apps/web` and `python/nexus` for both comparisons.

| rank · change | owns | output | planned net lines |
| --- | --- | --- | --- |
| 1 · **s** server | `python/nexus/schemas/{media_summary,library,feed}.py`, `services/media.py`, `services/consumption/state.py`, `services/libraries.py`, `services/feeds/queries.py`, their routes; generated `wire.gen.ts`, `wire_gen.rs`; client literals of the changed types, if typecheck finds any | facts and the finish/unread no-op. no menu changes. | ≤ +200 |
| 2 · **k** kernel | new `lib/menus/{catalog,subject,verbs,machine}.ts`, `lib/menus/perform/`, `components/menus/{MenuHost,Menu,Glyphs}.tsx`, `Menu.module.css`, `useThingMenu.ts`. also `lib/ui/usePress.ts` and `hold.ts` (`HOLD_MS` 400), `lib/media/MediaSummaryProvider.tsx` (`useMediaRevalidate`), `lib/authored/{client,native}.ts` and the store type (`wake`), `AuthenticatedShell.tsx`, and `docs/legend.md` (the hold rule) | the host and ordinary stored-media collection rows. those rows exercise the kernel through the real library pane. every `usePress` hold (the legend fan, the switchboard) is 400 ms from here. | ≤ +2,000 |
| 3 · **a** rows, search, browse | `components/resources/{ResourceIndexRow,IndexedMediaRow}.tsx`, `components/collections/CollectionView.tsx` and the remaining paths in `CollectionRow.tsx`, `components/ui/ResourceCell.tsx`, `app/(authenticated)/{search/SearchPaneBody,browse/BrowsePaneBody,browse/preview/BrowsePreviewPaneBody}.tsx`, `lib/collections/{types,presenters/browse}.ts` | index, search and browse rows, with external and discovered things. `useFeedActionFacts` is used unchanged. bars use `Glyphs`. | < 0 |
| 3 · **c** outlines, work, cards | `ResourceOutlineRow`, `OutlineEditorRow`, `LocalOutline`, `WorkCheckbox`, `WorkSection`, `DayRecord`, `media/[id]/evidence/EvidenceRow`, `ConnectionsSurface`, `NoteEditor` chips, `app/(authenticated)/cards/CardsPaneBody.tsx`; new `components/work/{TodoStatusChooser,TodoDueChooser}.tsx`. **crossing:** adds `status…` and `due date…` to the authored command path | one menu per outline row (bullet and `…` merged); todo choosers | < 0 |
| 3 · **d** small surfaces | `QueuePanel`, `ChatTurn`, `MarkdownMessage`, `LiveReference`, `daily/JournalPaneBody`, `ResourceCover`, `feeds/LibrarySources`, `feeds/FeedTitlePage`, `x/captures/[id]/CapturePaneBody` | queue, chat, journal, covers, chips, capture downloads | < 0 |
| 3 · **e** imports | `ImportActions`, `ImportWorkRow`, `Register`, `ImportPage`, `lib/imports/intake.tsx`, upload menu commands | `intake.remove` stops asking and the upload menu owns its destructive turn. | < 0 |
| 3 · **f** nexus, reader | `DesktopNexus`, `NexusRow`, `NexusPages`, `SwitchboardTask`, `media/[id]/SelectionDock` (the passage `more` only), `ReaderCitation` | results and destinations hold to their menu; passages; reader chips | < 0 |
| 3 · **g** other menus | `AccountMenu` (live line), `LibraryMembers` (turn-over), `PlayerMore`, `MapRail`, `ReaderNavigation` | the new menu with their own rows | < 0 |
| 4 · **b** headers | `components/ui/SurfaceHeader.tsx` (with its `MediaHeaderMenu` function), `PaneShell`, `lib/panes/{paneChrome.tsx,paneForkLink.ts,collation.ts}`, `usePaneRefresh`, `PaneHeaderIdentity`, `Companion`, `media/[id]/chrome.tsx`, `Librarian`, `libraries/[id]/LibraryPaneBody`, `components/feeds/{FeedsPaneBody,FeedDetailPaneBody}.tsx`, `CollationLine`, `MetadataResearchActions` (props kept, so `ImportInspector` is untouched) | the pane's verbs form `here` **(owner)** | < 0 |
| 5 · **z** cut | see below | no legacy path | ≤ −3,000 client, ≤ −450 server |

**z deletes:**
- the old menu: `components/ui/ActionMenu.{tsx,module.css}`, `ActionMenuHost.tsx`, `components/resources/ContextualActionMenu.tsx`, `components/feeds/FeedMenu.tsx`, `components/media/{ExternalMediaMenu,MediaRemovalDialog}.tsx`;
- the old action logic: `lib/actions/{useContextualActions,useResourceActions,useAuthoredActions,useMediaActions,useFeedActions,inlineActions,project,catalog}`;
- the old bars: `components/{media/MediaActions,feeds/FeedActions,resources/ResourceActions,resources/ActionButtons}.tsx`;
- the `RemoveMedia` overlay in `lib/actions/ResourceOverlays.tsx`. it edits `ResourceActionsProvider` (types moved in, dialog deleted), and prunes `lib/ui/actionDescriptor.ts` to what bars still use;
- the server deletions above;
- the records below. it triages the issue records that cite deleted code: `published-epub-refresh-copy-misleads`, `refresh-source-copy-outranks-permission-reason`, `account-downloads-row-composition`, `reader-sidebar-removal-focus-recovery`.

**crossings.**
- `ExternalMediaMenu` and `FeedMenu` stay importable until z. a, b and d each stop importing them.
- `ResourceRow` (`components/ui/ResourceRow.tsx`) takes the `…` through `controls` and spreads `thing` through its HTML attributes.
- kind-specific projections and commands land with their first reachable surface. the catalog and host are shared. c appends its two todo operations to the authored command contract.
- k owns the ordinary media path in `CollectionRow.tsx` and the option for menu sheets to enter at their final position. a owns its remaining paths.
- k shares the lectern receipt projection, busy-action index, and offline pin policy with existing controls. fixed menu placement uses a single measurement from the positioning owner. keyboard roving reveals its own chosen row and pointer roving keeps the scroll position.
- two executors live side by side on the adoption stack until z: `project.tsx` for unmoved surfaces, and `perform/` for moved ones.

**budget (owner: bound at the estimate, 2026-12-09).**
- **baseline.** the 19 client files z deletes or prunes hold 1,142 decision points over 3,179 code lines at `821835309`. `ActionMenu` has 376, `project.tsx` 343.
- **method.** a typescript AST count of `if`, `?:`, `case`, `&&`, `||` and `??`. code lines are non-blank and not comment-only. the pr carries the count script beside its cases and deletes it with them.
- **bound (hard).** `lib/menus/**` and `components/menus/**`: ≤ 300 decision points and ≤ 1,950 code lines, catalog data included. that is a 3.8x and 1.6x reduction. the refactor step reports both counts. k and the integrated cutover must each satisfy both bounds.
- **why not 5x and 2x.** the catalog above, with every verb kept, does not fit 228 and 1,590. the estimate:

  | part | decision points | code lines |
  | --- | --- | --- |
  | catalog data | – | ~350 |
  | ~80 visibility and blocked predicates | ~110 | ~220 |
  | perform runs, as records | ~90 | ~600 |
  | machine | ~60 | ~250 |
  | host, menu, hook and glyphs | ~40 | ~530 |

**reuse.**
- kept as they are: the overlay stack, `MobileSheet`'s viewport and dismissal rules, `useAnchoredPosition`, `useActionRuntime`, `queueBlock`, `useFeedActionFacts`, `useMediaSummaryIds`, `serverState`'s passive `revalidate`, and `LinkItem`.
- one hold: `usePress`, lifted.
- `suppressPointerReleaseClick` replaces `consumeHeldClick`.
- `tabContinuation` replaces the menu's own tab exit.
- one turn-over replaces four confirmations: the provider dialog, `LibraryMembers`' `ask`, and the two `window.confirm`s.
- dead, and deleted with their files: `ActionControlState.toggle`, custom `presentation: "bar"`, link `target: "_blank"`, `MenuChoice`, `PreparationState`, `TrailingState`, `Prepared`.

## proof and delivery

**0. rebaseline.** re-read the files a pr owns at its base. confirm the rank before it is on main. resolve every "existing" and "rebaseline" mark in this doc, and re-derive the verbs table.

**1. red.** write the pr's cases first, and record each one failing on its base. named controls must pass there.
- lab: `./scripts/lab -- node apps/web/node_modules/@playwright/test/cli.js test --config apps/web/scripts/lab/playwright.config.ts`. cases go in `apps/web/.nexus-lab/cases/menus-*.ts` (gitignored). one account; tab 2 is a second page on the same storage state.
- cases use accessible names and roles, never class names. faults enter through init scripts, never product seams.
- run builds, lab databases and rehearsals on macbook.
- the projection table is a throwaway `bun test` beside the cases.
- a broken fixture is inconclusive.

**2. green.**
- every journey passes twice in a row in lab chromium, at 1280 × 800 and at 390 × 844 with touch, and on the android emulator.
- 7 runs once on the handset (owner check).
- `./scripts/test` passes.
- tlc repeats both models.

**3. refactor.** apply the house rules, report the budget, and get an independent adversarial review of the diff.
- **timing.** time each input on each platform, five warm samples, by the doherty method.
- **probe.** it marks the event's `timeStamp`, or `touchstart.timeStamp + 400` for a hold. two `requestAnimationFrame`s after the event, it hit-tests the first row's centre, reads the panel's computed opacity, and records a performance mark.
- record the host, the build and the worst sample.

**4. finish.** hash and reopen the evidence outside scratch. report check and cleanup separately. delete the cases and the count script, then rerun `./scripts/test` on the clean head. the models stay.

| journey | observable pass | pr |
| --- | --- | --- |
| 1. at once | in a 200-item library: `…` on row 150, right-click on 151, `shift+F10` on 152, a hold on 153 (touch). each menu is usable within two frames of its completing event, by the probe. its row count is constant for 3 s. the revalidation request starts after the probe's mark (performance marks against resource timing). | a, k |
| 2. still | open a menu; in tab 2 finish the book and rename it. a mutation and resize observer sees no change in the menu for 3 s. the account menu stays open while its sync line turns. | a, g |
| 3. absolute | from that stale menu, choose `mark finished`. the line says `marked finished.`; the api's override revision is unchanged. reopen once the read lands: `mark unread`, and the new title. | a, s |
| 4. fresh, every kind | media, library, feed, note, message. in tab 2: finish the book, rename the library, unsubscribe the feed, rename the note, delete the message. tab 1's next open after its read lands shows each change. | a, b, c, d |
| 5. gone | delete the item in tab 2. in tab 1, `add to lectern` says `this item is gone.`, and the row leaves on revalidation. `remove from nexus…` on a gone item succeeds quietly. | a |
| 6. the same | the bun table compares `own` for every kind across place shapes. each shared act uses the same catalog word in the palette and shortcut list. in signed desktop and touch browsers after the reads settle, compare one playable episode across its row, media header, exact queue occurrence and authored media chip, and one subscribed feed across its row, header and library cover. the ordered `own` words, row kinds and blocked reasons match within each identity. check the place rows separately, including the queue occurrence controls and the cover's library-scoped removal. | k, all |
| 7. hands | press-drag-release chooses; the opening right-click's release chooses nothing. `ma` jumps to `mark …`. `escape` returns focus. a right-click opens at the pointer, over padding. a blocked row takes focus and announces its reason. an outside scroll closes a popover. back closes a sheet, and escape closes a touch-opened one. a fling through 200 rows opens nothing. a bullet held and moved drags; held and released, it opens. a chip inside a row opens the chip's menu. a touch hold on a chip in reading text selects text. `aria-haspopup` says `dialog` at phone width and `menu` at desk width. on the emulator: a long press opens once, the hold's release clicks nothing, a sheet reopens after a drag dismissal, and a sheet opened with the keyboard up survives the keyboard closing. | k, a, c, d |
| 8. danger | `delete library…` turns over with `keep` in the chosen rectangle. a double click keeps; `enter` keeps. a slow second press 4 px above `keep` keeps. after 250 ms, a press and release on the destroying row destroys once. `remove from nexus…` after tab 2 files the item into another library is refused, and nothing is removed. `reset progress…` turns over. near the viewport top, `keep` stays in the chosen rectangle. | a, b, e, g |
| 9. phone nexus | a hold on a result opens its menu, with `open beside` second. a hold on a destination opens `open · open beside`. | f |
| 10. todo | `status…` and `due date…` set each fact. no menu row edits. | c |
| 11. headers | the reader header's `here` holds `refresh`, `reader settings…`, `save for offline` and the shed bar controls. a narrow pane reorders no verb. right-clicking a note's bullet opens at the pointer inside its pane. | b, c |
| 12. no legacy | `rg` finds no `ActionMenu`, `useResourceActions`, `ContextualActionMenu`, `ACTION_CATALOG` or `resource-items/{ref}/actions`. the endpoint answers 404. an old-wire client gets 426. | z |
| 13. the look | the typographer's and motion designer's sheets, every room × input. no label wraps at 320 px. the highlight measures ≥ 1.3:1. | k, a |

the signed browser cases on `ce13af856` passed in both profiles across macbook rehearsals `integrated-browser-ce13af856-v14`, `-v15` and `-v16`. the last rehearsal replayed the cards designation and all 12 wire and refresh cases, including an independent postgres check of exact feed admission. `a-oracle-d7dce3ada-v5` holds the three old-route comparisons before retirement. the fixtures and owned runtimes were removed and the output hashes reopened. the detached launcher retained its checkouts while mac virtualization held files open.

in `integrated-browser-ce13af856-v15`, rank a matched all 13 episode rows in order across the four owners in one browser document. rank d matched all 14 feed rows across its three places, then removed the cover's exact library subscription and verified that the feed's other library subscription survived. both cases passed two desktop and two touch repetitions and compared row kinds and reasons as well as words. rank d in `integrated-browser-ce13af856-v14` separately verified queue occurrence rows, order and removal focus. the projection table includes epub under the same parity rule.

at `02c42870f`, all 12 signed source-refresh and metadata cases passed on macbook across two desktop and two touch repetitions. the held refresh retry submits the exact original attempt. a stale retry offers a reload. after selection, the command waits for the sheet’s history traversal before requesting the new document. the first answer in the retry case is injected before forwarding, and the accepted retry uses the signed route. `menu-refresh-browser-green-02c42870f-v2` holds the check and cleanup results and reopened output hashes.

at the same product revision, both installed cards and message repetitions passed in `integrated-native-02c42870f-v17`. `integrated-native-02c42870f-v18` passed both authored nexus todo repetitions with signed edit and deletion receipts, and both physical flings through a 200-row library. the fling cases also verified that cleanup removed the library and every seeded item. `integrated-native-02c42870f-v19` passed both 320 px library danger runs and both phone nexus library-result and notes-destination runs. the double press, enter and 4 px gap kept the library. the deliberate press produced one signed delete in each danger run.

`integrated-native-02c42870f-v20` passed both installed signed note rename and reopen repetitions from the header and both from the exact local search result. each search case preserved the original mounted face while the underlying row adopted the rename, reopened on the new title in the same document and recorded zero retired actions reads. both account cases changed from synced to syncing and back in the same mounted face with fixed rows, geometry and focus. v19 had matched two native input interruptions to cold launcher application-not-responding events. v20 used the generated pixel 6 four-cpu profile on the same api 35 image. the owned device and runtime cleanups passed and 122 evidence hashes reopened. the wrapper retained its checkout while the shared virtualization process held files open.

`1da3c5f05` composes the cutover with main's restored mobile running head. the signed `menu-running-head-red-02c42870f` case rendered the article and found zero mobile navigation groups. the identical case at `1da3c5f05` found exactly one, opened both doors, followed the signed section destination in the original pane, and handed settings back to the reader's own chooser. both signed chromium touch and both installed android repetitions passed, as did the four existing header controls repetitions in desktop and touch. the owned runtime and device cleanups passed and all 52 output hashes reopened. the wrapper retained its checkout for the shared virtualization process. the [sheet timing issue](issues/phone-sheet-admission-outlasts-400ms.md) records the measured openings and remaining handset check.

`8a3857d5c` composes the cutover with the colloquy and apparatus. the signed colloquy case failed on `95ebef31b` at the missing clock menu. eight desktop and touch repetitions passed on the composed tree. sixteen more signed repetitions checked reader ownership, authored outline menus, editor chips and the wire retirement. tlc checked the finite colloquy, admission, apparatus reveal and passage lift models from the composed tree.

on `8a3857d5c`, all four signed retry runs issued an extra linked transcript read before the held retry request was allowed to reach the server. both touch keyboard runs also stayed at the old message link after the server accepted the new turn. the retry now waits for the menu sheet to close before arming the reveal and for the command owner to settle before rereading.

at `1eac077225`, the signed browser ran the new wording case twice in each of desktop and touch, plus eight repeated-identity and four reader-header repetitions. the physical android 16 handset passed the signed 200-item fling and the hold, drag, back and keyboard journey. five warm taps were usable in the first sampled frame, within 70.5 ms. five warm holds were usable by the second sampled frame, within 94.3 ms of the end of the hold. the [handset issue](issues/menus-handset.md) keeps the unresolved owner and device checks.

the signed transcript case failed at `45d65d072` on the queued and running reasons in both the collection row and the header. `c23e4cf85`, with the same product source as `f1827f85a`, passed twice for each state in desktop and touch. the final desktop replay waited for the episode to own its pane menu. both states expose `the transcript is being made.` as the disabled row's accessible description. macbook `menu-transcript-blocked-red-45d65d072-v2`, `menu-transcript-blocked-green-c23e4cf85` and `menu-transcript-blocked-green-c23e4cf85-v3` retain the signed results, exact fixture cleanup and reopened hashes.

at `f1827f85a`, the signed desktop replay twice opened the standalone outline bullet at 980 px and twice checked the subscribed podcast header at 1280 and 1600 px. the outline face stayed inside its pane and the podcast labels and separators held their measured widths. macbook `menu-journal-focus-green-f1827f85a-v2` retains the desktop evidence.

the same signed replay transferred closed journal focus to the same date in both directions and found the title editor still attached after scrolling past its day. a focused chromium case reproduced the missed blur when react removed the old button. `5f25852c8` releases the stale journal focus after the article's closed menu yields to the date band. macbook `menu-journal-focus-green-5f25852c8` passed both exact focus transfers and verified that the offscreen title editor detached while the dates control kept focus. cleanup checked that all 14 seeded pages were absent and reopened the 13 output hashes.

at `f1827f85a`, the installed editable outline replay used two real stationary holds. escape and android back each closed the sheet and returned focus to the exact bullet in the same note. the signed authored log showed the seeded notes and relationship were unchanged. macbook `menu-native-open-records-f1827f85a-geometry` retains the replay.

the installed downloaded reader at `f1827f85a` opened the exact saved edition and verified its local reader component. a trusted tap opened the more sheet with the keyboard visible at a viewport height of 530.29 px. the same sheet and reader visit survived all 29 observations while the viewport grew to 842.29 px. android back closed the sheet and returned focus to the opener. macbook `menu-native-reader-f1827f85a` holds the signed result and fixture and device cleanup.

## decisions and their costs

- **journey 6 identity (owner, 2026-12-12).** the queue admits playable episodes and a library's source cover belongs to its feed. the browser uses two exact identities to compare those real places. the shared projection still governs books in their row, reader header and chip.
- **budget: ≤ 300 decision points and ≤ 1,950 lines (owner).** the first ruling, 5x and 2x, could not hold the full catalog without dropping verbs. cost: a 3.8x branch cut, not 5x.
- **budget follow-up (owner, 2026-12-10).** keep the existing limits as acceptance and pursue a fivefold cut. merged k counts 300 decisions and 1,544 lines inside the two menu directories. repeat the count on each rank to trace what the final cutover must retire.
- **the server owns facts and authority; the client owns verbs.** the 285-line python policy and the action union leave the wire. cost: blocked-reason logic is re-expressed in typescript once. the server still enforces every write.
- **the subject carries the record the row rendered, and its reader.** there is no registry and no menu cache. cost: every surface changes to one hook call and passes its read's `revalidate`. a chip without a record offers `go` and `link to…` only.
- **verbs are absolute; only media removal and order carry a premise.**
  - the first review's blocker was wrong: a transition to unread advances the revision and keeps the bookmark (`state.py:236`, `reader_cursor.py:548-558`). `reset progress` is the destroyer (`state.py:256`), and it turns over.
  - **the premise is narrow.** `acquisition_revision` moves only when an item is filed or acquired again (`library_entries.py:290`). a removal from a menu that is stale about anything else proceeds. other destroys (library, note, page, highlight, turn, upload) carry no premise; the turn-over guards them.
  - **last write wins on sets.** a resent or stale set overrides another device's change to the same fact.
- **the lectern keeps its revision.** cost: a rare refusal when another device moved the lectern since this tab read it. no server change.
- **set verbs say no `already …`.** the answers do not report it uniformly, and the state named holds either way. cost: you are not told that nothing changed.
- **no undo is added.** `reset progress` asks instead of offering undo. cost: one extra press on a rare verb; no new server route.
- **a refusal carries no facts.** error `details` are untyped, and the revalidation already answers. cost: one extra read after a refusal.
- **a write's answer is never installed** (found by the model). cost: the effect shows after the read lands, not at the answer. the optimistic local effects of device and authored verbs are unchanged.
- **fresh on every open, every kind (owner), through each surface's own passive read.** cost: one background read per open, of the containing list for libraries, feeds and chats. it starts after the first frame and does not set `refreshing`. rows beneath an open menu may change when it lands; the menu does not.
- **verb facts live in the media summary.** cost: 12 summary callers compute them. s measures this, and the gate moves any costly fact to its chooser.
- **retry metadata moves inside `metadata…`.** its facts need an unindexed jsonb scan. cost: one more press to retry metadata.
- **activation is dropped.** `open` goes where the row's click goes. a row that opens nowhere has no `go`.
- **the house sheet predicate (owner).** cost: a narrow desktop window gets sheets, as it already does for pickers.
- **one 400 ms hold (owner).** cost: `usePress` holds (the legend fan, the switchboard) slow by 100 ms at k; the old menu's 500 ms hold (`ActionMenuHost.tsx:273`) quickens by 100 ms as each surface moves; and until z, unmoved surfaces keep 500. the hold is the gesture, so the doherty clock for its menu starts when it completes.
- **the popover does not fade in.** it is legible in its first frame; only scale animates. cost: a slightly harder entrance.
- **menu sheets enter at their final position.** even short menus clear the first-paint and two-frame requirements. the shared sheet keeps swipe, back, keyboard geometry and its other consumers' entrance.
- **gate the integrated cutover (owner, 2026-12-10).** keep rank-level evidence. the final menu caps and line-deletion gate apply after z, when the legacy prepared-menu lifecycle can leave. cost: main receives a through z in one change.
- **charge the cutover for its own deletions (2026-12-12).** keep the thresholds and the fixed-k comparison. the deletion gate compares with the exact main tree included in the candidate. fixed-k shows how much the whole application changed since k, including other projects that landed in the meantime.
- **choosers for the todo (owner).** cost: one more tap to set a due date.
- **destinations get the menu (owner).** cost: opening a destination beside takes one more tap.
- **`subscribe…`, `unsubscribe…`, `remove items…`, `remove from all…` and a feed's `remove from “x”…` stay dialogs.** they ask real questions or load their own facts.
- **no unit tests remain.** the house deletes cases after green; the models stay as the durable proof.

## non-goals

- push invalidation, and cross-tab broadcast for media;
- a menu cache, a per-item read op, or topic fan-out on open;
- submenus, multi-select and glyphs in menus;
- new undo routes, and destroy premises beyond media removal;
- lectern and library membership write changes;
- velocity sheet dismissal;
- the colour fan, `reading options` and `choose highlight`;
- rewriting the overlay stack;
- the ~49 ref prefix tests outside touched files;
- native android menus;
- production latency telemetry.

## records

the cutover removes the old preparation and retirement paths. the retired records and their evidence are below.

| retired record | evidence |
| --- | --- |
| action-menu-early-geometry-retirement, source-menu-initial-publication, action-menu-retirement-announcement-contract | journeys 1 and 2 exercise first-frame publication and the held face. the old late-publish and geometry invalidators are gone. |
| menu-late-arrival-needs-latency-data, resource-action-reads-wait-before-send | journeys 1 and 12 check that opening starts no action read and that the retired route returns 404. |
| account-menu-closes-while-sync-status-turns | both installed v20 runs held the same face, focus and rows through the sync status changes. |
| android-webview-post-drag-menu-reopen | signed emulator and physical handset input reopened the same item's menu immediately after dragging its sheet closed. |
| resource-context-menu-coverage | signed browser comparisons matched the exact episode and feed projections. the outline crossing matched bullet and overflow commands. |
| action-menu-label-case | all 165 catalog words passed the lowercase check. external names retain their spelling. |
| mobile-page-menus-ignore-back | both installed running-head runs used android back to close the reader's contents and more sheets, restored focus, and kept the reader in the same pane and document. |
| menu-prepared-verbs-wrap-mid-word | two signed desktop repeats checked each subscribed podcast header label, row and separator at 1280 and 1600 px. |
| outline-bullet-menu-opens-over-the-sidebar | two signed standalone outline repeats kept the leading bullet's context menu inside the pane at 980 px and closed it in the same note. |
| journal-action-trigger-focus | the signed journal replay transferred closed focus between the band and article in both directions and checked that the title editor detached offscreen. |
| outline-touch-menu-ignores-escape | separate escape and android back commands closed the installed hold-opened editable bullet sheet and returned focus to the exact bullet. |
| phone-action-sheet-dies-on-late-keyboard-resize | the exact downloaded reader sheet stayed open as the keyboard closed. the physical collection sheet also stayed open. |

`resource-menu-device-qualification` is folded into [menus on a physical handset](issues/menus-handset.md). the handset passed the collection fling, hold, back and keyboard closure checks. spoken labels, actual composition and native admission transitions remain open.

## review

every finding below was checked against the code before it changed the plan.

**first (design).**
- it wrongly called `mark unread` destructive, and the draft accepted that until research showed otherwise (decisions).
- it rightly forced the turn-over geometry and the premise on destroy.

**second (plan): HOLD.** the core design stood. what it changed:
- the whole catalog went into this doc, with the external and discovered kinds and owners for orphaned importers.
- freshness moved off `useServerList`, and the message record became `ChatRunResponse`.
- `MenuFacts` was corrected to the narrow premise, with an outside delete and resends, and re-checked.
- the kernel stopped editing the sheet, the picker and the anchor hook.
- the budget, gesture and doherty methods were fixed.

**third (revision): HOLD.** the core design stood again. what it changed:
- **here verbs.** "none" was false: outline, nexus result, chat turn, passage, queue, cover and import verbs were being dropped. they are kept.
- **missing media rows.** the download states, the consumption undo rows, `replay` and `link to…` were missing; `play from here` belongs to lists with a playback source; the queue's move is renamed `move to next`.
- **types.** `Device` lists every fact the rows need. imports split into upload lines and accepted media. the authored arm became three arms, so `Extract` works.
- **`Choice` and `step`.** `Choice` is discriminated at the top. `Slot` has `Go`. the shell takes one synchronous snapshot and sends `Open` to the pure reducer.
- **server deltas.** the lectern and library-exclude changes are dropped: they broke callers and added an unowned verb. the finish no-op keeps `leave_lectern` and the wire shape. `remove from all…` is the existing dialog again. feed entries keep counting every episode. the canonical resolution gains `title` and `verbs`. a feed's library removal stays its unsubscribe dialog.
- **freshness.** topic fan-out was costly and churned the page. each surface now passes its own passive reader.
- **build and wire.** before apparatus, the wire revision rode 29, and the extension was rebuilt too. z moves the provider's imported types before deleting their modules. `Outcome` gains `Unknown`.
- **ownership.** perform splits per kind, so the one rank-3 edit to `lib/menus` (c's todo verbs) is a named crossing.
- **doherty.** the probe asserts opacity, and the popover no longer fades in.
- **gestures.** the innermost thing wins, a thing under an overlay opens nothing, and an 8 px gap guards `keep`.
- **minors.** the freeze line, the external verbs, `groups`, `legend.md`, the store type path, `media_facts`, the four records z triages, transcript unavailability, the work verbs, capture highlights and the drawing choice.
- **budget.** this review called it unachievable as ruled. the owner set the bound at the estimate.

## owner answers, 2026-12-09

1. words only in menus.
2. danger turns the menu over.
3. a hold on a nexus result opens its menu. this replaces the 2026-11-20 ruling.
4. a pane's verbs form the header's `here`.
5. every spec behaviour is kept. the budget, first 2x lines and 5x branches, is bound at the estimate instead: ≤ 300 decision points and ≤ 1,950 code lines (re-asked and ruled the same day).
6. every kind revalidates on open.
7. the house sheet predicate.
8. one 400 ms hold.
9. destinations get `open · open beside`.
10. each pr merges as it passes. superseded for a through z by the integrated cutover ruling of 2026-12-10.
11. the todo editor becomes choosers.
