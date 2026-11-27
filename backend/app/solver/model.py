"""Model CP-SAT: potongan → filler + jam, dalam slot kampanye per (jalur, produk cair).

Aturan keras: 1 filler 1 potongan sekali waktu; urutan tetap dalam grup + ganti ukuran/market
(juga dari potongan beku terakhir di filler itu); kampanye ≤ batas jam, langkah awal filler, CIP
sterilizer/aseptic tank di antara kampanye satu jalur; jalur tidak menganggur > `idle_max_min` di
dalam kampanye (aseptic tank kosong = wajib CIP); susu di tangki mentah ≥ 0; thermizer &
premix/mixing satu antrean; ≤ 15 tangki simpan terpakai (termasuk CIP 80 mnt); batas diam tangki
simpan; aset berhenti (downtime) tidak dipakai selama berhenti.

Tahap 1: pack terbanyak (wajib bobot 2, boleh maju bobot 1).
Tahap 2: pack dikunci; min kampanye (CIP) + SKU tersebar ke 2 filler + jam selesai (+ geser).
"""

from collections import defaultdict
from dataclasses import dataclass, field
from typing import Any

from ortools.sat.python import cp_model

from app.solver.data import Campaign, Chunk, Placed, Problem
from app.solver.master import (
    CHANGE_VARIANT_MIN,
    FILLER_LINE,
    LINES,
    SFP_CIP_MIN,
    SFP_TANKS,
    STARTUP_MIN,
)
from app.solver.timing import (
    blend_min,
    change_min,
    filler_min,
    group_slots,
    groups_of,
    thermizer_min,
)

W_SPREAD = 2_000


@dataclass
class Slot:
    line: str
    liquid: str
    idx: int
    present: Any  # BoolVar, atau True untuk kampanye yang dibekukan
    start: Any
    end: Any
    fixed_id: int | None = None  # id kampanye beku yang boleh diperpanjang


@dataclass
class Vars:
    model: Any
    pres: dict[str, Any] = field(default_factory=dict)
    start: dict[str, Any] = field(default_factory=dict)
    end: dict[str, Any] = field(default_factory=dict)
    ts: dict[str, Any] = field(default_factory=dict)
    bs: dict[str, Any] = field(default_factory=dict)
    on: dict[tuple[str, str], Any] = field(default_factory=dict)
    asg: dict[tuple[str, int], Any] = field(default_factory=dict)
    slots: dict[tuple[str, str], list[Slot]] = field(default_factory=dict)
    packs_w: Any = 0
    n_campaigns: Any = 0


