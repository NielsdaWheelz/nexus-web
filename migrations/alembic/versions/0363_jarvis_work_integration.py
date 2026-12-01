"""Revocable work grants, text-free command receipts and temporary claim text."""

from alembic import op

revision = "0363"
down_revision = "0362"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE integration_grants (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            account_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            integration text NOT NULL,
            token_hash text NOT NULL UNIQUE,
            created_at timestamptz NOT NULL DEFAULT now(),
            revoked_at timestamptz
        )
    """)
    op.execute("""
        CREATE TABLE integration_command_receipts (
            account_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            integration text NOT NULL,
            command_id uuid NOT NULL,
            digest text NOT NULL,
            status integer NOT NULL,
            outcome jsonb NOT NULL,
            undo jsonb,
            PRIMARY KEY (account_id, integration, command_id)
        )
    """)
    op.execute("""
        CREATE TABLE integration_work_claims (
            account_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            integration text NOT NULL,
            occurrence_id uuid NOT NULL,
            digest text NOT NULL,
            outcome jsonb NOT NULL,
            snapshot text,
            PRIMARY KEY (account_id, integration, occurrence_id),
            CHECK ((snapshot IS NOT NULL) = (outcome->>'status' = 'admitted'))
        )
    """)


def downgrade() -> None:
    raise RuntimeError("restore the paired backup to revert the work integration cut")
