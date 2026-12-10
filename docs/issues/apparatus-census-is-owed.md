# the apparatus's production census has not been run

status: open, 2026-12-10. blocks [the apparatus](../apparatus.md) pr 8 (the rewrite) and
the pencil designer's ceiling in pr 4. nothing else waits for it.

the contract's step 0 asks for a read-only census on production before any code.
the desktop that builds the apparatus has no route to production: its ssh
configuration names the dev server and the laptop only, and the release tooling
(`deploy/hetzner/release.py`) runs from the release host. no other credential was
looked for.

what is asked, as counts only. each statement reads nothing but numbers and runs
in a read-only transaction (`PGOPTIONS='-c default_transaction_read_only=on'`).

```sql
-- 1. the librarian's links by the schemes of their ends.
SELECT source_scheme, target_scheme, count(*)
FROM resource_edges WHERE origin = 'assistant' GROUP BY 1, 2 ORDER BY 3 DESC;

-- 2. edges of any origin that already end at a passage. rule 14 reads only
--    origin 'assistant'; every other row here must stay unread.
SELECT origin, count(*)
FROM resource_edges WHERE 'passage_anchor' IN (source_scheme, target_scheme) GROUP BY 1;

-- 3. the librarian's highlights, and how many could convert.
WITH made AS (
  SELECT t.id AS call_id, CAST(ref ->> 'id' AS uuid) AS highlight_id
  FROM tool_calls t CROSS JOIN jsonb_array_elements(t.created_refs) ref
  WHERE t.tool_id = 'nexus.highlight.create' AND t.status = 'complete'
    AND t.result ->> 'type' = 'Success' AND t.reverted_at IS NULL
    AND ref ->> 'kind' = 'highlight' AND ref -> 'field' = 'null'::jsonb
), live AS (
  SELECT m.highlight_id, h.annotation_body_text IS NOT NULL AS annotated,
    h.updated_at > h.created_at AS touched,
    (SELECT count(*) FROM resource_edges e
      WHERE (e.source_scheme = 'highlight' AND e.source_id = h.id)
         OR (e.target_scheme = 'highlight' AND e.target_id = h.id)) AS edges,
    (SELECT count(*) FROM resource_edges e
      WHERE e.origin <> 'assistant'
        AND ((e.source_scheme = 'highlight' AND e.source_id = h.id)
          OR (e.target_scheme = 'highlight' AND e.target_id = h.id))) AS other_edges
  FROM made m JOIN highlights h ON h.id = m.highlight_id
)
SELECT (SELECT count(*) FROM made) AS made,
  count(*) AS live,
  count(*) FILTER (WHERE annotated) AS annotated,
  count(*) FILTER (WHERE touched) AS touched,
  count(*) FILTER (WHERE edges = 0) AS without_links,
  count(*) FILTER (WHERE other_edges > 0) AS with_other_links,
  count(*) FILTER (WHERE NOT annotated AND NOT touched AND edges > 0 AND other_edges = 0) AS candidates
FROM live;

-- 4. discovery facts that end at an evidence span (the apparatus leaves them out).
SELECT count(*) FROM resource_edges
WHERE origin = 'discovery' AND 'evidence_span' IN (source_scheme, target_scheme);
```

`candidates` is an upper bound: the contract's inventory (card answers, message
retrievals, view states, saved panes, grants, receipt arguments) can only lower it.
`touched` compares two timestamps and is a hint, not the register test the rewrite
uses.

the fifth figure, pencilled words per thousand in the densest work, needs each
work's text length and is owed by pr 4, which writes it against the lab's schema
first.

what the numbers decide:
- `candidates = 0`: pr 8 is not written.
- a handful: undoing them by hand from settings → librarian → writes is cheaper
  than pr 8. the owner chooses.
- statement 2 returning origins other than `assistant`: expected (question
  attachments and retrieval targets); the count is the size of what rule 14 keeps
  out of the page.
- density above the pencil designer's ceiling: stop and ask.

resolved when the five figures are recorded in the contract's status and the two
choices they gate are made.
