"""T8: laporan riset + usulan juara per tahap.

Membaca research/out/{stages,chain,live}.json, menulis:
- docs/research/ml-vs-median-receiving.md (hanya angka agregat, tanpa data mentah mitra)
- app/ml/champions.json (usulan; disetujui pemilik di Checkpoint A)

Aturan pemilik: ML dipakai, KECUALI median menang nyata (uji utama, koreksi Holm).
"""

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "research" / "out"
DOC = ROOT.parent / "docs" / "research" / "ml-vs-median-receiving.md"
CHAMPS = ROOT / "app" / "ml" / "champions.json"

NAMES = {
    "telat_sj": "ETA telat (tiba vs ETA surat jalan)",
    "telat_berangkat": "Telat berangkat",
    "tempuh": "Lama perjalanan (ETA setelah berangkat)",
    "ambil_sampel": "Ambil sampel",
    "uji_lab": "Uji lab",
    "degassing": "Degassing",
    "tunggu_timbang": "Tunggu timbang",
    "jalan_sampel": "Jalan + antre titik sampel",
    "antre_bay": "Antre bay",
}
MODES = {"rencana": "rencana (H-1)", "hari_h": "hari H"}
# Lama tahap yang dipakai produk; antrean dihitung simulasi.
PRODUCT = {
    "telat_sj": "rencana",
    "tempuh": "hari_h",
    "ambil_sampel": "rencana",
    "uji_lab": "rencana",
    "degassing": "rencana",
}


def n(x: float, d: int = 2) -> str:
    return f"{x:,.{d}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def sn(x: float, d: int = 2) -> str:
    return ("+" if x > 0 else "−" if x < 0 else "") + n(abs(x), d)


def verdict(diff: float, p: float) -> str:
    if p < 0.05:
        return "**ML lebih baik**" if diff < 0 else "**median lebih baik**"
    return "seri"


