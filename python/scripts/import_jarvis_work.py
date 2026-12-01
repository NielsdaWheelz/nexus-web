"""Import one stopped Jarvis backup into the migrated Nexus owner's account.

Use the restored Jarvis database through JARVIS_WORK_BACKUP_DATABASE_URL and the
stopped, migrated target through NEXUS_WORK_CUTOVER_DATABASE_URL. Supply the
owner UUID verified by signed-in Nexus, and the existing Jarvis scope and zone.
Stdout is a manifest for Jarvis's paired migration, with hashes and no item text.
If commit status is unknown, use --verify-only before attempting another import.
"""

from __future__ import annotations

import argparse
import json
import os
from datetime import UTC, datetime
from hashlib import sha256
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import Connection, RowMapping, create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

from nexus.services.authored import lock_account, server_command
from nexus.services.work.content import digest as body_digest
from nexus.services.work.content import lines
from nexus.services.work.reads import lifecycle

_WORK_DIGEST = """
    SELECT encode(sha256(convert_to(
        coalesce(jsonb_agg(to_jsonb(w) ORDER BY id), '[]'::jsonb)::text, 'UTF8'
    )), 'hex') FROM work w
"""
_REMINDER_DIGEST = """
    SELECT encode(sha256(convert_to(
        coalesce(jsonb_agg(to_jsonb(r) ORDER BY item_id), '[]'::jsonb)::text, 'UTF8'
    )), 'hex')
    FROM (
        SELECT id AS item_id, wake_id AS schedule_id, wake_at, repeat, wake_until,
               wake_local_date, CAST(:zone AS text) AS zone, '{}'::jsonb AS invalidation,
               NULL::text AS wording
        FROM work WHERE wake_id IS NOT NULL
    ) r
"""
_HISTORY_ROWS = {
    "message": "id",
    "action": "id",
    "attachment": "id",
    "native_input_delivery": "attempt_id, message_id",
}


def _history(source: Connection) -> dict[str, str]:
    result = {}
    for table, key in _HISTORY_ROWS.items():
        digest = sha256()
        with source.execute(
            text(f"SELECT to_jsonb(r)::text FROM {table} r ORDER BY {key}"),
            execution_options={"yield_per": 100},
        ) as rows:
            for value in rows.scalars():
                digest.update(value.encode())
                digest.update(b"\n")
        result[table] = digest.hexdigest()
    return result


def _utc(value: datetime) -> str:
    if value.utcoffset() is None:
        raise ValueError("the legacy database returned an unzoned instant")
    return value.astimezone(UTC).isoformat().replace("+00:00", "Z")


