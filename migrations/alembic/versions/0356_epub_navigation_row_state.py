"""Require complete EPUB navigation destinations and section ends."""

from alembic import op

revision = "0356"
down_revision = "0355"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE epub_toc_nodes ADD CONSTRAINT ck_epub_toc_nodes_destination CHECK (
            (resolution = 'Unresolved' AND fragment_idx IS NULL
                AND target_offset IS NULL AND section_id IS NULL)
            OR (resolution IN ('SourceTarget', 'BoundaryMatch', 'ExactHeadingRepair')
                AND fragment_idx IS NOT NULL AND target_offset IS NOT NULL)
        )
    """)
    op.execute("""
        ALTER TABLE epub_nav_locations ADD CONSTRAINT ck_epub_nav_locations_end_point
        CHECK ((end_fragment_idx IS NULL) = (end_offset IS NULL))
    """)


def downgrade() -> None:
    raise RuntimeError(
        "restore the verified backup to revert EPUB navigation row state"
    )
