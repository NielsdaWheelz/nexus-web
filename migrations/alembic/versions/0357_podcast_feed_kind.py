"""Bind an episode and its canonical entry to the same podcast feed."""

from alembic import op

revision = "0357"
down_revision = "0356"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A foreign key can reference only the ids that identify podcast feeds.
    op.execute("""
        ALTER TABLE feeds ADD COLUMN podcast_id uuid GENERATED ALWAYS AS
            (CASE WHEN kind = 'podcast' THEN id END) STORED UNIQUE;
        ALTER TABLE podcast_episodes ADD COLUMN podcast_id uuid;
        UPDATE podcast_episodes pe SET podcast_id = entry.feed_id
        FROM feed_entries entry WHERE entry.id = pe.media_id;
        ALTER TABLE podcast_episodes ALTER COLUMN podcast_id SET NOT NULL,
            ADD CONSTRAINT fk_episode_podcast_feed FOREIGN KEY (podcast_id)
                REFERENCES feeds (podcast_id) DEFERRABLE INITIALLY DEFERRED,
            ADD CONSTRAINT fk_episode_entry_feed FOREIGN KEY (podcast_id, media_id)
                REFERENCES feed_entries (feed_id, id) DEFERRABLE INITIALLY DEFERRED
    """)


def downgrade() -> None:
    raise RuntimeError("restore the verified backup to revert podcast feed ownership")
