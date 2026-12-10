"""Account-wide authored replication, canonical state and relational projections.

Retry rule: a provisioned replica submits immutable contiguous source commands.
Accepted prefixes are compared with their retained feed bytes and skipped. The
account head lock linearizes causal merge, projections, acceptance and feed.
"""

import base64
import json
from collections.abc import Iterator, Sequence
from datetime import date
from typing import Any
from uuid import UUID, uuid5

from nexus_text import normalize, passage_id
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from nexus.db.session import transaction
from nexus.errors import ApiError, ApiErrorCode, ConflictError, InvalidRequestError, NotFoundError
from nexus.schemas.authored import (
    AUTHORED_FORMAT_REVISION,
    AcceptedChanges,
    Change,
    Corpus,
    DownloadChanges,
    FeedChange,
    MergeResult,
    PageCredit,
    ProvisionReplica,
    SelectionCapture,
    UploadChanges,
)
from nexus.services.authored import helper
from nexus.services.passage_anchors import compute_anchor_key
from nexus.services.resource_graph.refs import require_ref
from nexus.services.resource_items.versions import evidence_revision
from nexus.services.text_quote import CapturePlaces, OwnerSource, place_anchor

MAX_CHANGE_BYTES = 2 * 1024 * 1024
MAX_ENVELOPE_BYTES = 3 * 1024 * 1024
TABLES = {
    "resources": ("authored_resources", "ref"),
    "links": ("authored_links", "link_id"),
    "passages": ("authored_passages", "anchor_id"),
    "source_stubs": ("authored_source_stubs", "source_ref"),
}
WORK_TABLES = ("work_selections", "todos", "habits", "habit_checks", "cards", "card_reviews")


def _state_sql(table: str) -> str:
    if table != "authored_resources":
        return "state"
    return (
        "state || jsonb_build_object(CASE state->>'kind' WHEN 'page' THEN 'title_state' ELSE 'body_state' END,"
        "rtrim(translate(replace(encode(merge_bytes,'base64'),E'\\n',''),'+/','-_'),'='))"
    )


def _json(value: object) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), sort_keys=True)


def head(db: Session, account_id: UUID) -> int:
    return (
        db.scalar(
            text("SELECT head_seq FROM authored_heads WHERE account_id=:a"), {"a": account_id}
        )
        or 0
    )


def lock_account(db: Session, account_id: UUID) -> int:
    db.execute(
        text(
            "INSERT INTO authored_heads(account_id,head_seq) VALUES (:a,0) ON CONFLICT DO NOTHING"
        ),
        {"a": account_id},
    )
    return db.execute(
        text("SELECT head_seq FROM authored_heads WHERE account_id=:a FOR UPDATE"),
        {"a": account_id},
    ).scalar_one()


def provision(db: Session, account_id: UUID, request: ProvisionReplica) -> AcceptedChanges:
    if request.format_revision != AUTHORED_FORMAT_REVISION:
        raise ApiError(ApiErrorCode.E_WIRE_MISMATCH, "Update nexus to sync")
    if request.replica_id in {
        uuid5(account_id, "authored:server"),
        uuid5(account_id, "authored:server:2"),
        uuid5(account_id, "authored:server:3"),
        uuid5(account_id, "authored:server:4"),
    }:
        raise ConflictError(ApiErrorCode.E_RESOURCE_CONFLICT, "Reserved server replica")
    with transaction(db):
        cursor = lock_account(db, account_id)
        db.execute(
            text(
                "INSERT INTO authored_replicas(account_id,replica_id,accepted_seq,format_revision) "
                "VALUES (:a,:r,0,:format) ON CONFLICT DO NOTHING"
            ),
            {"a": account_id, "r": request.replica_id, "format": AUTHORED_FORMAT_REVISION},
        )
        accepted = _accepted(db, account_id, request.replica_id)
        require_current_replica(db, account_id, request.replica_id)
    return AcceptedChanges(accepted_command_seq=str(accepted), head_cursor=str(cursor))


def _accepted(db: Session, account_id: UUID, replica_id: UUID) -> int:
    value = db.scalar(
        text("SELECT accepted_seq FROM authored_replicas WHERE account_id=:a AND replica_id=:r"),
        {"a": account_id, "r": replica_id},
    )
    if value is None:
        raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Replica is not provisioned")
    return value


