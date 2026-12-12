"""The additive writes the model may make, each through its domain's owner, and undo.

Each domain owns visibility and permissions. Bounded runs also require frozen
URI membership; foreground chat uses the principal's account authority.
A write takes the fence before its effect. Its
``created_refs`` list exactly the targets it inserted, never one that already
existed. Named filing uses frozen library/removal guards. Its entry receipt adds
the exact final library revision; later reaffirmation invalidates undo. Default
holdings survive undo; historical null-revision entries confer no undo authority.

Notes, highlights and their placement links are authored: one server command per
call, inside the fenced call transaction, through the semantic owner that feeds every
device. Their ids derive from the call id and the call row's single completion stops a
retry from minting a second touch. Locks follow the authored order: viewer, fence, the
account head (which also fences the baseline each command observes), then media.
Assistant edges stay directed machine facts with their kind and rationale. There is
no delete, overwrite or rewrite tool; undo deletes a created resource observing its
current state, and an unseen device edit may revive it. Effects and exact source-clock
invalidations join the tool receipt's one serializable attempt; participants never
commit or repeat external calls.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import TYPE_CHECKING, Any
from uuid import UUID, uuid5

from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from nexus.db.models import Highlight, NoteBlock, Page
from nexus.errors import ApiError, ApiErrorCode
from nexus.schemas.authored import PageCredit
from nexus.schemas.resource_graph import CitationSnapshot
from nexus.services import (
    authored,
    libraries,
    library_entries,
    note_bodies,
    users,
)
from nexus.services.consumption import lectern
from nexus.services.feeds import subscriptions
from nexus.services.quote_capture import (
    Citation,
    QuoteRequest,
    prepare_citations,
    resolve_quote,
)
from nexus.services.resource_graph.edges import EdgeCreate, create_edge, delete_edge
from nexus.services.resource_graph.refs import (
    ResourceRef,
    ResourceRefParseFailure,
    assert_resource_ref,
    parse_resource_ref,
)
from nexus.services.resource_graph.resolve import assert_ref_visible
from nexus.services.search import projection
from nexus.services.suggestion_changes import record_input_change
from nexus.services.tools.contract import (
    RESOURCE_TARGET_KEYS,
    CardCreateInput,
    CardCreateSuccess,
    EdgeCreateInput,
    EdgeCreateSuccess,
    EdgeQuote,
    EdgeResource,
    HighlightCreateInput,
    HighlightCreateSuccess,
    LibraryAddInput,
    LibraryAddSuccess,
    NoteCreateInput,
    NoteCreateSuccess,
    PageCreateInput,
    PageCreateSuccess,
    QueueAddInput,
    QueueAddSuccess,
    Quote,
    refuse,
)
from nexus.services.work import cards

if TYPE_CHECKING:
    from nexus.services.tools.run import Call

_URIS = ("resource_uri", "page_uri", "media_uri")
# owner refusals a write answers as a declared error; any other ApiError is a defect.
_REFUSALS: dict[str, dict[ApiErrorCode, str]] = {
    "nexus.library.add": {
        ApiErrorCode.E_MEDIA_DELETING: "ResourceUnavailable",
        ApiErrorCode.E_FEED_PRIVATE_SOURCE: "ResourceUnavailable",
        ApiErrorCode.E_FEED_SUBSCRIPTION_ACTIVE: "Conflict",
        ApiErrorCode.E_FEED_IDENTITY_CONFLICT: "Conflict",
        ApiErrorCode.E_RESOURCE_CONFLICT: "Conflict",
    },
    "nexus.queue.add": {
        ApiErrorCode.E_LIMIT: "ResourceUnavailable",
        ApiErrorCode.E_MEDIA_DELETING: "ResourceUnavailable",
    },
    "nexus.edge.create": {
        ApiErrorCode.E_INVALID_REQUEST: "Conflict",
        ApiErrorCode.E_QUOTE_AMBIGUOUS: "QuoteAmbiguous",
        ApiErrorCode.E_QUOTE_NOT_FOUND: "QuoteNotFound",
        ApiErrorCode.E_MEDIA_NOT_READY: "ResourceUnavailable",
        ApiErrorCode.E_MEDIA_DELETING: "ResourceUnavailable",
        ApiErrorCode.E_READER_CONTENT_CHANGED: "Conflict",
    },
    "nexus.highlight.create": {
        ApiErrorCode.E_INVALID_REQUEST: "InvalidInput",
        ApiErrorCode.E_QUOTE_AMBIGUOUS: "QuoteAmbiguous",
        ApiErrorCode.E_QUOTE_NOT_FOUND: "QuoteNotFound",
        ApiErrorCode.E_MEDIA_NOT_READY: "ResourceUnavailable",
    },
    "nexus.card.create": {
        ApiErrorCode.E_INVALID_REQUEST: "InvalidInput",
        ApiErrorCode.E_QUOTE_AMBIGUOUS: "QuoteAmbiguous",
        ApiErrorCode.E_QUOTE_NOT_FOUND: "QuoteNotFound",
        ApiErrorCode.E_MEDIA_NOT_READY: "ResourceUnavailable",
    },
}
_UNAVAILABLE = frozenset(
    {
        ApiErrorCode.E_NOT_FOUND,
        ApiErrorCode.E_LIBRARY_NOT_FOUND,
        ApiErrorCode.E_MEDIA_NOT_FOUND,
        ApiErrorCode.E_FORBIDDEN,
        ApiErrorCode.E_LIBRARY_FORBIDDEN,
        ApiErrorCode.E_OWNER_REQUIRED,
        ApiErrorCode.E_DEFAULT_LIBRARY_FORBIDDEN,
    }
)
# an undo target already gone counts as undone: the user may have removed it.
_GONE = frozenset(
    {ApiErrorCode.E_NOT_FOUND, ApiErrorCode.E_MEDIA_NOT_FOUND, ApiErrorCode.E_LIBRARY_NOT_FOUND}
)


def _write[T: BaseModel](effect: Callable[[Any, Call], T]) -> Callable[[Any, Call], T]:
    """Admission and the fence around one write effect."""

    def run(value: Any, call: Call) -> T:
        edge_inputs = (
            [
                endpoint.quote.media_uri if isinstance(endpoint, EdgeQuote) else endpoint.uri
                for endpoint in (value.source, value.target)
            ]
            if isinstance(value, EdgeCreateInput)
            else []
        )
        if call.run.chat_run_id is None:
            uris = [getattr(value, key, None) for key in _URIS]
            uris.extend(
                quote.media_uri
                for key in ("question_quote", "answer_quote")
                if (quote := getattr(value, key, None)) is not None
            )
            if any(uri is not None and uri not in call.run.scope for uri in [*uris, *edge_inputs]):
                refuse("ResourceUnavailable")
        users.lock_viewer(call.db, call.principal)
        call.fence()  # held until the call's row completes with the effect
        try:
            result = effect(value, call)
        except ApiError as exc:
            declared = _REFUSALS.get(call.tool_id, {}).get(exc.code)
            if declared is None and exc.code not in _UNAVAILABLE:
                raise
            refuse(declared or "ResourceUnavailable")
        if isinstance(value, LibraryAddInput):
            projection.refresh_viewer_contributors(
                call.db,
                list(
                    call.db.scalars(
                        text("SELECT user_id FROM memberships WHERE library_id=:id"),
                        {"id": value.library_id},
                    )
                ),
            )
        owners = {
            uri
            for item in (value, result)
            for key in RESOURCE_TARGET_KEYS
            if (uri := getattr(item, key, None)) is not None
        }
        owners.update(uri.strip() for uri in edge_inputs)
        record_input_change(call.db, owners=owners)
        return result

    return run


def _ref(raw: str, allowed: tuple[str, ...]) -> ResourceRef:
    ref = parse_resource_ref(raw.strip())
    if isinstance(ref, ResourceRefParseFailure) or ref.scheme not in allowed:
        refuse("InvalidInput")
    return ref


def _text(value: str) -> str:
    """Refuse blank text; the schema's ``min_length`` admits whitespace."""

    if not value.strip():
        refuse("InvalidInput")
    return value.strip()


