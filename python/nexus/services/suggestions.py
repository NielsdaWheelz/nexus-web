"""Selection candidates and current eligibility shared by every destination.

Bounded deterministic retrieval supplies candidates for editorial publication.
Quick reads directly applies its time/progress policy without a model.
"""

from __future__ import annotations

import json
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.engine import RowMapping
from sqlalchemy.orm import Session

from nexus.auth.permissions import visible_content_credit_rows_sql, visible_media_ids_cte_sql
from nexus.schemas.suggestions import (
    FeedSuggestionTargetOut,
    MediaSuggestionTargetOut,
    QuickReadsOut,
    SuggestionItemOut,
    SuggestionTargetOut,
)
from nexus.services import (
    daily_selection,
    libraries,
    library_entries,
    reading_time,
    selection_context,
)
from nexus.services import media as media_service
from nexus.services.consumption import lectern, projection
from nexus.services.content_indexing import reading_chunks_sql
from nexus.services.feeds.queries import (
    active_subscription_rows_sql,
    catalog_feed_ids_sql,
    hydrate_compact_feed_targets,
)
from nexus.services.media_text_scope import x_capture_scope_rows_sql
from nexus.services.resource_graph.liveness import edge_live_sql
from nexus.services.resource_graph.owners import owner_rows_sql
from nexus.services.resource_graph.refs import ResourceRef

SUGGESTION_ANCHOR_LIMIT = 5
_PER_FAMILY = 20
_EDGE_ORIGINS = ["user", "citation", "note_body", "document_embed", "discovery"]
# Human-reviewed calibration: a neighbour ranks only under this exact embedding
# identity at this similarity. Another model yields no Similar evidence.
_EMBEDDING = ("openai", "openai_text_embedding_3_small_256_v1", 256)
_MIN_SIMILARITY = 0.80

Mode = Literal["suggestions", "daily", "browse"]
Surface = Literal["lectern", "library", "default_library", "daily", "browse"]


@dataclass(frozen=True, slots=True)
class SuggestionsSelection:
    library_id: UUID | None


@dataclass(frozen=True, slots=True)
class BrowseSelection:
    pass


@dataclass(frozen=True, slots=True)
class QuickReadSelection:
    pass


@dataclass(frozen=True, slots=True)
class DailySelection:
    window: daily_selection.DailyWindow


Selection = SuggestionsSelection | QuickReadSelection | DailySelection | BrowseSelection


@dataclass(frozen=True, slots=True)
class _Candidate:
    scheme: Literal["media", "podcast", "feed"]
    id: UUID
    family: str
    lane: int  # Connected, SharedAuthor, UserText, Similar, then direct recency
    lane_strength: int | None  # position in the lane's own strength order
    strength: int  # position inside the family
    reason: str
    media_kind: str | None
    anchor: int | None
    author: UUID | None
    feed: UUID | None


def build_quick_reads(db: Session, *, viewer_id: UUID) -> QuickReadsOut:
    return QuickReadsOut(
        items=[
            SuggestionItemOut(target=item.target, rationale=None)
            for item in _hydrate(
                db, viewer_id, select_refs(db, viewer_id=viewer_id, selection=QuickReadSelection())
            )
        ]
    )


def _quick_refs(db: Session, *, viewer_id: UUID) -> list[ResourceRef]:
    """Up to five visible unfinished documents with under ten minutes left, Lectern members
    included: in progress first (most recently read), then newest added."""
    rows = (
        db.execute(
            text(f"""
            WITH eligible AS (
                SELECT d.media_id, COALESCE(part.source_media_id,m.id) AS family_id,
                       e.read_state,e.last_engaged_at,
                       COALESCE(source.created_at,m.created_at) AS source_recency,
                       m.kind='text_part' AS is_piece,
                       EXISTS (SELECT 1 FROM consumption_queue_items q
                               WHERE q.media_id=m.id AND q.user_id=:viewer_id) AS on_lectern,
                       (e.last_engaged_at IS NOT NULL OR EXISTS (
                           SELECT 1 FROM consumption_queue_items q
                           WHERE q.media_id=m.id AND q.user_id=:viewer_id
                       ) OR EXISTS (
                           SELECT 1 FROM library_entries entry JOIN libraries library ON library.id=entry.library_id
                           JOIN memberships member ON member.library_id=library.id AND member.user_id=:viewer_id
                           WHERE entry.media_id=m.id AND library.system_key IS NULL
                       )) AS deliberate
                FROM ({reading_time.reading_time_rows_sql()}) d
                JOIN ({visible_media_ids_cte_sql()}) v ON v.media_id=d.media_id
                JOIN media m ON m.id=d.media_id
                LEFT JOIN media_parts part ON part.media_id=m.id
                LEFT JOIN media source ON source.id=part.source_media_id
                LEFT JOIN ({projection.engagement_fact_rows_sql()}) e ON e.media_id=d.media_id
                WHERE d.remaining_seconds>0 AND d.remaining_seconds<600
                  AND COALESCE(e.read_state,'Unread')<>'Finished'
            ), ranked AS (
                SELECT *,ROW_NUMBER() OVER (
                    PARTITION BY family_id,deliberate ORDER BY is_piece,media_id
                ) AS family_rank FROM eligible
            )
            SELECT media_id,read_state,last_engaged_at,source_recency,on_lectern
            FROM ranked WHERE deliberate OR family_rank=1
            ORDER BY read_state='InProgress' DESC NULLS LAST,
                     last_engaged_at DESC NULLS LAST,source_recency DESC,media_id
        """),
            {"viewer_id": viewer_id},
        )
        .mappings()
        .all()
    )
    intent = selection_context.recent_intent(db, viewer_id=viewer_id)
    anchors = _context_anchors(db, viewer_id=viewer_id, surface="lectern", intent=intent)
    contextual = {anchor.id for anchor in anchors if anchor.scheme == "media"}
    lexical = selection_context.lexical_evidence(
        db,
        viewer_id=viewer_id,
        anchors=anchors,
        intent=intent,
        media_ids=[row["media_id"] for row in rows],
    )
    contextual.update(UUID(str(row["id"])) for row in lexical)
    # Stable sort retains the current engagement/recency order within each policy tier.
    rows = sorted(
        rows,
        key=lambda row: (
            row["read_state"] != "InProgress",
            not (row["on_lectern"] or row["media_id"] in contextual),
        ),
    )
    return [ResourceRef("media", row["media_id"]) for row in rows[:5]]


