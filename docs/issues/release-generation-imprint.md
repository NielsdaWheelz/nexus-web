# wire 29 needs a paired release

status: pending qualification and owner deployment decision.

api, web and the android apk must ship from the same wire 29 source. verify the
release manifest and the apk's bundled web revision before switching either
service. update the browser extension with the same revision. if email import
is active, release its matching worker in the same window.
[worker coupling](release-email-import.md)

the final product's debug apk came from `08fd6187a` in lab
`20261209-035403-212b0262387d`. its file is `talkback-11/nexus-wire-29-debug.apk`
with sha256 `e0c178f1a46f87c193d97cd75dd8298354cbd14eb22ae95fb853e91b2c2e3f84`.
the installed touch and timing runs used `be196d761` in
`20261209-012103-b3fa8f4af15f`. that apk is `talkback-06/nexus-wire-29-debug.apk`
with sha256 `42131085eff48c4d12e2781eb1465dc0364b3cd7d81d9b88bfa5bf1855d549bb`.
both files are in the macbook evidence directory.
[verification record](../generation-imprint.md#verification-record)
release signing and deployment remain separate.

an old client gets 426. prove that the new apk invalidates a retained wire 28
catalog and reconnects with a fresh wire 29 catalog. exercise a saved choice,
an exact send and its signature on web and the installed app. keep operator
evidence for the backend and web identities, apk and extension digests,
old-client rejection, fresh-catalog read and send receipts.

close after paired qualification and an authorized cutover with those
identities and checks recorded.
