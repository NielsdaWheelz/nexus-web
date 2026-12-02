"""The library integration reads each result and its reopen proof in one live snapshot."""

import hashlib
import json
from typing import Literal, overload
from urllib.parse import urlencode
from uuid import UUID

from anyio import to_thread
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.auth.permissions import can_read_media
from nexus.db.session import get_repeatable_read_db
from nexus.errors import ApiError, ApiErrorCode, ConflictError, InvalidRequestError, NotFoundError
from nexus.schemas import jarvis_library_reads as wire
from nexus.schemas.reader import ReaderTextOffsets
from nexus.schemas.resource_evidence import validate_resource_field
from nexus.schemas.resource_graph import ConnectionFiltersRequest, RelationQuery
from nexus.schemas.retrieval import (
    EpubFragmentOffsetsLocator,
    PlaybackTimeRangeLocator,
    TranscriptTimeRangeLocator,
    WebTextOffsetsLocator,
    XCaptureOffsetsLocator,
)
from nexus.services import jarvis_library_media as media
from nexus.services.jarvis_library_inventory import entries
from nexus.services.resource_graph import connections
from nexus.services.resource_graph.refs import require_ref
from nexus.services.resource_graph.resolve import ORACLE_BODY_SQL
from nexus.services.resource_items.evidence import read_evidence
from nexus.services.resource_items.items import ref_visible, resource_item_out, resource_items_out
from nexus.services.resource_items.routing import message_href, route_for_ref
from nexus.services.search import discovery
from nexus.services.search.query import (
    build_discovery_query,
    decode_cursor,
    encode_cursor,
    scope_from_uri,
)

_CONTAINERS = {"page", "library", "feed", "podcast", "contributor"}
_EVIDENCE = {
    "passage_anchor",
    "highlight",
    "oracle_passage_anchor",
    "reader_apparatus_item",
    "content_chunk",
    "evidence_span",
    "fragment",
}
_WINDOW = 6000


def _json(value) -> str:
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def _digest(value) -> str:
    return hashlib.sha256(_json(value).encode()).hexdigest()


def _missing():
    return NotFoundError(ApiErrorCode.E_NOT_FOUND, "Resource not found")


def _stale():
    return ConflictError(
        ApiErrorCode.E_RESOURCE_CONFLICT, "The source or its order changed. Start again."
    )


def _position(body, viewer, revision):
    binding = _digest(
        [str(viewer), body.__class__.__name__, body.model_dump(mode="json", exclude={"cursor"})]
    )
    proof = _digest([binding, revision])
    pos = [0, 0]
    if body.cursor:
        cursor = decode_cursor(body.cursor)
        if cursor.get("binding") != binding or set(cursor) != {"binding", "proof", "position"}:
            raise InvalidRequestError(
                ApiErrorCode.E_INVALID_CURSOR, "Cursor belongs to another read"
            )
        if cursor["proof"] != proof:
            raise _stale()
        pos = cursor["position"]
        if (
            not isinstance(pos, list)
            or len(pos) != 2
            or any(type(i) is not int or i < 0 for i in pos)
        ):
            raise InvalidRequestError(ApiErrorCode.E_INVALID_CURSOR, "Invalid read position")

    def resume(i, j=0):
        return encode_cursor({"binding": binding, "proof": proof, "position": [i, j]})

    return pos, resume


def _fits(rows):
    # Keep space for the host envelope, UUID context and longest emitted cursor.
    # Targets are portable JSON strings inside the model-facing frame.
    size = 0
    for row in rows:
        obj = row.model_dump(mode="json")
        if obj["target"] is not None:
            obj["target"] = _json(obj["target"])
        size += len(_json(obj).encode()) + 1
    return size <= 63000


def _whole(ref):
    return wire.LibrarySourceTarget(ref=ref, reading_ref=ref)


def _filing(db, viewer, ref):
    r = require_ref(ref)
    if r.scheme != "media":
        return None
    source = (
        db.scalar(text("SELECT source_media_id FROM media_parts WHERE media_id=:id"), {"id": r.id})
        or r.id
    )
    return f"media:{source}" if can_read_media(db, viewer, source) else None


