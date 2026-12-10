"""Browser composition: reserved preview bands and paged resources or occurrences.

Each explicit phase returns a complete ranking. Eligible hybrid phases admit before
embedding and their one snapshot; expected provider failure waits for scope authorization.
Lexical phases never call the provider or neighbour query. Visible SQL facts determine
admission and order; canonical items own activation, including unavailable locations.
A full resource prefix omits chunk neighbours only when selected media have lexical
passages or no current eligible vectors; the prefix includes its continuation row.
Preview omits chunk neighbours only when eight lexical inside owners fill its prefix
and each selected media has a lexical child or no current eligible model vector.
Full reads share database-wide backend admission; direct preview and one-character
reads remain independent. Strict evidence retrieval remains in service.py.
Direct preview matches only literal names and contributor aliases; it has no
indexed scoring, passage annotation, provider or vector read.
Request stages pair monotonic boundaries with the logger's UTC timestamps; an end
marks the owner leaving its scope on return or failure, not a successful response.
"""

import asyncio
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass, replace
from typing import Literal, cast
from uuid import UUID

from provider_runtime.errors import CredentialMissing, NonGenerationCallFailed
from provider_runtime.retry import DEFAULT_RETRY
from provider_runtime.types import TransientExhausted
from sqlalchemy.orm import Session

from nexus.db.session import open_async_session
from nexus.errors import ApiError, ApiErrorCode, InvalidRequestError
from nexus.logging import get_logger
from nexus.schemas.search import (
    NameMatch,
    PreviewPhase,
    SearchActionOwnerOut,
    SearchMediaActionOwnerOut,
    SearchMessageActionOwnerOut,
    SearchOccurrenceOut,
    SearchPassagesResponse,
    SearchPhase,
    SearchPreviewResponse,
    SearchResourceOut,
    SearchResourcesResponse,
    SearchResponse,
    SearchView,
    SemanticStatus,
)
from nexus.schemas.search_types import SearchPageInfo
from nexus.services.chat.reads import message_turns
from nexus.services.contributors import resolve_contributor_ids_by_handles
from nexus.services.embeddings import embed_texts_async, embedding_model
from nexus.services.media import media_summaries
from nexus.services.resource_graph.refs import ResourceRef, assert_resource_ref
from nexus.services.search import navigation
from nexus.services.search.admission import search_session_async
from nexus.services.search.indexed import IndexedRead, present
from nexus.services.search.indexed import read as indexed_read
from nexus.services.search.query import (
    FORMAT_STORAGE,
    DiscoveryQuery,
    decode_cursor,
    encode_cursor,
    is_offset,
)
from nexus.services.search.scope import authorize_scope, scope_predicate
from nexus.services.search.semantic import Embedding, has_media_vectors
from nexus.services.search.service import read_snapshot
from nexus.services.search.sources import (
    GENERATED_FAMILIES,
    SEMANTIC,
    DiscoveryHit,
    Retrieval,
    discovery_neighbours,
)

logger = get_logger(__name__)

_SAVED = frozenset({"highlight", "highlight_annotation", "passage_anchor"})
_PASSAGES = GENERATED_FAMILIES | _SAVED | {"note_block", "message"}


@dataclass(frozen=True, slots=True)
class _Resource:
    ref: ResourceRef
    own: DiscoveryHit | None
    passage: DiscoveryHit | None

    @property
    def section(self) -> Literal["primary", "saved", "inside"]:
        return "inside" if self.own is None else "saved" if self.own.family in _SAVED else "primary"

    @property
    def order(self) -> tuple[int, int, int, float, str, str]:
        hit = self.own or self.passage
        assert hit is not None  # Every resource is admitted by its own match or a child.
        band = {"primary": 0, "saved": 1, "inside": 2}[self.section]
        return (band, -hit.name_tier, -hit.lexical, -hit.relevance, hit.sort_label, self.ref.uri)


def _families(query: DiscoveryQuery, *, passages: bool, direct: bool) -> tuple[str, ...]:
    return tuple(
        family
        for family in query.families
        if (not passages or (query.text and family in _PASSAGES))
        and (not direct or family not in GENERATED_FAMILIES)
        and scope_predicate(family, (query.scope,), None) is not None
    )


