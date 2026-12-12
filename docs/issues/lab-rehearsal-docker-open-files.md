# docker desktop keeps detached lab source files open after teardown

observed on macbook on 2026-11-24 at `d77bffa5c`. the palette red
rehearsal's lab verified that its owned runtime was removed.
`scripts/rehearse-worktree` in dev-server then retained
`rehearsal-cnj4_r_n/checkout` with `open users still present (pids 32660)`.
`lsof -nP -Fpn +D` names tracked checkout files held by
`com.apple.Virtualization.VirtualMachine`. the checkout is clean.
the retained rehearsal prevents the tool from completing source cleanup
and issuing its evidence hashes. the lab verdict is independent.

the model-availability and journal rehearsals hit the same guard with pid
`62295` after their owned runtimes stopped. model-availability examples include
`rehearsal-dbjra53_`, `rehearsal-p2nm5o5x` and `rehearsal-ig1d_u56`. journal
examples are lab runs `20261124-021749-4e4d643904d2` and
`20261124-021831-472cf9389235`. private evidence is under
`~/.local/state/nexus-reviews/model-availability-implementation.zn9mEw/`
and `~/.local/state/nexus-lab/evidence/journal-navigation-implementation/` on
macbook. the guard cleared older capacity checkouts after docker released
their handles.

the open handles persisted after container teardown. no docker ownership leak
or virtualization crash was observed.

the epub integration's hosted map and android rehearsals also reproduced the
open handles under pid `10140` after their application checks and owned runtime
teardown succeeded. artifacts were reopened and hashed outside scratch. see
`integration-current-main/map-mounted-8664604a/cleanup-recheck.json` and
`integration-current-main/android-hosted-1ba95fbf/exact-android.sha256` in the
private epub state directory.

the 2026-11-29 mobile palette rehearsals reproduced this on macbook with pid
`80517`. the initial browser and installed-android checks both removed their
owned runtimes. the checkout guard still found the virtualization process on
recheck. receipts and independent evidence hashes for these runs are under
`~/.local/state/nexus-web/mobile-palette-actions-20261129/`.

the new-page baseline rehearsal `20261130-220808-ecd4d2a07069` reproduced
the guard on macbook with virtualization pid `94716` after owned runtime
teardown. the same process held the clean qualification checkouts after
their owned runtimes were removed. when inspection stops checkout cleanup,
the launcher leaves the receipt's evidence array empty. the receipts and
independent evidence hashes are under
`~/.local/state/nexus/new-page-authoring/`. resolve when the docker desktop vm releases the lab’s files after teardown
and its otherwise unused checkout can be removed.

on 2026-12-06 the docker desktop vm also held the root, `deploy/` and
`deploy/postgres-init.sql` of clean detached rehearsal `rehearsal-xsy80eur`
at `bf4783301` from [jarvis pr #412](https://github.com/NielsdaWheelz/jarvis/pull/412).

on 2026-12-09 the work-margin firefox baseline and first candidate removed
their owned application runtimes. the extended firefox and paired webview labs
did too. the detached cleanup guard still found the virtualization process, pid
`5791`, in `rehearsal-co1y0hxk`, `rehearsal-v4jkekfu`, `rehearsal-j7np6ajc`
and `rehearsal-o0s5fi10`. the focused firefox replay retained
`rehearsal-wdzfdkj6` with the same holder. the checkout outcomes are recorded
in [work margin qualification](work-margin-qualification.md).

the 2026-12-09 leaf rehearsals reproduced this on macbook after the owned
browser and paired android labs tore down. the guard reported virtualization
pid `5791` in `green-v3`, `green-focused`, `red-return-v2` and
`android-replay-567b520a5`. the separate repository check removed its checkout.
the receipts and reopened evidence are under
`~/.local/state/dev-server/evidence/nexus-leaf-20261208/` on macbook.

on 2026-12-09 both outline-links labs removed their owned runtimes. the installed
android lab also verified its package absent. the wrapper retained clean
`rehearsal-05zlcjke/checkout` and `rehearsal-mkija259/checkout` with pid `5791`.
the `final-v4` and `device-v6` receipts were independently verified during the
outline-links qualification.

on 2026-12-09 player stow removed its owned lab runtime after two passing
chromium runs at `41ce59d6f`. docker still held the clean
`rehearsal-lu4fp0mu/checkout` through pid `5791` on recheck. baseline and probe
checkouts hit the same guard. the player stow qualification records the
browser verdict and timing independently of the temporary artifacts.
[player stow](../player-stow.md#qualification)

on 2026-12-09 the foot's browser and android labs removed their owned runtimes.
docker virtualization pid 5791 held detached source checkouts, including the
baseline and candidate for the modal-origin fix. [foot qualification](../foot.md#qualification)

the 2026-12-09 seat rehearsals removed their owned browser runtimes.
docker virtualization pid 5791 held the red checkouts `rehearsal-xa_sokjn`
and `rehearsal-jiiypbv2` and the final chromium checkouts
`rehearsal-7bkyn385`, `rehearsal-bk8yni66` and `rehearsal-onuzrnm1`.
the clean android checkout `rehearsal-dztd8925` had the same holder after the
package, private adb and emulator teardown. the separate static rehearsal
removed its checkout. the reopened reports and cleanup receipts are named
in the [seat qualification](../seat.md#qualification-notes).

on 2026-12-10 the footnote red, green and candidate browser labs removed
their owned runtimes. pid `5791` still held their detached source. the
candidate lab `20261210-104628-3e0bebd2d86d` retained
`rehearsal-nadt3110/checkout`. all three checksum manifests were reopened
and verified under `~/.local/state/dev-server/evidence/nexus-footnotes/`.
after macbook rebooted, the handles cleared. the four completed footnote
browser and online checkouts were removed after a fresh clean-state check
and evidence revalidation. see `post-reboot-cleanup/receipt.json` in that
same evidence directory.
the second reboot released five more completed footnote browser and
offline checkouts. their removal and reopened evidence are recorded in
`second-reboot-cleanup/receipt.json`.

on 2026-12-10 and 2026-12-11 the apparatus browser and android rehearsals
hit the same guard with pid `3997`. the repository gate passed independently.
the apparatus [pull request](https://github.com/NielsdaWheelz/nexus-web/pull/1238)
records the product checks and cleanup status.
