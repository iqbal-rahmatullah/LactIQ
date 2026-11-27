"""Master pabrik: impor file final mitra (#10), editor Mesin & pipa (#59), Aturan & batas (#60)."""

import csv
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from pydantic import ValidationError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.errors import ImportFailed, Invalid
from app.models.master import AppSetting, Asset, AssetConnection, FinishedSku
from app.schemas.master import AssetBody, ConnectionBody, MasterReport, PlantConfig, SettingsBody
from app.schemas.truck import RowError
from app.services.weekly import milk_fraction

# Di master final SEP-01/02 tertulis "1-Sep"/"2-Sep" (terformat tanggal oleh Excel);
# log 02 memakai SEP-xx.
ALIASES = {"1-Sep": "SEP-01", "2-Sep": "SEP-02"}
BOUNDARY = {
    "Farm Supply Boundary",
    "Road Tanker Delivery Boundary",
    "Finished Goods Batch Boundary",
}
_TANK = ("capacity_l", "holding_time_limit_hours", "cip_duration_minutes")
_TANKS = (
    "Raw Milk Tank",
    "SFP Storage Tank",
    "Cream Tank",
    "Premix Tank",
    "Mixing Tank",
    "Aseptic Tank",
)
REQUIRED: dict[str, tuple[str, ...]] = {
    "Unloading Bay": ("input_flow_lph", "cip_duration_minutes"),
    "Degassing": ("process_speed_lph", "cip_duration_minutes"),
    "Thermizer": ("process_speed_lph", "cip_duration_minutes"),
    "Separation / Standardization": ("process_speed_lph", "cip_duration_minutes"),
    "Sterilizer": ("process_speed_lph", "cip_duration_minutes"),
    "Filling Line": ("speed_packph", "cip_duration_minutes"),
    "Logical Routing Header": ("input_flow_lph",),
    **dict.fromkeys(_TANKS, _TANK),
}
LABEL = {
    "capacity_l": "kapasitas",
    "input_flow_lph": "aliran masuk",
    "process_speed_lph": "kecepatan proses",
    "holding_time_limit_hours": "batas simpan",
    "cip_duration_minutes": "lama CIP",
    "speed_packph": "kecepatan isi",
}
NUMERIC = (
    "capacity_l",
    "input_flow_lph",
    "output_flow_lph",
    "process_speed_lph",
    "holding_time_limit_hours",
    "cip_duration_minutes",
    "speed_packph",
)
CHANGEOVER = {
    "VARIANT": "changeover_variant_min",
    "SIZE": "changeover_size_min",
    "PAPER": "changeover_paper_min",
}
CIP_RULES = {"CIP_FLAVOUR", "CIP_CH_ST", "CIP_END_PRODUCTION", "CIP_EMPTY", "CIP_DEDUP"}
LAYOUT_KEY = "plant_layout"


@dataclass
class Master:
    assets: list[AssetBody] = field(default_factory=list)
    connections: list[ConnectionBody] = field(default_factory=list)
    skus: list[dict[str, Any]] = field(default_factory=list)
    changeover: dict[str, int] = field(default_factory=dict)
    notes: list[str] = field(default_factory=list)


class _Reader:
    """Kumpulkan semua kesalahan dulu; impor ditolak utuh kalau ada satu saja."""

    def __init__(self, data_dir: Path) -> None:
        self.dir, self.errors = data_dir, list[RowError]()

    def rows(self, name: str) -> list[tuple[int, dict[str, str]]]:
        path = self.dir / name
        if not path.is_file():
            self.fail(0, name, "file tidak ada")
            return []
        with path.open(encoding="utf-8-sig", newline="") as f:
            data = [
                {k.strip(): (v or "").strip() for k, v in r.items() if k} for r in csv.DictReader(f)
            ]
        return list(enumerate(data, start=2))

    def fail(self, row: int, where: str, why: str) -> None:
        self.errors.append(RowError(baris=row, kolom=where, alasan=why))

    def num(self, raw: str, row: int, where: str) -> float | None:
        if raw in ("", "N/A"):
            return None
        if raw.upper() == "X":
            self.fail(row, where, 'masih "X" (belum diisi)')
            return None
        try:
            return float(raw)
        except ValueError:
            self.fail(row, where, f'"{raw}" bukan angka')
            return None