def suggestion_surface(db: Session, *, viewer_id: UUID, library_id: UUID | None) -> Surface | None:
    """Authorize a destination before inspecting its publication or candidates."""
    if library_id is None:
        return "lectern"
    context = libraries.access(db, viewer_id, library_id, lock=False)
    if context.system_key is not None or context.role != "admin":
        return None
    return "default_library" if context.is_default else "library"


def select_refs(db: Session, *, viewer_id: UUID, selection: Selection) -> list[ResourceRef]:
    """Closed mode policy over shared facts, evidence, diversity and presentation."""
    if isinstance(selection, QuickReadSelection):
        return _quick_refs(db, viewer_id=viewer_id)
    params: dict[str, object]
    if isinstance(selection, DailySelection):
        surface: Surface = "daily"
        params = daily_selection.bindings(selection.window)
    elif isinstance(selection, BrowseSelection):
        surface = "browse"
        params = {}
    else:
        authorized = suggestion_surface(db, viewer_id=viewer_id, library_id=selection.library_id)
        if authorized is None:
            return []
        surface = authorized
        params = {"library_id": selection.library_id}
    limit = 80
    candidates = _candidates(db, viewer_id, surface, params)
    if surface in ("lectern", "browse"):
        return [ResourceRef(c.scheme, c.id) for c in _rotate(candidates, limit=80)]
    ordered = sorted(
        candidates, key=lambda c: (c.lane, c.lane_strength or c.strength, c.scheme, c.id)
    )
    picked: list[_Candidate] = []
    counts: Counter[tuple[str, object]] = Counter()
    while len(picked) < limit and _take(ordered, picked, counts, daily=surface == "daily"):
        pass
    return [ResourceRef(c.scheme, c.id) for c in picked]


def lectern_anchor_refs(db: Session, *, viewer_id: UUID) -> tuple[ResourceRef, ...]:
    """The committed recent-intent head used by consumption's invalidation gate."""
    return tuple(fact.ref for fact in selection_context.recent_intent(db, viewer_id=viewer_id))


def _context_anchors(
    db: Session,
    *,
    viewer_id: UUID,
    surface: Surface,
    intent: tuple[selection_context.IntentAnchor, ...],
    destination: tuple[ResourceRef, ...] = (),
) -> tuple[ResourceRef, ...]:
    if surface == "lectern":
        destination = tuple(
            ResourceRef("media", media_id)
            for media_id in db.scalars(
                text(f"""SELECT q.media_id FROM consumption_queue_items q
                JOIN ({visible_media_ids_cte_sql()}) v ON v.media_id=q.media_id
                WHERE q.user_id=:viewer_id ORDER BY q.position,q.id LIMIT :limit"""),
                {"viewer_id": viewer_id, "limit": SUGGESTION_ANCHOR_LIMIT},
            )
        )
    return tuple(dict.fromkeys((*destination, *(fact.ref for fact in intent))))


def _eligible_media_sql(surface: Surface) -> str:
    """A visible media `m` the destination may be offered. The lectern's predicate needs `e`,
    the viewer's engagement with `m`; a library's needs `held`, everything it holds."""
    if surface == "browse":
        return "COALESCE(e.read_state, 'Unread') <> 'Finished'"
    if surface == "lectern":
        return f"""COALESCE(e.read_state, 'Unread') <> 'Finished'
            AND m.id NOT IN ({lectern.membership_rows_sql()})"""
    return "m.id NOT IN (SELECT media_id FROM held WHERE media_id IS NOT NULL)"


# A followed visible show `s` a named library does not file; needs `held`.
_ELIGIBLE_FEED_SQL = "s.feed_id NOT IN (SELECT feed_id FROM held WHERE feed_id IS NOT NULL)"


