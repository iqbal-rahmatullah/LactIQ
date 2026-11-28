"""Jadwal produksi (case 1–3): susun dari target mingguan + jam susu siap (ML), simpan, usulan.

- Case 1 `generate`: 7 hari (blok 1 + blok 2). Setelah blok 1 dikunci, generate ulang hanya blok 2.
- Case 2 & 3 `propose`: susun ulang sisa blok berjalan → usulan; jadwal berlaku tetap sampai
  usulan disetujui (`approve`). `impact` = cek cepat tanpa solver setelah tombol truk.
- Downtime `report_downtime` / `finish_downtime`: mesin/pipa berhenti → aset diblokir → usulan
  (potongan yang sedang jalan dijeda; yang belum mulai pindah filler/jalur atau mundur).
"""

from collections import defaultdict
from dataclasses import dataclass, replace
from datetime import UTC, datetime, time, timedelta
from typing import Any

import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import Conflict, Invalid, NotFound
from app.ml.predictor import Predictor
from app.models.master import Asset
from app.models.schedule import AssetDowntime, ScheduleCampaign, ScheduleItem, ScheduleRun
from app.schemas.schedule import (
    CampaignOut,
    ChangeKind,
    ChangeOut,
    DowntimeDoneIn,
    DowntimeIn,
    DowntimeOut,
    DowntimeReasonOut,
    DowntimeReasonsOut,
    DowntimeResult,
    ImpactItem,
    ItemOut,
    MilkImpactOut,
    OrderOut,
    ProposalIn,
    ProposalOut,
    ScheduleOut,
)
from app.services import weekly
from app.services.timeutil import wib_to_utc
from app.services.trucks import list_trips
from app.solver.data import Block, Campaign, Chunk, Params, Placed, Supply
from app.solver.impact import milk_impact
from app.solver.master import (
    DOWNTIME_DEFAULT_MIN,
    DOWNTIME_HISTORY,
    FILLER_LINE,
    LINES,
    asset_type,
    block_resource,
    eligible_fillers,
    parse_sku,
)
from app.solver.metrics import kpis, milk_low_from
from app.solver.plan import keep_old, level_after, plan_block2, plan_week, replan
from app.solver.split import floor_demands
from app.solver.tanks import assign_tanks
from app.solver.timing import filler_min
from app.solver.validate import RAW_HOLD_MIN, physical_checks

REASON_LABEL = {
    "susu_kurang": "susu kurang",
    "susu_telat": "susu siap lebih lambat dari rencana",
    "susu_lebih_awal": "susu siap lebih awal dari rencana",
    "mesin_berhenti": "mesin/pipa berhenti",
    "mesin_jalan_lagi": "mesin/pipa jalan lagi",
    "manual": "permintaan PPIC",
}


def solver_params() -> Params:
    """Parameter solver. Sementara dari master hard-code; nanti dari parameter dinamis."""
    s = get_settings()
    sec = s.solver_max_seconds
    return Params(stage_seconds=sec, fix_seconds=min(15.0, sec), workers=s.solver_workers)


@dataclass
class _Inputs:
    origin: datetime
    targets: dict[str, int]
    carried: dict[str, int]
    supply: list[Supply]
    stock: float


