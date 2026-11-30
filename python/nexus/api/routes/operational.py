"""Public operational liveness, readiness, and release-identity endpoints."""

from typing import Literal

from fastapi import APIRouter, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from nexus.release_artifact import RuntimeIdentity
from nexus.responses import Data
from nexus.runtime_health import get_runtime_identity, is_database_ready

router = APIRouter(tags=["operations"])
NO_STORE_HEADERS = {"Cache-Control": "no-store"}


class HealthStatus[S: str](BaseModel):
    status: S


@router.get("/livez")
async def get_liveness(response: Response) -> Data[HealthStatus[Literal["alive"]]]:
    """Prove only that this API process can serve a request."""
    response.headers.update(NO_STORE_HEADERS)
    return Data(data=HealthStatus(status="alive"))


Ready = Data[HealthStatus[Literal["ready"]]]
Unavailable = Data[HealthStatus[Literal["unavailable"]]]


@router.get("/readyz", response_model=Ready, responses={503: {"model": Unavailable}})
async def get_readiness(response: Response) -> Ready | JSONResponse:
    """Prove bounded database reachability and exact schema identity."""
    identity = get_runtime_identity()
    if not await is_database_ready(
        expected_revision=identity.expected_database_revision,
    ):
        return JSONResponse(
            status_code=503,
            content=Unavailable(data=HealthStatus(status="unavailable")).model_dump(),
            headers=NO_STORE_HEADERS,
        )
    response.headers.update(NO_STORE_HEADERS)
    return Ready(data=HealthStatus(status="ready"))


@router.get("/version")
async def get_version(response: Response) -> Data[RuntimeIdentity]:
    """Return only the immutable, image-baked release contract."""
    response.headers.update(NO_STORE_HEADERS)
    return Data(data=get_runtime_identity())
