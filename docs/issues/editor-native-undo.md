# native body undo removed an extra character

`android-11` on `312b767a9` inserted `x` into `me|asured body` on the samsung and confirmed `mexasured body` through an independent read. the subsequent android input framework ctrl-z left `mesured body` in the editor. the fixture expected `measured body` and stopped before the remaining installed timing cases.

the run measured the original insert and kept gboard's separate keyboard trace. it did not record the undo chord and its following input events. the source of the extra deletion and its durable state remain open. earlier replays using a webview debugging-protocol undo left the expected text.

replay the actual chord on the owned handset and match trusted key and input events, the caret, the writer sequence and an independent store read. close when one undo restores the exact former text and caret through an app restart. see `~/.local/state/dev-server/evidence/editor-input-20261209/android-11`.