def _minutes(dt: datetime, origin: datetime) -> int:
    return int((dt - origin).total_seconds() // 60)


def _at(minute: int, origin: datetime) -> datetime:
    return origin + timedelta(minutes=minute)


def _inputs(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    now: datetime | None,
) -> _Inputs:
    rows = weekly.week_rows(session, week)
    start = rows[0].week_start_sunday
    origin = wib_to_utc(datetime.combine(start, time(6)))
    week_min = solver_params().week_min
    trips = list_trips(
        session, predictor, history, start - timedelta(days=1), start + timedelta(days=7), now
    )
    supply = []
    for t in trips:
        if t.status in ("ditolak", "tidak_datang") or t.susu_siap.jam is None:
            continue
        at = _minutes(t.susu_siap.jam, origin)
        if 0 <= at < week_min:
            liters = t.received_volume_l if t.received_volume_l is not None else t.planned_volume_l
            supply.append(Supply(at, float(liters), t.delivery_id))
    stock = weekly.milk_check(session, predictor, history, week, now).sisa_minggu_lalu_l
    return _Inputs(
        origin=origin,
        targets={t.sku_id: weekly.final_packs(t) for t in rows},
        carried={t.sku_id: t.carried_packs for t in rows},
        supply=sorted(supply, key=lambda s: s.at_min),
        stock=stock,
    )


def _active(session: Session, week: int) -> ScheduleRun | None:
    return session.scalars(
        select(ScheduleRun)
        .where(ScheduleRun.week == week, ScheduleRun.status == "aktif")
        .order_by(ScheduleRun.id.desc())
    ).first()


def _active_or_404(session: Session, week: int) -> ScheduleRun:
    run = _active(session, week)
    if run is None:
        raise NotFound(f"Jadwal minggu {week} belum dibuat")
    return run


def _placed(
    session: Session, run: ScheduleRun
) -> tuple[list[Placed], list[Campaign], dict[str, int]]:
    origin = run.week_start
    items = session.scalars(select(ScheduleItem).where(ScheduleItem.run_id == run.id)).all()
    placed, block_of = [], {}
    for it in items:
        liquid, flavor, size, market = parse_sku(it.sku_id)
        chunk = Chunk(
            key=it.chunk_key,
            sku_id=it.sku_id,
            liquid=liquid,
            flavor=flavor,
            size_ml=size,
            market=market,
            line=it.line_id,
            fillers=tuple(f for f in eligible_fillers(it.sku_id) if FILLER_LINE[f] == it.line_id),
            packs=it.packs,
            liters=it.liters,
            milk_l=it.milk_l,
            kind="maju" if it.kind == "maju" else "wajib",
            order=it.seq,
        )
        placed.append(
            Placed(
                chunk,
                it.filler_id,
                _minutes(it.start, origin),
                _minutes(it.end, origin),
                _minutes(it.thermizer_start, origin),
                _minutes(it.thermizer_end, origin),
                None if it.blend_start is None else _minutes(it.blend_start, origin),
                None if it.blend_end is None else _minutes(it.blend_end, origin),
                it.campaign_no,
            )
        )
        block_of[it.chunk_key] = it.block
    camps = session.scalars(select(ScheduleCampaign).where(ScheduleCampaign.run_id == run.id)).all()
    campaigns = [
        Campaign(
            c.campaign_no,
            c.line_id,
            c.liquid_sku_id,
            _minutes(c.start, origin),
            _minutes(c.end, origin),
            _minutes(c.cip_end, origin),
        )
        for c in camps
    ]
    return placed, campaigns, block_of


def _save(
    session: Session,
    *,
    week: int,
    origin: datetime,
    kind: str,
    status: str,
    reason: str,
    items: list[Placed],
    campaigns: list[Campaign],
    block_of: dict[str, int],
    summary: dict[str, Any],
    supply: list[Supply],
    locked: int,
    parent_id: int | None,
    blocks: list[Block] | None = None,
    pinned: dict[str, str] | None = None,
) -> ScheduleRun:
    run = ScheduleRun(
        week=week,
        week_start=origin,
        kind=kind,
        status=status,
        reason=reason,
        created_at=datetime.now(UTC),
        locked_block=locked,
        parent_id=parent_id,
        summary=summary,
        supply=[{"at_min": s.at_min, "liters": s.liters, "ref": s.ref} for s in supply],
    )
    session.add(run)
    session.flush()
    down = [(b.resource, b.start, b.end) for b in blocks or [] if b.resource.startswith("SFP-")]
    tanks = assign_tanks(items, down, pinned)
    camp_block: dict[int, int] = {}
    for i in items:
        line = LINES[i.chunk.line]
        blk = block_of.get(i.chunk.key, 1)
        camp_block[i.campaign] = min(camp_block.get(i.campaign, blk), blk)
        session.add(
            ScheduleItem(
                run_id=run.id,
                chunk_key=i.chunk.key,
                seq=i.chunk.order,
                kind=i.chunk.kind,
                block=blk,
                sku_id=i.chunk.sku_id,
                liquid_sku_id=i.chunk.liquid,
                line_id=line.id,
                sterilizer_id=line.sterilizer,
                aseptic_tank_id=line.aseptic_tank,
                filler_id=i.filler,
                sfp_tank_id=tanks[i.chunk.key],
                campaign_no=i.campaign,
                packs=i.chunk.packs,
                liters=i.chunk.liters,
                milk_l=i.chunk.milk_l,
                start=_at(i.start, origin),
                end=_at(i.end, origin),
                thermizer_start=_at(i.th_start, origin),
                thermizer_end=_at(i.th_end, origin),
                blend_start=None if i.blend_start is None else _at(i.blend_start, origin),
                blend_end=None if i.blend_end is None else _at(i.blend_end, origin),
            )
        )
    for c in campaigns:
        line = LINES[c.line]
        session.add(
            ScheduleCampaign(
                run_id=run.id,
                campaign_no=c.id,
                block=camp_block.get(c.id, 1 if c.start < solver_params().block1_min else 2),
                line_id=c.line,
                sterilizer_id=line.sterilizer,
                aseptic_tank_id=line.aseptic_tank,
                liquid_sku_id=c.liquid,
                start=_at(c.start, origin),
                end=_at(c.end, origin),
                cip_end=_at(c.cip_end, origin),
            )
        )
    session.flush()
    return run


def _orders(items: list[ScheduleItem]) -> list[OrderOut]:
    """Potongan berurutan (SKU & kampanye sama) di satu filler digabung jadi satu order."""
    groups: list[list[ScheduleItem]] = []
    by_filler: dict[str, list[ScheduleItem]] = defaultdict(list)
    for it in items:
        by_filler[it.filler_id].append(it)
    for its in by_filler.values():
        its.sort(key=lambda i: i.start)
        for it in its:
            last = groups[-1][-1] if groups else None
            if (
                last is not None
                and last.filler_id == it.filler_id
                and last.sku_id == it.sku_id
                and last.campaign_no == it.campaign_no
            ):
                groups[-1].append(it)
            else:
                groups.append([it])
    out = [
        OrderOut(
            filler=g[0].filler_id,
            sku_id=g[0].sku_id,
            pack=sum(i.packs for i in g),
            mulai=g[0].start,
            selesai=g[-1].end,
            blok=g[0].block,
            kampanye=g[0].campaign_no,
            potongan=len(g),
            dimajukan=any(i.kind == "maju" for i in g),
        )
        for g in groups
    ]
    return sorted(out, key=lambda o: (o.mulai, o.filler))


def schedule_out(session: Session, run: ScheduleRun) -> ScheduleOut:
    items = list(session.scalars(select(ScheduleItem).where(ScheduleItem.run_id == run.id)))
    items.sort(key=lambda i: (i.start, i.filler_id))
    camps = session.scalars(
        select(ScheduleCampaign)
        .where(ScheduleCampaign.run_id == run.id)
        .order_by(ScheduleCampaign.start)
    ).all()
    pending = session.scalars(
        select(ScheduleRun.id).where(ScheduleRun.week == run.week, ScheduleRun.status == "usulan")
    ).all()
    return ScheduleOut(
        run_id=run.id,
        minggu=run.week,
        status=run.status,
        jenis=run.kind,
        alasan=run.reason,
        dibuat=run.created_at,
        mulai_minggu=run.week_start,
        blok_dikunci=run.locked_block,
        ringkasan=run.summary,
        order=_orders(items),
        kampanye=[
            CampaignOut(
                no=c.campaign_no,
                blok=c.block,
                jalur=c.line_id,
                sterilizer=c.sterilizer_id,
                aseptic_tank=c.aseptic_tank_id,
                produk_cair=c.liquid_sku_id,
                mulai=c.start,
                selesai=c.end,
                cip_selesai=c.cip_end,
            )
            for c in camps
        ],
        potongan=[
            ItemOut(
                kunci=i.chunk_key,
                sku_id=i.sku_id,
                produk_cair=i.liquid_sku_id,
                jalur=i.line_id,
                sterilizer=i.sterilizer_id,
                aseptic_tank=i.aseptic_tank_id,
                filler=i.filler_id,
                tangki_simpan=i.sfp_tank_id,
                blok=i.block,
                jenis=i.kind,
                kampanye=i.campaign_no,
                pack=i.packs,
                liter=i.liters,
                susu_l=i.milk_l,
                mulai=i.start,
                selesai=i.end,
                thermizer_mulai=i.thermizer_start,
                thermizer_selesai=i.thermizer_end,
                premix_mulai=i.blend_start,
                premix_selesai=i.blend_end,
            )
            for i in items
        ],
        usulan_menunggu=list(pending),
    )


def _block_packs(items: list[Placed], block_of: dict[str, int]) -> dict[str, int]:
    out = {"1": 0, "2": 0}
    for i in items:
        out[str(block_of.get(i.chunk.key, 1))] += i.chunk.packs
    return out


def _supersede(session: Session, week: int) -> None:
    for r in session.scalars(
        select(ScheduleRun).where(
            ScheduleRun.week == week, ScheduleRun.status.in_(("aktif", "usulan"))
        )
    ):
        r.status = "diganti"


# ---------------------------------------------------------------- case 1
def generate(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    now: datetime | None = None,
    as_proposal: bool = False,
) -> ScheduleOut:
    """`as_proposal`: hasil jadi usulan (jadwal berlaku tidak berubah sampai disetujui)."""
    p = solver_params()
    inp = _inputs(session, predictor, history, week, now)
    active = _active(session, week)
    locked = active.locked_block if active else 0
    if locked >= 2:
        raise Conflict("Jadwal minggu ini sudah dikunci penuh; perubahan hanya lewat usulan")
    lock1: tuple[list[Placed], list[Campaign]] | None = None
    if active is not None and locked == 1:
        items, camps, block_of = _placed(session, active)
        b1 = [i for i in items if block_of.get(i.chunk.key, 1) == 1]
        used = {i.campaign for i in b1}
        lock1 = (b1, [c for c in camps if c.id in used])
    demands = floor_demands(inp.targets, inp.carried, p.floor_fraction)
    blocks = _blocks(session, week, inp.origin, p)
    wp = plan_week(demands, inp.supply, inp.stock, p, lock1, blocks)
    kpi = kpis(wp.items, wp.campaigns, inp.targets, inp.supply, inp.stock, (0, p.week_min), blocks)
    phys = physical_checks(wp.items, inp.supply, inp.stock)
    summary = {
        "kpi": kpi,
        "batas_fisik": phys,
        "peringatan": _warnings(phys),
        "pack_per_blok": _block_packs(wp.items, wp.block_of),
        "lantai_blok1_pack": sum(d.floor_packs for d in demands),
        "belum_terjadwal": wp.unscheduled,
        "solver": wp.stats,
        "stok_awal_l": inp.stock,
        "truk": len(inp.supply),
        "parameter": {
            "kampanye_maks_jam": p.max_campaign_min / 60,
            "premix_lph": p.blend_lph,
            "utilisasi": p.utilization,
            "lantai_blok1": round(p.floor_fraction, 4),
            "detik_per_tahap": p.stage_seconds,
        },
    }
    parent = active.id if active else None
    if not as_proposal:
        _supersede(session, week)
    run = _save(
        session,
        week=week,
        origin=inp.origin,
        kind="generate",
        status="usulan" if as_proposal else "aktif",
        reason="generate ulang blok 2" if lock1 else "generate mingguan",
        items=wp.items,
        campaigns=wp.campaigns,
        block_of=wp.block_of,
        summary=summary,
        supply=inp.supply,
        locked=locked,
        parent_id=parent,
        blocks=blocks,
    )
    return schedule_out(session, run)


def get_schedule(session: Session, week: int) -> ScheduleOut:
    return schedule_out(session, _active_or_404(session, week))


def lock(session: Session, week: int, block: int) -> ScheduleOut:
    run = _active_or_404(session, week)
    if block < run.locked_block:
        raise Conflict(f"Blok {run.locked_block} sudah dikunci")
    run.locked_block = block
    session.flush()
    return schedule_out(session, run)


# ---------------------------------------------------------------- case 3 (cek cepat)
def impact(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    now: datetime | None = None,
) -> MilkImpactOut:
    p = solver_params()
    run = _active_or_404(session, week)
    inp = _inputs(session, predictor, history, week, now)
    items, _, _ = _placed(session, run)
    now_min = min(max(0, _minutes(now or datetime.now(UTC), run.week_start)), p.week_min - 1)
    level = level_after(inp.stock, inp.supply, items, now_min)
    plan_supply = [Supply(int(s["at_min"]), float(s["liters"]), str(s["ref"])) for s in run.supply]
    imp = milk_impact(items, now_min, level, inp.supply, plan_supply, p.freeze_min)
    by_key = {i.chunk.key: i for i in items}
    hit = [
        ImpactItem(
            kunci=k,
            sku_id=by_key[k].chunk.sku_id,
            filler=by_key[k].filler,
            mulai=_at(by_key[k].start, run.week_start),
            pack=by_key[k].chunk.packs,
        )
        for k in imp.affected
        if k in by_key
    ]
    if imp.status == "mundur":
        first = _at(imp.first_short_min or 0, run.week_start)
        msg = (
            f"Susu di tangki mentah kurang ±{imp.short_l:,.0f} L mulai {first:%d/%m %H:%M} UTC. "
            f"{len(hit)} potongan perlu mundur. Buat usulan susun ulang."
        ).replace(",", ".")
    elif imp.status == "maju":
        msg = (
            f"Susu {len(imp.trucks)} truk siap ±{imp.gain_min} menit lebih awal. "
            "Ada potongan yang bisa dimajukan. Buat usulan susun ulang."
        )
    else:
        msg = "Susu masih menutup jadwal. Jadwal tetap."
    return MilkImpactOut(
        minggu=week,
        run_id=run.id,
        status=imp.status,
        pesan=msg,
        susu_sekarang_l=round(level, 1),
        pertama_kurang=(
            None if imp.first_short_min is None else _at(imp.first_short_min, run.week_start)
        ),
        kurang_l=imp.short_l,
        potongan_terdampak=hit,
        maju_menit=imp.gain_min,
        truk=imp.trucks,
    )


# ---------------------------------------------------------------- case 2 & 3 (usulan)
def _trim(
    items: list[Placed], block_of: dict[str, int], block: int, targets: dict[str, int], p: Params
) -> tuple[list[Placed], dict[str, int], int]:
    """Target turun (keputusan susu kurang): kurangi blok berikutnya dulu, dari yang paling akhir.

    Mengembalikan (potongan tersisa, batas pack per SKU blok berjalan, pack yang dikurangi).
    """
    by_sku: dict[str, list[Placed]] = defaultdict(list)
    for i in items:
        by_sku[i.chunk.sku_id].append(i)
    keep: list[Placed] = []
    caps: dict[str, int] = {}
    cut = 0
    for sku, its in by_sku.items():
        excess = sum(i.chunk.packs for i in its) - targets.get(sku, 0)
        later = sorted(
            (i for i in its if block_of.get(i.chunk.key, 1) > block), key=lambda i: -i.start
        )
        dropped: set[str] = set()
        shrunk: dict[str, Placed] = {}
        for i in later:
            if excess <= 0:
                break
            if i.chunk.packs <= excess:
                dropped.add(i.chunk.key)
                excess -= i.chunk.packs
                cut += i.chunk.packs
            else:
                n = i.chunk.packs - excess
                c = replace(
                    i.chunk,
                    packs=n,
                    liters=i.chunk.liters * n / i.chunk.packs,
                    milk_l=i.chunk.milk_l * n / i.chunk.packs,
                )
                shrunk[i.chunk.key] = replace(i, chunk=c, end=i.start + filler_min(c, i.filler, p))
                cut += excess
                excess = 0
        for i in its:
            if i.chunk.key not in dropped:
                keep.append(shrunk.get(i.chunk.key, i))
        other = sum(
            shrunk.get(i.chunk.key, i).chunk.packs
            for i in its
            if block_of.get(i.chunk.key, 1) != block and i.chunk.key not in dropped
        )
        caps[sku] = max(0, targets.get(sku, 0) - other)
    return keep, caps, cut


def _changes(
    old: list[Placed],
    new: list[Placed],
    old_block: dict[str, int],
    new_block: dict[str, int],
    block: int,
    origin: datetime,
) -> list[ChangeOut]:
    """Perubahan potongan blok berjalan & sesudahnya (blok yang sudah lewat tidak berubah)."""
    after = {(i.chunk.alt_of or i.chunk.key): i for i in new}
    out: list[ChangeOut] = []
    for o in old:
        k = o.chunk.key
        ob = old_block.get(k, 1)
        if ob < block:
            continue
        n = after.get(k)
        jenis: ChangeKind | None = None
        if n is None:
            jenis = "ke_blok_berikutnya" if ob == block == 1 else "belum_terjadwal"
        elif ob > block and new_block.get(k, 1) == block:
            jenis = "dimajukan"
        elif n.chunk.line != o.chunk.line:
            jenis = "pindah_jalur"
        elif n.filler != o.filler:
            jenis = "pindah_filler"
        elif abs(n.start - o.start) >= 5:
            jenis = "geser"
        elif n.end - o.end >= 5:
            jenis = "dijeda"
        elif n.chunk.packs < o.chunk.packs:
            jenis = "dikurangi"
        if jenis is None:
            continue
        out.append(
            ChangeOut(
                kunci=k,
                sku_id=o.chunk.sku_id,
                jenis=jenis,
                blok=new_block.get(k, ob) if n else ob,
                filler_lama=o.filler,
                filler_baru=n.filler if n else None,
                mulai_lama=_at(o.start, origin),
                mulai_baru=_at(n.start, origin) if n else None,
                geser_menit=(n.start - o.start) if n else 0,
                pack=o.chunk.packs,
            )
        )
    return sorted(out, key=lambda c: (c.mulai_lama or origin, c.kunci))


def _sentence(
    reason: str,
    changes: list[ChangeOut],
    old: dict[str, Any],
    new: dict[str, Any],
    block: int,
) -> str:
    """Ringkasan template (angka dari solver). Nanti boleh dirangkum LLM; template = cadangan."""
    count: dict[str, int] = defaultdict(int)
    shift: list[int] = []
    later = 0
    for c in changes:
        if c.blok != block and c.jenis != "dimajukan":
            later += 1
            continue
        count[c.jenis] += 1
        if c.jenis == "geser":
            shift.append(abs(c.geser_menit))
    parts = []
    if count["geser"]:
        avg = sum(shift) // len(shift)
        parts.append(f"{count['geser']} potongan digeser rata-rata {avg} menit")
    if count["dijeda"]:
        parts.append(f"{count['dijeda']} potongan yang sedang jalan dijeda sampai mesin jalan lagi")
    if count["pindah_filler"]:
        parts.append(f"{count['pindah_filler']} potongan pindah filler")
    if count["pindah_jalur"]:
        parts.append(f"{count['pindah_jalur']} potongan pindah jalur")
    if count["dimajukan"]:
        parts.append(f"{count['dimajukan']} potongan dimajukan dari blok berikutnya")
    if count["ke_blok_berikutnya"]:
        parts.append(f"{count['ke_blok_berikutnya']} potongan dibawa ke blok berikutnya")
    if count["dikurangi"]:
        parts.append(f"{count['dikurangi']} potongan dikurangi")
    if count["belum_terjadwal"]:
        parts.append(f"{count['belum_terjadwal']} potongan belum terjadwal minggu ini")
    body = ", ".join(parts) if parts else "tidak ada potongan blok ini yang berubah"
    if later:
        body += f"; rencana blok berikutnya ikut disesuaikan ({later} potongan)"
    dp = int(new["pack"]) - int(old["pack"])
    sign = "+" if dp >= 0 else "−"
    text = (
        f"Usulan karena {REASON_LABEL.get(reason, reason)}: {body}. "
        f"Pack minggu ini {old['pack']:,} → {new['pack']:,} ({sign}{abs(dp):,}). "
        f"CIP sterilizer {old['kampanye']} → {new['kampanye']}."
    )
    return text.replace(",", ".")


def propose(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    body: ProposalIn,
    now: datetime | None = None,
) -> ProposalOut:
    """Susun ulang sisa blok berjalan (perubahan sekecil mungkin).

    Di blok 1, rencana blok 2 ikut disusun ulang dari sisa target dengan susu terbaru (jam
    lamanya dijaga lewat penalti geser), supaya neraca susu seminggu tetap benar.
    """
    p = solver_params()
    active = _active_or_404(session, week)
    inp = _inputs(session, predictor, history, week, now)
    items, camps, block_of = _placed(session, active)
    now_min = min(max(0, _minutes(now or datetime.now(UTC), active.week_start)), p.week_min - 1)
    block = 1 if now_min < p.block1_min else 2
    if block == 1:  # blok 2 masih rencana → ikut disusun ulang; batas blok 1 = target penuh
        kept, caps, cut = items, dict(inp.targets), 0
    else:
        kept, caps, cut = _trim(items, block_of, block, inp.targets, p)
    raw_level = level_after(inp.stock, inp.supply, kept, now_min)
    level = max(0.0, raw_level)  # kekurangan sebelum jam ini sudah terjadi, tidak bisa diubah
    blocks = _blocks(session, week, active.week_start, p)
    sol, _ = replan(kept, camps, block_of, now_min, level, inp.supply, caps, p, blocks=blocks)

    stats: dict[str, Any] = {"blok_berjalan": sol.stats}
    parts: list[tuple[list[Placed], list[Campaign], int]]
    if block == 1:
        old_b2 = [i for i in items if block_of.get(i.chunk.key, 1) == 2]
        demands = floor_demands(inp.targets, inp.carried, p.floor_fraction)
        b2 = plan_block2(
            demands,
            inp.supply,
            inp.stock,
            p,
            sol.items,
            sol.campaigns,
            old=(old_b2, camps),
            blocks=blocks,
        )
        stats["blok2"] = b2.stats
        parts = [(sol.items, sol.campaigns, 1), (b2.items, b2.campaigns, 2)]
    else:
        prev = [i for i in kept if block_of.get(i.chunk.key, 1) == 1]
        used = {i.campaign for i in prev}
        parts = [(prev, [c for c in camps if c.id in used], 1), (sol.items, sol.campaigns, 2)]
    new_items: list[Placed] = []
    new_block: dict[str, int] = {}
    new_camps: list[Campaign] = []
    for its, cs, blk in parts:
        remap: dict[int, int] = {}
        for c in sorted(cs, key=lambda c: c.start):
            if any(i.campaign == c.id for i in its):
                remap[c.id] = len(new_camps)
                new_camps.append(replace(c, id=len(new_camps)))
        for i in its:
            new_items.append(replace(i, campaign=remap[i.campaign]))
            new_block[i.chunk.key] = blk

    kept_old = keep_old(items, new_items, inp.supply, now_min, raw_level, blocks)
    if kept_old:  # jadwal lama masih sah & susunan baru tidak lebih baik → tidak ada perubahan
        new_items, new_camps, new_block = list(items), list(camps), dict(block_of)
        stats["pengaman"] = "jadwal lama dipertahankan"
    span = (0, p.week_min)
    old_kpi = kpis(items, camps, inp.targets, inp.supply, inp.stock, span, blocks)
    new_kpi = kpis(new_items, new_camps, inp.targets, inp.supply, inp.stock, span, blocks)
    for kpi, its in ((old_kpi, items), (new_kpi, new_items)):
        kpi["susu_terendah_dari_sekarang_l"] = milk_low_from(its, inp.supply, now_min, level)
        kpi["susu_kurang_sebelum_sekarang_l"] = round(max(0.0, -raw_level))
    changes = _changes(items, new_items, block_of, new_block, block, active.week_start)
    text = _sentence(body.alasan, changes, old_kpi, new_kpi, block)
    if kept_old:
        text += (
            " Jadwal lama masih aman dengan data susu terbaru dan tidak ada susunan yang lebih"
            " baik, jadi jadwal tidak perlu diubah."
        )
    if raw_level < 0:
        text += (
            f" Perhatian: menurut jadwal, susu sudah kurang ±{-raw_level:,.0f} L sebelum jam ini;"
            " potongan yang dijadwalkan sebelumnya mungkin tidak jalan penuh — cek di lapangan."
        ).replace(",", ".")
    phys = physical_checks(new_items, inp.supply, inp.stock)
    warn = _warnings(phys)
    if warn:
        text += " " + " ".join(warn)
    if body.catatan:
        text += f" Catatan PPIC: {body.catatan}"
    summary = {
        "kpi": new_kpi,
        "batas_fisik": phys,
        "peringatan": warn,
        "berhenti": [
            {
                "aset": b.asset,
                "sumber_daya": b.resource,
                "mulai_menit": b.start,
                "selesai_menit": b.end,
            }
            for b in blocks
        ],
        "kpi_lama": old_kpi,
        "pack_per_blok": _block_packs(new_items, new_block),
        "ringkasan": text,
        "dikurangi_pack": cut,
        "solver": stats,
        "blok_disusun": block,
        "jam_susun_menit": now_min,
        "susu_kurang_sebelum_sekarang_l": round(max(0.0, -raw_level), 1),
        "perubahan": [c.model_dump(mode="json") for c in changes],
    }
    run = _save(
        session,
        week=week,
        origin=active.week_start,
        kind="susun_ulang",
        status="usulan",
        reason=body.alasan,
        items=new_items,
        campaigns=new_camps,
        block_of=new_block,
        summary=summary,
        supply=inp.supply,
        locked=active.locked_block,
        parent_id=active.id,
        blocks=blocks,
        pinned=_pinned(session, active, now_min),
    )
    return ProposalOut(
        run_id=run.id,
        minggu=week,
        status=run.status,
        alasan=run.reason,
        dibuat=run.created_at,
        ringkasan=text,
        perubahan=changes,
        kpi_lama=old_kpi,
        kpi_baru=new_kpi,
    )


def _proposal_out(session: Session, run: ScheduleRun) -> ProposalOut:
    s = run.summary
    return ProposalOut(
        run_id=run.id,
        minggu=run.week,
        status=run.status,
        alasan=run.reason,
        dibuat=run.created_at,
        ringkasan=str(s.get("ringkasan", "")),
        perubahan=[ChangeOut.model_validate(c) for c in s.get("perubahan", [])],
        kpi_lama=dict(s.get("kpi_lama", {})),
        kpi_baru=dict(s.get("kpi", {})),
    )


def list_proposals(session: Session, week: int) -> list[ProposalOut]:
    runs = session.scalars(
        select(ScheduleRun)
        .where(ScheduleRun.week == week, ScheduleRun.kind == "susun_ulang")
        .order_by(ScheduleRun.id.desc())
    ).all()
    return [_proposal_out(session, r) for r in runs]


def approve(session: Session, run_id: int) -> ScheduleOut:
    run = session.get(ScheduleRun, run_id)
    if run is None:
        raise NotFound(f"Usulan {run_id} tidak ada")
    if run.status != "usulan":
        raise Conflict(f"Usulan {run_id} sudah {run.status}")
    active = _active(session, run.week)
    if active is not None and active.id != run.parent_id:
        raise Conflict("Jadwal sudah berubah sejak usulan dibuat; buat usulan baru")
    _supersede(session, run.week)
    run.status = "aktif"
    session.flush()
    return schedule_out(session, run)


def reject(session: Session, run_id: int) -> ProposalOut:
    run = session.get(ScheduleRun, run_id)
    if run is None:
        raise NotFound(f"Usulan {run_id} tidak ada")
    if run.status != "usulan":
        raise Conflict(f"Usulan {run_id} sudah {run.status}")
    run.status = "ditolak"
    session.flush()
    return _proposal_out(session, run)


# ---------------------------------------------------------------- batas fisik & tangki
def _warnings(phys: dict[str, float]) -> list[str]:
    """Batas fisik yang belum dimodelkan → kalimat peringatan untuk PPIC (angka dari engine)."""
    out = []
    if phys["jam_di_atas_kapasitas_mentah"] > 0:
        out.append(
            f"Perhatian: isi tangki susu mentah melewati {phys['kapasitas_tangki_mentah_l']:,.0f} L"
            f" selama ±{phys['jam_di_atas_kapasitas_mentah']} jam (puncak"
            f" {phys['susu_mentah_puncak_l']:,.0f} L): truk perlu menunggu atau susu langsung ke"
            " thermizer lewat bay 3–4.".replace(",", ".")
        )
    if phys["susu_diam_lebih_12_jam_l"] > 0:
        out.append(
            f"Perhatian: ±{phys['susu_diam_lebih_12_jam_l']:,.0f} L susu menunggu di tangki mentah"
            f" lebih dari {RAW_HOLD_MIN // 60} jam sebelum thermizer.".replace(",", ".")
        )
    return out


def _pinned(session: Session, run: ScheduleRun, now_min: int) -> dict[str, str]:
    """Potongan yang tangkinya sudah terisi sebelum sekarang tetap di tangki itu."""
    out: dict[str, str] = {}
    for it in session.scalars(select(ScheduleItem).where(ScheduleItem.run_id == run.id)):
        if _minutes(it.thermizer_start, run.week_start) < now_min:
            out[it.chunk_key] = it.sfp_tank_id
    return out


# ---------------------------------------------------------------- downtime
def downtime_reasons(asset: str) -> DowntimeReasonsOut:
    """Alasan berhenti untuk jenis aset ini + lama berhenti dari riwayat (median, p75)."""
    try:
        kind = asset_type(asset)
    except ValueError as e:
        raise Invalid(str(e)) from e
    rows = [
        DowntimeReasonOut(alasan=r, median_menit=m, p75_menit=q, kejadian=n)
        for r, (m, q, n) in sorted(DOWNTIME_HISTORY[kind].items(), key=lambda kv: -kv[1][2])
    ]
    return DowntimeReasonsOut(
        aset=asset, jenis=kind, alasan=rows, default_menit=DOWNTIME_DEFAULT_MIN
    )


def _estimate(kind: str, reason: str) -> tuple[int, str]:
    hist = DOWNTIME_HISTORY.get(kind, {}).get(reason)
    if hist is not None:
        return hist[0], f'median {hist[2]} kejadian riwayat "{reason}"'
    return DOWNTIME_DEFAULT_MIN, "belum ada riwayat, perkiraan umum"


def _blocks(session: Session, week: int, origin: datetime, p: Params) -> list[Block]:
    """Downtime minggu ini → aset diblokir di solver (menit sejak Minggu 06:00 WIB)."""
    out: list[Block] = []
    for d in session.scalars(select(AssetDowntime).where(AssetDowntime.week == week)):
        if not _scheduled(d.asset_id):
            continue
        resource, share = block_resource(d.asset_id)
        start = _minutes(d.start, origin)
        end = _minutes(d.end_actual or d.end_estimate, origin)
        end = start + max(1, round((end - start) * share))
        if end > 0 and start < p.week_min:
            out.append(Block(resource, start, end, d.asset_id))
    return out


def _scheduled(asset: str) -> bool:
    """Aset/pipa yang dijadwalkan CP-SAT (filler, sterilizer, aseptic tank, thermizer, tangki
    simpan). Bay, degasser, tangki mentah, separator, cream/premix/mixing di luar jadwal."""
    try:
        asset_type(asset)
    except ValueError:
        return False
    return True


def _downtime_out(d: AssetDowntime) -> DowntimeOut:
    return DowntimeOut(
        id=d.id,
        minggu=d.week,
        aset=d.asset_id,
        jenis=d.asset_type,
        alasan=d.reason,
        mulai=d.start,
        perkiraan_selesai=d.end_estimate,
        selesai=d.end_actual,
        sumber_perkiraan=d.estimate_source,
        catatan=d.note,
        usulan_id=d.proposal_id,
        dijadwalkan=_scheduled(d.asset_id),
    )


def list_downtime(session: Session, week: int) -> list[DowntimeOut]:
    rows = session.scalars(
        select(AssetDowntime).where(AssetDowntime.week == week).order_by(AssetDowntime.start)
    )
    return [_downtime_out(d) for d in rows]


def report_downtime(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    body: DowntimeIn,
    start: datetime | None,
    end: datetime | None,
    now: datetime | None = None,
) -> DowntimeResult:
    """Mesin/pipa berhenti: simpan, lalu langsung susun usulan (kalau jadwal minggu ini ada).
    Aset di luar jadwal produksi (receiving, separator, cream/premix/mixing) hanya dicatat."""
    scheduled = _scheduled(body.aset)
    if scheduled:
        kind = asset_type(body.aset)
    else:
        master = session.get(Asset, body.aset)
        if master is None:
            raise Invalid(f"Aset {body.aset} tidak ada di master mesin & pipa")
        kind = master.asset_type
    now_utc = now or datetime.now(UTC)
    start = start or now_utc
    if end is not None:
        source = "diisi PPIC"
    else:
        minutes, source = _estimate(kind, body.alasan)
        end = start + timedelta(minutes=minutes)
    if end <= start:
        raise Invalid("Perkiraan selesai harus setelah mulai berhenti")
    d = AssetDowntime(
        week=week,
        asset_id=body.aset,
        asset_type=kind,
        reason=body.alasan,
        start=start,
        end_estimate=end,
        end_actual=None,
        estimate_source=source,
        note=body.catatan,
        created_at=now_utc,
    )
    session.add(d)
    session.flush()
    proposal = None
    if scheduled and _active(session, week) is not None:
        note = f"{body.aset} berhenti ({body.alasan}), perkiraan {source}."
        proposal = propose(
            session,
            predictor,
            history,
            week,
            ProposalIn(alasan="mesin_berhenti", catatan=note),
            now,
        )
        d.proposal_id = proposal.run_id
        session.flush()
    return DowntimeResult(downtime=_downtime_out(d), usulan=proposal)


def finish_downtime(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    downtime_id: int,
    body: DowntimeDoneIn,
    end: datetime | None,
    now: datetime | None = None,
) -> DowntimeResult:
    """Mesin jalan lagi: catat jam selesai asli; kalau beda ≥ 15 mnt dari perkiraan → usulan."""
    d = session.get(AssetDowntime, downtime_id)
    if d is None:
        raise NotFound(f"Downtime {downtime_id} tidak ada")
    if d.end_actual is not None:
        raise Conflict("Downtime ini sudah ditandai jalan lagi")
    now_utc = now or datetime.now(UTC)
    d.end_actual = end or now_utc
    if d.end_actual <= d.start:
        raise Invalid("Jam jalan lagi harus setelah mulai berhenti")
    session.flush()
    proposal = None
    gap = abs((d.end_actual - d.end_estimate).total_seconds()) / 60
    if gap >= 15 and _scheduled(d.asset_id) and _active(session, d.week) is not None:
        note = f"{d.asset_id} jalan lagi {gap:.0f} menit dari perkiraan."
        proposal = propose(
            session,
            predictor,
            history,
            d.week,
            ProposalIn(alasan="mesin_jalan_lagi", catatan=note),
            now,
        )
    return DowntimeResult(downtime=_downtime_out(d), usulan=proposal)
