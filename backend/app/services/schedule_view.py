"""Tampilan jadwal untuk frontend: versi jadwal (jalur, kampanye per rasa, slot filler, kurva susu,
cakupan SKU, metrik) dan cek/draf hasil seret manual. Semua angka dari engine (`app/solver`)."""

import re
from collections import defaultdict
from dataclasses import replace
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, NotFound
from app.models.schedule import ScheduleCampaign, ScheduleItem, ScheduleRun
from app.models.truck import TruckTrip
from app.schemas.schedule import (
    CekOut,
    DrafIn,
    JadwalBundle,
    JadwalVersiOut,
    JalurOut,
    JejakKampanyeOut,
    JejakTrukOut,
    KampanyeVersiOut,
    KurvaOut,
    MetrikOut,
    PakaiTrukOut,
    PelanggaranOut,
    RunVersiOut,
    SkuCoverOut,
    SlotVersiOut,
)
from app.schemas.trace import SourceShare
from app.services.schedule import _active, _blocks, _minutes, _placed, _save, solver_params
from app.services.trace import Source, allocate
from app.services.trucks import raw_tanks_by_degasser
from app.solver.data import Campaign, Placed, Supply
from app.solver.master import LINES, STARTUP_MIN, parse_sku
from app.solver.metrics import kpis
from app.solver.validate import violations

FLAVOR_NAME = {"FC": "Full Cream", "CH": "Cokelat", "ST": "Stroberi", "SK": "Skim", "WC": "WC"}
AT_HOLD_MIN = 8 * 60  # asset_configuration: batas diam aseptic tank
SOLVER_STATUS = {"tahap 2": "FEASIBLE", "tahap 1": "FEASIBLE", "jadwal awal": "GREEDY"}


def liquid_name(liquid: str) -> str:
    family, flavor = liquid.split("-")
    return f"{family} {FLAVOR_NAME.get(flavor, flavor)}"


def sku_name(sku_id: str) -> str:
    liquid, _, size, market = parse_sku(sku_id)
    return f"{liquid_name(liquid)} {size} ml {'lokal' if market == 'LOCAL' else 'ekspor'}"


def _supply(run: ScheduleRun) -> list[Supply]:
    return [Supply(int(s["at_min"]), float(s["liters"]), str(s.get("ref", ""))) for s in run.supply]


def _stock(session: Session, run: ScheduleRun) -> float:
    """Stok awal minggu: dari ringkasan run ini atau run asalnya (generate)."""
    cur: ScheduleRun | None = run
    while cur is not None:
        if "stok_awal_l" in cur.summary:
            return float(cur.summary["stok_awal_l"])
        cur = session.get(ScheduleRun, cur.parent_id) if cur.parent_id else None
    return 0.0


def _kode(line: str, no: int, seg: int, segments: int) -> str:
    return f"{line}-{no + 1:02d}" + (chr(97 + seg) if segments > 1 else "")


