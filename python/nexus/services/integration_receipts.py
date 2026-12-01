"""Caller-owned transactions store the outcome of each frozen integration command."""

from uuid import UUID

from sqlalchemy import text
from sqlalchemy.engine import Row
from sqlalchemy.orm import Session

from nexus.services.work.content import canonical, digest


def request_digest(operation: str, arguments: dict) -> str:
    return digest({"operation": operation, "arguments": arguments})


def find(db: Session, account: UUID, integration: str, command: UUID) -> Row | None:
    return db.execute(
        text("""SELECT digest,status,outcome,undo FROM integration_command_receipts
        WHERE account_id=:account AND integration=:integration AND command_id=:command"""),
        {"account": account, "integration": integration, "command": command},
    ).one_or_none()


def save(
    db: Session,
    account: UUID,
    integration: str,
    command: UUID,
    digest: str,
    status: int,
    outcome: dict,
    undo: dict | None = None,
    *,
    replace_prepared: bool = False,
) -> None:
    params = {
        "account": account,
        "integration": integration,
        "command": command,
        "digest": digest,
        "status": status,
        "outcome": canonical(outcome),
        "undo": canonical(undo) if undo else None,
    }
    if replace_prepared:
        count = db.execute(
            text("""UPDATE integration_command_receipts SET status=:status,
            outcome=cast(:outcome as jsonb),undo=cast(:undo as jsonb)
            WHERE account_id=:account AND integration=:integration AND command_id=:command
                AND digest=:digest AND status=202 RETURNING command_id"""),
            params,
        ).scalar_one()
        assert count == command
    else:
        db.execute(
            text("""INSERT INTO integration_command_receipts
            (account_id,integration,command_id,digest,status,outcome,undo)
            VALUES (:account,:integration,:command,:digest,:status,cast(:outcome as jsonb),cast(:undo as jsonb))"""),
            params,
        )