def hydrate_current_suggestions(
    db: Session,
    *,
    viewer_id: UUID,
    library_id: UUID | None,
    refs: Sequence[ResourceRef],
    mode: Mode = "suggestions",
) -> list[SuggestionTargetOut]:
    """Revalidate only supplied identities; no ranking, graph or embedding acquisition."""
    surface = (
        mode
        if mode in ("daily", "browse")
        else suggestion_surface(db, viewer_id=viewer_id, library_id=library_id)
    )
    if surface is None or not refs:
        return []
    params = {
        "viewer_id": viewer_id,
        "library_id": library_id,
        "media_ids": [ref.id for ref in refs if ref.scheme == "media"],
        "feed_ids": [ref.id for ref in refs if ref.scheme in ("podcast", "feed")],
    }
    held = (
        ""
        if surface in ("lectern", "daily", "browse")
        else f"WITH held AS ({library_entries.destination_membership_rows_sql()})"
    )
    engagement = (
        f"""LEFT JOIN ({projection.engagement_fact_rows_sql(media_ids_param="media_ids")}) e
        ON e.media_id = m.id"""
        if surface in ("lectern", "browse")
        else ""
    )
    shows = f"""
        UNION ALL
        SELECT CASE s.feed_kind WHEN 'podcast' THEN 'podcast' ELSE 'feed' END,s.feed_id
        FROM ({active_subscription_rows_sql()}) s
        JOIN ({catalog_feed_ids_sql()}) visible USING (feed_id)
        WHERE s.feed_id = ANY(:feed_ids) AND {_ELIGIBLE_FEED_SQL}
    """
    eligible = {
        ResourceRef(row.scheme, row.id)
        for row in db.execute(
            text(f"""
                {held}
                SELECT 'media' AS scheme, m.id FROM media m
                JOIN ({visible_media_ids_cte_sql()}) visible ON visible.media_id = m.id
                {engagement}
                WHERE m.id = ANY(:media_ids) AND {"true" if mode == "daily" else _eligible_media_sql(surface)}
                {shows if surface == "library" else ""}
            """),
            params,
        )
    }
    return _hydrate(db, viewer_id, [ref for ref in refs if ref in eligible])


def _targets_sql(surface: Surface) -> str:
    """Target policy over caller CTEs visible, visible_feeds, engagement, entries,
    and held (library surfaces). Binds :viewer_id and, for libraries, :library_id.
    """
    if surface == "daily":
        return f"""
            SELECT 'media'::text AS target_scheme,m.id AS target_id,m.kind::text AS media_kind,
                   d.first_discovered_at AS created_at,d.published_at AS episode_at,
                   d.published_on::text AS published_on,e.read_state,e.last_engaged_at AS engaged_at,
                   d.feed_id,NULL::text AS added_day,NULL::text AS episode_day,
                   NULL::text AS published_day,NULL::text AS arrival_day,'Daily'::text AS family
            FROM ({daily_selection.eligible_media_rows_sql()}) d JOIN media m ON m.id=d.media_id
            LEFT JOIN engagement e ON e.media_id=m.id
        """
    on_lectern = surface in ("lectern", "browse")
    feeds = (
        f"""
        UNION ALL
        SELECT CASE s.feed_kind WHEN 'podcast' THEN 'podcast' ELSE 'feed' END,
               s.feed_id, NULL, NULL, MAX(pe.published_at) FILTER (
                   WHERE pe.published_at <= now()), NULL, NULL,
               MAX(e.last_engaged_at) FILTER (WHERE e.last_engaged_at <= now()),s.feed_id
        FROM ({active_subscription_rows_sql()}) s
        JOIN visible_feeds vf USING (feed_id)
        LEFT JOIN entries pe
          ON pe.feed_id = s.feed_id AND pe.media_id IN (SELECT media_id FROM visible)
        LEFT JOIN engagement e ON e.media_id = pe.media_id
        WHERE {_ELIGIBLE_FEED_SQL}
        GROUP BY s.feed_id,s.feed_kind
        """
        if surface == "library"
        else ""
    )
    day = "to_char((now() AT TIME ZONE 'UTC')::date - {n}, 'YYYY-MM-DD')"
    return f"""
        WITH facts AS (
            SELECT 'media'::text AS target_scheme, m.id AS target_id, m.kind::text AS media_kind,
                   m.created_at, pe.published_at AS episode_at,
                   CASE WHEN m.original_published_date ~ '^[0-9]{{4}}-[0-9]{{2}}-[0-9]{{2}}$'
                        THEN m.original_published_date END AS published_on,
                   e.read_state,
                   CASE WHEN e.last_engaged_at <= now() THEN e.last_engaged_at END AS engaged_at,
                   pe.feed_id
            FROM media m
            JOIN visible v ON v.media_id = m.id
            LEFT JOIN engagement e ON e.media_id = m.id
            LEFT JOIN LATERAL (
                SELECT entry.feed_id,entry.published_at FROM entries entry
                WHERE entry.media_id=m.id
                ORDER BY entry.published_at NULLS LAST,entry.feed_id LIMIT 1
            ) pe ON true
            WHERE {_eligible_media_sql(surface)}
            {feeds}
        ),
        dated AS (
            SELECT facts.*,
                   CASE WHEN created_at BETWEEN now() - interval '14 days' AND now()
                        THEN to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') END AS added_day,
                   CASE WHEN episode_at BETWEEN now() - interval '14 days' AND now()
                        THEN to_char(episode_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') END AS episode_day,
                   CASE WHEN published_on BETWEEN {day.format(n=13)} AND {day.format(n=0)}
                        THEN published_on END AS published_day
            FROM facts
        )
        SELECT dated.*,
               GREATEST(added_day, episode_day, published_day) AS arrival_day,
               CASE
                   WHEN {str(on_lectern).lower()} AND read_state = 'InProgress'
                        AND engaged_at >= now() - interval '30 days' THEN 'Continuity'
                   WHEN {str(on_lectern).lower()}
                        AND COALESCE(added_day, episode_day, published_day) IS NOT NULL
                        THEN 'Arrival'
                   WHEN GREATEST(CASE WHEN created_at <= now() THEN created_at END,
                                 CASE WHEN episode_at <= now() THEN episode_at END, engaged_at)
                        <= now() - interval '90 days' THEN 'Rediscovery'
                   ELSE 'GraphThread'
               END AS family
        FROM dated
    """