def build(pb: Problem, stage: int, lock: int | None = None) -> Vars:
    """Variabel tahap 1 dibuat lebih dulu dengan urutan tetap, jadi solusi lengkap tahap 1 bisa
    langsung dipakai sebagai petunjuk (hint) untuk awalan variabel tahap 2."""
    m = cp_model.CpModel()
    v = Vars(model=m)
    p, h, t0 = pb.params, pb.horizon, pb.t0
    fl_iv: dict[str, list[Any]] = defaultdict(list)
    th_iv: list[Any] = []
    bl_iv: list[Any] = []
    sfp_iv: list[Any] = []
    r_t: list[Any] = [t0]
    r_d: list[int] = [round(pb.level0)]
    r_a: list[Any] = [True]
    for sp in pb.supply:
        if t0 <= sp.at_min <= h:
            r_t.append(sp.at_min)
            r_d.append(round(sp.liters))
            r_a.append(True)

    for fx in pb.fixed:
        fl_iv[fx.filler].append(m.new_fixed_size_interval_var(fx.start, fx.end - fx.start, ""))
        if fx.th_end > t0:
            th_iv.append(m.new_fixed_size_interval_var(fx.th_start, fx.th_end - fx.th_start, ""))
        if fx.blend_start is not None and fx.blend_end is not None and fx.blend_end > t0:
            bl_iv.append(
                m.new_fixed_size_interval_var(fx.blend_start, fx.blend_end - fx.blend_start, "")
            )
        if fx.end + SFP_CIP_MIN > t0:
            sfp_iv.append(
                m.new_fixed_size_interval_var(fx.th_start, fx.end + SFP_CIP_MIN - fx.th_start, "")
            )
        if fx.th_start >= t0:
            r_t.append(fx.th_start)
            r_d.append(-round(fx.chunk.milk_l))
            r_a.append(True)
    for blk in pb.blocked:  # aset berhenti (jalur ada di _campaigns)
        lo, hi = max(blk.start, t0), min(blk.end, h)
        if hi <= lo:
            continue
        if blk.resource in FILLER_LINE:
            fl_iv[blk.resource].append(m.new_fixed_size_interval_var(lo, hi - lo, ""))
        elif blk.resource == "TH":
            th_iv.append(m.new_fixed_size_interval_var(lo, hi - lo, ""))
        elif blk.resource.startswith("SFP-"):
            sfp_iv.append(m.new_fixed_size_interval_var(lo, hi - lo, ""))
    last_fixed: dict[str, Placed] = {}  # ganti ukuran/market dari potongan beku terakhir
    for fx in pb.fixed:
        if fx.filler not in last_fixed or fx.end > last_fixed[fx.filler].end:
            last_fixed[fx.filler] = fx

    for c in pb.chunks:
        k = c.key
        pres = m.new_bool_var(f"p[{k}]")
        s = m.new_int_var(t0, h, f"s[{k}]")
        e = m.new_int_var(t0, h, f"e[{k}]")
        ons = []
        for f in c.fillers:
            b = m.new_bool_var(f"x[{k},{f}]")
            d = filler_min(c, f, p)
            fl_iv[f].append(m.new_optional_fixed_size_interval_var(s, d, b, ""))
            m.add(e == s + d).only_enforce_if(b)
            free_from = pb.filler_free.get(f, t0)
            if free_from > t0:
                m.add(s >= free_from).only_enforce_if(b)
            lf = last_fixed.get(f)
            if lf is not None and lf.chunk.group == c.group:
                m.add(s >= lf.end + change_min(lf.chunk, c)).only_enforce_if(b)
            ons.append(b)
            v.on[(k, f)] = b
        m.add(sum(ons) == pres)
        if c.prep is not None:  # produk sudah di tangki simpan: tanpa susu & thermizer lagi
            th_s, th_e, b_s, b_e = c.prep
            ready = (b_e if b_e is not None else th_e) + p.lag_min
            m.add(s >= ready).only_enforce_if(pres)
            m.add(e - th_s <= p.sfp_hold_min).only_enforce_if(pres)
            size_ = m.new_int_var(0, h + SFP_CIP_MIN - th_s, "")
            sfp_iv.append(m.new_optional_interval_var(th_s, size_, e + SFP_CIP_MIN, pres, ""))
            if c.alt_of is None and th_e > t0:  # alternatif jalur: selang yang sama, sekali saja
                th_iv.append(m.new_fixed_size_interval_var(th_s, th_e - th_s, ""))
            if c.alt_of is None and b_s is not None and b_e is not None and b_e > t0:
                bl_iv.append(m.new_fixed_size_interval_var(b_s, b_e - b_s, ""))
            v.pres[k], v.start[k], v.end[k] = pres, s, e
            v.ts[k] = m.new_constant(th_s)
            continue
        tdur, bdur = thermizer_min(c), blend_min(c, p)
        ts = m.new_int_var(t0, h, f"ts[{k}]")
        th_iv.append(m.new_optional_fixed_size_interval_var(ts, tdur, pres, ""))
        if bdur:
            bs = m.new_int_var(t0, h, f"bs[{k}]")
            bl_iv.append(m.new_optional_fixed_size_interval_var(bs, bdur, pres, ""))
            m.add(bs >= ts + tdur).only_enforce_if(pres)
            m.add(bs + bdur + p.lag_min <= s).only_enforce_if(pres)
            v.bs[k] = bs
        else:
            m.add(ts + tdur + p.lag_min <= s).only_enforce_if(pres)
        m.add(e - ts <= p.sfp_hold_min).only_enforce_if(pres)
        sfp_size = m.new_int_var(0, h + SFP_CIP_MIN - t0, "")
        sfp_iv.append(m.new_optional_interval_var(ts, sfp_size, e + SFP_CIP_MIN, pres, ""))
        r_t.append(ts)
        r_d.append(-round(c.milk_l))
        r_a.append(pres)
        v.pres[k], v.start[k], v.end[k], v.ts[k] = pres, s, e, ts

    keys = {c.key for c in pb.chunks}
    for c in pb.chunks:  # alternatif jalur: paling banyak satu dari asal & alternatifnya
        if c.alt_of is not None and c.alt_of in keys:
            m.add(v.pres[c.key] + v.pres[c.alt_of] <= 1)
    for ivs in fl_iv.values():
        m.add_no_overlap(ivs)
    m.add_no_overlap(th_iv)
    if bl_iv:
        m.add_no_overlap(bl_iv)
    m.add_cumulative(sfp_iv, [1] * len(sfp_iv), len(SFP_TANKS))
    m.add_reservoir_constraint_with_active(r_t, r_d, r_a, 0, 10**12)

    _campaigns(pb, v)

    v.packs_w = sum(c.packs * c.weight * v.pres[c.key] for c in pb.chunks)
    new_slots_present = [
        sl.present for sls in v.slots.values() for sl in sls if sl.fixed_id is None
    ]
    v.n_campaigns = sum(new_slots_present)
    if stage == 1:
        m.maximize(v.packs_w)
        return v
    # ---- tahap 2: variabel tambahan dibuat paling akhir (awalan tetap sama dengan tahap 1)
    spread: list[Any] = []
    by_sku_filler: dict[tuple[str, str, str], list[Any]] = defaultdict(list)
    for (k, f), b in v.on.items():
        c = _chunk(pb, k)
        by_sku_filler[(c.sku_id, c.line, f)].append(b)
    for bs_ in by_sku_filler.values():
        y = m.new_bool_var("")
        m.add_max_equality(y, bs_)
        spread.append(y)
    dev: list[Any] = []
    for c in pb.chunks:
        old = pb.old_start.get(c.key)
        if old is not None:
            gap = m.new_int_var(0, h, "")
            m.add_abs_equality(gap, v.start[c.key] - old)
            dev.append(gap * (20 if c.key in pb.soft_frozen else 1))
    m.add(v.packs_w >= (lock or 0))
    m.minimize(
        p.campaign_weight * v.n_campaigns
        + W_SPREAD * sum(spread)
        + sum(v.end[c.key] for c in pb.chunks)
        + p.dev_weight * sum(dev)
    )
    return v


