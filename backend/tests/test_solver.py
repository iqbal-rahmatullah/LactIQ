"""Solver tanpa DB: yang dicek SIFAT jadwal (aturan dipatuhi), bukan jadwal persis."""

from collections import defaultdict
from dataclasses import replace

import pytest

from app.solver.data import Block, Campaign, Params, Placed, Supply
from app.solver.impact import milk_impact
from app.solver.master import FILLER_LINE, LINES, SFP_CIP_MIN, SFP_TANKS, eligible_fillers
from app.solver.metrics import kpis, milk_low_from
from app.solver.plan import WeekPlan, keep_old, level_after, plan_block2, plan_week, replan
from app.solver.split import floor_demands, line_shares, make_chunks
from app.solver.tanks import _quick, assign_tanks
from app.solver.timing import blend_min, filler_min, thermizer_min
from app.solver.validate import RAW_TANK_L, _idle, physical_checks, tank_clashes, violations

P = Params(stage_seconds=3, fix_seconds=3, workers=2, blend_lph=24_000)
TARGETS = {
    "ESL-FC-1000-LOCAL": 60_000,
    "ESL-CH-1000-EXP": 40_000,
    "UHT-FC-200-LOCAL": 100_000,
    "UHT-SK-1000-LOCAL": 20_000,
}
STOCK = 60_000.0
SUPPLY = [Supply(60 * k, 27_500.0, f"T{k:03d}") for k in range(0, 168, 3)]


@pytest.fixture(scope="module")
def week() -> WeekPlan:
    return plan_week(floor_demands(TARGETS, {}, P.floor_fraction), SUPPLY, STOCK, P)


def assert_valid(
    items: list[Placed], campaigns: list[Campaign], supply: list[Supply], stock: float, p: Params
) -> None:
    by_filler: dict[str, list[Placed]] = defaultdict(list)
    for i in items:
        assert i.filler in eligible_fillers(i.chunk.sku_id)
        assert FILLER_LINE[i.filler] == i.chunk.line
        assert i.end - i.start == filler_min(i.chunk, i.filler, p)
        assert i.th_end - i.th_start == thermizer_min(i.chunk)
        assert i.end - i.th_start <= p.sfp_hold_min  # batas diam tangki simpan
        if blend_min(i.chunk, p):
            assert i.blend_start is not None and i.blend_end is not None
            assert i.th_end <= i.blend_start and i.blend_end + p.lag_min <= i.start
        else:
            assert i.th_end + p.lag_min <= i.start
        by_filler[i.filler].append(i)
    for its in by_filler.values():  # 1 filler 1 potongan sekali waktu
        its.sort(key=lambda i: i.start)
        for a, b in zip(its, its[1:], strict=False):
            assert a.end <= b.start
    th = sorted(items, key=lambda i: i.th_start)  # thermizer satu antrean
    for a, b in zip(th, th[1:], strict=False):
        assert a.th_end <= b.th_start
    bl = sorted((i for i in items if i.blend_start is not None), key=lambda i: i.blend_start or 0)
    for a, b in zip(bl, bl[1:], strict=False):
        assert (a.blend_end or 0) <= (b.blend_start or 0)
    camp = {c.id: c for c in campaigns}
    for i in items:
        c = camp[i.campaign]
        assert (c.line, c.liquid) == (i.chunk.line, i.chunk.liquid)
        assert c.start <= i.start and i.end <= c.end
    for c in campaigns:
        assert c.end - c.start <= p.max_campaign_min
        assert c.cip_end - c.end == LINES[c.line].cip_min
    by_line: dict[str, list[Campaign]] = defaultdict(list)
    for c in campaigns:
        by_line[c.line].append(c)
    for cs in by_line.values():  # CIP sterilizer & aseptic tank di antara kampanye satu jalur
        cs.sort(key=lambda c: c.start)
        for a, b in zip(cs, cs[1:], strict=False):
            assert a.cip_end <= b.start
    k = kpis(items, campaigns, TARGETS, supply, stock, (0, p.week_min))
    assert k["susu_terendah_l"] >= 0  # susu di tangki mentah tidak pernah minus
    assert k["tangki_simpan_maks"] <= len(SFP_TANKS)
    # Pemeriksa independen (juga dipakai backtest): jeda ganti produk, langkah awal, keluar
    # aseptic tank, tangki simpan nyata, kampanye kosong.
    assert violations(items, campaigns, supply, stock, p) == []