def library_add(value: LibraryAddInput, call: Call) -> LibraryAddSuccess:
    """File through the one actor-authorized filing command REST also uses.

    The filing command owns media authorization (readable or restorable, so re-filing
    restores a tombstoned media); feed sources have no restorable lane and are checked here.
    """

    db, viewer = call.db, call.principal
    ref = _ref(value.resource_uri, ("media", "podcast", "feed"))
    if ref.scheme in ("podcast", "feed"):
        if value.feed is None:
            refuse("InvalidInput")
        assert_ref_visible(db, viewer_id=viewer, ref=ref)
        feed_kind = db.scalar(text("SELECT kind FROM feeds WHERE id=:id"), {"id": ref.id})
        if feed_kind != ("podcast" if ref.scheme == "podcast" else "article"):
            refuse("ResourceUnavailable")
        intent = value.feed
        existing = db.scalar(
            text(
                "SELECT id FROM library_feed_subscriptions WHERE id=:id"
                if intent.mode == "follow"
                else "SELECT id FROM library_feed_imports WHERE id=:id"
            ),
            {"id": intent.id},
        )
        admission = subscriptions.admit_in_current_transaction(
            db,
            viewer_id=viewer,
            library_id=value.library_id,
            feed_id=ref.id,
            id=intent.id,
            import_id=intent.import_id,
            expected_removal_revision=int(value.expected_removal_revision),
        )
        library = libraries.access(db, viewer, value.library_id, lock=False)
        return LibraryAddSuccess(
            feed=admission,
            already_present=existing is not None,
            library_name=library.name,
            library_uri=f"library:{library.id}",
            resource_uri=ref.uri,
        )
    if value.feed is not None or value.expected_order_revision is None:
        refuse("InvalidInput")
    library_id = value.library_id
    target = library_entries.media_target(ref.id)
    placement, inserted_entry_id = library_entries.set_item_in_current_transaction(
        db,
        viewer_id=viewer,
        library_id=library_id,
        target=target,
        included=True,
        expected_order_revision=int(value.expected_order_revision),
        expected_removal_revision=int(value.expected_removal_revision),
    )
    if inserted_entry_id is not None:
        call.created_refs.append(
            {
                "field": None,
                "kind": "entry",
                "id": str(inserted_entry_id),
                "label": placement.name,
                "library_id": str(library_id),
                "target_scheme": ref.scheme,
                "target_id": str(ref.id),
                "order_revision": placement.order_revision,
            }
        )
    return LibraryAddSuccess(
        feed=None,
        already_present=inserted_entry_id is None,
        library_name=placement.name,
        library_uri=f"library:{library_id}",
        resource_uri=ref.uri,
    )