def read_states(
    db: Session,
    account_id: UUID,
    *,
    changes: Sequence[Change] = (),
    resource_refs: Sequence[str] = (),
    link_ids: Sequence[str] = (),
    source_refs: Sequence[str] = (),
    passage_refs: Sequence[str] = (),
) -> Corpus:
    """Read command baselines and permanent semantic bindings under the caller's lock."""
    endpoints = {
        ref
        for change in changes
        for link in change.links
        for ref in (link.endpoint_a, link.endpoint_b)
    }
    sources = {
        resource.source_ref
        for change in changes
        for resource in change.resources
        if resource.kind == "highlight"
    }
    sources |= {passage.source_ref for change in changes for passage in change.passages}
    keys = {
        "resources": {p.ref for c in changes for p in c.resources} | endpoints | set(resource_refs),
        "links": {str(p.link_id) for c in changes for p in c.links} | set(link_ids),
        "passages": {str(p.anchor_id) for c in changes for p in c.passages}
        | {
            ref.removeprefix("passage_anchor:")
            for ref in endpoints | set(resource_refs) | set(passage_refs)
            if ref.startswith("passage_anchor:")
        },
        "source_stubs": {p.source_ref for c in changes for p in c.source_stubs}
        | endpoints
        | sources
        | set(source_refs),
    }
    values: dict[str, list] = {name: [] for name in TABLES}
    for name, refs in keys.items():
        if refs:
            table, key = TABLES[name]
            sql = (
                f"SELECT {_state_sql(table)} FROM {table} WHERE account_id=:a AND {key}=ANY(:keys)"
            )
            values[name] = list(db.scalars(text(sql), {"a": account_id, "keys": list(refs)}))
    dates = [
        p.local_date
        for c in changes
        for p in c.resources
        if p.kind == "page" and p.local_date is not None
    ]
    pairs = [{"a": p.endpoint_a, "b": p.endpoint_b} for c in changes for p in c.links]
    captures = [
        {
            "source_ref": p.source_ref,
            "exact": p.normalized_exact,
            "prefix": p.prefix,
            "suffix": p.suffix,
        }
        for c in changes
        for p in c.passages
    ]
    semantic = (
        (
            "resources",
            dates,
            f"SELECT {_state_sql('authored_resources')} FROM authored_resources "
            "WHERE account_id=:a AND state->>'local_date'=ANY(:keys)",
        ),
        (
            "links",
            pairs,
            "SELECT l.state FROM jsonb_to_recordset(CAST(:keys AS jsonb)) AS k(a text,b text) "
            "JOIN authored_links l ON l.account_id=:a AND l.state->>'endpoint_a'=k.a AND l.state->>'endpoint_b'=k.b",
        ),
        (
            "passages",
            captures,
            "SELECT l.state FROM jsonb_to_recordset(CAST(:keys AS jsonb)) AS k(source_ref text,exact text,prefix text,suffix text) "
            "JOIN authored_passages l ON l.account_id=:a AND l.state->>'source_ref'=k.source_ref "
            "AND l.state->>'normalized_exact'=k.exact AND l.state->>'prefix'=k.prefix AND l.state->>'suffix'=k.suffix",
        ),
    )
    for name, selectors, query in semantic:
        if selectors:
            _, key = TABLES[name]
            extra = db.scalars(
                text(query),
                {"a": account_id, "keys": selectors if name == "resources" else _json(selectors)},
            )
            values[name] = list({row[key]: row for row in [*values[name], *extra]}.values())
    note_refs = [row["ref"] for row in values["resources"] if row["kind"] == "note"]
    for name in WORK_TABLES:
        values[name] = (
            list(
                db.scalars(
                    text(
                        f"SELECT state FROM authored_{name} WHERE account_id=:a AND ref=ANY(:refs)"
                    ),
                    {"a": account_id, "refs": note_refs},
                )
            )
            if note_refs
            else []
        )
    return Corpus.model_validate(values)


