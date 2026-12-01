"""Prompt and read bodies of resource refs: one loader per scheme owns its SQL and its
display strings. Visibility is the item gate's (``items.visible_refs``): a loader reads
only refs it admitted, so a missing, forbidden or unknown ref hydrates as ``missing``
and this layer never raises. Writes reject invisible endpoints through
:func:`assert_ref_visible`. A highlight reads through its reading owner
(``locations.media_passages``): a piece-only reader sees its piece's title and context
clipped to the piece, never neighbouring source text.
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.errors import ApiErrorCode, NotFoundError
from nexus.services import library_entries, library_listing
from nexus.services.contributor_credits import (
    media_author_credits_join_sql,
    media_author_names_agg_sql,
)
from nexus.services.media_read_map import READ_DOCUMENT_MAX_CHARS, DocumentTooLarge
from nexus.services.notes import page_title_sql
from nexus.services.resource_graph.refs import ResourceRef, ResourceScheme
from nexus.services.resource_items.items import ref_visible, visible_refs
from nexus.services.resource_items.locations import captured_quote, media_passages


@dataclass(frozen=True)
class ResolvedQuote:
    exact: str
    prefix: str
    suffix: str
    source_label: str | None
    annotation: str | None


@dataclass(frozen=True)
class ResolvedResource:
    """One hydrated ref: presentation for prompts and UI, body for the read tool."""

    uri: str
    label: str
    prompt_fallback: str = ""
    quote: ResolvedQuote | None = None
    missing: bool = False
    body: str | None = None
    title: str | None = None


def resolve_ref(db: Session, *, viewer_id: UUID, ref: ResourceRef) -> ResolvedResource:
    return resolve_refs(db, viewer_id=viewer_id, refs=[ref])[0]


def resolve_refs(
    db: Session, *, viewer_id: UUID, refs: Sequence[ResourceRef]
) -> list[ResolvedResource]:
    loaded = load_resource_batch(db, refs, viewer_id=viewer_id)
    return [loaded[ref.uri] for ref in refs]


def assert_ref_visible(db: Session, *, viewer_id: UUID, ref: ResourceRef) -> None:
    """Raise ``NotFoundError`` unless the viewer may see ``ref`` (the item gate)."""
    if ref.uri not in visible_refs(db, viewer_id=viewer_id, refs=[ref]):
        raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Resource not found")


def load_resource_batch(
    db: Session, refs: Sequence[ResourceRef], *, viewer_id: UUID
) -> dict[str, ResolvedResource]:
    """Hydrate each visible ref through its scheme's loader, keyed by ``ref.uri``."""
    out = {
        ref.uri: ResolvedResource(ref.uri, "(resource unavailable)", missing=True) for ref in refs
    }
    visible = visible_refs(db, viewer_id=viewer_id, refs=refs)
    out.update(_load_visible(db, [ref for ref in refs if ref.uri in visible], viewer_id=viewer_id))
    return out


ORACLE_BODY_SQL = """'Question: '||question_text
            ||CASE WHEN folio_motto IS NOT NULL AND folio_motto<>'' THEN E'\\nMotto: '||folio_motto
                ||CASE WHEN folio_motto_gloss IS NOT NULL AND folio_motto_gloss<>'' THEN ' — '||folio_motto_gloss ELSE '' END ELSE '' END
            ||CASE WHEN argument_text IS NOT NULL AND argument_text<>'' THEN E'\\nArgument: '||argument_text ELSE '' END
            ||CASE WHEN interpretation_text IS NOT NULL AND interpretation_text<>'' THEN E'\\n\\nInterpretation:\\n'||interpretation_text ELSE '' END"""


