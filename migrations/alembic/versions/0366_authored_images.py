"""Own private image originals and fence the authored image format."""

import base64
import json
import subprocess
from pathlib import Path

import sqlalchemy as sa
from alembic import op

revision = "0366"
down_revision = "0365"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    # Writers are drained for the cut. Freeze every existing replicated body as well,
    # including hidden notes and annotations, while checking the canonical Yjs bytes.
    op.execute(
        "LOCK TABLE authored_heads, authored_resources IN SHARE ROW EXCLUSIVE MODE"
    )
    records = bind.execute(
        sa.text("""SELECT account_id,ref,merge_bytes FROM authored_resources
                   WHERE state->>'kind' IN ('note','highlight') ORDER BY account_id,ref""").execution_options(
            yield_per=16
        )
    )
    with subprocess.Popen(
        ["node", str(Path(__file__).with_suffix(".mjs"))],
        stdin=subprocess.PIPE,
        text=True,
    ) as scanner:
        assert scanner.stdin is not None
        with scanner.stdin:
            for account, ref, body in records:
                scanner.stdin.write(
                    json.dumps([str(account), ref, base64.b64encode(body).decode()])
                    + "\n"
                )
        if scanner.wait() != 0:
            raise RuntimeError("0366 requires a verified image-free authored corpus")
    op.execute("""
        CREATE TABLE authored_images (
            account_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            id uuid NOT NULL,
            mime text NOT NULL CHECK (mime IN ('image/png','image/jpeg','image/webp')),
            width integer NOT NULL CHECK (width BETWEEN 1 AND 4096),
            height integer NOT NULL CHECK (height BETWEEN 1 AND 4096),
            bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 1 AND 3145728),
            CHECK (width::bigint * height <= 12000000),
            PRIMARY KEY (account_id,id)
        )
    """)
    op.execute("UPDATE authored_heads SET snapshot_floor_seq=head_seq")
    op.execute(
        "UPDATE authored_replicas SET format_revision=10 WHERE format_revision=9"
    )
    op.execute(
        "ALTER TABLE authored_replicas ALTER COLUMN format_revision SET DEFAULT 10"
    )


def downgrade() -> None:
    raise NotImplementedError(
        "0366 requires restoring the verified backup and matching clients"
    )
