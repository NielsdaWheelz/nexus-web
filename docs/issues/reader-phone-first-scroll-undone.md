# the phone reader sometimes undoes the first scroll after load

status: open; mechanism measured 2026-12-11, what raises the layout change not yet named · origin: 2026-10-19 resource references re-slice harness (O1) · area: reader web ui / reading position

at phone width, a reader pane scrolled right after its document loads sometimes
returns to `scrollTop` 0 while the pane menu is open: the refs harness journey
`act/N2.mobile-pane-menu-holds-the-chrome` saw it in 1 of 4 full baselines, 1 of 10
in a repeat hunt and once more in a later full run (evidence:
`nexus-web-campaign-artifacts/2026-10-18/refs/harness/state/superseded/baseline-b2-evidence`,
`flake-3-evidence`). the journey now scrolls a second time and says so; the chrome-hold
assertion is unchanged. afaict a late reading-position restore lands after the
reader's first user scroll.

impact: a reader who scrolls quickly after opening on a phone can be thrown back to
the top once.

fix: [the position](../reader-position.md)'s pr 2, under rules 4 and 11 as the
measurement amended them. the first guess above, a late restore after the first
user scroll, did not hold in the measured runs: every undo was a layout change.

## the measurement, 2026-12-11

base `6ce325a19`, instrumented on every mover of the port; android 16 emulator and
desk chromium 156 at 390 px, four times cpu throttle unless named. evidence:
`~/.local/state/nexus-web/reader/position-0-measure/` (`sha256sums` beside it), run
files in `a/runs/` (emulator lab, and desk C, O and deep) and `b/runs/` (desk).

**mechanism.** a frame that finds both a pending layout invalidation and a scroll
it has not yet measured takes the layout branch, re-applies the held placement and
drops the scroll. `scrollport.ts:177-184` captures the last measured placement when
the invalidation is raised, and once a layout is pending a later invalidation does
not refresh it (`:181`). the layout branch (`:164-170`) sends that placement to
`runtime.reflow`; the frame's own scroll observation (`:169`) runs only when no
placement is held. the scroll is unmeasured because `runtime.input`, the only thing
that retires the placement for user movement, fires on touchmove, wheel and keys
(`scrollport.ts:196-252`), never on momentum after touchend or on a scroll the
throttled main thread delivers late. the placement put back is one frame old, not
"from before momentum": each take-back is one frame's coalesced scroll. in all seven
undos a scroll event lands within 0-5 ms of the reflow; no reflow after the first
input with a scroll in its frame failed to undo, and no re-application undid without
one.

**the seven undos,** per set: runs, runs where the gesture moved the text, undone.

| device | set | runs | moved | undone | take-back |
| --- | --- | --- | --- | --- | --- |
| emulator | Jp (swipe timed to the restore) | 20 | 4 | 2 | Jp-14 −130 px, Jp-19 −225 px |
| emulator | Jcontrolp (the same, no sections) | 20 | 3 | 1 | Jcontrolp-19 −196 px |
| emulator | S (never-opened copy) | 10 | 10 | 2 | S-01 −298 px, S-03 −194 px |
| emulator | Sp (never-opened, timed) | 10 | 5 | 1 | Sp-09 −94 px |
| emulator | J, Jcontrol (swipe after landing) | 40 | 40 | 0 | — |
| desk | Jp | 20 | 18 | 1 | Jp-09 −148 px |
| desk | Jcontrolp | 20 | 18 | 0 | — |
| desk | Sp | 10 | 6 | 0 | — |

desk Jp-09 is counted by hand: its scroll reached the port 900 ms after touchend,
behind the surface rebuild, so the analysis filed it as momentum with no movement.
six of the seven gestures were sent after the restore had landed (+75 to +1687 ms
after `restored`), so they were reading; only desk Jp-09 (−213 ms) came as the
restore ran.

