"""Count the reader-coordinate cut against a PostgreSQL snapshot."""

from __future__ import annotations

import argparse
import json
from collections import Counter
from itertools import zip_longest
from typing import LiteralString, cast
from uuid import UUID

import nexus_text as rule
import psycopg
from psycopg import sql
from psycopg.rows import DictRow, dict_row

from nexus.services.media_text_scope import text_scope_rows_sql

TABLE_TAGS = {"table", "caption", "col", "colgroup", "tbody", "thead", "tfoot", "tr", "td", "th"}
MAX_PASSES = 128
MAX_DEPTH = 511


def report(kind: str, **fields: object) -> None:
    print(json.dumps({"kind": kind, **fields}, default=str, ensure_ascii=True))


def depth(tree: list[rule.Ev]) -> int:
    level = maximum = 0
    for event in tree:
        if isinstance(event, rule.Ev.OPEN):
            level += 1
            maximum = max(maximum, level)
        elif isinstance(event, rule.Ev.CLOSE):
            level -= 1
    return maximum


def event_path(tree: list[rule.Ev], index: int) -> list[int]:
    """The divergent event's child-node path, including text and comments."""
    path: list[int] = []
    next_child = [0]
    for event in tree[:index]:
        if isinstance(event, rule.Ev.CLOSE):
            path.pop()
            next_child.pop()
        else:
            child = next_child[-1]
            next_child[-1] += 1
            if isinstance(event, rule.Ev.OPEN):
                path.append(child)
                next_child.append(0)
    if index < len(tree) and isinstance(tree[index], rule.Ev.CLOSE):
        return path
    return [*path, next_child[-1]]


def first_difference(tree: list[rule.Ev], canonical: rule.Canon, offset: int) -> str:
    runs = canonical.runs
    if not runs:
        return "other"
    run = (
        runs[-1]
        if offset == len(canonical.text)
        else next(r for r in runs if r.at <= offset < r.at + r.len)
    )
    index = run.event
    open_tags: list[str] = []
    for event in tree[:index]:
        if isinstance(event, rule.Ev.OPEN):
            open_tags.append(event.tag)
        elif isinstance(event, rule.Ev.CLOSE):
            open_tags.pop()
    event = tree[index]
    if isinstance(event, rule.Ev.OPEN):
        open_tags.append(event.tag)
    if not TABLE_TAGS.isdisjoint(open_tags):
        return "table"
    if isinstance(event, rule.Ev.TEXT):
        if "\r" in event[0]:
            return "carriage_return"
        if len(event[0]) >= 524288:
            return "long_node"
    if any(
        isinstance(tree[i], rule.Ev.COMMENT) for i in (index - 1, index + 1) if 0 <= i < len(tree)
    ):
        return "comment"
    return "other"


