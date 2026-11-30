"""Keep each podcast episode's canonical feed entry bound to its media."""

from alembic import op

revision = "0355"
down_revision = "0354"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE feed_entries
        ADD CONSTRAINT uq_feed_entries_id_media UNIQUE (id, media_id)
    """)
    # Ingest writes the episode first. Both keys of its later entry must name that episode.
    op.execute("""
        ALTER TABLE podcast_episodes
        ADD CONSTRAINT fk_episode_feed_entry_identity
            FOREIGN KEY (media_id, media_id) REFERENCES feed_entries (id, media_id)
            DEFERRABLE INITIALLY DEFERRED
    """)


def downgrade() -> None:
    raise RuntimeError("restore the verified backup to revert podcast entry identity")