**the trigger seen.** each undo follows a resize callback naming port, column and
lead together: a new `ResizeObserver` (`TextSurface.tsx:235-238`) whose first
callback raises the invalidation. it is new because the text surface's effect re-ran
and rebuilt it; its dependencies (`:249`) include `units` and `embeds`. a refresh of
the same publication spreads new `units` into the document (`runtime.ts:335`), and
the embed effect then sets a new `embeds` slot array (`TextSurface.tsx:300/303`,
local state, not the publication's `doc.embeds`). desk Jp-09 names the dependencies:
`surface-effect changed ['units']` at +1858 ms, then `['embeds']` at +2294 ms. the
emulator ran without that event; there a late three-target resize follows `restored`
in Jp 17 of 20, Jcontrolp 13 of 20, S 10 of 10, Sp 8 of 10 and C 10 of 10 runs, and
the emulator's api log ties it to a second `GET /media/{id}/reader`: 95 runs with both,
31 with neither, 2 with the request and no late resize, the request 340 to 3530 ms
before the resize. on desk the late pair came in 1 of 20 Jp runs and 0 elsewhere.
what starts that re-read (a caller of `runtime.reload`, perhaps
`MediaPaneBody.tsx:443-477`) is NOT yet named, nor whether the refreshed units differ.
`runtime.ts:332-341` carries refreshed units on purpose, so keeping the old array
by identity could drop real changes.

the desk also rebuilds the surface on every open from `embeds` alone, with no
refresh: 59 of 59 traced desk opens show `['mount']` at about +15 ms and `['embeds']`
at +191 to +967 ms after the port, all before `restored`, so harmlessly inside
positioning. its timing on the emulator is unknown.

**inferred, not run.** that a never-opened copy returns to `scrollTop` 0 by this
route: the never-opened runs S-01, S-03 and Sp-09 went back to 93, 359 and 483 px,
not 0. landing at 0 needs a placement measured at 0 after the last touchmove, such
as the rebuild's own measure (`TextSurface.tsx:239`). and that the original symptom,
seen with the pane menu open, shares this trigger: the menu may raise a layout change
of its own (the viewport inset, the feedback strip at `scrollport.ts:178/189`). the
refs journey itself was not run.

**seen, and not an undo.**
- a swipe made as the restore's long task runs, before the text is tall enough to
  scroll, moves nothing: emulator Jp 14 of 20, Jcontrolp 16 of 20. the touches
  arrive in a burst after the task. it is not a failure of journey 4.
- a gesture that begins before the port exists never reaches `runtime.input`
  (listeners on the port only); the restore lands after it at the saved place and
  nothing had scrolled. emulator Jp 2, Jcontrolp 1, Sp 3; desk, by where the touches
  landed, Jp 3, Jcontrolp 3, Sp 4. rule 4 now says such a gesture is not input.
- the base undoes a focus scroll made after landing and before the first input:
  desk O, tab to a link moved the port, and a layout re-application took it back
  22 ms later unthrottled and 83 ms later at 4x (one run per lab, 2 of 2).
  `navigator.ts:218` keeps the restore target after it lands, with no time limit,
  and `:269` re-applies it. now against rule 11.
- the base saves a scroll made as the restore runs: desk Jp 17 of 20 and Jcontrolp
  17 of 20, against rule 8. the three in each set that did not were overwritten by
  the restore. the emulator J sets are not evidence of this: their gestures came
  after landing.
- 13 emulator runs whose gesture was lost still saved a place six characters from
  the saved one; those touches most likely arrived after the restore settled, while
  reading. an observation, not a breach.

## injection round

pending: a separate injection round will add its result here.

resolved when [journey 4](../reader-position.md#proof-and-delivery) passes on the
throttled handset, both halves, twenty runs each, with the layout change forced while
the fling coasts: after landing the fling stands two seconds and is saved; as the
restore runs it stands, nothing is saved, and the return control leads to the saved
place. no layout re-application follows the first input. and, since the original
symptom came with the pane menu open, the refs journey's first scroll holds in a
20-run repeat at phone width.
