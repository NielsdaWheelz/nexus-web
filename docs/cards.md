# cards: spaced review of notes

a card is a note that nexus asks you about again just before you would forget it. nexus owns the card, its answer, the review history and the timing. jarvis and the librarian create cards. the phone reminds. baseline `nexus-web@3c41aad57`, `jarvis@9ed9a885`. decisions taken by the owner on 2026-12-05 are marked **owner**. everything else is a design judgment.

**status.** the production cut shipped in nexus `3c0af3d81` and jarvis `f9896d98` on authored format 9. the [installed readbacks](#installed-readbacks) passed. [android 0.3.21](https://github.com/NielsdaWheelz/nexus-web/releases/tag/android-v0.3.21) is the signed update. two adversarial design reviews returned "revise" and are folded in ([review](#review)). the owner settled the four open questions on 2026-12-05 ([preconditions](#preconditions)).

## target experience and content

each feature has a designer who owns its behaviour and words and defines what good content is within the schema.

| feature designer | behaviour and copy they own |
| --- | --- |
| card shape (**owner**) | a card is a note. the note is shown first. notes have no titles; the whole note is the question. the answer is one resource the card names and that sits beneath the note in the outline: another note, a highlight, or a saved passage. a question may quote a document by embedding a saved passage. on a card an agent always cites with a saved passage, which adds no mark to the reader; a highlight answer comes only from the owner's own selection. |
| review | one pane, `/cards`, one card at a time: the note, `show`, the answer, then `forgot` or `got it`. the shown card is held until graded or left; sync and midnight change only what comes next. a forgotten card returns later in the sitting until `got it`. undo reverses the last grade if it is still current and shows that card again. an embedded passage, and a passage or highlight answer, is drawn as the document's own words (`ReaderExcerpt`) with a link that opens the source at that place, never as a label chip. `answer missing` (the answer is deleted, hidden or no longer linked) can still be graded. the pane menu opens the note, stops reviewing or deletes, through the existing resource actions. other states: nothing due, done for today, calendar unavailable (the existing line). keys: space or enter shows, `1` forgot, `2` got it, the existing work-history undo. focus moves to `show` after a grade. |
| capture by hand | outline: on a row beneath a note, `answer to the note above` makes that note a card with this row as its answer, or re-points an existing card. a row has exactly one parent in its outline, so this is well defined where "the first item beneath" is not. reader: the `card` sign opens the question field. tapping `card` again commits the note, role, link and answer in one change. a fresh selection creates its answer highlight in that change. a reopened highlight of the owner's can answer directly. abandonment creates nothing. `stop reviewing`, `resume reviewing`. delete removes the note; its answer stays an ordinary resource. typing `[ ] ` on a card changes nothing. |
| daily page | an `n cards due` line in the work header beside habits, linking to `/cards`. absent at zero. `n` equals the pane's total. |
| pacing (**owner**) | `new cards a day`: an account setting, default 10, range 0–100. a device learns a change when it makes the change or next starts online, as with the time zone today. |
| phone reminder (**owner**) | android only, off by default. one local notification a day at a device-local time, only when the phone's forecast for today is above zero, opening `/cards`. enabling it asks for the notification permission; if denied, the reminder stays off and the setting says so. the count is as of the phone's last sync. |
| card writing (agents) | one fact per card. when nexus holds the text, cite it and never retype it. recitation: the question quotes the preceding line or two as one quote and the answer cites the next line; a first line is cued by the poem's title; a refrain needs prefix and suffix to be unique. a pair in both directions uses `reverse`. a pdf cannot be cited yet: the agent says so, makes no card that retypes its text, and may answer in its own words. source of truth: `learning-hub/methods/card-writing.md`. shipped copies: the librarian tool documentation and prompt, and the jarvis tool help. |

## data and rules

**identity.** one existing `note_block:<uuid>` is the card. reuse note tables, links, undo, the replica feed and the account day. the role joins `todo` and `habit` in `work_selections`; a note still holds one role.

| record | fields and invariant |
| --- | --- |
| work selection | `designation.kind` gains `card`. `enabled=false` means not reviewed. conversion is refused while the todo is done or a habit check is true. a retained grade prevents conversion away from its card. if a first grade arrives after a concurrent role conversion, the owner can return to the original card with its reviews intact when the competing role has no recorded completion (**owner**, 2026-12-06). |
| card | key account + note id, fk to the selection; a selection of kind `card` requires it. `answer: Register<ResourceRef>`, scheme `note_block`, `highlight` or `passage_anchor`, never the card itself. `set_work_designation` requires `answer` when no card row exists, ignores it otherwise and never restamps it; stop and resume leave it alone. re-pointing is `set_card_answer` alone, which needs a selection of kind `card` and writes only when the value differs. the capture gesture sends both, so a note that was a card before takes the new answer. |
| card review | key (account, card id, review id). immutable `local_date` (the account day of the gesture, frozen) and `at_ms` (device clock, 1..`MAX_PAGE_WORK_AT_MS`). mutable `grade: Register<1|2|3|4|null>`; null is a retracted review. merge: immutable fields must match, grade by stamp order. requires the card row. |
| account setting | `users.cards_new_per_day` with its version column, served by `/me`, carried in the device binding beside `calendar_time_zone`. |
| phone reminder | on the phone only: enabled, minute of day, and a forecast `{account, zone, count by date}` for the next seven account days. |

**reviews are refused only where they are made.** a device refuses the gesture when it sees the card disabled or hidden, or the date is in the future. merge accepts every well-formed review as history, including one made offline against a card stopped elsewhere; a refusal at the server would block that device's outbox for good. a review carries its note patch with no touch, so it never revives a note deleted elsewhere.

**what is derived.** the due date is never replicated. `projectWork` computes a card view from the card's valid reviews and stores it in the note's projection: `{answer, due_on, first_on, last_on, last_at_ms}`. every review and answer write carries its note patch, so device and server recompute it. `due_on` is a fixed date, so a new day needs no recompute. devices may disagree by one day at a rounding boundary; nothing replicated depends on it. changing the formula or its constants is a format revision.

**timing.** FSRS-6 with its 21 published default parameters, desired retention 0.90, no fuzz, written in `node/authored/src/cards.ts` as a pure function over 64-bit floats with no intermediate rounding. stability is clamped to 0.001..36500 and difficulty to 1..10. [published algorithm](https://github.com/open-spaced-repetition/awesome-fsrs/wiki/The-Algorithm)

`w0..w20 = 0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542`

- order valid reviews (grade not null) by `(local_date, at_ms, id)`. `t` is the whole days between consecutive `local_date`s.
- first review: `S = w[G-1]`, `D = clamp(D0(G))`, `D0(G) = w4 - e^(w5*(G-1)) + 1`. nothing else touches difficulty on the first review.
- every later review computes `S'` from the `S` and `D` held before it, then updates `D`.
- same day (`t = 0`): `S' = S * I`, `I = e^(w17*(G-3+w18)) * S^-w19`, with `I` at least 1 when `G >= 2`. difficulty updates on a same-day review too.
- later day, `R = (1 + F*t/S)^(-w20)`, `F = 0.9^(-1/w20) - 1`:
  - `G = 1`: `S' = min(w11 * D^-w12 * ((S+1)^w13 - 1) * e^(w14*(1-R)), S / e^(w17*w18))`.
  - `G >= 2`: `S' = S * (1 + e^w8 * (11-D) * S^-w9 * (e^(w10*(1-R)) - 1) * [w15 if G=2] * [w16 if G=4])`.
- difficulty: `D' = clamp(w7 * D0(4) + (1-w7) * (D - w6*(G-3)*(10-D)/9))`, with `D0(4)` unclamped.
- `due_on`: none for a card with no valid review; the last `local_date` when the last grade is 1; otherwise that date plus `clamp(round_half_up(S), 1, 36500)` days.

`forgot` writes grade 1 and `got it` grade 3.

**today's queue.** one shared query, `cards_due {local_date, new_per_day}`, over enabled cards whose note is visible, reading stored projections. it returns the total and the head.

1. due cards not yet reviewed today, by `due_on`, then capture order.
2. new cards in capture order, at most `new_per_day` minus the cards whose `first_on` is today, stopped ones included.
3. cards reviewed today and still due (forgotten), by `last_at_ms`.

a card is left out on a day its answer is a card that was reviewed that day, so a pair made with `reverse` never meets itself; the total can then fall by two. an answer counts only while it is visible and linked to the card; otherwise the card shows `answer missing`. joining or deleting the answer note has that effect.

**closed kinds.** every place that reads the role handles the three kinds explicitly, with no default branch; widening the `kind` union lets the type checker find them. cards never appear in the work margin, a jarvis listing or a claim.

## capability and wire contract

**librarian (in-app).** the per-answer write cap is removed (**owner**): the constant, its check, and `WriteCapReached` in every tool's refusals. the code stays in the error-type enum and the presentation labels as a retired value that nothing raises, because stored results carry it and transcripts must still load. an answer remains bounded by 24 turns and 900 seconds (`services/generation/policy.py`), so a long poem takes several answers until [batching](https://github.com/NielsdaWheelz/jarvis/blob/main/docs/issues/tool-call-batching.md) exists. two new write tools:

| tool | input → result |
| --- | --- |
| `nexus.page.create` | `{title}` → `{page_uri}`. a titled page with no date. |
| `nexus.card.create` | `{page_uri \| null, question_markdown \| null, question_quote \| null, answer_markdown \| null, answer_quote \| null, reverse}` → `{card_uri, answer_uri, page_uri}`. a quote is `{media_uri, exact, prefix, suffix}`. at least one question field; exactly one answer field; `reverse` only with `answer_markdown`. null page means today's page. refusals: `ResourceUnavailable`, `QuoteAmbiguous`, `QuoteNotFound`, `InvalidInput`. |

one call commits one command: any passages not already saved, the question note (text, then the embedded passage), the answer (a new note, or the passage), the outline link between them, the placement, the role and the card row. `reverse` also makes the answer note a card whose answer is the question note. where cards go is the librarian's choice (**owner**). undo stays per write, as today: undoing a `card.create` removes the notes it made, and undoing a `page.create` removes its page. a daily page the call had to create is not recorded, as with `note.create`. saved passages remain.

**citations on the server.** one quote resolver, extracted from `highlight_create`, serves highlight, card and cite; each caller maps its refusals. the helper admits `capture_passage` as a server command and gains a `passage_binding` op that returns the normalized quote, prefix, suffix and derived id from typescript, so python never normalizes. the stored prefix and suffix come from the text around the resolved location, never from the caller, so two agent citations of one span are one passage. an existing binding wins and is never restamped: existence is looked up by binding key, because older passages keep their original ids; the command carries `capture_passage` only when none exists, and `server_command` loads the passages its intents name. the embedded passage is built by one shared body builder as `resource_embed {resource_ref, field: null, label}`, where the label is the exact quote cut to 240 code points. lists, search and outline rows show that label, which is the quoted words; the review pane draws the passage itself. limit: quotes resolve against text documents and transcripts but not pdfs, so an agent cannot cite a pdf ([issue](issues/agents-cannot-cite-pdf-text.md); accepted by the **owner** for this release).

**jarvis.** two lanes keep their separate grants.

| lane | change |
| --- | --- |
| library `POST /commands` | new operation `cite {media_ref, exact, prefix?, suffix?}` → `{passage_ref, exact}`, single phase, needing the write tier. the `Operation` literal and receipt outcome union gain it. quote refusals become declared refusals with receipts (`quote_ambiguous`, `quote_not_found`). |
| work `POST /commands` | `create` accepts `kind: "card"` with `card: {question_cite?, answer_text? \| answer_cite?, reverse?}`. the existing title and body compose the question note. `reverse` is refused with `answer_cite`. a cite must be a passage that a `cite` receipt of this account produced. with no placement the card goes on today's page, so it can be found. the result gives the id, its nexus link, the answer's kind and link, and the reverse card's id. `edit_text`, `stop_tracking` and `delete` work on a card; `set_todo` and `set_check` refuse it. |
| work reads | every listing, in any state, returns todos and habits only; this release has no card listing. `GET /items/{id}` on a card returns its own text plus `answer: {kind, href}`, never the answer's text. a claim on a card is refused. |

jarvis makes one `create` call per card, plus one `cite` call for each quoted side.

**settings.** `/me` returns and patches `cards_new_per_day` with `expected_cards_new_per_day_version`, following `calendar_time_zone`.

**format.** authored format 8 → 9: one kind, two tables, one projection field. the wire revision does not move; nothing breaks the http contract, and the authored format gate already refuses a format-8 device until it updates.

## delivery boundaries

each owner edits only the files in their row. the domain owner publishes types first.

| owner | files and output |
| --- | --- |
| nexus domain and persistence | `node/authored/src/{types,work,cards,commands,merge,validate,schema,queries}.ts`; `node/authored/helper.ts` (closed keys for the new and changed intents, `capture_passage`, `passage_binding`, table lists) and the regenerated helper file; `python/nexus/schemas/authored.py` (kinds, rows, snapshot resource and counts, format literal); `python/nexus/services/authored/__init__.py` (states, passage loading, stamp validation, touched keys, persist, snapshot, `passage_ref` beside `daily_page_ref`); web `lib/authored/{persistence,sync,native}.ts` (table lists, query-kind lists, foreign-key staging order); android `authored/{AuthoredStore,AuthoredBridge}.kt` (format constant, `workTables`, each table's own upsert key, query-kind shaping); `apps/web/vite.android.config.ts`; the migration after `0363`. intents: `set_card_answer`, `review_card`, their `restore_*` twins, and `answer` on the first card designation. replace the two-way kind ternary in `merge.ts` and the `"local_date" in row` table sniff in `persistence.ts` with explicit tables. |
| nexus agent surfaces | `python/nexus/services/work/{commands,reads,claims}.py`; new `work/cards.py`, the one function that lowers a card, used by the work command and the librarian tool; the shared quote resolver and body builder (`services/note_bodies.py`); `services/tools/{contract,writes,run,presentation,assistant_writes}.py` (tools, undo, `_TARGET_KEYS`, `page` as a target kind; without it chat transcripts fail to load once a page write exists); `schemas/assistant_writes.py` (`page` as a created and target kind); `services/chat/context.py`; `schemas/jarvis_library.py`, `services/jarvis_library_commands.py`, `errors.py`; `api/routes/jarvis_work.py`; `schemas/user.py`, `services/users.py`, `db/models.py`. this owner regenerates the wire file after its schema changes. |
| nexus interaction | panes: `lib/panes/{paths,paneRouteModel,paneRenderRegistry}`, `components/workspace/WorkspaceHost.tsx`, `lib/navigation/destinations.ts`, new `app/(authenticated)/cards/CardsPaneBody.tsx`. `HabitsPaneBody` shows how a pane reads local work; the hold in `WorkSection` shows how a shown row survives a changing list. gestures: `components/notes/OutlineEditorRow.tsx` row actions, `lib/actions/{catalog,useAuthoredActions}.ts`, `lib/notes/{work,structure}.ts`, `lib/resourceGraph/links.ts`, `components/notes/LinkedTodoDialog.tsx` (a kind parameter and a multi-line field), the reader's `SelectionDock` and `CompactAnnotations`. role switches, at least: `useWorkCheck`, the `[ ] ` rule in `structure.ts`, the habit branch and `recorded` in `useAuthoredActions`, the `Marker` union, `WorkSection`, `DayRecord`, `TodoFacts`, `AuthoredPaneRoot`, `outlineController`. settings account pane, whose reminder control calls the bridge functions the android shell owner publishes; `lib/account/authenticatedAccount.tsx` and `lib/authored/BrowserWorkspace.tsx` for the new binding field. set `--control-min-size` explicitly: the webview reports a fine pointer. |
| android shell | `DeviceSession.kt` (the new binding field; cancel the alarm on sign-out), a receiver, a notification channel and an inexact daily alarm (`setAndAllowWhileIdle`), re-armed on boot, app start, setting change and zone change; the permission request; `AppBridge` methods for the reminder setting and the forecast, with their typed contract published first; the native web surfaces `lib/native/{contracts,settingsRefresh,DeviceWorkspace}` and `app/api/native/bootstrap` (the new binding field); one web module mounted in `DeviceWorkspace` that subscribes to `cards_due` and, whenever its answer changes, runs it for the next seven days and writes the forecast. it needs no hook in sync or in the pane. a future day's count assumes nothing is reviewed in between and is used only as zero or not. the receiver reads only the forecast and never opens the account database. past the forecast's last day it uses the last count. no file under `authored/`. |
| jarvis | `src/jarvis/{nexus_work,work,work_tools,nexus_library,library_contract,library_tools}.py`: `WorkKind`, `_eligible`, the card arguments and result on `work.create`, the answer on `work.get`, `library.cite` with its own branches in `mutate` and in the receipt check, and the tool help. |
| content designers | review, capture, settings and notification copy, and the card-writing text, handed to the owners of the files that ship them; designers edit no product file. they write `learning-hub/methods/card-writing.md`, and `learning-hub/docs/{integrations,practice-tools}.md` name nexus as the owner of recall streams. |
| qualification and release | temporary journeys, the paired cut, final replay, deletion of the tests. |

order: domain and persistence, with the android shell's bridge contract published alongside; then agent surfaces, which settle `/me` and the wire file; then interaction, android shell and jarvis in parallel.

## hard cut and acceptance

1. **write red first.** disposable account, browser, android, postgres, the real librarian and jarvis, through `./scripts/lab` with cases under `apps/web/.nexus-lab/cases`. day changes use the browser's clock. the android lab helper can only attach, restart and toggle the network, so the reminder journey is run by hand on the owner's phone with adb.
2. **paired cut.** first confirm the [preconditions](#preconditions) on the live system. nexus (server, web, apk) and jarvis go out in one window, as todos and habits did; no card is created until both are live. drain every device's outbox, stop writers, back up. the migration locks heads, widens the role check, creates `authored_cards` and `authored_card_reviews`, adds the setting columns, sets the snapshot floor to the head, moves replicas 8 → 9 and sets the default to 9. bump the three format constants together. an updated client rebuilds from the snapshot: schema creation runs first with `IF NOT EXISTS`, so the rebuild list itself drops the work view, the work tables (children first) and their indexes, and recreates every one of them. a format-8 client is refused until it updates. no fallback path.
3. **green, refactor, final replay, delete the tests.** keep the results of the failing and passing checks.

| journey | observable pass |
| --- | --- |
| timing | run against the function, not the pane, since two grades have no button. good on first sight, then good on each due date: intervals 2, 11, 46, 163, 497 days. again then good the same day: 1 day; then good on each due date: 2, 6, 18, 45. hard, hard the same day, good on the due date: 1, 1, 4. all four grades agree with `ts-fsrs` FSRS-6 with empty learning steps, installed only in the lab. |
| by hand | write a note, put a note beneath it, choose `answer to the note above`. review: show, `forgot`, it returns, `got it`, it leaves; the outline row shows the next date. undo restores the earlier state and shows the card again. re-point to another row. delete the answer: `answer missing`, still gradable. `[ ] ` on a card changes nothing; a card shows no todo checkbox anywhere. |
| from the reader | select a line, tap `card`, type a two-line question and tap `card` to save. one note, one highlight, one link. the answer shows the document's words and opens the source at the selection. from a reopened highlight, the card uses that highlight as its answer. abandonment creates nothing. |
| two devices | phone offline answers a card `forgot` then `got it`; the browser answers the same card `got it` the same day; sync. all three reviews exist on both and the due date agrees. the browser stops a card while the phone, offline, reviews it: after sync the card is stopped on both and the review is kept. a card deleted on one device is not revived by an offline review on the other. existing todos and habits are unchanged. |
| pacing | 25 new cards, limit 10: 10 today, and the daily line reads the pane's total; at zero the line is absent. set the limit to 5 on the web: that browser admits 5 a day from then, and the phone does once it next starts online. a `reverse` pair is never shown on the same day. day changes are driven in the browser only. |
| librarian | "make cards from this poem": a page it names, a card per line, each answer a saved passage whose source is the poem, each question embedding the previous line's passage, the first cued by the title. the document gains no highlight. in the review pane each question shows the poem's words; in the outline the embed reads as the quoted words. the same line cited as one card's answer and the next card's question is one saved passage. more than eight writes complete in one answer. an ambiguous quote is refused and creates nothing. undoing a card write removes its notes; undoing the page write removes the page; the chat transcript still loads afterwards. citing a line already saved by the owner leaves that saved passage unchanged. |
| jarvis | a text card with `reverse` makes two cards and reports both; `reverse` with a cited answer is refused. `cite` then `create` makes a cited card on today's page. an ambiguous quote returns a declared refusal with a receipt. the jarvis todo list on web and android never shows a card. a claim on a card is refused. `work.get` on a card returns no answer text. a lost reply retried with the same command id yields one card. |
| kinds | a done todo cannot become a card; a reviewed card cannot become a todo; joining a card is refused; stop then resume on one device does not undo a re-point made on another; a note that was a card, became a todo and is made a card again takes its new answer. |
| reminder (by hand) | cards due, reminder on: a notification near the set time opens `/cards`. forecast zero, reminder off, permission denied or signed out: none. after reboot the alarm is armed. |
| cut | an account with todos, habits and history migrates with every row intact; a format-8 browser and phone are refused, update, rebuild and show the same data. |

### installed readbacks

the verified 0363 backup and matching authored-row and accepted-counter hashes bracketed the format cut. twelve replica rows moved to format 9. the three reserved format-3 seeds kept their identities and counters.

the retained mac and desktop firefox profiles rebuilt to the production head with their original replicas and zero pending commands. the samsung showed the update requirement, installed signed nexus 0.3.21 and jarvis 0.1.22 in place, and rebuilt its original nexus replica at the same head. sword & citadel kept its visible passage and viewport position through two successful foreground session checks.

on a disposable samsung account, the notification opened the due card. the alarm re-armed after first unlock following a reboot, before nexus opened. the ordinary sign-out action cleared the forecast and cancelled the alarm.

the macbook dev-server evidence pointer is `nexus-cards/latest-release-evidence`.

## decisions and what they cost

| decision | cost accepted |
| --- | --- |
| a third work role, not a separate record family | about sixty sites that assumed two kinds are visited. cards reuse designation, stop, capture order, grants and the create command. |
| the card names its answer | links in nexus have no direction, so "beneath" cannot be inferred. a plain card is two notes and a link, and an answer that is unlinked reads as missing. |
| due dates derived, never replicated | the server cannot report what is due. a formula change needs a format revision and a device rebuild. |
| our own FSRS-6, not a library | no standing regression test once the lab cases are deleted. the library is large, defaults to FSRS-7, and would be replaced at the rust move. |
| FSRS-6, fixed 0.90 retention, default parameters | no personal fitting and no retention control. the history kept is enough to fit later. |
| whole account days, no timed steps, two buttons | several `forgot` answers in one sitting raise difficulty, as the formula intends. `hard` and `easy` are stored but unreachable. no load smoothing. |
| a review does not touch its note | unlike a habit check, a review cannot revive a deleted note. |
| no time-per-answer field | only `at_ms` is kept. time per card can be estimated from gaps within a sitting. |
| citations for agents, highlights for people | a citation and a highlight of the same words are different resources. the server derives a citation's context its own way, so an agent's citation and a passage the owner saved of the same words can be two passages. a `cite` whose card is never made leaves a saved passage that cannot be deleted. |
| jarvis cites on the library lane | two calls per cited card. the work grant accepts only passages its own account cited and never returns an answer's text. |
| nexus and jarvis ship together | a coordinated window, because the running jarvis rejects an unknown kind. |
| no write cap | only the turn and time limits bound a librarian answer. one retired error code stays in the enum for stored history. |
| setting follows the time zone's path | another device can lag until it next starts online. |
| phone-only reminder from a forecast | none in a browser; approximate time; the count ignores reviews made elsewhere since the phone last synced. |

**limits and non-goals.** agents cannot cite pdf text; a card from a pdf is made by hand from the owner's selection. also out: fill-in-the-blank marks, image or audio cards, typed answers, review by page, cramming, statistics, a card index pane, a jarvis card listing, a retention setting, parameter fitting, more buttons, server-side due dates, browser or jarvis reminders for cards, batch commands, reuse of an existing highlight by an agent, export screens, coding agents on the laptop writing cards, ios.

## preconditions

the owner's answers of 2026-12-05. the first and third are the owner's statements about the live system, not checks made while writing this; the cut verifies each before it starts.

| question | answer | checked at the cut by |
| --- | --- | --- |
| is authored format 8 (typed todos and habits) live in production and on the owner's phone? | yes | every client-capable replica row reads format 8 and each active device drains its outbox. reserved historical server seeds retain their original format. |
| does the jarvis todo-completion activation land before this release? | yes, it is installed first | the installed tab, phone and nexus account are converted, per `jarvis/docs/todo-completion.md#installed-cutover`. |
| does the installed jarvis hold the library write grant that `cite` needs? | yes | a real `cite` from jarvis in qualification returns a receipt. |
| may this release ship with agents unable to cite pdfs? | yes; record it as an issue | [agents cannot cite pdf text](issues/agents-cannot-cite-pdf-text.md). |

## review

two adversarial opus reviews on 2026-12-05, one on data, sync and server, one on clients, jarvis and product. both said revise. folded in: server passage creation and the never-restamp rule; `answer` no longer restamped by stop and resume; the two unstated timing rules; the device rebuild; the work lane no longer returns answer text; the library ledger changes for `cite`; the kept refusal label; page revert; the embed label and its rendering; the missing table enumerations; the reminder rebuilt on a forecast; the paired cut; the gesture moved to the answer row; the missing role switches; pane behaviour; the setting's real propagation; runnable journeys. cut: time per answer, the jarvis card listing, `use as answer`. the timing rules were then checked line by line against the source of ts-fsrs 6.0.1, fsrs-rs 7.0.0 and py-fsrs 6.3.4, which agree with each other and with the journey's intervals.

a final re-check found 18 of the 25 first-round findings resolved, 7 partly, and 9 new problems, none needing a design change. folded in: the page target kind that would have stopped chat transcripts loading; the retired error code kept in the enum; per-write undo; passages looked up by binding key with context taken from the resolved location; `reverse` refused with a cited answer; the re-made card; the kotlin upsert keys; the owners' file lists and build order; the forecast module's subscription; journey and limit wording. not re-reviewed after these last edits.