def note_create(value: NoteCreateInput, call: Call) -> NoteCreateSuccess:
    """One command: the note and its placement on the page or today's daily page.

    A day's page is its permanent binding; an unbound day is minted, and a deleted day
    revives with this first item. Opening a day never wrote it."""
    db, viewer = call.db, call.principal
    body = note_bodies.markdown_body(_text(value.markdown))
    note = ResourceRef("note_block", uuid5(call.id, "nexus.note.create:note_block"))
    authored.lock_account(db, viewer)
    intents: list[dict[str, Any]] = []
    page_credit: PageCredit | None = None
    if value.page_uri:
        owner = _ref(value.page_uri, ("page",))
        assert_ref_visible(db, viewer_id=viewer, ref=owner)
        label = "page"
        at_ms = db.execute(
            text(
                "SELECT floor(extract(epoch FROM created_at) * 1000)::bigint "
                "FROM tool_calls WHERE id=:id"
            ),
            {"id": call.id},
        ).scalar_one()
        page_credit = {"ref": owner.uri, "at_ms": at_ms}
    else:
        local_date = users.calendar_local_date(db, viewer)
        owner = assert_resource_ref(authored.daily_page_ref(db, viewer, local_date))
        label = "today's note"
        day = db.get(Page, owner.id)
        if day is None:
            intents.append(
                {
                    "kind": "create_page",
                    "ref": owner.uri,
                    "title": "",
                    "local_date": str(local_date),
                }
            )
        elif not day.authored_visible:
            intents.append({"kind": "restore_resource", "ref": owner.uri})
    intents += [
        {"kind": "create_note", "ref": note.uri, "body_pm_json": body},
        authored.append_link(owner.uri, note.uri),
    ]
    authored.server_command(
        db,
        viewer,
        command={"kind": "batch", "intents": intents},
        resource_refs=[owner.uri],
        link_ids=[],
        page_credit=page_credit,
    )
    call.created_refs.append(
        {"field": None, "kind": "note_block", "id": str(note.id), "label": label}
    )
    return NoteCreateSuccess(note_uri=note.uri, page_uri=value.page_uri)


def page_create(value: PageCreateInput, call: Call) -> PageCreateSuccess:
    title = _text(value.title)
    if "\x00" in title:
        refuse("InvalidInput")
    page = ResourceRef("page", uuid5(call.id, "nexus.page.create:page"))
    authored.server_command(
        call.db,
        call.principal,
        command={"kind": "create_page", "ref": page.uri, "title": title, "local_date": None},
        resource_refs=[],
        link_ids=[],
    )
    call.created_refs.append({"field": None, "kind": "page", "id": str(page.id), "label": title})
    return PageCreateSuccess(page_uri=page.uri)


