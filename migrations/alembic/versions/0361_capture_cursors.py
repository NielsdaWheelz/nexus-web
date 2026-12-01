"""Per-account resume position for a standalone X capture."""

from alembic import op

revision = "0361"
down_revision = "0360"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE reader_capture_state (
            user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            capture_id uuid NOT NULL REFERENCES x_post_captures(id) ON DELETE CASCADE,
            locator jsonb NOT NULL,
            revision bigint NOT NULL CHECK (revision >= 1),
            PRIMARY KEY (user_id, capture_id)
        )
    """)


def downgrade() -> None:
    raise RuntimeError("restore the verified backup to revert capture positions")
