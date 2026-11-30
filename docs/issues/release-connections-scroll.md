# release connections scroll

status: pending merge and owner qualification.

this change adds no wire, schema, migration, environment or dependency change.
this record authorizes no deployment. when the owner releases, deploy the web and
api from the merged revision. the phone's bundled interface keeps the old pane
until an apk containing that revision is built and installed through the normal
release process; api deployment alone does not update it.

known limits stay in their own records: remote-anchor map delay, mobile browser
back, server read admission and worker read backlog. the pr names any failed or
unrun acceptance; no runtime or hardware pass is implied by static checks.

on merge, remove these resolved issue files that were never tracked on main and
exist only in the owner's checkout: `connections-scroll-jumps.md`,
`connections-absolute-scroll-writes.md`, `connections-child-proofs-churn-per-window-shift.md`,
`margin-restacks-while-following.md`, `document-map-spawns-node-per-highlight.md`,
`highlight-rows-open-unused-writing-documents.md`, `evidence-hover-commits-while-scrolling.md`.
the absolute-writes record also names the player queue, whose writes remain out of
scope; preserve that follow-up in its own issue. do not delete unresolved
`highlight-row-pending-scope-reads-as-gone.md`.

resolved when the required hardware checks pass, the paired apk ships, and the
owner-checkout issue copies are reconciled after the merge.
