"""Client-defect ingest.

Logs one bounded browser failure report per request under the request's
``request_id`` (bound by the edge middleware). No persistence, no service layer.
"""

from typing import Annotated

from fastapi import APIRouter, Depends

from nexus.auth.middleware import Viewer, get_viewer
from nexus.logging import get_logger
from nexus.responses import Data
from nexus.schemas.telemetry import ClientDefectAccepted, ClientDefectRequest

router = APIRouter(tags=["telemetry"])

logger = get_logger(__name__)


@router.post("/telemetry/client-defects")
def post_client_defect(
    body: ClientDefectRequest,
    viewer: Annotated[Viewer, Depends(get_viewer)],
) -> Data[ClientDefectAccepted]:
    """Log a client's render failure with the request id it came from, if any."""
    logger.error(
        "rum.client_defect",
        viewer_id=str(viewer.user_id),
        origin_request_id=body.request_id,
        **body.model_dump(mode="json", exclude={"request_id"}),
    )
    return Data(data=ClientDefectAccepted())
