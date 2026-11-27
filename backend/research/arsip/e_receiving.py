"""Case 1 Penerimaan: E1 jam tiba, E2 susu siap (ML vs simulasi), E3 volume, E4 cek susu cukup (Monte Carlo), E5 antre bay (DES)."""
import json, sys, numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor as HGB

GF = sys.argv[1].rstrip("/") + "/"  # folder dataset mitra (CSV hasil konversi)
OUT = {}
rng = np.random.default_rng(7)
mins = lambda s: s.dt.total_seconds() / 60
m = pd.read_pickle(GF + "recv_merged.pkl").copy()
m["month"] = m.planned_departure_time.dt.month
m["farm"] = m.farm_id.astype("category").cat.codes
m["y_arr"] = mins(m.actual_arrival_time - m.eta_delivery_note)
m["y_ready"] = mins(m.degassing_end_time - m.actual_arrival_time)
tr, te = m[m.month < 10], m[m.month == 10]
mae = lambda e: float(np.mean(np.abs(e)))

# ---------- E1 jam tiba: batas teoretis acak ----------
dep = rng.uniform(-15, 100, 2_000_000); trv = rng.uniform(-8, 45, 2_000_000)
OUT["E1"] = {
    "mae_eta_surat_jalan": mae(te.y_arr),
    "mae_median_farm": mae(te.y_arr - te.farm_id.map(tr.groupby("farm_id").y_arr.median())),
    "floor_sebelum_berangkat": mae((dep + trv) - np.median(dep + trv)),
    "floor_setelah_berangkat": mae(trv - np.median(trv)),
    "uji_ketergantungan_telat_berangkat": {
        "per_jam_spread_median": float(m.groupby(m.planned_departure_time.dt.hour).dep_delay.median().agg(lambda s: s.max() - s.min())),
        "corr_tanker_effect": float(m.groupby("tanker_id").dep_delay.mean().std()),
    },
}

# ---------- E2 susu siap: GBM vs simulasi antrean (nowcast) ----------
med = {
    "arr_rel": float(mins(tr.lab_release_time - tr.actual_arrival_time).median()),
    "samp_rel": float(mins(tr.lab_release_time - tr.sampling_end_time).median()),
    "arr_samp": float(mins(tr.sampling_end_time - tr.actual_arrival_time).median()),
    "bay_ready": float(mins(tr.degassing_end_time - tr.bay_entry_time).median()),
    "dg_ready": float(mins(tr.degassing_end_time - tr.degassing_start_time).median()),
}
m = m.sort_values("actual_arrival_time").reset_index(drop=True)
T = {c: m[c].values.astype("datetime64[m]").astype(np.int64) for c in
     ["actual_arrival_time", "sampling_end_time", "lab_release_time", "bay_entry_time", "degassing_start_time", "degassing_end_time"]}
A, S, R, E, DS, D = (T[c] for c in ["actual_arrival_time", "sampling_end_time", "lab_release_time", "bay_entry_time", "degassing_start_time", "degassing_end_time"])
feat = {k: np.zeros(len(m)) for k in ["arr2h", "in_lab", "wait_bay", "in_bay", "sim_ready"]}
lo = 0
for i in range(len(m)):
    t = A[i]
    while A[lo] < t - 600: lo += 1
    j = np.arange(lo, i)  # truk yang tiba sebelum truk ini (maks 10 jam lalu)
    feat["arr2h"][i] = np.sum(A[j] > t - 120) + 1
    inlab = j[R[j] > t]; wait = j[(R[j] <= t) & (E[j] > t)]; inbay = j[(E[j] <= t) & (D[j] + 10 > t)]
    feat["in_lab"][i], feat["wait_bay"][i], feat["in_bay"][i] = len(inlab), len(wait), len(inbay)
    # simulasi: bay bebas 10 mnt setelah degassing selesai; antre urut jam rilis lab; durasi yang belum terjadi = median
    free = []
    for k in inbay:
        end = DS[k] + med["dg_ready"] if DS[k] <= t else E[k] + med["bay_ready"]
        free.append(max(t, end + 10) if D[k] + 10 > t else t)
    free += [t] * (4 - len(free))
    pend = [(R[k], k) for k in wait]
    pend += [(max(t, (S[k] + med["samp_rel"]) if S[k] <= t else A[k] + med["arr_samp"] + med["samp_rel"]), k) for k in inlab]
    pend.append((t + med["arr_rel"], -1))
    for rel, k in sorted(pend):
        b = int(np.argmin(free)); entry = max(rel, free[b]); free[b] = entry + med["bay_ready"] + 10
        if k == -1: feat["sim_ready"][i] = entry + med["bay_ready"] - t
