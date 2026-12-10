# a failed wake enumeration still waits for another wake

pump's rejected `get` and `commit` now retry on the schedule. a page-read `put`
failure outside quota is an accepted trade-off in `docs/book-drop.md`: no record
exists and the slip never said `added`.

a wake enumeration failure remains. `wake` reads `all()` before it can start any
pump. if that read rejects at startup or after sign-in, no retry is scheduled by
that wake. durable records remain stored but can wait for another popup, online
event or restart, unless they already have retry timers. this is source evidence,
not a lab reproduction of a failed enumeration.

quota on a page record's `Held` → `Asked` commit retries lookups on the schedule for ever, not downloads.

evidence: `apps/web/src/extension/background.ts`, `wake`, `ready.then(wake)` and
sign-in's final wake. the lab's injected commit-abort case qualifies pump only;
it does not fail `all()`.

resolved when a rejected wake enumeration retries without another external wake,
and a lab case demonstrates that boundary without withholding a response.
