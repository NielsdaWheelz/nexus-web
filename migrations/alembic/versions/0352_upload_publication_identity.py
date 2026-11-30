"""Keep upload publication time, original media and source attempt coherent."""

from alembic import op

revision = "0352"
down_revision = "0351"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE media_source_attempts
        ADD CONSTRAINT uq_source_attempt_id_media UNIQUE (id, media_id)
    """)
    op.execute("""
        ALTER TABLE media_upload_sessions
        ADD CONSTRAINT ck_upload_publication_time
            CHECK ((published_at IS NULL) = (published_media_id IS NULL)),
        ADD CONSTRAINT fk_upload_published_attempt_media
            FOREIGN KEY (published_source_attempt_id, published_media_id)
            REFERENCES media_source_attempts (id, media_id) MATCH FULL,
        DROP CONSTRAINT fk_media_upload_sessions_published_source_attempt
    """)


def downgrade() -> None:
    raise RuntimeError("restore the verified backup to revert upload publication identity")
