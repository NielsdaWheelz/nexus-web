# editor input still needs device qualification

on the authenticated macbook lab, `ecb19f703` left `abxcd` in one row during the held-writer burst. `2c37d12c9` displayed `ab` and `x|cd` in separate rows, preserved the caret through undo and redo, and reopened the stored order offline. the same run passed first-save title focus and a two-tab unlink with a keyboard-accessible note address.

the headed compositor replay of `5d9c43e70` measured splits at 30.0, 29.6 and 24.6 ms to presentation with a usable caret. local receipts took 47.2, 31.5 and 29.6 ms. the same build passed the burst, title and two-tab unlink cases. a prior clipboard run placed the caret on the 63rd row. the replay's durable readback now uses two windows to stay within the store's 48-row limit.

on the physical handset the exact debug apk installed and attached. `android-03` reached the native sign-in handoff. the fixture stopped on an empty startup response during account binding. the retry waits for the binding and verifies its own connections at teardown. a separate readback confirmed removal of the previous debug apk and its connections.

the macbook evidence directory is `~/.local/state/dev-server/evidence/editor-input-20261209`. see `red-06`, `green-07`, and `android-03`. physical composition, installed timing, and the remaining live journeys are open.

close after the final revision passes the remaining live scenarios and records every input-to-presentation and input-to-durable observation against the 400 ms budget. reopen and hash the run receipts, then delete the temporary cases. [acceptance](../editor-input.md#acceptance)
