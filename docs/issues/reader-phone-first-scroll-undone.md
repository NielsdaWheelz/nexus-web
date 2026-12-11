# the phone reader sometimes undoes the first scroll after load

status: open; mechanism measured and trigger named 2026-12-11 · origin: 2026-10-19 resource references re-slice harness (O1) · area: reader web ui / reading position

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

fix: two changes at two layers. the reload that changes nothing, which raises the
layout change, has [its own record](reader-reloads-unchanged-after-first-sync.md).
the re-application of a place the port has left is [the position](../reader-position.md)'s
pr 2, under rule 11, proved by journeys 4 and 9. the first guess above, a late restore
after the first user scroll, did not hold in the measured runs: every undo was a
layout change.

## the measurement, 2026-12-11

base `6ce325a19`, the text port's movers instrumented; android 16 emulator and
desk chromium 156 at 390 px, cpu throttle set to four (measured 4.2 on the emulator,
3.8 on the desk) unless named. evidence:
`~/.local/state/nexus-web/reader/position-0-measure/` (`sha256sums` at its root), run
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

**the seven undos.** a run counts as moved when a touch inside the port was followed
by a scroll that is not the restore's own write. by that rule:

| device | set | runs | moved | undone | take-back |
| --- | --- | --- | --- | --- | --- |
| emulator | Jp (swipe timed to the restore) | 20 | 4 | 2 | Jp-14 −130 px, Jp-19 −225 px |
| emulator | Jcontrolp (the same, no sections) | 20 | 3 | 1 | Jcontrolp-19 −196 px |
| emulator | S (never-opened copy) | 10 | 10 | 2 | S-01 −298 px, S-03 −194 px |
| emulator | Sp (never-opened, timed) | 10 | 5 | 1 | Sp-09 −94 px |
| emulator | J, Jcontrol (swipe after landing) | 40 | 40 | 0 | — |
| desk | Jp | 20 | 17 | 1 | Jp-09 −148 px |
| desk | Jcontrolp | 20 | 17 | 0 | — |
| desk | Sp | 10 | 6 | 0 | — |

