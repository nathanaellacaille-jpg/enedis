"""
utils/features.py — Ingénierie des features.

Deux fonctions principales :
  build_features(df)        → matrice features pour classification (1 ligne / compteur)
  build_lr_features(...)    → matrice features pour régression linéaire (1 ligne / pas de temps)
"""

import numpy as np
import pandas as pd
from scipy.fft   import fft, fftfreq
from scipy.stats import kurtosis, skew


# ─────────────────────────────────────────────────────────────────
# FEATURES CLASSIFICATION
# ─────────────────────────────────────────────────────────────────

def _stat_features(s: np.ndarray) -> dict:
    """14 features statistiques sur la série brute de puissance."""
    sc = s[~np.isnan(s)]
    if len(sc) == 0:
        return {k: np.nan for k in [
            "mean","std","cv","min","max","range",
            "p10","p25","p75","p90","iqr",
            "skewness","kurtosis","energy_total",
        ]}
    m = np.mean(sc) + 1e-9
    return {
        "mean":         float(np.mean(sc)),
        "std":          float(np.std(sc)),
        "cv":           float(np.std(sc) / m),
        "min":          float(np.min(sc)),
        "max":          float(np.max(sc)),
        "range":        float(np.max(sc) - np.min(sc)),
        "p10":          float(np.percentile(sc, 10)),
        "p25":          float(np.percentile(sc, 25)),
        "p75":          float(np.percentile(sc, 75)),
        "p90":          float(np.percentile(sc, 90)),
        "iqr":          float(np.percentile(sc, 75) - np.percentile(sc, 25)),
        "skewness":     float(skew(sc)),
        "kurtosis":     float(kurtosis(sc)),
        "energy_total": float(np.sum(sc) * 0.5),
    }


def _temporal_features(sub: pd.DataFrame) -> dict:
    """18 features temporelles : ratios, variabilité inter-jours, jours vides."""
    sub = sub.copy()
    sub["hour"]       = sub["horodate"].dt.hour
    sub["weekday"]    = sub["horodate"].dt.dayofweek
    sub["is_weekend"] = sub["weekday"].isin([5, 6])
    sub["is_night"]   = sub["hour"].between(0, 6)
    sub["date"]       = sub["horodate"].dt.date

    mv   = sub["valeur"].mean() + 1e-9
    m_we = sub.loc[sub["is_weekend"],  "valeur"].mean() + 1e-9
    m_wd = sub.loc[~sub["is_weekend"], "valeur"].mean() + 1e-9
    m_ni = sub.loc[sub["is_night"],    "valeur"].mean() + 1e-9
    m_da = sub.loc[~sub["is_night"],   "valeur"].mean() + 1e-9

    daily_e = sub.groupby("date")["valeur"].sum() * 0.5
    low_thr = np.percentile(sub["valeur"].dropna(), 5)

    feats = {
        "ratio_we_wd":        m_we / m_wd,
        "delta_we_wd":        float(m_we - m_wd),
        "ratio_night_day":    m_ni / m_da,
        "std_daily_energy":   float(daily_e.std()),
        "cv_daily_energy":    float(daily_e.std() / (daily_e.mean() + 1e-9)),
        "frac_low_days":      float((sub.groupby("date")["valeur"].max() < low_thr * 2).mean()),
        "par":                float(sub["valeur"].max() / mv),
        "peak_hour":          float(sub.groupby("hour")["valeur"].mean().idxmax()),
    }
    # Profil par tranche
    for tranche, mask in [
        ("night",   sub["hour"].between(0, 6)),
        ("morning", sub["hour"].between(7, 9)),
        ("midday",  sub["hour"].between(10, 16)),
        ("evening", sub["hour"].between(17, 22)),
    ]:
        feats[f"mean_{tranche}"] = float(sub.loc[mask, "valeur"].mean())
        feats[f"ratio_{tranche}"] = float(sub.loc[mask, "valeur"].mean() / mv)

    # Profil par jour de semaine
    for wd in range(7):
        e = daily_e[sub.groupby("date")["weekday"].first() == wd]
        feats[f"mean_doe_wd{wd}"] = float(e.mean()) if len(e) else 0.0

    return feats


