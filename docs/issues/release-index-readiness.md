# complete index activation

complete-index wire cutover is being implemented on `codex/index-readiness`.
selected finite endpoints remove cursors and limits; podcast and library indexes
return atomic aggregates. old clients cannot read the new representation.

the paired search release shipped wire 16 on 2026-10-25 at `3d81ef45ef28`
(schema 0317, android 0.3.8/code 29; `release-search.md`). this branch builds on
`51d458ebc` and shares the catalogue cutover's unreleased wire 17.
recheck the release boundary before merge; later breaking changes before the
next release share this bump.

the owner waived safari qualification on 2026-10-25 (`skip safari`); no safari
automation or trust settings were changed. this is a waiver, not browser proof.
the owner also waived human-finger and spoken-screen-reader qualification;
trusted adb input and live-region mutations do not establish either.

resolve after exact wire/source pairing and these owner checks; retain any
failed performance or browser qualification as a separate issue.
