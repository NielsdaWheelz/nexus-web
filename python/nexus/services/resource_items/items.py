"""Batched resource previews and the one viewer gate.

``_admitted_rows`` selects only what the viewer may see: it is the visibility verdict for items,
actions, writes (``visible_refs``) and prompt bodies (graph.resolve reads only refs it
admits; I2). Authored pages, notes and highlights admit only ``authored_visible`` rows,
a note's chunks and spans live with its body, and a passage outlives its note. SQL bounds
previews except prefix context, whose tail needs full grapheme context. Live media uses
one canonical summary batch; narrow source attribution keeps its own projection. One
query per scheme, plus summary and source-credit batches, avoids recursive reads.
Hydration returns its authorized passage facts with the rows; activation reuses them
within the same viewer, reading context and read snapshot. A media that disappears during
summary hydration becomes unavailable before routing, so neither its old title nor a live
activation escapes. One indexed canonical ownership batch marks the viewer's authored
identities, including hidden ones; readable peer highlights remain remotely owned.
"""

from __future__ import annotations

import hashlib
import json
from collections import deque
from collections.abc import Mapping, Sequence
from typing import Any, assert_never, cast
from uuid import UUID

import regex
from pydantic import Field
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.auth.permissions import (
    feed_catalog_ids_sql,
    highlight_readability_sql,
    requested_media_ids_cte_sql,
)
from nexus.schemas.contributor_credit import ContributorCreditOut
from nexus.schemas.highlight_color import HighlightColor
from nexus.schemas.media_summary import MediaSummaryOut
from nexus.schemas.reader_excerpts import (
    ExcerptMode,
    ExcerptPreview,
    ExcerptProjection,
)
from nexus.schemas.resource_evidence import LocationQuote
from nexus.schemas.resource_items import (
    ExcerptOut,
    ImagesResourceBodyOut,
    MediaResourceBodyOut,
    MessageMetadataOut,
    NamedResourceBodyOut,
    PassageResourceBodyOut,
    ProseResourceBodyOut,
    ReferenceResourceBodyOut,
    ResourceActivationOut,
    ResourceBodyOut,
    ResourceItemOut,
    ResourcePreviewOut,
    SourceAttributionOut,
)
from nexus.schemas.retrieval import retrieval_locator_json
from nexus.services.authored.process import session_runner
from nexus.services.contributor_credits import (
    load_contributor_credits_for_media,
    load_contributor_credits_for_podcasts,
)
from nexus.services.media import media_summaries
from nexus.services.notes import page_title_sql
from nexus.services.reader_excerpts import (
    plain_excerpt,
    project_excerpts,
    read_captures,
    text_parts,
)
from nexus.services.resource_graph.liveness import ref_live_sql
from nexus.services.resource_graph.refs import ResourceRef, ResourceScheme, assert_resource_ref
from nexus.services.resource_items.capabilities import capability
from nexus.services.resource_items.locations import (
    CurrentPassage,
    ScopedMediaPassage,
    canonical_source_quote,
    presentation_passages,
)
from nexus.services.resource_items.routing import (
    activations_from_resolved_passages,
)

RESOURCE_UNAVAILABLE_LABEL = "Resource unavailable"
_VISIBLE = f"({requested_media_ids_cte_sql()})"


def excerpt(value: str, limit: int = 600, *, tail: bool = False) -> ExcerptOut:
    """Codepoint budget, never bisect a grapheme. Flags describe removed text.

    Prefix iteration stops at the budget. Tails retain bounded spans but segment
    forward through the source: Unicode boundaries can depend on earlier text.
    """
    if len(value) <= limit:
        return ExcerptOut(text=value, truncated_before=False, truncated_after=False)
    if tail:
        # Skip whole grapheme blocks in the regex engine; only retain the final
        # two block starts. Their suffix covers the budget, even across a block boundary.
        previous = last = 0
        for block in regex.finditer(rf"(?:\X){{1,{max(1024, limit)}}}", value):
            previous, last = last, block.start()
        spans: deque[tuple[int, int]] = deque()
        size = 0
        for match in regex.finditer(r"\X", value, pos=previous):
            start, end = match.span()
            spans.append((start, end))
            size += end - start
            while size > limit and spans:
                first, last = spans.popleft()
                size -= last - first
        clipped = value[spans[0][0] :] if spans else ""
    else:
        return excerpt_window(value, start=0, limit=limit)[1]
    return ExcerptOut(
        text=_trim_excerpt(clipped, tail=tail),
        truncated_before=tail,
        truncated_after=not tail,
    )


