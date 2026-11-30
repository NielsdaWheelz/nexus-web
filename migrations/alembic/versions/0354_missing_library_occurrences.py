"""Publish missing named-library search occurrences from their canonical names."""

from alembic import op

revision = "0354"
down_revision = "0353"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("SET LOCAL paradedb.global_mutable_segment_rows=0")
    op.execute("""
        INSERT INTO keyword_occurrences (doc_key, ref, owner_ref, family, admission_key, name, title)
        SELECT ref, ref, ref, 'library', ref, name, name
        FROM (
            SELECT 'library:' || id::text AS ref, name
            FROM libraries WHERE NOT is_default AND system_key IS NULL
        ) named
        WHERE NOT EXISTS (SELECT 1 FROM keyword_occurrences k WHERE k.doc_key = named.ref)
    """)


def downgrade() -> None:
    raise RuntimeError("restore the verified backup to revert library search publication")
