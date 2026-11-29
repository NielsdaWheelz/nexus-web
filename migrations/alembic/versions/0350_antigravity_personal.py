"""Add the personal Antigravity execution records. Existing history stays intact."""

from alembic import op

revision = "0350"
down_revision = "0349"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE agy_session_bindings (
            id uuid PRIMARY KEY,
            owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            host_profile text NOT NULL,
            cwd text NOT NULL,
            native_session_id text NOT NULL,
            retired_at timestamptz,
            CHECK (length(native_session_id) > 0)
        )
    """)
    op.execute("""
        CREATE UNIQUE INDEX ux_agy_session_bindings_live
        ON agy_session_bindings (owner_user_id) WHERE retired_at IS NULL
    """)
    op.execute("""
        CREATE TABLE agy_chat_turns (
            run_id uuid PRIMARY KEY REFERENCES chat_runs(id) ON DELETE CASCADE,
            binding_id uuid REFERENCES agy_session_bindings(id) ON DELETE SET NULL,
            native_model text NOT NULL,
            request_digest text,
            state text NOT NULL DEFAULT 'prepared',
            stop_reason text,
            reconciled_at timestamptz,
            attached_until timestamptz,
            attached_stream uuid,
            activity text,
            permissions jsonb NOT NULL DEFAULT '{}'::jsonb,
            CHECK (state IN ('prepared', 'possibly_sent', 'settled', 'unknown')),
            CHECK (request_digest IS NULL OR request_digest ~ '^[0-9a-f]{64}$'),
            CHECK (state <> 'possibly_sent' OR (binding_id IS NOT NULL AND request_digest IS NOT NULL)),
            CHECK (reconciled_at IS NULL OR state = 'unknown'),
            CHECK ((attached_until IS NULL) = (attached_stream IS NULL)),
            CHECK (jsonb_typeof(permissions) = 'object')
        )
    """)
    op.execute("""
        CREATE TABLE agy_tool_invocations (
            run_id uuid NOT NULL REFERENCES agy_chat_turns(run_id) ON DELETE CASCADE,
            bridge_id text NOT NULL,
            rpc_id jsonb NOT NULL,
            argument_digest text NOT NULL CHECK (argument_digest ~ '^[0-9a-f]{64}$'),
            call_id uuid,
            status text NOT NULL CHECK (status IN ('started', 'complete')),
            PRIMARY KEY (run_id, bridge_id, rpc_id),
            CHECK (jsonb_typeof(rpc_id) IN ('string', 'number'))
        )
    """)


def downgrade() -> None:
    raise RuntimeError("personal Antigravity execution history cannot be downgraded")