def upload(db: Session, account_id: UUID, request: UploadChanges) -> AcceptedChanges:
    if request.replica_id in {
        uuid5(account_id, "authored:server"),
        uuid5(account_id, "authored:server:2"),
        uuid5(account_id, "authored:server:3"),
        uuid5(account_id, "authored:server:4"),
    }:
        raise ConflictError(ApiErrorCode.E_RESOURCE_CONFLICT, "Reserved server replica")
    if len(_json(request.model_dump(mode="json")).encode()) > MAX_ENVELOPE_BYTES:
        raise InvalidRequestError(ApiErrorCode.E_CAPTURE_TOO_LARGE, "Upload exceeds 3 MiB")
    for change in request.changes:
        if len(_json(change.model_dump(mode="json")).encode()) > MAX_CHANGE_BYTES:
            raise InvalidRequestError(ApiErrorCode.E_CAPTURE_TOO_LARGE, "Command exceeds 2 MiB")
    with transaction(db):
        cursor = lock_account(db, account_id)
        accepted = _accepted(db, account_id, request.replica_id)
        require_current_replica(db, account_id, request.replica_id)
        frontier = {
            str(replica): int(sequence)
            for replica, sequence in db.execute(
                text("SELECT replica_id,accepted_seq FROM authored_replicas WHERE account_id=:a"),
                {"a": account_id},
            )
        }
        remaining = []
        previous = None
        for change in request.changes:
            sequence = int(change.command_seq)
            if previous is not None and sequence != previous + 1:
                raise ConflictError(ApiErrorCode.E_RESOURCE_CONFLICT, "Noncontiguous upload")
            previous = sequence
            if sequence <= accepted:
                stored = db.scalar(
                    text(
                        "SELECT change FROM authored_changes WHERE "
                        "account_id=:a AND replica_id=:r AND command_seq=:s"
                    ),
                    {"a": account_id, "r": request.replica_id, "s": sequence},
                )
                if stored != change.model_dump(mode="json"):
                    raise ConflictError(
                        ApiErrorCode.E_RESOURCE_CONFLICT, "Accepted command bytes changed"
                    )
                continue
            if sequence != accepted + len(remaining) + 1:
                raise ConflictError(ApiErrorCode.E_RESOURCE_CONFLICT, "Source sequence gap")
            _validate_source(change, str(request.replica_id), frontier)
            remaining.append(change)
        if remaining:
            capture_places = _validate_capture_sources(db, account_id, remaining)
            result = _touched(
                helper.merge(account_id, read_states(db, account_id, changes=remaining), remaining),
                remaining,
            )
            _accept(
                db,
                account_id,
                request.replica_id,
                max(int(c.lamport) for c in remaining),
                result,
                remaining,
                capture_places=capture_places,
            )
            cursor += len(remaining)
            accepted = int(remaining[-1].command_seq)
    return AcceptedChanges(accepted_command_seq=str(accepted), head_cursor=str(cursor))


def require_current_replica(db: Session, account_id: UUID, replica_id: UUID) -> None:
    revision = db.scalar(
        text("SELECT format_revision FROM authored_replicas WHERE account_id=:a AND replica_id=:r"),
        {"a": account_id, "r": replica_id},
    )
    if revision != AUTHORED_FORMAT_REVISION:
        raise ApiError(ApiErrorCode.E_WIRE_MISMATCH, "Update nexus to sync")


def _validate_capture_sources(
    db: Session, account_id: UUID, changes: list[Change]
) -> CapturePlaces:
    places: CapturePlaces = {}
    texts: dict[tuple[UUID, UUID], str] = {}
    from nexus.schemas.retrieval import HighlightAnnotationOffsetsLocator, XCaptureOffsetsLocator

    created_highlights = {
        resource.ref
        for change in changes
        for resource in change.resources
        if resource.kind == "highlight"
    }
    for change in changes:
        captures = [
            (r.source_ref, r.selection.value) for r in change.resources if r.kind == "highlight"
        ]
        captures += [(p.source_ref, p.capture.value) for p in change.passages]
        for source_ref, capture in captures:
            locator = capture.locator
            if isinstance(locator, HighlightAnnotationOffsetsLocator) or source_ref.startswith(
                "highlight:"
            ):
                if isinstance(locator, HighlightAnnotationOffsetsLocator) and source_ref != (
                    f"highlight:{locator.highlight_id}"
                ):
                    raise InvalidRequestError(
                        ApiErrorCode.E_INVALID_REQUEST, "Annotation capture identity mismatch"
                    )
                if source_ref not in created_highlights and not db.scalar(
                    text(
                        "SELECT EXISTS (SELECT 1 FROM authored_resources WHERE account_id=:a "
                        "AND ref=:r AND state->>'kind'='highlight')"
                    ),
                    {"a": account_id, "r": source_ref},
                ):
                    raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Annotation not found")
                continue
            if not isinstance(locator, XCaptureOffsetsLocator):
                continue
            if (
                source_ref != f"fragment:{locator.fragment_id}"
                or (capture.publication is None and not isinstance(capture, SelectionCapture))
                or (
                    capture.publication is not None
                    and (
                        capture.publication.kind != "x_capture"
                        or capture.publication.capture_id != locator.capture_id
                    )
                )
            ):
                raise InvalidRequestError(
                    ApiErrorCode.E_INVALID_REQUEST, "Capture identity mismatch"
                )
            owner = (locator.fragment_id, locator.capture_id)
            if owner not in texts:
                source = db.scalar(
                    text(
                        "SELECT f.canonical_text FROM fragments f JOIN x_post_capture_admissions a ON a.capture_id=f.x_post_capture_id AND a.user_id=:a WHERE f.id=:f AND f.x_post_capture_id=:c"
                    ),
                    {"a": account_id, "f": locator.fragment_id, "c": locator.capture_id},
                )
                if source is None:
                    raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Capture not found")
                texts[owner] = source
            if (
                locator.text_quote_selector is not None
                and locator.text_quote_selector["exact"] != capture.quote_exact
            ):
                raise InvalidRequestError(
                    ApiErrorCode.E_INVALID_REQUEST, "Capture quote disagrees with selector"
                )
            if isinstance(capture, SelectionCapture):
                key = (
                    locator.fragment_id,
                    locator.start_offset,
                    locator.end_offset,
                    capture.quote_exact,
                    capture.prefix or "",
                    capture.suffix or "",
                )
                if key not in places:
                    places[key] = place_anchor(
                        [OwnerSource(locator.fragment_id, None, None, texts[owner])], key
                    )
        for stub in change.source_stubs:
            publication = stub.capture.value.publication
            if publication is not None and publication.kind == "x_capture":
                fragment = require_ref(stub.source_ref)
                admitted = fragment.scheme == "fragment" and db.scalar(
                    text(
                        "SELECT EXISTS (SELECT 1 FROM fragments f JOIN x_post_capture_admissions a ON a.capture_id=f.x_post_capture_id AND a.user_id=:a WHERE f.id=:f AND f.x_post_capture_id=:c)"
                    ),
                    {"a": account_id, "f": fragment.id, "c": publication.capture_id},
                )
                if not admitted:
                    raise NotFoundError(ApiErrorCode.E_NOT_FOUND, "Capture not found")

    return places


