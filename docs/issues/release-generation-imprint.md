# wire 29 needs a paired release

status: pending qualification and owner deployment decision.

api, web and the android apk must ship from the same wire 29 source. verify the
release manifest and the apk's bundled web revision before switching either
service. update the browser extension with the same revision. if email import
is active, release its matching worker in the same window.
[worker coupling](release-email-import.md)

the paired debug build from `be196d761` and lab `20261209-012103-b3fa8f4af15f`
is `talkback-06/nexus-wire-29-debug.apk` under the [verification record's](../generation-imprint.md#verification-record)
macbook evidence directory. its sha256 is
`42131085eff48c4d12e2781eb1465dc0364b3cd7d81d9b88bfa5bf1855d549bb`.
release signing and deployment remain separate.

an old client gets 426. prove that the new apk invalidates a retained wire 28
catalog and reconnects with a fresh wire 29 catalog. exercise a saved choice,
an exact send and its signature on web and the installed app. keep operator
evidence for the backend and web identities, apk and extension digests,
old-client rejection, fresh-catalog read and send receipts.

close after paired qualification and an authorized cutover with those
identities and checks recorded.
