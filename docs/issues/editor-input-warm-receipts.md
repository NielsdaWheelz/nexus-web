# warm editor receipts exceeded 400 ms

`green-10` on `5d9c43e70` used the authenticated, headed macbook lab with no injected writer stall or cpu throttle. after the committed undo in each warm replay, one body key received local acknowledgments at 611.2 and 687.2 ms. title keys took 603.2 and 589.9 ms. reorder took 614.0 and 462.2 ms. the corresponding cold receipts were 113.6, 68.0 and 76.4 ms. the warm runs retained the expected content and caret in the renderer. their filmstrips did not qualify presentation timing.

reproduce from the loaded body, title and reorder cases in `~/.local/state/dev-server/evidence/editor-input-20261209/green-10`. the desktop driver opens and closes a second tab for readback between samples. inspect main-thread delivery, the command lease and worker request/reply intervals, alongside host load and compositor capture. preserve the original timings when re-running with background readback.

close after an explained cause and qualified cold and warm replays on both supported clients, each within 400 ms from input to durable receipt and usable presentation. [editor acceptance](../editor-input.md#acceptance)
