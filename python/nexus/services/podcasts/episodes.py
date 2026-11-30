"""Podcast audio queries and transcript eligibility on the shared source catalogue.

Playback captures the ordered selection inside its read-only repeatable-read snapshot.
Catalogue inspection and point tools require no subscription or library membership.
Selections exclude teardown, retain unsaved identities and never acquire holdings.
"""

from hashlib import sha256
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.auth.permissions import requested_media_ids_cte_sql
from nexus.errors import ApiErrorCode, NotFoundError
from nexus.schemas import podcast as wire
from nexus.services.collection_order import order_by_sql
from nexus.services.consumption.projection import read_state_sql


def transcribable_ids(
    db: Session, viewer_id: UUID, podcast_id: UUID, state: wire.EpisodeState
) -> list[UUID]:
    """Sorted visible primary episodes matching the viewer's forecast selection."""
    if (
        db.scalar(text("SELECT 1 FROM feeds WHERE id=:id AND kind='podcast'"), {"id": podcast_id})
        is None
    ):
        raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Podcast not found")
    return list(
        db.scalars(
            text(f"""
                SELECT pe.media_id FROM podcast_episodes pe
                JOIN feed_entries primary_entry ON primary_entry.id=pe.media_id
                JOIN ({requested_media_ids_cte_sql()}) visible ON visible.media_id=pe.media_id
                LEFT JOIN media_transcript_states transcript ON transcript.media_id=pe.media_id
                LEFT JOIN consumption_overrides co ON co.media_id=pe.media_id AND co.user_id=:viewer_id
                LEFT JOIN podcast_listening_states pls ON pls.media_id=pe.media_id AND pls.user_id=:viewer_id
                WHERE primary_entry.feed_id=:podcast_id
                  AND (:state='all' OR {read_state_sql("pls.position_ms>0")}=:state)
                  AND COALESCE(transcript.transcript_state,'not_requested') IN ('not_requested','failed_provider')
                ORDER BY pe.media_id
                """),
            {
                "viewer_id": viewer_id,
                "podcast_id": podcast_id,
                "state": {
                    "all": "all",
                    "unplayed": "Unread",
                    "played": "Finished",
                    "in_progress": "InProgress",
                }[state],
            },
        )
    )


def selection_fingerprint(media_ids: list[UUID]) -> str:
    canonical = "\n".join(sorted(str(media_id) for media_id in media_ids))
    return sha256(f"nexus:podcast-episode-selection:v1\n{canonical}".encode()).hexdigest()


def ordered_selection_ids(
    db: Session, viewer_id: UUID, podcast_id: UUID, *, state: str, sort: wire.EpisodeSort
) -> tuple[str, list[UUID]]:
    """Complete known episode list in its owner's total order; no live cursor walk."""
    from nexus.services.feeds.entries import entry_order_plan, entry_rows_sql

    label = db.scalar(
        text("SELECT title FROM feeds WHERE id = :podcast_id AND kind='podcast'"),
        {"podcast_id": podcast_id},
    )
    if label is None:
        raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Podcast not found")
    rows = db.execute(
        text(f"""SELECT media_id FROM ({entry_rows_sql()}) e WHERE feed_id=:podcast_id
            AND (:state='all' OR entry_state=:state)
            ORDER BY {order_by_sql(entry_order_plan(sort), alias="e")}"""),
        {
            "viewer_id": viewer_id,
            "podcast_id": podcast_id,
            "state": {"unplayed": "unread", "played": "finished"}.get(state, state),
        },
    )
    return label, [row.media_id for row in rows]


def episode_source_rows_sql() -> str:
    """Audio extension with its one shared entry's source/publication facts."""
    return """SELECT pe.*,entry.feed_id AS podcast_id,entry.published_at,
        entry.source_fingerprint AS rss_metadata_fingerprint
        FROM podcast_episodes pe JOIN feed_entries entry ON entry.id=pe.media_id"""
