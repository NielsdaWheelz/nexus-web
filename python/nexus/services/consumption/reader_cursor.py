"""One revisioned cursor per viewer/publication; source edits never invent a position.

The register is null, Positioned or Unresolved. Equal saves converge; stale bases
conflict. Only explicit adoption replaces Unresolved. Publication captures old text
under its locks and reconciles after replacement without recording reading activity.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from uuid import UUID

from pydantic import TypeAdapter
from sqlalchemy import bindparam, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Session

from nexus.auth.permissions import can_read_media
from nexus.errors import ApiErrorCode, ConflictError, InvalidRequestError
from nexus.schemas.reader import (
    CaptureCursorWrite,
    CursorWrite,
    EpubReaderResumeState,
    ReaderCursorEmpty,
    ReaderCursorPositioned,
    ReaderCursorSnapshot,
    ReaderCursorUnresolved,
    ReaderEpubTarget,
    ReaderFragmentTarget,
    ReaderQuoteContext,
    ReaderTextLocations,
    StoredReaderCursor,
    StoredReaderCursorPositioned,
    StoredReaderCursorUnresolved,
    WebReaderResumeState,
    XReaderResumeState,
)
from nexus.schemas.reader_document import ReaderPdfFileOut, ReaderTextBodyOut, ReaderUnitOut
from nexus.services.canonicalize import canonicalize_structure
from nexus.services.media_text_scope import read_media_text_scope

_LOCATOR_KIND = {
    "pdf": "pdf",
    "epub": "epub",
    "web_article": "web",
    "video": "transcript",
    "podcast_episode": "transcript",
}
_CURSOR = TypeAdapter(StoredReaderCursor)
type TextCursor = WebReaderResumeState | EpubReaderResumeState | XReaderResumeState


@dataclass(frozen=True, slots=True)
class XCursorRemapSnapshot:
    """Old publication and cursor facts retained only for the publication transaction."""

    media_id: UUID
    generation: int
    units: list[ReaderUnitOut]
    positions: tuple[tuple[UUID, TextCursor], ...]


def _document(db: Session, media_id: UUID, viewer_id: UUID | None = None) -> ReaderTextBodyOut:
    from nexus.services.reader_document import build_reader_document

    def no_pdf() -> ReaderPdfFileOut:
        # justify-defect: only text publications participate in X containment.
        raise AssertionError("X cursor reconciliation received a PDF")

    document = build_reader_document(db, media_id=media_id, viewer_id=viewer_id, pdf_file=no_pdf)
    if not isinstance(document, ReaderTextBodyOut):
        # justify-defect: the publication closure is made of text documents.
        raise AssertionError("X cursor reconciliation requires text")
    return document


def capture_x_cursor_remap(
    db: Session, *, media_ids: Sequence[UUID]
) -> tuple[XCursorRemapSnapshot, ...]:
    """Before replacing bodies/edges, lock cursors after the caller's ordered media locks."""
    if not media_ids:
        return ()
    snapshots: list[XCursorRemapSnapshot] = []
    for row in db.execute(
        text("""SELECT media_id, user_id, cursor FROM reader_media_state
                WHERE media_id=ANY(:ids) ORDER BY media_id, user_id FOR UPDATE"""),
        {"ids": list(media_ids)},
    ):
        if row.cursor is None or not can_read_media(db, row.user_id, row.media_id):
            continue
        cursor = _CURSOR.validate_python(row.cursor)
        if not isinstance(cursor, StoredReaderCursorPositioned) or not isinstance(
            cursor.locator, (WebReaderResumeState, EpubReaderResumeState, XReaderResumeState)
        ):
            continue
        document = _document(db, row.media_id, row.user_id)
        snapshots.append(
            XCursorRemapSnapshot(
                row.media_id,
                int(document.identity[1:].split(":", 1)[0]),
                document.units,
                ((row.user_id, cursor.locator),),
            )
        )
    return tuple(snapshots)


def _unit_for(locator: TextCursor, units: list[ReaderUnitOut]) -> ReaderUnitOut | None:
    unit_id = (
        locator.occurrence_id
        if isinstance(locator, XReaderResumeState)
        else str(locator.target.fragment_id)
    )
    return next((unit for unit in units if unit.id == unit_id), None)


def _unique_match(needle: str, units: list[ReaderUnitOut]) -> tuple[ReaderUnitOut, int] | None:
    if not needle:
        return None
    match: tuple[ReaderUnitOut, int] | None = None
    for unit in units:
        offset = unit.canonical_text.find(needle)
        if offset < 0:
            continue
        if match is not None or unit.canonical_text.find(needle, offset + 1) >= 0:
            return None
        match = unit, offset
    return match


