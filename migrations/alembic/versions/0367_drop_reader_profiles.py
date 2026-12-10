"""Drop the stored reader preferences."""

from alembic import op

revision = "0367"
down_revision = "0366"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_table("reader_profiles")


def downgrade() -> None:
    raise NotImplementedError(
        "0367 requires restoring the verified backup and matching clients"
    )
