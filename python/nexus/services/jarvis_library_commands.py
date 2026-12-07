"""Jarvis's curation commands. A receipt commits with the domain effect it names."""

from datetime import UTC, datetime
from typing import cast, get_args
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.auth.permissions import can_read_media
from nexus.db.retries import retry_read_committed, retry_serializable
from nexus.errors import ApiError, ApiErrorCode, ConflictError, InvalidRequestError, NotFoundError
from nexus.schemas import jarvis_library as wire
from nexus.schemas.extension_capture import JarvisAttachment
from nexus.schemas.import_history import UploadVerificationFailureCode
from nexus.schemas.import_refs import MediaImportRef, UploadImportRef, parse_import_ref
from nexus.schemas.media_sources import CreateUploadRequest
from nexus.services import (
    authored,
    imports,
    integration_grants,
    integration_receipts,
    libraries,
    media_source_ingest,
    source_attempts,
    users,
)
from nexus.services import (
    library_entries as entries,
)
from nexus.services import (
    media_upload_sessions as uploads,
)
from nexus.services.file_ingest_validation import CONTENT_TYPES
from nexus.services.quote_capture import prepare_citation
from nexus.services.resource_graph.refs import ResourceRefParseFailure, parse_resource_ref

INTEGRATION = "jarvis-library"
_RECOVERABLE = {
    ApiErrorCode.E_STORAGE_MISSING,
    ApiErrorCode.E_UPLOAD_GENERATION_STALE,
    ApiErrorCode.E_UPLOAD_CAPABILITY_EXPIRED,
    ApiErrorCode.E_DATABASE_BUSY,
}


def _lock(db: Session, token: str | None, identifier: UUID, digest: str | None = None):
    grant = integration_grants.resolve(db, token, integration_grants.LIBRARY)
    integration_grants.require_curator(grant)
    users.lock_viewer(db, grant.account_id)
    source_attempts.lock_identity(db, f"jarvis-library:{identifier}")
    row = integration_receipts.find(db, grant.account_id, INTEGRATION, identifier)
    if row is not None and digest is not None and row.digest != digest:
        raise ConflictError(
            ApiErrorCode.E_RESOURCE_CONFLICT, "Command id already binds a different request"
        )
    return grant.account_id, row


def lookup(db: Session, token: str | None, identifier: UUID) -> wire.Receipt:
    def read():
        _, record = _lock(db, token, identifier)
        if record is None:
            raise NotFoundError(message="Library command not found")
        return wire.Receipt.model_validate(record.outcome)

    return retry_read_committed(db, "jarvis.library.lookup", read)


def _undo_entry(record) -> entries.EntryUndoReceipt | None:
    if record is None or record.undo is None:
        return None
    value = record.undo
    return entries.EntryUndoReceipt(
        UUID(value["library_id"]),
        UUID(value["target_id"]),
        UUID(value["entry_id"]),
        value["order_revision"],
    )


def filing_context(
    db: Session, account: UUID, request: wire.FilingContextRequest
) -> wire.FilingContext:
    target = (
        entries.parse_entry_target(request.media_ref) if request.media_ref is not None else None
    )
    placement = (
        entries.list_item_libraries(db, viewer_id=account, target=target) if target else None
    )
    by_id = {row.library_id: row for row in placement.placements} if placement else {}
    rows = db.execute(
        text("""SELECT l.id,l.name,l.order_revision,m.role,l.system_key,
        EXISTS (SELECT 1 FROM memberships audience WHERE audience.library_id=l.id
                AND audience.user_id<>:account) AS shared
        FROM libraries l JOIN memberships m ON m.library_id=l.id AND m.user_id=:account
        WHERE NOT l.is_default ORDER BY lower(l.name),l.name,l.id"""),
        {"account": account},
    )
    destinations = []
    for row in rows:
        current = by_id.get(row.id)
        included = current.relation == "Direct" if current else None
        can_manage = row.system_key is None and row.role == "admin"
        if not can_manage and not included:
            continue
        destinations.append(
            wire.Destination(
                library_id=row.id,
                name=row.name,
                audience="shared" if row.shared else "only_you",
                order_revision=str(row.order_revision),
                included=included,
                blocked=current.blocked if current else None,
                can_manage=can_manage,
            )
        )
    eligible = None
    if request.original_command_id is not None:
        undo = _undo_entry(
            integration_receipts.find(db, account, INTEGRATION, request.original_command_id)
        )
        eligible = bool(
            undo
            and (target is None or undo.target_id == target.id)
            and entries.eligible_entry_undos(db, account, [undo])
        )
    removal = (
        placement.removal_revision
        if placement
        else str(
            db.execute(
                text("SELECT removal_revision FROM users WHERE id=:a"), {"a": account}
            ).scalar_one()
        )
    )
    return wire.FilingContext(
        personal_library_id=libraries.default_library_id(db, account),
        removal_revision=removal,
        destinations=destinations,
        undo_eligible=eligible,
    )