def excerpt_window(value: str, *, start: int, limit: int = 600) -> tuple[int, ExcerptOut]:
    """A literal prefix window, aligned backward to the containing source grapheme.

    Return its actual source start for native match offsets. Forward block scanning
    preserves contextual boundaries without copying or retaining the source suffix.
    """
    assert 0 <= start <= len(value)
    if 0 < start < len(value):
        block_start = 0
        seek_end = start + 1
        for block in regex.finditer(r"(?:\X){1,1024}", value, endpos=seek_end):
            block_start = block.start()
            if block.end() >= start:
                break
        for match in regex.finditer(r"\X", value, pos=block_start, endpos=seek_end):
            if match.end() > start:
                start = match.start()
                break
    end = start
    # The extra codepoint makes any artificially ended cluster exceed the budget.
    for match in regex.finditer(r"\X", value, pos=start, endpos=min(len(value), start + limit + 1)):
        if match.end() - start > limit:
            break
        end = match.end()
    clipped = value[start:end]
    truncated = end < len(value)
    return start, ExcerptOut(
        text=_trim_excerpt(clipped, tail=False) if truncated else clipped,
        truncated_before=start > 0,
        truncated_after=truncated,
    )


def _trim_excerpt(clipped: str, *, tail: bool) -> str:
    # Skip word trimming when whitespace shares a grapheme with adjacent text.
    boundary = regex.search(r"\s+\S*$", clipped) if not tail else regex.search(r"^\S*\s+", clipped)
    if boundary is not None and len(clipped) > 32:
        cut = boundary.start() if not tail else boundary.end()
        candidate = clipped[:cut] if not tail else clipped[cut:]
        if len(candidate) >= len(clipped) // 2 and (
            cut == 0 or any(match.end() == cut for match in regex.finditer(r"\X", clipped))
        ):
            return candidate
    return clipped