def _import_row(
    nexus: Session, account: UUID, row: RowMapping, today: str, *, verify_only: bool
) -> dict[str, object]:
    item_id = row["id"]
    title: str = row["title"]
    if not title.strip() or title.splitlines() != [title] or len(title.encode()) > 240:
        raise ValueError(f"item {item_id} has an unrepresentable title")
    body: str = row["content"]
    content = lines(title + ("\n" + body if body else ""))
    created = _utc(row["created_at"])
    updated = _utc(row["updated_at"])
    initial_lifecycle = {"state": row["state"], "completed_on": None}
    due = row["due_date"].isoformat() if row["due_date"] is not None else None
    ref = f"note_block:{item_id}"
    params = {"account": account, "id": item_id, "ref": ref}
    if not verify_only:
        occupied = nexus.scalar(
            text("""
                SELECT EXISTS (SELECT 1 FROM note_blocks WHERE id=:id)
                    OR EXISTS (SELECT 1 FROM authored_resources WHERE ref=:ref)
            """),
            params,
        )
        if occupied:
            raise ValueError(f"item {item_id} collides with an existing Nexus note")
        intents = [
            {
                "kind": "create_note",
                "ref": ref,
                "body_pm_json": {"type": "body", "content": content},
            },
            {
                "kind": "set_work_designation",
                "ref": ref,
                "designation": {"kind": "todo", "enabled": True},
                "imported_created_at": created,
                "imported_updated_at": updated,
            },
            {
                "kind": "set_todo",
                "ref": ref,
                "lifecycle": initial_lifecycle,
                "today": today,
                **({"due_date": due} if due is not None else {}),
            },
        ]
        server_command(
            nexus,
            account,
            command={"kind": "batch", "intents": intents},
            resource_refs=[ref],
            link_ids=[],
        )

    actual = (
        nexus.execute(
            text("""
            SELECT n.body_pm_json, s.state AS selection, t.state AS todo, r.visible,
                   r.state->'wake_invalidation_vv' AS invalidation,
                   EXISTS (SELECT 1 FROM authored_links l WHERE l.account_id=r.account_id
                       AND (l.state->>'endpoint_a'=r.ref OR l.state->>'endpoint_b'=r.ref))
                       AS linked
            FROM note_blocks n
            JOIN authored_resources r ON r.account_id=n.user_id AND r.ref=:ref
            JOIN authored_work_selections s ON s.account_id=r.account_id AND s.ref=r.ref
            JOIN authored_todos t ON t.account_id=r.account_id AND t.ref=r.ref
            WHERE n.id=:id AND n.user_id=:account
        """),
            params,
        )
        .mappings()
        .one_or_none()
    )
    if (
        actual is None
        or not actual["visible"]
        or actual["linked"]
        or (row["wake_id"] is not None and actual["invalidation"] != {})
        or actual["body_pm_json"].get("content", []) != content
        or actual["selection"]["designation"]["value"] != {"kind": "todo", "enabled": True}
        or actual["selection"]["imported_created_at"] != created
        or actual["selection"]["imported_updated_at"] != updated
        or lifecycle(actual) != initial_lifecycle
        or (actual["todo"]["due_date"] or {}).get("value") != due
    ):
        raise RuntimeError(f"item {item_id} failed exact Nexus import readback")
    return {
        "text_revision": body_digest(actual["body_pm_json"]),
        "invalidation": actual["invalidation"],
        "state": row["state"],
        "due_date": due,
        "created_at": created,
        "updated_at": updated,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--account", required=True, type=UUID)
    parser.add_argument("--jarvis-scope", required=True)
    parser.add_argument("--jarvis-zone", required=True, type=ZoneInfo)
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()

    legacy = create_engine(
        make_url(os.environ["JARVIS_WORK_BACKUP_DATABASE_URL"]).set(
            drivername="postgresql+psycopg"
        ),
        hide_parameters=True,
    )
    target = create_engine(
        make_url(os.environ["NEXUS_WORK_CUTOVER_DATABASE_URL"]).set(
            drivername="postgresql+psycopg"
        ),
        hide_parameters=True,
    )
    try:
        with legacy.connect().execution_options(isolation_level="REPEATABLE READ") as source:
            source.exec_driver_sql("SET TRANSACTION READ ONLY")
            source.exec_driver_sql("SET LOCAL TIME ZONE 'UTC'")
            rows = (
                source.execute(text("SELECT * FROM work ORDER BY created_at, id")).mappings().all()
            )
            manifest = {
                "nexus_account": str(args.account),
                "jarvis_scope": args.jarvis_scope,
                "jarvis_zone": args.jarvis_zone.key,
                "work_digest": source.scalar(text(_WORK_DIGEST)),
                "work_count": len(rows),
                "reminder_digest": source.scalar(
                    text(_REMINDER_DIGEST), {"zone": args.jarvis_zone.key}
                ),
                "reminder_count": sum(row["wake_id"] is not None for row in rows),
                "history": _history(source),
            }
            with Session(target) as nexus, nexus.begin():
                zone = nexus.scalar(
                    text("SELECT calendar_time_zone FROM users WHERE id=:id"),
                    {"id": args.account},
                )
                if zone is None:
                    raise ValueError("the selected Nexus account does not exist")
                lock_account(nexus, args.account)
                today = datetime.now(ZoneInfo(zone)).date().isoformat()
                manifest["nexus_zone"] = zone
                manifest["nexus_items"] = {
                    str(row["id"]): _import_row(
                        nexus, args.account, row, today, verify_only=args.verify_only
                    )
                    for row in rows
                }
        print(json.dumps(manifest, sort_keys=True))
    finally:
        legacy.dispose()
        target.dispose()


if __name__ == "__main__":
    main()
