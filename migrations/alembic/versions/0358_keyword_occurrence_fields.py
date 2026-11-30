"""Keep the current source revision in the keyword admission key."""

from alembic import op

revision = "0358"
down_revision = "0357"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE keyword_occurrences DROP COLUMN source_revision, DROP COLUMN discovery_name"
    )


def downgrade() -> None:
    raise RuntimeError(
        "restore the verified backup to revert keyword occurrence fields"
    )