def count_fragments(db: psycopg.Connection[DictRow]) -> list[UUID]:
    changed: list[UUID] = []
    classes: Counter[tuple[str, str, str, bool]] = Counter()
    failures: Counter[str] = Counter()
    total = most_passes = reparses = immutable_changes = 0
    with db.cursor("recanonicalize_fragments") as cursor:
        cursor.execute("""
            SELECT f.id, f.html_sanitized, f.canonical_text,
                CASE WHEN f.x_post_capture_id IS NOT NULL THEN 'capture'
                     WHEN f.t_start_ms IS NOT NULL THEN 'transcript'
                     ELSE 'media' END AS owner
            FROM fragments f ORDER BY f.id
        """)
        for row in cursor:
            total += 1
            fragment, html, old_text, owner = (
                row["id"],
                row["html_sanitized"],
                row["canonical_text"],
                row["owner"],
            )
            fixed = rule.fixpoint(html)
            if fixed is not None and fixed.html == html:
                most_passes = max(most_passes, 1)
                initial = tree = fixed.events
                reparse = False
            else:
                # Replay writes for the census's pass count and first divergent event.
                # The crate decides admissibility and owns both parse and write.
                initial = tree = rule.events(html)
                current = html
                reparse = False
                for passes in range(1, MAX_PASSES + 1):
                    levels = depth(tree)
                    if levels > MAX_DEPTH:
                        failures["depth"] += 1
                        report(
                            "no_fixed_point",
                            fragment=fragment,
                            owner=owner,
                            depth=levels,
                            reason="depth",
                            passes=passes - 1,
                        )
                        break
                    following = rule.serialize(tree)
                    if following == current:
                        assert fixed is not None and fixed.html == current and fixed.events == tree
                        most_passes = max(most_passes, passes)
                        break
                    if passes == MAX_PASSES:
                        failures["passes"] += 1
                        report(
                            "no_fixed_point",
                            fragment=fragment,
                            owner=owner,
                            depth=levels,
                            reason="passes",
                            passes=passes,
                            last_strings=[current, following],
                        )
                        break
                    current = following
                    tree = rule.events(current)
                    if passes == 1 and tree != initial:
                        reparses += 1
                        reparse = True
                        index = next(
                            i for i, (a, b) in enumerate(zip_longest(initial, tree)) if a != b
                        )
                        report(
                            "reparse",
                            fragment=fragment,
                            owner=owner,
                            event=index,
                            path=event_path(tree, index),
                            text_differs=rule.canonicalize(tree).text
                            != rule.canonicalize(initial).text,
                        )
                if fixed is None:
                    continue
            assert fixed is not None
            canonical = rule.canonicalize(fixed.events)
            new_text = canonical.text
            if old_text == new_text and fixed.html == html:
                continue
            changed.append(fragment)
            change = "html_alone" if old_text == new_text else "text"
            if owner != "media" and (reparse or change == "text"):
                immutable_changes += 1
            if change == "html_alone":
                first, difference = None, "serializer"
            else:
                first = next(
                    i for i, (a, b) in enumerate(zip_longest(old_text, new_text)) if a != b
                )
                difference = first_difference(fixed.events, canonical, first)
            classes[owner, change, difference, reparse] += 1
            report(
                "fragment",
                fragment=fragment,
                owner=owner,
                change=change,
                first_difference=difference,
                reparse=reparse,
                offset=first,
                **(
                    {
                        "before": old_text[max(0, first - 24) : first + 24],
                        "after": new_text[max(0, first - 24) : first + 24],
                    }
                    if first is not None
                    else {}
                ),
            )
    report(
        "fragments",
        total=total,
        changed=len(changed),
        reparses=reparses,
        max_passes=most_passes,
        failures=failures,
        immutable_changes=immutable_changes,
        changes=[
            dict(owner=o, change=c, first_difference=d, reparse=r, count=n)
            for (o, c, d, r), n in sorted(classes.items())
        ],
    )
    return changed


# Every row is counted once per store. Media-wide projections are included when
# any body changes because the cut regenerates the affected source as a unit.
AFFECTED = """
    WITH fragments_changed AS (
        SELECT * FROM fragments WHERE id = ANY(%(changed)s::uuid[])
    ), media_changed AS (
        SELECT DISTINCT media_id FROM fragments_changed WHERE media_id IS NOT NULL
    ), parts_changed AS (
        SELECT p.media_id FROM media_parts p JOIN media_changed m ON m.media_id=p.source_media_id
    ), captures_changed AS (
        SELECT DISTINCT x_post_capture_id AS id FROM fragments_changed WHERE x_post_capture_id IS NOT NULL
    ), chunks_changed AS (
        SELECT id FROM content_chunks
        WHERE (owner_kind='media' AND owner_id IN (SELECT media_id FROM media_changed))
           OR (owner_kind='fragment' AND owner_id IN (SELECT id FROM fragments_changed))
    ), spans_changed AS (
        SELECT id FROM evidence_spans
        WHERE (owner_kind='media' AND owner_id IN (SELECT media_id FROM media_changed))
           OR (owner_kind='fragment' AND owner_id IN (SELECT id FROM fragments_changed))
    ), direct_refs AS (
        SELECT 'fragment' AS scheme, id FROM fragments_changed
        UNION ALL SELECT 'media', media_id FROM media_changed
        UNION ALL SELECT 'media', media_id FROM parts_changed
        UNION ALL SELECT 'x_capture', id FROM captures_changed
        UNION ALL SELECT 'content_chunk', id FROM chunks_changed
        UNION ALL SELECT 'evidence_span', id FROM spans_changed
    ), refs AS (
        SELECT * FROM direct_refs
        UNION ALL
        SELECT 'highlight', highlight_id FROM highlight_fragment_anchors
        WHERE fragment_id IN (SELECT id FROM fragments_changed)
        UNION ALL
        SELECT 'passage_anchor', p.id FROM passage_anchors p
        WHERE EXISTS (SELECT FROM direct_refs r WHERE (r.scheme,r.id)=(p.owner_scheme,p.owner_id))
           OR p.selector #>> '{locator_hint,fragment_id}' IN (SELECT id::text FROM fragments_changed)
    ), addresses AS (
        SELECT id::text AS value FROM refs
        UNION SELECT scheme || ':' || id FROM refs
    )
"""
MEDIA = "(SELECT media_id FROM media_changed)"
FRAGMENTS = "(SELECT id FROM fragments_changed)"
CAPTURES = "(SELECT id FROM captures_changed)"
JSON_REFS = """
    EXISTS (SELECT FROM jsonb_path_query({}, '$.** ? (@.type() == "string")') AS item
            WHERE item #>> '{{}}' IN (SELECT value FROM addresses))
"""