def _chunk(pb: Problem, key: str) -> Chunk:
    for c in pb.chunks:
        if c.key == key:
            return c
    raise KeyError(key)


def _campaigns(pb: Problem, v: Vars) -> None:
    m, p, h, t0 = v.model, pb.params, pb.horizon, pb.t0
    line_iv: dict[str, list[Any]] = defaultdict(list)
    groups = groups_of(pb.chunks)
    extendable = set()
    for g, cs in groups.items():
        line, liquid = g
        cip = LINES[line].cip_min
        slots: list[Slot] = []
        for fc in sorted(
            (x for x in pb.fixed_campaigns if (x.line, x.liquid) == g), key=lambda x: x.start
        ):
            ce = m.new_int_var(fc.end, max(fc.end, min(h, fc.start + p.max_campaign_min)), "")
            slots.append(Slot(line, liquid, len(slots), True, fc.start, ce, fixed_id=fc.id))
            extendable.add(fc.id)
        lb = max(t0, pb.line_free.get(line, t0))
        first_new = len(slots)
        for _ in range(max(group_slots(cs, p), pb.min_slots.get(g, 0))):
            sp = m.new_bool_var("")
            cs_ = m.new_int_var(lb, h, "")
            ce_ = m.new_int_var(lb, h, "")
            m.add(ce_ - cs_ <= p.max_campaign_min)
            m.add(ce_ >= cs_)
            slots.append(Slot(line, liquid, len(slots), sp, cs_, ce_))
        for sa, sb in zip(slots[first_new:], slots[first_new + 1 :], strict=False):
            m.add_implication(sb.present, sa.present)
            m.add(sa.end + cip <= sb.start).only_enforce_if(sb.present)
        for c in cs:
            lits = []
            for sl in slots:
                a_ = m.new_bool_var("")
                v.asg[(c.key, sl.idx)] = a_
                if sl.fixed_id is None:
                    m.add_implication(a_, sl.present)
                m.add(v.start[c.key] >= sl.start + STARTUP_MIN).only_enforce_if(a_)
                m.add(v.end[c.key] <= sl.end).only_enforce_if(a_)
                lits.append(a_)
            m.add(sum(lits) == v.pres[c.key])
        for sl in slots[first_new:]:
            m.add(sl.present <= sum(v.asg[(c.key, sl.idx)] for c in cs))
        for i, a in enumerate(cs):
            for b in cs[i + 1 :]:
                for ka in range(1, len(slots)):
                    for kb in range(ka):
                        m.add_implication(v.asg[(a.key, ka)], v.asg[(b.key, kb)].Not())
                for f in set(a.fillers) & set(b.fillers):
                    m.add(v.start[b.key] >= v.end[a.key] + change_min(a, b)).only_enforce_if(
                        [v.on[(a.key, f)], v.on[(b.key, f)]]
                    )
                if a.liquid != b.liquid:  # aseptic tank 1 produk: kedua filler pindah rasa bersama
                    m.add(v.start[b.key] >= v.end[a.key] + CHANGE_VARIANT_MIN).only_enforce_if(
                        [v.pres[a.key], v.pres[b.key]]
                    )
        _flavor_rules(pb, v, cs, slots)
        _no_idle(pb, v, cs, slots)
        for sl in slots:
            size = m.new_int_var(0, h + cip, "")
            if sl.fixed_id is None:
                line_iv[line].append(
                    m.new_optional_interval_var(sl.start, size, sl.end + cip, sl.present, "")
                )
            else:
                line_iv[line].append(m.new_interval_var(sl.start, size, sl.end + cip, ""))
        v.slots[g] = slots
    for fc in pb.fixed_campaigns:
        if fc.id not in extendable and fc.cip_end > t0:
            line_iv[fc.line].append(
                m.new_fixed_size_interval_var(fc.start, fc.cip_end - fc.start, "")
            )
    for blk in pb.blocked:  # jalur berhenti: jalan lagi setelah CIP sterilizer & aseptic tank
        if blk.resource in LINES and blk.end > t0:
            bs_ = max(blk.start, t0)
            be_ = blk.end + LINES[blk.resource].cip_min
            line_iv[blk.resource].append(m.new_fixed_size_interval_var(bs_, be_ - bs_, ""))
    for ivs in line_iv.values():
        m.add_no_overlap(ivs)


