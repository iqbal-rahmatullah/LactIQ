"""Evaluasi lanjutan: celah di rapor cara evaluasi (slide TD 14) + dampak ke neraca mingguan.

Subperintah (uji Sep+Okt, juara dipilih dari validasi Jul+Agu, undi ulang seperti riset utama):
  antrean   U1 tahap antrean: juara ML vs "median + simulasi" (pembanding terkuat)
  lab       U5 uji lab: median vs regresi kuantil vs juara ML pada % meleset ≤ 15 mnt
  hari_h    U2 metode hari H dipilih dari validasi · U4 rentang Sep → Okt + undi ulang per
            minggu · U3 ketahanan saat tombol telat ditekan / terlewat
  mingguan  D1 ketepatan neraca mingguan · D2 deteksi kekurangan (Monte Carlo lab gagal) ·
            D3 minggu yang benar per truk

Jalankan (setelah run_stages + run_live):
    uv run --group research python -m research.run_lanjutan <subperintah> /path/ke/dataset
Keluaran: research/out/lanjutan_<subperintah>.json (hanya angka agregat).
"""

import json
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from app.ml.live import DUR, EVENTS, farm_medians, live_features, sim_remaining
from app.ml.predictor import Predictor
from app.ml.stages import TIME_COLUMNS, add_durations, load_history
from app.services.receiving import predict_frame
from research.bench import TEST_MONTHS, TRIALS, TUNE_MONTHS, fixed_models, make, tune
from research.datasets import build, minutes
from research.metrics import compare, holm, summary

OUT = Path(__file__).parent / "out"
CHAMP_MODE = {"telat_sj": "rencana", "tempuh": "hari_h", "ambil_sampel": "rencana"}
CHAMP_MODE |= {"uji_lab": "rencana", "degassing": "rencana"}
WEEK0 = pd.Timestamp("2026-05-03 06:00")  # Minggu pertama penuh di riwayat
STOCK_L, MARGIN_L = 204_900.0, 111_329.4  # seperti minggu 1 November (stok awal, lebih rencana)
VOLUME_FACTOR = 1.0288  # volume resmi rata-rata +2,88% dari rencana (slide BM 8)
STEPS = ["actual_departure_time", "actual_arrival_time", "weigh_in_time", "sampling_start_time"]
STEPS += ["sampling_end_time", "lab_release_time", "bay_entry_time", "degassing_start_time"]
STEPS += ["degassing_end_time"]


def mae(err: np.ndarray) -> float:
    return float(np.abs(err).mean())