def _split(raw: str) -> list[str]:
    return [x.strip() for x in raw.split(";") if x.strip()]


def _int(v: float | None) -> int | None:
    return None if v is None else round(v)


def read_master(data_dir: Path) -> Master:
    """Baca dan validasi semua file master final.

    Satu isian salah → ImportFailed berisi semua baris salah (tidak ada yang disimpan).
    """
    rd, m = _Reader(data_dir), Master()
    f = "asset_configuration.csv"
    assets: dict[str, AssetBody] = {}
    for i, r in rd.rows(f):
        raw_id = r.get("asset_id", "")
        aid = ALIASES.get(raw_id, raw_id)
        kind = r.get("asset_type", "")
        if not aid:
            rd.fail(i, f"{f} › asset_id", "kosong")
            continue
        if aid in assets:
            rd.fail(i, f"{f} › asset_id", f"{aid} muncul dua kali")
        if kind not in REQUIRED and kind not in BOUNDARY:
            rd.fail(i, f"{f} › asset_type", f'{aid}: jenis "{kind}" tidak dikenal')
        if aid != raw_id:
            m.notes.append(f"{raw_id} dibaca sebagai {aid} (nama di log pabrik)")
        vals = {c: rd.num(r.get(c, ""), i, f"{f} › {c}") for c in NUMERIC}
        for c in REQUIRED.get(kind, ()):
            if vals[c] is None and r.get(c, "").upper() != "X":
                rd.fail(i, f"{f} › {c}", f"{aid}: {LABEL.get(c, c)} wajib diisi untuk {kind}")
        try:
            assets[aid] = AssetBody(
                asset_id=aid,
                asset_type=kind,
                asset_name=r.get("asset_name") or kind,
                compatible_product_family=_split(r.get("compatible_product_family", "")),
                capacity_l=vals["capacity_l"],
                input_flow_lph=vals["input_flow_lph"],
                output_flow_lph=vals["output_flow_lph"],
                process_speed_lph=vals["process_speed_lph"],
                holding_time_limit_hours=vals["holding_time_limit_hours"],
                cip_duration_minutes=_int(vals["cip_duration_minutes"]),
                speed_packph=_int(vals["speed_packph"]),
            )
        except ValidationError as e:
            rd.fail(i, f, f"{aid}: {e.errors()[0]['msg']}")

    f = "line_dedication.csv"
    for i, r in rd.rows(f):
        line = assets.get(r.get("line_id", ""))
        if line is None or line.asset_type != "Filling Line":
            rd.fail(
                i,
                f"{f} › line_id",
                f'"{r.get("line_id")}" bukan filling line di asset_configuration',
            )
            continue
        at = r.get("source_aseptic_tank_id", "")
        if assets.get(at) is None or assets[at].asset_type != "Aseptic Tank":
            rd.fail(
                i,
                f"{f} › source_aseptic_tank_id",
                f'{line.asset_id}: aseptic tank "{at}" tidak ada',
            )
        speed = rd.num(r.get("speed_packph", ""), i, f"{f} › speed_packph")
        if (
            speed is not None
            and line.speed_packph is not None
            and round(speed) != line.speed_packph
        ):
            rd.fail(
                i,
                f"{f} › speed_packph",
                f"{line.asset_id}: {speed:.0f} beda dengan asset_configuration"
                f" ({line.speed_packph})",
            )
        line.allowed_sku_ids = _split(r.get("allowed_sku_ids", ""))
        line.pack_size_codes = _split(r.get("pack_size_codes", ""))
        line.source_aseptic_tank_id = at or None
    missing = [
        a.asset_id
        for a in assets.values()
        if a.asset_type == "Filling Line" and a.source_aseptic_tank_id is None
    ]
    if missing:
        rd.fail(0, f, "filling line tanpa baris dedikasi: " + ", ".join(missing))
    m.assets = list(assets.values())

    f = "asset_connections.csv"
    seen: set[str] = set()
    for i, r in rd.rows(f):
        cid = r.get("connection_id", "")
        ends = [
            ALIASES.get(r.get(c, ""), r.get(c, ""))
            for c in ("source_asset_id", "destination_asset_id")
        ]
        if not cid or cid in seen:
            rd.fail(i, f"{f} › connection_id", f'"{cid}" kosong atau dobel')
        seen.add(cid)
        for col, aid in zip(("source_asset_id", "destination_asset_id"), ends, strict=True):
            if aid not in assets:
                rd.fail(i, f"{f} › {col}", f'{cid}: aset "{aid}" tidak ada di asset_configuration')
        if not r.get("flow_type"):
            rd.fail(i, f"{f} › flow_type", f"{cid}: kosong")
        flow = rd.num(r.get("max_flow_lph", ""), i, f"{f} › max_flow_lph")
        m.connections.append(
            ConnectionBody(
                connection_id=cid,
                source_asset_id=ends[0],
                destination_asset_id=ends[1],
                max_flow_lph=flow,
                flow_type=r.get("flow_type", ""),
            )
        )

    f = "changeover_rules.csv"
    for i, r in rd.rows(f):
        key = CHANGEOVER.get(r.get("rule_id", ""))
        minutes = rd.num(r.get("duration_minutes", ""), i, f"{f} › duration_minutes")
        if key and minutes is not None:
            m.changeover[key] = round(minutes)
    for rule, key in CHANGEOVER.items():
        if key not in m.changeover:
            rd.fail(0, f, f"aturan {rule} tidak ada")

    f = "cip_rules.csv"
    rules = {r.get("rule_id", "") for _, r in rd.rows(f)}
    if lost := CIP_RULES - rules:
        rd.fail(0, f, "pemicu CIP hilang: " + ", ".join(sorted(lost)))

    products = {r["sku_id"]: r for _, r in rd.rows("product_catalog.csv") if r.get("sku_id")}
    sizes: dict[str, int] = {}
    for i, r in rd.rows("pack_size_codes.csv"):
        ml = rd.num(r.get("exact_size_ml", ""), i, "pack_size_codes.csv › exact_size_ml")
        if ml is not None:
            sizes[r.get("pack_size_code", "")] = round(ml)
    lines: dict[str, list[str]] = {}
    for _, r in rd.rows("line_finished_sku_compatibility.csv"):
        if r.get("eligible", "").upper() == "Y":
            lines.setdefault(r.get("finished_sku_id", ""), []).append(r.get("line_id", ""))
    f = "finished_sku_catalog.csv"
    for i, r in rd.rows(f):
        sku, liquid, size = (
            r.get("finished_sku_id", ""),
            r.get("liquid_sku_id", ""),
            r.get("pack_size_code", ""),
        )
        product = products.get(liquid)
        if product is None:
            rd.fail(i, f"{f} › liquid_sku_id", f'{sku}: "{liquid}" tidak ada di product_catalog')
            continue
        if size not in sizes:
            rd.fail(
                i, f"{f} › pack_size_code", f'{sku}: ukuran "{size}" tidak ada di pack_size_codes'
            )
            continue
        if not lines.get(sku):
            m.notes.append(f"{sku} tidak punya filling line yang cocok")
        m.skus.append(
            {
                "finished_sku_id": sku,
                "liquid_sku_id": liquid,
                "product_name": product.get("product_name", liquid),
                "product_family": product.get("product_family", ""),
                "flavour": product.get("flavour", ""),
                "pack_size_code": size,
                "pack_ml": sizes[size],
                "market_variant": r.get("market_variant", ""),
                "fresh_milk_fraction": milk_fraction(sku),
                "lines": sorted(set(lines.get(sku, []))),
            }
        )
    if rd.errors:
        raise ImportFailed(f"Master tidak bisa diimpor: {len(rd.errors)} isian salah", rd.errors)
    return m