def rows_touching(db: psycopg.Connection[DictRow], changed: list[UUID]) -> None:
    block_owner = (
        f"fragment_id IN (SELECT id FROM fragments WHERE media_id IN {MEDIA} OR id IN {FRAGMENTS})"
    )
    stores = {
        "fragments": ("fragments_changed", "true"),
        "fragment_blocks": ("fragment_blocks", block_owner),
        "fragment_tables": ("fragment_tables", block_owner),
        "epub_toc_nodes": ("epub_toc_nodes", f"media_id IN {MEDIA}"),
        "epub_nav_locations": ("epub_nav_locations", f"media_id IN {MEDIA}"),
        "reader_apparatus_items": ("reader_apparatus_items", f"media_id IN {MEDIA}"),
        "note_groups": (
            "reader_apparatus_states CROSS JOIN LATERAL jsonb_array_elements(note_groups) g",
            f"media_id IN {MEDIA}",
        ),
        "document_embeds": (
            "document_embeds",
            f"media_id IN {MEDIA} OR fragment_id IN {FRAGMENTS}",
        ),
        "highlight_fragment_anchors": ("highlight_fragment_anchors", f"fragment_id IN {FRAGMENTS}"),
        "reader_media_state": (
            "reader_media_state",
            f"cursor IS NOT NULL AND (media_id IN {MEDIA} OR media_id IN (SELECT media_id FROM parts_changed) OR {JSON_REFS.format('cursor')})",
        ),
        "reader_capture_state": (
            "reader_capture_state",
            f"capture_id IN {CAPTURES}",
        ),
        "media_parts": ("parts_changed", "true"),
        "media_part_candidates": ("media_part_candidates", f"source_media_id IN {MEDIA}"),
        "section_witness": (
            "content_index_states",
            f"owner_kind='media' AND owner_id IN {MEDIA} AND section_witness_key IS NOT NULL",
        ),
        "content_chunks": ("chunks_changed", "true"),
        "evidence_spans": ("spans_changed", "true"),
        "content_embeddings": ("content_embeddings", "chunk_id IN (SELECT id FROM chunks_changed)"),
        "media_claims": (
            "media_claims",
            f"media_id IN {MEDIA} OR evidence_span_id IN (SELECT id FROM spans_changed)",
        ),
        "keyword_occurrences": (
            "keyword_occurrences",
            "ref IN (SELECT value FROM addresses) OR owner_ref IN (SELECT value FROM addresses)",
        ),
        "reader_publications": ("reader_publications", f"media_id IN {MEDIA}"),
        "pin_manifests": (
            "pin_manifests JOIN pin_scopes USING(account_id,scope)",
            "dependencies ?| ARRAY(SELECT value FROM addresses)",
        ),
        "saved_references": (
            "resource_edges e",
            "e.origin='authored' AND (e.source_scheme || ':' || e.source_id IN (SELECT value FROM addresses) OR e.target_scheme || ':' || e.target_id IN (SELECT value FROM addresses))",
        ),
        "reindexed_edges": (
            "resource_edges e",
            """e.origin<>'authored' AND EXISTS (SELECT FROM refs r
            WHERE r.scheme IN ('content_chunk','evidence_span') AND
            ((r.scheme,r.id)=(e.source_scheme,e.source_id) OR (r.scheme,r.id)=(e.target_scheme,e.target_id)))""",
        ),
        "reindexed_view_states": (
            "resource_view_states v JOIN resource_edges e ON e.id=v.edge_id",
            """e.origin<>'authored' AND EXISTS (SELECT FROM refs r
            WHERE r.scheme IN ('content_chunk','evidence_span') AND
            ((r.scheme,r.id)=(e.source_scheme,e.source_id) OR (r.scheme,r.id)=(e.target_scheme,e.target_id)))""",
        ),
        "question_attachments": (
            "messages CROSS JOIN LATERAL jsonb_array_elements(attachments) AS attachment",
            JSON_REFS.format("attachment"),
        ),
        "citation_snapshots": (
            "resource_edges",
            f"origin='citation' AND {JSON_REFS.format('snapshot')}",
        ),
        "passage_anchors": (
            "passage_anchors",
            f"owner_scheme || ':' || owner_id IN (SELECT value FROM addresses) OR {JSON_REFS.format('selector')}",
        ),
        "authored_passages": ("authored_passages", JSON_REFS.format("state")),
        "oracle_passage_anchors": (
            "oracle_passage_anchors a JOIN oracle_corpus_sources s ON s.id=a.corpus_source_id",
            f"s.media_id IN {MEDIA} OR a.current_evidence_span_id IN (SELECT id FROM spans_changed) OR a.current_content_chunk_id IN (SELECT id FROM chunks_changed)",
        ),
        "message_retrievals": ("message_retrievals", JSON_REFS.format("target")),
        "evidence_admissions": (
            "resource_versions",
            "lane='evidence' AND resource_scheme || ':' || resource_id IN (SELECT value FROM addresses)",
        ),
        "x_post_capture_admissions": ("x_post_capture_admissions", f"capture_id IN {CAPTURES}"),
        "device_visits": (
            """workspace_sessions w CROSS JOIN LATERAL jsonb_array_elements(w.state->'panes') pane
                CROSS JOIN LATERAL jsonb_array_elements(
                    jsonb_build_array(pane->'current_visit') || (pane #> '{history,back}') || (pane #> '{history,forward}')
                ) visit""",
            """split_part(split_part(visit->>'href','?',1),'#',1) IN (
            SELECT '/media/' || id FROM refs WHERE scheme='media'
            UNION SELECT '/x/captures/' || id FROM refs WHERE scheme='x_capture')""",
        ),
    }
    # Only the fixed table and column expressions above contribute SQL text.
    query = sql.SQL(
        cast(
            LiteralString,
            AFFECTED
            + " UNION ALL ".join(
                f"SELECT '{name}' AS store,count(*) AS rows FROM {table} WHERE {where}"
                for name, (table, where) in stores.items()
            ),
        )
    )
    report(
        "affected_stores",
        stores={r["store"]: r["rows"] for r in db.execute(query, {"changed": changed})},
    )
    pins: Counter[str] = Counter()
    for row in db.execute(
        sql.SQL(
            AFFECTED
            + """
        SELECT m.media_id, EXISTS (SELECT FROM parts_changed p JOIN media_parts s ON s.media_id=p.media_id
            WHERE s.source_media_id=m.media_id) AS pinned
        FROM media_changed m ORDER BY m.media_id
    """
        ),
        {"changed": changed},
    ):
        report("changed_media", **row)
        pins["pinned" if row["pinned"] else "unpinned"] += 1
    report("changed_media_counts", pinned=pins["pinned"], unpinned=pins["unpinned"])
    for row in db.execute(
        sql.SQL(
            AFFECTED
            + """
        SELECT account_id,manifest_id,scope FROM pin_manifests JOIN pin_scopes USING(account_id,scope)
        WHERE dependencies ?| ARRAY(SELECT value FROM addresses)
        ORDER BY account_id,manifest_id
    """
        ),
        {"changed": changed},
    ):
        report("server_manifest", **row)