def _summary(db, viewer, item):
    ref = item.ref
    src = item.preview.source
    owner = src.ref if src and src.ref else ref
    body = item.preview.body
    if body.kind == "passage" and body.reading_ref:
        owner = body.reading_ref
    source_label = {
        "note_block": "note",
        "message": "message",
        "highlight": "highlight",
        "passage_anchor": "saved passage",
    }.get(require_ref(ref).scheme, "source passage" if body.kind == "passage" else item.label)
    title = (src.title if src and src.title else source_label)[:260]
    target = _whole(ref) if not item.missing and item.activation.kind == "route" else None
    if body.kind == "passage" and target:
        # A passage label alone cannot establish a specific reader destination.
        evidence = read_evidence(
            db,
            viewer_id=viewer,
            ref=require_ref(ref),
            reading_media_id=require_ref(owner).id if owner.startswith("media:") else None,
        )
        target = _evidence_target(evidence, ref)
    return wire.Observation(
        ref=ref,
        kind="metadata",
        title=title,
        location_label=src.location_label[:220] if src and src.location_label else None,
        target=target,
        filing_media_ref=_filing(db, viewer, owner),
    )


def _evidence_target(evidence, ref):
    t = evidence.target
    if t.kind == "unavailable" or not t.owner_ref:
        return None
    if t.kind == "resource":
        return wire.LibrarySourceTarget(ref=ref, reading_ref=t.owner_ref, field=t.field)
    loc = t.locator
    value = loc.model_dump(
        mode="json", exclude={"text_quote_selector", "exact", "prefix", "suffix", "url", "title"}
    )
    # Some native locators require a copy of the words. Persist only their digest
    # and reconstruct the native location from current authorized evidence at click.
    kept = (
        loc.model_copy(update={"text_quote_selector": None})
        if loc.type
        in (
            "epub_fragment_offsets",
            "web_text_offsets",
            "transcript_time_range",
            "note_block_offsets",
            "message_offsets",
            "x_capture_offsets",
        )
        else None
    )
    if loc.type == "pdf_page":
        kept = loc
    if loc.type == "external_url":
        return None
    return wire.LibrarySourceTarget(
        ref=ref,
        reading_ref=t.owner_ref,
        field=t.field,
        occurrence_id="evidence:" + _digest(value),
        source_identity=t.source_identity,
        precision=t.precision,
        locator=kept,
        content_digest=hashlib.sha256(evidence.quote.exact.encode()).hexdigest()
        if evidence.quote
        else None,
    )


def _evidence_slice(evidence, ref, start, end):
    proof = _evidence_target(evidence, ref)
    if proof is None or evidence.quote is None or (start, end) == (0, len(evidence.quote.exact)):
        return proof
    if not proof.occurrence_id:
        return None
    locator = proof.locator
    if isinstance(
        locator, (WebTextOffsetsLocator, EpubFragmentOffsetsLocator, XCaptureOffsetsLocator)
    ) and locator.end_offset - locator.start_offset == len(evidence.quote.exact):
        locator = locator.model_copy(
            update={
                "start_offset": locator.start_offset + start,
                "end_offset": locator.start_offset + end,
            }
        )
    else:
        locator = None
    return proof.model_copy(
        update={
            "occurrence_id": f"{proof.occurrence_id}/{start}:{end}",
            "locator": locator,
            "content_digest": hashlib.sha256(evidence.quote.exact[start:end].encode()).hexdigest(),
        }
    )


def _captured_window(evidence, ref, target):
    if evidence.quote is None:
        return None
    span = (target.occurrence_id or "").partition("/")[2]
    first, last = 0, len(evidence.quote.exact)
    if span:
        left, sep, right = span.partition(":")
        if (
            not sep
            or not left.isascii()
            or not right.isascii()
            or not left.isdecimal()
            or not right.isdecimal()
        ):
            return None
        first, last = int(left), int(right)
        if not 0 <= first < last <= len(evidence.quote.exact):
            return None
    current = _evidence_slice(evidence, ref, first, last)
    if current is None or current.model_dump(mode="json") != target.model_dump(mode="json"):
        return None
    return first, last