_TARGET_FIELDS = (
    ("target_scheme", "text"),
    ("target_id", "uuid"),
    ("media_kind", "text"),
    ("created_at", "timestamptz"),
    ("episode_at", "timestamptz"),
    ("published_on", "text"),
    ("read_state", "text"),
    ("engaged_at", "timestamptz"),
    ("feed_id", "uuid"),
    ("added_day", "text"),
    ("episode_day", "text"),
    ("published_day", "text"),
    ("arrival_day", "text"),
    ("family", "text"),
)


@dataclass(frozen=True)
class _SnapshotFacts:
    anchors: tuple[ResourceRef, ...]
    intent: tuple[selection_context.IntentAnchor, ...]
    targets: list[RowMapping]
    visible_media: list[UUID]
    visible_podcasts: list[UUID]


def _snapshot_facts(
    db: Session, viewer_id: UUID, surface: Surface, params: dict[str, object]
) -> _SnapshotFacts:
    """Capture complete canonical facts once inside this caller's RR; never retain across reads."""
    intent = selection_context.recent_intent(db, viewer_id=viewer_id)
    library = surface in ("library", "default_library")
    held = (
        f"""held AS MATERIALIZED ({
            library_entries.destination_membership_rows_sql(
                visible_media_sql="SELECT media_id FROM visible_media"
            )
        }),"""
        "destination AS (SELECT * FROM held),"
        if library
        else ""
    )
    anchor_rows = (
        library_entries.library_anchor_rows_sql()
        if library
        else (
            "SELECT NULL::text AS target_scheme,NULL::uuid AS target_id,NULL::bigint AS ordinal WHERE false"
        )
    )
    empty = ",".join(f"NULL::{kind}" for _, kind in _TARGET_FIELDS[2:])
    rows = (
        db.execute(
            text(f"""
        WITH visible_media AS MATERIALIZED ({visible_media_ids_cte_sql()}),
        visible_feeds AS MATERIALIZED ({catalog_feed_ids_sql()}),
        visible AS (SELECT media_id FROM visible_media),
        engagement AS MATERIALIZED ({projection.engagement_fact_rows_sql()}),
        entries AS MATERIALIZED (SELECT media_id,feed_id,published_at FROM feed_entries),
        {held}
        targets AS ({_targets_sql(surface)}), anchor_rows AS ({anchor_rows})
        SELECT 'target' AS row_kind,NULL::bigint AS ordinal,t.*,
               COALESCE(p.source_media_id,t.target_id) AS source_id
        FROM targets t LEFT JOIN media_parts p ON p.media_id=t.target_id AND t.target_scheme='media'
        UNION ALL SELECT 'anchor',ordinal,target_scheme,target_id,{
                empty
            },NULL::uuid FROM anchor_rows
        UNION ALL SELECT 'visible_media',NULL,'media',media_id,{empty},NULL::uuid FROM visible_media
        UNION ALL SELECT 'visible_podcast',NULL,'podcast',vf.feed_id,{
                empty
            },NULL::uuid FROM visible_feeds vf JOIN feeds f ON f.id=vf.feed_id AND f.kind='podcast'
    """),
            params | {"viewer_id": viewer_id, "anchor_limit": SUGGESTION_ANCHOR_LIMIT},
        )
        .mappings()
        .all()
    )
    destination = (
        tuple(
            ResourceRef(row["target_scheme"], row["target_id"])
            for row in sorted(
                (row for row in rows if row["row_kind"] == "anchor"), key=lambda row: row["ordinal"]
            )
        )
        if library
        else ()
    )
    anchors = _context_anchors(
        db, viewer_id=viewer_id, surface=surface, intent=intent, destination=destination
    )
    return _SnapshotFacts(
        anchors,
        intent,
        [row for row in rows if row["row_kind"] == "target"],
        [row["target_id"] for row in rows if row["row_kind"] == "visible_media"],
        [row["target_id"] for row in rows if row["row_kind"] == "visible_podcast"],
    )


