# writing actions can exceed 400 ms

reproduced on macbook at `567b520a5` on a provisioned synthetic account. the
timing leaf has 60 authored rows in 20 three-deep open branches. the action
clock starts at the trusted primary press and stops on the first frame with
the usable result.

the paired android api 35 webview captured 22 actions. eight exceeded 400 ms.
the worst cold fold took 939.3 ms, including 630.7 ms after click. the worst
cold leaf open took 677.7 ms, including 657.5 ms after click. dates peaked at
116.5 ms. a browser run with concurrent labs captured 40 chromium click-to-result
samples up to 319.6 ms and 12 firefox samples up to 1,750 ms. the firefox run
then reloaded before a setup fold write was acknowledged.

macbook evidence is under `~/.local/state/dev-server/evidence/nexus-leaf-20261208/`.
see `android-replay-diagnostic-567b520a5/observations/leaf-timing-android-replay.json`
and `timing-web-admitted/evidence-final.sha256`. the temporary
`leaf-timing.spec.ts` runs through `./scripts/lab` on the same fixture.

in `profile-v2`, firefox received the explicit fold window at 89–198 ms and
painted the usable child at 442–1,113 ms. 13–21 snapshot reads and 14–21 replica
reads were posted before the child appeared. the controller now picks an
explicit request from the ready windows when its existing admission chain next
advances. one active admission can finish first. closing a branch and retiring
an embed keep their place on that chain. the [admission model](../models/OutlineAdmission.tla)
checked 23,987 distinct states. ignoring priority or accepting a retired result
each produced a counterexample. the new timing gate is pending.

the paired transport trace in
`android-profile-wire-567b520a5/observations/leaf-native-windows-profile.json`
also showed a 29.7 ms explicit fold read and a 2,592.8 ms post-click
result. the request reached the bridge 372 ms after click. native passive
outline subscriptions now enter the store queue one at a time. explicit
reads still wait for work already in that queue, including writes and the
active passive read. passive branches can take longer to fill during direct
work. the read dispatch model checked 131,413 states. allowing multiple
passive reads into the store queue or allowing a cancelled read to publish
produced counterexamples.

the root window read took 247.9 ms cold and 277.9 ms warm, before snapshot
admission and paint. page and note now start with the existing one-row
window used by the journal. viewport reads fill the remaining space.

on `d94a8a065`, firefox's profiled cold folds took 151–226 ms. the strict replay
still measured a 2,326 ms cold fold and a 529 ms cold door. passive sibling
windows now share snapshot admission when they have the same revision and
need at most two new documents together. individual window queries keep
their existing transport. tlc checked 190,493 distinct states in the extended
admission model. mixed-revision groups and stale publication each produced a
counterexample.

the paired replay of `d94a8a065` completed all 40 eligible samples, with 14
over 400 ms. maxima were 612.6 ms for a leaf, 2,359.4 ms for a fold,
2,071.8 ms for a door and 158.6 ms for dates. the slowest fold spent 2,283.7 ms
after the trusted click. `android-root-reveal-d94a8a065/timing-phase.sha256`
verifies the source, fixture cleanup and raw samples.

firefox's `3f87615e3` profile posted four or five snapshot reads before each
cold fold became usable. the three folds took 220, 181 and 437 ms. that profile
exercised leaf and fold paths. the separate strict replay completed all 40
samples in each browser. chromium's worst was 284.1 ms. firefox missed eight
samples, including five doors. its slowest door took 920 ms, 850 ms after
click. `batch-v1-web/evidence-final.sha256` verifies both reports and the
rehearsal receipt.

on `84ada9343` the paired webview completed 40 eligible samples with no
setup failures. 27 missed. the maxima were 1,590.9 ms for leaf open,
2,393.1 ms for direct fold, 2,094.2 ms for door and 351.3 ms for dates.
the macbook's one-minute load average at start was 49.2 across 18 logical
cpus. `android-merged-84ada9343/timing-phase.sha256` verifies the raw samples,
host observation and successful phase teardown.

in the same build's warm fold trace, cached documents issued individual state
reads from 63.2 to 590.7 ms after click. the explicit child read started at
663.0 ms and took 12.2 ms. the writing runtime now combines synchronous refreshes
into exact selections of up to 32 refs. a single ref still needs one state
read. each document checks its current subscription and read attempt before
applying its state. a failed group reads each still-current ref separately so
one failed document cannot suppress the others. direct work already queued can
run between selections.

the firefox door profile recorded a cold 1,999 ms result with 38 outline
requests and 35 state reads before the usable row. the browser adapter now
uses the same single passive-read admission as the webview. cancelled and
superseded subscriptions withdraw before sending. the exact profile is in
`door-profile-v2-web/leaf-door-profile-firefox.json`.

on `aac8879b2` chromium passed all 40 samples, with a worst of 86.2 ms.
firefox completed 40 eligible samples. three cold actions missed the gate.
leaf open took 402 ms, fold took 497 ms and door took 741 ms. the slow door
took 610 ms after click. the paired webview completed 40 eligible samples
with no setup failures. the 12 misses included two leaves, eight folds and
two doors. maxima were 544.7 ms for leaf open, 1,379.6 ms for fold,
755.6 ms for door and 101.9 ms
for dates. seven of the eight fold misses already exceeded 400 ms after click.
the paired host started at one-minute load 36.35 on 18 logical cpus.
`final-aac-v3-2-web/firefox-timing.sha256` and
`android-merged-aac8879b-retry/timing-phase.sha256` verify those runs.

the paired transport replay of that same build put the cold fold's first
child-window request 307.9 ms after click, 240.6 ms after the fold expanded.
earlier replica, snapshot, pending sync, outline and device work occupy
218.1 ms of measured bridge activity in that interval. the actual window
returned in 12.2 ms. the target snapshot took 5.7 ms once sent. both profiled
doors needed no destination point read and became usable within 186 ms after
click. the bridge spans combine service and delivery time and do not establish
which operations held a queue. see `android-merged-aac-transport/transport-critical-path.log`.

on `b392f14c6` the paired webview completed another 40 eligible samples with no
setup failures. the eight misses included three leaf opens, four folds and
one warm door. maxima were 1,355.3 ms for a leaf, 485.1 ms for a fold,
969.5 ms for a door and 143.6 ms for dates. the timing started at one-minute load 34.69 on 18
logical cpus. `android-merged-b392-focused/timing-phase.sha256` verifies that
run. the separate ten-door firefox profile on the same build measured
80–145 ms. see `owners-door-profile-1-web/evidence-final.sha256`.

the strict browser replay on `eeae85eb1` used the same runtime. chromium
and firefox each passed all 40 samples, with maxima of 60.6 ms and 352 ms.
see `final-b392-1-web/evidence-final.sha256`.

the separate paired cold-leaf replay on `b392f14c6` measured 190.8 and
368.0 ms in its two uninstrumented controls, and 170.7 and 308.1 ms in
its two traced samples. the host started at one-minute load 15.75. the
1,355.3 ms strict tail remains unexplained. see `android-merged-b392-leaf-probe`.

resolve when five cold and five warm runs of leaf open, fold, door and dates
each take at most 400 ms on chromium, firefox and the paired webview.
the owner authorized focused `outline_windows` batching on 2026-12-09 if
profiling identifies window reads as the bottleneck. measure resource lookup,
window reads, snapshot admission and paint before choosing the repair.
