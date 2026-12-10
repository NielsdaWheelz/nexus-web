# capture confirmation exceeds the client deadline

on 2026-11-16, backend `b666d936f` took 34,083.67 ms for first article
confirmation, beyond the extension’s 30-second deadline. request:
`e0fe87f3-ce1c-4e45-bf4c-9904bf99a886`. the api returned 200; the single source
attempt and ingest job succeeded.

the source/job identities existed by 17:59:08.053 utc; publication was minted
at 17:59:40.796. the interval lies inside enqueue/placement/publication in
`media_upload_sessions.py:402–497`, after storage validation. statement and
lock-wait logging were off; pg_stat_statements was absent. the slow statement
or lock is unknown. a hosting or cold-cache cause has not been established.

extension 1.2.0 remembers the uploaded generation and resends the same confirm
on its retry schedule. it returns to create only when the upload is gone or
after restart. the old manual check-again recovery is retired; this closes
the client half, not the backend latency.

resolved when the responsible shared query or lock owner is measured and fixed
on representative restored data, and ordinary first confirmation fits the
existing deadline while preserving atomic admission, visibility and exact
receipt replay. a larger timeout does not prove this resolved.