def test_rencana_minggu_patuh_aturan(week: WeekPlan) -> None:
    assert week.items
    assert_valid(week.items, week.campaigns, SUPPLY, STOCK, P)
    done: dict[str, int] = defaultdict(int)
    for i in week.items:
        done[i.chunk.sku_id] += i.chunk.packs
        assert week.block_of[i.chunk.key] in (1, 2)
        if week.block_of[i.chunk.key] == 1:
            assert i.end <= P.block1_min
    for sku, packs in done.items():
        assert packs <= TARGETS[sku]
    assert sum(done.values()) + sum(week.unscheduled.values()) == sum(TARGETS.values())
    for blk in ("blok1", "blok2"):
        stats = week.stats[blk]
        assert isinstance(stats, dict)
        if stats["potongan"]:  # jadwal awal selalu lolos cek CP-SAT
            assert stats["greedy_sah"] is True


def test_boleh_maju_mengisi_blok_1(week: WeekPlan) -> None:
    b1 = sum(i.chunk.packs for i in week.items if week.block_of[i.chunk.key] == 1)
    floor = sum(d.floor_packs for d in floor_demands(TARGETS, {}, P.floor_fraction))
    assert b1 > floor  # susu & mesin longgar → order blok 2 dimajukan, tidak berhenti di 3/7


def test_susu_berlimpah_semua_target_masuk(week: WeekPlan) -> None:
    assert week.unscheduled == {}


def test_tangki_simpan_tidak_dipakai_dobel(week: WeekPlan) -> None:
    tanks = assign_tanks(week.items)
    by_tank: dict[str, list[Placed]] = defaultdict(list)
    for i in week.items:
        by_tank[tanks[i.chunk.key]].append(i)
    cap = {t.id: t for t in SFP_TANKS}
    for tank, its in by_tank.items():
        its.sort(key=lambda i: i.th_start)
        for a, b in zip(its, its[1:], strict=False):
            assert a.end + SFP_CIP_MIN <= b.th_start  # kosong + CIP sebelum diisi lagi
        for i in its:
            assert cap[tank].capacity_l >= i.chunk.liters
            assert cap[tank].skim_ok or i.chunk.flavor != "SK"


def test_susun_ulang_membekukan_yang_segera_jalan(week: WeekPlan) -> None:
    now = 30 * 60
    late = [replace(s, at_min=s.at_min + 240) if s.at_min >= now else s for s in SUPPLY]
    level = level_after(STOCK, late, week.items, now)
    caps = dict(TARGETS)
    sol, untouched = replan(week.items, week.campaigns, week.block_of, now, level, late, caps, P)
    old = {i.chunk.key: i for i in week.items}
    frozen = [  # sudah jalan / tangki sudah diisi → tidak boleh berubah
        i
        for i in week.items
        if week.block_of[i.chunk.key] == 1 and (i.start < now or i.th_start < now)
    ]
    new = {i.chunk.key: i for i in sol.items}
    for f in frozen:
        assert (new[f.chunk.key].start, new[f.chunk.key].filler) == (f.start, f.filler)
    for i in sol.items:
        assert i.end <= P.block1_min
        if i.chunk.key not in {f.chunk.key for f in frozen}:
            assert i.th_start >= now
    assert all(u.chunk.key in old for u in untouched)
    assert_valid(sol.items, sol.campaigns, late, STOCK, P)


def test_dampak_susu(week: WeekPlan) -> None:
    now = 120
    level = level_after(STOCK, SUPPLY, week.items, now)
    same = milk_impact(week.items, now, level, SUPPLY, SUPPLY, P.freeze_min)
    assert same.status == "aman"
    gone = [s for s in SUPPLY if s.at_min < now]
    short = milk_impact(week.items, now, level, gone, SUPPLY, P.freeze_min)
    assert short.status == "mundur" and short.affected and short.short_l > 0
    early = [replace(s, at_min=s.at_min - 60) if s.at_min >= 1000 else s for s in SUPPLY]
    ahead = milk_impact(week.items, now, level, early, SUPPLY, P.freeze_min)
    assert ahead.status == "maju" and ahead.gain_min == 60