def _match_position(
    original: ReaderUnitOut, offset: int, candidates: list[ReaderUnitOut]
) -> tuple[ReaderUnitOut, int] | None:
    if not 0 <= offset <= original.char_count:
        return None
    same = next(
        (
            unit
            for unit in candidates
            if unit.id == original.id and unit.canonical_text == original.canonical_text
        ),
        None,
    )
    if same is not None:
        return same, offset
    match = _unique_match(original.canonical_text, candidates)
    relative = offset
    if match is None:
        start = max(0, offset - 64)
        match = _unique_match(original.canonical_text[start : offset + 64], candidates)
        relative = offset - start
    return None if match is None else (match[0], match[1] + relative)


def _correspondence(
    locator: TextCursor, old: ReaderUnitOut, before: list[ReaderUnitOut], after: list[ReaderUnitOut]
) -> tuple[ReaderUnitOut, int] | None:
    offset = locator.locations.text_offset
    if offset is None:
        return None
    if not isinstance(locator, XReaderResumeState):
        return _match_position(old, offset, [unit for unit in after if unit.x_post is None])
    metadata = old.x_post
    if (
        metadata is None
        or metadata.owner is None
        or metadata.owner.capture_id != locator.capture_id
        or metadata.owner.fragment_id != locator.fragment_id
    ):
        return None
    candidates = [
        unit
        for unit in after
        if unit.x_post is not None
        and unit.x_post.owner is not None
        and unit.x_post.owner.capture_id == locator.capture_id
        and unit.x_post.owner.fragment_id == locator.fragment_id
    ]
    if metadata.relation != "embedded":
        return _match_position(old, offset, [unit for unit in candidates if unit.id == old.id])
    parent = next((unit for unit in before if unit.id == metadata.parent_unit_id), None)
    if parent is None or metadata.insertion_offset is None:
        return None
    slot = _match_position(
        parent, metadata.insertion_offset, [unit for unit in after if unit.x_post is None]
    )
    if slot is None:
        return None
    parent_now, offset_now = slot
    candidates = [
        unit
        for unit in candidates
        if unit.x_post is not None
        and unit.x_post.relation == "embedded"
        and unit.x_post.parent_unit_id == parent_now.id
        and unit.x_post.insertion_offset == offset_now
    ]
    if len(candidates) > 1 and parent_now.id == parent.id:
        candidates = [
            unit
            for unit in candidates
            if unit.x_post is not None
            and unit.x_post.embed_occurrence_key == metadata.embed_occurrence_key
        ]
    return _match_position(old, offset, candidates) if len(candidates) == 1 else None


def _progress(units: list[ReaderUnitOut], unit_id: str, offset: int) -> float:
    from nexus.services.reader_document import reading_source_ranges

    ranges = reading_source_ranges(units)
    total = sum(end - start for _, start, end in ranges)
    preceding = 0
    position: int | None = None
    for unit, start, end in ranges:
        if unit.id == unit_id and start <= offset <= end and (end > start or unit.char_count == 0):
            # A boundary names the next source character, after any inserted posts.
            position = preceding + offset - start
        preceding += end - start
    if position is not None:
        return position / total if total else 0.0
    # justify-defect: the admitted source point occurs in this publication's reading order.
    raise AssertionError("Reader position is outside its source ranges")


