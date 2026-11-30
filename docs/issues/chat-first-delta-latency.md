# first text from a queued chat exceeds 400 ms

in three signed librarian sends using the local provider fixture, the submitted question painted in 88–132 ms. the first assistant text painted after 2.19–2.58 s. in the instrumented run, the worker started 707 ms after durable creation. the provider-call ledger opened at 803 ms and closed at 2,123 ms. the first text event was written at 2,127 ms. the browser painted it 9 ms after receiving it. the planned stream cut followed that first event.

reproduce by submitting from the librarian to the ready openai fixture on a release-shaped local stack. time the click, question paint and assistant paint. compare the run, generation and first committed event timestamps. these samples cover the synthetic provider.

resolve when the first text of an already-ready, quick provider reaches the active reader within 400 ms of submission under representative load. measure admission, worker dispatch, provider time and event delivery separately.
