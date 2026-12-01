"""Order and identity of immediate shelf, outline, feed and contributor entries.

Page the small identity manifest before hydrating any titles, excerpts or targets.
The ordered manifest also binds continuation to the visible edition of a shelf.
"""

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.services import authored, contributors, libraries, library_listing
from nexus.services.collection_order import order_by_sql
from nexus.services.feeds.entries import entry_order_plan, entry_rows_sql
from nexus.services.library_entries import library_feed_rows_sql
from nexus.services.resource_graph.liveness import edge_live_sql
from nexus.services.resource_graph.refs import ResourceRef, require_ref
from nexus.services.resource_items.items import readable_identity_refs


@dataclass(frozen=True)
class Entry:
    occurrence: str
    child: str | None
    title: str | None = None


def entries(db: Session, viewer: UUID, ref: ResourceRef) -> tuple[str, list[Entry]]:
    params = {"viewer_id": viewer, "id": ref.id, "library_id": ref.id, "scheme": ref.scheme}
    revision = ""
    if ref.scheme == "library":
        library = libraries.access(db, viewer, ref.id, lock=False)
        revision = str(library.order_revision)
        view = library_listing.EntryView(None, None, None)
        facts = library_listing._entries_sql(view, is_default=library.is_default)
        order = order_by_sql(
            library_listing.entry_order_plan(view, is_default=library.is_default), alias="facts"
        )
        rows = [
            Entry(str(r.entry_id or r.media_id), f"media:{r.media_id}")
            for r in db.execute(
                text(f"SELECT entry_id,media_id FROM ({facts}) facts ORDER BY {order}"), params
            )
        ]
        feeds = db.execute(
            text(
                f"SELECT f.id,f.kind,f.title FROM ({library_feed_rows_sql()}) s JOIN feeds f ON f.id=s.feed_id"
            ),
            params,
        )
        rows.extend(
            Entry(str(r.id), f"{'podcast' if r.kind == 'podcast' else 'feed'}:{r.id}")
            for r in sorted(feeds, key=lambda r: (r.title.casefold(), r.id))
        )
    elif ref.scheme in ("feed", "podcast"):
        order = order_by_sql(entry_order_plan("newest"), alias="entries")
        rows = [
            Entry(str(r.entry_id), f"media:{r.media_id}")
            for r in db.execute(
                text(
                    f"SELECT entry_id,media_id FROM ({entry_rows_sql()}) entries WHERE feed_id=:id ORDER BY {order}"
                ),
                params,
            )
        ]
    elif ref.scheme == "contributor":
        order = order_by_sql(contributors.parse_contributor_works_query([]), alias="facts")
        rows = []
        for r in db.execute(
            text(f"""SELECT * FROM (SELECT w.*,(w.date_key IS NULL)::int AS date_missing,
          lower(btrim(w.title)) AS title_key FROM ({contributors._works_sql()}) w
          WHERE w.contributor_id=:id) facts ORDER BY {order}"""),
            params,
        ):
            child = (
                f"media:{r.media_id}"
                if r.media_id
                else f"podcast:{r.podcast_id}"
                if r.podcast_id
                else None
            )
            rows.append(
                Entry(child or f"gutenberg:{r.project_gutenberg_catalog_ebook_id}", child, r.title)
            )
    elif ref.scheme in ("note_block", "page"):
        revision = str(authored.head(db, viewer))
        rows = [
            Entry(str(r.id), r.child)
            for r in db.execute(
                text(f"""
          SELECT e.id, CASE WHEN e.source_scheme=:scheme AND e.source_id=:id
            THEN e.target_scheme||':'||e.target_id ELSE e.source_scheme||':'||e.source_id END AS child
          FROM resource_edges e LEFT JOIN resource_view_states v ON v.edge_id=e.id AND v.user_id=:viewer_id
            AND v.surface_scheme=:scheme AND v.surface_id=:id
          WHERE e.origin='user' AND e.user_id=:viewer_id AND {edge_live_sql("e")}
            AND ((e.source_scheme=:scheme AND e.source_id=:id) OR (e.target_scheme=:scheme AND e.target_id=:id))
          ORDER BY v.order_key COLLATE "C" NULLS LAST,
            CASE WHEN v.order_key IS NULL THEN e.created_at END,e.id"""),
                params,
            )
        ]
        admitted = readable_identity_refs(
            db, viewer_id=viewer, refs=[require_ref(r.child) for r in rows if r.child]
        )
        rows = [r for r in rows if r.child in admitted]
    else:
        rows = []
    return revision, rows
