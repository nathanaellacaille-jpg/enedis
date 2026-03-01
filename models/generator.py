"""
models/generator.py — Générateur de courbes de consommation synthétiques.

Deux modes :
  1. Avec données réelles  : apprend les profils RS/RP depuis les données,
                             modélise la variabilité via GMM ou bruit gaussien structuré.
  2. Sans données (défaut) : utilise des profils de référence (config.py)
                             avec variabilité paramétrique.

Chaque courbe générée couvre N jours à pas 30 min.
"""

from __future__ import annotations
import numpy as np
import pandas as pd
from typing import Optional

from config import (
    RP_REFERENCE_PROFILE, RS_REFERENCE_PROFILE,
    STEPS_PER_DAY, GEN_NOISE_STD,
)


class CurveGenerator:
    """
    Génère des courbes de charge synthétiques réalistes pour RS et RP.

    Méthode :
      1. Profil moyen journalier appris ou de référence (48 pas)
      2. Amplitude (énergie journalière) tirée d'une loi log-normale
         calibrée sur les données réelles ou des valeurs par défaut
      3. Variabilité intra-journalière : bruit AR(1) structuré (lissé)
      4. Variabilité inter-jours : modulation de l'amplitude par jour
      5. Effet weekend : ratio WE/semaine appris ou paramétrique
    """

    # Paramètres par défaut (aucune donnée réelle)
    _DEFAULTS = {
        "RP": {
            "energy_mean_kWh": 15.0,   # énergie journalière moyenne
            "energy_std_kWh":   3.0,
            "noise_std":        0.12,
            "we_ratio":         1.05,   # WE ≈ semaine pour RP
            "amplitude_kW":    10.0,   # amplitude max typique
        },
        "RS": {
            "energy_mean_kWh":  8.0,
            "energy_std_kWh":   6.0,   # forte variabilité
            "noise_std":        0.25,
            "we_ratio":         1.80,   # WE >> semaine pour RS
            "amplitude_kW":     6.0,
        },
    }

    def __init__(self):
        self._profiles   : dict[str, np.ndarray] = {
            "RP": RP_REFERENCE_PROFILE.copy(),
            "RS": RS_REFERENCE_PROFILE.copy(),
        }
        self._params     : dict[str, dict] = {k: v.copy() for k, v in self._DEFAULTS.items()}
        self._is_fitted  = False
        self._rng        = np.random.default_rng(seed=None)

    # ─────────────────────────────────────────────────────────────
    # CALIBRATION SUR DONNÉES RÉELLES
    # ─────────────────────────────────────────────────────────────

    def fit(self, df: pd.DataFrame, labels: dict[str, str]) -> "CurveGenerator":
        """
        Calibre le générateur à partir des données réelles.

        df     : DataFrame avec colonnes id, horodate, valeur
        labels : {meter_id: 'RS'|'RP'}
        """
        df = df.copy()
        df["type"]    = df["id"].map(labels).fillna("RP")
        df["hour"]    = df["horodate"].dt.hour
        df["minute"]  = df["horodate"].dt.minute
        df["slot"]    = df["hour"] * 2 + (df["minute"] // 30)
        df["weekday"] = df["horodate"].dt.dayofweek
        df["date"]    = df["horodate"].dt.date

        for typ in ["RS", "RP"]:
            sub = df[df["type"] == typ]
            if len(sub) < 2 * STEPS_PER_DAY:
                continue  # pas assez de données → garder les valeurs par défaut

            # Profil moyen par slot (normalisé [0,1])
            profile = sub.groupby("slot")["valeur"].mean().reindex(range(STEPS_PER_DAY), fill_value=0)
            p_arr   = profile.values.astype(float)
            vmax    = p_arr.max()
            if vmax > 0:
                self._profiles[typ] = p_arr / vmax

            # Énergie journalière
            daily_e  = sub.groupby(["id","date"])["valeur"].sum() * 0.5
            e_vals   = daily_e.dropna().values
            if len(e_vals) > 2:
                self._params[typ]["energy_mean_kWh"] = float(np.mean(e_vals))
                self._params[typ]["energy_std_kWh"]  = float(np.std(e_vals))
                self._params[typ]["amplitude_kW"]    = float(sub["valeur"].quantile(0.95))

            # Ratio WE / Semaine
            sub_we  = sub[sub["weekday"].isin([5,6])]["valeur"].mean()
            sub_wd  = sub[~sub["weekday"].isin([5,6])]["valeur"].mean()
            if sub_wd > 0:
                self._params[typ]["we_ratio"] = float(sub_we / sub_wd)

        self._is_fitted = True
        return self

    # ─────────────────────────────────────────────────────────────
    # GÉNÉRATION
    # ─────────────────────────────────────────────────────────────

    def generate(
        self,
        curve_type: str,
        n_curves: int = 10,
        n_days: int = 7,
        noise_std: Optional[float] = None,
        seed: Optional[int] = None,
    ) -> pd.DataFrame:
        """
        Génère n_curves courbes synthétiques de type 'RS' ou 'RP'.

        Retourne un DataFrame avec colonnes :
          curve_id | slot | jour | valeur | energie_kWh
        """
        if curve_type not in ("RS", "RP"):
            raise ValueError("curve_type doit être 'RS' ou 'RP'")

        rng    = np.random.default_rng(seed)
        p      = self._params[curve_type]
        prof   = self._profiles[curve_type]        # (48,)
        σ      = noise_std if noise_std is not None else p["noise_std"]

        records = []

        for cid in range(n_curves):
            # ── Amplitude de base (log-normale par jour) ─────────
            log_mu  = np.log(max(p["energy_mean_kWh"], 0.5))
            log_sig = max(np.log1p(p["energy_std_kWh"] / (p["energy_mean_kWh"] + 1e-9)), 0.05)
            daily_energies = rng.lognormal(log_mu, log_sig, size=n_days)

            for day_idx in range(n_days):
                # Effet weekend
                weekday = day_idx % 7
                we_mod  = p["we_ratio"] if weekday >= 5 else 1.0

                # Profil journalier avec bruit lissé AR(1)
                e_d     = daily_energies[day_idx] * we_mod
                ar_noise = _ar1_noise(STEPS_PER_DAY, σ, rng=rng)

                # Profil → amplitude en kW
                prof_scaled = prof * p["amplitude_kW"] * we_mod
                curve_day   = prof_scaled * (1 + ar_noise)
                curve_day   = np.clip(curve_day, 0, None)

                # Recalage de l'énergie
                e_cur = curve_day.sum() * 0.5
                if e_cur > 0:
                    curve_day = curve_day * (e_d / e_cur)

                for slot, val in enumerate(curve_day):
                    records.append({
                        "curve_id":    f"{curve_type}_{cid+1:03d}",
                        "curve_type":  curve_type,
                        "day":         day_idx,
                        "weekday":     weekday,
                        "slot":        slot,
                        "heure_dec":   slot / 2,
                        "valeur":      float(val),
                    })

        df_gen = pd.DataFrame(records)

        # Énergie journalière par courbe
        df_gen["energie_kWh"] = df_gen["valeur"] * 0.5
        return df_gen

    def generate_mixed(
        self,
        n_rs: int = 10,
        n_rp: int = 10,
        n_days: int = 7,
        noise_std: Optional[float] = None,
        seed: Optional[int] = None,
    ) -> pd.DataFrame:
        """Génère un dataset mixte RS + RP."""
        df_rs = self.generate("RS", n_rs, n_days, noise_std, seed)
        df_rp = self.generate("RP", n_rp, n_days,
                              noise_std, (seed + 1) if seed else None)
        return pd.concat([df_rs, df_rp], ignore_index=True)

    # ─────────────────────────────────────────────────────────────
    # STATS RÉSUMÉ
    # ─────────────────────────────────────────────────────────────

    def summary(self, curve_type: str) -> dict:
        p = self._params[curve_type]
        return {
            "Type":                curve_type,
            "Énergie moy. (kWh/j)": f"{p['energy_mean_kWh']:.1f}",
            "Énergie std (kWh/j)": f"{p['energy_std_kWh']:.1f}",
            "Amplitude max (kW)":  f"{p['amplitude_kW']:.1f}",
            "Ratio WE/Semaine":    f"{p['we_ratio']:.2f}",
            "Calibré sur données": str(self._is_fitted),
        }


# ─────────────────────────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────────────────────────

def _ar1_noise(n: int, sigma: float, phi: float = 0.6,
               rng: np.random.Generator = None) -> np.ndarray:
    """
    Génère du bruit AR(1) lissé.
    phi contrôle l'autocorrélation (0 = bruit blanc, 0.9 = très lissé).
    """
    if rng is None:
        rng = np.random.default_rng()
    noise = np.zeros(n)
    eps   = rng.normal(0, sigma, n)
    for t in range(1, n):
        noise[t] = phi * noise[t-1] + eps[t]
    return noise
