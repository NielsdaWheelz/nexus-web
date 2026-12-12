# citation target visibility goes stale in an open reader

a citation can keep a live-looking link after its target becomes unreadable to
the viewer. the pane observes media named by embed targets
(`MediaPaneBody.tsx:458–459`). on a permission change, the server's annotation
visibility invalidation raises evidence revisions for media with readable
highlights (`python/nexus/services/resource_grants.py:265–300`). that projection
has no dependency from a target to the documents that cite it.

the citation gap is from reading the code. in the access-change run in
`~/.local/state/nexus-web/reader/unchanged-reload-inject-2/`, the pane learned
the embed target's withdrawal through its own observation within six seconds.

the server's visibility invalidation owns this. resolved when withdrawing a
cited media item from another session updates the citation in the open document
within two pulls.