def _validate_source(change: Change, replica_id: str, frontier: dict[str, int]) -> None:
    sequence = int(change.command_seq)
    if sequence < 1 or int(change.lamport) < 1:
        raise InvalidRequestError(
            ApiErrorCode.E_INVALID_REQUEST, "Command counters must be positive"
        )
    vectors = [v for patch in change.resources for v in (patch.touch_vv, patch.delete_vv)]
    vectors += [patch.wake_invalidation_vv for patch in change.resources if patch.kind == "note"]
    vectors += [v for link in change.links for v in (link.add_vv, link.remove_vv)]
    for vector in vectors:
        for source, dot in vector.items():
            limit = sequence if source == replica_id else frontier.get(source, 0)
            if int(dot) > limit:
                raise InvalidRequestError(
                    ApiErrorCode.E_INVALID_REQUEST, "Unaccepted causal counter"
                )
    stamps = [
        register.stamp
        for resource in change.resources
        if resource.kind == "highlight"
        for register in (resource.selection, resource.color)
    ]
    stamps += [
        register.stamp
        for link in change.links
        for register in (link.position_a, link.position_b)
        if register is not None
    ]
    stamps += [passage.capture.stamp for passage in change.passages]
    stamps += [stub.capture.stamp for stub in change.source_stubs]
    stamps += [
        stamp for row in change.work_selections for stamp in (row.captured, row.designation.stamp)
    ]
    stamps += [
        register.stamp
        for row in change.todos
        for register in (row.lifecycle, row.due_date)
        if register is not None
    ]
    stamps += [row.checked.stamp for row in change.habit_checks]
    stamps += [row.answer.stamp for row in change.cards]
    stamps += [row.grade.stamp for row in change.card_reviews]
    for stamp in stamps:
        if int(stamp.lamport) > int(change.lamport) or (
            str(stamp.replica_id) != replica_id and str(stamp.replica_id) not in frontier
        ):
            raise InvalidRequestError(ApiErrorCode.E_INVALID_REQUEST, "Unobserved register clock")


def _touched(merged: MergeResult, changes: list[Change]) -> MergeResult:
    refs = {patch.ref for change in changes for patch in change.resources}
    links = {patch.link_id for change in changes for patch in change.links}
    passages = {patch.anchor_id for change in changes for patch in change.passages}
    stubs = {patch.source_ref for change in changes for patch in change.source_stubs}
    check_keys = {(row.ref, row.local_date) for change in changes for row in change.habit_checks}
    review_keys = {(row.ref, row.id) for change in changes for row in change.card_reviews}
    return MergeResult(
        resources=[r for r in merged.resources if r.ref in refs],
        links=[r for r in merged.links if r.link_id in links],
        passages=[r for r in merged.passages if r.anchor_id in passages],
        source_stubs=[r for r in merged.source_stubs if r.source_ref in stubs],
        work_selections=[r for r in merged.work_selections if r.ref in refs],
        todos=[r for r in merged.todos if r.ref in refs],
        habits=[r for r in merged.habits if r.ref in refs],
        habit_checks=[r for r in merged.habit_checks if (r.ref, r.local_date) in check_keys],
        cards=[r for r in merged.cards if r.ref in refs],
        card_reviews=[r for r in merged.card_reviews if (r.ref, r.id) in review_keys],
        projections=[
            r
            for r in merged.projections
            if r.ref in refs or r.ref in {f"passage_anchor:{p}" for p in passages}
        ],
    )