def remap_x_cursors(db: Session, snapshots: Sequence[XCursorRemapSnapshot]) -> None:
    """After flushing new bodies/edges, before advancing parent generations; no activity writes."""
    for snapshot in snapshots:
        for viewer_id, before in snapshot.positions:
            if not can_read_media(db, viewer_id, snapshot.media_id):
                continue
            units = _document(db, snapshot.media_id, viewer_id).units
            old = _unit_for(before, snapshot.units)
            match = None if old is None else _correspondence(before, old, snapshot.units, units)
            if match is None:
                offset = before.locations.text_offset or 0
                start = max(0, offset - 64)
                excerpt = (
                    old.canonical_text[start : offset + 64]
                    if old is not None
                    else before.text.quote or ""
                )
                cursor = StoredReaderCursorUnresolved(
                    previous_locator=before,
                    from_generation=snapshot.generation,
                    capture_id=before.capture_id
                    if isinstance(before, XReaderResumeState)
                    else None,
                    source_revision_id=before.source_revision_id
                    if isinstance(before, XReaderResumeState)
                    else None,
                    excerpt=excerpt,
                    offset_in_excerpt=min(offset - start, len(excerpt)) if old is not None else 0,
                )
                _write(db, viewer_id, snapshot.media_id, cursor.model_dump(mode="json"))
                continue
            unit, offset = match
            locations = ReaderTextLocations(
                text_offset=offset,
                progression=None,
                total_progression=_progress(units, unit.id, offset),
                position=None,
            )
            quote = ReaderQuoteContext(quote=None, quote_prefix=None, quote_suffix=None)
            if isinstance(before, XReaderResumeState):
                metadata = unit.x_post
                if metadata is None or metadata.owner is None:
                    # justify-defect: correspondence admitted an X source owner.
                    raise AssertionError("Remapped X cursor lost its source owner")
                locator: TextCursor = XReaderResumeState(
                    kind="x",
                    occurrence_id=unit.id,
                    capture_id=metadata.owner.capture_id,
                    fragment_id=metadata.owner.fragment_id,
                    source_revision_id=metadata.source_revision_id,
                    locations=locations,
                    text=quote,
                )
            elif isinstance(before, EpubReaderResumeState):
                locator = EpubReaderResumeState(
                    kind="epub",
                    target=ReaderEpubTarget(
                        fragment_id=UUID(unit.id),
                        href_path=unit.href_path or before.target.href_path,
                        anchor_id=None,
                    ),
                    locations=locations,
                    text=quote,
                )
            else:
                locator = WebReaderResumeState(
                    kind="web",
                    target=ReaderFragmentTarget(fragment_id=unit.id),
                    locations=locations,
                    text=quote,
                )
            if locator != before:
                _write(
                    db,
                    viewer_id,
                    snapshot.media_id,
                    StoredReaderCursorPositioned(locator=locator).model_dump(mode="json"),
                )


def current_position_rows_sql() -> str:
    """Per-media cursor facts for one viewer (binds ``:viewer_id``).

    ``positioned`` tells an empty cursor from unknown progress; PDF pages carry
    no whole-document progression.
    """
    return """
        SELECT media_id,
               cursor IS NOT NULL AS positioned,
               CASE WHEN cursor->>'tag' = 'Positioned'
                         AND cursor->'locator'->>'kind' IN ('web', 'epub', 'transcript', 'x')
                    THEN (cursor->'locator'->'locations'->>'total_progression')::float8
                    ELSE NULL::float8
               END AS total_progression
        FROM reader_media_state
        WHERE user_id = :viewer_id
    """


def supports(kind: str) -> bool:
    return kind == "text_part" or kind in _LOCATOR_KIND


def load(db: Session, *, viewer_id: UUID, media_id: UUID) -> ReaderCursorSnapshot:
    row = db.execute(
        text(
            "SELECT cursor, revision FROM reader_media_state"
            " WHERE user_id = :viewer_id AND media_id = :media_id"
        ),
        {"viewer_id": viewer_id, "media_id": media_id},
    ).one_or_none()
    if row is None or row.cursor is None:
        return ReaderCursorEmpty(revision=row.revision if row else 0)
    cursor = _CURSOR.validate_python(row.cursor)
    if isinstance(cursor, StoredReaderCursorPositioned):
        return ReaderCursorPositioned(revision=row.revision, locator=cursor.locator)
    return ReaderCursorUnresolved(revision=row.revision, **cursor.model_dump(exclude={"tag"}))