def _candidates(
    db: Session,
    viewer_id: UUID,
    surface: Surface,
    params: dict[str, object],
) -> list[_Candidate]:
    """Rank each target's strongest evidence within its family.

    Suggestions retain twenty per family. Daily retains every eligible source
    alternative until its five-item diversity selection.
    """
    library = surface in ("library", "default_library")
    tiebreak = (
        "MAX(t.engaged_at) DESC NULLS LAST, MAX(GREATEST(t.created_at, t.episode_at)) DESC NULLS LAST,"
        if library
        else ""
    )
    facts = _snapshot_facts(db, viewer_id, surface, params)
    anchors = facts.anchors
    targets = (
        "SELECT * FROM unnest("
        + ",".join(f"CAST(:target_{name} AS {kind}[])" for name, kind in _TARGET_FIELDS)
        + ") AS t("
        + ",".join(name for name, _ in _TARGET_FIELDS)
        + ")"
    )
    readings = list(
        dict.fromkeys(
            (row["target_id"], row["family"], row["source_id"])
            for row in facts.targets
            if row["target_scheme"] == "media"
            and row["family"] in ("GraphThread", "Rediscovery", "Daily")
        )
    )
    params = {
        "viewer_id": viewer_id,
        "anchor_schemes": [anchor.scheme for anchor in anchors],
        "anchor_ids": [anchor.id for anchor in anchors],
        "anchor_ranks": list(range(len(anchors))),
        "similar": json.dumps(_similar(db, viewer_id, anchors, readings, params)),
        "lexical": json.dumps(
            selection_context.lexical_evidence(
                db,
                viewer_id=viewer_id,
                anchors=anchors,
                intent=facts.intent,
                media_ids=[
                    row["target_id"] for row in facts.targets if row["target_scheme"] == "media"
                ],
            )
        ),
        "visible_media_ids": facts.visible_media,
        "visible_podcast_ids": facts.visible_podcasts,
        "ranking_time_zone": params.get("time_zone", "UTC"),
        **{f"target_{name}": [row[name] for row in facts.targets] for name, _ in _TARGET_FIELDS},
        "origins": _EDGE_ORIGINS,
        **params,
    }
    rows = db.execute(
        text(f"""
            WITH targets AS ({targets}),
            anchors AS (
                SELECT * FROM unnest(CAST(:anchor_schemes AS text[]),
                    CAST(:anchor_ids AS uuid[]), CAST(:anchor_ranks AS integer[]))
                    AS a(scheme, id, rank)
            ),
            edges AS (
                SELECT * FROM resource_edges e
                WHERE user_id = :viewer_id AND origin = ANY(:origins) AND {edge_live_sql("e")}
            ),
            owners AS ({
            owner_rows_sql('''
                SELECT source_scheme AS scheme, source_id AS id FROM edges
                UNION SELECT target_scheme, target_id FROM edges
            ''')
        }),
            anchor_endpoints AS MATERIALIZED (
                SELECT o.scheme, o.id, a.scheme AS anchor_scheme, a.id AS anchor_id, a.rank
                FROM owners o
                JOIN anchors a ON o.owner_scheme = a.scheme AND o.owner_id = a.id
            ),
            anchor_edges AS MATERIALIZED (
                SELECT e.id, e.origin, e.created_at, e.kind, a.rank,
                       a.anchor_scheme, a.anchor_id, p.far_scheme, p.far_id
                FROM edges e
                CROSS JOIN LATERAL (VALUES
                    (e.source_scheme, e.source_id, e.target_scheme, e.target_id),
                    (e.target_scheme, e.target_id, e.source_scheme, e.source_id)
                ) AS p(near_scheme, near_id, far_scheme, far_id)
                JOIN anchor_endpoints a ON a.scheme = p.near_scheme AND a.id = p.near_id
            ),
            edge_connections AS (
                SELECT far.owner_scheme AS target_scheme, far.owner_id AS target_id,
                       e.rank AS anchor_rank, NULL::uuid AS author_id,
                       ROW_NUMBER() OVER (ORDER BY array_position(:origins, e.origin),
                           e.created_at DESC,
                           array_position(ARRAY['context', 'supports', 'contradicts'], e.kind),
                           e.id, e.rank) AS strength
                FROM anchor_edges e
                JOIN owners far ON far.scheme = e.far_scheme AND far.id = e.far_id
                WHERE (far.owner_scheme, far.owner_id) <> (e.anchor_scheme, e.anchor_id)
            ),
            source_connections AS (
                SELECT p.target_scheme,p.target_id,a.rank AS anchor_rank,NULL::uuid AS author_id,
                       ROW_NUMBER() OVER (ORDER BY a.rank,entry.id,p.target_scheme,p.target_id) AS strength
                FROM feed_entries entry JOIN feeds f ON f.id=entry.feed_id
                CROSS JOIN LATERAL (VALUES
                    ('media',entry.media_id,CASE f.kind WHEN 'podcast' THEN 'podcast' ELSE 'feed' END,entry.feed_id),
                    (CASE f.kind WHEN 'podcast' THEN 'podcast' ELSE 'feed' END,entry.feed_id,'media',entry.media_id)
                ) p(anchor_scheme,anchor_id,target_scheme,target_id)
                JOIN anchors a ON (a.scheme,a.id)=(p.anchor_scheme,p.anchor_id)
                JOIN targets t ON (t.target_scheme,t.target_id)=(p.target_scheme,p.target_id)
            ),
            connected AS (
                SELECT target_scheme,target_id,anchor_rank,author_id,
                       ROW_NUMBER() OVER (ORDER BY origin,strength) AS strength
                FROM (
                    SELECT 0 AS origin,* FROM edge_connections
                    UNION ALL SELECT 1,* FROM source_connections
                ) connections
            ),
            credit_visible_media AS (SELECT unnest(CAST(:visible_media_ids AS uuid[])) AS media_id),
            credit_visible_podcasts AS (SELECT unnest(CAST(:visible_podcast_ids AS uuid[])) AS podcast_id),
            authors AS NOT MATERIALIZED (
                SELECT vcc.contributor_id, vcc.media_id, vcc.podcast_id
                FROM ({
            visible_content_credit_rows_sql(
                visible_media="credit_visible_media", visible_podcasts="credit_visible_podcasts"
            )
        }) vcc
                WHERE vcc.role='author'
                  AND (vcc.media_id IS NOT NULL OR vcc.podcast_id IS NOT NULL)
            ),
            authored AS (
                SELECT t.target_scheme, t.target_id, a.rank AS anchor_rank,
                       MIN(ta.contributor_id::text)::uuid AS author_id,
                       ROW_NUMBER() OVER (ORDER BY COUNT(DISTINCT ta.contributor_id) DESC,
                           MIN(ta.contributor_id::text), {tiebreak} a.rank, t.target_scheme,
                           t.target_id) AS strength
                FROM anchors a
                JOIN authors aa ON (a.scheme = 'media' AND aa.media_id = a.id)
                                OR (a.scheme = 'podcast' AND aa.podcast_id = a.id)
                JOIN authors ta ON ta.contributor_id = aa.contributor_id
                JOIN targets t ON (t.target_scheme = 'media' AND t.target_id = ta.media_id)
                               OR (t.target_scheme = 'podcast' AND t.target_id = ta.podcast_id)
                WHERE (t.target_scheme, t.target_id) <> (a.scheme, a.id)
                GROUP BY t.target_scheme, t.target_id, a.rank
            ),
            neighbours AS (
                SELECT 'media'::text AS target_scheme, id AS target_id, rank AS anchor_rank,
                       NULL::uuid AS author_id,
                       ROW_NUMBER() OVER (ORDER BY ordinal) AS strength
                FROM jsonb_to_recordset(CAST(:similar AS jsonb))
                    AS x(id uuid, rank integer, ordinal integer)
            ),
            user_text AS (
                SELECT 'media'::text AS target_scheme,id AS target_id,rank AS anchor_rank,
                       NULL::uuid AS author_id,ROW_NUMBER() OVER (ORDER BY ordinal) AS strength
                FROM jsonb_to_recordset(CAST(:lexical AS jsonb))
                    AS x(id uuid,rank integer,ordinal integer)
            ),
            evidence AS (
                SELECT DISTINCT ON (target_scheme, target_id) *
                FROM (
                    SELECT 0 AS lane, 'Connected' AS reason, * FROM connected
                    UNION ALL SELECT 1, 'SharedAuthor', * FROM authored
                    UNION ALL SELECT 2, 'UserText', * FROM user_text
                    UNION ALL SELECT 3, 'Similar', * FROM neighbours
                ) lanes
                ORDER BY target_scheme, target_id, lane, strength
            ),
            ranked AS (
                SELECT t.target_scheme, t.target_id, t.media_kind, t.family,t.feed_id,
                       COALESCE(ev.lane, 4) AS lane,
                       CASE t.family
                           WHEN 'Continuity' THEN 'Continue'
                           WHEN 'Arrival' THEN CASE t.arrival_day
                               WHEN t.episode_day THEN 'NewEpisode'
                               WHEN t.published_day THEN 'Published'
                               ELSE 'AddedToNexus' END
                           ELSE COALESCE(ev.reason,'Published')
                       END AS reason,
                       ev.strength AS lane_strength, ev.anchor_rank, ev.author_id,
                       ROW_NUMBER() OVER (
                           PARTITION BY t.family
                           ORDER BY
                               CASE WHEN t.family = 'Continuity' THEN t.engaged_at END
                                   DESC NULLS LAST,
                               CASE WHEN t.family = 'Arrival' THEN t.arrival_day END
                                   DESC NULLS LAST,
                               CASE WHEN t.family = 'Arrival' THEN CASE t.arrival_day
                                   WHEN t.episode_day THEN 0 WHEN t.published_day THEN 1
                                   ELSE 2 END END,
                               CASE WHEN t.family = 'Arrival' THEN GREATEST(
                                   CASE WHEN t.added_day = t.arrival_day THEN t.created_at END,
                                   CASE WHEN t.episode_day = t.arrival_day THEN t.episode_at END)
                               END DESC NULLS LAST,
                               ev.lane, ev.strength,
                               CASE WHEN t.family='Daily' THEN COALESCE(
                                   t.episode_at,t.published_on::date::timestamp AT TIME ZONE :ranking_time_zone) END
                                   DESC NULLS LAST,
                               CASE WHEN t.family='Daily' THEN t.created_at END DESC NULLS LAST,
                               t.target_scheme, t.target_id
                       ) AS strength
                FROM targets t
                LEFT JOIN evidence ev ON t.family NOT IN ('Continuity', 'Arrival')
                     AND (ev.target_scheme, ev.target_id) = (t.target_scheme, t.target_id)
                WHERE t.family IN ('Continuity', 'Arrival','Daily') OR ev.lane IS NOT NULL
            )
            SELECT target_scheme AS scheme, target_id AS id, family, lane, lane_strength,
                   strength, reason,
                   media_kind, anchor_rank AS anchor, author_id AS author,feed_id AS feed
            FROM ranked {"" if surface == "daily" else f"WHERE strength <= {_PER_FAMILY}"}
            ORDER BY family, strength
        """),
        params,
    ).mappings()
    return [_Candidate(**row) for row in rows]


