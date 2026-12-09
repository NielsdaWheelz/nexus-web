# warm editor receipts exceeded 400 ms

`green-10` on `5d9c43e70` used the authenticated, headed macbook lab with no injected writer stall or cpu throttle. after the committed undo in each warm replay, one body key received local acknowledgments at 611.2 and 687.2 ms. title keys took 603.2 and 589.9 ms. reorder took 614.0 and 462.2 ms. the corresponding cold receipts were 113.6, 68.0 and 76.4 ms. the warm runs retained the expected content and caret in the renderer. their filmstrips did not qualify presentation timing.

reproduce from the loaded body, title and reorder cases in `~/.local/state/dev-server/evidence/editor-input-20261209/green-10`. the driver opened and closed a second tab for readback between samples. `green-12` kept one foreground tab and queried through a distinct store port. all nine desktop observations for those three commands were below 400 ms. receipts took 25.5–51.0 ms and presentation bounds took 23.0–87.2 ms. the runs leave the earlier tab-switch timings unexplained.

`green-16` on `89ba54ccb` measured 642.3 ms after opening and closing a reader tab and 503.7 ms after an inert tab. the foreground controls returned in 44.5 and 41.5 ms. worker timestamps put the slow reader commit at 612.6 ms and its sqlite completion at 632.5 ms. the slow inert-tab commit reached the worker at 427.0 ms and completed at 491.5 ms. the artifact leaves most of both delays before the commit. playwright's focus emulation suppressed visibility events in these runs, leaving real tab lifecycle effects unqualified.

`warm-03` and `warm-04` reconnected to an ordinary headed chromium profile with real visibility enabled. both reached the authenticated editor and saved their primer. `warm-03` stalled on the locator's pre-input stability check. `warm-04` confirmed the next body was focused and editable while the document reported `hidden`, so it withheld the warm key. these are setup failures. the earlier over-budget receipts remain unexplained.

`warm-05` verified the owned chromium process and its normal window. macos declined activation. chromium gained document focus and then reported the page hidden. the fixture withheld the primer. the real lifecycle check needs an actually foreground browser session.

`warm-06` repeated the standard headed driver on `1067267e3`. all six inputs returned exact local receipts within 400 ms. foreground took 27.8 and 27.6 ms, reader tabs 41.7 and 42.0 ms, inert tabs 179.5 and 175.1 ms. the first foreground result presented within 25.6 ms. the run produced no qualified compositor bounds for the other samples and recorded no physical visibility transitions. the earlier slow receipts did not recur. the reopened manifest digest is `e5ef5539402473090df4afc508b6ba66b9d57445ccaa197dc4db80f6ae025ac2`.

close after an explained cause and qualified cold and warm replays on both supported clients, each within 400 ms from input to durable receipt and usable presentation. [editor acceptance](../editor-input.md#acceptance)