def read_resource(db: Session, *, viewer_id: UUID, ref: ResourceRef) -> ResolvedResource:
    """An exact tool body, authorized and measured before its loader hydrates it."""
    if not ref_visible(db, viewer_id=viewer_id, ref=ref):
        return ResolvedResource(ref.uri, "(resource unavailable)", missing=True)
    if ref.scheme == "highlight":
        size_sql = "SELECT char_length(exact) FROM highlights WHERE id=:id"
    elif ref.scheme == "page":
        size_sql = f"SELECT char_length({page_title_sql('p')}) FROM pages p WHERE id=:id"
    elif ref.scheme == "oracle_reading":
        size_sql = f"SELECT char_length({ORACLE_BODY_SQL}) FROM oracle_readings WHERE id=:id"
    else:
        sql, _ = _LOADERS[ref.scheme]
        body = "exact" if ref.scheme == "passage_anchor" else "body"
        size_sql = f"SELECT char_length({body}) FROM ({sql}) resource"
    size = db.scalar(
        text(size_sql),
        {"id": ref.id, "ids": [ref.id], "viewer_id": viewer_id},
    )
    if size is not None and size > READ_DOCUMENT_MAX_CHARS:
        raise DocumentTooLarge(ref.uri)
    if ref.scheme == "highlight":
        from nexus.schemas.resource_evidence import CapturedQuote
        from nexus.services.reader_excerpts import quote_parts, read_captures
        from nexus.services.resource_items.evidence import read_evidence

        author_id = db.scalar(text("SELECT user_id FROM highlights WHERE id=:id"), {"id": ref.id})
        if author_id == viewer_id:
            raw = read_captures(db, [ref.uri])[ref.uri]["capture"]["value"]
            quote = CapturedQuote(
                excerpt=raw["excerpt"],
                exact=raw["quote_exact"],
                prefix=raw["prefix"],
                suffix=raw["suffix"],
                color=None,
            )
        else:
            evidence = read_evidence(db, viewer_id=viewer_id, ref=ref)
            assert evidence.quote is not None
            quote = evidence.quote
        parts = quote_parts(quote)
        resolved = ResolvedQuote(parts.exact, parts.prefix, parts.suffix, None, None)
        return ResolvedResource(ref.uri, "Highlight", quote=resolved)
    return load_visible_resource(db, viewer_id=viewer_id, ref=ref)


def load_visible_resource(db: Session, *, viewer_id: UUID, ref: ResourceRef) -> ResolvedResource:
    """Hydrate one ref after the caller proved its visibility in this snapshot."""
    return _load_visible(db, [ref], viewer_id=viewer_id)[ref.uri]


def _load_visible(
    db: Session, refs: Sequence[ResourceRef], *, viewer_id: UUID
) -> dict[str, ResolvedResource]:
    """Load identities admitted by the caller; no nested presentation/visibility read."""
    out: dict[str, ResolvedResource] = {}
    for scheme in dict.fromkeys(ref.scheme for ref in refs):
        group = {ref.id: ref for ref in refs if ref.scheme == scheme}
        if not group:
            continue
        ids = list(group)
        if scheme == "media":
            found = _media(db, ids)
        elif scheme == "library":
            found = _library(db, ids, viewer_id)
        elif scheme == "highlight":
            found = _highlight(db, ids, viewer_id)
        else:
            sql, build = _LOADERS[scheme]
            rows = db.execute(text(sql), {"ids": ids, "viewer_id": viewer_id})
            found = [build(group[row.id], row) for row in rows]
        out.update({item.uri: item for item in found})
    return out


def parent_media_id_for_read_pointer(
    db: Session, *, scheme: ResourceScheme, resource_id: UUID
) -> UUID | None:
    """The parent media of a fragment, or of a media-owned evidence span or chunk; a
    note-owned row has none."""
    sql = {
        "fragment": "SELECT media_id FROM fragments WHERE id = :id",
        "evidence_span": "SELECT owner_id FROM evidence_spans"
        " WHERE id = :id AND owner_kind = 'media'",
        "content_chunk": "SELECT owner_id FROM content_chunks"
        " WHERE id = :id AND owner_kind = 'media'",
    }.get(scheme)
    return None if sql is None else db.scalar(text(sql), {"id": resource_id})


def _first_line(body: str) -> str:
    return next((line.strip()[:200] for line in body.splitlines() if line.strip()), "")


