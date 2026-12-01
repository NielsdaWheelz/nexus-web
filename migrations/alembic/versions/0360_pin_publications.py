"""Immutable account-bound pin manifests and independent authorization inventory."""

from alembic import op

revision = "0360"
down_revision = "0359"
branch_labels = None
depends_on = None

# Every listed mutation increments its resource lane in the writer's transaction.
# Transition tables deduplicate a bulk import's fragments or evidence items.
INPUTS = {
    "media": ("media", "id"),
    "fragments": ("media", "media_id"),
    "reader_publications": ("media", "media_id"),
    "media_file": ("media", "media_id"),
    "epub_resources": ("media", "media_id"),
    "epub_fragment_sources": ("media", "media_id"),
    "epub_nav_locations": ("media", "media_id"),
    "epub_toc_nodes": ("media", "media_id"),
    "document_embeds": ("media", "media_id"),
    "media_parts": ("media", "media_id"),
    "reader_apparatus_states": ("media", "media_id"),
    "reader_apparatus_items": ("media", "media_id"),
    "reader_apparatus_edges": ("media", "media_id"),
    "media_transcript_states": ("media", "media_id"),
    "podcast_episodes": ("media", "media_id"),
    "podcast_transcript_segments": ("media", "media_id"),
    "podcast_episode_chapters": ("media", "media_id"),
    "x_article_sources": ("media", "media_id"),
    "x_thread_posts": ("media", "thread_media_id"),
    "x_thread_sources": ("media", "media_id"),
    "x_post_captures": ("x_capture", "id"),
    "x_post_capture_assets": ("x_capture", "capture_id"),
    "x_post_capture_contexts": ("x_capture", "capture_id"),
    "x_post_media": ("x_capture", "capture_id"),
    "feed_entries": ("media", "media_id"),
    "feeds": ("feed", "id"),
    "contributor_credits": ("media", "media_id"),
    "contributors": ("contributor", "id"),
    "media_source_attempts": ("media", "media_id"),
    "library_entries": ("media", "media_id"),
    "memberships": ("account", "user_id"),
    "resource_grants": ("account", "grantee_user_id"),
    "x_post_capture_admissions": ("account", "user_id"),
    "user_media_deletions": ("account", "user_id"),
}