def load_capture(
    db: Session, *, viewer_id: UUID, capture_id: UUID, expected_identity: str | None = None
) -> ReaderCursorSnapshot:
    from nexus.services.reader_document import read_capture_document
    from nexus.services.x_source import require_readable_x_capture

    require_readable_x_capture(db, viewer_id=viewer_id, capture_id=capture_id)
    row = db.execute(
        text(
            "SELECT locator, revision FROM reader_capture_state WHERE user_id=:viewer AND capture_id=:capture"
        ),
        {"viewer": viewer_id, "capture": capture_id},
    ).one_or_none()
    if row is None and expected_identity is None:
        return ReaderCursorEmpty()
    document = read_capture_document(db, viewer_id, capture_id)
    if expected_identity is not None and document.identity != expected_identity:
        raise ConflictError(ApiErrorCode.E_READER_CONTENT_CHANGED, "Capture composition changed")
    if row is None:
        return ReaderCursorEmpty()
    before = XReaderResumeState.model_validate(row.locator)
    same = _unit_for(before, document.units)
    offset = before.locations.text_offset
    if (
        same
        and same.x_post
        and same.x_post.owner
        and same.x_post.owner.capture_id == before.capture_id
        and same.x_post.owner.fragment_id == before.fragment_id
        and same.x_post.source_revision_id == before.source_revision_id
        and offset is not None
        and 0 <= offset <= same.char_count
    ):
        return ReaderCursorPositioned(revision=row.revision, locator=before)
    quote = before.text
    prefix = quote.quote_prefix or ""
    excerpt = prefix + (quote.quote or "") + (quote.quote_suffix or "")
    candidates = [
        unit
        for unit in document.units
        if unit.x_post and unit.x_post.owner and unit.x_post.owner.capture_id == before.capture_id
    ]
    match = _unique_match(excerpt, candidates) if quote.quote else None
    if match:
        unit, start = match
        post = unit.x_post
        assert post and post.owner
        at = start + len(prefix)
        after = XReaderResumeState(
            kind="x",
            occurrence_id=unit.id,
            capture_id=post.owner.capture_id,
            fragment_id=post.owner.fragment_id,
            source_revision_id=post.source_revision_id,
            locations=ReaderTextLocations(
                text_offset=at,
                progression=None,
                total_progression=_progress(document.units, unit.id, at),
                position=None,
            ),
            text=quote,
        )
        return ReaderCursorPositioned(revision=row.revision, locator=after)
    return ReaderCursorUnresolved(
        revision=row.revision,
        previous_locator=before,
        from_generation=None,
        capture_id=before.capture_id,
        source_revision_id=before.source_revision_id,
        excerpt=excerpt,
        offset_in_excerpt=len(prefix),
    )


def save_capture(
    viewer_id: UUID, capture_id: UUID, write: CaptureCursorWrite
) -> ReaderCursorSnapshot:
    from nexus.services.consumption import viewer_txn
    from nexus.services.reader_document import read_capture_document

    def run(db: Session) -> ReaderCursorSnapshot:
        current = load_capture(db, viewer_id=viewer_id, capture_id=capture_id)
        document = read_capture_document(db, viewer_id, capture_id)
        if write.expected_identity != document.identity:
            raise ConflictError(
                ApiErrorCode.E_READER_CONTENT_CHANGED, "Capture composition changed"
            )
        locator = write.locator
        unit = _unit_for(locator, document.units)
        post = unit.x_post if unit else None
        offset = locator.locations.text_offset
        if (
            unit is None
            or post is None
            or post.owner is None
            or post.owner.capture_id != locator.capture_id
            or post.owner.fragment_id != locator.fragment_id
            or post.source_revision_id != locator.source_revision_id
            or offset is None
            or offset > unit.char_count
        ):
            raise InvalidRequestError(message="Cursor must address this capture occurrence")
        if isinstance(current, ReaderCursorPositioned) and current.locator == locator:
            return current
        if (
            current.revision != write.base_revision
            or isinstance(current, ReaderCursorUnresolved)
            and not write.adopt_unresolved
        ):
            raise ConflictError(
                ApiErrorCode.E_READER_STATE_CONFLICT,
                "Capture position changed",
                details={"current": current.model_dump(mode="json")},
            )
        db.execute(
            text("""
            INSERT INTO reader_capture_state(user_id,capture_id,locator,revision)
            VALUES (:viewer,:capture,:locator,:revision)
            ON CONFLICT (user_id,capture_id) DO UPDATE SET locator=excluded.locator,revision=excluded.revision
        """).bindparams(bindparam("locator", type_=JSONB)),
            {
                "viewer": viewer_id,
                "capture": capture_id,
                "locator": locator.model_dump(mode="json"),
                "revision": current.revision + 1,
            },
        )
        return ReaderCursorPositioned(revision=current.revision + 1, locator=locator)

    return viewer_txn("capture_cursor_write", viewer_id, run)