def _reading_membership(
    readings: Sequence[tuple[UUID, str, UUID]],
    family: str,
    anchor_id: UUID,
) -> tuple[str, str, dict[str, object]]:
    """Same-snapshot own/piece/capture admission for one anchor and family."""
    selected = [row for row in readings if row[1] == family and row[0] != anchor_id]
    direct_ids = [media_id for media_id, _, _ in selected]
    piece_ids = [media_id for media_id, _, source_id in selected if media_id != source_id]
    params: dict[str, object] = {
        "direct_ids": direct_ids,
        "piece_ids": piece_ids,
        "source_ids": list({row[2] for row in selected} | set(direct_ids)),
    }
    projection = "SELECT cc.owner_id AS reading_media_id,cc.id AS chunk_id WHERE cc.owner_kind='media' AND cc.owner_id=ANY(CAST(:direct_ids AS uuid[]))"
    if piece_ids:
        pieces = reading_chunks_sql("""SELECT p.media_id FROM media_parts p
            WHERE p.source_media_id=cc.owner_id
              AND p.media_id=ANY(CAST(:piece_ids AS uuid[]))""")
        projection += f""" UNION ALL SELECT reading_media_id,chunk_id
            FROM ({pieces}) piece_admission WHERE cc.owner_kind='media' AND chunk_id=cc.id"""
    captures = reading_chunks_sql("SELECT unnest(CAST(:direct_ids AS uuid[])) AS media_id")
    projection += f""" UNION ALL SELECT reading_media_id,chunk_id
        FROM ({captures}) capture_admission WHERE cc.owner_kind='fragment' AND chunk_id=cc.id"""
    return (
        f"""((cc.owner_kind='media' AND cc.owner_id=ANY(CAST(:source_ids AS uuid[])))
            OR (cc.owner_kind='fragment' AND cc.owner_id=ANY(ARRAY(
                SELECT fragment_id FROM ({x_capture_scope_rows_sql("SELECT unnest(CAST(:direct_ids AS uuid[])) AS media_id")}) captured))))""",
        projection,
        params,
    )