def upgrade():
    op.execute("""
        CREATE TABLE pin_input_versions (ref text PRIMARY KEY, version bigint NOT NULL);
        CREATE TABLE pin_scopes (
          account_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          scope text NOT NULL, dependencies jsonb NOT NULL, PRIMARY KEY(account_id,scope)
        );
        CREATE TABLE pin_manifests (
          account_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          manifest_id text NOT NULL, scope text NOT NULL, body jsonb NOT NULL,
          edition text GENERATED ALWAYS AS (body->>'edition') STORED,
          overlay text GENERATED ALWAYS AS (body->>'overlay') STORED,
          created_at timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY(account_id,manifest_id), FOREIGN KEY(account_id,scope) REFERENCES pin_scopes
        );
        CREATE TABLE pin_objects (
          account_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, digest text NOT NULL,
          storage_path text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(account_id,digest)
        );
        CREATE TABLE pin_members (
          account_id uuid NOT NULL, manifest_id text NOT NULL, member_key text NOT NULL, digest text NOT NULL,
          byte_count bigint NOT NULL, mime text NOT NULL, PRIMARY KEY(account_id,manifest_id,member_key),
          FOREIGN KEY(account_id,manifest_id) REFERENCES pin_manifests ON DELETE CASCADE,
          FOREIGN KEY(account_id,digest) REFERENCES pin_objects DEFERRABLE INITIALLY DEFERRED
        );
        CREATE INDEX pin_members_object ON pin_members(account_id,digest);
        CREATE TABLE pin_heads (
          account_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          ref text NOT NULL, selection text NOT NULL, manifest_id text,
          incomplete boolean NOT NULL DEFAULT false, inputs jsonb NOT NULL DEFAULT '{}', recheck_at timestamptz,
          job_id uuid, last_used timestamptz NOT NULL DEFAULT now(),
          PRIMARY KEY(account_id,ref,selection),
          FOREIGN KEY(account_id,manifest_id) REFERENCES pin_manifests
        );

        CREATE TABLE pin_external_objects (
          account_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          source text NOT NULL, purpose text NOT NULL, checked_at timestamptz NOT NULL,
          mime text, byte_count bigint, digest text, validator text, final_url text,
          PRIMARY KEY(account_id,source,purpose),
          FOREIGN KEY(account_id,digest) REFERENCES pin_objects DEFERRABLE INITIALLY DEFERRED
        )
    """)
    tables = {
        table: f"SELECT '{scheme}:' || {column} AS ref FROM {{rows}}"
        for table, (scheme, column) in INPUTS.items()
    }
    tables.update(
        {
            "resource_versions": "SELECT 'evidence:' || user_id || ':' || resource_scheme || ':' || resource_id AS ref FROM {rows} WHERE lane='evidence'",
            "resource_edges": "SELECT source_scheme || ':' || source_id AS ref FROM {rows} UNION SELECT target_scheme || ':' || target_id FROM {rows} UNION SELECT 'edge:' || id FROM {rows}",
            "authored_resources": "SELECT ref FROM {rows}",
            "pdf_page_text_spans": "SELECT 'media:' || media_id AS ref FROM {rows}",
            "highlights": "SELECT 'media:' || anchor_media_id AS ref FROM {rows} UNION SELECT 'highlight:' || id FROM {rows} UNION SELECT 'x_capture:' || f.x_post_capture_id FROM {rows} h JOIN highlight_fragment_anchors a ON a.highlight_id=h.id JOIN fragments f ON f.id=a.fragment_id",
            "highlight_fragment_anchors": "SELECT 'x_capture:' || f.x_post_capture_id AS ref FROM {rows} a JOIN fragments f ON f.id=a.fragment_id",
            "fragments": "SELECT 'media:' || media_id AS ref FROM {rows} UNION SELECT 'x_capture:' || x_post_capture_id FROM {rows} UNION SELECT 'fragment:' || id FROM {rows}",
            "x_post_media": "SELECT 'media:' || media_id AS ref FROM {rows} UNION SELECT 'x_capture:' || capture_id FROM {rows}",
            "resource_grant_captures": "SELECT 'x_capture:' || capture_id AS ref FROM {rows}",
            "contributor_credits": "SELECT 'media:' || media_id AS ref FROM {rows} UNION SELECT 'feed:' || podcast_id FROM {rows}",
            "content_index_states": "SELECT owner_kind || ':' || owner_id AS ref FROM {rows}",
            "x_post_aliases": "SELECT 'x_capture:' || c.id AS ref FROM {rows} a JOIN x_post_captures c ON c.post_id=a.post_id AND c.source_revision_id=a.revision_id",
            "x_post_sources": "SELECT 'x_capture:' || c.id AS ref FROM {rows} p JOIN x_post_captures c ON c.post_id=p.id",
            "x_article_inspections": "SELECT 'media:' || thread_media_id AS ref FROM {rows}",
            "resource_external_snapshots": "SELECT 'external_snapshot:' || id AS ref FROM {rows}",
        }
    )
    for table, projection in tables.items():
        added, removed = (
            projection.format(rows=relation) for relation in ("added", "removed")
        )
        for operation, transition, rows in (
            ("insert", "NEW TABLE AS added", added),
            ("delete", "OLD TABLE AS removed", removed),
            (
                "update",
                "OLD TABLE AS removed NEW TABLE AS added",
                added + " UNION " + removed,
            ),
        ):
            name = f"pin_{table}_{operation}"
            op.execute(f"""
                CREATE FUNCTION {name}() RETURNS trigger LANGUAGE plpgsql AS $$
                BEGIN
                  INSERT INTO pin_input_versions(ref,version)
                    SELECT DISTINCT ref,1 FROM ({rows}) touched WHERE ref IS NOT NULL ORDER BY 1
                    ON CONFLICT(ref) DO UPDATE SET version=pin_input_versions.version+1;
                  RETURN NULL;
                END $$;
                CREATE TRIGGER {name} AFTER {operation} ON {table}
                  REFERENCING {transition} FOR EACH STATEMENT EXECUTE FUNCTION {name}();
            """)


def downgrade():
    raise RuntimeError(
        "restore the verified backup to revert device publication storage"
    )
