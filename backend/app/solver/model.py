"""Model CP-SAT: potongan → filler + jam, dalam slot kampanye per (jalur, produk cair).

Aturan keras: 1 filler 1 potongan sekali waktu; urutan tetap dalam grup + ganti ukuran/market;
kampanye ≤ batas jam, langkah awal filler, CIP sterilizer/aseptic tank di antara kampanye satu
jalur; susu di tangki mentah ≥ 0; thermizer & premix/mixing satu antrean; ≤ 15 tangki simpan
terpakai (termasuk CIP 80 mnt); batas diam tangki simpan.

Tahap 1: pack terbanyak (wajib bobot 2, boleh maju bobot 1).
Tahap 2: pack dikunci; min kampanye (CIP) + SKU tersebar ke 2 filler + jam selesai (+ geser).
"""

from collections import defaultdict
from dataclasses import dataclass, field
from typing import Any

from ortools.sat.python import cp_model

from app.solver.data import Campaign, Chunk, Placed, Problem
from app.solver.master import LINES, SFP_CIP_MIN, SFP_TANKS, STARTUP_MIN
from app.solver.timing import blend_min, change_min, filler_min, groups_of, new_slots, thermizer_min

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
            ons.append(b)
            v.on[(k, f)] = b
        m.add(sum(ons) == pres)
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
        for _ in range(max(new_slots(cs, p), pb.min_slots.get(g, 0))):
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
    for ivs in line_iv.values():
        m.add_no_overlap(ivs)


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
        ts = sv.value(v.ts[c.key])
        bs = sv.value(v.bs[c.key]) if c.key in v.bs else None
        bdur = blend_min(c, p)
        idx = next(sl.idx for sl in v.slots[c.group] if sv.boolean_value(v.asg[(c.key, sl.idx)]))
        members[(c.line, c.liquid, idx)].append(
            Placed(
                c,
                f,
                s,
                s + filler_min(c, f, p),
                ts,
                ts + thermizer_min(c),
                bs,
                None if bs is None else bs + bdur,
                -1,
            )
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
            entries.append((its[0].chunk.line, its[0].chunk.liquid, its, known.get(fid)))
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