def _accept(
    db: Session,
    account_id: UUID,
    replica: UUID,
    lamport: int,
    result: MergeResult,
    changes: list[Change],
    *,
    capture_places: CapturePlaces | None = None,
) -> None:
    """Append an admitted nonempty command range under the caller's account lock."""
    _persist(db, account_id, result, changes, capture_places or {})
    db.execute(
        text("""
            WITH head AS (
                UPDATE authored_heads SET head_seq=head_seq+:n, lamport=GREATEST(lamport,:clock)
                WHERE account_id=:a RETURNING head_seq-:n AS previous
            ), source AS (
                UPDATE authored_replicas SET accepted_seq=accepted_seq+:n
                WHERE account_id=:a AND replica_id=:r RETURNING accepted_seq-:n AS previous
            )
            INSERT INTO authored_changes(account_id,server_seq,replica_id,command_seq,change)
            SELECT :a,head.previous+ordinal,:r,source.previous+ordinal,change
            FROM head,source,jsonb_array_elements(CAST(:changes AS jsonb)) WITH ORDINALITY AS c(change,ordinal)
        """),
        {
            "a": account_id,
            "r": replica,
            "clock": lamport,
            "n": len(changes),
            "changes": _json([change.model_dump(mode="json") for change in changes]),
        },
    )


def _persist(
    db: Session,
    account_id: UUID,
    result: MergeResult,
    changes: list[Change],
    capture_places: CapturePlaces,
) -> None:
    markers: set[str] = set()
    substantive_pages: set[str] = set()
    for change in changes:
        for patch in change.resources:
            if patch.kind == "page":
                (markers if patch.is_work_marker() else substantive_pages).add(patch.ref)
    try:
        _persist_unchecked(db, account_id, result, markers - substantive_pages, capture_places)
    except IntegrityError as exc:
        raise ConflictError(
            ApiErrorCode.E_RESOURCE_CONFLICT, "Conflicting authored identity binding"
        ) from exc


