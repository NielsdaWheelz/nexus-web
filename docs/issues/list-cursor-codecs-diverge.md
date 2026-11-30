# paged search contracts diverge

discovery binds its continuation to the viewer, query, view and phase.
contributor search carries the last visible display key and handle.
resource target search carries only an offset. the latter two accept a cursor
from a different query and resume partway through the new results.

evidence is in `services/search/discovery.py`, `services/contributors.py` and
`services/search/pickers.py`. all three share the base64 json codec in
`services/search/query.py`. browser search owners already reset when their query
changes. their wire adapters still map different envelopes. discovery has
`page.next_cursor`, while contributor and target search place `next_cursor`
beside `contributors` and `targets`. complete collection indexes have no continuation.

resolved when paged list routes share a cursor codec and page envelope and
each route enforces its declared scope of cursor reuse. the bounded message
read has a separate, revision-bound text continuation.
