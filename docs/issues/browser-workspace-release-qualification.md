# browser workspace release qualification

release gate for [workspace entry and edit durability](../browser-workspace.md). production remains on its existing release.

## observed

- production refused the owner's ordinary iphone safari and firefox tabs. controlled mac webkit reproduced the manifest defect. usb inspection identifies the connected iphone as ios 18.7.12. the owner chose usb only, so the loopback disposable candidate has no physical-phone route.
- on macbook, the packaged document and initial resource closure fell from 959,276 gzip bytes at `ecb19f703` to 327,627 at `4d1a681ce`. the latter exceeded 128 kib before pane data. real chromium and mac webkit library observations took 616 ms and 621 ms on an unshaped lab network. reported browser timing byte totals were incomplete.
- on `4d1a681ce`, the mac run passed the two account-entry cases, hosted heads and first library content in chromium and webkit, and chromium offline shell navigation. the selected-note case exposed a continuation restart defect. the repaired `0d8fa6f62` passed all five core cases, including the sole-surviving-row restart and note promotion. `38916a2ce` deferred the workspace shell until first reading and measured 276,622 gzip bytes for the static package closure. `7beb51769` removes the remaining eager reading dependencies and awaits qualification.
- tlc checked 330 save states and 4,286 read states. nine faults produced invariant violations. the [model notes](../models/browser-workspace/README.md) describe bounds and induction assumptions.

## closure

rerun the complete current head with the declared 100k-note fixture and network. retain every active-time sample, compressed first-content bytes, real iphone safari/firefox install evidence and the paired installed android run. replay the retirement and edit-loss counterexamples through normal entry points. keep the test drivers out of the release and separately verify fixture and scratch cleanup.