def _persist_unchecked(
    db: Session,
    account_id: UUID,
    result: MergeResult,
    marker_only_pages: set[str],
    capture_places: CapturePlaces,
) -> None:
    for table, identities in (
        (
            "note_blocks",
            [str(require_ref(item.ref).id) for item in result.resources if item.kind == "note"],
        ),
        (
            "pages",
            [str(require_ref(item.ref).id) for item in result.resources if item.kind == "page"],
        ),
        (
            "highlights",
            [
                str(require_ref(item.ref).id)
                for item in result.resources
                if item.kind == "highlight"
            ],
        ),
        ("resource_edges", [str(item.link_id) for item in result.links]),
        ("passage_anchors", [str(item.anchor_id) for item in result.passages]),
    ):
        if identities and db.scalar(
            text(
                f"SELECT EXISTS (SELECT 1 FROM {table} WHERE id=ANY(CAST(:ids AS uuid[])) AND user_id IS DISTINCT FROM :a)"
            ),
            {"a": account_id, "ids": identities},
        ):
            raise ConflictError(
                ApiErrorCode.E_RESOURCE_CONFLICT, "Identity belongs to another account"
            )
    highlight_states = {state.ref: state for state in result.resources if state.kind == "highlight"}
    previous_highlights = (
        {
            row.ref: row
            for row in db.execute(
                text(
                    "SELECT ref,state,visible FROM authored_resources WHERE account_id=:a "
                    "AND ref=ANY(:refs)"
                ),
                {"a": account_id, "refs": list(highlight_states)},
            )
        }
        if highlight_states
        else {}
    )
    public_highlight_changes: set[UUID] = set()
    for item in result.projections:
        if item.kind != "highlight":
            continue
        old = previous_highlights.get(item.ref)
        current = highlight_states[item.ref]
        if (
            (old is None and item.visible)
            or (old is not None and old.visible != item.visible)
            or (
                old is not None
                and item.visible
                and (
                    old.state["source_ref"] != current.source_ref
                    or old.state["selection"]["value"]
                    != current.selection.value.model_dump(mode="json")
                    or old.state["color"]["value"] != current.color.value
                )
            )
        ):
            public_highlight_changes.add(require_ref(item.ref).id)
    for name, (table, key) in TABLES.items():
        for state in getattr(result, name):
            value = state.model_dump(mode="json")
            if name == "resources":
                encoded = value.pop("title_state" if value["kind"] == "page" else "body_state")
                merge_bytes = base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4))
                db.execute(
                    text(
                        "INSERT INTO authored_resources(account_id,ref,state,merge_bytes) "
                        "VALUES (:a,:k,CAST(:v AS jsonb),:b) ON CONFLICT(account_id,ref) "
                        "DO UPDATE SET state=excluded.state,merge_bytes=excluded.merge_bytes"
                    ),
                    {"a": account_id, "k": str(value[key]), "v": _json(value), "b": merge_bytes},
                )
                continue
            if name == "passages":
                semantic_key = compute_anchor_key(
                    exact=value["normalized_exact"], prefix=value["prefix"], suffix=value["suffix"]
                )
                db.execute(
                    text(
                        "INSERT INTO authored_passages(account_id,anchor_id,state,semantic_key) "
                        "VALUES (:a,:id,CAST(:state AS jsonb),:key) ON CONFLICT(account_id,anchor_id) "
                        "DO UPDATE SET state=excluded.state,semantic_key=excluded.semantic_key"
                    ),
                    {
                        "a": account_id,
                        "id": value["anchor_id"],
                        "state": _json(value),
                        "key": semantic_key,
                    },
                )
                continue
            db.execute(
                text(
                    f"INSERT INTO {table}(account_id,{key},state) "
                    f"VALUES (:a,:k,CAST(:v AS jsonb)) ON CONFLICT(account_id,{key}) "
                    "DO UPDATE SET state=excluded.state"
                ),
                {"a": account_id, "k": str(value[key]), "v": _json(value)},
            )
    for name in WORK_TABLES:
        key, key_value = {
            "habit_checks": ("local_date", ",CAST(:key AS date)"),
            "card_reviews": ("id", ",CAST(:key AS uuid)"),
        }.get(name, ("", ""))
        columns = f",{key}" if key else ""
        statement = text(
            f"INSERT INTO authored_{name}(account_id,ref{columns},state) "
            f"VALUES (:a,:ref{key_value},CAST(:value AS jsonb)) "
            f"ON CONFLICT(account_id,ref{columns}) DO UPDATE SET state=excluded.state"
        )
        for state in getattr(result, name):
            value = state.model_dump(mode="json")
            params = {"a": account_id, "ref": state.ref, "value": _json(value)}
            if key:
                params["key"] = value[key]
            db.execute(statement, params)
    for projection in result.projections:
        db.execute(
            text("UPDATE authored_resources SET visible=:v WHERE account_id=:a AND ref=:r"),
            {"a": account_id, "r": projection.ref, "v": projection.visible},
        )
    from nexus.services.authored.projections import project

    if marker_only_pages:
        result = result.model_copy(
            update={
                "projections": [
                    item for item in result.projections if item.ref not in marker_only_pages
                ]
            }
        )
    project(
        db,
        account_id,
        result,
        public_highlight_changes=public_highlight_changes,
        capture_places=capture_places,
    )


def daily_page_ref(db: Session, account_id: UUID, local_date: date) -> str:
    """Resolve a permanent date binding without materializing a latent day."""
    lock_account(db, account_id)
    known = db.scalar(
        text(
            "SELECT ref FROM authored_resources WHERE account_id=:a "
            "AND state->>'kind'='page' AND state->>'local_date'=:day"
        ),
        {"a": account_id, "day": local_date.isoformat()},
    )
    if known is not None:
        return known
    return helper.call(
        {
            "op": "daily_ref",
            "account_id": str(account_id),
            "local_date": local_date.isoformat(),
        }
    )["ref"]


def passage_ref(
    db: Session, account_id: UUID, source_ref: str, exact: str, prefix: str, suffix: str
) -> tuple[str, dict[str, str], bool]:
    """Resolve the canonical binding before lowering a capture under the same lock."""
    lock_account(db, account_id)
    normalized_exact = normalize(exact).text
    semantic_key = compute_anchor_key(exact=normalized_exact, prefix=prefix, suffix=suffix)
    known = db.scalar(
        text(
            "SELECT anchor_id FROM authored_passages WHERE account_id=:a "
            "AND state->>'source_ref'=:source AND semantic_key=:key"
        ),
        {"a": account_id, "source": source_ref, "key": semantic_key},
    )
    anchor_id = str(
        known or passage_id(str(account_id), source_ref, normalized_exact, prefix, suffix)
    )
    return (
        f"passage_anchor:{anchor_id}",
        {
            "anchor_id": anchor_id,
            "normalized_exact": normalized_exact,
            "prefix": prefix,
            "suffix": suffix,
        },
        known is None,
    )


