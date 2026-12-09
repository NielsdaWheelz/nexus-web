# android enter created a row while a native mark was open

`android-18` on `24e1bc2eb` used the served input connection of an installed webview. `setComposingText` produced a trusted mark for `cat`. an android framework enter arrived with `isComposing` false before the editor received composition end. the app saved the word, then created an extra empty row with a separate sqlite write. the exact expected graph failed after restart and in an independent reader. see `android-18/timing/platform-ime` in the macbook evidence directory.

`android-20` reproduced both writes on `23ae401bf`. the exact installed javascript contained the open-mark guard. the device also emitted an untrusted composition end during that enter. the focused replay shows that letting an end release the mark before keydown reproduces the extra write when the handler uses delivery order.

`android-21` preserved the two rows and exact caret by retaining the mark across that event. the word stayed uncommitted, even after `finishComposingText` returned success. the trace showed why that approach failed. the enter's timestamp was 1,303.0 ms, the end's 1,319.9 ms, and enter reached the handler at 1,410.5 ms on the same document clock. the completed mark needs to transfer its text. the already-started key belongs to that mark.

close when enter during a live mark leaves the same occurrence and emits no structural write. verify native completion saves the marked text once and retains the caret, then verify a fresh enter can split. record whether the installed keyboard ends the mark with enter, or the fixture sends a separate native completion. capture input, presentation and durable acknowledgment independently.