async def _embedding(
    query: DiscoveryQuery, families: Sequence[str], phase: PreviewPhase
) -> tuple[Embedding | None, ApiError | None]:
    if phase != "hybrid" or len(query.text) < 2 or not SEMANTIC.keys() & set(families):
        return None, None
    logger.info("search.provider.begin", mono_ns=time.monotonic_ns())
    try:
        vectors = await embed_texts_async(
            [query.text], retry=replace(DEFAULT_RETRY, max_attempts=1)
        )
        return (embedding_model(), vectors[0]), None
    except asyncio.CancelledError:
        logger.info("search.provider.cancelled", mono_ns=time.monotonic_ns())
        raise
    except (NonGenerationCallFailed, CredentialMissing) as exc:
        logger.info(
            "search.provider.failed", error_type=type(exc).__name__, mono_ns=time.monotonic_ns()
        )
        if isinstance(exc, NonGenerationCallFailed) and not isinstance(
            exc.failure, TransientExhausted
        ):
            # justify-defect: query context overflow is not provider unavailability.
            raise
        # Scope authorization in the snapshot takes precedence over expected unavailability.
        return None, ApiError(
            ApiErrorCode.E_EMBEDDING_PROVIDER_UNAVAILABLE,
            "Related matches are unavailable.",
        )
    finally:
        logger.info("search.provider.end", mono_ns=time.monotonic_ns())


def _snapshot[T](db: Session, deadline: float, read: Callable[[Session], T]) -> T:
    logger.info("search.snapshot.begin", mono_ns=time.monotonic_ns())
    try:
        return read_snapshot(db, read, deadline=deadline)
    finally:
        logger.info("search.snapshot.end", mono_ns=time.monotonic_ns())


def _retrieval(
    db: Session,
    viewer_id: UUID,
    query: DiscoveryQuery,
    k: int,
    embedding: Embedding | None,
    failure: ApiError | None,
) -> Retrieval:
    logger.info("search.retrieval_setup.begin", mono_ns=time.monotonic_ns())
    try:
        authorize_scope(db, viewer_id, query.scope)
        if failure is not None:
            raise failure
        authors = resolve_contributor_ids_by_handles(db, query.authors) if query.authors else None
        return Retrieval(
            viewer_id=viewer_id,
            terms=query.text,
            k=k,
            scopes=(query.scope,),
            content_kinds=tuple(FORMAT_STORAGE[f] for f in query.formats),
            contributor_ids=None if authors is None else list(authors.values()),
            roles=query.roles,
            embedding=embedding,
        )
    finally:
        logger.info("search.retrieval_setup.end", mono_ns=time.monotonic_ns())


def _neighbours(
    db: Session, r: Retrieval, families: Sequence[str]
) -> dict[str, list[tuple[UUID, float]]]:
    if r.embedding is None:
        return {}
    logger.info("search.initial_neighbours.begin", mono_ns=time.monotonic_ns())
    try:
        return {
            family: discovery_neighbours(db, r, family) for family in families if family in SEMANTIC
        }
    finally:
        logger.info("search.initial_neighbours.end", mono_ns=time.monotonic_ns())


def _rank(
    facts: IndexedRead, r: Retrieval, families: Sequence[str], *, group: bool
) -> list[DiscoveryHit]:
    return sorted(
        (
            hit
            for family in families
            for hit in facts.rank(
                (family,), k=r.k, group_owners=group and family in GENERATED_FAMILIES
            )
        ),
        key=lambda hit: hit.order,
    )


def _resources(hits: Sequence[DiscoveryHit]) -> list[_Resource]:
    resources = {h.ref: _Resource(h.ref, h, None) for h in hits if h.owner is None}
    for hit in hits:
        if hit.owner is None:
            continue
        row = resources.get(hit.owner)
        if row is None:
            resources[hit.owner] = _Resource(hit.owner, None, hit)
        elif row.passage is None:
            resources[hit.owner] = replace(row, passage=hit)
    return sorted(resources.values(), key=lambda row: row.order)


def _classify_owners(
    facts: IndexedRead, hits: list[DiscoveryHit], families: Sequence[str]
) -> list[DiscoveryHit]:
    """A generated candidate's direct admission does not depend on a previous limit."""
    direct = {hit.ref for hit in hits if hit.owner is None}
    owners = {hit.owner for hit in hits if hit.owner is not None and hit.owner not in direct}
    identities = [owner.id for owner in owners if owner.scheme == "media"]
    if identities and "media" in families:
        hits += facts.rank(("media",), k=len(identities), group_owners=False, identities=identities)
    return sorted(hits, key=lambda hit: hit.order)


