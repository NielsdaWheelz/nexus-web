# strict search repeats some passage reads during activation

librarian search tools, connection discovery and citation reopen use
`search/project.py`. it places each ranked occurrence, then asks routing to
resolve one activation per ref. repeated refs retain the last placed reading
with an explicit id. browser search and preview use indexed discovery, where
resource items already pass their resolved passages to routing.

reading admission and current placement prove different facts. in a bounded
check at `ae79a439a`, the same readable fragment admitted the interval [4, 7)
for either “old” or “red”. current placement accepted only “red”, the fragment's
words. on a contained reading, the same table selection passed ordinary reading
admission at both tested capture generations. the frozen table proof accepted
only the current generation. chunk activation also checks the words of its
primary span. archived x passages use their immutable capture and reading.

measure a strict tool call or citation reopen before changing this boundary.
reusing a proved native fragment requires the same ref, viewer, reading and
snapshot. resolve when the affected calls perform one placement per equivalent
proof and preserve the complete results, order, absences and refusals for whole
and contained readings, stale words, scoped tables and archived captures.

the earlier batch comparison at `7173b6a91` is recorded in
`.nexus-local/search-takeover-20261028.private/docs-before-final/search-passage-projection-reads.md`.