def passage_link_revision(
    owner: ResourceRef, quote: LocationQuote, locator: dict[str, Any] | None
) -> str | None:
    """Seal full link evidence even when the visible excerpt is truncated."""
    canonical = canonical_source_quote(quote, locator) if locator is not None else None
    if canonical is None:
        return None
    quote, locator = canonical
    proof = [
        owner.uri,
        quote.exact,
        quote.prefix or "",
        quote.suffix or "",
        retrieval_locator_json(locator),
    ]
    return hashlib.sha256(
        json.dumps(proof, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()


class _HydratedPassageBody(PassageResourceBodyOut):
    """Keep the disclosed view's marker text with this occurrence until serialization."""

    marker_text: str = Field(exclude=True)


def passage_body(
    projection: ExcerptProjection,
    color: HighlightColor | None = None,
    *,
    reading_ref: str | None = None,
    captured: bool = True,
    link_revision: str | None = None,
) -> _HydratedPassageBody:
    if projection.view.kind == "table_summary":
        marker_text = "table excerpt"
    else:
        assert projection.text_parts is not None
        marker_text = projection.text_parts.exact
    return _HydratedPassageBody(
        marker_text=marker_text,
        excerpt=projection.view,
        capture_revision=projection.capture_revision if captured else None,
        reading_ref=reading_ref,
        link_revision=link_revision,
        color=color,
    )


def passage_label(value: str) -> str:
    return excerpt(value, 120).text or "Passage"


def resource_items_out(
    db: Session,
    *,
    viewer_id: UUID,
    refs: Sequence[ResourceRef],
    reading_media_ids: Mapping[str, UUID] | None = None,
    excerpt_mode: ExcerptMode = "compact",
) -> list[ResourceItemOut]:
    items, _ = resource_items_with_passages(
        db,
        viewer_id=viewer_id,
        refs=refs,
        reading_media_ids=reading_media_ids,
        excerpt_mode=excerpt_mode,
    )
    return items


def resource_items_with_passages(
    db: Session,
    *,
    viewer_id: UUID,
    refs: Sequence[ResourceRef],
    reading_media_ids: Mapping[str, UUID] | None = None,
    excerpt_mode: ExcerptMode = "compact",
) -> tuple[list[ResourceItemOut], dict[str, ScopedMediaPassage]]:
    """Batch one reading per canonical ref; absent entries use authorized preference.

    A reading chooses presentation, never visibility or an additional audience.
    Each input occurrence retains its position. The passage map belongs to this
    viewer, per-ref reading and snapshot. Compact authored excerpts may omit structure.
    """
    if not refs:
        return [], {}
    requested = refs
    refs = list(dict.fromkeys(refs))
    resource_refs = [ref.uri for ref in refs if ref.scheme in ("note_block", "page", "highlight")]
    anchor_ids = [str(ref.id) for ref in refs if ref.scheme == "passage_anchor"]
    authored_by_viewer: set[str] = set()
    if resource_refs or anchor_ids:
        authored_by_viewer = set(
            db.scalars(
                text("""SELECT ref FROM authored_resources
                    WHERE account_id=:viewer AND ref=ANY(:refs)
                    UNION ALL
                    SELECT 'passage_anchor:' || anchor_id FROM authored_passages
                    WHERE account_id=:viewer AND anchor_id=ANY(:anchors)"""),
                {"viewer": viewer_id, "refs": resource_refs, "anchors": anchor_ids},
            )
        )
    rows, placements, passages = _presented_rows(
        db, viewer_id, refs, reading_media_ids=reading_media_ids, excerpt_mode=excerpt_mode
    )
    summaries = media_summaries(
        db,
        viewer_id=viewer_id,
        media_ids=[ref.id for ref in refs if ref.scheme == "media" and ref.uri in rows],
    )
    for ref in refs:
        if ref.scheme == "media" and ref.id not in summaries:
            rows.pop(ref.uri, None)
    missing = {ref.uri for ref in refs if ref.uri not in rows}
    activations = activations_from_resolved_passages(
        db, viewer_id=viewer_id, refs=refs, missing_ref_uris=missing, passages=placements
    )
    owner_refs = [
        assert_resource_ref(uri)
        for uri in dict.fromkeys(row["owner_ref"] for row in rows.values() if row.get("owner_ref"))
    ]
    source_rows = {ref.uri: rows[ref.uri] for ref in owner_refs if ref.uri in rows}
    additional_rows, source_placements, _ = _presented_rows(
        db, viewer_id, [ref for ref in owner_refs if ref.uri not in rows]
    )
    source_rows.update(additional_rows)
    source_placements.update(
        {ref.uri: placements[ref.uri] for ref in owner_refs if ref.uri in placements}
    )
    named_refs = [ref for ref in refs if ref.scheme == "podcast" and ref.uri not in missing]
    credits = _credits(db, [*named_refs, *(ref for ref in owner_refs if ref.uri in source_rows)])
    source_activations = activations_from_resolved_passages(
        db,
        viewer_id=viewer_id,
        refs=owner_refs,
        missing_ref_uris={ref.uri for ref in owner_refs if ref.uri not in source_rows},
        passages=source_placements,
    )
    sources = _source_attributions(owner_refs, source_rows, credits, source_activations)
    out: dict[str, ResourceItemOut] = {}
    for ref in refs:
        row = rows.get(ref.uri)
        out[ref.uri] = _resource_item_out(
            ref=ref,
            authored_by_viewer=ref.uri in authored_by_viewer,
            row=row,
            credits=credits.get(ref.uri),
            media_summary=summaries.get(ref.id) if ref.scheme == "media" else None,
            source=sources.get(row["owner_ref"]) if row and row.get("owner_ref") else None,
            activation=activations[ref.uri],
            reading_media_id=(reading_media_ids or {}).get(ref.uri),
        )
    return [out[ref.uri] for ref in requested], passages


def _resource_item_out(
    *,
    ref: ResourceRef,
    authored_by_viewer: bool,
    row: dict[str, Any] | None,
    credits: list[ContributorCreditOut] | None,
    media_summary: MediaSummaryOut | None,
    source: SourceAttributionOut | None,
    activation: ResourceActivationOut,
    reading_media_id: UUID | None,
) -> ResourceItemOut:
    body: ResourceBodyOut
    if row is None:
        body = NamedResourceBodyOut(
            title=RESOURCE_UNAVAILABLE_LABEL, image_url=None, media_kind=None, contributors=None
        )
        source = None
        label = RESOURCE_UNAVAILABLE_LABEL
        action_ref = ref.uri
    else:
        if ref.scheme == "media":
            assert media_summary is not None
            body = MediaResourceBodyOut(media_summary=media_summary)
        else:
            body = _body(row, credits)
        if source is not None and row.get("location_label"):
            source = source.model_copy(update={"location_label": row["location_label"]})
        if body.kind == "passage":
            projection = row["excerpt_projection"]
            label = (
                "table excerpt"
                if projection.view.kind == "table_summary"
                else passage_label(projection.text_parts.exact)
            )
        else:
            label = _body_label(body)
        action_ref = (
            (row.get("owner_ref") or ref.uri)
            if ref.scheme
            in (
                "fragment",
                "content_chunk",
                "evidence_span",
                "reader_apparatus_item",
                "oracle_passage_anchor",
            )
            else row.get("owner_ref", ref.uri)
            if ref.scheme == "highlight" and reading_media_id is not None
            else ref.uri
        )
    return ResourceItemOut(
        authored_by_viewer=authored_by_viewer,
        ref=ref.uri,
        action_ref=action_ref,
        label=label,
        preview=ResourcePreviewOut(body=body, source=source),
        activation=activation,
        missing=row is None,
    )


def resource_item_out(
    db: Session,
    *,
    viewer_id: UUID,
    ref: ResourceRef,
    reading_media_id: UUID | None = None,
    excerpt_mode: ExcerptMode = "compact",
    expected_capture_revision: str | None = None,
) -> ResourceItemOut:
    item = resource_items_out(
        db,
        viewer_id=viewer_id,
        refs=[ref],
        reading_media_ids={ref.uri: reading_media_id} if reading_media_id is not None else None,
        excerpt_mode=excerpt_mode,
    )[0]
    if excerpt_mode == "full" and not item.missing:
        from nexus.errors import ApiErrorCode, ConflictError

        body = item.preview.body
        if (
            body.kind != "passage"
            or expected_capture_revision is None
            or body.capture_revision != expected_capture_revision
        ):
            raise ConflictError(
                ApiErrorCode.E_RESOURCE_CONFLICT, "Excerpt changed; reload the resource"
            )
    return item


def visible_refs(db: Session, *, viewer_id: UUID, refs: Sequence[ResourceRef]) -> set[str]:
    """The uris of ``refs`` the viewer may see now."""
    rows, _, _ = _admitted_rows(db, viewer_id, refs)
    return set(rows)


def ref_visible(db: Session, *, viewer_id: UUID, ref: ResourceRef) -> bool:
    """Identity authority without presentation or body hydration.

    Native passages additionally require the evidence owner's disclosure proof
    before any of their words leave the system. A readable part does not authorize
    its whole canonical source. The prompt owner composes both checks.
    """
    return ref.uri in readable_identity_refs(db, viewer_id=viewer_id, refs=[ref])


def readable_identity_refs(
    db: Session, *, viewer_id: UUID, refs: Sequence[ResourceRef]
) -> set[str]:
    """Batch the identity gate, including native passages reached through a readable piece."""
    from nexus.services.media_text_scope import apparatus_scope_rows_sql, text_scope_rows_sql
    from nexus.services.x_source import readable_x_capture_ids_sql

    grouped: dict[ResourceScheme, list[UUID]] = {}
    for ref in refs:
        grouped.setdefault(ref.scheme, []).append(ref.id)
    allowed: set[str] = set()
    readings = requested_media_ids_cte_sql()
    captured = readable_x_capture_ids_sql()
    for scheme, ids in grouped.items():
        queries = []
        if scheme not in ("fragment", "oracle_passage_anchor"):
            queries.append(f"SELECT id FROM ({_query(scheme)}) visible")
        if scheme == "fragment":
            queries.append(f"""SELECT f.id FROM fragments f WHERE f.id=ANY(:ids) AND (
                f.x_post_capture_id IN ({captured}) OR EXISTS (SELECT 1 FROM ({text_scope_rows_sql(readings)}) scope
                WHERE scope.fragment_id=f.id AND scope.end_offset>scope.start_offset))""")
        elif scheme in ("content_chunk", "evidence_span"):
            table = "content_chunks" if scheme == "content_chunk" else "evidence_spans"
            queries.append(f"""SELECT t.id FROM {table} t WHERE t.id=ANY(:ids) AND (
                t.owner_kind='fragment' AND EXISTS (SELECT 1 FROM fragments f WHERE f.id=t.owner_id AND f.x_post_capture_id IN ({captured}))
                OR t.owner_kind='media' AND EXISTS (SELECT 1 FROM ({readings}) reading LEFT JOIN media_parts part ON part.media_id=reading.media_id
                    WHERE COALESCE(part.source_media_id,reading.media_id)=t.owner_id))""")
        elif scheme == "reader_apparatus_item":
            queries.append(
                f"""SELECT apparatus_item_id AS id FROM ({apparatus_scope_rows_sql(readings)}) scope WHERE apparatus_item_id=ANY(:ids)"""
            )
        elif scheme == "oracle_passage_anchor":
            queries.append(f"""SELECT a.id FROM oracle_passage_anchors a JOIN oracle_corpus_sources s ON s.id=a.corpus_source_id
                JOIN ({readings}) reading ON reading.media_id=s.media_id WHERE a.id=ANY(:ids)""")
        rows = db.scalars(text(" UNION ".join(queries)), {"ids": ids, "viewer_id": viewer_id})
        allowed.update(f"{scheme}:{id}" for id in rows)
    return allowed


def source_attributions(
    db: Session, *, viewer_id: UUID, refs: Sequence[ResourceRef]
) -> dict[str, SourceAttributionOut]:
    """Known current source metadata, only after the same viewer gate as resource rows."""
    rows, placements, _ = _presented_rows(db, viewer_id, refs)
    credits = _credits(db, [r for r in refs if r.uri in rows])
    activations = activations_from_resolved_passages(
        db,
        viewer_id=viewer_id,
        refs=refs,
        missing_ref_uris={r.uri for r in refs if r.uri not in rows},
        passages=placements,
    )
    return _source_attributions(refs, rows, credits, activations)


def _source_attributions(
    refs: Sequence[ResourceRef],
    rows: dict[str, dict[str, Any]],
    credits: dict[str, list[ContributorCreditOut]],
    activations: dict[str, ResourceActivationOut],
) -> dict[str, SourceAttributionOut]:
    return {
        ref.uri: SourceAttributionOut(
            ref=ref.uri,
            title=None
            if row.get("is_x_capture")
            else row.get("title") or _body_label(_body(row, None)),
            media_kind=row.get("media_kind"),
            contributors=credits.get(ref.uri),
            attribution_text=row.get("attribution_text"),
            location_label=None,
            activation=activations[ref.uri],
        )
        for ref in refs
        if (row := rows.get(ref.uri)) is not None
    }


def _credits(db: Session, refs: Sequence[ResourceRef]) -> dict[str, list[ContributorCreditOut]]:
    return {
        f"{scheme}:{id_}": values
        for scheme, loader in (
            ("media", load_contributor_credits_for_media),
            ("podcast", load_contributor_credits_for_podcasts),
        )
        for id_, values in loader(
            db, list({ref.id for ref in refs if ref.scheme == scheme})
        ).items()
    }


def _body(
    row: dict[str, Any], credits: list[ContributorCreditOut] | None, limit: int = 600
) -> ResourceBodyOut:
    kind = row.get("body_kind", "named")
    if kind == "passage":
        return passage_body(
            row["excerpt_projection"],
            cast(HighlightColor | None, row.get("color")),
            reading_ref=row.get("reading_ref"),
            link_revision=row.get("link_revision"),
            captured=row.get("captured", False),
        )
    if kind == "note":
        if row["embed_ref"] is not None:
            return ReferenceResourceBodyOut(
                target_ref=row["embed_ref"],
                field=row["embed_field"],
                label=excerpt(row["embed_label"], limit) if row.get("embed_label") else None,
            )
        prose = row.get("prose") or ""
        images = row.get("image_count", 0)
        if not prose and images:
            budget = limit
            alts: list[ExcerptOut | None] = []
            for alt in row.get("image_alts") or []:
                value = excerpt(alt, budget) if alt else None
                alts.append(value)
                budget -= len(value.text) if value else 0
            return ImagesResourceBodyOut(count=images, alts=alts)
        return ProseResourceBodyOut(
            excerpt=excerpt(prose, limit),
            message=None,
            format="code" if row["presentation"] == "code" else "plain",
            image_count=images,
        )
    if kind == "prose":
        return ProseResourceBodyOut(
            excerpt=excerpt(row.get("prose") or "", limit),
            message=MessageMetadataOut(
                role=row["role"], created_at=row["created_at"], status=row["status"]
            ),
            format="plain",
            image_count=0,
        )
    return NamedResourceBodyOut(
        title=row.get("title") or "Untitled",
        image_url=row.get("image_url"),
        media_kind=row.get("media_kind"),
        contributors=credits,
    )


def _body_label(body: ResourceBodyOut) -> str:
    match body.kind:
        case "media":
            return body.media_summary.title
        case "named":
            return body.title
        case "passage":
            return "Table excerpt" if body.excerpt.kind == "table_summary" else "Passage"
        case "prose":
            return body.excerpt.text[:120] or "Note"
        case "images":
            return "Image" if body.count == 1 else f"{body.count} images"
        case "reference":
            return body.label.text if body.label else "Embedded resource"
        case _ as unreachable:
            assert_never(unreachable)


def _admitted_rows(
    db: Session,
    viewer_id: UUID,
    refs: Sequence[ResourceRef],
    *,
    reading_media_ids: Mapping[str, UUID] | None = None,
    include_excerpts: bool = False,
) -> tuple[dict[str, dict[str, Any]], dict[str, CurrentPassage], dict[str, ScopedMediaPassage]]:
    """Admit requested resources through canonical reading and passage proofs."""
    out: dict[str, dict[str, Any]] = {}
    schemes: dict[ResourceScheme, None] = dict.fromkeys(ref.scheme for ref in refs)
    for scheme in schemes:
        ids = list({ref.id for ref in refs if ref.scheme == scheme})
        query = _query(scheme)
        for row in db.execute(text(query), {"ids": ids, "viewer_id": viewer_id}).mappings():
            out[f"{scheme}:{row['id']}"] = dict(row)
    current, passages = presentation_passages(
        db,
        viewer_id=viewer_id,
        refs=refs,
        reading_media_ids=reading_media_ids,
        include_excerpts=include_excerpts,
    )
    canonical_schemes = {
        "highlight",
        "fragment",
        "reader_apparatus_item",
        "content_chunk",
        "evidence_span",
        "oracle_passage_anchor",
        "passage_anchor",
    }
    for ref in refs:
        row = out.get(ref.uri)
        if ref.scheme in canonical_schemes and (
            ref.scheme in {"fragment", "reader_apparatus_item", "oracle_passage_anchor"}
            or ref.scheme == "highlight"
            and not (row is not None and row.get("owned"))
            or ref.scheme != "highlight"
            and row is not None
            and str(row.get("owner_ref", "")).startswith("media:")
        ):
            out.pop(ref.uri, None)
        passage = passages.get(ref.uri)
        if passage is not None:
            out[ref.uri] = {
                "id": ref.id,
                "body_kind": "passage",
                # Full matching/capture authority remains in passages. These rows
                # carry bounded display evidence, as their SQL producers do.
                "exact": passage.quote.exact[:601],
                "preview_omitted_after": len(passage.quote.exact) > 601,
                "prefix": passage.quote.prefix,
                "suffix": passage.quote.suffix,
                "color": passage.quote.color,
                "owner_ref": passage.owner.uri,
                "location_label": row.get("location_label") if row is not None else None,
                "excerpt_preview": row.get("excerpt_preview") if row is not None else None,
            }
    fragment_ids = [ref.id for ref in refs if ref.scheme == "fragment"]
    if fragment_ids:
        from nexus.services.x_source import readable_x_capture_ids_sql

        for row in db.execute(
            text(f"""
            SELECT f.id,f.canonical_text,c.source_revision_id,c.payload FROM fragments f
            JOIN x_post_captures c ON c.id=f.x_post_capture_id
            WHERE f.id=ANY(:ids) AND c.id IN ({readable_x_capture_ids_sql()})
        """),
            {"ids": fragment_ids, "viewer_id": viewer_id},
        ):
            uri = f"fragment:{row.id}"
            if uri not in out and row.canonical_text:
                continue
            out.setdefault(
                uri,
                {
                    "id": row.id,
                    "title": f"https://x.com/i/status/{row.source_revision_id}",
                    "owner_ref": uri,
                },
            )
            out[uri]["is_x_capture"] = True
            out[uri]["attribution_text"] = row.payload.get("attribution_text")
    return out, current, passages


def _presented_rows(
    db: Session,
    viewer_id: UUID,
    refs: Sequence[ResourceRef],
    *,
    reading_media_ids: Mapping[str, UUID] | None = None,
    excerpt_mode: ExcerptMode = "compact",
) -> tuple[dict[str, dict[str, Any]], dict[str, CurrentPassage], dict[str, ScopedMediaPassage]]:
    out, current, passages = _admitted_rows(
        db,
        viewer_id,
        refs,
        reading_media_ids=reading_media_ids,
        include_excerpts=excerpt_mode == "full",
    )
    captures = read_captures(
        db,
        [
            ref.uri
            for ref in refs
            if ref.uri in out
            and out[ref.uri].get("body_kind") == "passage"
            and not (
                excerpt_mode == "compact"
                and out[ref.uri].get("excerpt_preview") is not None
                and (
                    passages.get(ref.uri) is None
                    or passages[ref.uri].excerpt_scope in (None, {"kind": "capture"})
                )
            )
        ],
    )
    subjects = []
    requests = []
    for ref in refs:
        row = out.get(ref.uri)
        if row is None or row.get("body_kind") != "passage":
            continue
        passage = passages.get(ref.uri)
        # The compact preview can omit the changed words. Bind the actual scoped
        # owner, quote and locator that this displayed occurrence can materialize.
        proof = current.get(ref.uri)
        if proof is not None and capability(ref.scheme).link_mode == "materialize_passage":
            row["link_revision"] = passage_link_revision(proof.owner, proof.quote, proof.locator)
        if passage is not None:
            supplied = (reading_media_ids or {}).get(ref.uri)
            row["reading_ref"] = (
                passage.owner.uri
                if passage.owner.scheme == "media"
                else f"media:{supplied}"
                if supplied is not None
                else None
            )
        captured = captures.get(ref.uri)
        if (
            excerpt_mode == "compact"
            and row.get("excerpt_preview") is not None
            and (passage is None or passage.excerpt_scope in (None, {"kind": "capture"}))
        ):
            preview = ExcerptPreview.model_validate(row["excerpt_preview"])
            row["excerpt_projection"] = ExcerptProjection(
                view=preview.excerpt, text_parts=None, capture_revision=preview.capture_revision
            )
            row["captured"] = True
            continue
        if captured is None:
            if ref.scheme in ("highlight", "passage_anchor"):
                raise AssertionError(
                    "Canonical authored capture is missing"
                )  # justify-defect: v2 authored identities always retain their canonical capture.

            frozen = plain_excerpt(
                row.get("exact") or "",
                row.get("prefix"),
                None if row.get("preview_omitted_after") else row.get("suffix"),
            )
            captured = {
                "source_ref": row.get("owner_ref"),
                "capture": {
                    "kind": "passage",
                    "value": {
                        "quote_exact": row.get("exact") or "",
                        "publication": None,
                        "locator": None,
                        "excerpt": frozen.model_dump(mode="json"),
                    },
                },
            }
        row["captured"] = ref.uri in captures
        scope = (
            passage.excerpt_scope
            if passage is not None and passage.excerpt_scope is not None
            else {"kind": "capture"}
        )
        requests.append({**captured, "mode": excerpt_mode, "scope": scope})
        subjects.append(row)
    run = session_runner(db)
    for row, projection in zip(subjects, project_excerpts(requests, run=run), strict=True):
        if (
            not row["captured"]
            and row.get("preview_omitted_after")
            and projection.view.kind == "content"
        ):
            projection = projection.model_copy(
                update={
                    "view": projection.view.model_copy(
                        update={"selected_truncated_after": True, "omitted_after": True}
                    )
                }
            )
        row["excerpt_projection"] = projection
    bounded = [
        row
        for row in out.values()
        if row.get("excerpt_projection") is not None
        and row["excerpt_projection"].text_parts is None
        and row["excerpt_projection"].view.kind == "content"
    ]
    for row, parts in zip(
        bounded,
        text_parts([row["excerpt_projection"].view.body for row in bounded], run=run),
        strict=True,
    ):
        row["excerpt_projection"] = row["excerpt_projection"].model_copy(
            update={"text_parts": parts}
        )
    capture_fragments = [ref.id for ref in refs if ref.scheme == "fragment" and ref.uri in passages]
    if capture_fragments:
        for row in db.execute(
            text("""SELECT f.id,COALESCE(c.payload #>> '{content,author,name}',
                c.payload->>'attribution_text',c.payload->>'parent_title') AS title
                FROM fragments f JOIN x_post_captures c ON c.id=f.x_post_capture_id
                WHERE f.id=ANY(:ids)"""),
            {"ids": capture_fragments},
        ):
            if row.title:
                out[f"fragment:{row.id}"]["title"] = row.title
    return out, current, passages


def _query(scheme: ResourceScheme) -> str:
    if scheme == "external_snapshot":
        from nexus.services.resource_graph.citations import external_snapshot_visible_sql

        return f"SELECT s.id,s.title FROM resource_external_snapshots s WHERE s.id=ANY(:ids) AND {external_snapshot_visible_sql('s')}"
    return _QUERIES[scheme]


_NOTE_PARTS_SQL = """
    SELECT string_agg(CASE child->>'type' WHEN 'text' THEN child->>'text' WHEN 'hard_break' THEN E'\\n'
               WHEN 'resource_embed' THEN COALESCE(child #>> '{attrs,label}', child #>> '{attrs,resource_ref}')
               ELSE '' END, '' ORDER BY ordinal) AS prose,
           count(*) FILTER (WHERE child->>'type' = 'image') AS image_count,
           (array_agg(left(child #>> '{attrs,alt}', 601) ORDER BY ordinal) FILTER (WHERE child->>'type' = 'image'))[1:3] AS image_alts
    FROM jsonb_array_elements(COALESCE(n.body_pm_json->'content', '[]'::jsonb)) WITH ORDINALITY t(child, ordinal)
"""


_PASSAGE_LIVE = ref_live_sql("'passage_anchor'", "pa.id")
# A body consisting of exactly one resource embed presents that resource standalone.
_SOLE_EMBED = """jsonb_array_length(COALESCE(n.body_pm_json->'content', '[]'::jsonb)) = 1
    AND n.body_pm_json #>> '{content,0,type}' = 'resource_embed'"""
_NOTE_SQL = f"""
SELECT n.id, 'note' AS body_kind, n.body_pm_json #>> '{{attrs,presentation}}' AS presentation,
       left(COALESCE(parts.prose, ''), 601) AS prose, COALESCE(parts.image_count, 0) AS image_count,
       parts.image_alts,
       CASE WHEN {_SOLE_EMBED} THEN n.body_pm_json #>> '{{content,0,attrs,resource_ref}}' END AS embed_ref,
       CASE WHEN {_SOLE_EMBED} THEN n.body_pm_json #>> '{{content,0,attrs,field}}' END AS embed_field,
       CASE WHEN {_SOLE_EMBED} THEN left(n.body_pm_json #>> '{{content,0,attrs,label}}', 601) END AS embed_label
FROM note_blocks n LEFT JOIN LATERAL ({_NOTE_PARTS_SQL}) parts ON TRUE
WHERE n.id = ANY(:ids) AND n.user_id = :viewer_id AND n.authored_visible
"""

_QUERIES = {
    "media": f"SELECT id, title, kind AS media_kind FROM media WHERE id = ANY(:ids) AND id IN {_VISIBLE}",
    "library": "SELECT l.id, CASE WHEN l.is_default THEN 'All' ELSE l.name END AS title FROM libraries l WHERE l.id = ANY(:ids) AND EXISTS (SELECT 1 FROM memberships ms WHERE ms.library_id = l.id AND ms.user_id = :viewer_id)",
    "page": f"SELECT p.id, {page_title_sql('p')} AS title FROM pages p WHERE p.id = ANY(:ids) AND p.user_id = :viewer_id AND p.authored_visible",
    "note_block": _NOTE_SQL,
    "message": "SELECT m.id, 'prose' AS body_kind, left(m.content, 601) AS prose, m.role, m.created_at, m.status FROM messages m WHERE m.id = ANY(:ids) AND m.owner_user_id = :viewer_id AND m.status != 'pending'",
    "podcast": "SELECT id, title, image_url FROM feeds WHERE kind='podcast' AND id = ANY(:ids)",
    "feed": f"SELECT id, title, image_url FROM feeds WHERE kind='article' AND id=ANY(:ids) AND id IN ({feed_catalog_ids_sql()})",
    "contributor": "SELECT id, display_name AS title FROM contributors WHERE id = ANY(:ids)",
    "oracle_reading": "SELECT id, left(question_text, 601) AS title FROM oracle_readings WHERE id = ANY(:ids) AND user_id = :viewer_id",
    "highlight": f"SELECT h.id, h.user_id=:viewer_id AS owned, 'passage' AS body_kind, left(h.exact,601) AS exact, right(h.prefix,49) AS prefix, left(h.suffix,49) AS suffix, h.color, h.excerpt_preview, 'media:' || h.anchor_media_id AS owner_ref FROM highlights h WHERE h.id = ANY(:ids) AND ((h.user_id=:viewer_id AND h.authored_visible) OR {highlight_readability_sql('h')})",
    "fragment": f"SELECT id, 'passage' AS body_kind, left(canonical_text,601) AS exact, 'media:' || media_id AS owner_ref FROM fragments WHERE id = ANY(:ids) AND media_id IN {_VISIBLE}",
    "passage_anchor": f"SELECT pa.id, 'passage' AS body_kind, left(pa.selector #>> '{{quote,exact}}',601) AS exact, right(pa.selector #>> '{{quote,prefix}}',49) AS prefix, left(pa.selector #>> '{{quote,suffix}}',49) AS suffix, pa.excerpt_preview, pa.owner_scheme || ':' || pa.owner_id AS owner_ref FROM passage_anchors pa WHERE pa.id = ANY(:ids) AND pa.user_id = :viewer_id AND {_PASSAGE_LIVE}",
    "reader_apparatus_item": f"SELECT t.id, 'passage' AS body_kind, left(COALESCE(t.body_text,t.label,''),601) AS exact, t.label AS location_label, 'media:' || t.media_id AS owner_ref FROM reader_apparatus_items t JOIN reader_apparatus_states s ON s.id = t.state_id WHERE t.id = ANY(:ids) AND s.status IN ('ready','partial') AND t.media_id IN {_VISIBLE}",
    "oracle_passage_anchor": "SELECT a.id, 'passage' AS body_kind, left(a.quote,601) AS exact, a.display_label AS location_label, 'media:' || s.media_id AS owner_ref FROM oracle_passage_anchors a JOIN oracle_corpus_sources s ON s.id = a.corpus_source_id WHERE a.id = ANY(:ids)",
}
for _scheme, _table, _body_column in (
    ("evidence_span", "evidence_spans", "span_text"),
    ("content_chunk", "content_chunks", "chunk_text"),
):
    _QUERIES[
        _scheme
    ] = f"""SELECT t.id, 'passage' AS body_kind, left(t.{_body_column},601) AS exact,
        t.owner_kind || ':' || t.owner_id AS owner_ref
        FROM {_table} t LEFT JOIN note_blocks nb ON nb.id = t.owner_id AND t.owner_kind = 'note_block'
        LEFT JOIN highlights h ON h.id=t.owner_id AND t.owner_kind='highlight'
        LEFT JOIN content_index_states cis ON cis.owner_kind=t.owner_kind AND cis.owner_id=t.owner_id
        WHERE t.id = ANY(:ids) AND ((t.owner_kind = 'media' AND t.owner_id IN {_VISIBLE})
          OR (t.owner_kind = 'note_block' AND nb.user_id = :viewer_id AND nb.authored_visible)
          OR (t.owner_kind='highlight' AND h.user_id=:viewer_id AND h.authored_visible
              AND h.annotation_body_pm_json IS NOT NULL AND cis.lexical_revision=cis.revision))"""


def preview_text(item: ResourceItemOut) -> str:
    """Literal text of a live or frozen item hydrated for this viewer."""
    body = item.preview.body
    match body.kind:
        case "media":
            return body.media_summary.title
        case "passage":
            assert isinstance(body, _HydratedPassageBody)
            return body.marker_text
        case "prose":
            return body.excerpt.text
        case "named":
            return body.title
        case "reference":
            return body.label.text if body.label else ""
        case "images":
            return " ".join(alt.text for alt in body.alts if alt is not None)
        case _ as unreachable:
            assert_never(unreachable)