def append_link(owner: str, item: str) -> dict[str, Any]:
    a, b = sorted((owner, item))
    return {
        "kind": "add_link",
        "link_id": None,
        "endpoint_a": a,
        "endpoint_b": b,
        "position_a": None,
        "position_b": None,
    }


def server_command(
    db: Session,
    account_id: UUID,
    *,
    command: dict[str, Any],
    resource_refs: list[str],
    link_ids: list[str],
    page_credit: PageCredit | None = None,
) -> MergeResult:
    """Flush one server intent into the caller's transaction; never commits.

    Existing tool-call completion must fence retries before calling. No tool may
    synthesize a stale replacement body: edits carry an actual Yjs baseline delta.
    """
    lock_account(db, account_id)
    replica = uuid5(account_id, "authored:server:4")
    db.execute(
        text(
            "INSERT INTO authored_replicas(account_id,replica_id,accepted_seq,format_revision) VALUES (:a,:r,0,:format) "
            "ON CONFLICT DO NOTHING"
        ),
        {"a": account_id, "r": replica, "format": AUTHORED_FORMAT_REVISION},
    )
    sequence = _accepted(db, account_id, replica) + 1
    lamport = db.execute(
        text("SELECT lamport+1 FROM authored_heads WHERE account_id=:a"), {"a": account_id}
    ).scalar_one()
    intents = []

    def collect(intent: dict[str, Any]) -> None:
        if intent["kind"] == "batch":
            for child in intent["intents"]:
                collect(child)
        else:
            intents.append(intent)

    collect(command)
    endpoints = {
        intent[field]
        for intent in intents
        if intent["kind"] == "add_link"
        for field in ("endpoint_a", "endpoint_b")
    }
    sources = {intent["source_ref"] for intent in intents if "source_ref" in intent}
    # Resource mutations need their exact baselines. Link preparation reads its
    # pair and bounded incident tails; endpoint existence/liveness is the caller's
    # metadata gate under this account head, never a reason to load resource bodies.
    resources = set(resource_refs) | {
        intent[key] for intent in intents for key in ("ref", "destination_ref") if key in intent
    }
    if page_credit is not None:
        resources.add(page_credit["ref"])
    states = read_states(
        db,
        account_id,
        resource_refs=list(resources),
        link_ids=link_ids,
        source_refs=list(sources | endpoints),
        passage_refs=list(
            endpoints | {intent["answer"] for intent in intents if "answer" in intent}
        ),
    )
    # One untouched tail survives at most one removal/move per intent. This
    # bounded prefix lets the kernel append after earlier effects in the same
    # command without sending a large page's entire adjacency to Node. Ignore
    # this root's current visibility: an earlier intent may restore it. Link
    # membership and the opposite endpoint still determine candidate liveness.
    incident = []
    for endpoint in endpoints:
        for side in ("a", "b"):
            incident.extend(
                db.scalars(
                    text(
                        "SELECT l.state FROM authored_links l "
                        f"WHERE l.account_id=:a AND l.state->>'endpoint_{side}'=:ref "
                        "AND EXISTS (SELECT 1 FROM jsonb_each_text(l.state->'add_vv') dot "
                        "WHERE dot.value::bigint>COALESCE((l.state->'remove_vv'->>dot.key)::bigint,0)) "
                        "AND NOT EXISTS (SELECT 1 FROM authored_resources r WHERE r.account_id=:a "
                        f"AND r.ref=l.state->>'endpoint_{'b' if side == 'a' else 'a'}' AND NOT r.visible) "
                        f"ORDER BY (l.state #>> '{{position_{side},value}}') COLLATE \"C\" DESC NULLS LAST,l.link_id DESC "
                        "LIMIT :limit"
                    ),
                    {"a": account_id, "ref": endpoint, "limit": len(intents) + 1},
                )
            )
    pairs = [
        {"a": intent["endpoint_a"], "b": intent["endpoint_b"]}
        for intent in intents
        if intent["kind"] == "add_link"
    ]
    incident.extend(
        db.scalars(
            text(
                "SELECT l.state FROM jsonb_to_recordset(CAST(:pairs AS jsonb)) AS k(a text,b text) "
                "JOIN authored_links l ON l.account_id=:a AND l.state->>'endpoint_a'=k.a AND l.state->>'endpoint_b'=k.b"
            ),
            {"a": account_id, "pairs": _json(pairs)},
        )
    )
    values = states.model_dump(mode="json")
    values["links"] = list({row["link_id"]: row for row in values["links"] + incident}.values())
    states = Corpus.model_validate(values)
    prepared = helper.call(
        {
            "op": "prepare_server",
            "account_id": str(account_id),
            "states": states.model_dump(mode="json"),
            "replica_id": str(replica),
            "command_seq": str(sequence),
            "lamport": str(lamport),
            "command": command,
            "page_credit": page_credit,
        }
    )
    change = Change.model_validate(prepared["change"])
    if len(_json(change.model_dump(mode="json")).encode()) > MAX_CHANGE_BYTES:
        raise InvalidRequestError(ApiErrorCode.E_CAPTURE_TOO_LARGE, "Command exceeds 2 MiB")
    merged = MergeResult.model_validate(prepared["states"])
    result = _touched(merged, [change])
    _accept(db, account_id, replica, lamport, result, [change])
    return result