def save(
    db: Session, *, viewer_id: UUID, media_id: UUID, kind: str, write: CursorWrite
) -> tuple[ReaderCursorPositioned, bool]:
    """Equal to the current one -> current (a resend that landed: not accepted again when its
    base is stale, so a fence still retires it); from a stale base -> 409 with current; else
    admit the locator and write the next revision (I6). The flag says whether the save was
    accepted."""
    scope = read_media_text_scope(db, media_id) if kind == "text_part" else None
    if scope is not None:
        kind = scope.source_format
    is_x = isinstance(write.locator, XReaderResumeState)
    if (is_x and kind not in ("web_article", "epub")) or (
        not is_x and write.locator.kind != _LOCATOR_KIND[kind]
    ):
        raise InvalidRequestError(
            message=f"Reader state kind '{write.locator.kind}' does not match media kind '{kind}'"
        )
    current = load(db, viewer_id=viewer_id, media_id=media_id)
    if isinstance(current, ReaderCursorPositioned) and current.locator == write.locator:
        return current, write.base_revision == current.revision
    if write.base_revision != current.revision or (
        isinstance(current, ReaderCursorUnresolved) and not write.adopt_unresolved
    ):
        raise ConflictError(
            ApiErrorCode.E_READER_STATE_CONFLICT,
            "Reader cursor was updated or needs explicit adoption",
            details={"current": current.model_dump(mode="json")},
        )
    if scope is not None:
        locator = write.locator
        if not isinstance(locator, (EpubReaderResumeState, WebReaderResumeState)):
            raise InvalidRequestError(message="Piece cursor requires a source text locator")
        try:
            fragment_id = UUID(str(locator.target.fragment_id))
        except ValueError as error:
            raise InvalidRequestError(
                message="piece cursor fragment identity must be canonical"
            ) from error
        offset = locator.locations.text_offset
        interval = next(
            (item for item in scope.fragment_intervals if item.fragment_id == fragment_id), None
        )
        if interval is None or offset is None:
            raise InvalidRequestError(message="piece cursor is outside its text")
        if not interval.contains_caret(offset):
            raise InvalidRequestError(message="piece cursor is outside its displayed text")
        if isinstance(locator, EpubReaderResumeState):
            href = db.scalar(
                text(
                    "SELECT package_href FROM epub_fragment_sources WHERE fragment_id=:id AND media_id=:source"
                ),
                {"id": fragment_id, "source": scope.source_media_id},
            )
            if href != locator.target.href_path:
                raise InvalidRequestError(message="Piece cursor has another source path")
    elif isinstance(write.locator, XReaderResumeState):
        _admit_x(db, viewer_id, media_id, write.locator)
    elif isinstance(write.locator, EpubReaderResumeState):
        _admit_epub(db, media_id, write.locator)
    elif isinstance(write.locator, WebReaderResumeState):
        _admit_web(db, media_id, write.locator)
    revision = _write(
        db,
        viewer_id,
        media_id,
        StoredReaderCursorPositioned(locator=write.locator).model_dump(mode="json"),
    )
    return ReaderCursorPositioned(revision=revision, locator=write.locator), True


def fence(db: Session, *, viewer_id: UUID, media_id: UUID) -> None:
    """Retire earlier saves without moving the bookmark."""
    db.execute(
        text("""
            INSERT INTO reader_media_state (user_id, media_id, cursor, revision)
            VALUES (:viewer_id, :media_id, NULL, 1)
            ON CONFLICT (user_id, media_id) DO UPDATE
            SET revision = reader_media_state.revision + 1
        """),
        {"viewer_id": viewer_id, "media_id": media_id},
    )


def reset(db: Session, *, viewer_id: UUID, media_id: UUID) -> None:
    """Replace the cursor with a revisioned Empty tombstone."""
    _write(db, viewer_id, media_id, None)


def _write(db: Session, viewer_id: UUID, media_id: UUID, cursor: object | None) -> int:
    return db.scalar(
        text("""
            INSERT INTO reader_media_state (user_id, media_id, cursor, revision)
            VALUES (:viewer_id, :media_id, CAST(:cursor AS jsonb), 1)
            ON CONFLICT (user_id, media_id) DO UPDATE
            SET cursor = EXCLUDED.cursor, revision = reader_media_state.revision + 1
            RETURNING revision
        """).bindparams(bindparam("cursor", type_=JSONB(none_as_null=True))),
        {"viewer_id": viewer_id, "media_id": media_id, "cursor": cursor},
    )


def _admit_x(db: Session, viewer_id: UUID, media_id: UUID, locator: XReaderResumeState) -> None:
    unit = _unit_for(locator, _document(db, media_id, viewer_id).units)
    source = unit.x_post if unit is not None else None
    offset = locator.locations.text_offset
    if (
        source is None
        or source.owner is None
        or source.owner.capture_id != locator.capture_id
        or source.owner.fragment_id != locator.fragment_id
        or source.source_revision_id != locator.source_revision_id
        or offset is None
        or unit is None
        or offset > unit.char_count
    ):
        raise InvalidRequestError(message="X cursor must address the current post occurrence")


