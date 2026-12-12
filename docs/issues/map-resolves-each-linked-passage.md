# the reader map computes unused quote context for linked passages

status: open pending a timed rerun for [apparatus](../apparatus.md) row 6.

every hosted document-map request builds a fresh projection in a repeatable-read
snapshot. a newly mounted reader fetches the map when its document binds and the
annotation store has a subscriber. an already mounted store retains its map and
rereads on a changed document or apparatus version, evidence or chat changes,
restored admission, or explicit refresh. opening the connections pane uses that
map. the endpoint has no cache keyed by the evidence version. a downloaded
reader reads the map saved when its edition was published.

in the disposable lab, the map took 36 queries with zero linked passages and
39 with either one or 200. the same book took 220 ms at zero and 416 ms at 200
in direct server builds, about 1 ms per passage. a profiled 200-link build took
513 ms, with 282 ms in passage resolution and 214 ms in quote context alone.
[apparatus pull request](https://github.com/NielsdaWheelz/nexus-web/pull/1238)
the map uses the offsets and discards the context. the browser runs were hours
apart under shared host load, so their timings do not establish a comparison.

the map now takes the captured fragment offsets when the publication still
matches. this also keeps repeated words from picking a different occurrence
when a part clips the quote's context. stale passages still use the quote
matcher in their own source. resolved when the 200-link fixture preserves keys
and placements, the query count stays flat from one link to 200, and its profile
shows zero quote-context calls for placements in the captured publication.