def count_passages(db: psycopg.Connection[DictRow]) -> None:
    outcomes: Counter[tuple[str, bool, bool]] = Counter()
    for row in db.execute("""
        SELECT 'authored_passages' AS store,account_id,anchor_id AS id,state->>'source_ref' AS source,
            state->>'normalized_exact' AS exact,state->>'prefix' AS prefix,state->>'suffix' AS suffix
        FROM authored_passages
        UNION ALL
        SELECT 'passage_anchors',user_id,id::text,owner_scheme || ':' || owner_id,
            selector #>> '{quote,exact}', selector #>> '{quote,prefix}', selector #>> '{quote,suffix}'
        FROM passage_anchors
        ORDER BY store,id
    """):
        quote = (row["exact"] or "", row["prefix"] or "", row["suffix"] or "")
        identity = rule.passage_id(str(row["account_id"]), row["source"], *quote) == row["id"]
        normal = all(rule.normalize(value).text == value for value in quote)
        outcomes[row["store"], identity, normal] += 1
        if not identity or not normal:
            report("passage", store=row["store"], id=row["id"], id_matches=identity, normal=normal)
    report(
        "passages",
        counts=[
            dict(store=s, id_matches=i, normal=n, count=c)
            for (s, i, n), c in sorted(outcomes.items())
        ],
    )


