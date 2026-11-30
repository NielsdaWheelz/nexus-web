"""Start each existing account setting at version one without changing its value."""

from alembic import op

revision = "0353"
down_revision = "0352"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE users
            ADD COLUMN display_name_version bigint NOT NULL DEFAULT 1 CHECK (display_name_version > 0),
            ADD COLUMN calendar_time_zone_version bigint NOT NULL DEFAULT 1 CHECK (calendar_time_zone_version > 0)
    """)


def downgrade() -> None:
    raise RuntimeError("restore the verified backup to revert account field versions")