def import_status(
    db: Session, account: UUID, ref: str, attempt_id: UUID | None
) -> wire.ImportStatus:
    parsed = parse_import_ref(ref)
    if attempt_id is not None:
        # File receipts use the upload session as command id; URL receipts use the attempt.
        command_id = parsed.session_id if isinstance(parsed, UploadImportRef) else attempt_id
        original = integration_receipts.find(db, account, INTEGRATION, command_id)
        outcome = original.outcome.get("outcome", {}) if original is not None else {}
        if outcome.get("import_ref") != ref or outcome.get("source_attempt_id") != str(attempt_id):
            raise NotFoundError(ApiErrorCode.E_IMPORT_NOT_FOUND, "Import not found")
    elif isinstance(parsed, MediaImportRef):
        # A bookmarked URL receipt still names its original media after canonicalization.
        # The source service retains the winning media under the original attempt id.
        attempt_id = db.scalar(
            text("""SELECT r.command_id FROM integration_command_receipts r
                JOIN media_source_supersessions s ON s.source_attempt_id=r.command_id
                WHERE r.account_id=:account AND r.integration=:integration AND r.status=200
                  AND r.outcome->>'operation'='import_url'
                  AND r.outcome->'outcome'->>'import_ref'=:ref LIMIT 1"""),
            {"account": account, "integration": INTEGRATION, "ref": ref},
        )
    if isinstance(parsed, MediaImportRef) and attempt_id is not None:
        parsed = parse_import_ref(
            media_source_ingest.read_source_attempt(
                db, viewer_id=account, source_attempt_id=attempt_id
            ).import_ref
        )
    detail = imports.read_import_detail(db, viewer_id=account, ref=parsed)
    item = detail.item
    placement = None
    if item.media_id is not None and can_read_media(db, account, item.media_id):
        placement = entries.list_item_libraries(
            db, viewer_id=account, target=entries.media_target(item.media_id)
        )
    issue = None
    if item.primary in ("source", "search"):
        obligation = getattr(item.obligations, item.primary)
        if obligation is not None:
            issue = obligation.failure_code
    if issue is None and detail.source_issues:
        issue = detail.source_issues[0].kind
    return wire.ImportStatus(
        import_ref=item.ref,
        media_ref=f"media:{item.media_id}" if placement else None,
        placements=placement,
        can_read=item.can_read,
        text_search_ready=item.text_search_ready,
        classification=item.classification,
        obligations=item.obligations,
        current_issue=issue,
    )


def _place(db: Session, account: UUID, command: wire.Place):
    target = entries.parse_entry_target(command.media_ref)
    library = libraries.access(db, account, command.library_id, lock=False)
    library.require_mutable()
    library.require_admin()
    if not can_read_media(db, account, target.id):
        raise NotFoundError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    existed = entries.entry_exists(db, library.id, target)
    placement, inserted = entries.set_item_in_current_transaction(
        db,
        account,
        library.id,
        target,
        included=command.included,
        expected_order_revision=int(command.expected_order_revision),
        expected_removal_revision=int(command.expected_removal_revision)
        if command.expected_removal_revision
        else None,
    )
    entries.refresh_placement_projections(db, library.id, target)
    undo = None
    if inserted is not None and placement.blocked is None:
        undo = {
            "library_id": str(library.id),
            "target_id": str(target.id),
            "entry_id": str(inserted),
            "order_revision": int(placement.order_revision),
        }
    if command.included:
        result = "inserted" if inserted else "already_present"
    else:
        result = "removed" if existed else "already_absent"
    return wire.Filing(
        result=result,
        media_ref=command.media_ref,
        library_id=library.id,
        library_name=library.name,
        undoable_at_commit=undo is not None,
    ), undo