def week_of(df: pd.DataFrame) -> np.ndarray:
    """Minggu produksi (Minggu 06.00 → Minggu 06.00) dari jadwal berangkat."""
    return np.asarray((df["planned_departure_time"] - WEEK0).dt.days // 7)


def stats(y: np.ndarray, pred: np.ndarray, base: np.ndarray, days: np.ndarray) -> dict[str, Any]:
    c = compare(y, pred, base, days)
    return {k: c[k] for k in ("mae", "le15")}


# U1 ──────────────────────────────────────────────────────────────────────────────────────────
QUEUE = {
    "tunggu_timbang": ("actual_arrival_time", "weigh_in_time"),
    "jalan_sampel": ("weigh_in_time", "sampling_start_time"),
    "antre_bay": ("lab_release_time", "bay_entry_time"),
}


def antrean(df: pd.DataFrame) -> dict[str, Any]:
    stages, med = json.loads((OUT / "stages.json").read_text()), farm_medians(df)
    days = df["pday"].astype(str).to_numpy()
    out: dict[str, Any] = {}
    for target, (start, end) in QUEUE.items():
        key = f"{target}__hari_h"
        p, champ = np.load(OUT / f"preds_{key}.npz"), stages[key]["champion"]
        idx, y = p["idx"], p["y"]
        sim = np.round(sim_remaining(df, idx, start, med, end_col=end))
        preds = {"Median per farm": p["Median per farm"], "Median + simulasi": sim, champ: p[champ]}
        out[target] = {
            "n": len(idx),
            "juara": champ,
            "mae": {k: mae(y - v) for k, v in preds.items()},
            "le15": {k: summary(y - v)["le15"] for k, v in preds.items()},
            "ml_vs_sim": stats(y, p[champ], sim, days[idx]),
        }
        print(target, {k: round(v, 2) for k, v in out[target]["mae"].items()}, flush=True)
    ps = holm([out[t]["ml_vs_sim"]["mae"]["p"] for t in QUEUE])
    for t, p_holm in zip(QUEUE, ps, strict=True):
        out[t]["ml_vs_sim"]["p_holm"] = p_holm
    return out


# U5 ──────────────────────────────────────────────────────────────────────────────────────────
def lab(df: pd.DataFrame) -> dict[str, Any]:
    stages = json.loads((OUT / "stages.json").read_text())
    days = df["pday"].astype(str).to_numpy()
    out: dict[str, Any] = {}
    tests: list[tuple[str, str, float]] = []
    for mode in ("rencana", "hari_h"):
        key = f"uji_lab__{mode}"
        p, champ = np.load(OUT / f"preds_{key}.npz"), stages[key]["champion"]
        idx, y, base = p["idx"], p["y"], p["Median per farm"]
        rows = {}
        for name in ("Median per farm", "Regresi kuantil linear", champ):
            rows[name] = {**summary(y - p[name])}
            if name != "Median per farm":
                rows[name]["vs_median"] = stats(y, p[name], base, days[idx])
                tests.append((mode, name, rows[name]["vs_median"]["le15"]["p"]))
        out[mode] = {"juara": champ, "model": rows}
    for (mode, name, _), ph in zip(tests, holm([t[2] for t in tests]), strict=True):
        out[mode]["model"][name]["vs_median"]["p_holm_le15"] = ph
    return out


# U2 · U3 · U4 ────────────────────────────────────────────────────────────────────────────────
def stage_ml(df: pd.DataFrame, med: dict[str, np.ndarray]) -> dict[str, np.ndarray]:
    """Lama tahap dari juara ML: validasi Jul+Agu (dilatih ulang tiap bulan) + uji Sep+Okt."""
    stages, month = json.loads((OUT / "stages.json").read_text()), df["month"]
    ml = {k: v.copy() for k, v in med.items()}
    for t in DUR:
        key = f"{t}__{CHAMP_MODE[t]}"
        champ, X, y = stages[key]["champion"], build(df, t, CHAMP_MODE[t]), df[t]
        kinds = list(TRIALS) if champ == "Gabungan boosting" else [champ]
        params = {k: tune(k, X, y, month, TRIALS[k]) for k in kinds if k in TRIALS}
        for v in TUNE_MONTHS:
            tr, va = month < v, month == v
            fits = [
                (make(k, params[k]) if k in TRIALS else fixed_models()[k]).fit(X[tr], y[tr])
                for k in kinds
            ]
            ml[t][va.to_numpy()] = np.round(np.mean([f.predict(X[va]) for f in fits], axis=0))
        p = np.load(OUT / f"preds_{key}.npz")
        ml[t][p["idx"]] = p[champ]
        print(f"  lama tahap ML {t}: {champ}", flush=True)
    return ml


def perturb(df: pd.DataFrame, kind: str, share: float, seed: int) -> pd.DataFrame:
    """Catatan tombol yang terlihat di aplikasi.

    telat    : tiap catatan, peluang `share`, ditekan 5–30 mnt sesudah kejadian (jam = jam klik).
    terlewat : tiap truk, peluang `share`, catatan berhenti setelah tombol acak (sisanya kosong).
    """
    rng, seen = np.random.default_rng(seed), df.copy()
    n = len(df)
    if kind == "telat":
        for c in STEPS:
            late = rng.random(n) < share
            seen.loc[late, c] = seen.loc[late, c] + pd.to_timedelta(
                rng.integers(5, 31, late.sum()), unit="m"
            )
        vals = np.fmax.accumulate(np.column_stack([minutes(seen[c]) for c in STEPS]), axis=1)
        for k, c in enumerate(STEPS):
            seen[c] = pd.to_datetime(vals[:, k], unit="m")
    else:
        stop = np.where(rng.random(n) < share, rng.integers(1, len(STEPS), n), len(STEPS))
        for k, c in enumerate(STEPS):
            seen.loc[stop <= k, c] = pd.NaT
    return add_durations(seen)


def hari_h(df: pd.DataFrame) -> dict[str, Any]:
    live, month = json.loads((OUT / "live.json").read_text()), df["month"]
    med = farm_medians(df)
    ml = stage_ml(df, med)
    days, weeks = df["pday"].astype(str).to_numpy(), week_of(df)
    val = np.flatnonzero(month.isin(TUNE_MONTHS).to_numpy())
    test = np.flatnonzero(month.isin(TEST_MONTHS).to_numpy())
    sep, octo = test[month.to_numpy()[test] == 9], test[month.to_numpy()[test] == 10]
    # Jam rencana (jadwal saja): produk mengisi jam yang belum tercatat dengan ini sebelum
    # menghitung fitur hibrida (`with_planned`), jadi uji ketahanan melakukan hal yang sama.
    sched = df[["delivery_id", "farm_id", "planned_departure_time", "planned_volume_l"]]
    sched = sched.assign(eta_delivery_note=df["eta_delivery_note"])
    plan = predict_frame(sched, Predictor(Path(tempfile.mkdtemp())), None)
    out: dict[str, Any] = {}
    for event, col in EVENTS.items():
        t0 = time.time()
        cut = minutes(df[col])
        y = minutes(df["degassing_end_time"]) - cut
        sim_med = sim_remaining(df, np.arange(len(df)), col, med)
        sim_ml = np.full(len(df), np.nan)
        rows = np.concatenate([val, test])
        sim_ml[rows] = sim_remaining(df, rows, col, ml)
        X = live_features(df, event)[0].assign(sim_med=sim_med)
        ys = pd.Series(y, index=df.index)
        params = tune("XGBoost", X, ys, month, TRIALS["XGBoost"])
        hyb, models = np.full(len(df), np.nan), {}
        for m in (*TUNE_MONTHS, *TEST_MONTHS):
            tr, te = (month < m).to_numpy(), (month == m).to_numpy()
            models[m] = make("XGBoost", params).fit(X[tr], ys[tr])
            hyb[te] = np.round(models[m].predict(X[te]))
        juara = live[event]["juara"]
        val_mae = {
            "Median + simulasi": mae(y[val] - np.round(sim_med[val])),
            "ML + simulasi": mae(y[val] - np.round(sim_ml[val])),
            juara["Langsung"]: live[event]["val_mae"]["langsung"][juara["Langsung"].split(": ")[1]],
            "Hibrida: XGBoost": mae(y[val] - hyb[val]),
        }
        chosen = min((k for k in val_mae if k != "Median + simulasi"), key=lambda k: val_mae[k])
        base = np.round(sim_med)
        test_mae = {
            "Median + simulasi": mae(y[test] - base[test]),
            "ML + simulasi": mae(y[test] - np.round(sim_ml[test])),
            juara["Langsung"]: live[event]["summary"][juara["Langsung"]]["mae"],
            "Hibrida: XGBoost": mae(y[test] - hyb[test]),
        }
        pred = hyb if chosen == "Hibrida: XGBoost" else np.round(sim_ml)
        res = y - pred
        lo, hi = np.percentile(res[sep], [10, 90])
        inside = (res[octo] >= lo) & (res[octo] <= hi)
        out[event] = {
            "val_mae": val_mae,
            "dipilih_validasi": chosen,
            "test_mae": test_mae,
            "vs_median_sim_per_hari": stats(y[test], pred[test], base[test], days[test]),
            "vs_median_sim_per_minggu": stats(y[test], pred[test], base[test], weeks[test]),
            "rentang_sep": [float(lo), float(hi)],
            "cakupan_okt": float(inside.mean() * 100),
            "lebar_mnt": float(hi - lo),
            "tombol": robustness(df, event, col, cut, y, test, (med, ml), models, plan),
        }
        print(event, "dipilih", chosen, f"({time.time() - t0:.0f} dtk)", flush=True)
    return out


def robustness(
    df: pd.DataFrame,
    event: str,
    col: str,
    cut: np.ndarray,
    y: np.ndarray,
    test: np.ndarray,
    durations: tuple[dict[str, np.ndarray], dict[str, np.ndarray]],
    models: dict[int, Any],
    plan: pd.DataFrame,
) -> dict[str, dict[str, float]]:
    """Meleset rata-rata (mnt) saat sebagian catatan tombol truk lain telat / terlewat."""
    month = df["month"].to_numpy()[test]
    med, ml = durations

    def score(seen: pd.DataFrame) -> dict[str, float]:
        sim = sim_remaining(df, test, col, med, seen=seen)
        sim_ml = sim_remaining(df, test, col, ml, seen=seen)
        filled = add_durations(seen.assign(**{c: seen[c].fillna(plan[c]) for c in STEPS}))
        X = live_features(filled, event, cutoff=cut)[0].iloc[test].assign(sim_med=sim)
        hyb = np.empty(len(test))
        for m in TEST_MONTHS:
            hyb[month == m] = np.round(models[m].predict(X[month == m]))
        return {
            "Median + simulasi": mae(y[test] - np.round(sim)),
            "ML + simulasi": mae(y[test] - np.round(sim_ml)),
            "Hibrida: XGBoost": mae(y[test] - hyb),
        }

    out = {"lengkap": score(df)}
    for kind in ("telat", "terlewat"):
        for share in (0.1, 0.2, 0.3):
            out[f"{kind}_{int(share * 100)}"] = score(perturb(df, kind, share, seed=7))
        print(f"  {event} tombol {kind}: selesai", flush=True)
    return out


# D1 · D2 · D3 ────────────────────────────────────────────────────────────────────────────────
def replay_week(df: pd.DataFrame, start: pd.Timestamp, predictor: Predictor) -> dict[str, Any]:
    """Putar ulang satu minggu dengan mesin produk: jam asli hanya yang sudah terjadi."""
    end = start + pd.Timedelta(days=7)
    eta = df["eta_delivery_note"]
    sub = df[(eta >= start - pd.Timedelta(days=1.5)) & (eta < end + pd.Timedelta(days=1.5))]
    sub = sub.reset_index(drop=True)
    times = [start - pd.Timedelta(days=3)] + [start + pd.Timedelta(hours=3 * k) for k in range(57)]
    cols = ["delivery_id", "farm_id", "planned_departure_time", "planned_volume_l"]
    cols += ["eta_delivery_note"]
    cols += [c for c in TIME_COLUMNS if c in sub and c not in cols]
    in_pred, done, arrived = [], [], []
    for k, t in enumerate(times):
        masked = sub[cols].copy()
        for c in TIME_COLUMNS:
            if c in masked and c not in ("planned_departure_time", "eta_delivery_note"):
                masked.loc[masked[c] > t, c] = pd.NaT
        masked["bay_id"] = sub["bay_id"].where(masked["bay_entry_time"].notna(), None)
        ready = predict_frame(masked, predictor, now=None if k == 0 else t)["degassing_end_time"]
        in_pred.append(((ready >= start) & (ready < end)).to_numpy())
        done.append((sub["weigh_out_time"] <= t).to_numpy())
        arrived.append((sub["actual_arrival_time"] <= t).to_numpy())
    real = sub["degassing_end_time"]
    return {
        "times": np.array([(t - start).total_seconds() / 3600 for t in times]),
        "in_pred": np.array(in_pred),
        "done": np.array(done),
        "arrived": np.array(arrived),
        "planned": sub["planned_volume_l"].to_numpy(float),
        "received": sub["received_volume_l"].to_numpy(float),
        "lab_h": ((sub["lab_release_time"] - start).dt.total_seconds() / 3600).to_numpy(),
        "truth_in": ((real >= start) & (real < end)).to_numpy(),
    }


def mingguan(df: pd.DataFrame) -> dict[str, Any]:
    predictor = Predictor(Path(tempfile.mkdtemp()))  # tanpa model: median farm, tanpa bocor
    last = df["eta_delivery_note"].max()
    starts = [WEEK0 + pd.Timedelta(days=7 * k) for k in range(30)]
    starts = [s for s in starts if s + pd.Timedelta(days=8.5) <= last]
    weeks = []
    for s in starts:
        t0 = time.time()
        weeks.append(replay_week(df, s, predictor))
        print(f"  minggu {s:%d %b}: {time.time() - t0:.0f} dtk", flush=True)
    return {
        "minggu": len(weeks),
        "neraca": d1_accuracy(weeks),
        "deteksi": {f"gagal_{int(q * 100)}%": d2_detect(weeks, q) for q in (0.01, 0.03)},
        "minggu_per_truk": d3_week_assignment(df),
    }


def estimate(w: dict[str, Any], factor: float = 1.0) -> np.ndarray:
    """Pasokan minggu itu menurut LactIQ di tiap titik waktu (volume resmi + rencana sisanya)."""
    contrib = np.where(w["done"], w["received"], w["planned"] * factor)
    return (w["in_pred"] * contrib).sum(axis=1)


def d1_accuracy(weeks: list[dict[str, Any]]) -> dict[str, Any]:
    rows = []
    for w in weeks:
        truth = (w["truth_in"] * w["received"]).sum()
        lactiq, faktor = estimate(w), estimate(w, VOLUME_FACTOR)
        static = lactiq[0]
        for d in range(8):
            k = 1 + 8 * d  # titik tiap 3 jam: hari ke-d jam 06.00
            k = min(k, len(w["times"]) - 1)
            rows.append(
                {
                    "hari": d,
                    "statis": (static - truth) / truth * 100,
                    "lactiq": (lactiq[k] - truth) / truth * 100,
                    "lactiq_faktor": (faktor[k] - truth) / truth * 100,
                }
            )
    t = pd.DataFrame(rows)
    return {
        "galat_mutlak_pct": t.groupby("hari")[["statis", "lactiq", "lactiq_faktor"]]
        .agg(lambda x: float(np.abs(x).mean()))
        .round(3)
        .to_dict(),
        "bias_pct": t.groupby("hari")[["statis", "lactiq", "lactiq_faktor"]]
        .mean()
        .round(3)
        .to_dict(),
    }


def d2_detect(weeks: list[dict[str, Any]], q: float, runs: int = 400) -> dict[str, Any]:
    """Monte Carlo: tiap truk gagal lab dengan peluang `q` (diketahui saat jam lab asli).

    Kebutuhan dibuat seperti minggu 1 November: rencana H-3 = lebih 111.329 L dengan stok awal
    204.900 L. Kurang nyata = stok + volume resmi truk yang lolos < kebutuhan. Peringatan hanya
    dihitung sebelum Minggu 06.00 berikutnya (titik terakhir = akhir minggu, tidak dihitung).
    """
    rng = np.random.default_rng(0)
    variants = {
        f"{name}{suffix}": (factor, step)
        for name, factor in (("lactiq", 1.0), ("lactiq_faktor", VOLUME_FACTOR))
        for suffix, step in (("", 1), ("_cek_harian", 8))
    }
    alerts: dict[str, list[np.ndarray]] = {k: [] for k in variants}
    leads: dict[str, list[np.ndarray]] = {k: [] for k in variants}
    shorts, h3 = [], []
    for w in weeks:
        static = estimate(w)[0]
        need = static + STOCK_L - MARGIN_L
        fail = rng.random((runs, len(w["planned"]))) < q
        shorts.append(STOCK_L + (w["truth_in"] * w["received"] * ~fail).sum(axis=1) < need)
        known = w["lab_h"][None, :] <= w["times"][:, None]
        hours = w["times"][1:-1]
        for key, (factor, step) in variants.items():
            contrib = np.where(w["done"], w["received"], w["planned"] * factor) * w["in_pred"]
            lost = fail.astype(float) @ (contrib * known).T
            est = STOCK_L + contrib.sum(axis=1)[None, :] - lost - need
            if key == "lactiq":
                h3.append(est[:, 0] < 0)
            red = (est[:, 1:-1] < 0)[:, ::step]
            first = np.where(red.any(axis=1), hours[::step][red.argmax(axis=1)], np.nan)
            alerts[key].append(red.any(axis=1))
            leads[key].append(168 - first)
    short = np.concatenate(shorts)

    def rates(alert: np.ndarray, lead: np.ndarray) -> dict[str, float]:
        hit = alert & short
        return {
            "terdeteksi_pct": float(hit.sum() / max(1, short.sum()) * 100),
            "alarm_palsu_pct": float((alert & ~short).sum() / max(1, (~short).sum()) * 100),
            "jam_peringatan_median": float(np.nanmedian(lead[hit])) if hit.any() else 0.0,
            "jam_peringatan_p10": float(np.nanpercentile(lead[hit], 10)) if hit.any() else 0.0,
        }

    h3_alert = np.concatenate(h3)
    return {
        "skenario": int(short.size),
        "kurang_nyata_pct": float(short.mean() * 100),
        "rencana_h3": rates(h3_alert, np.full(h3_alert.size, np.nan)),
        **{k: rates(np.concatenate(alerts[k]), np.concatenate(leads[k])) for k in variants},
    }


def d3_week_assignment(df: pd.DataFrame) -> dict[str, Any]:
    """Truk yang susunya dihitung di minggu yang salah, menurut tebakan di tiap titik waktu."""
    predictor = Predictor(Path(tempfile.mkdtemp()))
    sched = df[["delivery_id", "farm_id", "planned_departure_time", "planned_volume_l"]]
    plan = predict_frame(sched.assign(eta_delivery_note=df["eta_delivery_note"]), predictor, None)
    preds = {"rencana_h3": plan["degassing_end_time"]}
    # Mei hanya punya April (3 truk) sebagai bulan sebelumnya: farm yang kosong diisi median umum.
    med = {k: np.where(np.isnan(v), np.nanmedian(v), v) for k, v in farm_medians(df).items()}
    rows = np.arange(len(df))
    for event, col in EVENTS.items():
        rem = sim_remaining(df, rows, col, med)
        preds[f"saat_{event}"] = df[col] + pd.to_timedelta(np.round(rem), unit="m")

    def week(ts: pd.Series) -> np.ndarray:
        return np.asarray((ts - WEEK0) // pd.Timedelta(days=7))

    truth = week(df["degassing_end_time"])
    scope = (truth >= 0) & (truth < 25)
    out: dict[str, Any] = {"truk_dinilai": int(scope.sum())}
    for key, ts in preds.items():
        miss = scope & (week(ts.reset_index(drop=True)) != truth)
        out[key] = {
            "truk": int(miss.sum()),
            "liter": round(float(df["received_volume_l"][miss].sum())),
        }
    return out


def main(sub: str, data_dir: Path) -> None:
    df = load_history(data_dir)
    run = {"antrean": antrean, "lab": lab, "hari_h": hari_h, "mingguan": mingguan}[sub]
    t0 = time.time()
    out = run(df)
    (OUT / f"lanjutan_{sub}.json").write_text(json.dumps(out, indent=1, default=float))
    print(f"{sub} selesai ({time.time() - t0:.0f} dtk)")


if __name__ == "__main__":
    main(sys.argv[1], Path(sys.argv[2]))
