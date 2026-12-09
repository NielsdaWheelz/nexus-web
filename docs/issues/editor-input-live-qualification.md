# editor input still needs device qualification

on the authenticated macbook lab, `ecb19f703` left `abxcd` in one row during the held-writer burst. `2c37d12c9` displayed `ab` and `x|cd` in separate rows, preserved the caret through undo and redo, and reopened the stored order offline. the same run passed first-save title focus and a two-tab unlink with a keyboard-accessible note address.

the headed compositor replay of `2c37d12c9` measured one cold split at 368 ms to presentation and 46 ms to local receipt. warm splits measured 25 and 21 ms to presentation and 31 and 27 ms to receipt. the clipboard case placed the caret on the 63rd row. the durable readback fixture still needs to read past the initial viewport. on the physical handset the paired `9d7f83880` debug apk installed and attached, then stopped in fixture sign-in setup. device cleanup verified package absence and released its mappings.

the macbook evidence directory is `~/.local/state/dev-server/evidence/editor-input-20261209`. see `red-06`, `green-05`, and `android-01`. physical composition, installed timing, and the full release-revision replay remain open.

close after the final revision passes the remaining live scenarios and records every input-to-presentation and input-to-durable observation against the 400 ms budget. reopen and hash the run receipts, then delete the temporary cases. [acceptance](../editor-input.md#acceptance)