def import_master(session: Session, m: Master) -> MasterReport:
    """Ganti seluruh master (idempoten). Aturan ganti produk ikut diperbarui; aturan lain tetap."""
    session.execute(delete(AssetConnection))
    session.execute(delete(Asset))
    session.execute(delete(FinishedSku))
    session.add_all(Asset(**a.model_dump()) for a in m.assets)
    session.flush()
    session.add_all(AssetConnection(**c.model_dump()) for c in m.connections)
    session.add_all(FinishedSku(**s) for s in m.skus)
    stored = {**get_settings(session).model_dump(), **m.changeover}
    save_settings(session, SettingsBody.model_validate(stored))
    return MasterReport(
        aset=len(m.assets), pipa=len(m.connections), sku=len(m.skus), catatan=m.notes
    )


def plant_config(session: Session) -> PlantConfig:
    assets = session.scalars(select(Asset).order_by(Asset.asset_id)).all()
    pipes = session.scalars(select(AssetConnection).order_by(AssetConnection.connection_id)).all()
    layout = session.get(AppSetting, LAYOUT_KEY)
    return PlantConfig(
        assets=[AssetBody.model_validate(a) for a in assets],
        connections=[ConnectionBody.model_validate(c) for c in pipes],
        layout=layout.value if layout else None,
    )


