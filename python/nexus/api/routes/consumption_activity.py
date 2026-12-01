"""Activity capture, session exclusions and personal history. "This device" is the one the bff
names (``X-Nexus-Device``, I13); no body or query names the caller's device."""

from uuid import UUID

from fastapi import APIRouter, Request, Response

from nexus.api.deps import DeviceId
from nexus.auth.middleware import ViewerDep
from nexus.db.session import RepeatableReadDbSession
from nexus.responses import Data
from nexus.schemas.collection_index import CollectionIndex, parse_index_query
from nexus.schemas.consumption_activity import (
    ActivityReceiptsOut,
    ActivityRecordIn,
    ExcludeSessionIn,
    RecordOut,
    SittingOut,
    WorkRecordOut,
)
from nexus.services.consumption import activity, stats

router = APIRouter(tags=["consumption"])


@router.get("/consumption/activity/device")
def get_activity_device(device_id: DeviceId, viewer: ViewerDep) -> Data[str]:
    return Data(data=activity.device_binding(viewer.user_id, device_id))


@router.post("/consumption/activity")
def post_activity(
    body: ActivityRecordIn, device_id: DeviceId, viewer: ViewerDep
) -> Data[ActivityReceiptsOut]:
    return Data(data=ActivityReceiptsOut(receipts=activity.record(viewer.user_id, device_id, body)))


@router.put("/consumption/exclusions/{exclusion_id}", status_code=204)
def exclude_session(exclusion_id: UUID, body: ExcludeSessionIn, viewer: ViewerDep) -> Response:
    activity.exclude(viewer.user_id, exclusion_id, body)
    return Response(status_code=204)


@router.delete("/consumption/exclusions/{exclusion_id}", status_code=204)
def restore_session(exclusion_id: UUID, viewer: ViewerDep) -> Response:
    activity.restore(viewer.user_id, exclusion_id)
    return Response(status_code=204)


@router.get("/consumption/record")
def get_record(db: RepeatableReadDbSession, viewer: ViewerDep) -> Data[RecordOut]:
    return Data(data=stats.read_record(db, viewer.user_id))


@router.get("/consumption/works/{media_id}")
def get_work(media_id: UUID, db: RepeatableReadDbSession, viewer: ViewerDep) -> Data[WorkRecordOut]:
    return Data(data=stats.read_work(db, viewer.user_id, media_id))


@router.get("/consumption/sittings")
def get_sittings(
    db: RepeatableReadDbSession,
    viewer: ViewerDep,
    request: Request,
) -> Data[CollectionIndex[SittingOut]]:
    parse_index_query(request.query_params.multi_items(), domain_keys=set())
    return Data(data=stats.sitting_index(db, viewer.user_id))
