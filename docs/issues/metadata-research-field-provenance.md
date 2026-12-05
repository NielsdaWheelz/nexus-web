# metadata research cannot say which source supports which field

a completed bibliography run now records `edits`: each changed field's
before and after, the fields research confirmed unchanged, and the sources the
run actually opened (this item and each web page's final url, from its
completed `tool_calls`). the result view shows `field: before → after`,
`confirmed: …` and `read: this item, host…`. a no-change run says what it
confirmed, or that it established nothing.

what remains is per-field attribution. the editor sees that research read
`example.com` and changed the year. it does not see that the year came from
`example.com`. the findings schema carries no source per field. adding one
changes the model's output contract for every route, and the model's own claim
about its source is weaker evidence than the tool calls it made. so the
disclosure stops at what was opened.

impact: with one source, job-level attribution is exact. with several, the
editor checks each change against every source read.

evidence: `edits` landed in `ba14b20ed` and `8413c9327`. the 2026-12-05
child-executor rehearsal (`…/agy-native-implementation-20261205.380t7zr2/app/chex-*`)
shows the recorded sources.

resolved when the findings contract names, for each field, a source among the
run's completed reads, publication rejects a source the run never opened, and
the view renders `field: before → after (host)`.
