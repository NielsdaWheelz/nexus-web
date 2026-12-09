# a bullet and its standalone pane hide the link used to reach it

on `ecb19f703`, link a note to two pages, a and c. expand the note under a,
then open its bullet in a pane. both primary outlines show c only. open the
same note directly or choose **show inspector** and look at **connections**.
both pages appear. with a as the only neighbor, the bullet has no disclosure
and the pane opened through it has no linked row.

the authored store keeps one link per unordered pair. the outline reads both
endpoint columns. its child check asks whether any link remains after excluding
the path into the row (`node/authored/src/queries.ts`, `eligibleChildren` and
`outlineWindow`). expanding enters that path. opening a bullet also appends
`?via=<link-id>` (`apps/web/src/lib/notes/outlineController.ts`, `href`).
both note and page panes pass it to `useLocalOutlineRoot`, which excludes the
arrival link even at the new root. this pane behavior was introduced explicitly
in `523a4f4b9`.

verified with authored persistence and query code against in-memory sqlite,
and with a separate check of the web projection. both endpoint orders worked.
an incoming body embed appeared under mentions in its own query. the checks
used synthetic resources. the affected account and deployed ui were untested.

resolved when an unfiltered standalone note or page lists the same live
authored neighbors from either bullet or a direct open. inline disclosure
should expose the arrival neighbor even on a singly linked item. a terminal
reference can identify an earlier occurrence without expanding it recursively
or making it another editable child. check both directions, a single link, a
note shared by two pages, and a triangle.

the [shared-heads issue](outline-undirected-links-list-shared-heads-as-children.md)
records how the same projection presents another filing page as a child.

the owner approved the [implementation contract](../outline-links.md).
the primary outline covers direct authored links. the first inline return
names and focuses the earlier occurrence. mentions and server connections
stay in the inspector. the pane cut in `e2bfaaae4` takes 13 arrival-dependent
runtime lines and six conditional sites to zero. the six-file diff is
+12/−23. saved visits with the retired query may remain separate views.

opus 5.5 passed the final design at sha256
`4286589c4deaff7da39f958fdc80fb7a9db0e3426ea26db1f68d3e8acdbe788e`.
the review required a revision-bound leaf proof and an explicit enter-key
destination during pending or failed reads. the keyboard journey must also
show that tab from the bullet reaches return while indentation still works
in the editor.

on 2026-12-08, macbook rehearsal `20261208-231853-02438adc47d6` reached
the baseline web build. it failed before chromium started. free space fell
to 124 mib and docker reported a read-only filesystem on cleanup and a
separate volume-write probe. the checkout was removed. docker still listed
the owned lab. after the owner restored capacity and restarted docker, the
scoped cleanup verified both disposable namespaces empty. the earlier
on-host prep receipts disappeared during that recovery. keep the temporary
journeys through the live baseline, candidate, timing, and final checks.