def test_pembagian_jalur_dan_lantai() -> None:
    shares = line_shares("UHT-FC-250-LOCAL")
    assert shares == pytest.approx({"J4": 30 / 78, "J5": 48 / 78})
    assert line_shares("ESL-FC-320-LOCAL") == {"J1": 1.0}
    assert line_shares("UHT-SK-1000-LOCAL") == {"J4": 1.0}
    (d,) = floor_demands({"ESL-FC-1000-LOCAL": 100}, {"ESL-FC-1000-LOCAL": 10}, 3 / 7)
    assert d.floor_packs == 10 + round(90 * 3 / 7)  # hasil mundur semua wajib + 3/7 sisanya
    chunks = make_chunks(floor_demands(TARGETS, {}, 3 / 7), 30_000, split_floor=True)
    assert all(c.liters <= 30_000 for c in chunks)
    by_sku: dict[str, int] = defaultdict(int)
    for c in chunks:
        by_sku[c.sku_id] += c.packs
    assert dict(by_sku) == TARGETS
    groups: dict[tuple[str, str], list[int]] = defaultdict(list)
    for c in chunks:
        groups[c.group].append(c.order)
    for orders in groups.values():
        assert sorted(orders) == list(range(len(orders)))


def test_susun_ulang_blok1_dan_blok2_tanpa_potongan_ganda(week: WeekPlan) -> None:
    """Potongan blok 2 yang dimajukan ke blok 1 tidak boleh muncul lagi di blok 2 (kunci unik,
    susu tidak ditarik dua kali)."""
    now = 20 * 60
    early = [replace(s, at_min=s.at_min - 60) if s.at_min >= now else s for s in SUPPLY]
    level = level_after(STOCK, early, week.items, now)
    sol, _ = replan(week.items, week.campaigns, week.block_of, now, level, early, TARGETS, P)
    old_b2 = [i for i in week.items if week.block_of[i.chunk.key] == 2]
    demands = floor_demands(TARGETS, {}, P.floor_fraction)
    b2 = plan_block2(
        demands, early, STOCK, P, sol.items, sol.campaigns, old=(old_b2, week.campaigns)
    )
    keys = [i.chunk.key for i in sol.items + b2.items]
    assert len(keys) == len(set(keys))
    done: dict[str, int] = defaultdict(int)
    for i in sol.items + b2.items:
        done[i.chunk.sku_id] += i.chunk.packs
    assert all(done[k] <= v for k, v in TARGETS.items())
    assert milk_low_from(sol.items + b2.items, early, now, max(0.0, level)) >= 0


def test_pemeriksa_batas_fisik_susu_mentah(week: WeekPlan) -> None:
    """Batas yang belum dimodelkan tetap terukur: isi tangki mentah & umur susu (FIFO)."""
    c = week.items[0]
    late_draw = replace(c, th_start=13 * 60, th_end=13 * 60 + 30)
    out = physical_checks([late_draw], [Supply(0, 250_000.0)], 0.0)
    assert out["susu_mentah_puncak_l"] == 250_000 > RAW_TANK_L
    assert out["jam_di_atas_kapasitas_mentah"] == 13.0
    assert out["umur_susu_mentah_maks_jam"] == 13.0
    assert out["susu_diam_lebih_12_jam_l"] == round(c.chunk.milk_l)
    first = week.items[0]
    wrong = next(f for f in FILLER_LINE if f not in eligible_fillers(first.chunk.sku_id))
    assert violations([replace(first, filler=wrong)], week.campaigns, SUPPLY, STOCK, P)


def test_tangki_simpan_dicari_ulang_kalau_cara_cepat_bentrok(week: WeekPlan) -> None:
    """SFP-13..15 penuh saat K mulai → K masuk tangki Skim; saat S12 (Skim) datang, 12 tangki
    Skim terisi padahal SFP-15 sudah bebas. Penugasan pasti (CP-SAT) menukar A3 dan K."""
    base = week.items[0]

    def item(key: str, flavor: str, s: int, e: int) -> Placed:
        chunk = replace(base.chunk, key=key, flavor=flavor)
        return replace(base, chunk=chunk, th_start=s, start=s, end=e - SFP_CIP_MIN)

    items = [item("A1", "FC", 0, 1000), item("A2", "FC", 0, 1000), item("A3", "FC", 0, 100)]
    items += [item("K", "FC", 10, 1000)]
    items += [item(f"S{n}", "SK", 20, 1000) for n in range(11)] + [item("S12", "SK", 200, 1000)]
    assert _quick(items, [], {})[1] > 0
    assert tank_clashes(items) == 0


