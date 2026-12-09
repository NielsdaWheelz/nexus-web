# the native undo chord left a warm indent in place

`android-15` on `1067267e3` measured a warm indent on the samsung at 107.9 ms to usable presentation and 145.7 ms to local receipt. the following android ctrl-z chord left `measured body` nested under `abcd`. the verifier expected both rows at the same depth and stopped the rest of the installed run. see `~/.local/state/dev-server/evidence/editor-input-20261209/android-15`.

`android-16` recorded the difference. the cold chord delivered a trusted `z` keydown with control held and restored the saved outline. the warm chord delivered `Unidentified` at keydown and `z` at keyup without control. it delivered no `historyUndo`. the saved row remained indented. test the actual hardware keyboard path and verify one exact inverse against the independent store. see `installed-loaded-indent-warm-1-undo.json` under the `android-16` evidence directory.
