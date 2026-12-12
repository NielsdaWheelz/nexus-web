# a reader geometry write restyles the whole text

on a header retreat, the viewport writes custom properties inline on the document root, the pane body, and the reader scrollport. a status strip geometry change writes feedback properties on the port. these writes restyle the text subtree. the zero flex basis ends the viewport loop and leaves this per-write work in place.

on the android 16 emulator’s webview 133, one header retreat restyled 4,987 elements from `html`, 4,916 from the pane body, and 4,898 from the port. all three counts matched on main and on the prototype with the zero basis and eight non-inheriting registrations. the evidence is in `~/.local/state/nexus-web/reader/viewport-loop/red/round-2/retreat-main.summary.json` and `green/round-2/retreat-fixed.summary.json` under the same state root.

an isolated `--reader-occlusion-top` write from 60 to 1 px invalidated only the port and restyled 4,898 elements on both builds. it took 509 ms on main and 530 ms with the registrations. the text’s computed value stayed at 0 px with registration, yet the text was restyled. the prototype’s write log and trace are `green/round-2/isolate-occlusion-fixed.json` and `green/round-2/isolate-occlusion-fixed.trace.json` under the same state root. the registrations were removed.

five interleaved pairs on android 16 webview 133 repeated the isolated 60→1 px write. both builds restyled 4,898 elements. on `fb49e4117` the write resolved 53,880 pseudo styles and took 405 ms (402–522) of recalc thread time. the sorted gate resolved 2 and took 146 ms (144–151). the raw `paired-*-port.trace.json` traces and pair summary are in `~/.local/state/nexus-web/reader/highlight-cost/green/round-9/`.

resolved when the same single geometry change over the short article and the megabyte fixture restyles a number of elements independent of the amount of text.
