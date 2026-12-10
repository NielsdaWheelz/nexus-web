# disconnect does not say whether it worked

`disconnect from nexus` opens the drop and revokes the credential (`disconnect` in `apps/web/src/extension/background.ts`). the credential is forgotten only once nexus confirms. a revoke that fails (offline, a 5xx) returns silently and leaves the extension signed in; a success shows only as `sign in to send` on unsent slips, when there are any. 1.1.8 had `revocationFailure` and a notice; the contract deleted both with no replacement, and `ViewMessage` carries no notice.

owner call: either `ViewMessage` gains a notice (drop.ts and the slip), or the contract records a silent disconnect among its trade-offs. a made-up `Refused` record would change what `not added` means, so it is not an option.

resolved when the contract says which and the code follows.
