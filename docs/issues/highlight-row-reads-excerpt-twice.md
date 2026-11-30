# supplied unplaced highlight rows can repeat excerpt reads

status: open for supplied reader projections. the scoped local connections row
renders the full body from its own confirmed excerpt read.

reader connections passes highlight projections to `ResourceOutlineRow` and
`HighlightAnnotation`. placed rows present the selection directly. for unplaced
rows, `AuthoredRow` still mounts `FullResourceBody` while
`lib/documentReader/annotations.ts` may independently fill a clipped capture.
the fill publishes compact evidence first and can retain it if the reading
scope is refused. supplying a projection therefore does not establish that
its body came from a successful full read in the active scope.

impact: potential duplicate work on unplaced highlights, particularly contained
readings whose excerpt query pages intervals and quote windows. the separate
source-title lookup serves a citation label. outline editor and remote
passage bodies also need their own full read when their host supplies a preview.

resolved when a representative supplied unplaced highlight shows one full read
per capture and reading, with compact or refused scope, capture changes, and
read failure still handled at the appropriate boundary.
