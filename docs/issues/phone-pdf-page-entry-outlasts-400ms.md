# phone pdf page entry can outlast 400 ms

on the android 16 emulator at 412 css px with webview 133, entering a
page can leave the old label or unpainted paper on the reading line for
more than 400 ms. the user waits to read the requested page and confirm
where they landed.

owner unshown. main has no phone page entry to pair with. the label may
wait behind the keyboard closing, but the frames establish sequence only.

the four measurements distinguish the event's own timestamp, receipt in
the capture-phase key listener, the requested page's ink at the reading
line, and the correct page label. the old completion clock required the
label and the landing together. its ink probe detected ink in a canvas
without checking its intersection with the reading line. the retake records
landing, label and ink at the line separately from both event and receipt.
the files' renderer time spans the harness's lead and tail and is not the
interaction's cost. cdp counts the renderer main thread, excluding the
pdf.js worker.

## before sharing the 2 px tolerance

the table gives ms from the event and from receipt to the landed label,
followed by the old canvas probe in ms from the event. it includes every
measured miss on either label clock or on the old canvas clock.

| input and sample | event to landed label | receipt to landed label | canvas ink from event |
| --- | ---: | ---: | ---: |
| devtools warm 4 | 499.1 | 498.7 | 15.0 |
| adb enter warm 1 | 440.6 | 398.9 | 860.3 |
| adb enter warm 2 | 402.4 | 394.7 | 623.7 |
| adb enter warm 3 | 322.5 | 316.9 | 529.2 |
| adb enter warm 4 | 424.3 | 417.8 | 646.9 |
| adb enter warm 5 | 552.0 | 407.8 | 719.4 |
| real keypad, page 1 to 213 | 470.6 | 468.8 | 652.6 |
| devtools cold 1, complete pass | 165.9 | 164.2 | 993.0 |
| devtools cold 5, retry pass | 90.6 | 89.7 | 411.1 |

on warm devtools enter 4 the target canvas had ink at 15.0 ms. the probe
could count ink already available before the page reached the line. four
of five earlier warm adb enters missed from the event and two missed from
receipt. five cold adb enters never reached the listener. ink took more
than 400 ms in two of ten cold devtools samples across the two passes.

on the real keypad, enter arrived while the keyboard was up. the first
frame was 20.6 ms after receipt with the keyboard still up. the keyboard
reported closed 236.5 ms after the event. the next frame was at 255.8 ms
from receipt, at full height, and the label first read 213 at 468 ms from
receipt in the frame trace.

the original measurements are under
`~/.local/state/nexus-web/reader/running-head/green/followup/` in
`emulator-pdf-complete-timing.jsonl`, `emulator-pdf-retry-timing.jsonl`,
`emulator-timing.jsonl`, and `j11-emulator-ime-result.json`.

## after sharing the 2 px tolerance

the retake used five devtools cold/warm pairs and five real keypad entries
(three cold, two warm). cold starts at page 1. warm follows entry to
212 and the zoom-in, zoom-out, zoom-in and fit sequence. the times are
in ms. the label columns require the requested page at the reading line
and its label correct. the ink columns sample a visible text strip of the
requested page while its top is within the landing tolerance of the line.

| input and sample | label from event | label from receipt | ink at line from event | ink at line from receipt |
| --- | ---: | ---: | ---: | ---: |
| devtools cold 1 | 101.9 | 99.3 | 389.7 | 387.1 |
| devtools warm 1 | 169.1 | 168.3 | 67.9 | 67.1 |
| devtools cold 2 | 77.7 | 76.5 | 375.7 | 374.5 |
| devtools warm 2 | 127.2 | 126.4 | 55.2 | 54.4 |
| devtools cold 3 | 90.5 | 89.5 | 140.3 | 139.3 |
| devtools warm 3 | 168.9 | 167.7 | 98.9 | 97.7 |
| devtools cold 4 | 116.4 | 115.3 | 344.6 | 343.5 |
| devtools warm 4 | 352.5 | 351.8 | 106.3 | 105.6 |
| devtools cold 5 | 98.8 | 97.8 | 396.8 | 395.8 |
| devtools warm 5 | 408.4 | 407.9 | 45.6 | 45.1 |
| keypad cold 1 | 447.3 | 445.9 | 602.1 | 600.7 |
| keypad cold 2 | 523.9 | 519.0 | 563.9 | 559.0 |
| keypad cold 3 | 464.1 | 463.1 | 564.6 | 563.6 |
| keypad warm 4 | 175.1 | 173.4 | 41.1 | 39.4 |
| keypad warm 5 | 77.4 | 76.0 | 46.5 | 45.1 |

from the event, 4 of 15 missed the label limit and 3 of 15 missed
the ink limit. the raw frame, keyboard, load and thread-window measurements
are in `~/.local/state/nexus-web/reader/running-head/green/review-final/emulator-entry-timeline.jsonl`.

resolved when every emulator devtools and keypad sample, cold and warm,
shows the requested page inked at the line and its label correct within
400 ms of the event.