def _plant_errors(body: PlantConfig) -> list[str]:
    errors: list[str] = []
    ids = [a.asset_id for a in body.assets]
    if dup := sorted({x for x in ids if ids.count(x) > 1}):
        errors.append("ID dobel: " + ", ".join(dup))
    by_id = {a.asset_id: a for a in body.assets}
    for a in body.assets:
        for col in REQUIRED.get(a.asset_type, ()):
            if getattr(a, col) is None:
                errors.append(f"{a.asset_id}: {LABEL.get(col, col)} belum diisi")
        if a.asset_type == "Filling Line" and (a.source_aseptic_tank_id not in by_id):
            errors.append(f"{a.asset_id}: aseptic tank sumber belum dipilih")
    linked: set[str] = set()
    for c in body.connections:
        for end in (c.source_asset_id, c.destination_asset_id):
            if end not in by_id:
                errors.append(
                    f"Pipa {c.source_asset_id} → {c.destination_asset_id}: {end} tidak ada"
                )
            linked.add(end)
    loose = [
        a.asset_id for a in body.assets if a.asset_type not in BOUNDARY and a.asset_id not in linked
    ]
    if loose:
        errors.append("Belum tersambung pipa: " + ", ".join(loose))
    return errors


def save_plant_config(session: Session, body: PlantConfig) -> PlantConfig:
    """Simpan editor. Rute putus atau parameter wajib kosong → ditolak, tidak ada yang tersimpan."""
    if errors := _plant_errors(body):
        more = f" (+{len(errors) - 6} lagi)" if len(errors) > 6 else ""
        raise Invalid("; ".join(errors[:6]) + more)
    numbers = [
        int(x)
        for c in body.connections
        if c.connection_id and (x := re.sub(r"\D", "", c.connection_id))
    ]
    next_no = max(numbers, default=0) + 1
    session.execute(delete(AssetConnection))
    session.execute(delete(Asset))
    session.add_all(Asset(**a.model_dump()) for a in body.assets)
    session.flush()
    for c in body.connections:
        if not c.connection_id:
            c.connection_id, next_no = f"GCON-{next_no:03d}", next_no + 1
        session.add(AssetConnection(**c.model_dump()))
    if body.layout is not None:
        session.merge(AppSetting(key=LAYOUT_KEY, value=body.layout))
    session.flush()
    return plant_config(session)


def get_settings(session: Session) -> SettingsBody:
    keys = set(SettingsBody.model_fields)
    stored = {
        s.key: s.value for s in session.scalars(select(AppSetting).where(AppSetting.key.in_(keys)))
    }
    return SettingsBody.model_validate(stored)


def save_settings(session: Session, body: SettingsBody) -> SettingsBody:
    for key, value in body.model_dump().items():
        session.merge(AppSetting(key=key, value=value))
    session.flush()
    return body