def download(db: Session, account_id: UUID, after: int) -> DownloadChanges:
    boundary = db.execute(
        text("SELECT head_seq,snapshot_floor_seq FROM authored_heads WHERE account_id=:a"),
        {"a": account_id},
    ).one_or_none()
    watermark, floor = boundary if boundary is not None else (0, 0)
    if after < floor:
        raise InvalidRequestError(
            ApiErrorCode.E_INVALID_CURSOR, "Cursor precedes authored format boundary"
        )
    if after > watermark:
        raise InvalidRequestError(ApiErrorCode.E_INVALID_CURSOR, "Cursor exceeds account head")
    changes: list[FeedChange] = []
    size = 256
    for row in db.execute(
        text(
            "SELECT server_seq,replica_id,change FROM authored_changes "
            "WHERE account_id=:a AND server_seq>:s AND server_seq<=:h "
            "ORDER BY server_seq LIMIT 100"
        ),
        {"a": account_id, "s": after, "h": watermark},
    ).mappings():
        change = FeedChange(
            server_seq=str(row["server_seq"]), replica_id=row["replica_id"], change=row["change"]
        )
        size += len(change.model_dump_json().encode()) + 1
        if size > MAX_ENVELOPE_BYTES:
            break
        changes.append(change)
    return DownloadChanges(
        evidence_revision=evidence_revision(db, viewer_id=account_id),
        changes=changes,
        next_cursor=changes[-1].server_seq if changes else str(after),
        head_cursor=str(watermark),
    )


def snapshot(db: Session, account_id: UUID) -> Iterator[str]:
    """Caller owns a fresh repeatable-read transaction until footer or cancellation."""
    captured = db.execute(
        text("SELECT head_seq,lamport FROM authored_heads WHERE account_id=:a"), {"a": account_id}
    ).one_or_none()
    watermark, lamport = (
        (str(captured[0]), str(captured[1])) if captured is not None else ("0", "1")
    )
    yield (
        _json(
            {
                "type": "header",
                "format_revision": AUTHORED_FORMAT_REVISION,
                "head_cursor": watermark,
                "lamport": lamport,
            }
        )
        + "\n"
    )
    counts: dict[str, int] = dict.fromkeys(WORK_TABLES, 0)
    for name, (table, key) in TABLES.items():
        count = 0
        kind = {
            "resources": "resource",
            "links": "link",
            "passages": "passage",
            "source_stubs": "source_stub",
        }[name]
        order = {"habit_checks": " ORDER BY w.local_date", "card_reviews": " ORDER BY w.id"}
        work_columns = (
            "".join(
                f",coalesce((SELECT jsonb_agg(w.state{order.get(name, '')}) "
                f"FROM authored_{name} w WHERE w.account_id={table}.account_id AND w.ref={table}.ref),'[]') AS {name}"
                for name in WORK_TABLES
            )
            if kind == "resource"
            else ""
        )
        for row in db.execute(
            text(
                f"SELECT {_state_sql(table)} AS state{work_columns} FROM {table} WHERE account_id=:a ORDER BY {key}"
            ),
            {"a": account_id},
            # Bound buffering by one encoded state, even for heavily edited notes.
            execution_options={"yield_per": 1},
        ).mappings():
            count += 1
            if kind == "resource":
                for work_table in WORK_TABLES:
                    counts[work_table] += len(row[work_table])
            yield _json({"type": kind, **row}) + "\n"
        counts[name] = count
    yield (
        _json(
            {
                "type": "footer",
                "format_revision": AUTHORED_FORMAT_REVISION,
                "head_cursor": watermark,
                "lamport": lamport,
                "counts": counts,
            }
        )
        + "\n"
    )
