# place lowers every source on each call

`nexus_text.place` takes every source of a media on each call, and the python binding copies each across again. a call costs about 0.15 s per megabyte of source text whatever it does: an empty quote, which rust answers at once, costs the same.

**impact.** the census places one anchor per call, so a 1.4 MB book with 2,000 highlights takes about eight minutes. the census runs twice and is deleted, so it pays. coordinates pr 3 places anchors in batches on the server and must not.

**evidence.** measured through the python binding on 2026-12-09, in the review of coordinates pr 1.

**resolved when** the binding holds a media's sources in one object built once, `place` is its method, and placing 2,000 anchors in a 1.4 MB book costs under a second in the binding. owner: coordinates pr 3.