the analysis's own flag counted 18 in each desk set: it included the three runs in each
whose only movement was the restore's write (Jp-05, 10, 15; Jcontrolp-05, 10, 15, all
touches off the port) and missed desk Jp-09 and Jcontrolp-00. on the page's clock every
fling that moved the text reached the port after the restore had landed, desk Jp-09
included (touch 4138 ms, `restored` 3709 ms; it was sent 213 ms before `restored` by the
host's clock). all seven undos happened while reading.

**the trigger seen.** each undo follows a resize callback naming port, column and
lead together: a new `ResizeObserver` (`TextSurface.tsx:235-238`) whose first
callback raises the invalidation. it is new because the text surface's effect re-ran
and rebuilt it; its dependencies (`:249`) include `units` and `embeds`. a refresh of
the same publication spreads new `units` into the document (`runtime.ts:335`), and
the embed effect then sets a new `embeds` slot array (`TextSurface.tsx:300/303`,
local state, not the publication's `doc.embeds`). desk Jp-09 names the dependencies:
`surface-effect changed ['units']` at +1858 ms, then `['embeds']` at +2294 ms, both
from the port's registration. the emulator ran without that event; there a late three-target resize follows `restored`
in Jp 17 of 20, Jcontrolp 13 of 20, S 10 of 10, Sp 8 of 10 and C 10 of 10 runs, and
the emulator's api log ties it to a second `GET /media/{id}/reader`: 95 runs with both,
31 with neither, 2 with the request and no late resize, the request 340 to 3530 ms
before the resize. on desk the late pair came in 1 of 20 Jp runs and 0 elsewhere.
the injection round below names what starts it.

the desk also rebuilds the surface on every open from `embeds` alone, with no
refresh: 59 of 59 traced desk opens show `['mount']` at about +15 ms and `['embeds']`
at +191 to +967 ms after the port, all before `restored`, so harmlessly inside
positioning. its timing on the emulator is unknown.

**seen, and not an undo.**
- thirty emulator swipes reached the port after the restore's write and before it
  landed, while the text was not yet tall, and moved nothing: Jp 14 of 20 (01, 02, 05,
  06, 07, 08, 09, 11, 12, 13, 15, 16, 17, 18) and Jcontrolp 16 of 20 (01, 02, 05 to 18).
  `runtime.input` fired before `restored` in each. the base landed the restore and
  showed no return control; thirteen saved a place six characters off (Jcontrolp-02,
  05, 07, 08, 10, 13, 14, 15, 17; Jp-06, 12, 13, 18), the other seventeen saved
  nothing. there was no paint mark: that these began before the text was painted is
  inferred from it not yet being tall. rule 4 now says such a gesture is not input.
- a gesture that begins before the port exists never reaches `runtime.input`
  (listeners on the port only); the restore lands after it at the saved place and
  nothing had scrolled. emulator Jp 2, Jcontrolp 1, Sp 3; desk, by where the touches
  landed, Jp 3, Jcontrolp 3, Sp 4. rule 4 now says such a gesture is not input.
- the base puts back a focus scroll made after landing and before the first input:
  [its own record](reader-focus-scroll-put-back-after-landing.md).

## injection round, 2026-12-11

base `6ce325a19`, cpu throttle set to four and measured 3.32 on the emulator and 3.68
on the desk. evidence: `~/.local/state/nexus-web/reader/position-0-inject/`
(`a/analysis/tables.md`, `a/runs/`, `sha256sums` at its root).

**the trigger.** a reload that changes nothing. in 9 of 10 emulator opens the reload
came from `MediaPaneBody.tsx:476`, its changed branch, on `evidenceRevision` going from
0 to 1; the tenth saw no change in 7 s. old and new units were eight each, a new array,
none kept by reference, none differing; nothing else in the document changed. the
surface effect re-ran on `units`, then `embeds`, and the layout frame followed 2.2 to
3.1 s after the restore landed. [its record](reader-reloads-unchanged-after-first-sync.md)
has the rest.

**not re-applying stops every undo.** injection A: when a layout invalidation is
pending and the port has scrolled since the held placement was measured, measure and
do not re-apply.

| case | base taken back | A taken back |
| --- | --- | --- |
| emulator, forced during the fling | 17 of 20 moved runs, median 2,535 px (703 to 7,467) | 0 of 20 |
| desk, forced at the last touch (`desk Fe`) | 10 of 10, median 1,889 px | 0 of 10 |
| emulator, natural | 8 of 50 moved runs (30 to 548 px) | 0 of 50 |

the forced reload is the document refreshed with the same content in new arrays,
through the real path. the three emulator base runs not taken back had no held
placement at the frame. on the desk, armed at the first touch, the forcing mostly
missed the coast (base 1 of 10 taken back); that set, `desk F`, is kept and not counted. in the natural runs a held placement met
an unmeasured scroll in 8 base frames, all undone, and in 4 A frames, none moved back.

**what not re-applying costs.** a type step about 150 ms after the last touch, ten
emulator runs a build: both builds push the reading-line paragraph 9,915 to 10,597 px
down at the first painted frame. the base re-applies 2 to 12 times and the paragraph
ends 2 to 41 px from where it stood at the step; the fling ends there, where ten
undisturbed flings travelled a further 954 to 7,186 px. A never re-applies and the
paragraph ends 2,590 to 10,355 px below the line. no scroll anchoring compensated.

**the original symptom was not reproduced.** ten base runs of the record's steps
(never-opened copy, a swipe right after load, the pane menu tapped) neither returned to
0 nor undid; whether the menu was open was not verified. one natural base run, S2-64,
went from 560 to 12 px: a measure at 12.6 px after the last touchmove, then the
rebuild's resize re-applied it; the menu tap came 1.2 s later. so this route can return
a never-opened copy to near the top.

resolved when [journey 4](../reader-position.md#proof-and-delivery) and journey 9's
fling case are green: no layout change after the first input moves the port to a place
it has since left, and after each forced change the paragraph on the reading line is
the one at the fling's last frame. and, since the original symptom came with the pane
menu open, the refs journey's first scroll holds in a 20-run repeat at phone width with
the menu open.