def _read(ref: ResourceRef, label: str, body: str, title: str | None = None) -> ResolvedResource:
    return ResolvedResource(
        ref.uri,
        label,
        prompt_fallback=f'nexus__resource__read("{ref.uri}")',
        body=body,
        title=title,
    )


def _media(db: Session, ids: list[UUID]) -> list[ResolvedResource]:
    rows = db.execute(
        text(f"""
        SELECT m.id, m.title, m.kind, {media_author_names_agg_sql()}
        FROM media m {media_author_credits_join_sql()}
        WHERE m.id = ANY(:ids)
        GROUP BY m.id, m.title, m.kind
        """),
        {"ids": ids},
    )
    return [
        ResolvedResource(
            f"media:{row.id}",
            f"{row.title} by {row.authors}" if row.authors else str(row.title),
            prompt_fallback=row.kind,
            title=str(row.title),
        )
        for row in rows
    ]


def _library(db: Session, ids: list[UUID], viewer_id: UUID) -> list[ResolvedResource]:
    rows = db.execute(
        text("""
        SELECT l.id, l.name, l.is_default, l.owner_user_id = :viewer_id AS own
        FROM libraries l WHERE l.id = ANY(:ids)
        """),
        {"ids": ids, "viewer_id": viewer_id},
    ).all()
    # Only the viewer's own Default counts its virtual root inventory; it presents as "All".
    counts = library_entries.count_entries_by_library(
        db, [row.id for row in rows if not (row.is_default and row.own)]
    )
    out = []
    for row in rows:
        if row.is_default and row.own:
            count = library_listing.count_default_root_inventory(
                db, viewer_id=viewer_id, library_id=row.id
            )
        else:
            count = counts.get(row.id, 0)
        name = "All" if row.is_default else str(row.name)
        uri = f"library:{row.id}"
        out.append(
            ResolvedResource(
                uri,
                name,
                prompt_fallback=f"{name} ({count} items)"
                if count
                else name or f'nexus__search(scopes=["{uri}"], query=...)',
                title=name,
            )
        )
    return out


def _highlight(db: Session, ids: list[UUID], viewer_id: UUID) -> list[ResolvedResource]:
    passages = media_passages(
        db, viewer_id=viewer_id, refs=[ResourceRef("highlight", id_) for id_ in ids]
    )
    owners = {
        row.id: row
        for row in db.execute(
            text(f"""
            SELECT m.id, m.title, {media_author_names_agg_sql()}
            FROM media m {media_author_credits_join_sql()}
            WHERE m.id = ANY(:ids)
            GROUP BY m.id, m.title
            """),
            {
                "ids": list(
                    {
                        passage.owner.id
                        for passage in passages.values()
                        if passage.owner.scheme == "media"
                    }
                ),
                "viewer_id": viewer_id,
            },
        )
    }
    fragments = load_resource_batch(
        db,
        [passage.owner for passage in passages.values() if passage.owner.scheme == "fragment"],
        viewer_id=viewer_id,
    )
    from nexus.services.highlights import read_highlight_annotations

    annotations = read_highlight_annotations(db, viewer_id=viewer_id, highlight_ids=ids)
    retained = {
        row.id: row
        for row in db.execute(
            text(
                "SELECT id,exact,prefix,suffix FROM highlights WHERE id=ANY(:ids) AND user_id=:viewer AND authored_visible"
            ),
            {"ids": ids, "viewer": viewer_id},
        )
    }
    from nexus.schemas.reader_excerpts import ExcerptBody
    from nexus.services.reader_excerpts import text_parts

    quoted = list(passages.items())
    literal = dict(
        zip(
            (ref for ref, _ in quoted),
            text_parts(
                [
                    ExcerptBody.model_validate(
                        captured_quote(passage).excerpt.model_dump(
                            exclude={"source_extent", "truncated_before", "truncated_after"}
                        )
                    )
                    for _, passage in quoted
                ]
            ),
            strict=True,
        )
    )
    out = []
    for id_ in ids:
        uri = f"highlight:{id_}"
        passage = passages.get(uri)
        if passage is None:
            row = retained.get(id_)
            if row is not None:
                quote = ResolvedQuote(
                    row.exact,
                    row.prefix,
                    row.suffix,
                    None,
                    annotations[id_].body_text if id_ in annotations else None,
                )
                out.append(ResolvedResource(uri, "Highlight", quote=quote))
            continue
        if passage.owner.scheme == "fragment":
            owner = fragments[passage.owner.uri]
            if owner.missing:
                continue
            source = f"“{owner.title}”"
        else:
            owner = owners[passage.owner.id]
            source = f"“{owner.title}” by {owner.authors}" if owner.authors else f"“{owner.title}”"
        parts = literal[uri]
        quote = ResolvedQuote(
            exact=parts.exact,
            prefix=parts.prefix,
            suffix=parts.suffix,
            source_label=source,
            annotation=annotations[id_].body_text if id_ in annotations else None,
        )
        out.append(
            ResolvedResource(
                uri,
                f"Highlight in {source}",
                quote=quote,
            )
        )
    return out