async def search(viewer: UUID, body: wire.SearchRequest, *, deadline: float) -> wire.ReadResult:
    query = build_discovery_query(
        text=body.query,
        raw_kinds=body.kinds,
        raw_formats=body.formats,
        raw_authors=body.authors,
        raw_roles=body.roles,
        scope=scope_from_uri(body.scope or "all"),
    )

    def project(db, result, limited):
        rows = []
        cursor = result.page.next_cursor
        for index, hit in enumerate(result.results):
            obs = _summary(db, viewer, hit.item)
            matched = hit
            if result.view == "resources" and hit.matching_passage and not hit.match:
                matched = hit.matching_passage
                passage = _summary(db, viewer, matched.item)
                obs.target = passage.target
                obs.location_label = passage.location_label
            if matched.match:
                obs.kind = "preview"
                obs.text = matched.match.excerpt.text[:600]
            if matched.matched_field == "annotation":
                item = matched.item
                evidence = read_evidence(
                    db, viewer_id=viewer, ref=require_ref(item.ref), field="annotation"
                )
                obs.target = _evidence_target(evidence, item.ref)
                obs.location_label = "annotation"
            if not _fits([*rows, obs]):
                offset = (decode_cursor(body.cursor)["offset"] if body.cursor else 0) + index
                if offset <= 1000:
                    cursor = encode_cursor(
                        {
                            "offset": offset,
                            "phase": body.phase,
                            "query_fingerprint": query.fingerprint(viewer, body.view, body.phase),
                        }
                    )
                else:
                    cursor = None
                    limited = True
                break
            rows.append(obs)
        return wire.ReadResult(
            observations=rows,
            next_cursor=cursor,
            coverage="more" if cursor else "limited" if limited else "complete",
            semantic_status=result.semantic_status,
            phase=result.phase,
        )

    return await discovery.search_projected(
        viewer,
        query,
        phase=body.phase,
        deadline=deadline,
        view=body.view,
        cursor=body.cursor,
        limit=body.limit,
        project=project,
        # The active grant already holds the API's ordinary async connection.
        require_search_admission=True,
    )


def _inventory(db, viewer, body, ref):
    revision, rows = entries(db, viewer, ref)
    (start, _), resume = _position(
        body, viewer, [revision, [(r.occurrence, r.child) for r in rows]]
    )
    selected = rows[start : start + body.limit]
    items = {
        i.ref: i
        for i in resource_items_out(
            db, viewer_id=viewer, refs=[require_ref(r.child) for r in selected if r.child]
        )
    }
    out = (
        [_summary(db, viewer, resource_item_out(db, viewer_id=viewer, ref=ref))]
        if not body.cursor
        else []
    )
    end = start
    for e in selected:
        item = items.get(e.child) if e.child else None
        if item and item.missing:
            end += 1
            continue
        obs = (
            _summary(db, viewer, item)
            if item
            else wire.Observation(ref=ref.uri, kind="metadata", title=(e.title or "")[:260])
        )
        obs.occurrence_id = e.occurrence
        obs.child_ref = e.child
        if not _fits([*out, obs]):
            break
        out.append(obs)
        end += 1
    return wire.ReadResult(
        observations=out,
        coverage="more" if end < len(rows) else "complete",
        next_cursor=resume(end) if end < len(rows) else None,
    )