def _similar(
    db: Session,
    viewer_id: UUID,
    anchors: tuple[ResourceRef, ...],
    eligible_readings: Sequence[tuple[UUID, str, UUID]],
    params: dict[str, object],
) -> list[dict[str, object]]:
    """Complete reading/chunk windows per present anchor and family, then group."""
    media_anchors = [
        (rank, anchor.id) for rank, anchor in enumerate(anchors) if anchor.scheme == "media"
    ]
    if not media_anchors or not eligible_readings:
        return []
    provider, model, dimensions = _EMBEDDING
    bindings = {
        **params,
        "viewer_id": viewer_id,
        "anchor_ids": [media_id for _, media_id in media_anchors],
        "anchor_ranks": [rank for rank, _ in media_anchors],
        "embedding_provider": provider,
        "embedding_model": model,
        "embedding_dimensions": dimensions,
    }
    stored_anchors = db.execute(
        text(f"""
        WITH anchors AS (
            SELECT * FROM unnest(CAST(:anchor_ids AS uuid[]), CAST(:anchor_ranks AS integer[]))
                AS a(id, rank)
        ), anchor_chunks AS ({reading_chunks_sql(f"SELECT a.id AS media_id FROM anchors a WHERE EXISTS (SELECT 1 FROM media_parts p WHERE p.media_id=a.id) OR EXISTS (SELECT 1 FROM ({x_capture_scope_rows_sql('SELECT a.id AS media_id')}) captured)")})
        SELECT a.id,a.rank,first_chunk.id AS chunk_id
        FROM anchors a
        JOIN content_index_states cis ON cis.owner_kind='media' AND cis.owner_id=a.id
            AND cis.status='ready' AND (cis.lexical_revision=cis.revision) IS TRUE
            AND cis.active_embedding_provider=:embedding_provider
            AND cis.active_embedding_model=:embedding_model
        CROSS JOIN LATERAL (
            SELECT cc.id FROM content_chunks cc
            WHERE cc.owner_kind='media' AND cc.owner_id=a.id
            ORDER BY cc.chunk_idx,cc.id LIMIT 1
        ) first_chunk
        JOIN content_embeddings ce ON ce.chunk_id=first_chunk.id
            AND ce.embedding_provider=:embedding_provider
            AND ce.embedding_model=:embedding_model
            AND ce.embedding_dimensions=:embedding_dimensions
            AND ce.embedding_vector IS NOT NULL
        WHERE NOT EXISTS (SELECT 1 FROM media_parts p WHERE p.media_id=a.id)
          AND NOT EXISTS (SELECT 1 FROM ({x_capture_scope_rows_sql("SELECT a.id AS media_id")}) captured)
        UNION ALL
        SELECT a.id,a.rank,av.chunk_id FROM anchors a
        CROSS JOIN LATERAL (
            SELECT cc.id AS chunk_id
            FROM anchor_chunks admitted
            JOIN content_chunks cc ON cc.id=admitted.chunk_id
            JOIN content_embeddings ce ON ce.chunk_id=cc.id
            JOIN content_index_states cis ON cis.owner_kind=cc.owner_kind
                AND cis.owner_id=cc.owner_id AND cis.status='ready'
                AND (cis.lexical_revision=cis.revision) IS TRUE
                AND cis.active_embedding_provider=:embedding_provider
                AND cis.active_embedding_model=:embedding_model
            WHERE admitted.reading_media_id=a.id AND cc.owner_kind IN ('media','fragment')
                AND ce.embedding_provider=:embedding_provider
                AND ce.embedding_model=:embedding_model
                AND ce.embedding_dimensions=:embedding_dimensions
                AND ce.embedding_vector IS NOT NULL
            ORDER BY cc.chunk_idx,cc.id LIMIT 1
        ) av
        WHERE a.id IN (SELECT reading_media_id FROM anchor_chunks)
        ORDER BY 2
    """),
        bindings,
    ).all()
    if not stored_anchors:
        return []
    rows: list[tuple[float, int, UUID]] = []
    for anchor_id, rank, anchor_chunk_id in stored_anchors:
        for family in dict.fromkeys(row[1] for row in eligible_readings):
            owner, chunk_readings, membership_params = _reading_membership(
                eligible_readings, family, anchor_id
            )
            local = (
                bindings
                | membership_params
                | {
                    "anchor_chunk_id": anchor_chunk_id,
                    "max_distance": 1 - _MIN_SIMILARITY,
                }
            )
            distance = "ce.embedding_vector <=> (SELECT embedding_vector FROM anchor_vector)"
            scored = db.execute(
                text(f"""
                WITH anchor_vector AS (
                    SELECT av.embedding_vector FROM content_embeddings av
                    WHERE av.chunk_id=:anchor_chunk_id
                      AND av.embedding_provider=:embedding_provider
                      AND av.embedding_model=:embedding_model
                      AND av.embedding_dimensions=:embedding_dimensions
                      AND av.embedding_vector IS NOT NULL
                ), retained AS (
                    SELECT admitted.reading_media_id AS peer_id,
                           {distance} AS distance
                    FROM content_embeddings ce
                    JOIN content_chunks cc ON cc.id=ce.chunk_id
                    JOIN content_index_states cis ON cis.owner_kind=cc.owner_kind
                        AND cis.owner_id=cc.owner_id AND cis.status='ready'
                        AND (cis.lexical_revision=cis.revision) IS TRUE
                        AND cis.active_embedding_provider=:embedding_provider
                        AND cis.active_embedding_model=:embedding_model
                    JOIN LATERAL ({chunk_readings}) admitted ON admitted.chunk_id=cc.id
                    WHERE {owner}
                        AND ce.embedding_provider=:embedding_provider
                        AND ce.embedding_model=:embedding_model
                        AND ce.embedding_dimensions=:embedding_dimensions
                        AND ce.embedding_vector IS NOT NULL
                        AND ({distance}) <= :max_distance
                    ORDER BY ({distance}) + 0,admitted.reading_media_id,ce.chunk_id LIMIT 400
                ) SELECT peer_id,MIN(distance) FROM retained GROUP BY peer_id
            """),
                local,
            )
            rows.extend((float(distance), rank, peer_id) for peer_id, distance in scored)
    rows.sort()
    return [
        {"id": str(peer_id), "rank": rank, "ordinal": ordinal}
        for ordinal, (_, rank, peer_id) in enumerate(rows)
    ]


