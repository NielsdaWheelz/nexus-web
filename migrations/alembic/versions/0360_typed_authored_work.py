"""Split authored work into typed rows and fence the format-8 feed."""

import sqlalchemy as sa
from alembic import op

revision = "0360"
down_revision = "0359"
branch_labels = None
depends_on = None


def upgrade() -> None:
    db = op.get_bind()
    db.execute(
        sa.text("SELECT account_id FROM authored_heads ORDER BY account_id FOR UPDATE")
    ).all()
    invalid = db.execute(
        sa.text(
            "SELECT account_id,ref FROM authored_resources WHERE state->>'kind'='note' AND ("
            "NOT state ? 'work' OR state ? 'wake_invalidation_vv' "
            "OR jsonb_typeof(state->'work') NOT IN ('null','object') OR ("
            "jsonb_typeof(state->'work')='object' AND ("
            "coalesce(state #>> '{work,designation,value,kind}','') NOT IN ('task','habit') "
            "OR jsonb_typeof(state #> '{work,habit_checks}') IS DISTINCT FROM 'object' "
            "OR NOT (state->'work') ? 'task_completed_on'))) LIMIT 1"
        )
    ).one_or_none()
    if invalid is not None:
        raise RuntimeError(f"0360 cannot convert authored metadata: {invalid}")
    op.execute("""
        CREATE TABLE authored_work_selections (
            account_id uuid NOT NULL,
            ref text NOT NULL,
            state jsonb NOT NULL,
            kind text GENERATED ALWAYS AS (state #>> '{designation,value,kind}') STORED NOT NULL
                CHECK (kind IN ('todo','habit')),
            enabled boolean GENERATED ALWAYS AS ((state #>> '{designation,value,enabled}')::boolean) STORED NOT NULL,
            captured_lamport bigint GENERATED ALWAYS AS ((state #>> '{captured,lamport}')::bigint) STORED NOT NULL,
            captured_replica_id text GENERATED ALWAYS AS (state #>> '{captured,replica_id}') STORED NOT NULL,
            PRIMARY KEY(account_id,ref),
            FOREIGN KEY(account_id,ref) REFERENCES authored_resources(account_id,ref) ON DELETE CASCADE
        )
    """)
    op.execute("""
        CREATE TABLE authored_todos (
            account_id uuid NOT NULL,
            ref text NOT NULL,
            state jsonb NOT NULL,
            lifecycle_state text GENERATED ALWAYS AS (coalesce(state #>> '{lifecycle,value,state}','backlog')) STORED NOT NULL
                CHECK (lifecycle_state IN ('backlog','next_up','doing_now','blocked','done','cancelled')),
            completed_on text GENERATED ALWAYS AS (state #>> '{lifecycle,value,completed_on}') STORED,
            due_date text GENERATED ALWAYS AS (state #>> '{due_date,value}') STORED,
            PRIMARY KEY(account_id,ref),
            FOREIGN KEY(account_id,ref) REFERENCES authored_work_selections(account_id,ref) ON DELETE CASCADE
        )
    """)
    op.execute("""
        CREATE TABLE authored_habits (
            account_id uuid NOT NULL,
            ref text NOT NULL,
            state jsonb NOT NULL,
            PRIMARY KEY(account_id,ref),
            FOREIGN KEY(account_id,ref) REFERENCES authored_work_selections(account_id,ref) ON DELETE CASCADE
        )
    """)
    op.execute("""
        CREATE TABLE authored_habit_checks (
            account_id uuid NOT NULL,
            ref text NOT NULL,
            local_date date NOT NULL,
            state jsonb NOT NULL,
            checked boolean GENERATED ALWAYS AS ((state #>> '{checked,value}')::boolean) STORED NOT NULL,
            PRIMARY KEY(account_id,ref,local_date),
            FOREIGN KEY(account_id,ref) REFERENCES authored_habits(account_id,ref) ON DELETE CASCADE
        )
    """)
    op.execute(
        "CREATE INDEX authored_work_listing ON authored_work_selections(account_id,kind,captured_lamport,captured_replica_id,ref) WHERE enabled"
    )
    op.execute("""
        INSERT INTO authored_work_selections(account_id,ref,state)
        SELECT account_id,ref,jsonb_build_object(
            'ref',ref,'captured',work->'captured',
            'designation',CASE WHEN work #>> '{designation,value,kind}'='task'
                THEN jsonb_set(work->'designation','{value,kind}','"todo"'::jsonb)
                ELSE work->'designation' END,
            'imported_created_at',NULL,'imported_updated_at',NULL)
        FROM authored_resources CROSS JOIN LATERAL (SELECT state->'work' AS work) w
        WHERE state->>'kind'='note' AND jsonb_typeof(work)='object'
    """)
    op.execute("""
        INSERT INTO authored_todos(account_id,ref,state)
        SELECT account_id,ref,jsonb_build_object(
            'ref',ref,'due_date',NULL,'lifecycle',CASE WHEN jsonb_typeof(completion)='object' THEN
                jsonb_build_object('stamp',completion->'stamp','value',jsonb_build_object(
                    'state',CASE WHEN completion->>'value' IS NULL THEN 'backlog' ELSE 'done' END,
                    'completed_on',completion->'value')) END)
        FROM authored_resources CROSS JOIN LATERAL (SELECT state #> '{work,task_completed_on}' AS completion) c
        WHERE state->>'kind'='note' AND (state #>> '{work,designation,value,kind}'='task' OR jsonb_typeof(completion)='object')
    """)
    op.execute("""
        INSERT INTO authored_habits(account_id,ref,state)
        SELECT account_id,ref,jsonb_build_object('ref',ref) FROM authored_resources
        WHERE state->>'kind'='note' AND (state #>> '{work,designation,value,kind}'='habit' OR state #> '{work,habit_checks}'<>'{}')
    """)
    op.execute("""
        INSERT INTO authored_habit_checks(account_id,ref,local_date,state)
        SELECT r.account_id,r.ref,day.key::date,jsonb_build_object('ref',r.ref,'local_date',day.key,'checked',day.value)
        FROM authored_resources r CROSS JOIN LATERAL jsonb_each(coalesce(r.state #> '{work,habit_checks}','{}')) day
        WHERE r.state->>'kind'='note'
    """)
    op.execute(
        "UPDATE authored_resources SET state=(state-'work') || '{\"wake_invalidation_vv\":{}}'::jsonb WHERE state->>'kind'='note'"
    )
    op.execute("UPDATE authored_heads SET snapshot_floor_seq=head_seq")
    op.execute("UPDATE authored_replicas SET format_revision=8 WHERE format_revision=7")
    op.execute("ALTER TABLE authored_replicas ALTER COLUMN format_revision SET DEFAULT 8")


def downgrade() -> None:
    raise NotImplementedError("0360 requires restoring the verified backup and matching clients")