def _media_page(db, viewer, body, doc, *, inspect=False, units=None, extent=None):
    units = doc.units if units is None else units
    filing = _filing(db, viewer, doc.ref)
    (i, within), resume = _position(
        body, viewer, [doc.identity, [u.occurrence for u in units], extent]
    )
    out = []
    if (inspect or not units) and not body.cursor and units is doc.units:
        out.append(
            wire.Observation(
                ref=doc.ref,
                kind="metadata",
                title=doc.title[:260],
                target=_whole(doc.ref),
                filing_media_ref=filing,
            )
        )
    count = 0
    sections = []
    while i < len(units) and count < body.limit:
        u = units[i]
        label = u.label
        if inspect and u.article_headings:
            if not sections:
                sections = media.headings(db, doc, u)
            if within >= len(sections):
                raise InvalidRequestError(ApiErrorCode.E_INVALID_CURSOR, "Invalid section position")
            start, end, label = sections[within]
            next_within = within + 1 if within + 1 < len(sections) else 0
        else:
            lo, hi = extent or (u.start, u.end)
            start = lo + within
            if start > hi:
                raise InvalidRequestError(ApiErrorCode.E_INVALID_CURSOR, "Invalid text offset")
            end = hi if inspect else min(hi, start + _WINDOW)
            next_within = end - lo if end < hi else 0
        words = (
            None
            if inspect or doc.state == "metadata_only"
            else media.words_at(db, doc, u, start, end)
        )
        ref = doc.ref if u.page else f"fragment:{u.fragment}"
        obs = wire.Observation(
            ref=ref,
            kind="metadata" if words is None else "verbatim",
            title=doc.title[:260],
            text=words,
            location_label=label[:220],
            target=doc.target(u, start, end, words),
            filing_media_ref=filing,
            child_ref=ref if inspect else None,
            occurrence_id=f"{u.occurrence}/{start}:{end}" if sections else u.occurrence,
        )
        if not _fits([*out, obs]):
            break
        out.append(obs)
        count += 1
        within = next_within
        if not within:
            i += 1
            sections = []
    more = i < len(units)
    return wire.ReadResult(
        observations=out,
        next_cursor=resume(i, within) if more else None,
        coverage="more" if more else "complete",
        observed_state=doc.state,
    )


def _direct(db, viewer, body):
    target = body.target if isinstance(body, wire.ReadRequest) else None
    address = target.ref if target else body.ref
    if address is None:
        raise InvalidRequestError(ApiErrorCode.E_INVALID_REQUEST, "Missing read address")
    ref = require_ref(address)
    field = target.field if target else getattr(body, "field", None)
    try:
        validate_resource_field(target.reading_ref if target else ref.uri, field)
    except ValueError as exc:
        raise InvalidRequestError(ApiErrorCode.E_INVALID_REQUEST, "Invalid resource field") from exc
    if (
        target
        and target.reading_ref.startswith("media:")
        and not (target.occurrence_id or "").startswith("evidence:")
        and target.occurrence_id
    ):
        doc = media.manifest(db, viewer, require_ref(target.reading_ref).id)
        found = doc.address(target)
        if not found:
            raise _stale()
        u, start, end = found
        if (
            target.content_digest
            and hashlib.sha256(media.words_at(db, doc, u, start, end).encode()).hexdigest()
            != target.content_digest
        ):
            raise _stale()
        return _media_page(db, viewer, body, doc, units=[u], extent=(start, end))
    if not ref_visible(db, viewer_id=viewer, ref=ref):
        raise _missing()
    if ref.scheme == "media":
        if target and target != _whole(ref.uri):
            raise _stale()
        return _media_page(
            db,
            viewer,
            body,
            media.manifest(db, viewer, ref.id),
            inspect=isinstance(body, wire.InspectRequest),
        )
    if ref.scheme == "fragment" and not target:
        parent = db.scalar(text("SELECT media_id FROM fragments WHERE id=:id"), {"id": ref.id})
        if parent and can_read_media(db, viewer, parent):
            doc = media.manifest(db, viewer, parent)
            if units := [u for u in doc.units if u.fragment == ref.id]:
                return _media_page(
                    db,
                    viewer,
                    body,
                    doc,
                    units=units,
                    inspect=isinstance(body, wire.InspectRequest),
                )
    if ref.scheme in _CONTAINERS or (
        ref.scheme == "note_block" and isinstance(body, wire.InspectRequest)
    ):
        return _inventory(db, viewer, body, ref)
    item = resource_item_out(db, viewer_id=viewer, ref=ref)
    if item.missing:
        raise _missing()
    if isinstance(body, wire.InspectRequest):
        return wire.ReadResult(observations=[_summary(db, viewer, item)])
    if ref.scheme in _EVIDENCE:
        evidence = read_evidence(
            db,
            viewer_id=viewer,
            ref=ref,
            field=field if not target or target.ref == target.reading_ref else None,
            reading_media_id=require_ref(target.reading_ref).id
            if target and target.reading_ref.startswith("media:")
            else None,
        )
        owner = evidence.target.owner_ref
        obs = wire.Observation(
            ref=ref.uri,
            kind="metadata",
            title=(evidence.source.title or "source passage")[:260],
            location_label=(
                "annotation"
                if evidence.target.field == "annotation"
                else (evidence.source.location_label or "")[:220] or None
            ),
            target=_evidence_target(evidence, ref.uri),
            filing_media_ref=_filing(db, viewer, owner) if owner else None,
        )
        if evidence.quote is None:
            if target and target != obs.target:
                raise _stale()
            return wire.ReadResult(observations=[obs], observed_state="metadata_only")
        window = (
            _captured_window(evidence, ref.uri, target)
            if target
            else (0, len(evidence.quote.exact))
        )
        if window is None:
            raise _stale()
        lo, hi = window
        (offset, _), resume = _position(
            body,
            viewer,
            [
                obs.target.model_dump(mode="json") if obs.target else None,
                _digest(evidence.quote.exact),
            ],
        )
        start, end = lo + offset, min(lo + offset + _WINDOW, hi)
        if start > end:
            raise InvalidRequestError(ApiErrorCode.E_INVALID_CURSOR, "Invalid source position")
        obs.text = evidence.quote.exact[start:end]
        obs.kind = "verbatim"
        obs.target = _evidence_slice(evidence, ref.uri, start, end)
        return wire.ReadResult(
            observations=[obs],
            coverage="more" if end < hi else "complete",
            next_cursor=resume(end - lo) if end < hi else None,
        )
    obs = _summary(db, viewer, item)
    if ref.scheme in _PROSE:
        return _prose_page(db, viewer, body, ref, obs, target)
    return wire.ReadResult(observations=[obs], observed_state="metadata_only")