def _flavor_rules(pb: Problem, v: Vars, cs: list[Chunk], slots: list[Slot]) -> None:
    """Satu kampanye: Full Cream lalu paling banyak SATU rasa (Cokelat ↔ Stroberi wajib CIP).
    Kembali dari rasa ke Full Cream dicegah di `_no_idle` (rantai urutan)."""
    m = v.model
    members: dict[int, list[Placed]] = defaultdict(list)
    for fx in pb.fixed:
        members[fx.campaign].append(fx)
    for sl in slots:
        fixed_fl = (
            {fx.chunk.flavor for fx in members.get(sl.fixed_id, [])} if sl.fixed_id else set()
        )
        has = {}
        for f in ("CH", "ST"):
            lits = [v.asg[(c.key, sl.idx)] for c in cs if c.flavor == f]
            if f in fixed_fl:
                has[f] = 1
            elif lits:
                b = m.new_bool_var("")
                m.add(sum(lits) <= len(lits) * b)
                has[f] = b
            else:
                has[f] = 0
        if not isinstance(has["CH"], int) or not isinstance(has["ST"], int):
            m.add(has["CH"] + has["ST"] <= 1)
        for c in cs:  # pindah rasa dari potongan beku kampanye yang diperpanjang
            for fx in members.get(sl.fixed_id, []) if sl.fixed_id else []:
                if fx.chunk.liquid != c.liquid:
                    m.add(v.start[c.key] >= fx.end + CHANGE_VARIANT_MIN).only_enforce_if(
                        v.asg[(c.key, sl.idx)]
                    )


