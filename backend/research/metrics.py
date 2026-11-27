"""Ukuran ketepatan dan uji statistik untuk riset ML vs median.

Semua tebakan dibulatkan ke menit SEBELUM masuk ke sini (aturan riset: sama seperti tampilan
aplikasi; tanpa pembulatan, median yang selalu bulat mendapat keuntungan semu di ≤5/10/15 mnt).
"""

import numpy as np
from scipy.stats import wilcoxon

# Ukuran yang makin kecil makin baik; sisanya makin besar makin baik.
LOWER = {"mae", "total_jam", "rmse", "p90", "maks"}
# 8 ukuran yang diuji statistik (sisanya hanya dilaporkan).
TESTED = ["mae", "rmse", "le5", "le10", "le15", "le30", "p90", "h2h"]


def summary(err: np.ndarray) -> dict[str, float]:
    a = np.abs(err)
    return {
        "mae": float(a.mean()),
        "total_jam": float(a.sum() / 60),
        "rmse": float(np.sqrt((err**2).mean())),
        "bias": float(err.mean()),
        "le5": float((a <= 5).mean() * 100),
        "le10": float((a <= 10).mean() * 100),
        "le15": float((a <= 15).mean() * 100),
        "le30": float((a <= 30).mean() * 100),
        "p90": float(np.percentile(a, 90)),
        "maks": float(a.max()),
    }


def head_to_head(
    abs_model: np.ndarray, abs_base: np.ndarray, tie: float = 0.5
) -> tuple[float, float, float]:
    """(% truk model lebih dekat, % lebih jauh, % seri). Seri = selisih ≤ `tie` menit."""
    d = abs_base - abs_model
    win, lose = float((d > tie).mean() * 100), float((d < -tie).mean() * 100)
    return win, lose, 100 - win - lose


def holm(p: list[float]) -> list[float]:
    """Koreksi Holm untuk banyak uji sekaligus."""
    order = np.argsort(p)
    adj, run = np.empty(len(p)), 0.0
    for rank, i in enumerate(order):
        run = max(run, min(1.0, (len(p) - rank) * p[i]))
        adj[i] = run
    return [float(x) for x in adj]


def _diffs(err_m: np.ndarray, err_b: np.ndarray) -> dict[str, float]:
    """Selisih model − pembanding untuk 8 ukuran uji (h2h: % menang − % kalah)."""
    sm, sb = summary(err_m), summary(err_b)
    win, lose, _ = head_to_head(np.abs(err_m), np.abs(err_b))
    return {n: (win - lose) if n == "h2h" else sm[n] - sb[n] for n in TESTED}


def compare(
    y: np.ndarray,
    pred: np.ndarray,
    base: np.ndarray,
    days: np.ndarray,
    B: int = 3000,
    seed: int = 0,
) -> dict[str, dict[str, float | list[float]]]:
    """Model vs pembanding pada 8 ukuran. Rentang 95% dan p dari undi ulang per HARI.

    Per hari, bukan per truk, karena truk di hari yang sama saling memengaruhi.
    """
    err_m, err_b = y - pred, y - base
    uniq = np.unique(days)
    by_day = [np.flatnonzero(days == d) for d in uniq]
    rng = np.random.default_rng(seed)
    boot = [
        _diffs(err_m[s], err_b[s])
        for s in (
            np.concatenate([by_day[k] for k in rng.integers(0, len(uniq), len(uniq))])
            for _ in range(B)
        )
    ]
    obs = _diffs(err_m, err_b)
    out: dict[str, dict[str, float | list[float]]] = {}
    for name in TESTED:
        bs = np.array([b[name] for b in boot])
        p = min(1.0, 2 * min(float((bs <= 0).mean()), float((bs >= 0).mean())))
        better = obs[name] < 0 if name in LOWER else obs[name] > 0
        ci = [float(x) for x in np.percentile(bs, [2.5, 97.5])]
        out[name] = {"diff": obs[name], "p": p, "ci": ci, "better": float(better)}
    same = np.abs(err_m) == np.abs(err_b)
    out["wilcoxon"] = {
        "p": 1.0 if same.all() else float(wilcoxon(np.abs(err_m), np.abs(err_b)).pvalue)
    }
    return out