_PROSE = {
    "note_block": ("note_blocks", "body_text"),
    "message": ("messages", "content"),
    "oracle_reading": ("oracle_readings", ORACLE_BODY_SQL),
    "external_snapshot": ("resource_external_snapshots", "snippet"),
}


def _prose_page(db, viewer, body, ref, obs, target):
    table, expr = _PROSE[ref.scheme]
    args = {"id": ref.id}
    length, identity = db.execute(
        text(f"SELECT char_length({expr}),md5({expr}) FROM {table} WHERE id=:id"), args
    ).one()
    length = length or 0
    lo, hi = 0, length
    if target and target != _whole(ref.uri):
        first, sep, last = (target.occurrence_id or "").removeprefix("text:").partition(":")
        if (
            not sep
            or not first.isascii()
            or not last.isascii()
            or not first.isdecimal()
            or not last.isdecimal()
            or target.reading_ref != ref.uri
            or target.source_identity != identity
        ):
            raise _stale()
        lo, hi = int(first), int(last)
        if not 0 <= lo < hi <= length or hi - lo > _WINDOW:
            raise _stale()
    (offset, _), resume = _position(body, viewer, identity)
    first = lo + offset
    if first > hi:
        raise InvalidRequestError(ApiErrorCode.E_INVALID_CURSOR, "Invalid source position")
    last = min(first + _WINDOW, hi)
    words = (
        db.scalar(
            text(f"SELECT substring(({expr}) FROM :a FOR :n) FROM {table} WHERE id=:id"),
            {**args, "a": first + 1, "n": last - first},
        )
        or ""
    )
    proof = wire.LibrarySourceTarget(
        ref=ref.uri,
        reading_ref=ref.uri,
        source_identity=identity,
        occurrence_id=f"text:{first}:{last}",
        precision="exact",
        content_digest=hashlib.sha256(words.encode()).hexdigest(),
    )
    if target and target != _whole(ref.uri) and target != proof:
        raise _stale()
    obs.text = words
    obs.kind = "verbatim"
    obs.target = proof if words and obs.target else None
    return wire.ReadResult(
        observations=[obs],
        coverage="more" if last < hi else "complete",
        next_cursor=resume(last - lo) if last < hi else None,
    )