def _enrich(
    facts: IndexedRead,
    rows: Sequence[_Resource],
    families: Sequence[str],
) -> list[_Resource]:
    children: dict[ResourceRef, DiscoveryHit] = {}
    for family in families:
        if family not in GENERATED_FAMILIES:
            continue
        owners = [row.ref.id for row in rows if row.ref.scheme == "media"]
        if not owners:
            continue
        for hit in facts.rank(
            (family,),
            k=len(owners),
            group_owners=True,
            owners=owners,
        ):
            assert hit.owner is not None
            prior = children.get(hit.owner)
            if prior is None or hit.order < prior.order:
                children[hit.owner] = hit
    return [replace(row, passage=children.get(row.ref, row.passage)) for row in rows]


def _present(
    db: Session,
    facts: IndexedRead,
    viewer_id: UUID,
    terms: str,
    resources: Sequence[_Resource],
    occurrences: Sequence[DiscoveryHit],
) -> tuple[list[SearchResourceOut], list[SearchOccurrenceOut]]:
    logger.info("search.presentation.begin", mono_ns=time.monotonic_ns())
    try:
        hits = {
            (hit.ref, hit.reading_media_id): hit
            for row in resources
            for hit in (row.own, row.passage)
            if hit is not None
        }
        hits.update(((hit.ref, hit.reading_media_id), hit) for hit in occurrences)
        shown = present(
            db,
            facts,
            viewer_id=viewer_id,
            refs=[(row.ref, row.own.reading_media_id if row.own else None) for row in resources]
            + list(hits),
            hits=list(hits.values()),
            terms=terms,
        )

        # Only independently presented rows open menus; nested evidence uses its parent's menu.
        keys = [(hit.ref.uri, hit.reading_media_id) for hit in occurrences] + [
            (row.ref.uri, row.own.reading_media_id if row.own else None) for row in resources
        ]
        media_refs = {}
        for key in keys:
            item, _ = shown[key]
            if (
                not item.missing
                and item.ref != item.action_ref
                and item.action_ref.startswith("media:")
            ):
                media_refs[key] = assert_resource_ref(item.action_ref)
        media = media_summaries(
            db, viewer_id=viewer_id, media_ids=sorted({ref.id for ref in media_refs.values()})
        )
        media_by_occurrence = {
            key: SearchMediaActionOwnerOut(kind="Media", summary=media[ref.id])
            for key, ref in media_refs.items()
            if ref.id in media
        }
        items = [shown[key][0] for key in keys]
        library_owners = navigation.library_action_owners(db, viewer_id=viewer_id, items=items)
        turns = message_turns(
            db,
            viewer_id=viewer_id,
            message_ids={
                assert_resource_ref(item.action_ref).id
                for item in items
                if not item.missing and item.action_ref.startswith("message:")
            },
        )
        ref_owners = library_owners | {
            f"message:{identity}": SearchMessageActionOwnerOut(
                kind="Message",
                run_id=turn.run_id,
                user_message_id=turn.user_message_id,
                can_retry=turn.can_retry,
                can_delete=turn.can_delete,
            )
            for identity, turn in turns.items()
        }

        def action_owner(key: tuple[str, UUID | None]) -> SearchActionOwnerOut | None:
            return media_by_occurrence.get(key) or ref_owners.get(shown[key][0].action_ref)

        def occurrence(hit: DiscoveryHit, *, nested: bool = False) -> SearchOccurrenceOut:
            key = hit.ref.uri, hit.reading_media_id
            item, match = shown[key]
            return SearchOccurrenceOut(
                item=item,
                action_owner=None if nested else action_owner(key),
                match=match,
                match_method="lexical" if hit.lexical else "semantic",
                matched_field="annotation"
                if hit.family == "highlight_annotation"
                else "quote"
                if hit.family == "highlight"
                else None,
            )

        presented_resources = []
        for row in resources:
            key = row.ref.uri, row.own.reading_media_id if row.own else None
            item, match = shown[key]
            presented_resources.append(
                SearchResourceOut(
                    section=row.section,
                    item=item,
                    action_owner=action_owner(key),
                    name_match=cast(
                        NameMatch | None, (None, "substring", "prefix", "exact")[row.own.name_tier]
                    )
                    if row.own
                    else None,
                    match=match if row.own and terms else None,
                    match_method=("lexical" if row.own.lexical else "semantic")
                    if row.own and terms
                    else None,
                    matched_field="annotation"
                    if row.own and row.own.family == "highlight_annotation"
                    else "quote"
                    if row.own and row.own.family == "highlight"
                    else None,
                    matching_passage=occurrence(row.passage, nested=True) if row.passage else None,
                )
            )
        return presented_resources, [occurrence(hit) for hit in occurrences]
    finally:
        logger.info("search.presentation.end", mono_ns=time.monotonic_ns())