def _owned_text(ref: ResourceRef, row: Any) -> ResolvedResource:
    """A span is labelled by its work and what tells it apart: its citation label, else
    its first line that is not the work's title. A chunk by its work and first line."""
    title = (
        str(row.title)
        if row.owner_kind in {"media", "fragment"}
        else "Annotation"
        if row.owner_kind == "highlight"
        else "Note"
    )
    passage = row.citation_label
    if ref.scheme == "content_chunk":
        label = f"{title} - chunk: {_first_line(row.body)[:80]}"
    elif passage and passage != title:
        label = f"{title} - {passage}"
    else:
        lines = (line.strip() for line in row.body.splitlines())
        distinct = next((line for line in lines if line and line != title), "")
        label = f"{title} - {distinct[:80]}" if distinct else title
    return _read(ref, label, row.body, title)


def _owned_text_sql(table: str, body: str, citation_label: str) -> str:
    return f"""
        SELECT t.id, t.owner_kind, t.{body} AS body,
            {citation_label} AS citation_label,
            COALESCE(m.title,c.payload #>> '{{content,author,name}}',c.payload->>'attribution_text',c.payload->>'parent_title','Captured post') AS title
        FROM {table} t LEFT JOIN media m ON m.id = t.owner_id AND t.owner_kind = 'media'
        LEFT JOIN fragments f ON f.id=t.owner_id AND t.owner_kind='fragment'
        LEFT JOIN x_post_captures c ON c.id=f.x_post_capture_id
        WHERE t.id = ANY(:ids)
    """


def _plain(ref: ResourceRef, label: str, body: str | None = None) -> ResolvedResource:
    return ResolvedResource(ref.uri, label, body=body, title=label)


def _page(ref: ResourceRef, row: Any) -> ResolvedResource:
    title = str(row.title)
    return _read(ref, title, title, title)


def _oracle_reading(ref: ResourceRef, row: Any) -> ResolvedResource:
    """The readable reading; its folio passages live on its citation edges."""
    question = str(row.question_text)
    lines = [f"Question: {question}"]
    if row.folio_motto:
        gloss = f" — {row.folio_motto_gloss}" if row.folio_motto_gloss else ""
        lines.append(f"Motto: {row.folio_motto}{gloss}")
    if row.argument_text:
        lines.append(f"Argument: {row.argument_text}")
    if row.interpretation_text:
        lines.append(f"\nInterpretation:\n{row.interpretation_text}")
    return ResolvedResource(
        ref.uri,
        f"Oracle reading: {_first_line(question)[:80]}",
        body="\n".join(lines),
        title=question,
    )


def _apparatus(ref: ResourceRef, row: Any) -> ResolvedResource:
    title = row.label or row.kind
    source = row.media_title
    return ResolvedResource(
        ref.uri,
        title + (f" in {source}" if source else ""),
        prompt_fallback=row.kind or f'nexus__resource__read("{ref.uri}")',
        body=row.body,
        title=title,
    )


