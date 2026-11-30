"""GET /atlas: the viewer's sky in the one frame (one read, one picture: not paginated)."""

from fastapi import APIRouter

from nexus.auth.middleware import ViewerDep
from nexus.db.session import DbSession
from nexus.responses import Data
from nexus.schemas.atlas import AtlasOut
from nexus.services import atlas, libraries

router = APIRouter(prefix="/atlas", tags=["atlas"])


@router.get("")
def read_atlas(viewer: ViewerDep, db: DbSession) -> Data[AtlasOut]:
    return Data(
        data=atlas.read_atlas(
            db,
            viewer_id=viewer.user_id,
            default_library_id=libraries.default_library_id(db, viewer.user_id),
        )
    )