def _rotate(candidates: list[_Candidate], *, limit: int) -> list[_Candidate]:
    """Lectern: one per family in turn (C, G, A, R), then backfill G, C, R, A."""
    by_family = {
        family: [c for c in candidates if c.family == family]
        for family in ("Continuity", "GraphThread", "Arrival", "Rediscovery")
    }
    picked: list[_Candidate] = []
    counts: Counter[tuple[str, object]] = Counter()
    for family in (tuple(by_family) * 3)[: min(limit, 10)]:
        _take(by_family[family], picked, counts)
    # Finish the original ten before extending: otherwise empty initial-family
    # turns can move the old backfill rows and change the first page.
    for stop in (min(limit, 10), limit):
        while len(picked) < stop:
            backfill = ("GraphThread", "Continuity", "Rediscovery", "Arrival")
            if not any(
                [_take(by_family[f], picked, counts) for f in backfill if len(picked) < stop]
            ):
                break
    return picked


def _take(
    remaining: list[_Candidate],
    picked: list[_Candidate],
    counts: Counter[tuple[str, object]],
    *,
    daily: bool = False,
) -> bool:
    """Prefer uncapped attributes; daily source alternatives precede other soft caps."""
    if not remaining:
        return False

    def attributes(c: _Candidate) -> list[tuple[str, object]]:
        return [
            (key, value)
            for key, value in (
                ("reason", c.reason),
                ("media_kind", c.media_kind),
                ("anchor", c.anchor),
                ("author", c.author),
                ("feed", c.feed),
            )
            if value is not None
        ]

    candidates = remaining
    if daily:
        candidates = [
            c for c in remaining if c.feed is None or counts["feed", c.feed] < 2
        ] or remaining
    choice = next(
        (c for c in candidates if all(counts[a] < 2 for a in attributes(c))), candidates[0]
    )
    remaining.remove(choice)
    picked.append(choice)
    counts.update(attributes(choice))
    return True


def _hydrate(
    db: Session, viewer_id: UUID, picked: Sequence[ResourceRef]
) -> list[SuggestionTargetOut]:
    media = media_service.hydrate_compact_media_targets(
        db, viewer_id=viewer_id, media_ids=[c.id for c in picked if c.scheme == "media"]
    )
    feeds = hydrate_compact_feed_targets(
        db, viewer_id=viewer_id, feed_ids=[c.id for c in picked if c.scheme in ("podcast", "feed")]
    )
    return [
        SuggestionTargetOut(
            target=MediaSuggestionTargetOut(
                kind="Media",
                ref=f"media:{c.id}",
                media_summary=media[c.id].summary,
                href=media[c.id].href,
            )
            if c.scheme == "media"
            else FeedSuggestionTargetOut(
                kind="Feed",
                ref=feeds[c.id].ref,
                feed_id=c.id,
                feed_kind=feeds[c.id].feed_kind,
                title=feeds[c.id].title,
                subtitle=feeds[c.id].subtitle,
                image_url=feeds[c.id].image_url,
                href=feeds[c.id].href,
            )
        )
        for c in picked
    ]