def _no_idle(pb: Problem, v: Vars, cs: list[Chunk], slots: list[Slot]) -> None:
    """Aseptic tank tidak boleh kosong di tengah kampanye (CIP_EMPTY): tiap potongan (urutan tetap)
    mulai paling lambat `idle_max_min` setelah semua potongan sebelumnya di kampanye yang sama
    selesai. Rantai per grup: slot (+1, 0 = belum ada) & akhir terjauh potongan yang ada."""
    m, h, gap = v.model, pb.horizon, pb.params.idle_max_min
    init_slot, init_max, init_flav = 0, 0, 0
    fixed_slots = [sl for sl in slots if sl.fixed_id is not None]
    if fixed_slots:  # kampanye beku terakhir grup ini boleh diperpanjang
        last = fixed_slots[-1]
        its = [fx for fx in pb.fixed if fx.campaign == last.fixed_id]
        if its:
            init_slot, init_max = last.idx + 1, max(fx.end for fx in its)
            init_flav = int(any(fx.chunk.flavored for fx in its))
    top = max(h, init_max)
    n = len(slots)
    prev_slot: Any = m.new_constant(init_slot)
    prev_max: Any = m.new_constant(init_max)
    prev_flav: Any = m.new_constant(init_flav)  # potongan terakhir kampanye ini sudah rasa
    prev_liquid = None
    for c in cs:
        k, pres = c.key, v.pres[c.key]
        # awal ruas produk cair baru (pindah rasa): + jeda ganti varian
        allow = gap + (CHANGE_VARIANT_MIN if prev_liquid not in (None, c.liquid) else 0)
        prev_liquid = c.liquid
        z = m.new_int_var(0, n, "")
        m.add(z == sum((sl.idx + 1) * v.asg[(k, sl.idx)] for sl in slots))
        eq = m.new_bool_var("")
        m.add(z == prev_slot).only_enforce_if(eq)
        m.add(z != prev_slot).only_enforce_if(eq.Not())
        same = m.new_bool_var("")
        m.add_bool_and([eq, pres]).only_enforce_if(same)
        m.add_bool_or([eq.Not(), pres.Not()]).only_enforce_if(same.Not())
        m.add(v.start[k] <= prev_max + allow).only_enforce_if(same)
        if not c.flavored:  # rasa → Full Cream di kampanye yang sama wajib CIP
            m.add(prev_flav == 0).only_enforce_if(same)
        new_flav = m.new_int_var(0, 1, "")
        m.add(new_flav == int(c.flavored)).only_enforce_if(pres)
        m.add(new_flav == prev_flav).only_enforce_if(pres.Not())
        y = m.new_int_var(0, top, "")
        m.add(y == prev_max).only_enforce_if(same)
        m.add(y == 0).only_enforce_if(same.Not())
        mx = m.new_int_var(0, top, "")
        m.add_max_equality(mx, [v.end[k], y])
        new_max = m.new_int_var(0, top, "")
        m.add(new_max == mx).only_enforce_if(pres)
        m.add(new_max == prev_max).only_enforce_if(pres.Not())
        new_slot = m.new_int_var(0, n, "")
        m.add(new_slot == z).only_enforce_if(pres)
        m.add(new_slot == prev_slot).only_enforce_if(pres.Not())
        prev_slot, prev_max, prev_flav = new_slot, new_max, new_flav