def _admit_epub(db: Session, media_id: UUID, locator: EpubReaderResumeState) -> None:
    """An EPUB cursor addresses an owned source fragment at a real offset or anchor."""
    source = db.execute(
        text("""
            SELECT char_length(f.canonical_text) AS char_count, s.package_href, f.html_sanitized
            FROM fragments f
            JOIN epub_fragment_sources s ON s.media_id = f.media_id AND s.fragment_id = f.id
            WHERE f.media_id = :media_id AND f.id = :fragment_id
        """),
        {"media_id": media_id, "fragment_id": locator.target.fragment_id},
    ).one_or_none()
    if source is None or source.package_href != locator.target.href_path:
        raise InvalidRequestError(message="EPUB cursor must address an owned source fragment")
    offset, anchor = locator.locations.text_offset, locator.target.anchor_id
    if offset is not None:
        if offset > source.char_count:
            raise InvalidRequestError(message="EPUB cursor offset exceeds its source fragment")
    elif anchor is None:
        raise InvalidRequestError(message="EPUB cursor requires an exact offset or source anchor")
    elif anchor not in canonicalize_structure(source.html_sanitized).anchors:
        raise InvalidRequestError(message="EPUB cursor anchor must identify one source element")


def _admit_web(db: Session, media_id: UUID, locator: WebReaderResumeState) -> None:
    """A web cursor names a canonical owned fragment id and a real offset."""
    try:
        fragment_id = UUID(locator.target.fragment_id)
    except ValueError:
        fragment_id = None
    if fragment_id is None or str(fragment_id) != locator.target.fragment_id:
        raise InvalidRequestError(message="Web cursor fragment identity must be canonical")
    char_count = db.scalar(
        text(
            "SELECT char_length(canonical_text) FROM fragments"
            " WHERE media_id = :media_id AND id = :fragment_id"
            " AND NOT EXISTS (SELECT 1 FROM x_post_media WHERE media_id = :media_id)"
        ),
        {"media_id": media_id, "fragment_id": fragment_id},
    )
    if char_count is None:
        raise InvalidRequestError(message="Web cursor must address an owned source fragment")
    offset = locator.locations.text_offset
    if offset is not None and offset > char_count:
        raise InvalidRequestError(message="Web cursor offset exceeds its source fragment")


def reconcile_part_bounds(db: Session, media_id: UUID) -> None:
    """Keep canonical in-scope cursors; excluded cursors require explicit adoption."""
    scope = read_media_text_scope(db, media_id)
    total = sum(interval.slice_char_count for interval in scope.fragment_intervals)
    for row in db.execute(
        text(
            "SELECT user_id,cursor FROM reader_media_state WHERE media_id=:id AND cursor IS NOT NULL FOR UPDATE"
        ),
        {"id": media_id},
    ):
        cursor = _CURSOR.validate_python(row.cursor)
        if not isinstance(cursor, StoredReaderCursorPositioned):
            continue
        locator = cursor.locator
        if not isinstance(locator, (EpubReaderResumeState, WebReaderResumeState)):
            raise AssertionError("Piece cursor has no canonical text point")
        offset = locator.locations.text_offset
        fragment_id = UUID(str(locator.target.fragment_id))
        preceding = 0
        position = None
        for interval in scope.fragment_intervals:
            if (
                interval.fragment_id == fragment_id
                and offset is not None
                and interval.contains_caret(offset)
            ):
                position = preceding + offset - interval.slice_start_offset
                break
            preceding += interval.slice_char_count
        if position is not None:
            updated = locator.model_copy(
                update={
                    "locations": locator.locations.model_copy(
                        update={"total_progression": position / total if total else 0.0}
                    )
                }
            )
            if updated != locator:
                _write(
                    db,
                    row.user_id,
                    media_id,
                    StoredReaderCursorPositioned(locator=updated).model_dump(mode="json"),
                )
            continue
        previous = locator.model_copy(
            update={"text": ReaderQuoteContext(quote=None, quote_prefix=None, quote_suffix=None)}
        )
        unresolved = StoredReaderCursorUnresolved(
            previous_locator=previous,
            from_generation=scope.body_generation - 1,
            capture_id=None,
            source_revision_id=None,
            excerpt="",
            offset_in_excerpt=0,
        )
        _write(db, row.user_id, media_id, unresolved.model_dump(mode="json"))
    db.execute(
        text(
            "UPDATE consumption_overrides SET status=NULL,revision=revision+1 WHERE media_id=:id AND status='finished'"
        ),
        {"id": media_id},
    )
