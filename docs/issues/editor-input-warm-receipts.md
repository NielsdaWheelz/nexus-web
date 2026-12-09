# warm editor receipts exceeded 400 ms

`green-10` on `5d9c43e70` used the authenticated, headed macbook lab with no injected writer stall or cpu throttle. after the committed undo in each warm replay, one body key received local acknowledgments at 611.2 and 687.2 ms. title keys took 603.2 and 589.9 ms. reorder took 614.0 and 462.2 ms. the corresponding cold receipts were 113.6, 68.0 and 76.4 ms. the warm runs retained the expected content and caret in the renderer. their filmstrips did not qualify presentation timing.

reproduce from the loaded body, title and reorder cases in `~/.local/state/dev-server/evidence/editor-input-20261209/green-10`. the driver opened and closed a second tab for readback between samples. `green-12` kept one foreground tab and queried through a distinct store port. all nine desktop observations for those three commands were below 400 ms. receipts took 25.5–51.0 ms and presentation bounds took 23.0–87.2 ms. the runs leave the earlier tab-switch timings unexplained.

close after an explained cause and qualified cold and warm replays on both supported clients, each within 400 ms from input to durable receipt and usable presentation. [editor acceptance](../editor-input.md#acceptance)