def _campaigns(
    origin: datetime, items: list[ScheduleItem], camps: list[ScheduleCampaign]
) -> list[KampanyeVersiOut]:
    """Kampanye → ruas per rasa (urut jam). Slot filler: langkah awal, isi, ganti produk."""
    by_no: dict[int, list[ScheduleItem]] = defaultdict(list)
    for it in items:
        by_no[it.campaign_no].append(it)
    out: list[KampanyeVersiOut] = []
    for c in sorted(camps, key=lambda c: (c.line_id, c.start)):
        its = sorted(by_no.get(c.campaign_no, []), key=lambda i: i.start)
        if not its:
            continue
        segments: list[list[ScheduleItem]] = []
        for it in its:
            if segments and segments[-1][-1].liquid_sku_id == it.liquid_sku_id:
                segments[-1].append(it)
            else:
                segments.append([it])
        slot_of: dict[int, list[SlotVersiOut]] = defaultdict(list)  # id(item) → slot sebelum + isi
        last: dict[str, ScheduleItem] = {}
        for it in its:
            prev = last.get(it.filler_id)
            if prev is None:
                start = max(c.start, it.start - timedelta(minutes=STARTUP_MIN))
                kind: Any = "siap"
            else:
                start, kind = prev.end, "ganti"
            if start < it.start:
                slot_of[id(it)].append(
                    SlotVersiOut(
                        filler=it.filler_id,
                        jenis=kind,
                        mulai=start,
                        selesai=it.start,
                        sku_id=None,
                        packs=0,
                    )
                )
            slot_of[id(it)].append(
                SlotVersiOut(
                    filler=it.filler_id,
                    jenis="isi",
                    mulai=it.start,
                    selesai=it.end,
                    sku_id=it.sku_id,
                    packs=it.packs,
                )
            )
            last[it.filler_id] = it
        for k, seg in enumerate(segments):
            start = c.start if k == 0 else min(i.start for i in seg)
            end = max(i.end for i in seg)
            runs: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0])
            for i in seg:
                r = runs[(i.sku_id, i.filler_id)]
                r[0] += int((i.end - i.start).total_seconds() // 60)
                r[1] += i.packs
            out.append(
                KampanyeVersiOut(
                    kode=_kode(c.line_id, c.campaign_no, k, len(segments)),
                    path_id=c.line_id,
                    cairan=seg[0].liquid_sku_id,
                    mulai=start,
                    selesai=end,
                    cip_selesai=c.cip_end if k == len(segments) - 1 else end,
                    mulai_menit=_minutes(start, origin),
                    selesai_menit=_minutes(end, origin),
                    susu_l=round(sum(i.milk_l for i in seg), 1),
                    packs=sum(i.packs for i in seg),
                    runs=[
                        RunVersiOut(sku_id=s, filler=f, menit=m, packs=n)
                        for (s, f), (m, n) in sorted(runs.items())
                    ],
                    slots=[x for i in seg for x in slot_of[id(i)]],
                )
            )
    return out


def _metrik(summary: dict[str, Any], items: list[Any], camps: int) -> MetrikOut:
    kpi = summary.get("kpi", {})
    per_sku = kpi.get("per_sku", {})
    target = sum(v["target"] for v in per_sku.values()) or kpi.get("target_pack", 0)
    packs = sum(i.packs for i in items)
    target_l = sum(v["target"] * parse_sku(k)[2] / 1000 for k, v in per_sku.items())
    liters = sum(i.liters for i in items)
    stats = summary.get("solver", {})
    parts = [stats.get(b) for b in ("blok1", "blok2", "blok_berjalan")]
    parts = [x for x in parts if isinstance(x, dict)]
    greedy = [x.get("greedy_pack") for x in parts]
    method = next((str(x.get("metode")) for x in reversed(parts) if x.get("metode")), "")
    return MetrikOut(
        cakupan_pack=round(packs / target, 4) if target else 0.0,
        cakupan_liter=round(liters / target_l, 4) if target_l else 0.0,
        sku_penuh=sum(1 for v in per_sku.values() if v["terjadwal"] >= v["target"]),
        sku_total=len(per_sku),
        kampanye=camps,
        ganti_jam=float(kpi.get("ganti_produk_jam", 0.0)),
        filler_jalan_jam=round(sum(kpi.get("filler_jalan_jam", {}).values()), 1),
        susu_sisa_min_l=kpi.get("susu_terendah_l"),
        susu_buang_l=0.0,
        cakupan_greedy=(
            round(sum(int(g) for g in greedy) / target, 4)
            if target and greedy and all(isinstance(g, int) for g in greedy)
            else None
        ),
        batas_atas=None,
        status_solver="MANUAL"
        if summary.get("manual")
        else SOLVER_STATUS.get(method, method.upper() or "FEASIBLE"),
        detik=round(sum(float(x.get("detik", 0) or 0) for x in parts), 1),
        cip_jam=float(kpi.get("cip_jam_total", 0.0)),
        cip_sterilizer_kali=int(kpi.get("cip_kali", {}).get("sterilizer", camps)),
    )


def _curve(
    origin: datetime, supply: list[Supply], stock: float, items: list[ScheduleItem]
) -> list[KurvaOut]:
    draws = sorted((_minutes(i.thermizer_start, origin), i.milk_l) for i in items)
    arrivals = sorted((s.at_min, s.liters) for s in supply)
    out, got, used, a, d = [], stock, 0.0, 0, 0
    for h in range(169):
        t = h * 60
        while a < len(arrivals) and arrivals[a][0] <= t:
            got += arrivals[a][1]
            a += 1
        while d < len(draws) and draws[d][0] <= t:
            used += draws[d][1]
            d += 1
        out.append(
            KurvaOut(jam=origin + timedelta(hours=h), siap_l=round(got), pakai_l=round(used))
        )
    return out


def version_out(session: Session, run: ScheduleRun) -> JadwalVersiOut:
    items = list(session.scalars(select(ScheduleItem).where(ScheduleItem.run_id == run.id)))
    camps = list(session.scalars(select(ScheduleCampaign).where(ScheduleCampaign.run_id == run.id)))
    origin = run.week_start
    active = _active(session, run.week)
    status: Any = {"aktif": "berlaku", "usulan": "usulan"}.get(run.status, "arsip")
    per_sku = run.summary.get("kpi", {}).get("per_sku", {})
    done: dict[str, int] = defaultdict(int)
    for it in items:
        done[it.sku_id] += it.packs
    sku = [
        SkuCoverOut(sku_id=k, nama=sku_name(k), target=int(v["target"]), terjadwal=done.get(k, 0))
        for k, v in sorted(per_sku.items(), key=lambda kv: done.get(kv[0], 0) - kv[1]["target"])
    ]
    notes = list(run.summary.get("peringatan", []))
    if run.status == "usulan" and isinstance(run.summary.get("ringkasan"), str):
        notes.insert(0, run.summary["ringkasan"])
    guard = run.summary.get("solver", {}).get("pengaman")
    if isinstance(guard, dict) and str(guard.get("dipakai", "")).startswith("jadwal awal"):
        notes.append(
            "Jadwal awal lebih baik dari hasil CP-SAT dalam batas waktu, jadi itu yang dipakai."
        )
    liquids = sorted({it.liquid_sku_id for it in items})
    return JadwalVersiOut(
        id=run.id,
        minggu=run.week,
        status=status,
        sumber="manual" if run.summary.get("manual") else "penjadwal",
        induk_id=run.parent_id,
        basi=run.status == "usulan" and (active.id if active else None) != run.parent_id,
        dibuat=run.created_at,
        disetujui=None,
        mulai=origin,
        selesai=origin + timedelta(days=7),
        alasan=run.reason,
        blok_dikunci=run.locked_block,
        jalur=[
            JalurOut(
                path_id=ln.id,
                sterilizer=ln.sterilizer,
                aseptic_tank=ln.aseptic_tank,
                fillers=list(ln.fillers),
                gap_min=ln.cip_min,
                hold_min=AT_HOLD_MIN,
            )
            for ln in LINES.values()
        ],
        kampanye=_campaigns(origin, items, camps),
        nama_cairan={lq: liquid_name(lq) for lq in liquids},
        sku=sku,
        kurva=_curve(origin, _supply(run), _stock(session, run), items),
        metrik=_metrik(run.summary, items, len(camps)),
        catatan=notes,
    )


def bundle(session: Session, week: int) -> JadwalBundle:
    """Jadwal berlaku + usulan terbaru minggu itu (keduanya boleh kosong)."""
    active = _active(session, week)
    pending = session.scalars(
        select(ScheduleRun)
        .where(ScheduleRun.week == week, ScheduleRun.status == "usulan")
        .order_by(ScheduleRun.id.desc())
    ).first()
    return JadwalBundle(
        berlaku=version_out(session, active) if active else None,
        usulan=version_out(session, pending) if pending else None,
    )


# ---------------------------------------------------------------- seret manual
_ASSET = re.compile(r"\b(FL-\d{2}|ST-\d{2}|AT-\d{2}|SFP-\d{2}|J\d)\b")
_RULES = (
    ("menganggur", "Aseptic tank kosong di tengah kampanye"),
    ("CIP kampanye", "CIP sterilizer & aseptic tank"),
    ("menembus", "Mesin berhenti"),
    ("berhenti", "Mesin berhenti"),
    ("di luar minggu", "Di luar minggu jadwal"),
    ("kampanye", "Kampanye"),
    ("thermizer", "Thermizer"),
    ("tangki simpan", "Tangki simpan"),
    ("susu", "Susu di tangki mentah"),
    ("mulai sebelum", "Urutan & ganti produk di filler"),
    ("aseptic", "Keluar aseptic tank"),
)


# Kode potongan solver "B2:UHT-ST-200-EXP|J5|wajib|1" → "UHT-ST-200-EXP (J5)" untuk PPIC.
_CHUNK = re.compile(r"(?:\bB\d:)?\b([A-Z0-9]+(?:-[A-Z0-9]+)+)\|(J\d)\|\w+\|\d+")


def _violation(text: str) -> PelanggaranOut:
    rule = next((name for key, name in _RULES if key in text), "Aturan jadwal")
    m = _ASSET.search(text)
    pesan = _CHUNK.sub(r"\1 (\2)", text)
    return PelanggaranOut(aturan=rule, pesan=pesan, aset=m.group(1) if m else None, jam=None)


def _shifted(
    session: Session, base: ScheduleRun, body: DrafIn
) -> tuple[list[Placed], list[Campaign], dict[str, int], int]:
    """Geser kampanye (semua ruasnya) sesuai kode ruas; mengembalikan jumlah kampanye bergeser."""
    items, camps, block_of = _placed(session, base)
    delta: dict[int, int] = {}
    for g in body.geser:
        m = re.fullmatch(r"(J\d)-(\d+)[a-z]?", g.kode)
        if m and g.menit:
            delta.setdefault(int(m.group(2)) - 1, g.menit)
    moved = [
        replace(
            i,
            start=i.start + d,
            end=i.end + d,
            th_start=i.th_start + d,
            th_end=i.th_end + d,
            blend_start=None if i.blend_start is None else i.blend_start + d,
            blend_end=None if i.blend_end is None else i.blend_end + d,
        )
        if (d := delta.get(i.campaign, 0))
        else i
        for i in items
    ]
    new_camps = [
        replace(c, start=c.start + d, end=c.end + d, cip_end=c.cip_end + d)
        if (d := delta.get(c.id, 0))
        else c
        for c in camps
    ]
    return moved, new_camps, block_of, len(delta)


def _outside(items: list[Placed], week_min: int) -> list[str]:
    """Seret manual tidak boleh mengeluarkan kampanye dari minggunya."""
    return [
        f"{i.chunk.key}: di luar minggu ini (menit {i.start}–{i.end})"
        for i in items
        if i.th_start < 0 or i.end > week_min
    ][:5]


def _base(session: Session, run_id: int) -> ScheduleRun:
    run = session.get(ScheduleRun, run_id)
    if run is None:
        raise NotFound(f"Jadwal {run_id} tidak ada")
    return run


def check(session: Session, body: DrafIn) -> CekOut:
    """Periksa jadwal hasil seret dengan semua aturan engine, tanpa menyimpan."""
    base = _base(session, body.dasar_id)
    p = solver_params()
    items, camps, _, _ = _shifted(session, base, body)
    supply, stock = _supply(base), _stock(session, base)
    blocks = _blocks(session, base.week, base.week_start, p)
    found = _outside(items, p.week_min) + violations(items, camps, supply, stock, p, blocks=blocks)
    targets = {
        k: int(v["target"]) for k, v in base.summary.get("kpi", {}).get("per_sku", {}).items()
    }
    kpi = kpis(items, camps, targets, supply, stock, (0, p.week_min), blocks)
    summary = {**base.summary, "kpi": kpi}
    return CekOut(
        pelanggaran=[_violation(x) for x in found[:50]],
        metrik=_metrik(summary, [i.chunk for i in items], len(camps)),
    )


def draft(session: Session, body: DrafIn) -> JadwalVersiOut:
    """Simpan hasil seret sebagai usulan (sumber manual), hanya kalau lolos semua aturan."""
    base = _base(session, body.dasar_id)
    p = solver_params()
    items, camps, block_of, moved = _shifted(session, base, body)
    supply, stock = _supply(base), _stock(session, base)
    blocks = _blocks(session, base.week, base.week_start, p)
    found = _outside(items, p.week_min) + violations(items, camps, supply, stock, p, blocks=blocks)
    if found:
        raise Conflict(f"Draf melanggar {len(found)} aturan, mis. {found[0]}")
    targets = {
        k: int(v["target"]) for k, v in base.summary.get("kpi", {}).get("per_sku", {}).items()
    }
    kpi = kpis(items, camps, targets, supply, stock, (0, p.week_min), blocks)
    active = _active(session, base.week)
    run = _save(
        session,
        week=base.week,
        origin=base.week_start,
        kind="susun_ulang",
        status="usulan",
        reason="manual",
        items=items,
        campaigns=camps,
        block_of=block_of,
        summary={
            "kpi": kpi,
            "manual": True,
            "stok_awal_l": stock,
            "ringkasan": f"Draf manual: {moved} kampanye digeser PPIC; semua aturan terpenuhi.",
            "dibuat": datetime.now(UTC).isoformat(),
        },
        supply=supply,
        locked=base.locked_block,
        parent_id=active.id if active else base.id,
        blocks=blocks,
    )
    return version_out(session, run)


# ---------------------------------------------------------------- telusur asal susu
def _item_codes(items: list[ScheduleItem], camps: list[ScheduleCampaign]) -> dict[int, str]:
    """id(potongan) → kode ruas (sama dengan `_campaigns`)."""
    by_no: dict[int, list[ScheduleItem]] = defaultdict(list)
    for it in items:
        by_no[it.campaign_no].append(it)
    out: dict[int, str] = {}
    for c in camps:
        its = sorted(by_no.get(c.campaign_no, []), key=lambda i: i.start)
        seg_of: list[int] = []
        for k, it in enumerate(its):
            seg_of.append(
                0 if k == 0 else seg_of[-1] + (it.liquid_sku_id != its[k - 1].liquid_sku_id)
            )
        n = (seg_of[-1] + 1) if seg_of else 1
        for it, s in zip(its, seg_of, strict=True):
            out[id(it)] = _kode(c.line_id, c.campaign_no, s, n)
    return out


def milk_sources(
    session: Session, origin: datetime, supply: list[Supply], stock: float
) -> list[Source]:
    """Stok awal + pasokan jadwal + truk yang dipompa di minggu itu, paling lama siap dulu.

    Truk yang sudah dicatat memakai jam selesai pompa & tangki asli (degasser tanpa tangki di
    master, yaitu DG-02 = langsung ke thermizer); truk lain tetap jam susu siap perkiraan saat
    jadwal disusun. Truk lab gagal / tidak datang tidak punya susu.
    """
    end = origin + timedelta(days=7)
    refs = [s.ref for s in supply if s.ref]
    pumped = and_(TruckTrip.degassing_end_time >= origin, TruckTrip.degassing_end_time < end)
    trips = {
        t.delivery_id: t
        for t in session.scalars(
            select(TruckTrip).where(or_(TruckTrip.delivery_id.in_(refs), pumped))
        )
    }
    to_tank = raw_tanks_by_degasser(session)

    def source(t: TruckTrip, at_min: int, liters: float) -> Source | None:
        if t.no_show or t.lab_result == "gagal":
            return None
        if t.degassing_end_time is None:
            return Source(t.delivery_id, t.farm_id, at_min, liters)
        return Source(
            t.delivery_id,
            t.farm_id,
            _minutes(t.degassing_end_time, origin),
            t.received_volume_l or liters,
            tank_id=t.tank_id,
            direct=t.tank_id is None and not to_tank.get(t.degassing_id or ""),
            recorded=True,
        )

    found: list[Source | None] = [Source(None, None, 0, stock)]
    for s in supply:
        trip = trips.pop(s.ref, None)
        found.append(
            source(trip, s.at_min, s.liters)
            if trip
            else Source(s.ref or None, None, s.at_min, s.liters)
        )
    # sisanya dipompa minggu ini tapi tidak ada di pasokan saat jadwal disusun
    found += [source(t, 0, float(t.planned_volume_l)) for t in trips.values()]
    return sorted(
        (s for s in found if s is not None), key=lambda s: (s.ready_min, s.delivery_id or "")
    )


def thermizer_draws(items: list[ScheduleItem], origin: datetime) -> list[tuple[int, int, float]]:
    """Tarikan susu tiap potongan: (menit thermizer mulai, selesai, liter susu segar)."""
    return [
        (
            _minutes(i.thermizer_start, origin),
            max(_minutes(i.thermizer_end, origin), _minutes(i.thermizer_start, origin) + 1),
            i.milk_l,
        )
        for i in items
    ]


def _trace_context(
    session: Session, week: int
) -> tuple[ScheduleRun, JadwalVersiOut, list[Source], list[tuple[int, int, float]], list[str]]:
    run = _active(session, week)
    if run is None:
        raise NotFound(f"Belum ada jadwal berlaku minggu {week}")
    view = version_out(session, run)
    items = list(session.scalars(select(ScheduleItem).where(ScheduleItem.run_id == run.id)))
    camps = list(session.scalars(select(ScheduleCampaign).where(ScheduleCampaign.run_id == run.id)))
    codes = _item_codes(items, camps)
    sources = milk_sources(session, run.week_start, _supply(run), _stock(session, run))
    items.sort(key=lambda i: i.thermizer_start)
    draws = thermizer_draws(items, run.week_start)
    return run, view, sources, draws, [codes[id(i)] for i in items]


def campaign_trace(session: Session, week: int, kode: str) -> JejakKampanyeOut:
    run, view, sources, draws, codes = _trace_context(session, week)
    target = next((c for c in view.kampanye if c.kode == kode), None)
    if target is None:
        raise NotFound(f"Kampanye {kode} tidak ada di jadwal berlaku minggu {week}")
    alloc = allocate(sources, draws, solver_params().week_min)
    shares: dict[int, float] = defaultdict(float)
    for share, code in zip(alloc.shares, codes, strict=True):
        if code == kode:
            for k, liters in share.items():
                shares[k] += liters
    total = sum(shares.values()) or 1.0
    rows = [
        SourceShare(
            delivery_id=sources[k].delivery_id,
            farm_id=sources[k].farm_id,
            siap=run.week_start + timedelta(minutes=sources[k].ready_min)
            if sources[k].delivery_id
            else None,
            volume_l=round(sources[k].volume_l),
            liter=round(liters),
            porsi=liters / total,
            tangki_id=sources[k].tank_id,
            langsung=sources[k].direct,
            tercatat=sources[k].recorded,
        )
        for k, liters in sorted(shares.items(), key=lambda kv: sources[kv[0]].ready_min)
        if liters >= 1
    ]
    return JejakKampanyeOut(
        kampanye=target, nama=view.nama_cairan.get(target.cairan, target.cairan), sumber=rows
    )


def truck_trace(
    session: Session, week: int, delivery_id: str, now: datetime | None
) -> JejakTrukOut:
    run, view, sources, draws, codes = _trace_context(session, week)
    k = next((i for i, s in enumerate(sources) if s.delivery_id == delivery_id), None)
    if k is None:
        raise NotFound(f"Truk {delivery_id} tidak punya susu siap di minggu {week}")
    src = sources[k]
    horizon = solver_params().week_min
    alloc = allocate(sources, draws, horizon)
    per_code: dict[str, float] = defaultdict(float)
    for share, code in zip(alloc.shares, codes, strict=True):
        per_code[code] += share.get(k, 0.0)
    by_code = {c.kode: c for c in view.kampanye}
    uses = [
        PakaiTrukOut(
            kampanye=by_code[code],
            nama=view.nama_cairan.get(by_code[code].cairan, ""),
            liter=round(v),
        )
        for code, v in per_code.items()
        if v >= 1 and code in by_code
    ]
    uses.sort(key=lambda u: u.kampanye.mulai)
    until = horizon
    if now is not None:
        until = max(0, min(horizon, _minutes(now, run.week_start)))
    used_now = sum(a.get(k, 0.0) for a in allocate(sources, draws, until).shares)
    drawn = alloc.windows.get(k)
    target = sum(int(v["target"]) for v in run.summary.get("kpi", {}).get("per_sku", {}).values())
    return JejakTrukOut(
        delivery_id=delivery_id,
        farm_id=src.farm_id or "",
        volume_l=round(src.volume_l),
        siap=run.week_start + timedelta(minutes=src.ready_min),
        tangki_id=src.tank_id,
        langsung=src.direct,
        tercatat=src.recorded,
        dipakai=uses,
        dipakai_mulai=run.week_start + timedelta(minutes=drawn[0]) if drawn else None,
        dipakai_selesai=run.week_start + timedelta(minutes=drawn[1]) if drawn else None,
        sisa_l=max(0, round(src.volume_l - used_now)) if src.ready_min <= until else 0,
        pack_ditahan=sum(u.kampanye.packs for u in uses),
        pack_satu_hari=round(target / 7),
    )
