"""Derive the logical X revision from its exact provider history."""

from alembic import op

revision = "0359"
down_revision = "0358"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("LOCK TABLE x_post_sources IN ACCESS EXCLUSIVE MODE")
    op.execute("""
        DO $$ BEGIN
            IF EXISTS (SELECT FROM x_post_sources
                WHERE logical_post_id IS DISTINCT FROM (edit_history_ids->>0)) THEN
                RAISE EXCEPTION 'logical X revision disagrees with edit history';
            END IF;
        END $$
    """)
    op.execute("""
        ALTER TABLE x_post_sources DROP COLUMN logical_post_id,
        ADD CONSTRAINT ck_x_post_sources_history_head CHECK (
            edit_history_ids IS NULL OR (
                jsonb_typeof(edit_history_ids) = 'array' AND
                jsonb_typeof(edit_history_ids->0) = 'string' AND
                (edit_history_ids->>0) ~ '^[0-9]+$'
            ) IS TRUE
        )
    """)
    op.execute("""
        CREATE UNIQUE INDEX uq_x_post_sources_logical_post_id
        ON x_post_sources ((edit_history_ids->>0)) WHERE edit_history_ids IS NOT NULL
    """)


def downgrade() -> None:
    raise RuntimeError("restore the verified backup to revert X post identity storage")
