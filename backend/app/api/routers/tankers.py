from fastapi import APIRouter

from app.db.session import SessionDep
from app.schemas.tanker import TankerIn, TankerOut, TankerPatch
from app.services.tankers import add_tanker, list_tankers, update_tanker

router = APIRouter(tags=["pengaturan"])


@router.get("/tankers")
def get_tankers(session: SessionDep, farm: str | None = None) -> list[TankerOut]:
    """Master truk tangki (tanker, farm, plat), bisa disaring per farm."""
    return list_tankers(session, farm)


@router.post("/tankers")
def post_tanker(body: TankerIn, session: SessionDep) -> TankerOut:
    return add_tanker(session, body)


@router.patch("/tankers/{tanker_id}")
def patch_tanker(tanker_id: str, body: TankerPatch, session: SessionDep) -> TankerOut:
    return update_tanker(session, tanker_id, body)
