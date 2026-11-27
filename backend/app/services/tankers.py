"""Master truk tangki: dari riwayat `03` (seed) + dikelola PPIC di Pengaturan › Truk."""

import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, NotFound
from app.models.tanker import Tanker
from app.schemas.tanker import TankerIn, TankerOut, TankerPatch


def tankers_from_history(history: pd.DataFrame) -> list[TankerIn]:
    """Satu baris per tanker (farm + plat), urut ID. Berat tidak ikut."""
    rows = history.drop_duplicates("tanker_id").sort_values("tanker_id")
    return [
        TankerIn(tanker_id=r.tanker_id, farm_id=r.farm_id, plate_no=r.plate_no)
        for r in rows.itertuples()
    ]


def list_tankers(session: Session, farm: str | None) -> list[TankerOut]:
    q = select(Tanker).order_by(Tanker.farm_id, Tanker.tanker_id)
    if farm:
        q = q.where(Tanker.farm_id == farm)
    return [TankerOut.model_validate(t) for t in session.scalars(q)]


def add_tanker(session: Session, body: TankerIn) -> TankerOut:
    if session.get(Tanker, body.tanker_id) is not None:
        raise Conflict(f"Tanker {body.tanker_id} sudah ada")
    t = Tanker(**body.model_dump())
    session.add(t)
    session.flush()
    return TankerOut.model_validate(t)


def update_tanker(session: Session, tanker_id: str, body: TankerPatch) -> TankerOut:
    t = session.get(Tanker, tanker_id)
    if t is None:
        raise NotFound(f"Tanker {tanker_id} tidak ada")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(t, k, v)
    session.flush()
    return TankerOut.model_validate(t)