def _fourier_features(s: np.ndarray, fs: float = 2.0) -> dict:
    """10 features spectrales via FFT (fs = 2 ech/h, pas 30 min)."""
    sig = s.copy()
    sig[np.isnan(sig)] = np.nanmedian(sig)
    N       = len(sig)
    freqs   = fftfreq(N, d=1.0 / fs)[:N // 2]
    fft_mag = np.abs(fft(sig))[:N // 2]
    tpow    = np.sum(fft_mag ** 2) + 1e-9

    def band(fl, fh):
        m = (freqs >= fl) & (freqs < fh)
        return float(np.sum(fft_mag[m] ** 2) / tpow)

    def amp(fc, tol=0.005):
        m = np.abs(freqs - fc) < tol
        return float(fft_mag[m].max()) if m.any() else 0.0

    return {
        "fft_amp_daily":          amp(1 / 24),
        "fft_amp_weekly":         amp(1 / 168),
        "fft_power_daily":        band(0.03, 0.05),
        "fft_power_low":          band(0.002, 0.03),
        "fft_power_high":         band(0.10, 1.0),
        "fft_spectral_entropy":   float(
            -np.sum((fft_mag ** 2 / tpow + 1e-12) * np.log(fft_mag ** 2 / tpow + 1e-12))
        ),
        "fft_ratio_daily_low":    amp(1 / 24) / (amp(1 / 168) + 1e-9),
        "fft_spectral_centroid":  float(np.sum(freqs * fft_mag ** 2) / tpow),
    }


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    """
    Construit la matrice de features pour tous les compteurs du DataFrame.
    Retourne un DataFrame indexé par 'id' (1 ligne = 1 compteur).
    """
    records = []
    for mid in df["id"].unique():
        sub = df[df["id"] == mid].copy()
        row = {"id": mid}
        row.update(_stat_features(sub["valeur"].values))
        row.update(_temporal_features(sub))
        row.update(_fourier_features(sub["valeur"].values))
        records.append(row)

    feat_df = pd.DataFrame(records).set_index("id")
    return (
        feat_df
        .replace([np.inf, -np.inf], np.nan)
        .fillna(feat_df.median(numeric_only=True))
    )


# ─────────────────────────────────────────────────────────────────
# FEATURES PRÉVISION
# ─────────────────────────────────────────────────────────────────

def build_lr_features(
    series: np.ndarray,
    timestamps: pd.DatetimeIndex,
    n_lags: int = 48,
    n_fourier: int = 3,
) -> pd.DataFrame:
    """
    Construit la matrice de features pour la régression linéaire de prévision.
    Chaque ligne correspond à un pas de temps t.

    Features :
      - Lags AR       : lag_1 … lag_{n_lags}
      - Lags saisonniers : lag_48, lag_96, lag_336 (J-1, J-2, J-7)
      - Calendaire    : hour, weekday, is_weekend, month
      - Fourier       : sin/cos_day_k, sin/cos_week_k  (k=1..n_fourier)
    """
    df = pd.DataFrame({"y": series})

    # Lags AR
    for lag in range(1, n_lags + 1):
        df[f"lag_{lag}"] = df["y"].shift(lag)

    # Lags saisonniers
    for s_lag in [48, 96, 48 * 7]:
        if s_lag < len(series):
            df[f"lag_s{s_lag}"] = df["y"].shift(s_lag)

    # Calendaire
    if timestamps is not None and len(timestamps) == len(series):
        df["hour"]       = timestamps.hour + timestamps.minute / 60
        df["weekday"]    = timestamps.dayofweek.astype(float)
        df["is_weekend"] = (timestamps.dayofweek >= 5).astype(float)
        df["month"]      = timestamps.month.astype(float)

        # Encodage Fourier
        for k in range(1, n_fourier + 1):
            df[f"sin_day_{k}"]  = np.sin(2 * np.pi * k * df["hour"] / 24)
            df[f"cos_day_{k}"]  = np.cos(2 * np.pi * k * df["hour"] / 24)
            df[f"sin_week_{k}"] = np.sin(2 * np.pi * k * df["weekday"] / 7)
            df[f"cos_week_{k}"] = np.cos(2 * np.pi * k * df["weekday"] / 7)

    return df.drop(columns="y")
