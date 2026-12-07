"""Add cards and fence device snapshots at authored format 9."""

import sqlalchemy as sa
from alembic import op

revision = "0364"
down_revision = "0363"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.get_bind().execute(
        sa.text("SELECT account_id FROM authored_heads ORDER BY account_id FOR UPDATE")
    ).all()
    op.execute("""
        ALTER TABLE authored_work_selections
            DROP CONSTRAINT authored_work_selections_kind_check,
            ADD CONSTRAINT authored_work_selections_kind_check CHECK (kind IN ('todo','habit','card'))
    """)
    op.execute("""
        CREATE TABLE authored_cards (
            account_id uuid NOT NULL,
            ref text NOT NULL,
            state jsonb NOT NULL,
            PRIMARY KEY(account_id,ref),
            FOREIGN KEY(account_id,ref) REFERENCES authored_work_selections(account_id,ref) ON DELETE CASCADE
        )
    """)
    op.execute("""
        CREATE TABLE authored_card_reviews (
            account_id uuid NOT NULL,
            ref text NOT NULL,
            id uuid NOT NULL,
            state jsonb NOT NULL,
            PRIMARY KEY(account_id,ref,id),
            FOREIGN KEY(account_id,ref) REFERENCES authored_cards(account_id,ref) ON DELETE CASCADE
        )
    """)
    op.execute("""
        ALTER TABLE users
            ADD COLUMN cards_new_per_day integer NOT NULL DEFAULT 10 CHECK (cards_new_per_day BETWEEN 0 AND 100),
            ADD COLUMN cards_new_per_day_version bigint NOT NULL DEFAULT 1 CHECK (cards_new_per_day_version > 0)
    """)
    op.execute("UPDATE authored_heads SET snapshot_floor_seq=head_seq")
    op.execute("UPDATE authored_replicas SET format_revision=9 WHERE format_revision=8")
    op.execute(
        "ALTER TABLE authored_replicas ALTER COLUMN format_revision SET DEFAULT 9"
    )


def downgrade() -> None:
    raise NotImplementedError(
        "0364 requires restoring the verified backup and matching clients"
    )
