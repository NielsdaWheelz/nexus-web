# qualify upload receipt integrity on the installed database

schema 0351 permits a published upload to name a different media's source attempt or omit part of its publication. confirmation can then return conflicting ids or fail. synthetic predecessor rows exhibited both outcomes. the ordinary writer sets the three fields together. installed prevalence is unknown.

the existing release stops writers and verifies its backup before migration. revision 0352 validates every receipt and rolls back on a violation. an isolated rehearsal can establish applicability earlier. if validation refuses the installed data, inspect the stopped predecessor or its restored backup:

```sql
select s.id, s.published_at, s.published_media_id, s.published_source_attempt_id, a.media_id as attempted_media
from media_upload_sessions s
left join media_source_attempts a on a.id = s.published_source_attempt_id
where (s.published_at is null) <> (s.published_media_id is null)
   or (s.published_at is null) <> (s.published_source_attempt_id is null)
   or s.published_media_id is distinct from a.media_id;
```

reconcile any flagged receipt against its original publication evidence. preserve the row while its origin is uncertain. close this issue when the installed database reaches 0352 through the normal release.
