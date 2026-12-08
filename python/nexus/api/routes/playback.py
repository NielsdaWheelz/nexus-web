"""Player routes: the fresh descriptor and listening writes. Transport only; the consumption
service owns fences. This router owns static ``/media/{id}/<literal>`` paths, so it registers
before the ``media`` router.
"""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, Response

from nexus.api.deps import DeviceId
from nexus.auth.middleware import ViewerDep
from nexus.db.session import (
    RepeatableReadDbSession,
    get_control_session_factory,
    get_repeatable_read_db,
)
from nexus.errors import ApiErrorCode, ConflictError
from nexus.responses import Data
from nexus.schemas import playback_sessions as queue_wire
from nexus.schemas.consumption import (
    EpisodeConsumptionObservation,
    ListeningIn,
    PlayerActivationOut,
)
from nexus.services import playback_sessions, playback_snapshot
from nexus.services.consumption import state
from nexus.services.consumption.activity import device_binding

router = APIRouter(tags=["media"])


@router.get("/media/{media_id}/player")
def get_player(
    media_id: UUID,
    viewer: ViewerDep,
    response: Response,
) -> Data[PlayerActivationOut]:
    response.headers["Cache-Control"] = "private, no-store"
    with get_control_session_factory()() as db:
        return Data(data=state.get_player(get_repeatable_read_db(db), viewer.user_id, media_id))


@router.put("/media/{media_id}/listening-state")
def put_listening_state(
    media_id: UUID,
    body: ListeningIn,
    viewer: ViewerDep,
    device_id: DeviceId,
    binding: Annotated[str | None, Query(pattern=r"^[a-f0-9]{64}$")] = None,
) -> Data[EpisodeConsumptionObservation]:
    if binding is not None and binding != device_binding(viewer.user_id, device_id):
        raise ConflictError(ApiErrorCode.E_RESOURCE_CONFLICT, "Playback device changed")
    return Data(data=state.record_listening(viewer.user_id, media_id, body))


@router.post("/playback/snapshot")
def capture_playback_snapshot(
    body: queue_wire.PlaybackSnapshotRequest,
    viewer: ViewerDep,
    db: RepeatableReadDbSession,
) -> Data[queue_wire.PlaybackSnapshotOut]:
    return Data(data=playback_snapshot.capture(db, viewer.user_id, body))


@router.get("/me/playback-session")
def get_playback_session(
    binding: Annotated[str, Query(pattern=r"^[a-f0-9]{64}$")],
    device_id: DeviceId,
    viewer: ViewerDep,
    db: RepeatableReadDbSession,
    response: Response,
) -> Data[queue_wire.BrowserSessionOut | None]:
    if binding != device_binding(viewer.user_id, device_id):
        raise ConflictError(ApiErrorCode.E_RESOURCE_CONFLICT, "Playback device changed")
    response.headers["Cache-Control"] = "no-store"
    return Data(data=playback_sessions.get_session(db, viewer.user_id, device_id))


@router.put("/me/playback-session")
def put_playback_session(
    body: queue_wire.PutPlaybackSessionRequest,
    binding: Annotated[str, Query(pattern=r"^[a-f0-9]{64}$")],
    device_id: DeviceId,
    viewer: ViewerDep,
    response: Response,
) -> Data[queue_wire.BrowserSessionOut]:
    if binding != device_binding(viewer.user_id, device_id):
        raise ConflictError(ApiErrorCode.E_RESOURCE_CONFLICT, "Playback device changed")
    response.headers["Cache-Control"] = "no-store"
    return Data(data=playback_sessions.put_session(viewer.user_id, device_id, body))
