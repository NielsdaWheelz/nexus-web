# work margin qualification

the work margin changes journal, outline and jarvis home behavior on the same
authored data. **hold release sign-off.** the implementation has separate nexus
and jarvis candidates. this issue tracks the remaining [acceptance gates](../work-margin.md#proof-and-delivery).

## checked

- nexus's detached macbook sqlite checks covered agenda and waiting membership,
  order, seven-day checks, listed and unlisted placements, and all authored plan
  variants. the 4,904-row waiting description took 9.79 ms in one sample.
  this measures a store query. the same run captured three todos as three
  durable batches and projected the same three from the server merge helper.
- a second macbook store check covered the todo/habit boundary of a sparse
  220-row record, including locate, retained range and landing. cleanup removed
  the checkouts. a 201-habit rehearsal caught an unchecked off-window row and
  verified the weekday accent after its check changed. the presence and
  membership models passed bounded checks on macbook. removing read precedence
  from the membership model reproduced a duplicate. model scratch was removed.
- at `eeff071b8`, tlc checked the explicit hold expiry in 1,744 and 18,090
  presence states and rechecked all 6,270 membership states. removing the
  expiry guard violated `NoLateUndo`. the rehearsal and its model scratch were
  removed. `nexus-work-margin-undo-deadline-eeff` contains the reopened receipt
  (`65de09184d68`), counterexample (`d785cc861143`) and custody (`03d088c11353`).
- the 5,000-row firefox replay at `da9cd7541` drew the whole 100-item
  agenda, windowed 4,900 waiting items and reached rank 4,899 in the
  viewport. all 100 agenda ranks, 14 mounted waiting head ranks and 25
  mounted tail ranks matched the captured ids. ungated wall times were
  6,446 ms to disclose and 1,176 ms to seek on the busy macbook, with tracing
  enabled. the owned runtime was removed and the checkout retained for
  macos virtualization. the receipt and private trace were reopened in
  `nexus-work-margin-scale-inspection-live`.
- the baseline firefox rehearsal reached the signed-in journal and failed on
  standing capture, the absent sign menu and the old work disclosure. the first
  candidate passed standing capture with three rapid entries and the absence
  of the old disclosure. corrected firefox cases at `9990f407a` passed capture
  and date words, sign facts and completion, withholding the agenda read, and
  the mixed register with 14 todos and four habits. the focused replay at
  `25df26b62` passed all three earlier fixture failures. those cases cover
  re-dating from a sign and from the pane root, remote edits while retained,
  dated habit history and stopped habits, and narrow geometry across all three
  themes. nexus android and extension bundles, typecheck, eslint, css tokens
  and icon checks passed in the extended rehearsal.
- a separate firefox case moved across two native date segments by keyboard.
  neither intermediate value reached the sign. enter committed the final date
  and escape discarded a further edit. proof is in
  `nexus-work-margin-keyboard-facts`.
- firefox at `bc519c7ef` passed all five behavior cases, including standing
  capture, native date segments, facts and retained editing, dated habit
  history, and the 320 px paper and reduced-motion record. its sparse day
  showed 110 done todos followed by 110 checked habits. 13, 28 and 24 rows
  were mounted at the head, role boundary and tail. canonical refs and
  accessible ranks matched at each position through rank 219. the active
  and stopped habit signs were checked. the live capacity case showed the
  exact refusal and committed the next queued todo. the lab removed its
  runtime. these checks ran in `nexus-work-margin-firefox-bc519c7ef-exact`.
- the paired galaxy s22+ lab built and ran a disposable nexus apk. its
  presentation journey passed. the mixed register, facts and habit cases
  stopped before their assertions when a touch hold did not open the setup
  note's tracking menu. the narrower paired replay at `9990f407a` passed
  standing capture, touch facts, undo during the hold, completion into the
  record and reopening. the driver removed each disposable package and its
  mappings.
- the exact `bc519c7ef` paired apk built, read the seeded agenda and waiting
  order, and passed capture, touch facts, in-hold undo, leave, reopen and the
  narrow presentation case. the facts journey stopped during past-day
  outline setup. the habit journey checked the past day and its seven-day
  display, then failed to find the history dialog after pressing the week.
  the lab removed its owned runtime. evidence is in
  `nexus-work-margin-webview-bc519c7ef`.
- jarvis's component assertions failed on the baseline and passed at git tree
  `6fa35941c3f5452f1d6aac835fb5417e8933d8f3`. firefox covered the waiting
  disclosure, focus at an exact waiting link, 320 px geometry and forced
  colours. android debug assembly, apk integrity and lint passed. five
  detached checkouts were removed. another macbook rehearsal ran the real
  nexus work route over tls on postgres 15.19 with `en_US.utf8`. jarvis kept
  the replica/ref order of three tied-lamport todos across the 100-row cursor.
  its api, container and detached checkout were removed.
- a focused jarvis browser replay failed on a warm exact link against an
  older index and on reopening the same address after collapsing waiting.
  both passed at `b1fa2609`, along with opening a fresh loose detail after
  an index error. the new visit pays for a fresh index read before placing
  the target. android's disposable emulator passed a cold link, a repeated
  link after manually closing waiting, back to that closed state, and a
  warm cached agenda item moving into waiting after the fresh response.
  it built and reinstalled the debug apk at `b1fa2609`. evidence is in
  `work-margin-jarvis-59f266ef/navigation-emulator-replay`. a separate
  custody check verified the emulator was gone, removed the retained
  checkout and reopened the hashes.
- a real nexus journal at `da9cd7541` captured six todos and one habit, set
  their facts and checked the habit through firefox. a separate macbook
  rehearsal replayed those ids and facts in a new disposable postgres account
  and gave two captures lamport 100 on distinct replicas. the real nexus tls
  work route returned all seven items. jarvis firefox at `3a265f80` drew the
  legacy groups. at `b1fa2609` it matched the journal's agenda order, signs,
  visible deadlines, spoken status and deadline, kept habit and waiting
  tally. opening the exact waiting address disclosed the list and focused the
  addressed row. that visit's jarvis index and upstream nexus item returned
  200. the ensuing jarvis detail read returned 500 when its fixture lacked the
  database used to read `work_reminder`. the rendered row check and cleanup
  passed with the evidence reopened in
  `work-margin-jarvis-59f266ef/one-account-web-canonical` (firefox
  `e517bb3d716b`, receipt `bee8b09cabb14`). a fresh certificate-bound apk at
  `b1fa2609` replayed the same seven recorded ids and tied stamps on an
  emulator. it matched the todo order, spoken state and deadline, kept habit
  and `1 in backlog · 1 blocked`. the exact address disclosed waiting and
  placed its row. the real list and detail both returned 200 with the
  reminder table in this fixture. the checkout, apk, test database and avd
  were removed. the reopened receipt and custody evidence are in
  `work-margin-jarvis-59f266ef/one-account-android-canonical`
  (`5d646754f102`, `56e91c49c078`).
- the detached jarvis tool confirmation produced a done todo through the real
  nexus route, then confirmed a next-up proposal through workstore. the item
  returned in agenda with the same id and deadline. an identical local replay
  used the stored receipt, and a later explicit blocked proposal put the same
  todo in waiting. this exercised the tool write after a supplied proposal.
  the model's choice and native action admission still need a real provider
  identity and authorized host for the synthetic jarvis owner and nexus
  grant. the disposable lab has no such route. api, container and checkout
  cleanup passed. the reopened receipt is in
  `work-margin-jarvis-59f266ef/tool-reopen` (`b910f85ed486`).
- within the specified nexus runtime scope, executable source lines grew from
  804 to 905 and explicit branch sites from 383 to 456 at `eeff071b8`.
  the count skips type declarations, type-only imports and comments. branch
  sites include conditionals, case clauses, loops, catches and short-circuit
  expressions. the added flows outweighed the deleted receipt and dialog.

macbook evidence is under `~/.local/state/dev-server/evidence/` in
`work-margin-authored-final-clean`, `work-margin-record-order-{red,green}`,
`work-margin-habit-accent-{red,green}`,
`nexus-work-margin-models`, `nexus-work-margin-red-firefox`,
`nexus-work-margin-candidate-firefox`, `nexus-work-margin-extended-firefox`,
`nexus-work-margin-webview-pinned`, `nexus-work-margin-webview-core`,
`nexus-work-margin-final-firefox`, `nexus-work-margin-focused-firefox` and
`work-margin-jarvis-59f266ef`.
[detached checkout cleanup](lab-rehearsal-docker-open-files.md) is a separate
check from application-runtime teardown.

## timing

firefox at `25df26b62` recorded all 50 samples on macbook in an ordinary lab
slot. the dataset had 14 todos and four habits. the one-minute host load was
roughly 38–65 across the samples. the probe timed a trusted input to the first
animation frame with the usable result. each cold sample restarted the
provisioned browser. 18 samples exceeded 400 ms.

| input | worst warm ms | worst cold ms |
| --- | ---: | ---: |
| press | 32 | 88 |
| capture | 1212 | 900 |
| facts | 309 | 593 |
| waiting | 436 | 412 |
| day | 1009 | 631 |

the raw samples, host load, and independently reopened evidence are in
`nexus-work-margin-firefox-timing-resume-retry`. runtime teardown passed and
the detached checkout was retained by macos virtualization.
the capture and waiting changes at `18d647941` shorten preparation. the
date-arrival change at `99a45389c` starts the record read before focus is
placed. the exclusive `da9cd7541` firefox rerun spent its 30-minute
admission budget waiting for occupied slots. the check exited 125 before
the driver and its checkout was removed. its receipt was reopened in
`nexus-work-margin-firefox-da9cd754-exclusive`. the ordinary-capacity
replay records the host load with every sample.

the paired galaxy s22+ webview at `da9cd7541` recorded all 50 samples
using the same seed and production web assets. each cold sample force-stopped
and relaunched the provisioned disposable app. one warm capture exceeded
400 ms. the maxima below are rounded to one decimal place.

| input | worst warm ms | worst cold ms |
| --- | ---: | ---: |
| press | 76.1 | 54.7 |
| capture | 512.3 | 369.9 |
| facts | 326.5 | 390.4 |
| waiting | 53.0 | 80.2 |
| day | 384.8 | 248.3 |

the timing check exited 1. the driver removed its package, mappings and
isolated runtime. fixture cleanup passed and the detached checkout stayed in
macos virtualization custody. `nexus-work-margin-webview-da9cd754-hold-reset`
contains the reopened log (`1c1619820c6f`), receipt (`03306cf1a2ae`) and
trace (`5aa09eee8033`).

the paired `bc519c7ef` replay measured 19 warm inputs. its first capture
took 417.4 ms. the first three date arrivals took 384.5, 281.1 and 259 ms.
the fourth date case stopped the fixture when it observed no usable frame
in eight seconds. the original probe grouped missing trusted clicks and
missing results under one message. the diagnostic rerun records the click,
route, focus, matching record and viewport separately, and retains the rest
of the measurements if a date misses. it measured 40 inputs, including a
440.9 ms warm capture. a later warm date received a trusted click, changed
the route and focused the correct article. the loaded record sat below
the pane, with a top of 1,577 px and a pane bottom of 643 px after the
keyboard closed. a separate cold capture saw its trusted enter and matching
editor at the probe deadline without observing a usable animation frame.
the paired facts and record-move case passed in this lab. its habit replay
stopped at sign-in before reaching the habit. the two owned runtimes were
removed and the package absence checks and evidence hashes were reopened.
evidence is in `nexus-work-margin-webview-bc519c7ef-diagnostic`.

`5c0b3c712` removes the binding, existing link and target-end reads from
new todo link preparation. it still reads the canonical daily binding and
page state and appends after the page's observed tail. an in-memory store
port probe ran the real writing runtime and history through three ordered
captures, restoration of a tombstoned canonical page, exact-frame retry,
undo and redo, an empty day, and capture with a reusable share id. the web
and extension typechecks and touched lint passed. the firefox replay
recorded all 50 samples.

| input | worst warm ms | worst cold ms |
| --- | ---: | ---: |
| press | 58 | 290 |
| capture | 220 | 1005 |
| facts | 83 | 452 |
| waiting | 32 | 73 |
| day | 121 | 710 |

four of 25 cold samples exceeded 400 ms. two were captures, at 628 and
1,005 ms. the 710 ms date probe took 191 ms to dispatch, a further 415 ms
to the authored worker's reply, and 104 ms from reply to the usable frame.
the one-minute macbook load was 49.37 for that sample. the measured worker
interval includes queueing, execution and delivery. the same lab passed
standing capture, native date segments, facts, retention and record moves.
the habit and presentation fixtures stopped at setup or an initial record
placement. the lab removed its runtime and the detached checkout remained
with macos virtualization. the receipt, samples and custody logs were
reopened in `nexus-work-margin-firefox-final-ordinary`.

an additional command probe at `5c0b3c712` used a 1,572,544-character line.
its note initializer fit within 2 mib, and the complete batch exceeded it.
the runtime classified this as retryable, kept the write lease and stalled
the next capture. `bc519c7ef` refuses the unexposed batch during admission.
the same probe, with the react history hook and an in-memory store port,
reported one refusal, no pane defect, a released lease and a committed
next-up row for the following entry. ordinary exact-frame retry still
passed. the reopened logs are in `~/.local/state/nexus/work-margin-capture-capacity/`
on the development workstation. the exact firefox replay confirmed the
refusal and next commit. its separate timing case hit two matching setup
outlines at a past date before collecting samples. the timing retry scopes
that write to the exact historical article.

the timing-only retry at `bc519c7ef` completed all 50 firefox samples, with
11 above 400 ms. the one-minute macbook load ranged from 43.32 to 59.71.

| input | worst warm ms | worst cold ms |
| --- | ---: | ---: |
| press | 187 | 32 |
| capture | 444 | 606 |
| facts | 74 | 958 |
| waiting | 69 | 154 |
| day | 270 | 826 |

the worst capture finished its initial link reads by 81 ms and received
its commit acknowledgement at 225 ms. the trace saw a later snapshot at
351–516 ms and editable words at 606 ms. request payloads were omitted, so
the trace does not identify that snapshot's ref. three of four cold date
misses spent most of their time in the worker round trip. the driver removed
its owned runtime. the receipt, samples and custody hashes were reopened in
`nexus-work-margin-firefox-bc519c7ef-timing`. the macos virtualization
process still held the detached checkout.

a separate diagnostic instrumented the worker in a detached `bc519c7ef`
checkout and restored its exact bytes at teardown. the real authored api
seeded the same 14 todos and four habits. nine cold inputs completed.
captures took 726, 463 and 337 ms, facts took 220, 244 and 199 ms, and day
arrivals took 408, 94 and 561 ms. for the 561 ms arrival, the record query
waited 66 ms in the worker, ran for 29 ms, and its posted reply took
287 ms to reach browser-side execution. the usable frame followed 20 ms
later. another refresh finished inside the worker in 4 ms and waited
391 ms for browser-side delivery. its record was already drawn, so that
refresh was outside the input's critical path. the data narrow the delay
without separating browser main-thread work from process scheduling.
owned resources were removed and the detached checkout stayed in macos
virtualization custody. the reopened diagnostic and phase summary are in
`nexus-work-margin-firefox-bc519c7ef-worker-diagnostic-canonical`
(`4376a601c1c0`, `995432df0e01`).

a controlled firefox replay on `bc519c7ef` held the historical visit's
first agenda read until its day was focused and its record visible. the
first publication grew the work section from 68 to 932 px. the article
and record moved down by 864 px with focus retained and scroll top still
at 140 px. the baseline failed the visibility assertion. `a728f5c00` makes
the existing pane refresh anchor eligible for that first publication.
the raw red geometry and reopened log are in
`nexus-work-margin-first-agenda-firefox-bc519` (`c358ebfa322f`). the owned
runtime was removed and macos virtualization held the detached checkout.
the same fixture passed at `2a96b04ff`. scroll top moved from 140 to
1,004 px as work grew by 864 px. the article stayed focused at 100 px, and
the record stayed in its original position in the viewport. green evidence
is in `nexus-work-margin-first-agenda-firefox-2a96` (`80cd968da827`).

`2a96b04ff` resolves a visible daily page with one existing typed point
query. an empty or deleted day takes an extra read before its original
resolution. a port probe counted the live-day cadence changing from
`binding, states` to `daily`. it covered active and dormant canonical ids,
an empty day, repeat-id share, and refusal propagation. the reopened probe
is `~/.local/state/nexus/work-margin-capture-capacity/daily-resolution.log`
on the development workstation (`15a938682737`).

the paired galaxy s22+ at `2a96b04ff` produced all 50 samples with the
14-todo, four-habit seed and ordinary macbook slot. three captures exceeded
400 ms, at 465.1, 433.4 and 411.9 ms. every other input in the matrix met
the bound. an additional touch hold took 781.7 ms from contact to usable
facts, or 281.7 ms past the 500 ms hold threshold. the paired facts, record
relocation, dated habit week, habit history, past correction and stopped
habit suites both passed. the 19 evidence files were reopened in
`nexus-work-margin-webview-2a96b04ff` (receipt `270d3806c435`, timing
`8a5bb90d47d9`, journeys `04656005ff3d`, custody `b86cfa1f7882`). the APK
absence checks passed three times and the lab's containers, networks and
volumes were absent. macos virtualization held the clean detached checkout.

| input | worst warm ms | worst cold ms |
| --- | ---: | ---: |
| press | 59.0 | 58.3 |
| capture | 465.1 | 433.4 |
| facts | 267.1 | 385.3 |
| waiting | 67.4 | 66.9 |
| day | 269.7 | 236.1 |

the `2a96b04ff` firefox matrix with the same 14 todos and four habits
completed all 50 samples without page errors. two exceeded 400 ms. the
first warm capture opened its editor at 445 ms. its commit replied at 277 ms
and its agenda read at 280 ms. the later snapshot from 299 to 425 ms
preceded the usable frame by 20 ms. the passive trace omits refs. the slow
cold date arrived at 464 ms, including 366 ms for the record round trip;
the focus was in place at 105 ms. one-minute macbook load was 21.66–33.24.
the reopened evidence is in `nexus-work-margin-firefox-2a96-exact` (receipt
`979385032ce1`, samples `4f3120f50790`, custody `0e8d0cf9a9d2`). the
owned runtime was removed and macos virtualization held the clean checkout.

| input | worst warm ms | worst cold ms |
| --- | ---: | ---: |
| press | 93 | 14 |
| capture | 445 | 365 |
| facts | 75 | 212 |
| waiting | 50 | 24 |
| day | 183 | 464 |

the controlled firefox red at `2a96b04ff` intercepted the acknowledged
capture's new note only. the editor was unavailable while its two exact-ref
point snapshots were held and mounted after release. the fixture held no
pre-acknowledgement read. the runtime was removed and the clean checkout is
held by macos virtualization. the reopened red evidence is in
`nexus-work-margin-firefox-capture-snapshot-red-2a96` (`891c076e3eda`).
the same fixture at `eeff071b8` saw an acknowledged commit and an editable
row before any exact-ref point read was held. it intercepted no read before
the acknowledgement. the controlled case passed.

`2985bb5f8` takes the committed note state into the existing writing cache.
the authored port witness held the post-commit editor snapshot. before the
change the editor could open only after release. after the change it opened
while the snapshot was held. the same probe covered capacity, exact retry,
later acknowledgement, existing ids and remote deletion. `70d370940` guards
the existing eviction sweep against an older scan deleting a replacement
owner. the held-port witness showed three reads and different owners before
the guard, and two reads with one owner after it. all four logs were reopened
under `~/.local/state/nexus/work-margin-capture-cache/` on the workstation.

`eeff071b8` lets the undo interval expire while a caret holds a completed
row. the existing fold waits for retention to end. under reduced motion the
row then leaves immediately. its controlled-clock witness reproduced three
failures before the change and passed all six cases after it. paired webview
qualification includes the same retained-caret boundary.

firefox at `eeff071b8` completed 50 samples on the same 14-todo, four-habit
seed and macbook, with no page errors. only the first cold capture missed,
at 629 ms. its visible-day and append-tail reads returned at 77 and 144 ms,
command begin at 257 ms, the commit at 400 ms and the agenda at 493 ms.
the editor was usable at 629 ms. the passive trace showed no post-commit
document snapshot for that sample. one-minute host load was 18.89–28.38.
the timing case exited 1 and the controlled case exited 0. the owned runtime
was removed and macos virtualization held the clean checkout. the evidence
was reopened in `nexus-work-margin-firefox-eeff-exact` (receipt `9e24b696995b`,
timing `1c98493cfd1a`, control `6a43f0a4263e`, custody `67a1b7d11a5b`).

| input | worst warm ms | worst cold ms |
| --- | ---: | ---: |
| press | 31 | 19 |
| capture | 153 | 629 |
| facts | 71 | 202 |
| waiting | 46 | 26 |
| day | 145 | 307 |

## acceptance still open

- run the complete firefox and paired webview journeys against the final
  candidate. pass rule 9 on both platforms and the live shared-account journey
  with a conversational reopen. the rendered jarvis clients have matched a
  replay of the recorded nexus journal seed.
- the first 5,000-row firefox replay saw all 100 agenda rows and the correct
  4,900 backlog tally. its waiting list disappeared before the windowed
  assertion. the instrumented replay confirmed that the journal crashed
  before opening waiting. the empty inspection clear dispatched a
  transaction for every mounted editor and exhausted react's nested update
  limit. `da9cd7541` skips that empty transaction and still clears a previous
  inspection. the driver logs and cleanup outcomes for the red runs were
  reopened under `nexus-work-margin-scale-firefox`
  and `nexus-work-margin-scale-observed-retry`.
- the first ordinary-capacity handset timing run stopped in docker stores,
  before the driver. the work-margin terminal group subsequently closed
  during the handset retry, shared-slot firefox timing, standalone sparse
  diagnostic and jarvis emulator build. those interrupted runs produced no
  timing or diagnostic samples. the emulator stopped before apk assembly
  finished, and its detached checkout was removed. the interrupted handset and
  firefox runs left lab resources that were removed and checked by exact
  project label. their detached checkouts remained in custody. the reopened
  receipts are in
  `nexus-work-margin-webview-timing-live`,
  `nexus-work-margin-webview-timing-retry`,
  `nexus-work-margin-firefox-timing-shared` and
  `nexus-work-margin-sparse-standalone`, plus jarvis's
  `navigation-emulator/custody-followup.json`.
- the paired matrix measures facts from shift+f10. the separate touch sample
  met the budget measured from the 500 ms hold threshold. five warm and five
  cold touch samples from hold recognition remain open.
- the paired rehearsal at `99a45389c` built the apk and read the desktop-seeded
  14-todo, four-habit register on the handset. a row selector in the timing
  fixture stopped it before the first sample. the trace and receipt are in
  `nexus-work-margin-webview-99a45389`. the corrected `da9cd7541` replay
  initially hit an occupied port before its driver started. the retry
  measured a warm press at 35.8 ms and stopped while the fixture tried to
  reset through an offscreen record. the driver removed its package and
  mappings. the trace and receipt were reopened in
  `nexus-work-margin-webview-da9cd754-retry`. the full matrix above used an
  in-hold undo to reset and preserved separate logs for predriver admission.
- the first `5c0b3c712` paired run stopped at preflight because its launcher
  omitted the staged caddy path. the independent custody check removed the
  clean checkout and reopened the log and receipt. the corrected launcher
  waited for an ordinary slot under `nexus-work-margin-webview-5c0b3c712-caddy`.
  it was superseded before admission by the exact `bc519c7ef` paired replay.
  the independent check reopened its cancelled receipt and verified the
  superseded checkout was removed.
- finish the installed nexus phone checks in [daily work](release-daily-work.md)
  and the installed jarvis exact-link and conversational reopen journey.
  keep the installed identity and data throughout that check.
- qualify actual speech and the designer reviews of the three paper themes,
  including the layout past the record's windowing bound. the candidate
  preserves stable seek ranks by drawing each habit on its own row in a
  sparse record. a whole record renders a run-in.
  delete the temporary journeys after the final accepted replay and reopen
  the named evidence before closing this issue.
