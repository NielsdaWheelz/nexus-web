"""Private identity handoff after the normal edge and authentication checks."""

from uuid import UUID

from fastapi import APIRouter
from pydantic import BaseModel

from nexus.auth.middleware import ViewerDep
from nexus.responses import Data

router = APIRouter(prefix="/auth/internal", include_in_schema=False)


class ViewerOut(BaseModel):
    user_id: UUID


@router.get("/viewer")
async def viewer_identity(viewer: ViewerDep) -> Data[ViewerOut]:
    return Data(data=ViewerOut(user_id=viewer.user_id))