def _resolve(db, viewer, target):
    ref = require_ref(target.ref)
    owner = require_ref(target.reading_ref)
    unavailable = wire.ResolveResult(state="unavailable", href=None)
    if not ref_visible(db, viewer_id=viewer, ref=owner):
        return unavailable
    href = route_for_ref(db, viewer_id=viewer, ref=owner, missing=False)
    changed = wire.ResolveResult(state="whole_source", href=href) if href else unavailable
    if target == _whole(ref.uri):
        return wire.ResolveResult(state="exact", href=href) if href else unavailable
    if (target.occurrence_id or "").startswith("text:") and ref.scheme in _PROSE and ref == owner:
        item = resource_item_out(db, viewer_id=viewer, ref=ref)
        if item.missing:
            return unavailable
        try:
            page = _prose_page(
                db, viewer, wire.ReadRequest(target=target), ref, _summary(db, viewer, item), target
            )
        except ConflictError:
            return changed
        if ref.scheme == "message" and page.observations[0].target == target:
            _, first, last = target.occurrence_id.split(":")
            return wire.ResolveResult(
                state="exact",
                href=message_href(
                    ref.id, offsets=ReaderTextOffsets(start_offset=int(first), end_offset=int(last))
                ),
            )
        return changed
    native = None
    if (target.occurrence_id or "").startswith("evidence:"):
        if not ref_visible(db, viewer_id=viewer, ref=ref):
            return unavailable
        try:
            evidence = read_evidence(
                db,
                viewer_id=viewer,
                ref=ref,
                field=target.field if ref == owner else None,
                reading_media_id=owner.id if owner.scheme == "media" else None,
            )
        except NotFoundError:
            return unavailable
        window = _captured_window(evidence, ref.uri, target)
        if window is None or evidence.target.kind != "passage":
            return changed
        native = evidence.target.locator
        if target.field == "annotation" and owner.scheme == "highlight":
            href = f"/highlights/{owner.id}#annotation"
            exact = (
                native.type == "highlight_annotation_offsets"
                and native.start_offset == 0
                and native.body_sha256 is not None
                and native.body_sha256 == target.content_digest
            )
            return wire.ResolveResult(state="exact" if exact else "whole_source", href=href)
        if "/" in (target.occurrence_id or ""):
            if target.locator is None:
                return changed
            native = target.locator
        if owner.scheme != "media":
            if native.type == "message_offsets" and owner.scheme == "message":
                return wire.ResolveResult(
                    state="exact",
                    href=message_href(
                        owner.id,
                        offsets=ReaderTextOffsets(
                            start_offset=native.start_offset, end_offset=native.end_offset
                        ),
                    ),
                )
            return changed
    if owner.scheme != "media":
        return changed
    try:
        doc = media.manifest(db, viewer, owner.id)
    except ApiError as exc:
        if exc.code in (ApiErrorCode.E_MEDIA_NOT_READY, ApiErrorCode.E_READER_CONTENT_CHANGED):
            return changed
        raise
    destination = None
    if native is None:
        place = doc.address(target)
        if place:
            u, a, b = place
            if (
                target.content_digest
                and hashlib.sha256(media.words_at(db, doc, u, a, b).encode()).hexdigest()
                != target.content_digest
            ):
                return changed
            if u.page:
                destination = {
                    "kind": "pdf",
                    "page": u.page,
                    "view": {"kind": "page_top", "zoom": None},
                }
            elif a < b:
                destination = {
                    "kind": "range",
                    "unit": u.id,
                    "start": a - u.origin,
                    "end": b - u.origin,
                }
    elif target.source_identity == doc.identity:
        if isinstance(
            native, (WebTextOffsetsLocator, EpubFragmentOffsetsLocator, XCaptureOffsetsLocator)
        ):
            a, b = native.start_offset, native.end_offset
            units = [
                u
                for u in doc.units
                if str(u.fragment) == str(native.fragment_id) and u.start <= a < b <= u.end
            ]
            if (
                len(units) == 1
                and target.content_digest
                == hashlib.sha256(media.words_at(db, doc, units[0], a, b).encode()).hexdigest()
            ):
                u = units[0]
                destination = {
                    "kind": "range",
                    "unit": u.id,
                    "start": a - u.origin,
                    "end": b - u.origin,
                }
        elif native.type == "pdf_page_geometry":
            destination = {
                "kind": "quads",
                "page": native.page_number,
                "quads": [q.model_dump() for q in native.quads],
            }
        elif native.type == "pdf_page":
            destination = {
                "kind": "pdf",
                "page": native.page_number,
                "view": {"kind": "page_top", "zoom": None},
            }
        elif isinstance(native, (TranscriptTimeRangeLocator, PlaybackTimeRangeLocator)):
            destination = {"kind": "time", "ms": native.t_start_ms}
    if not destination:
        return changed
    href = f"/media/{owner.id}?" + urlencode(
        {"loc": _json({"source_identity": doc.identity, "target": destination})}
    )
    return wire.ResolveResult(state="exact", href=href) if len(href) <= 4096 else changed


