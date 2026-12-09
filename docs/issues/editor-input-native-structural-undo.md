# the native undo chord left a warm indent in place

`android-15` on `1067267e3` measured a warm indent on the samsung at 107.9 ms to usable presentation and 145.7 ms to local receipt. the following android ctrl-z chord left `measured body` nested under `abcd`. the verifier expected both rows at the same depth and stopped the rest of the installed run. see `~/.local/state/dev-server/evidence/editor-input-20261209/android-15`.

`android-16` recorded the difference. the cold chord delivered a trusted `z` keydown with control held and restored the saved outline. the warm chord delivered `Unidentified` at keydown and `z` at keyup without control. it delivered no `historyUndo`. the saved row remained indented. test the actual hardware keyboard path and verify one exact inverse against the independent store. see `installed-loaded-indent-warm-1-undo.json` under the `android-16` evidence directory.

`android-26` on `f0eccf1d7` hid the visible software keyboard and verified unchanged field ownership and caret before sending the android framework chord. the primer delivered ctrl-z and returned its inverse receipt in 266.1 ms. the next warm indent was visible at 86.2 ms and durable at 108.9 ms. its undo produced an unidentified keydown and keyup with key code 229, then a `z` keyup without control, with zero `historyUndo` input. the focused field stayed the same. an independent store read confirmed the warm indent remained. the inner lab and owned package were removed. reopened manifest `f4710f4418583a7a7cfaaa5ffdc684780ab4e34a8283e7a1483f9441591326e9`.

close after a physical usb or bluetooth keyboard delivers the measured warm gesture, with one exact inverse, independent readback and presentation and acknowledgment within 400 ms.
