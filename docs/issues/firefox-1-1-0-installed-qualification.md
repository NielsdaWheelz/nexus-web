# qualify the signed firefox extension 1.1.0 after persistent installation

status: partial. on 2026-11-05 the owner waived persistent installation and
product-import qualification for source
`191ae44612d22626251a0d17950d3077d89650da`, extension `1.1.0`, wire `19`.
mozilla approved and signed the package; its matching payload was verified.
on 2026-11-10 the owner updated macbook firefox from 1.0.3 using the signed
1.1.0 installer below, then confirmed sign-in and one ordinary article capture
appearing in nexus against the paired wire19 server. the former sign-in error,
`Nexus answered HTTP 402.`, no longer occurred.

the published artifact is
[nexus-capture-1.1.0.xpi](https://github.com/NielsdaWheelz/nexus-web/releases/download/android-v0.3.11/nexus-capture-1.1.0.xpi),
under `android-v0.3.11`, with sha256
`b74e5bff7fc5d54000a5caa6dbc7565d0ce2e539266cb7bace196700194bf3fe`.

remaining for the signed 1.2.0 update: verify persistent installation after
restart, the new all-sites permission prompt, one x share-row add of a post and
one of an article, and a pdf behind a real login. the earlier article check and
1.1.0 waiver do not qualify these owner checks. the lab uses a temporary unsigned
build with fake providers; it does not establish installed qualification.

[the handset record](book-drop-handset.md) tracks these checks.
[native wheel delivery](extension-popup-pointer-qualification.md) and the
[stopped oracle](extension-lost-answer-oracle-stopped.md) retain their separate
restrictions and gaps. resolved when the owner records each signed-build check
against its exact package and paired server.
