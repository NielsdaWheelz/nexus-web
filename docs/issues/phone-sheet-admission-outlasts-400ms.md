# phone sheet admission can outlast 400 ms

`components/ui/ActionMenu.tsx` owns phone admission.

on android 16 at 412 css px with webview 133, a phone sheet can mount with
its body unusable for more than 400 ms. reproduce by opening the reader
pane's more-actions sheet on main or the contents sheet from the running head.

real adb taps measured time to visible body in ms on main and on the
restored running head. cold starts on first open after opening the reader.
warm reopens in the same reader. receipt starts at the capture-phase click.

| sheet | event | receipt | samples past 400 ms |
| --- | ---: | ---: | ---: |
| main more actions, cold | 983.2 | 896.8 | 1 of 1 |
| main more actions, warm | 234.1–497.7 | 224.9–487.7 | 2 of 4 |
| contents, cold | 587.6–744.6 | 577.7–735.3 | 5 of 5 |
| contents, warm | 198.0–230.1 | 188.6–221.8 | 0 of 5 |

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