for k, v in feat.items(): m[k] = v
m["arr_h"] = m.actual_arrival_time.dt.hour
tr, te = m[m.month < 10], m[m.month == 10]
def gbm(F, q=None, data=tr):
    kw = dict(loss="quantile", quantile=q) if q else dict(loss="absolute_error")
    return HGB(max_iter=300, random_state=0, **kw).fit(data[F], data.y_ready)
res = {"median_farm": mae(te.y_ready - te.farm_id.map(tr.groupby("farm_id").y_ready.median())),
       "konstanta_97": mae(te.y_ready - 97)}
for name, F in {"gbm_dasar": ["farm", "arr_h", "arr2h"],
                "gbm_status_antrean": ["farm", "arr_h", "arr2h", "in_lab", "wait_bay", "in_bay"],
                "gbm_hibrida": ["farm", "arr_h", "arr2h", "in_lab", "wait_bay", "in_bay", "sim_ready"]}.items():
    p = gbm(F).predict(te[F]); res[name] = mae(te.y_ready - p)
    res[name + "_lewat30"] = float(np.mean(np.abs(te.y_ready - p) > 30))
res["simulasi_antrean"] = mae(te.y_ready - te.sim_ready)
res["simulasi_antrean_lewat30"] = float(np.mean(np.abs(te.y_ready - te.sim_ready) > 30))
res["median_lewat30"] = float(np.mean(np.abs(te.y_ready - te.farm_id.map(tr.groupby("farm_id").y_ready.median())) > 30))
# interval 80% model hibrida: kuantil + conformal (latih Mei–Agu, kalibrasi Sep)
F = ["farm", "arr_h", "arr2h", "in_lab", "wait_bay", "in_bay", "sim_ready"]
fit, cal = m[m.month < 9], m[m.month == 9]
ql, qh = gbm(F, .1, fit), gbm(F, .9, fit)
s = np.maximum(ql.predict(cal[F]) - cal.y_ready, cal.y_ready - qh.predict(cal[F]))
off = np.quantile(s, min(1, np.ceil((len(s) + 1) * .8) / len(s)), method="higher")
lo_, hi_ = ql.predict(te[F]) - off, qh.predict(te[F]) + off
res["hibrida_cakupan80"] = float(np.mean((te.y_ready >= lo_) & (te.y_ready <= hi_)))
res["hibrida_lebar80"] = float(np.mean(hi_ - lo_))
res["median_stage"] = med
OUT["E2"] = res

# ---------- E3 volume ----------
r = m.received_volume_l / m.planned_volume_l
OUT["E3"] = {"faktor_p10_p50_p90": [float(r.quantile(q)) for q in (.1, .5, .9)],
             "faktor_per_bulan": {int(k): float(v) for k, v in r.groupby(m.month).median().items()},
             "corr_faktor_vs_volume_rencana": float(np.corrcoef(r, m.planned_volume_l)[0, 1])}

