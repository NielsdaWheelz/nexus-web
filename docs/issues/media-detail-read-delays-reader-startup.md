# media detail reads delay reader startup

problem: ready, tiny epub uploads can remain at `Loading media…` while their
detail reads take more than ten seconds. the reader publication itself is ready.

evidence: unmodified `a09557224`, canonical lab `20261025-132324-258b012674de`.
`/reader` returned 200 in 78ms at 20:28:04.550 utc. the following bootstrap and
mounted `/media/{id}` reads returned 200 after 11410.94ms and 12424.31ms
(`api.log:540,544`; the ac2 browser trace has the mounted request still pending
when its frame check expires). surrounding account/session/import reads took
under 271ms. entry owner: `python/nexus/services/media.py:408`, calling `_rows`
at line 133. read-only `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` of `_ROWS_SQL`
for one admitted media measured 9109.662ms execution, including 9023.266ms of
postgres jit work across 381 functions (6108.701ms optimization, 2500.777ms
emission). compilation, not row retrieval, dominates this observed read.

impact: reader startup stalls; live control checks must await actual mounted
readiness before exercising behavior. a longer generic interaction timeout is
not a product repair.

resolve by reducing the owning projection's unnecessary compilation work while
preserving visibility, capabilities and returned facts; do not disable jit
globally or change browser interaction deadlines. repeat ready-reader navigation
with equivalent uploaded documents and active worker work; retain query/request
timings showing the startup delay removed. backend changes are outside the
reader-view presentation bundle.

a separate local firefox check on 2026-11-29 measured a saved article highlight.
open the saved highlight, click “view in source”, and stop at the first frame
where the exact inspected words are visible in their physical source unit.
three fresh sources with one highlight and two citation edges to one captured
post took 3728, 556 and 639 ms on an experimental backend based on `ae4d28d28`.
starting the existing reader get when the media observation first admitted
reading gave 1216, 539 and 818 ms in matched trials. the first candidate used
the ordinary detail path. the second started the reader 99 ms earlier and
revealed the passage 17 ms earlier. none met 400 ms. the client change was
discarded. the later click on the citation marker reached its matching
connections row in 33–169 ms across those six visits. the article experiment
measured a different workload from the epub query above.

repeat this cold gesture on never-opened sources. record reader dispatch,
transfer and the first visible frame of the exact selection. the local article
criterion is at most 400 ms from gesture to that frame.
