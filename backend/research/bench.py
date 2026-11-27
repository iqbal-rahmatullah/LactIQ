"""Harness: median per farm vs 8 algoritma ML, walk-forward per bulan.

- Tuning (Optuna TPE, seed 0): skor = rata-rata meleset validasi Juli dan Agustus, tiap kali
  dilatih dengan semua bulan sebelumnya.
- Uji akhir: September dan Oktober, model dilatih ulang tiap bulan dengan semua data sebelumnya.
- Juara ML dipilih dari skor validasi (bukan dari hasil uji), supaya tidak memilih yang
  kebetulan menang di uji.
"""

import warnings
from typing import Any

import lightgbm as lgb
import numpy as np
import optuna
import pandas as pd
import xgboost as xgb
from catboost import CatBoostRegressor
from sklearn.ensemble import (
    ExtraTreesRegressor,
    HistGradientBoostingRegressor,
    RandomForestRegressor,
)
from sklearn.impute import SimpleImputer
from sklearn.linear_model import QuantileRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")
optuna.logging.set_verbosity(optuna.logging.WARNING)

TRIALS = {"HistGB": 30, "LightGBM": 40, "XGBoost": 30, "CatBoost": 20}
TUNE_MONTHS, TEST_MONTHS = (7, 8), (9, 10)


def fixed_models() -> dict[str, Any]:
    def imp(m: Any) -> Any:
        return make_pipeline(SimpleImputer(strategy="median"), m)

    return {
        "Regresi kuantil linear": imp(
            make_pipeline(StandardScaler(), QuantileRegressor(quantile=0.5, alpha=1e-3))
        ),
        "Random forest": imp(
            RandomForestRegressor(
                400, min_samples_leaf=50, max_features=0.5, n_jobs=8, random_state=0
            )
        ),
        "ExtraTrees": imp(
            ExtraTreesRegressor(
                400, min_samples_leaf=50, max_features=0.5, n_jobs=8, random_state=0
            )
        ),
    }


def make(kind: str, p: dict[str, Any]) -> Any:
    if kind == "HistGB":
        return HistGradientBoostingRegressor(loss="absolute_error", random_state=0, **p)
    if kind == "LightGBM":
        return lgb.LGBMRegressor(
            objective="l1", verbose=-1, n_jobs=8, random_state=0, bagging_freq=1, **p
        )
    if kind == "XGBoost":
        return xgb.XGBRegressor(
            objective="reg:absoluteerror", tree_method="hist", n_jobs=8, random_state=0, **p
        )
    return CatBoostRegressor(loss_function="MAE", verbose=0, thread_count=8, random_seed=0, **p)


def space(kind: str, t: optuna.Trial) -> dict[str, Any]:
    lr = t.suggest_float("learning_rate", 0.005, 0.1, log=True)
    leaf = t.suggest_int("min_leaf", 20, 400, log=True)
    if kind == "HistGB":
        return {
            "learning_rate": lr,
            "min_samples_leaf": leaf,
            "max_iter": t.suggest_int("max_iter", 100, 1200, log=True),
            "max_leaf_nodes": t.suggest_int("max_leaf_nodes", 4, 63, log=True),
            "l2_regularization": t.suggest_float("l2", 1e-3, 10, log=True),
            "max_features": t.suggest_float("max_features", 0.4, 1),
        }
    if kind == "LightGBM":
        return {
            "learning_rate": lr,
            "min_child_samples": leaf,
            "n_estimators": t.suggest_int("n_estimators", 100, 1500, log=True),
            "num_leaves": t.suggest_int("num_leaves", 4, 64, log=True),
            "bagging_fraction": t.suggest_float("bagging_fraction", 0.5, 1),
            "feature_fraction": t.suggest_float("feature_fraction", 0.4, 1),
            "reg_lambda": t.suggest_float("reg_lambda", 1e-3, 10, log=True),
        }
    if kind == "XGBoost":
        return {
            "learning_rate": lr,
            "min_child_weight": float(leaf) / 8,
            "n_estimators": t.suggest_int("n_estimators", 100, 1500, log=True),
            "max_depth": t.suggest_int("max_depth", 2, 8),
            "subsample": t.suggest_float("subsample", 0.5, 1),
            "colsample_bytree": t.suggest_float("colsample_bytree", 0.4, 1),
            "reg_lambda": t.suggest_float("reg_lambda", 1e-3, 10, log=True),
        }
    return {
        "learning_rate": lr,
        "min_data_in_leaf": leaf,
        "iterations": t.suggest_int("iterations", 200, 1500, log=True),
        "depth": t.suggest_int("depth", 3, 8),
        "l2_leaf_reg": t.suggest_float("l2_leaf_reg", 1, 20, log=True),
    }