# ---------- E4 cek susu cukup November (Monte Carlo) ----------
fs = pd.read_pickle(GF + "plan__Future_Supply.pkl")
pl = pd.read_pickle(GF + "fut__Proposed_Planning.pkl")
frac = pl.product_name.str.contains("Chocolate|Strawberry").map({True: 0.9, False: 1.0})
need = (pl.target_volume_l * frac).groupby(pl.week).sum()  # liter susu segar per minggu
eta = fs.eta_delivery_note.values.astype("datetime64[m]").astype(np.int64)
t0 = np.datetime64("2026-11-01T06:00").astype("datetime64[m]").astype(np.int64)
delay_pool, fac_pool, ready_pool = m.y_arr.values, r.values, m.y_ready.values
N = 4000
sims = {}
for p_fail in (0.0, 0.01, 0.02, 0.03, 0.05):
    wk_short, day_short_days = [], []
    for _ in range(N):
        ready_t = eta + rng.choice(delay_pool, len(eta)) + rng.choice(ready_pool, len(eta))
        vol = fs.planned_volume_l.values * rng.choice(fac_pool, len(eta)) * (rng.random(len(eta)) >= p_fail)
        day = ((ready_t - t0) // 1440).astype(int)
        daily = np.bincount(np.clip(day, 0, 14), weights=vol, minlength=15)[:14]
        w1, w2 = daily[:7].sum() + 204_900, daily[7:].sum()
        wk_short.append([w1 - need[1], w2 - need[2]])
        day_short_days.append(int(np.sum(daily < np.repeat(need.values / 7, 7))))
    a = np.array(wk_short)
    sims[str(p_fail)] = {"p_cukup_mg1": float(np.mean(a[:, 0] >= 0)), "p_cukup_mg2": float(np.mean(a[:, 1] >= 0)),
                         "selisih_p50_mg1": float(np.median(a[:, 0])), "selisih_p5_mg1": float(np.percentile(a[:, 0], 5)),
                         "selisih_p50_mg2": float(np.median(a[:, 1])), "selisih_p5_mg2": float(np.percentile(a[:, 1], 5)),
                         "hari_kurang_rata2": float(np.mean(day_short_days))}
OUT["E4"] = {"kebutuhan_susu_segar": {int(k): float(v) for k, v in need.items()}, "skenario_gagal_lab": sims,
             "truk_rencana_L": float(fs.planned_volume_l.sum())}

# ---------- E5 antre bay: simulasi kejadian diskrit ----------
def des(rel, service, bays=4):
    """rel = jam rilis lab (menit), service = bay masuk→degassing selesai (menit); bay bebas +10 mnt."""
    free = np.zeros(bays) - 1e12; entry = np.empty(len(rel))
    for k in np.argsort(rel, kind="stable"):
        b = int(np.argmin(free)); entry[k] = max(rel[k], free[b]); free[b] = entry[k] + service[k] + 10
    return entry - rel
oc = m[m.month == 10]
rel = oc.lab_release_time.values.astype("datetime64[m]").astype(np.int64).astype(float)
svc = mins(oc.degassing_end_time - oc.bay_entry_time).values
real_wait = mins(oc.bay_entry_time - oc.lab_release_time).values
summ = lambda w: {"rata2": float(np.mean(w)), "p90": float(np.percentile(w, 90)), "lewat30": float(np.mean(w > 30)), "nol": float(np.mean(w < 0.5))}
e5 = {"nyata_okt": summ(real_wait), "sim_okt_4bay": summ(des(rel, svc)), "sim_okt_5bay": summ(des(rel, svc, 5)), "sim_okt_3bay": summ(des(rel, svc, 3))}
# November: tiba = ETA + telat riwayat, rilis lab & lama bay disampel dari riwayat
nov = []
for _ in range(200):
    arr = eta + rng.choice(delay_pool, len(eta))
    rl = arr + rng.choice(mins(m.lab_release_time - m.actual_arrival_time).values, len(eta))
    nov.append(des(rl.astype(float), rng.choice(mins(m.degassing_end_time - m.bay_entry_time).values, len(eta))))
e5["sim_nov_4bay"] = summ(np.concatenate(nov))
# perataan: geser jadwal berangkat Oktober supaya kedatangan merata (urutan tetap, jarak sama per hari)
arr_o = oc.actual_arrival_time.values.astype("datetime64[m]").astype(np.int64).astype(float)
day = (arr_o - arr_o.min()) // 1440
even = arr_o.copy()
for d in np.unique(day):
    idx = np.where(day == d)[0]; o = idx[np.argsort(arr_o[idx])]
    even[o] = arr_o.min() + d * 1440 + (np.arange(len(o)) + 0.5) * 1440 / len(o)
lab_d = rel - arr_o
e5["sim_okt_merata_4bay"] = summ(des(even + lab_d, svc))
e5["puncak_truk_2jam_okt"] = float(pd.Series(1, index=oc.actual_arrival_time.sort_values()).rolling("2h").sum().quantile(.95))
OUT["E5"] = e5

json.dump(OUT, open("r_receiving.json", "w"), indent=1, default=float)
print(json.dumps(OUT, indent=1, default=lambda x: round(float(x), 3))[:6000])