async def search(
    viewer_id: UUID,
    query: DiscoveryQuery,
    *,
    phase: SearchPhase,
    deadline: float,
    view: SearchView,
    cursor: str | None,
    limit: int,
) -> SearchResponse:
    return await search_projected(
        viewer_id,
        query,
        phase=phase,
        deadline=deadline,
        view=view,
        cursor=cursor,
        limit=limit,
        project=lambda _db, result, _limited: result,
    )


async def search_projected[T](
    viewer_id: UUID,
    query: DiscoveryQuery,
    *,
    phase: SearchPhase,
    deadline: float,
    view: SearchView,
    cursor: str | None,
    limit: int,
    project: Callable[[Session, SearchResponse, bool], T],
    require_search_admission: bool = False,
) -> T:
    """Capture a transport's targets in the snapshot which admitted and ranked its hits."""
    offset = 0
    if cursor is not None:
        payload = decode_cursor(cursor)
        position = payload.get("offset")
        if (
            set(payload) != {"offset", "query_fingerprint", "phase"}
            or not is_offset(position)
            or payload.get("phase") != phase
        ):
            raise InvalidRequestError(ApiErrorCode.E_INVALID_CURSOR, "Invalid discovery cursor")
        if payload.get("query_fingerprint") != query.fingerprint(viewer_id, view, phase):
            raise InvalidRequestError(
                ApiErrorCode.E_INVALID_CURSOR, "Cursor belongs to another search"
            )
        offset = position
    families = _families(query, passages=view == "passages", direct=len(query.text) < 2)

    limited = False

    def page(more: bool) -> SearchPageInfo:
        nonlocal limited
        limited = more and not is_offset(offset + limit)
        more = more and not limited
        return SearchPageInfo(
            has_more=more,
            next_cursor=encode_cursor(
                {
                    "offset": offset + limit,
                    "query_fingerprint": query.fingerprint(viewer_id, view, phase),
                    "phase": phase,
                }
            )
            if more
            else None,
        )

    def read(db: Session) -> SearchResponse:
        r = _retrieval(db, viewer_id, query, offset + limit + 1, embedding, failure)
        if not query.requests_read:
            return (
                SearchResourcesResponse(
                    phase=phase, results=[], page=page(False), semantic_status=status
                )
                if view == "resources"
                else SearchPassagesResponse(
                    phase=phase, results=[], page=page(False), semantic_status=status
                )
            )
        defer_chunks = (
            view == "resources" and r.embedding is not None and "content_chunk" in families
        )
        neighbour_families = (
            tuple(f for f in families if f != "content_chunk") if defer_chunks else families
        )
        neighbours = _neighbours(db, r, neighbour_families)
        logger.info("search.indexed.begin", mono_ns=time.monotonic_ns())
        try:
            facts = indexed_read(db, r, families, neighbours, group_owners=view == "resources")
        finally:
            logger.info("search.indexed.end", mono_ns=time.monotonic_ns())
        hits = _rank(facts, r, families, group=view == "resources")
        if view == "resources":
            rows = _resources(_classify_owners(facts, hits, families))
            selected = _enrich(facts, rows[offset : offset + limit], families)
            if defer_chunks:
                assert r.embedding is not None
                missing = [
                    row.ref.id
                    for row in selected
                    if row.ref.scheme == "media"
                    and (row.passage is None or not row.passage.lexical)
                ]
                # Known rows dominate new semantic-only inside owners. Only a
                # selected media's missing child can still change this full page.
                if len(rows) < r.k or (
                    missing and has_media_vectors(db, r.embedding[0], missing, r.viewer_id)
                ):
                    logger.info("search.extra_semantic.begin", mono_ns=time.monotonic_ns())
                    try:
                        facts = facts.with_semantic(
                            db, r, {"content_chunk": discovery_neighbours(db, r, "content_chunk")}
                        )
                    finally:
                        logger.info("search.extra_semantic.end", mono_ns=time.monotonic_ns())
                    hits = _rank(facts, r, families, group=True)
                    rows = _resources(_classify_owners(facts, hits, families))
                    selected = _enrich(facts, rows[offset : offset + limit], families)
            more = len(rows) > offset + limit
            resources, _ = _present(db, facts, viewer_id, query.text, selected, ())
            return SearchResourcesResponse(
                phase=phase, results=resources, page=page(more), semantic_status=status
            )
        distinct = {}
        for hit in hits:
            distinct.setdefault(hit.ref, hit)
        unique = list(distinct.values())
        more = len(unique) > offset + limit
        _, passages = _present(
            db, facts, viewer_id, query.text, (), unique[offset : offset + limit]
        )
        return SearchPassagesResponse(
            phase=phase, results=passages, page=page(more), semantic_status=status
        )

    async with (
        open_async_session()
        if not require_search_admission
        and (len(query.text) < 2 or not query.requests_read or not families)
        else search_session_async(deadline=deadline, purpose="request")
    ) as database:
        embedding, failure = await _embedding(query, families, phase)
        status: SemanticStatus = "used" if embedding is not None else "not_requested"
        return await database.run_sync(
            lambda db: _snapshot(db, deadline, lambda snap: project(snap, read(snap), limited))
        )