def _undo(db: Session, account: UUID, request: wire.Undo) -> wire.Undone:
    row = integration_receipts.find(db, account, INTEGRATION, request.original_command_id)
    entry = _undo_entry(row)
    if entry is None:
        raise ConflictError(
            ApiErrorCode.E_RESOURCE_CONFLICT, "This command did not create a named filing"
        )
    target = entries.media_target(entry.target_id)
    entries.undo_library_entry_in_current_transaction(
        db,
        viewer_id=account,
        library_id=entry.library_id,
        target=target,
        entry_id=entry.entry_id,
        order_revision=entry.order_revision,
    )
    entries.refresh_placement_projections(db, entry.library_id, target)
    library = libraries.access(db, account, entry.library_id, lock=False)
    return wire.Undone(
        original_command_id=request.original_command_id,
        media_ref=f"media:{target.id}",
        library_id=library.id,
        library_name=library.name,
    )


def _cite(db: Session, account: UUID, args: wire.Cite) -> wire.Cited:
    media = parse_resource_ref(args.media_ref)
    if isinstance(media, ResourceRefParseFailure) or media.scheme != "media":
        raise InvalidRequestError(message="supply a media reference")
    authored.lock_account(db, account)
    citation, intents = prepare_citation(
        db,
        account,
        media,
        args.exact,
        args.prefix,
        args.suffix,
    )
    if intents:
        authored.server_command(
            db,
            account,
            command={"kind": "batch", "intents": intents},
            resource_refs=[],
            link_ids=[],
        )
    return wire.Cited(passage_ref=citation.ref, exact=citation.exact)


def _prepare(db: Session, account: UUID, cmd: UUID, args: wire.ImportFile, previous: int | None):
    kind = next((k for k, v in CONTENT_TYPES.items() if args.content_type == v), None)
    if kind not in ("pdf", "epub"):
        raise InvalidRequestError(
            ApiErrorCode.E_INVALID_FILE_TYPE, "Nexus imports PDF and EPUB files"
        )
    ids = [args.library_id] if args.library_id else []
    request = CreateUploadRequest(
        id=cmd,
        kind=kind,
        filename=args.filename,
        content_type=args.content_type,
        size_bytes=args.size_bytes,
        library_ids=ids,
    )
    if args.library_id is not None:
        library = libraries.access(db, account, args.library_id, lock=False)
        library.require_mutable()
        library.require_admin()
    users.require_removal_revision(db, account, int(args.expected_removal_revision))
    result = uploads.admit_in_current_transaction(
        db, account, request, JarvisAttachment(sha256=args.sha256), previous_generation=previous
    )
    if not isinstance(result, uploads.UploadGeneration):
        raise ConflictError(
            ApiErrorCode.E_RESOURCE_CONFLICT, "Upload session disagrees with prepared receipt"
        )
    return wire.Prepared(**args.model_dump(), session_id=cmd, generation=result.generation), result


def _store(
    db, account, identifier, digest, operation, outcome, status, *, previous=False, undo=None
):
    state = "prepared" if status == 202 else "committed" if status == 200 else "refused"
    receipt = wire.Receipt(
        command_id=identifier,
        request_digest=digest,
        operation=operation,
        state=state,
        outcome=outcome,
    )
    integration_receipts.save(
        db,
        account,
        INTEGRATION,
        identifier,
        digest,
        status,
        receipt.model_dump(mode="json"),
        undo,
        replace_prepared=previous,
    )
    return status, receipt


