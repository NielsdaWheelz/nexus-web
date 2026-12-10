# a hello after the presentation's five seconds adds the active tab

`present` in `apps/web/src/extension/background.ts` holds a link, x or peek presentation for five seconds (`PRESENTATION_MS`), then drops it, as the protocol says: "a presentation unclaimed after five seconds is dropped". a popup whose first focus comes later finds nothing pending, and `act`'s `hello` takes it for a toolbar click on the window's active tab. a peek, or a link or x add, can then add a page the reader never asked for.

impact: an unasked add, with `undo` on its slip. it needs a popup opened by `openPopup` that takes no focus for five seconds; not seen.

the fix needs a contract change. after five seconds, unpin only the record (sweep it) and keep the window's pending primary until a hello or a newer presentation replaces it ("dropped" becomes "unpinned"). a presentation `openPopup` failed to show must still go at once, and so must one whose popup closes without a hello, or the next toolbar click in that window is taken for it. tying the pending presentation to the popup's port, rather than a timer, does both.

resolved when the protocol section says which, the shell follows, and a case whose popup takes focus after five seconds adds nothing.