def test_usulan_tidak_lebih_buruk_dari_jadwal_lama_yang_masih_sah(week: WeekPlan) -> None:
    now = 2 * 60  # sebelum sebagian besar produksi minggu sintetis ini
    early = [replace(s, at_min=max(now, s.at_min - 60)) if s.at_min >= now else s for s in SUPPLY]
    raw = level_after(STOCK, early, week.items, now)
    fewer = week.items[:-1]
    assert keep_old(week.items, fewer, early, now, raw)  # susu lebih awal: jadwal lama tetap sah
    assert not keep_old(week.items, week.items, early, now, raw)
    gone = [s for s in SUPPLY if s.at_min < now]  # truk sisa hilang: jadwal lama tidak sah
    assert not keep_old(week.items, fewer, gone, now, level_after(STOCK, gone, week.items, now))


def test_minggu_tidak_kalah_dari_jadwal_awal(week: WeekPlan) -> None:
    guard = week.stats["pengaman"]
    assert isinstance(guard, dict)
    packs = sum(i.chunk.packs for i in week.items)
    assert packs >= guard.get("jadwal_awal_pack", 0)


def test_filler_berhenti_potongan_dijeda_lainnya_tidak_mulai(week: WeekPlan) -> None:
    """Downtime: potongan yang sedang jalan dijeda (mundur); filler itu tidak dipakai selama
    berhenti; potongan lain pindah ke filler pasangan atau mundur."""
    b1 = [i for i in week.items if week.block_of[i.chunk.key] == 1 and i.start > 120]
    running = min(b1, key=lambda i: i.start)
    now = running.start + 10
    blocks = [Block(running.filler, now, now + 90, running.filler)]
    level = level_after(STOCK, SUPPLY, week.items, now)
    sol, _ = replan(
        week.items, week.campaigns, week.block_of, now, level, SUPPLY, TARGETS, P, blocks=blocks
    )
    assert violations(sol.items, sol.campaigns, SUPPLY, STOCK, P, blocks=blocks) == []
    paused = next(i for i in sol.items if i.chunk.key == running.chunk.key)
    assert (paused.start, paused.end) == (running.start, running.end + 90)
    assert not any(i.filler == running.filler and now <= i.start < now + 90 for i in sol.items)
    assert not keep_old(week.items, sol.items, SUPPLY, now, level, blocks)  # jadwal lama tak sah


def test_jalur_berhenti_lama_boleh_pindah_jalur(week: WeekPlan) -> None:
    """Sterilizer berhenti lama: potongan ESL yang belum mulai boleh pindah ke jalur ESL lain."""
    esl = sorted(
        (i for i in week.items if i.chunk.line == "J1" and week.block_of[i.chunk.key] == 1),
        key=lambda i: i.start,
    )
    now = max(0, esl[0].start - 5)
    blocks = [Block("J1", now, now + 10 * 60, "ST-01")]
    level = level_after(STOCK, SUPPLY, week.items, now)
    sol, _ = replan(
        week.items, week.campaigns, week.block_of, now, level, SUPPLY, TARGETS, P, blocks=blocks
    )
    assert violations(sol.items, sol.campaigns, SUPPLY, STOCK, P, blocks=blocks) == []
    restart = now + 10 * 60 + LINES["J1"].cip_min
    assert not any(i.chunk.line == "J1" and now <= i.start < restart for i in sol.items)
    moved = [i for i in sol.items if i.chunk.alt_of is not None]
    assert moved and all(i.chunk.line == "J2" for i in moved)
    keys = [i.chunk.alt_of or i.chunk.key for i in sol.items]
    assert len(keys) == len(set(keys))  # asal & alternatifnya tidak dijadwalkan dua-duanya


def test_pemeriksa_jalur_menganggur_di_tengah_kampanye(week: WeekPlan) -> None:
    a = week.items[0]
    b = replace(a, chunk=replace(a.chunk, key="B"), start=a.end + 200, end=a.end + 260)
    assert _idle([a, b], P)  # 200 mnt menganggur → aseptic tank kosong → wajib CIP
    c = replace(b, start=a.end + 45, end=a.end + 100)
    assert not _idle([a, c], P)
