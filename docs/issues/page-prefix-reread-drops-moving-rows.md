# paged rereads can miss rows whose sort keys move between requests

search can return a different ranking for each request. when a row moves behind
a consumed offset, the next page can skip it. deduplication handles repeated
ids. an omitted row stays absent until the next refresh of a quiescent view.

`apps/web/src/lib/api/useServerList.ts` fetches each page separately during
continuation and prefix refresh. `python/nexus/services/search/discovery.py`
recomputes results at each offset. the schedule follows from these reads.
live reproduction remains open.

the current contract accepts moving results and reconciles on refresh.
close this issue if search acquires a stable-result requirement and its owner
guarantees membership across a moving page boundary.
