"""Distinguish user URL joins from superseded executions in their destination mapping."""

from alembic import op

revision = "0351"
down_revision = "0350"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Every existing row was written when an execution's media was superseded.
    op.execute(
        "ALTER TABLE media_source_supersessions ADD COLUMN is_url_join boolean NOT NULL DEFAULT false"
    )
    op.execute("ALTER TABLE media_source_supersessions ALTER COLUMN is_url_join DROP DEFAULT")


def downgrade() -> None:
    raise NotImplementedError("0351 requires restoring the verified backup and matching clients")