def _refusal(exc: ApiError | ValidationError) -> tuple[int, wire.Refusal]:
    if isinstance(exc, ValidationError):
        return 422, wire.Refusal(
            status=422,
            code=ApiErrorCode.E_INVALID_REQUEST.value,
            message="Invalid library command arguments",
        )
    if exc.code in _RECOVERABLE or exc.status_code >= 500 or exc.status_code == 401:
        raise exc
    status = 422 if exc.status_code in (400, 413) else exc.status_code
    quote_refusals: dict[ApiErrorCode, str] = {
        ApiErrorCode.E_QUOTE_AMBIGUOUS: "quote_ambiguous",
        ApiErrorCode.E_QUOTE_NOT_FOUND: "quote_not_found",
    }
    code = quote_refusals[exc.code] if exc.code in quote_refusals else exc.code.value
    return status, wire.Refusal(status=status, code=code, message=exc.message)


def _fingerprint(cmd: wire.CommandIntent) -> str:
    try:
        return integration_receipts.request_digest(cmd.operation, cmd.arguments)
    except (UnicodeError, ValueError):
        raise InvalidRequestError(message="Invalid library command scalar") from None


def submit(db: Session, token: str | None, cmd: wire.LibraryCommand):
    fingerprint = _fingerprint(cmd)

    def apply():
        account, existing = _lock(db, token, cmd.command_id, fingerprint)
        old = None
        if existing:
            old = wire.Receipt.model_validate(existing.outcome)
            if existing.status != 202:
                return existing.status, old, None
        unsigned = None
        undo = None
        status = 200
        try:
            with db.begin_nested():
                if cmd.operation == "place":
                    outcome, undo = _place(db, account, wire.Place.model_validate(cmd.arguments))
                elif cmd.operation == "undo_filing":
                    outcome = _undo(db, account, wire.Undo.model_validate(cmd.arguments))
                elif cmd.operation == "import_url":
                    url = wire.ImportUrl.model_validate(cmd.arguments)
                    accepted = media_source_ingest.accept_url_in_current_transaction(
                        db=db,
                        viewer_id=account,
                        id=cmd.command_id,
                        url=url.url,
                        expected_removal_revision=int(url.expected_removal_revision),
                        destinations=[url.library_id] if url.library_id else [],
                        request_id=None,
                        require_new_attempt=True,
                    )
                    outcome = wire.Imported(
                        import_ref=accepted.import_ref,
                        media_ref=f"media:{accepted.media_id}",
                        source_attempt_id=accepted.source_attempt_id,
                        library_id=url.library_id,
                    )
                elif cmd.operation == "cite":
                    outcome = _cite(db, account, wire.Cite.model_validate(cmd.arguments))
                else:
                    assert cmd.operation == "import_file"
                    previous = (
                        old.outcome.generation
                        if old and isinstance(old.outcome, wire.Prepared)
                        else None
                    )
                    outcome, unsigned = _prepare(
                        db,
                        account,
                        cmd.command_id,
                        wire.ImportFile.model_validate(cmd.arguments),
                        previous,
                    )
                    status = 202
        except (ApiError, ValidationError) as exc:
            status, outcome = _refusal(exc)
        status, receipt = _store(
            db,
            account,
            cmd.command_id,
            fingerprint,
            cmd.operation,
            outcome,
            status,
            previous=old is not None,
            undo=undo,
        )
        return status, receipt, unsigned

    status, receipt, unsigned = retry_serializable(db, "jarvis.library.submit", apply, retries=6)
    signed = None
    if unsigned is not None:
        remaining = int((unsigned.expires_at - datetime.now(UTC)).total_seconds())
        if remaining <= 0:
            raise ConflictError(
                ApiErrorCode.E_UPLOAD_CAPABILITY_EXPIRED, "Upload generation expired"
            )
        capability = uploads.sign_generation(unsigned, remaining)
        signed = wire.SignedPut(
            url=capability.upload_url,
            headers={"Content-Type": capability.content_type},
            expires_at=capability.expires_at,
            generation=capability.generation,
        )
    return status, receipt, signed