async def preview(
    viewer_id: UUID,
    query: DiscoveryQuery,
    *,
    phase: PreviewPhase,
    deadline: float,
) -> SearchPreviewResponse:
    direct = phase == "direct" or len(query.text) < 2
    families = _families(query, passages=False, direct=direct)

    def read(db: Session) -> SearchPreviewResponse:
        r = replace(
            _retrieval(db, viewer_id, query, 8, embedding, failure),
            exclude_viewer_authored=True,
        )
        if not query.requests_read:
            return SearchPreviewResponse(
                phase=phase, resources=[], saved=[], passages=[], semantic_status=status
            )
        if phase == "direct":
            return SearchPreviewResponse(
                phase=phase,
                resources=navigation.resources(db, r, families),
                saved=[],
                passages=[],
                semantic_status=status,
            )
        defer_chunks = r.embedding is not None and "content_chunk" in families
        neighbour_families = (
            tuple(f for f in families if f != "content_chunk") if defer_chunks else families
        )
        neighbours = _neighbours(db, r, neighbour_families)
        logger.info("search.indexed.begin", mono_ns=time.monotonic_ns())
        try:
            facts = indexed_read(db, r, families, neighbours, group_owners=True)
        finally:
            logger.info("search.indexed.end", mono_ns=time.monotonic_ns())
        primary = [f for f in families if f not in GENERATED_FAMILIES | _SAVED]
        saved_families = [f for f in families if f in _SAVED]

        def compose(
            facts: IndexedRead,
        ) -> tuple[list[_Resource], list[_Resource], list[DiscoveryHit]]:
            rows = [_Resource(h.ref, h, None) for h in _rank(facts, r, primary, group=False)[:8]]
            saved = [
                _Resource(h.ref, h, None) for h in _rank(facts, r, saved_families, group=False)[:8]
            ]
            rows = _enrich(facts, rows, families)
            inside: list[DiscoveryHit] = []
            for family in families:
                if family not in GENERATED_FAMILIES:
                    continue
                inside.extend(
                    facts.rank(
                        (family,),
                        k=8,
                        group_owners=True,
                        excluded_owners=[row.ref.id for row in rows if row.ref.scheme == "media"],
                    )
                )
            distinct: dict[ResourceRef | None, DiscoveryHit] = {}
            for hit in sorted(
                inside, key=lambda h: (*h.order[:-1], h.owner.uri if h.owner else h.ref.uri)
            ):
                distinct.setdefault(hit.owner, hit)
            return rows, saved, list(distinct.values())[:8]

        rows, saved, inside = compose(facts)
        if defer_chunks:
            assert r.embedding is not None
            missing = [
                row.ref.id
                for row in rows
                if row.ref.scheme == "media" and (row.passage is None or not row.passage.lexical)
            ]
            if (
                len(inside) < 8
                or any(not hit.lexical for hit in inside)
                or (missing and has_media_vectors(db, r.embedding[0], missing, r.viewer_id))
            ):
                logger.info("search.extra_semantic.begin", mono_ns=time.monotonic_ns())
                try:
                    facts = facts.with_semantic(
                        db, r, {"content_chunk": discovery_neighbours(db, r, "content_chunk")}
                    )
                finally:
                    logger.info("search.extra_semantic.end", mono_ns=time.monotonic_ns())
                rows, saved, inside = compose(facts)
        resources, passages = _present(db, facts, viewer_id, query.text, rows + saved, inside)
        return SearchPreviewResponse(
            phase=phase,
            resources=resources[: len(rows)],
            saved=resources[len(rows) :],
            passages=passages,
            semantic_status=status,
        )

    async with (
        open_async_session()
        if direct or not query.requests_read or not families
        else search_session_async(deadline=deadline, purpose="request")
    ) as database:
        embedding, failure = await _embedding(query, families, phase)
        status: SemanticStatus = "used" if embedding is not None else "not_requested"
        return await database.run_sync(lambda db: _snapshot(db, deadline, read))
