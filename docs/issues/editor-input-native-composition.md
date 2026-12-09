# android enter created a row while a native mark was open

`android-18` on `24e1bc2eb` used the served input connection of an installed webview. `setComposingText` produced a trusted mark for `cat`. an android framework enter arrived with `isComposing` false before the editor received composition end. the app saved the word, then created an extra empty row with a separate sqlite write. the exact expected graph failed after restart and in an independent reader. see `android-18/timing/platform-ime` in the macbook evidence directory.

close when enter during a live mark leaves the same occurrence and emits no structural write. verify native completion saves the marked text once and retains the caret, then verify a fresh enter can split. record whether the installed keyboard ends the mark with enter, or the fixture sends a separate native completion. capture input, presentation and durable acknowledgment independently.