def median_by_farm(y: pd.Series, farm: pd.Series, train: pd.Series, test: pd.Series) -> np.ndarray:
    med = y[train].groupby(farm[train]).median()
    return farm[test].map(med).fillna(y[train].median()).to_numpy(float)


def tune(
    kind: str, X: pd.DataFrame, y: pd.Series, month: pd.Series, n_trials: int
) -> dict[str, Any]:
    """Optuna TPE (seed 0): skor = rata-rata meleset validasi Juli dan Agustus."""

    def score(t: optuna.Trial) -> float:
        errs = []
        for v in TUNE_MONTHS:
            model = make(kind, space(kind, t)).fit(X[month < v], y[month < v])
            errs.append(
                np.abs(y[month == v].to_numpy() - np.round(model.predict(X[month == v]))).mean()
            )
        return float(np.mean(errs))

    study = optuna.create_study(direction="minimize", sampler=optuna.samplers.TPESampler(seed=0))
    study.optimize(score, n_trials=n_trials)
    return _from_trial(kind, study.best_trial.params)


def run(
    X: pd.DataFrame,
    y: pd.Series,
    farm: pd.Series,
    month: pd.Series,
    trials: dict[str, int] = TRIALS,
) -> dict[str, Any]:
    """Tebakan semua model untuk bulan uji + skor validasi untuk memilih juara."""

    def fold_preds(model_fn: Any) -> list[np.ndarray]:
        return [
            model_fn().fit(X[month < v], y[month < v]).predict(X[month == v]) for v in TUNE_MONTHS
        ]

    def fold_mae(preds: list[np.ndarray]) -> float:
        return float(
            np.mean(
                [
                    np.abs(y[month == v].to_numpy() - np.round(p)).mean()
                    for v, p in zip(TUNE_MONTHS, preds, strict=True)
                ]
            )
        )

    params: dict[str, dict[str, Any]] = {}
    val: dict[str, float] = {}
    val_preds: dict[str, list[np.ndarray]] = {}
    for kind, n in trials.items():
        params[kind] = tune(kind, X, y, month, n)
        val_preds[kind] = fold_preds(lambda k=kind: make(k, params[k]))
        val[kind] = fold_mae(val_preds[kind])
    val["Gabungan boosting"] = fold_mae(
        [np.mean([val_preds[k][i] for k in trials], axis=0) for i in range(len(TUNE_MONTHS))]
    )
    for name, model in fixed_models().items():
        val[name] = fold_mae(fold_preds(lambda m=model: m))
    val["Median per farm"] = fold_mae(
        [median_by_farm(y, farm, month < v, month == v) for v in TUNE_MONTHS]
    )

    pred: dict[str, list[np.ndarray]] = {}
    for m in TEST_MONTHS:
        tr, te = month < m, month == m
        rows = {"Median per farm": median_by_farm(y, farm, tr, te)}
        for name, model in fixed_models().items():
            rows[name] = model.fit(X[tr], y[tr]).predict(X[te])
        for kind in trials:
            rows[kind] = make(kind, params[kind]).fit(X[tr], y[tr]).predict(X[te])
        rows["Gabungan boosting"] = np.mean([rows[k] for k in trials], axis=0)
        for name, p in rows.items():
            pred.setdefault(name, []).append(np.round(p))
    ml = [k for k in val if k != "Median per farm"]
    return {
        "idx": np.flatnonzero(month.isin(TEST_MONTHS).to_numpy()),
        "pred": {k: np.concatenate(v) for k, v in pred.items()},
        "val": val,
        "params": params,
        "champion": min(ml, key=lambda k: val[k]),
    }


def _from_trial(kind: str, best: dict[str, Any]) -> dict[str, Any]:
    """Ubah parameter Optuna (nama ruang) menjadi parameter model."""
    return space(kind, optuna.trial.FixedTrial(best))