def abort(db: Session, token: str | None, identifier: UUID, cmd: wire.Abort) -> wire.Receipt:
    fingerprint = _fingerprint(cmd)

    def settle():
        account, existing = _lock(db, token, identifier, fingerprint)
        if existing is not None and existing.status != 202:
            return wire.Receipt.model_validate(existing.outcome)
        if cmd.reason == "source_unavailable":
            status, code, message = (
                404,
                ApiErrorCode.E_MEDIA_NOT_FOUND,
                "The original source is unavailable.",
            )
        elif cmd.reason == "attachment_unavailable":
            status, code, message = (
                404,
                ApiErrorCode.E_NOT_FOUND,
                "The original attachment is unavailable.",
            )
        else:
            status, code, message = (
                422,
                ApiErrorCode.E_SOURCE_INTEGRITY,
                "The original attachment changed.",
            )
        if existing is not None:
            uploads.discard_in_current_transaction(db, account, "JarvisAttachment", identifier)
        _, receipt = _store(
            db,
            account,
            identifier,
            fingerprint,
            cmd.operation,
            wire.Refusal(status=status, code=code.value, message=message),
            status,
            previous=existing is not None,
        )
        return receipt

    return retry_serializable(db, "jarvis.library.abort", settle)


def confirm(db: Session, token: str | None, identifier: UUID, generation: int):
    def current():
        account, existing = _lock(db, token, identifier)
        if existing is None:
            raise NotFoundError(message="Library command not found")
        receipt = wire.Receipt.model_validate(existing.outcome)
        if receipt.operation != "import_file":
            raise ConflictError(
                ApiErrorCode.E_RESOURCE_CONFLICT, "Command is not an attachment import"
            )
        if existing.status != 202:
            return account, existing.status, receipt, None
        try:
            current_generation = uploads.read_generation(
                db, account, "JarvisAttachment", identifier, generation
            )
        except NotFoundError as exc:
            # The owner can discard their unpublished session from Imports. That command
            # is final even if a Jarvis transfer or its acknowledgement is still in flight.
            status, reason = _refusal(exc)
            status, terminal = _store(
                db,
                account,
                identifier,
                receipt.request_digest,
                receipt.operation,
                reason,
                status,
                previous=True,
            )
            return account, status, terminal, None
        return account, existing.status, receipt, current_generation

    _, status, receipt, current_generation = retry_read_committed(
        db, "jarvis.library.upload.verify", current
    )
    if current_generation is None:
        return status, receipt
    if not isinstance(current_generation, uploads.UploadGeneration):
        raise RuntimeError("Prepared library receipt names published upload")
    failure = None
    candidate = None
    try:
        candidate = uploads.verify_generation(current_generation)
    except ApiError as exc:
        if exc.code.value not in get_args(UploadVerificationFailureCode):
            raise
        failure = exc

    def publish():
        account, status, pending, verified = current()
        if verified is None:
            return status, pending
        if not isinstance(verified, uploads.UploadGeneration) or not isinstance(
            pending.outcome, wire.Prepared
        ):
            raise RuntimeError("Prepared library receipt has no upload generation")
        stored = pending.outcome
        if failure:
            status, outcome = _refusal(failure)
            uploads.record_rejection_in_current_transaction(
                db, identifier, generation, cast(UploadVerificationFailureCode, failure.code.value)
            )
        else:
            assert candidate is not None
            try:
                with db.begin_nested():
                    published = uploads.publish_in_current_transaction(
                        db,
                        account,
                        "JarvisAttachment",
                        identifier,
                        generation,
                        int(stored.expected_removal_revision),
                        [stored.library_id] if stored.library_id else [],
                        None,
                        verified,
                        candidate,
                    )
                    outcome = wire.Imported(
                        media_ref=f"media:{published.media_id}",
                        import_ref=published.import_ref,
                        source_attempt_id=published.source_attempt_id,
                        library_id=stored.library_id,
                    )
                    status = 200
            except ApiError as exc:
                status, outcome = _refusal(exc)
        return _store(
            db,
            account,
            identifier,
            pending.request_digest,
            pending.operation,
            outcome,
            status,
            previous=True,
        )

    return retry_serializable(db, "jarvis.library.upload.publish", publish)
