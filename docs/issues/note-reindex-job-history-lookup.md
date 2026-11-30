# note writes inspect completed reindex-job history

`python/nexus/services/authored_text_indexing.py:enqueue_authored_text_reindex`
locks every matching job through `jobs_for_payload`. it resets one pending or
failed job, supersedes held and extra waiting jobs, and leaves running jobs to
their revision fence. terminal rows add read and lock work. the query matches
`payload @> ...` across retained same-kind history without a matching payload
index. an authored body edit can pay for history unrelated to its body size.

desktop writing qualification exposed slowing fixture construction. this lookup's
wall-time contribution is UNMEASURED; concurrent host work is a confounder, and no
writing-latency budget has failed. do not attribute the slowdown to this query.

a narrower status filter must preserve supersession when a running job settles
to held during admission. measure the resulting plan and lookup time with
retained history. resolve when enqueueing preserves unclaimed-job semantics
and its cost is bounded by relevant live work at the required load.
