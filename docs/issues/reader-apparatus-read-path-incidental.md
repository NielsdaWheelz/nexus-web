# epub reader revalidates stored resolution and extents

status: open, reader read half (13b, n9)

`python/nexus/services/epub_read.py` checks for unknown resolutions and
unpaired extents while reading stored rows. the ingest re-slice identified
about 25 lines of potentially duplicated validation. establish which
constraints and writers guarantee these properties before removing a check.

resolved when the reader retains every resolution and extent invariant at its
owning boundary, the published response is verified and the area is recounted.
