# phone sheet admission can outlast 400 ms

`components/ui/ActionMenu.tsx` owns phone admission.

on the android 16 emulator at 412 css px (webview 133), a phone sheet can
mount while its body stays hidden beyond the reader's 400 ms limit. the
body cannot be used to choose a row during the wait. reproduce by opening
the reader pane's more-actions sheet on main or the contents sheet from
the running head.

real adb taps on main at `4cb1a7a97` and on `reader/running-head`
(pdf grid commit `1e1ded85d` with the running-head changes applied) gave
these measurements, in ms. main's cold sample is the first opening of its
more-actions sheet after opening the reader, and its warm samples reopen
that sheet in the same reader. receipt starts at the capture-phase click
listener. the renderer thread window includes the harness's lead and tail.

| sheet | sample | event to visible body | receipt to visible body | renderer thread |
| --- | --- | ---: | ---: | ---: |
| more actions on main | 1 cold | 983.2 | 896.8 | 264.1 |
| more actions on main | 2 warm | 234.1 | 224.9 | 135.7 |
| more actions on main | 3 warm | 419.8 | 406.8 | 186.6 |
| more actions on main | 4 warm | 385.6 | 366.5 | 147.3 |
| more actions on main | 5 warm | 497.7 | 487.7 | 131.7 |
| running-head contents | round 1 cold | 610.9 | 600.6 | 74.1 |
| running-head contents | round 1 warm | 222.3 | 213.8 | 81.4 |
| running-head contents | round 2 cold | 614.8 | 605.9 | 78.8 |
| running-head contents | round 2 warm | 206.4 | 196.7 | 80.3 |
| running-head contents | round 3 cold | 744.6 | 735.3 | 83.3 |
| running-head contents | round 3 warm | 230.1 | 221.8 | 83.6 |
| running-head contents | round 4 cold | 587.6 | 577.7 | 76.6 |
| running-head contents | round 4 warm | 198.0 | 188.6 | 74.2 |
| running-head contents | round 5 cold | 612.6 | 594.3 | 77.4 |
| running-head contents | round 5 warm | 226.0 | 215.2 | 82.9 |

only cold openings of running-head contents miss 400 ms. warm contents took
188.6–221.8 ms from receipt. main's more-actions sheet missed on its first
opening and on two reopens.

in the separate trace pass, both builds armed the 150 ms timer through
`initialFocus → settleMobile` and re-armed it through a `ResizeObserver`
callback. what resized is unidentified. the trace observed steady geometry
for the head, controls envelope, reader port and visual viewport, and a
steady port offset. the traces' body timestamps are later observations
from that pass. the table uses the timed admissions.

the raw stacks, viewport and load measurements are in
`~/.local/state/nexus-web/reader/running-head/red/part-one/main-tap-measurements.json`
and `~/.local/state/nexus-web/reader/running-head/green/followup/contents-door.jsonl`.
the [late keyboard resize](phone-action-sheet-dies-on-late-keyboard-resize.md)
issue tracks visibility after admission.

resolved when the body of a phone sheet is visible within 400 ms of the tap
on every sample.