def _prepare_quotes(
    call: Call,
    quotes: list[Quote],
    *,
    allow_x_capture: bool = True,
) -> tuple[list[Citation], list[dict[str, Any]]]:
    try:
        return prepare_citations(
            call.db,
            call.principal,
            [
                QuoteRequest(
                    parse_resource_ref(quote.media_uri.strip()),
                    quote.exact,
                    quote.prefix,
                    quote.suffix,
                )
                for quote in quotes
            ],
            allow_x_capture=allow_x_capture,
        )
    except ApiError as error:
        if error.code != ApiErrorCode.E_INVALID_REQUEST:
            raise
        refuse("InvalidInput")


def card_create(value: CardCreateInput, call: Call) -> CardCreateSuccess:
    db, viewer = call.db, call.principal
    authored.lock_account(db, viewer)
    quotes = (value.question_quote, value.answer_quote)
    citations, captures = _prepare_quotes(call, [quote for quote in quotes if quote is not None])
    prepared = iter(citations)
    question, answer_quote = (None if quote is None else next(prepared) for quote in quotes)
    item = uuid5(call.id, "nexus.card.create:card")
    page = _ref(value.page_uri, ("page",)).uri if value.page_uri is not None else None
    card, answer, placement = cards.create(
        db,
        viewer,
        item=item,
        question=value.question_markdown or "",
        question_cite=question,
        answer_text=value.answer_markdown,
        answer_cite=answer_quote,
        reverse=value.reverse,
        page_uri=page,
        daily=users.calendar_local_date(db, viewer) if page is None else None,
        citations=captures,
    )
    call.created_refs.append(
        {"field": None, "kind": "note_block", "id": str(item), "label": "card"}
    )
    if value.answer_quote is None:
        call.created_refs.append(
            {
                "field": None,
                "kind": "note_block",
                "id": str(assert_resource_ref(answer).id),
                "label": "reverse card" if value.reverse else "answer",
            }
        )
    return CardCreateSuccess(card_uri=card, answer_uri=answer, page_uri=placement)


def highlight_create(value: HighlightCreateInput, call: Call) -> HighlightCreateSuccess:
    """Highlight the one passage the quote names; an ambiguous or absent quote is refused.

    The selection captures its canonical owner's fragment offsets, literal quote and
    context, and the reader publication it was resolved against. A coinciding highlight
    is never a conflict: each annotation is independent."""

    db, viewer = call.db, call.principal
    media = _ref(value.media_uri, ("media",))
    authored.lock_account(db, viewer)
    quote = resolve_quote(db, viewer, media, value.exact, value.prefix, value.suffix)
    highlight = ResourceRef("highlight", uuid5(call.id, "nexus.highlight.create:highlight"))
    intents: list[dict[str, Any]] = [
        quote.source_intent,
        {
            "kind": "create_highlight",
            "ref": highlight.uri,
            "source_ref": quote.source_ref,
            "selection": {
                **quote.capture,
                "prefix": quote.prefix,
                "suffix": quote.suffix,
                "passage_ref": None,
            },
            "color": value.color or "yellow",
            "body_pm_json": note_bodies.markdown_body(value.annotation or ""),
        },
    ]
    merged = authored.server_command(
        db, viewer, command={"kind": "batch", "intents": intents}, resource_refs=[], link_ids=[]
    )
    call.created_refs.append(
        {"kind": "highlight", "id": str(highlight.id), "label": quote.exact, "field": None}
    )
    annotation = next(item for item in merged.projections if item.ref == highlight.uri)
    if annotation.body_pm_json is not None:
        call.created_refs.append(
            {
                "kind": "highlight",
                "id": str(highlight.id),
                "label": "annotation",
                "field": "annotation",
            }
        )
    return HighlightCreateSuccess(exact=quote.exact, highlight_uri=highlight.uri)


def edge_create(value: EdgeCreateInput, call: Call) -> EdgeCreateSuccess:
    rationale, kind = _text(value.rationale), value.kind or "context"
    db, viewer = call.db, call.principal
    authored.lock_account(db, viewer)
    allowed = ("media", "page", "note_block", "highlight")
    source = _ref(value.source.uri, allowed) if isinstance(value.source, EdgeResource) else None
    citations, captures = _prepare_quotes(
        call,
        [end.quote for end in (value.source, value.target) if isinstance(end, EdgeQuote)],
        allow_x_capture=False,
    )
    prepared = iter(citations)
    if source is None:
        source = assert_resource_ref(next(prepared).ref)
    target = (
        _ref(value.target.uri, allowed)
        if isinstance(value.target, EdgeResource)
        else assert_resource_ref(next(prepared).ref)
    )
    if captures:
        authored.server_command(
            db,
            viewer,
            command={"kind": "batch", "intents": captures},
            resource_refs=[],
            link_ids=[],
        )
    edge = create_edge(
        db,
        viewer_id=viewer,
        input=EdgeCreate(
            source=source,
            target=target,
            kind=kind,
            origin="assistant",
            snapshot=CitationSnapshot(rationale=rationale),
        ),
    )
    call.created_refs.append(
        {"field": None, "kind": "edge", "id": str(edge.id), "label": rationale}
    )
    return EdgeCreateSuccess(
        edge_id=edge.id,
        kind=kind,
        rationale=rationale,
        source_uri=source.uri,
        target_uri=target.uri,
    )


