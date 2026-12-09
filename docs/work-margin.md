# the work margin: todos and habits in the journal and outline

nexus baseline `ecb19f703`, jarvis baseline `3a265f80`. [prototype](https://claude.ai/artifact/16fK8RoFPgezvcDey6YFZJ), approved by the owner 2026-12-08. this amends [unified-work](unified-work.md) and jarvis's `docs/todo-completion.md`; the amendments are listed at the end. it covers nexus web and its installed webview, and jarvis web and android. no wire, nexus-server, device-schema or format-revision change.

**the grammar.** the left margin holds a sign: what the item is and where it stands. the middle holds the author's words. the right margin says when. a state name is never printed. an item with no deadline has no tail.

## capability and content

each row names the designer who owns its content. the schema is fixed here; glyph proportions within the table below, copy and timing are the designer's, and the designer signs off the journeys that show them.

| feature | designer | contract |
| --- | --- | --- |
| **signs** | glyph | one drawing per `WorkSign` value, legible at 14px on press, study and elvish. states differ by shape, never by colour alone. done words recede; cancelled words are struck and faint. nothing else is struck at rest. |
| **tails** | typographer | todo: `2d late` (danger ink), `today` (accent), `tomorrow`, a short weekday through six days out (`fri`), then `14 dec`, with the year when it differs. done and cancelled todos have no tail. habit: the seven days ending at the row's day, oldest first: kept a small lozenge, no record a dot, the row's own day a hollow lozenge until kept, consecutive kept days joined by a hairline. no count, no streak number. |
| **agenda** | interaction | top of the journal, in this order: agenda todos; the capture row; `habits` (the existing link) with seven weekday letters, then every enabled habit; a foot line with `6 in backlog · 2 blocked` (a disclosure whose open state persists; zero terms omitted; absent at zero) and the existing `3 cards due`. the disclosure opens the waiting todos beneath it. no `work` heading and no collapse. with no agenda todo the capture row reads `nothing owed.` today's letter is inked, and accent once every listed habit is kept. |
| **capture** | interaction | a standing row: an inert dashed ring and a one-line field, placeholder `todo`. enter commits and keeps the caret; blank does nothing; escape clears. |
| **date words** | interaction | when the capture text ends in a date word the row offers a chip (`fri → fri 11 dec`). tab accepts it, removes the word and sets the deadline; escape dismisses it; an unaccepted word stays text. vocabulary: today, tomorrow, the weekday names and their three-letter forms (the next such day, seven days on if it is today), next week (the next monday). |
| **press and leave** | interaction | the sign is the control. the drawing changes in the frame of the press. on the agenda a completed row stands done for D, a stroke sweeps through its words and exits, then the row folds away. a second press inside D returns it. D is the designer's, 600–1500 ms. reduced motion keeps the hold and drops the sweep and fold. a completion is announced once to assistive technology: `completed: {words}`. |
| **facts** | interaction | the sign is also the row's menu anchor: context click, shift+f10, touch hold. for an enabled todo the menu opens with its facts: a rail of the six signs (one selected), `done on` with a date field when done, and deadline choices `none · today · tomorrow · next week` plus a date field. every commit closes the menu. a choice commits at once. a date field owns its own keys and commits on enter or blur, never on a typed intermediate; escape discards. a `done on` after today is refused in place. `done on` cannot be cleared. no dialog, no save. a habit's week is a button that opens the existing habit history at the row's day. |
| **a day's record** | typographer | under each journal day, after a short hairline: the todos done that day as rows (sign, then the words as a link), then one run-in line of the habits kept that day (sign and name; the line breaks only between items). no label, no `clear`. today's record omits enabled habits. a newly completed todo can stand in both places during its leave. an empty record draws nothing. |

**glyphs.** one geometry, transcribed by three renderers (nexus `icons.tsx`, jarvis web, jarvis compose). 24-unit box, 1.5 stroke, round caps unless noted.

| sign | geometry |
| --- | --- |
| ring (next up; base of every open todo) | circle r 6.5 at 12,12 |
| backlog | the ring, dash `6.4 3.81`, offset `3.2`, butt caps: four arcs |
| doing now | ring + filled `M12 5.5a6.5 6.5 0 0 0 0 13z` |
| blocked | ring + `M9 12h6` |
| cancelled | ring + `m8.4 15.6 7.2-7.2` |
| done | filled circle r 7.75 + tick `m8.75 12.25 2.25 2.25 4.25-4.25` in the canvas colour |
| habit | `M12 4.25 19.75 12 12 19.75 4.25 12Z`; kept: filled `M12 3.25 20.75 12 12 20.75 3.25 12Z` in accent; day unknown: the hollow form, dimmed, no press |

accessible names carry what the page stops printing: `complete today: replot figure 2, doing now, due friday 11 december`. coarse pointers get 44px targets on every sign, chip and rail item.

## rules

1. **one drawing.** every surface draws a work item through `workSign` → `Icon.Work` and `workWhen` or `HabitWeek`. surfaces: outline row, agenda row, record row, pane root.
2. **days.** a habit's sign and week read and write the row's day: `row.day ?? today` under an outline, the record's date in a record, today elsewhere. a day after today refuses. a todo's press always records today; `done on` backdates it.
3. **press.** open todo → `(done, today)`. done or cancelled todo → `(next_up, null)`, except a leaving row, whose press is the undo below. habit → toggle the check for its day. unknown account day → no press.
4. **agenda membership.** an enabled todo is on the agenda when it is open and (`doing_now` or `next_up` or `due_date ≤ today + 6`). every other open enabled todo is waiting. the two sets partition open enabled todos. so: *if its deadline has a weekday name, it is on the agenda.*
5. **order.** agenda and waiting todos sort by `(doing, due, lamport, replica, ref)` ascending, where `doing` is 0 for `doing_now` else 1 and `due` is the deadline or `9999-12-31`. habits keep capture order. a record keeps capture order within its todo rows and within its habit line.
6. **records.** day `d` records todos with `completed_on = d` and habits checked on `d`, in capture order. when `d` is today it omits enabled habits. cancelled todos carry no date and enter no record. a stopped item still records, with its sign drawn and inert.
7. **capture.** one batch: the note, its link under today's page, the todo designation, and `set_todo (next_up, null)` with the accepted deadline. the row chains its captures on one promise, so they commit in entry order. the field clears at enter. a refused capture says `couldn't add "{words}".` and leaves the field alone.
8. **retention and presence.** see below.
9. **the 400 ms rule.** every input reaches its first correct, usable result within 400 ms: press → sign, enter → row, menu → facts focusable, disclosure → first waiting rows, day → record.

## retention and presence

**retention** is today's rule, kept: a row the reader is using (focus in its writing, pending editor input, an open menu or overlay) is never removed from under them. three clauses follow from the new order and the second list.

- no key is frozen. a retained row sorts by its current key while its list still lists it, and by its last-seen key once it does not. so `place` ranks a listed ref by its stored key and uses the supplied key only for an unlisted one.
- one owner retains for both lists, and a ref is drawn once: a list omits any ref the other retains. when both reads list an unretained ref, the newer read supplies the row. in a sparse list that omission is the existing removal at a placed rank, so each list's `place` also asks for the refs the other retains.
- in a sparse list no record ends while its placement is unread, and a returning record ends only once its row is loaded or unlisted. these are today's guards at `WorkSection.tsx:108` and `:114`.

**presence.** a press is drawn before the store or the read has answered. per ref the section keeps one record. this is the existing `Completion` machine with its `receipt` phase removed and its undo moved onto the sign. `presentDone` no longer disables the sign.

| phase | drawn | ends |
| --- | --- | --- |
| **leaving** | at its place, sign done or the prior sign while undo is pending | after D and once the row is not in use → gone. when a read at or after its commit lists the row again → dropped (something reopened it: keyboard undo, or another replica). a second press inside D queues the conditional undo behind the write, and the timer waits on it: undo lands → returning; undo refused → dropped, say `this todo changed after completion.` write refused → dropped. |
| **gone** | nowhere | when the read reaches the write's commit. |
| **returning** | at its place, open, from its snapshot | when the read reaches the undo's commit. |

a press names its record; a late promise or timer for an older press changes nothing. sign undo expires at D even if a caret still keeps the row drawn. undo stays `restore_todo_lifecycle` against the completing write's stamp, so it restores the exact prior state only if still current. keyboard undo is unchanged and also restores the exact prior state.

the [presence model](models/WorkPresence.tla) has one todo, in-order writes, other writers and a lagging read. the drawing follows a second press while the conditional undo is pending. macbook tlc checked 1,744 distinct states with two presses and two other writes and 18,090 states with three each. an elapsed hold admits no sign undo (`NoLateUndo`), a lagging read never contradicts the last gesture (`NoStaleOpen`, `NoStaleDone`), settled records agree with the store (`Truthful`), and each record ends under the model's fairness assumptions (`Converges`). removing the deadline check reproduced a late undo.

the [membership model](models/WorkMembership.tla) checks one ref in two independently delivered reads with one retention owner. macbook tlc checked 6,270 distinct states through four writes. the ref appears at most once, a hold takes precedence, and caught-up reads show the authoritative membership (`Unique`, `Retained`, `Settled`). the models abstract refusal before admission, sparse placement, focus and wall time. client qualification covers those edges.

## contracts

**reads** (`node/authored/src/types.ts`, compiled in `queries.ts`). all four share the existing describe, range, locate and captured-order path.

```ts
export type WorkRegisterSource = {local_date: LocalDate} & (
  | {kind: "work_agenda"}                    // rule 4, order 5
  | {kind: "work_waiting"}                   // rule 4, order 5
  | {kind: "work_habits"}                    // enabled habits, capture order
  | {kind: "work_record"; today: LocalDate}  // rule 6
);
export type WorkPlacement = {ref: ResourceRef; doing: 0 | 1; due: LocalDate; captured: Stamp};
// `place` is admitted on work_agenda and work_waiting: rows: WorkPlacement[]
// the work_agenda description adds: waiting: {backlog: number; blocked: number}
// the work_habits description adds: all_kept: boolean
```

- a register row's `work.habit_dates` holds the kept days in `[local_date − 6, local_date]`. `work_row` does the same. outline projections already carry every date.
- the `work_index` view must not change: it is `CREATE VIEW IF NOT EXISTS`, so a change never reaches an existing device. read the deadline as the expression `(SELECT t.due_date FROM todos t WHERE t.ref=r.ref)`, which fits wherever `r` is in scope, including the spliced `visible` clause of `compileCapturedIndex`. no join is added.
- `locate` and `place` compare row values on the full key, so their tuples carry `doing` and `due` ahead of `(lamport, replica, ref)`.
- `compareWork` in `workRegister.ts` mirrors order 5 exactly. sql and typescript are two encodings of one order; journey 8 checks they agree.
- hosts: `persistence.ts` and `worker.ts` route by kind; kotlin has six literal kind lists (`AuthoredStore.kt:605,606,612,619`, `AuthoredBridge.kt:157,159`). android admits a plan per distinct sql text, so every `at` variant of every new kind needs a sample in `vite.android.config.ts`; the `samples` record is exhaustive by kind and will not typecheck without them.

**presentation** (`apps/web/src/lib/notes/work.ts`, pure):

```ts
export type WorkSign = {kind: "todo"; state: TodoState} | {kind: "habit"; kept: boolean | null}; // null: day unknown
export function workSign(work: WorkView | null, day: LocalDate | null): WorkSign | null;  // null: no role, or a card
export type WorkWhen = {text: string; tone: "plain" | "today" | "late"};
export function workWhen(work: WorkView, today: LocalDate | null): WorkWhen | null;
```

`useWorkCheck` stays the one owner of a press and returns `sign` in place of `checked`. a stopped item has a sign and no press. `TodoFacts` draws the values its menu was prepared with and never redraws: a menu's actions are prepared once, and every commit closes it.

## boundaries

ranks: a ∥ b, then c ∥ d, then d′ ∥ e, then f. prs of one rank share no file. a later pr may edit an earlier pr's file; every such crossing is named in its row. each pr leaves typecheck, lint and the android bundle green. g–i are jarvis's and depend only on the glyph table and rules 4–5. an in-flight outline-links change, not on main, also edits `OutlineEditorRow.tsx` and may touch its css, `JournalPaneBody.tsx` and `types.ts`; the two land independently and the second resolves those files.

| pr | owns | output |
| --- | --- | --- |
| **a. reads** | `node/authored/src/{types,queries}.ts`, `apps/web/src/lib/authored/{persistence,worker}.ts`, `apps/web/vite.android.config.ts`, android `authored/{AuthoredStore,AuthoredBridge}.kt`; crossing: `components/work/workRegister.ts:17` (d), narrowing the old helper to the two old kinds, since `work_record` needs `today` | the four new kinds, order, placement key, seven-day `habit_dates`, waiting tally, plan samples. purely additive: `work_pending` and `work_completed` stay until f. |
| **b. drawing** | `lib/ui/icons.tsx` and its css, `lib/notes/work.ts`, `lib/localDate.ts`, new `components/work/{WorkTail,HabitWeek}.tsx`, `components/notes/OutlineEditorRow.tsx` and its css, the inside of `components/notes/WorkCheckbox.tsx` (it reads `sign`) | `Icon.Work` (replacing `Icon.Task`, whose two users are both here), `workSign`, `workWhen`, rules 2–3, the tail in outline rows. `todoFacts` stays: c and d drop their uses, f deletes it. `WorkCheckbox`'s props are untouched. |
| **c. facts** | new `components/work/TodoFacts.tsx`, `lib/actions/{useAuthoredActions,catalog,ResourceActionsProvider,ResourceOverlays}.ts*`, `components/notes/AuthoredPaneRoot.tsx` and its css | the facts as a `custom` menu entry; the pane root's `TodoDetails` button becomes a `WorkTail`. `TaskCompletionDialog.tsx`, overlay `TaskCompletion`, actions `CompleteTask`, `ReopenTask`, `TaskCompletionDate` deleted. |
| **d. agenda** | `components/work/{WorkSection,workRegister}.ts*`, `dailyWork.module.css`, `lib/notes/api.ts`; crossing: `WorkCheckbox.tsx` (b) for the menu anchor and the press while leaving; its other two callers pass only `resource`, `today`, `date`, `history`, which stay valid; `daily/JournalPaneBody.tsx:319` (e), whose call takes a source | three lists under one retention owner, each with its own return scope; `useWorkRegister(source)`; capture row; waiting disclosure (`Work.Waiting`); presence. `Receipt`, `RECEIPT_MS`, `TodoCapture`'s buttons, the row's separate menu button, the `work` disclosure and `Work.Open` deleted. |
| **d′. date words** | new `lib/notes/dateWords.ts`; crossing: the capture row in `WorkSection.tsx` (d) | `trailingDate(text, today)` and the chip. separable: cutting it changes nothing else. |
| **e. record** | `components/work/CompletedWork.tsx` → `DayRecord.tsx`, new `dayRecord.module.css`, `daily/JournalPaneBody.tsx` | rule 6 rendering from `work_record`. the label, `clear` and the per-day habit checkboxes deleted. over the complete bound it keeps today's windowed list. |
| **f. cut** | crossings only: a's files, `node/authored/src/{work,commands}.ts`, `node/authored/helper.{ts,mjs}`, `lib/notes/work.ts` (b), `docs/` | `work_pending`, `work_completed`, intent `clear_work_day`, `todoFacts` deleted. unified-work amended; `docs/rust-migration-coverage.md:53` updated; issues updated; temporary tests deleted. |
| **g. jarvis index** | jarvis `src/jarvis/{work,work_tools}.py`, `docs/todo-completion.md` | `web_list` sections become `agenda`, `habits`, `waiting` by rule 4 at the account day; todos in order 5, by a stable sort over the nexus listing, which is already in capture order (`python/nexus/services/work/reads.py:265`). `backlog_remaining` becomes `waiting: {backlog, blocked}`. the reopen guidance names next up. |
| **h. jarvis web** | jarvis `src/jarvis/static/home/{todos.js,home.css,index.html}` | sign, title, tail. section headings and state captions deleted. waiting behind the one line, closed by default, opened by an addressed todo inside it. |
| **i. jarvis android** | jarvis `android/.../{Hours,HomeWork}.kt` | the same in compose; `CheckInk` becomes the sign. |

dependencies run one way: panes and rows → `lib/notes/work.ts` and `workRegister.ts` → the authored store. `TodoFacts` and `HabitWeek` take values and callbacks and know nothing of panes.

## jarvis

jarvis draws the same items from the same nexus wire fields (`kind`, `state`, `due_date`, `date`, `checked`), so the nexus api does not change. jarvis's own home index does: its section values change, and `backlog_remaining` becomes `waiting`.

- **signs.** a todo's sign is an indicator: jarvis completes and reopens in conversation, and that stays. a habit's sign is the existing dated check, redrawn as the lozenge, with its pending and retry states intact.
- **tails.** the same deadline vocabulary. no state caption. spoken names keep state and deadline.
- **agenda.** rule 4 and order 5 replace the `due`, `next_deadline` and per-state sections. agenda todos, then habits, then one line `6 in backlog · 2 blocked` that opens the waiting todos. an exact link to a waiting todo opens them: today such a row is neither loose nor placed (`todos.js:375`, `Hours.kt:181`, `:281`).
- **reopen.** the conversational reopen goes to next up unless the owner names a state. create still defaults to backlog.
- **not carried.** the habit week. it needs one additive wire field and is left out of this cut.
- **release.** g and h ship in one release: `todos.js:382` reads `backlog_remaining`. the section names are read at `todos.js:264,359,378-383`, `HomeWork.kt:70` and `Hours.kt:127-144,178,229`. an installed apk older than i degrades without failing: unknown sections sort last, so habits draw above todos, and spoken names lose their state.

## proof and delivery

1. **red.** on macbook, with dev-server's detached rehearsal script, a synthetic account and real ui writes, record each journey failing on the baseline. a broken fixture is inconclusive.
2. **green.** land a–e and g–i. every journey passes on firefox and a paired webview. journeys 2 and 6 also pass once on the installed nexus phone, which closes the remainder of [release-daily-work](issues/release-daily-work.md); journey 10 passes once on the installed jarvis phone.
3. **refactor.** report before and after runtime lines and branch sites for `components/work`, `components/notes/{WorkCheckbox,TaskCompletionDialog}` and `lib/notes/work.ts`; negative where possible, reported either way. time each rule-9 input on the journey-1 seed, five warm samples and five cold (a provisioned account, a restarted client) per platform. **every sample ≤ 400 ms.** report dataset, host, build and worst sample. the 5,000-row fixture is checked for correctness and its timings are reported, not gated.
4. **finish.** land f. hash and reopen named red, green, post-refactor, timing and cleanup evidence outside scratch. delete the temporary journeys after the final candidate passes. keep the model and this table. deployment is a separate decision.

| journey | observable pass |
| --- | --- |
| 1. read the page | seed fourteen todos across six states and deadlines (late, today, +1, +3, +10, none) and four habits. the agenda order follows rule 5. undated backlog and blocked are absent and tallied. no state name is in visible text. every sign's name carries state and deadline. |
| 2. press and leave | press a sign: done in that frame, stands D, leaves, stands in today's record, announced once. press its record sign: back on the agenda as next up. press then press again inside D: a doing-now row is doing now again, in place. space completes and focus moves to the next sign; keyboard undo inside D redraws the row open at once, with no fold. a todo under an old day page records today. with the caret in a row's words, press its sign: the row stays until focus leaves. |
| 3. lagging read | hold the agenda read past D after a press: the row never reappears open. hold it after an undo: the row never vanishes. reopen remotely while gone: the row returns once read. |
| 4. capture | three todos, enter between without waiting: three next-up rows in entry order on today's page. blank enter: nothing. a refused write says its words. |
| 4′. date words | `call landlord fri` + tab: deadline friday, words `call landlord`. without tab: words whole, no deadline. escape dismisses the chip and keeps the text. |
| 5. facts | by context click, shift+f10 and touch hold: each rail state commits, closes the menu and puts the row at its new place, with focus on its sign or, when the row has left, on the list; deadline choices commit; a date typed by keyboard through its segments commits once, on enter, and escape discards it; `done on` moves the item between day records and refuses tomorrow in place. no dialog opens. a todo opened as a pane root reaches the same facts from the header's overflow menu. with waiting open and the caret in an agenda row's words, a remote change to backlog leaves the row drawn once, in the agenda, until focus leaves. |
| 6. habits | press a hollow lozenge: kept, row stays. three consecutive kept days are joined. under a past dated page the sign and week read and write that page's day. the week opens habit history at that day. tomorrow refuses. |
| 7. records | a past day shows done rows and kept habits; an unkept enabled habit is absent. today's record omits enabled habits. clearing a kept habit from a past record removes it. a stopped habit kept that day shows, inert. a record over the complete bound keeps its window. |
| 8. scale and hosts | 5,000 open todos, 4,900 in backlog: the agenda reads whole, waiting opens windowed and seeks its last row, sql and client order agree at every sampled rank. a row with a focused editor keeps its caret and pending input while its state changes remotely. the webview admits every plan. |
| 9. presentation | press, study, elvish; 320px width (a tail never collides with words; wrapped words hang under themselves); coarse pointer; reduced motion; forced colours; a screen reader pass of journeys 2 and 5. |
| 10. one vocabulary | one seeded account read by the nexus journal, jarvis web and jarvis android: the same agenda members in the same order, the same sign and tail per item, the same waiting tally. the seed holds one pair with equal lamports from two replicas. a conversational reopen lands on all three as next up. an exact link to a waiting todo opens waiting and lands on it, on jarvis web and android. |

## decisions and their costs

- **backlog leaves the journal.** it waits behind one line. a jarvis capture still defaults to backlog, so it shows only as a tally. surfacing "captured today" needs a wall-clock capture fact the model lacks.
- **waiting reads its description before opening.** a positive tally adds one
  compact read while the list is closed. rank reads and editors begin when
  waiting opens, and stay only while the list or an active row needs them.
- **a past day shows what was kept.** corrections go through the week and habit history. the prototype's per-day `+` is cut: it would appear only on days that already had a kept habit.
- **an attached past-date arrival reads its record while placing focus.** this
  can spend one local read if the reader cancels placement.
- **the first work read preserves the journal's reading position.** an agenda
  can arrive after the requested day already received focus. its first layout
  change uses the same anchor preservation as subsequent work changes.
- **journal capture creates next up.** other creation paths keep backlog.
  the standing capture mints a fresh note id and reads only the page's tail
  to place its first link. captures with a caller-supplied id still resolve
  existing bindings so a replay can reuse the original note and link.
  a visible daily page resolves its canonical ref and liveness in one read.
  an empty day or a deleted page pays an extra point read before the usual
  creation or restoration path.
- **a new linked capture opens its committed note in the writing cache.**
  the editor reuses the same note state and subscription as any open editor.
  the command warms one cache entry even when no row asks for it. an existing
  note, an already opened entry or a receipt without an exact revision uses
  the ordinary document owner.
- **reopen goes to next up,** in nexus and in jarvis. a reopened backlog item would vanish from the page it was pressed on. keyboard undo still restores the exact prior state, so an undone backlog item does return to waiting.
- **a todo's press records today, wherever its row stands.** today the outline records the page's day, so a todo carried from monday and pressed on wednesday is dated monday. backdating is now two gestures, through `done on`.
- **lozenges for habits,** in both products. the year view keeps its dots. jarvis shows no week.
- **jarvis loses its state sections.** `due` and `next deadline` headings go; the order carries them. an apk older than i misorders its sections until updated.
- **the receipt goes.** the hold is 800 ms followed by a 240 ms sweep and fold. reduced motion keeps the hold. after D, a mis-tap is corrected from today's record (it returns as next up) or by keyboard undo (it returns exactly).
- **a pressed sign keeps a point read while mounted.** the read supplies its revision after a durable write, so a slower parent projection cannot restore the previous drawing. this adds one subscription for a used sign.
- **the rank overlay stays.** `useWorkOrder` and `place` are what keep a row from leaving under a focused editor in a sparse list. an earlier claim that a short agenda retires them was wrong.
- **a row moves when its state or deadline changes,** even with the caret in it. it keeps its caret. holding its place would need a move event the overlay lacks: it knows additions and removals only.
- **the facts have no visible control of their own.** on a row they sit behind the sign's context gesture; on a pane root they are in the header's overflow menu (`SurfaceHeader.tsx:279`), where today a labelled button opens them in one press.
- **each fact commits alone and closes the menu.** two facts take two visits. the old dialog wrote state, day and deadline in one command, and clearing its date reopened to backlog. both are gone.
- **habit history stays a dialog,** reached from the week. the prototype's seven-button popover is cut for the existing date-safe surface.
- **a completion made from the rail gets no leaving ceremony.**
- **a leaving row also stands in today's record for the length of D.** hiding it would need the record to read the agenda's presence.
- **records do not dedupe against the outline.** a todo done on its own day page shows in both. the prototype hid it; that needs a tree-membership read.
- **a windowed record gives each habit its own ranked row.** a whole record
  wraps the habit run-in between items. the existing window measures each
  rank alone, and cannot infer wrap positions from the unloaded names.
- **a cancelled sign is still a checkbox.** its name says `reopen`. the glyph designer and the screen-reader pass decide whether that suffices.
- **date words stay,** against review advice to cut them. they are owner-approved in the prototype and isolated in d′.
- **deleting the journeys** gives up continuous coverage of them.

## non-goals

manual ordering, a todos pane, streaks or weekday plans, a year-view or habit-history redesign, home-day ([issue](issues/agenda-task-has-no-home-day.md)), calendar context, a habit week in jarvis, todo completion controls in jarvis, any nexus-server or wire change.

## amendments

- unified-work, *todo editor*: "show consequential facts inline" → signs and a deadline tail. "detail exposes body, state and optional civil deadline" → the sign's menu. "default to backlog" holds except journal capture. "completion records the selected day" → today, with `done on` to backdate. "reopen goes to backlog" → next up.
- unified-work, *habit and journal*: "show all active habits every day" → the agenda shows them today; a past day shows those kept. "a circle under sunday" → a sign under a dated page.
- unified-work, *merge*: the clear-day gesture is removed.
- unified-work, *jarvis web and android*: "existing state groups" and "insert daily habits between due work and next future deadline" → rule 4, order 5, then habits, then waiting. "a conversational reopen goes to backlog" → next up.
- jarvis `docs/todo-completion.md`: "can reopen the same id to backlog" → next up.

## owner answers, 2026-12-08

1. under about twenty-five todos are next up. rule 4 stands.
2. jarvis follows in this cut. hence g–i and journey 10.
3. the phone: the lab webview for every journey, plus one installed pass, as in step 2.
4. this and outline links land independently.

## review

an independent opus reviewer read the code against this document twice and ran nothing.

- **first pass,** on the nexus draft: two blockers, ten majors. all folded: a pr plan that broke its own imports, `work_completed` could not be additive (hence `work_record`), the in-use gate on leaving, the yield clause and a too-weak `Truthful`, the sparse guards, double drawing across two lists, unsafe date fields, the day a todo's press records, capture ordering, the timing gate, the deadline expression.
- **second pass,** on the jarvis sections and the revised plan: two blockers, five majors. all folded: two undeclared crossings (`workRegister.ts:17`, `JournalPaneBody.tsx:319`), the omission across lists, an unreachable exact link in jarvis, jarvis's own payload change, an unowned doc. one was answered differently from its proposed fix: the reviewer showed a frozen order key needs a move event, so the freeze was cut, not the event added.

the retention clauses postdate both design reviews. the implementation evidence and open gates are tracked in [work-margin qualification](issues/work-margin-qualification.md).
