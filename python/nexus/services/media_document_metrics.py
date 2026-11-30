"""Stored word-count and pdf page-count projections for canonical media text."""

from __future__ import annotations

from nexus.services.media_text_scope import x_capture_scope_rows_sql


def pdf_pages_sql(media_alias: str) -> str:
    """The PDF owner's page count, including pages without extracted text."""
    return f"""coalesce(nullif({media_alias}.page_count, 0), (
        SELECT count(DISTINCT p.page_number) FROM pdf_page_text_spans p
        WHERE p.media_id = {media_alias}.id))"""


def media_word_count_rows_sql() -> str:
    """Count displayed source occurrences, using stored fragment counts.

    X composition has one primary level and one context level. Reply parents
    already in a thread link to that primary occurrence instead of repeating it.
    Ordinary wrappers include only their placed X slots, including repetitions.
    """
    return f"""
        WITH displayed_fragments AS (
            SELECT f.media_id, f.canonical_text_word_count AS words FROM fragments f
            WHERE f.media_id IS NOT NULL
            UNION ALL
            SELECT x.reading_media_id, f.canonical_text_word_count
            FROM ({x_capture_scope_rows_sql("SELECT id AS media_id FROM media")}) x
            JOIN fragments f ON f.id=x.fragment_id
        )
        SELECT m.id AS media_id,
               CASE
                   WHEN m.kind IN ('web_article', 'epub') THEN COALESCE((
                       SELECT SUM(f.words)
                       FROM displayed_fragments f WHERE f.media_id = m.id
                   ), 0)
                   WHEN m.kind = 'text_part' THEN (SELECT p.word_count FROM media_parts p WHERE p.media_id=m.id)::bigint
                   WHEN m.kind = 'pdf' THEN m.plain_text_word_count::bigint
                   ELSE NULL
               END AS word_count
        FROM media m
    """
