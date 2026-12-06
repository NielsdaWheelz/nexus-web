"""Library filing, intake and immutable receipt wire for the Jarvis integration."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import UUID4, Field, JsonValue, StrictBool

from nexus.schemas.closed import Closed
from nexus.schemas.collection_order import OrderRevision
from nexus.schemas.extension_capture import Sha256Hex
from nexus.schemas.imports import Classification, ImportObligations
from nexus.schemas.library import LibraryPlacementsOut, PlaceItemRequest

Operation = Literal["place", "undo_filing", "import_url", "import_file", "cite"]


class CommandIntent(Closed):
    operation: Operation
    # The ledger fingerprints the supplied JSON before applying a closed operation schema.
    arguments: dict[str, JsonValue]


class LibraryCommand(CommandIntent):
    command_id: UUID4


class Abort(CommandIntent):
    reason: Literal["source_unavailable", "attachment_unavailable", "attachment_changed"]


class Place(PlaceItemRequest):
    media_ref: str
    library_id: UUID
    included: StrictBool


class Undo(Closed):
    original_command_id: UUID


class Acquisition(Closed):
    library_id: UUID | None = None
    expected_removal_revision: OrderRevision


class ImportUrl(Acquisition):
    url: str


class ImportFile(Acquisition):
    attachment_id: UUID
    filename: str
    content_type: str
    size_bytes: Annotated[int, Field(gt=0, strict=True)]
    sha256: Sha256Hex


class Cite(Closed):
    media_ref: Annotated[str, Field(max_length=128)]
    exact: Annotated[str, Field(min_length=1, max_length=20_000)]
    prefix: Annotated[str | None, Field(max_length=875)] = None
    suffix: Annotated[str | None, Field(max_length=875)] = None


class Cited(Closed):
    passage_ref: str
    exact: str


class Confirm(Closed):
    generation: Annotated[int, Field(ge=1, strict=True)]


class FilingContextRequest(Closed):
    media_ref: str | None = None
    original_command_id: UUID | None = None


class Destination(Closed):
    library_id: UUID
    name: str
    audience: Literal["only_you", "shared"]
    order_revision: OrderRevision
    included: bool | None
    blocked: Literal["SystemManaged", "FeedSubscription", "RequiresAdmin"] | None
    can_manage: bool


class FilingContext(Closed):
    personal_library_id: UUID
    removal_revision: OrderRevision
    destinations: list[Destination]
    undo_eligible: bool | None


class Filing(Closed):
    result: Literal["inserted", "already_present", "removed", "already_absent"]
    media_ref: str
    library_id: UUID
    library_name: str
    undoable_at_commit: bool


class Undone(Closed):
    result: Literal["undone"] = "undone"
    original_command_id: UUID
    media_ref: str
    library_id: UUID
    library_name: str


class Imported(Closed):
    result: Literal["accepted"] = "accepted"
    media_ref: str
    import_ref: str
    source_attempt_id: UUID
    library_id: UUID | None


class Prepared(ImportFile):
    session_id: UUID
    generation: int


class Refusal(Closed):
    status: int
    code: str
    message: str


class SignedPut(Closed):
    url: str
    headers: dict[str, str]
    generation: int
    expires_at: datetime


class Receipt(Closed):
    command_id: UUID
    request_digest: Sha256Hex
    operation: Operation
    state: Literal["prepared", "committed", "refused"]
    outcome: Prepared | Imported | Filing | Undone | Cited | Refusal


class CommandResult(Receipt):
    # Only a direct submission may produce an ephemeral transfer capability.
    upload: SignedPut | None = None


class ImportStatus(Closed):
    import_ref: str
    media_ref: str | None
    placements: LibraryPlacementsOut | None
    can_read: bool
    text_search_ready: bool
    classification: Classification
    obligations: ImportObligations
    current_issue: str | None
