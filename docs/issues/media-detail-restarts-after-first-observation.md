# initial media observation can restart an unchanged detail read

the media pane treats an unknown observation as an empty freshness token.
the first readable observation changes that token even when the detail response
carries the same publication and metadata. the shared read owner invalidates
its current flight and issues another detail request. when the observation
arrives first, the reader can wait for the replacement request. when detail
arrives first, the reader can mount while the repeated read runs.

in a signed-in chromium lab at `0b47bcbfa`, two first opens of previously
unvisited articles from an already loaded library showed an enabled, hit-tested
12-citation map control followed by a frame opportunity after 511 and 547 ms.
the click opened the matching evidence row. the initial detail was canceled
in one run and decoded in both requests in the other. the latter returned the
same media id, reader generation 1, null enrichment timestamp and null
operation twice. holding detail or observation in separate cases reproduced
the two dispositions. these are loaded-host samples. this restart is separate
from the earlier postgres jit cost in
[media detail reads delay reader startup](media-detail-read-delays-reader-startup.md).

in a positive control, the publication writer installed generation 2 while
a generation 1 detail was held. the first observation and replacement detail
reported generation 2, and reader and map both opened g2. applying a publisher
finding and enrichment stamp at unchanged generation 1 also required the
replacement detail. in a follow-up lab at `7f46db7e6`, withdrawing the library
entry returned an absent observation and rendered the refusal in the active
pane. releasing the held g1 detail left the refusal in place and produced
no reader or map request. a separate injected network failure exhausted the
detail attempts. clicking the enabled retry control restored the article
through real detail, reader and map responses at generation 1.

`MediaRoute` and `MediaInfoOverlay` share the account/key/policy detail read
but currently build their own freshness strings. a workspace can also fork
the same media visit into a second presented pane. a per-pane bootstrap token
can cancel an already shared, current detail request when another consumer
mounts. changing the generic read owner's invalidation policy would reach
unrelated reads.

resolve with one settled detail on equal first observations in either arrival
order, including simultaneous and late same-media readers and the info overlay.
require fresh detail after a real publication or metadata advance, prevent late
older responses from reopening withdrawn access, and preserve retry and route
retirement. repeat ordinary first opens of fresh 12-citation articles and report
transport and first usable frame separately from cold application bootstrap.