def fix_to(v: Vars, pb: Problem, placed: dict[str, Placed], slot: dict[str, int]) -> None:
    """Kunci variabel ke jadwal awal (untuk mengecek jadwal awal sah + mendapat solusi lengkap)."""
    m = v.model
    for c in pb.chunks:
        pl = placed.get(c.key)
        if pl is None:
            m.add(v.pres[c.key] == 0)
            continue
        m.add(v.pres[c.key] == 1)
        m.add(v.on[(c.key, pl.filler)] == 1)
        m.add(v.start[c.key] == pl.start)
        m.add(v.ts[c.key] == pl.th_start)
        if c.key in v.bs and pl.blend_start is not None:
            m.add(v.bs[c.key] == pl.blend_start)
        m.add(v.asg[(c.key, slot[c.key])] == 1)


def extract(pb: Problem, v: Vars, sv: Any) -> tuple[list[Placed], list[Campaign]]:
    """Baca jadwal dari solver. Jam kampanye dirapatkan ke potongan di dalamnya."""
    p = pb.params
    members: dict[tuple[str, str, int], list[Placed]] = defaultdict(list)
    fixed_id_of: dict[tuple[str, str, int], int] = {}
    for g, slots in v.slots.items():
        for sl in slots:
            if sl.fixed_id is not None:
                fixed_id_of[(g[0], g[1], sl.idx)] = sl.fixed_id
    for c in pb.chunks:
        if not sv.boolean_value(v.pres[c.key]):
            continue
        f = next(f for f in c.fillers if sv.boolean_value(v.on[(c.key, f)]))
        s = sv.value(v.start[c.key])
        if c.prep is not None:
            ts, te, bs, be = c.prep
        else:
            ts = sv.value(v.ts[c.key])
            te = ts + thermizer_min(c)
            bs = sv.value(v.bs[c.key]) if c.key in v.bs else None
            be = None if bs is None else bs + blend_min(c, p)
        idx = next(sl.idx for sl in v.slots[c.group] if sv.boolean_value(v.asg[(c.key, sl.idx)]))
        members[(*c.group, idx)].append(
            Placed(c, f, s, s + filler_min(c, f, p), ts, te, bs, be, -1)
        )
    return assemble(pb, members, fixed_id_of)


def assemble(
    pb: Problem,
    members: dict[tuple[str, str, int], list[Placed]],
    fixed_id_of: dict[tuple[str, str, int], int],
) -> tuple[list[Placed], list[Campaign]]:
    """Gabungkan potongan baru + yang dibekukan menjadi daftar potongan & kampanye bernomor."""
    fixed_by_campaign: dict[int, list[Placed]] = defaultdict(list)
    for fx in pb.fixed:
        fixed_by_campaign[fx.campaign].append(fx)
    known = {c.id: c for c in pb.fixed_campaigns}
    items: list[Placed] = []
    campaigns: list[Campaign] = []
    used_fixed: set[int] = set()
    entries: list[tuple[str, str, list[Placed], Campaign | None]] = []
    for key, its in members.items():
        fid = fixed_id_of.get(key)
        base = known.get(fid) if fid is not None else None
        if fid is not None:
            used_fixed.add(fid)
            its = its + fixed_by_campaign.get(fid, [])
        entries.append((key[0], key[1], its, base))
    for fid, its in fixed_by_campaign.items():
        if fid not in used_fixed:
            entries.append((*its[0].chunk.group, its, known.get(fid)))
    for line, liquid, its, base in sorted(entries, key=lambda e: min(i.start for i in e[2])):
        cid = len(campaigns)
        start = min(i.start for i in its) - STARTUP_MIN
        end = max(i.end for i in its)
        if base is not None:
            start = min(start, base.start)
            end = max(end, base.end)
        campaigns.append(Campaign(cid, line, liquid, start, end, end + LINES[line].cip_min))
        for i in its:
            items.append(
                Placed(
                    i.chunk,
                    i.filler,
                    i.start,
                    i.end,
                    i.th_start,
                    i.th_end,
                    i.blend_start,
                    i.blend_end,
                    cid,
                )
            )
    items.sort(key=lambda i: (i.start, i.filler))
    return items, campaigns