def count_anchors(db: psycopg.Connection[DictRow]) -> None:
    outcomes: Counter[str] = Counter()
    media_id = capture_id = None
    sources: list[rule.Source] = []
    fragments: list[UUID] = []
    scope = text_scope_rows_sql("SELECT %(media)s::uuid AS media_id")
    with db.cursor("recanonicalize_anchors") as cursor:
        cursor.execute("""
            SELECT a.*,h.anchor_media_id,f.x_post_capture_id,h.exact,h.prefix,h.suffix
            FROM highlight_fragment_anchors a JOIN highlights h ON h.id=a.highlight_id
            JOIN fragments f ON f.id=a.fragment_id
            ORDER BY h.anchor_media_id,f.x_post_capture_id,a.highlight_id
        """)
        for row in cursor:
            media, capture = row["anchor_media_id"], row["x_post_capture_id"]
            if (media, capture) != (media_id, capture_id) or not sources:
                media_id, capture_id = media, capture
                if media is not None:
                    rows = db.execute(
                        sql.SQL(
                            cast(
                                LiteralString,
                                f"""
                        SELECT f.id,f.canonical_text,s.start_offset,s.end_offset
                        FROM ({scope}) s JOIN fragments f ON f.id=s.fragment_id
                        ORDER BY s.fragment_idx,f.id,s.start_offset
                    """,
                            )
                        ),
                        {"media": media},
                    )
                else:
                    rows = db.execute(
                        """
                        SELECT id,canonical_text,0 AS start_offset,char_length(canonical_text) AS end_offset
                        FROM fragments WHERE x_post_capture_id=%s ORDER BY idx,id
                    """,
                        (capture,),
                    )
                fragments, sources = [], []
                for item in rows:
                    text, start, end = (
                        item["canonical_text"],
                        item["start_offset"],
                        item["end_offset"],
                    )
                    if item["id"] not in fragments:
                        fragments.append(item["id"])
                    sources.append(
                        rule.Source(
                            text=text[start:end],
                            fragment=fragments.index(item["id"]),
                            base=start,
                            start_cut=start > 0,
                            end_cut=end < len(text),
                        )
                    )
            hint = (
                rule.Span(
                    fragment=fragments.index(row["fragment_id"]),
                    start=row["start_offset"],
                    end=row["end_offset"],
                )
                if row["fragment_id"] in fragments
                else None
            )
            placed = rule.place(sources, hint, row["exact"], row["prefix"], row["suffix"])
            outcome = type(placed).__name__.split(".")[-1]
            outcomes[outcome] += 1
            if isinstance(placed, rule.Placed.ONE):
                found = placed[0]
                report(
                    "anchor",
                    id=row["highlight_id"],
                    placement=outcome,
                    fragment=fragments[found.fragment],
                    start=found.start,
                    end=found.end,
                )
            else:
                report("anchor", id=row["highlight_id"], placement=outcome)
    report("anchors", counts=outcomes)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database-url", required=True)
    args = parser.parse_args()
    url = args.database_url.replace("postgresql+psycopg://", "postgresql://", 1)
    with psycopg.Connection[DictRow].connect(url, row_factory=dict_row) as db:
        db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        assert db.execute("SHOW transaction_read_only").fetchone() == {
            "transaction_read_only": "on"
        }
        report("transaction", isolation="repeatable read", read_only=True)
        changed = count_fragments(db)
        rows_touching(db, changed)
        count_passages(db)
        count_anchors(db)


if __name__ == "__main__":
    main()