# scheme -> (SQL over refs the item gate admitted, build); loaders hold no viewer predicate.
_LOADERS: dict[str, tuple[str, Callable[[ResourceRef, Any], ResolvedResource]]] = {
    "evidence_span": (
        _owned_text_sql("evidence_spans", "span_text", "t.citation_label"),
        _owned_text,
    ),
    "content_chunk": (_owned_text_sql("content_chunks", "chunk_text", "NULL"), _owned_text),
    "page": (
        f"SELECT p.id, {page_title_sql('p')} AS title FROM pages p WHERE p.id = ANY(:ids)",
        _page,
    ),
    "note_block": (
        "SELECT id, body_text AS body FROM note_blocks WHERE id = ANY(:ids)",
        lambda ref, row: _read(ref, _first_line(row.body)[:120] or "Note", row.body),
    ),
    "fragment": (
        """SELECT t.id, t.idx, t.canonical_text AS body,
            COALESCE(m.title,c.payload #>> '{content,author,name}',c.payload->>'attribution_text',c.payload->>'parent_title','Captured post') AS title
        FROM fragments t LEFT JOIN media m ON m.id = t.media_id
        LEFT JOIN x_post_captures c ON c.id=t.x_post_capture_id
        WHERE t.id = ANY(:ids)""",
        lambda ref, row: _read(
            ref, f"{row.title} — fragment {row.idx + 1}", row.body, str(row.title)
        ),
    ),
    "message": (
        "SELECT id, role, content AS body FROM messages WHERE id = ANY(:ids)",
        lambda ref, row: _read(ref, f"{row.role}: {row.body[:40]}".strip(), row.body),
    ),
    "oracle_reading": (
        """SELECT id, question_text, folio_motto, folio_motto_gloss,
            argument_text, interpretation_text
        FROM oracle_readings WHERE id = ANY(:ids)""",
        _oracle_reading,
    ),
    "oracle_passage_anchor": (
        # An anchor reads its current span or chunk, else its frozen quote (Q3).
        """SELECT a.id, a.display_label, s.title,
            COALESCE(es.span_text, cc.chunk_text, a.quote) AS body
        FROM oracle_passage_anchors a
        JOIN oracle_corpus_sources s ON s.id = a.corpus_source_id
        LEFT JOIN content_chunks cc ON cc.id = a.current_content_chunk_id
            AND a.resolution_status = 'resolved' AND cc.owner_id = s.media_id
        LEFT JOIN evidence_spans es ON es.id = a.current_evidence_span_id
            AND a.resolution_status = 'resolved' AND es.owner_id = s.media_id
        WHERE a.id = ANY(:ids)""",
        lambda ref, row: ResolvedResource(
            ref.uri,
            f"{row.title} — {row.display_label}",
            body=row.body,
            title=str(row.title),
        ),
    ),
    "external_snapshot": (
        "SELECT id, title, snippet AS body FROM resource_external_snapshots WHERE id = ANY(:ids)",
        lambda ref, row: _plain(ref, str(row.title), row.body),
    ),
    "contributor": (
        "SELECT id, display_name FROM contributors WHERE id = ANY(:ids)",
        lambda ref, row: _plain(ref, str(row.display_name)),
    ),
    "podcast": (
        "SELECT id, title, description FROM feeds WHERE kind='podcast' AND id = ANY(:ids)",
        lambda ref, row: _plain(ref, str(row.title), row.description),
    ),
    "feed": (
        "SELECT id, title, description FROM feeds WHERE kind='article' AND id=ANY(:ids)",
        lambda ref, row: _plain(ref, str(row.title), row.description),
    ),
    "reader_apparatus_item": (
        """SELECT rai.id, rai.kind, rai.label, COALESCE(rai.body_text, '') AS body,
            m.title AS media_title
        FROM reader_apparatus_items rai JOIN media m ON m.id = rai.media_id
        WHERE rai.id = ANY(:ids)""",
        _apparatus,
    ),
    "passage_anchor": (
        """SELECT id, COALESCE(selector #>> '{quote,exact}', '') AS exact
        FROM passage_anchors WHERE id = ANY(:ids)""",
        lambda ref, row: _read(ref, _first_line(row.exact)[:120] or "Passage", row.exact),
    ),
}