def queue_add(value: QueueAddInput, call: Call) -> QueueAddSuccess:
    db, viewer = call.db, call.principal
    media = _ref(value.media_uri, ("media",))
    assert_ref_visible(db, viewer_id=viewer, ref=media)
    # only the owner's lock-held inserted receipt makes the item the assistant's.
    inserted = lectern.append_missing_in_txn(db, viewer_id=viewer, media_ids=[media.id])
    found = lectern.find_item_for_media(db, viewer_id=viewer, media_id=media.id)
    if found is None:
        raise ApiError(ApiErrorCode.E_MEDIA_NOT_FOUND, "Media not found")
    item_id, title = found
    if inserted:
        call.created_refs.append(
            {"field": None, "kind": "queue", "id": str(item_id), "label": title}
        )
    return QueueAddSuccess(
        already_present=not inserted, media_uri=media.uri, queue_entry_id=item_id, title=title
    )


def revert(db: Session, viewer_id: UUID, ref: dict[str, Any]) -> None:
    """Remove one created target if it is still the one the write made; gone is undone.

    A note or highlight is deleted through the semantic owner, observing its current
    canonical touches under the account head; a deleted or absent one is undone."""

    kind, target = ref["kind"], UUID(ref["id"])
    if kind == "entry":
        _unfile(db, viewer_id, ref)
        return
    if ref["field"] == "annotation":
        assert kind == "highlight"
        authored.lock_account(db, viewer_id)
        row = db.get(Highlight, target)
        if (
            row is None
            or row.user_id != viewer_id
            or not row.authored_visible
            or row.annotation_body_pm_json is None
        ):
            return
        authored.server_command(
            db,
            viewer_id,
            command={"kind": "clear_annotation", "ref": f"highlight:{target}"},
            resource_refs=[f"highlight:{target}"],
            link_ids=[],
        )
        return
    if kind in ("note_block", "highlight", "page"):
        uri = f"{kind}:{target}"
        authored.lock_account(db, viewer_id)
        row = db.get({"note_block": NoteBlock, "highlight": Highlight, "page": Page}[kind], target)
        if row is None or row.user_id != viewer_id or not row.authored_visible:
            return
        (state,) = authored.read_states(db, viewer_id, resource_refs=[uri], link_ids=[]).resources
        authored.server_command(
            db,
            viewer_id,
            command={"kind": "delete_resource", "ref": uri, "observed_touch": state.touch_vv},
            resource_refs=[uri],
            link_ids=[],
        )
        return
    try:
        if kind == "edge":
            delete_edge(db, viewer_id=viewer_id, edge_id=target)
        elif kind == "queue":
            lectern.remove_item_in_txn(db, viewer_id=viewer_id, item_id=target)
    except ApiError as exc:
        if exc.code not in _GONE:
            raise


def _unfile(db: Session, viewer_id: UUID, ref: dict[str, Any]) -> None:
    """Undo requires the exact inserted entry and its unchanged named-library revision."""
    if ref["target_scheme"] != "media":
        raise ApiError(ApiErrorCode.E_RESOURCE_CONFLICT, "Feed actions need scoped review")
    target = library_entries.media_target(UUID(ref["target_id"]))
    library_entries.undo_library_entry_in_current_transaction(
        db,
        viewer_id=viewer_id,
        library_id=UUID(ref["library_id"]),
        target=target,
        entry_id=UUID(ref["id"]),
        order_revision=None if ref["order_revision"] is None else int(ref["order_revision"]),
    )


HANDLERS: dict[str, Callable[..., Any]] = {
    "nexus.library.add": _write(library_add),
    "nexus.note.create": _write(note_create),
    "nexus.page.create": _write(page_create),
    "nexus.card.create": _write(card_create),
    "nexus.highlight.create": _write(highlight_create),
    "nexus.edge.create": _write(edge_create),
    "nexus.queue.add": _write(queue_add),
}
