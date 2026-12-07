"""Share library membership order and write capability decisions with the Rust reader."""

from alembic import op

revision = "0365"
down_revision = "0364"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE FUNCTION public.library_capabilities(
            is_default boolean, is_system boolean, is_owner boolean, is_admin boolean
        ) RETURNS TABLE (
            can_add_content boolean, can_manage boolean, can_delete boolean,
            can_transfer_ownership boolean, can_leave boolean, add_content text
        ) LANGUAGE sql IMMUTABLE SECURITY INVOKER AS $$
            WITH rules AS (
                SELECT NOT (is_default OR is_system) AS mutable,
                       CASE
                           WHEN is_system THEN 'system'
                           WHEN is_default AND NOT is_owner THEN 'owner_required'
                           WHEN NOT is_default AND NOT is_admin THEN 'admin_required'
                           ELSE 'allowed'
                       END AS decision
            )
            SELECT decision = 'allowed', mutable AND is_admin, mutable AND is_owner,
                   mutable AND is_owner, mutable AND NOT is_owner, decision
            FROM rules
        $$
    """)
    op.execute("""
        CREATE FUNCTION public.library_index(
            viewer uuid, include_system boolean
        ) RETURNS TABLE (
            id uuid, name text, owner_user_id uuid, is_default boolean, system_key text,
            order_revision bigint, role text, can_add_content boolean, can_manage boolean,
            can_delete boolean, can_transfer_ownership boolean, can_leave boolean,
            add_content text, ordinal bigint
        ) LANGUAGE sql STABLE SECURITY INVOKER AS $$
            SELECT l.id, l.name, l.owner_user_id, l.is_default, l.system_key,
                   l.order_revision, m.role, caps.*,
                   row_number() OVER (
                       ORDER BY l.is_default DESC, lower(btrim(n.presented_name)),
                                n.presented_name, l.id
                   )
            FROM public.libraries l
            JOIN public.memberships m ON m.library_id = l.id AND m.user_id = viewer
            CROSS JOIN LATERAL (VALUES (CASE WHEN l.is_default THEN 'All' ELSE l.name END))
                AS n(presented_name)
            CROSS JOIN LATERAL public.library_capabilities(
                l.is_default, l.system_key IS NOT NULL, l.owner_user_id = viewer, m.role = 'admin'
            ) caps
            WHERE include_system OR l.system_key IS NULL
        $$
    """)
    op.execute("REVOKE EXECUTE ON FUNCTION public.library_index(uuid, boolean) FROM PUBLIC")
    op.execute(
        "REVOKE EXECUTE ON FUNCTION public.library_capabilities(boolean, boolean, boolean, boolean)"
        " FROM PUBLIC"
    )


def downgrade() -> None:
    op.execute("DROP FUNCTION public.library_index(uuid, boolean)")
    op.execute("DROP FUNCTION public.library_capabilities(boolean, boolean, boolean, boolean)")