def stages_section(st: dict[str, Any]) -> tuple[list[str], dict[str, Any]]:
    lines = [
        "| Tahap | Mode | Truk uji | Median | Juara ML (dari validasi) | ML | Selisih [95%] "
        "| p Holm | Hasil |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    champs: dict[str, Any] = {}
    for key, r in st.items():
        target, mode = key.split("__")
        c = r["champion"]
        d = r["vs_median"][c]["mae"]
        p = r["primary_p_holm"]
        lines.append(
            f"| {NAMES[target]} | {MODES[mode]} | {n(r['n_test'], 0)} "
            f"| {n(r['summary']['Median per farm']['mae'])} | {c} | {n(r['summary'][c]['mae'])} "
            f"| {sn(d['diff'])} [{sn(d['ci'][0])}; {sn(d['ci'][1])}] | {n(p, 3)} "
            f"| {verdict(d['diff'], p)} |"
        )
        if PRODUCT.get(target) == mode:
            median_wins = p < 0.05 and d["diff"] > 0
            champs[target] = {
                "mode": mode,
                "pakai": "median" if median_wins else "ml",
                "model": None if median_wins else c,
                "hasil_uji": verdict(d["diff"], p).strip("*"),
                "mae_median": round(r["summary"]["Median per farm"]["mae"], 2),
                "mae_ml": round(r["summary"][c]["mae"], 2),
            }
    lines += ["", "Ukuran lain, juara ML vs median (uji Sep+Okt):", ""]
    lines += [
        "| Tahap | Mode | ≤15 mnt median / ML | P90 median / ML | Total meleset (jam) "
        "| Menang/kalah per truk | Fitur terpenting (kolom acak) |",
        "|---|---|---|---|---|---|---|",
    ]
    for key, r in st.items():
        target, mode = key.split("__")
        c = r["champion"]
        sm, sl = r["summary"]["Median per farm"], r["summary"][c]
        imp = r["importance"]
        top = ", ".join(f"{k} {n(v)}" for k, v in imp.items() if k != "noise")
        h2h = r["vs_median"][c]["h2h"]["diff"]
        lines.append(
            f"| {NAMES[target]} | {MODES[mode]} | {n(sm['le15'], 1)}% / {n(sl['le15'], 1)}% "
            f"| {n(sm['p90'], 0)} / {n(sl['p90'], 0)} | {n(sm['total_jam'], 0)} / "
            f"{n(sl['total_jam'], 0)} | {sn(h2h, 1)} poin | {top} ({n(imp['noise'])}) |"
        )
    total = sum(len(r["vs_median"]) * 8 for r in st.values())
    sig_better = sum(
        1
        for r in st.values()
        for m in r["vs_median"].values()
        for k, v in m.items()
        if k != "wilcoxon" and v["p_holm_all"] < 0.05 and v["better"]
    )
    sig_worse = sum(
        1
        for r in st.values()
        for m in r["vs_median"].values()
        for k, v in m.items()
        if k != "wilcoxon" and v["p_holm_all"] < 0.05 and not v["better"]
    )
    lines += [
        "",
        f"Semua uji sekaligus ({total} = skenario × model × 8 ukuran, Holm): "
        f"ML nyata lebih baik di {sig_better}, nyata lebih buruk di {sig_worse}.",
    ]
    return lines, champs


def chain_section(ch: dict[str, Any]) -> list[str]:
    lines = [
        "| Jam | Median + simulasi | ML + simulasi | Selisih [95%] | p Holm | Hasil "
        "| 25–31 Okt (median) | Cakupan P10–P90 Okt (ML) |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for name, r in ch["tahap"].items():
        d = r["ml_vs_median"]["mae"]
        lines.append(
            f"| {name} | {n(r['median']['mae'])} | {n(r['ml']['mae'])} "
            f"| {sn(d['diff'])} [{sn(d['ci'][0])}; {sn(d['ci'][1])}] | {n(r['p_holm'], 3)} "
            f"| {verdict(d['diff'], r['p_holm'])} | {n(r['minggu_25_31_okt_median']['mae'], 1)} "
            f"| {n(r['rentang_ml']['cakupan_okt'], 0)}% |"
        )
    return lines


def live_section(lv: dict[str, Any]) -> tuple[list[str], dict[str, Any]]:
    labels = {"berangkat": "Tombol Berangkat", "tiba": "Tombol Tiba", "lab_lolos": "Lab lolos"}
    lines = [
        "| Saat | Metode | Meleset rata-rata | ≤15 mnt | P90 | Selisih vs median + simulasi [95%] "
        "| p Holm | Hasil |",
        "|---|---|---|---|---|---|---|---|",
    ]
    pick: dict[str, Any] = {}
    for event, r in lv.items():
        names = [
            "Median + simulasi",
            "ML + simulasi",
            r["juara"]["Langsung"],
            r["juara"]["Hibrida"],
        ]
        if "Rencana 97 mnt" in r["summary"]:
            names.append("Rencana 97 mnt")
        for name in names:
            s = r["summary"][name]
            cell = "—"
            p_cell, res = "—", "pembanding"
            if name != "Median + simulasi":
                d = r["vs_median_sim"][name]["mae"]
                cell = f"{sn(d['diff'])} [{sn(d['ci'][0])}; {sn(d['ci'][1])}]"
                p = r["vs_median_sim"][name].get("p_holm_utama")
                p_cell = n(p, 3) if p is not None else "—"
                res = verdict(d["diff"], p) if p is not None else "info"
            lines.append(
                f"| {labels[event]} | {name} | {n(s['mae'])} | {n(s['le15'], 1)}% "
                f"| {n(s['p90'], 0)} | {cell} | {p_cell} | {res} |"
            )
        hyb = r["vs_median_sim"][r["juara"]["Hibrida"]]
        mls = r["vs_median_sim"]["ML + simulasi"]
        better_h = hyb["p_holm_utama"] < 0.05 and hyb["mae"]["diff"] < mls["mae"]["diff"]
        pick[event] = {
            "metode": "Hibrida" if better_h else "ML + simulasi",
            "model_hibrida": r["juara"]["Hibrida"] if better_h else None,
            "mae": round(
                r["summary"][r["juara"]["Hibrida"] if better_h else "ML + simulasi"]["mae"], 2
            ),
            "mae_median_simulasi": round(r["summary"]["Median + simulasi"]["mae"], 2),
        }
    return lines, pick


def ranges(
    st: dict[str, Any], ch: dict[str, Any], lv: dict[str, Any], pick: dict[str, Any]
) -> dict[str, list[float]]:
    """Rentang P10–P90 (menit, sisa = asli − tebakan) yang dipakai produk untuk "± menit"."""
    import numpy as np

    def band(r: dict[str, float]) -> list[float]:
        return [round(r["p10"], 1), round(r["p90"], 1)]

    key = "tempuh__hari_h"
    p = np.load(OUT / f"preds_{key}.npz")
    res = p["y"] - p[st[key]["champion"]]
    tiba = lv["tiba"]
    name = (
        "ML + simulasi" if pick["tiba"]["metode"] == "ML + simulasi" else tiba["juara"]["Hibrida"]
    )
    return {
        "tiba_rencana": band(ch["tahap"]["Tiba"]["rentang_ml"]),
        "susu_siap_rencana": band(ch["tahap"]["Susu siap"]["rentang_ml"]),
        "tiba_setelah_berangkat": [round(float(x), 1) for x in np.percentile(res, [10, 90])],
        "susu_siap_setelah_tiba": [round(x, 1) for x in tiba["rentang"][name]],
    }


def main() -> None:
    st = json.loads((OUT / "stages.json").read_text())
    ch = json.loads((OUT / "chain.json").read_text())
    lv = json.loads((OUT / "live.json").read_text())
    st_lines, champs = stages_section(st)
    lv_lines, live_pick = live_section(lv)
    doc = [
        "# Riset ML vs median: receiving (tahap awal)",
        "",
        "Dibuat otomatis oleh `backend/research/report.py` dari `research/out/*.json` "
        "(jalankan ulang: `audit` → `run_stages` → `run_chain` → `run_live` → `report`).",
        "",
        "## Cara uji",
        "",
        "- Data: riwayat 9.200 truk Mei–Okt 2026 (file 03 + 04). Uji akhir hanya Sep+Okt; "
        "tuning di Jul+Agu; model dilatih ulang tiap bulan dengan semua data sebelumnya.",
        "- Pembanding: median per farm (cara tim di case1). Pesaing: 8 algoritma ML "
        "(regresi kuantil linear, random forest, ExtraTrees, HistGB, LightGBM, XGBoost, "
        "CatBoost, gabungan boosting). Optuna TPE: LightGBM 40, XGBoost 30, HistGB 30, "
        "CatBoost 20 percobaan.",
        "- Juara ML dipilih dari skor validasi (Jul+Agu), bukan dari hasil uji.",
        "- Semua tebakan dibulatkan ke menit. Rentang 95% dari undi ulang per hari (3.000×). "
        "Uji utama per skenario dikoreksi Holm.",
        "- Audit: simulasi antrean memutar ulang riwayat (timbang, sampel, lab 100% tepat; bay "
        "93,4% tepat, sisanya 114 truk yang di riwayat menunggu bay tertentu ±16 menit tanpa "
        "aturan yang terbaca). Fitur bebas bocor: 0 salah dari ±900 cek per skenario.",
        "",
        "## 1. Per tahap",
        "",
        *st_lines,
        "",
        "## 2. Rantai ujung-ke-ujung, mode rencana (H-1)",
        "",
        "Tiba = ETA surat jalan + tebakan telat; lama sampel, lab, degassing ditebak; antrean "
        "timbang, titik sampel, dan bay disimulasikan.",
        "",
        *chain_section(ch),
        "",
        "## 3. Hari H: tebakan sisa menit sampai susu siap",
        "",
        "Pembanding = median + simulasi dari kondisi nyata saat tombol ditekan.",
        "",
        *lv_lines,
        "",
        "## Yang dipakai produk (aturan pemilik diterapkan otomatis; menunggu review pemilik)",
        "",
        "Aturan pemilik: ML dipakai, kecuali median menang nyata.",
        "",
        "| Lama tahap | Mode | Pakai | Model | Hasil uji |",
        "|---|---|---|---|---|",
        *[
            f"| {NAMES[t]} | {MODES[c['mode']]} | {c['pakai'].upper()} | {c['model'] or '—'} "
            f"| {c['hasil_uji']} |"
            for t, c in champs.items()
        ],
        "",
        "Hari H: "
        + "; ".join(f"{e} → {p['metode']}" for e, p in live_pick.items())
        + ". Antrean (timbang, titik sampel, bay) selalu dari simulasi.",
    ]
    DOC.write_text("\n".join(doc) + "\n")
    rentang = ranges(st, ch, lv, live_pick)
    champions = {
        "aturan": "ML kecuali median menang nyata",
        "tahap": champs,
        "hari_h": live_pick,
        "rentang": rentang,
    }
    CHAMPS.write_text(json.dumps(champions, indent=1) + "\n")
    print(f"Tulis {DOC} dan {CHAMPS}")


if __name__ == "__main__":
    main()
