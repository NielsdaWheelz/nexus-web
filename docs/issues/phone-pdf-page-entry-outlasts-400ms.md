# phone pdf page entry can outlast 400 ms

on android 16 at 412 css px with webview 133, entering a page can leave
the old label or unpainted paper at the reading line for more than 400 ms.
owner unshown. main has no phone page entry to pair with. keyboard closure
may delay the label, but the frames establish sequence only.

five cold/warm devtools pairs and five real keypad entries measured the
landing (`position`), correct label and ink at the line in ms from the
event. cold starts on page 1. warm follows entry to 212 and several zoom
changes ending in fit. receipt trailed the event by 0.5–4.9 ms in every sample.

| input and sample | landing | label | ink at line |
| --- | ---: | ---: | ---: |
| devtools cold 1 | 75.3 | 101.9 | 389.7 |
| devtools warm 1 | 67.9 | 169.1 | 67.9 |
| devtools cold 2 | 60.8 | 77.7 | 375.7 |
| devtools warm 2 | 55.2 | 127.2 | 55.2 |
| devtools cold 3 | 66.8 | 90.5 | 140.3 |
| devtools warm 3 | 98.9 | 168.9 | 98.9 |
| devtools cold 4 | 71.2 | 116.4 | 344.6 |
| devtools warm 4 | 106.3 | 352.5 | 106.3 |
| devtools cold 5 | 66.3 | 98.8 | 396.8 |
| devtools warm 5 | 45.6 | 408.4 | 45.6 |
| keypad cold 1 | 234.3 | 447.3 | 602.1 |
| keypad cold 2 | 352.2 | 523.9 | 563.9 |
| keypad cold 3 | 245.9 | 464.1 | 564.6 |
| keypad warm 4 | 41.1 | 175.1 | 41.1 |
| keypad warm 5 | 46.5 | 77.4 | 46.5 |

the label missed in four samples and ink in three. warm devtools 4 and 5
had ink at landing. warm 5 then had one 363 ms gap without an observed
frame before the label changed. the cold keypad entries landed at 234–352
ms and labelled at 447–524 ms. the label waits after the landing. the warm
samples narrow that wait to the label's path or a stalled frame.

raw frames, keyboard and load are in
`~/.local/state/nexus-web/reader/running-head/green/review-final/emulator-entry-timeline.jsonl`.
earlier label misses were 499.1 ms in `emulator-pdf-complete-timing.jsonl` and 470.6 ms in `emulator-pdf-retry-timing.jsonl`, under `~/.local/state/nexus-web/reader/running-head/green/followup/`.

resolved when every emulator devtools and keypad sample, cold and warm,
shows the requested page inked at the line and its label correct within
400 ms of the event.