def _read(db, viewer, body):
    if isinstance(body, wire.ResolveRequest):
        return _resolve(db, viewer, body.target)
    if isinstance(body, wire.DocumentSearchRequest):
        ref = require_ref(body.ref)
        if ref.scheme != "media":
            raise InvalidRequestError(
                ApiErrorCode.E_INVALID_REQUEST, "Document search requires a media ref"
            )
        doc = media.manifest(db, viewer, ref.id)
        filing = _filing(db, viewer, doc.ref)
        rows = media.matches(db, doc, body.query, body.limit + 1)
        out = []
        for u, start, end, words in rows[: body.limit]:
            proof = doc.target(u, start, end, words)
            obs = wire.Observation(
                ref=proof.ref,
                kind="verbatim",
                title=doc.title[:260],
                text=words,
                location_label=u.label[:220],
                target=proof,
                filing_media_ref=filing,
                occurrence_id=u.occurrence,
            )
            if not _fits([*out, obs]):
                break
            out.append(obs)
        return wire.ReadResult(
            observations=out,
            coverage="limited" if len(rows) > len(out) else "complete",
            observed_state=doc.state,
        )
    if isinstance(body, wire.RelationsRequest):
        ref = require_ref(body.ref)
        if not ref_visible(db, viewer_id=viewer, ref=ref):
            raise _missing()
        relations = connections.list_relations(
            db,
            viewer_id=viewer,
            query=RelationQuery(
                refs=[body.ref],
                direction=body.direction,
                filters=ConnectionFiltersRequest(kinds=body.kinds),
                limit=body.limit + 1,
            ),
        )
        out = []
        for edge in relations[: body.limit]:
            left, right = resource_items_out(db, viewer_id=viewer, refs=[edge.source, edge.target])
            if left.missing or right.missing:
                continue
            other = right if left.ref == ref.uri else left
            obs = _summary(db, viewer, other)
            obs.location_label = f"{edge.kind} · {edge.direction}"
            obs.occurrence_id = str(edge.edge_id)
            obs.child_ref = other.ref
            if not _fits([*out, obs]):
                break
            out.append(obs)
        return wire.ReadResult(
            observations=out, coverage="limited" if len(relations) > len(out) else "complete"
        )
    return _direct(db, viewer, body)


@overload
async def dispatch(
    db: Session, viewer: UUID, operation: Literal["resolve"], body: wire.ResolveRequest
) -> wire.ResolveResult: ...


@overload
async def dispatch(
    db: Session,
    viewer: UUID,
    operation: Literal["read", "inspect", "relations", "document-search"],
    body: wire.ReadRequest
    | wire.InspectRequest
    | wire.DocumentSearchRequest
    | wire.RelationsRequest,
) -> wire.ReadResult: ...


async def dispatch(db: Session, viewer: UUID, operation: str, body):
    def snapshot():
        get_repeatable_read_db(db)
        try:
            return _read(db, viewer, body)
        finally:
            db.rollback()

    return await to_thread.run_sync(snapshot)
