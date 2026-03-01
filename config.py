"""
config.py — Constantes globales, palette, paramètres par défaut.
Importé par tous les modules pour garantir la cohérence.
"""

from dataclasses import dataclass, field
from typing import Dict, List

# ─────────────────────────────────────────────────────────────────
# PALETTE
# ─────────────────────────────────────────────────────────────────
@dataclass(frozen=True)
class Palette:
    # Classes
    RS        : str = "#EF4444"   # rouge  — Résidence Secondaire
    RP        : str = "#3B82F6"   # bleu   — Résidence Principale
    RS_soft   : str = "#FEE2E2"
    RP_soft   : str = "#DBEAFE"

    # Modèles
    LR        : str = "#8B5CF6"   # violet — Régression Linéaire
    ARIMA     : str = "#10B981"   # vert   — ARIMA
    LSTM      : str = "#F59E0B"   # ambre  — LSTM
    NAIVE     : str = "#94A3B8"   # gris   — Naïf

    # UI
    REAL      : str = "#0F172A"   # anthracite — courbe réelle
    GRID      : str = "#F1F5F9"
    BORDER    : str = "#E2E8F0"
    TEXT      : str = "#1E293B"
    TEXT_MUTED: str = "#64748B"

    # Qualitative (multi-compteurs)
    MULTI     : List[str] = field(default_factory=lambda: [
        "#3B82F6","#EF4444","#10B981","#F59E0B",
        "#8B5CF6","#06B6D4","#EC4899","#84CC16",
    ])

PAL = Palette()

# ─────────────────────────────────────────────────────────────────
# PARAMÈTRES PAR DÉFAUT
# ─────────────────────────────────────────────────────────────────
STEPS_PER_DAY   = 48          # pas de 30 min par jour
STEPS_PER_HOUR  = 2

# Classification
CLF_TEST_SIZE   = 0.30
CLF_N_COMP_PCA  = 5
CLF_N_TREES     = 300

# Prévision
FCST_N_LAGS     = 48
FCST_N_FOURIER  = 3
FCST_HORIZON_H  = 24          # heures
FCST_ARIMA_P    = 2
FCST_ARIMA_D    = 1
FCST_ARIMA_Q    = 2

# LSTM
LSTM_SEQ_LEN    = 96
LSTM_HIDDEN     = 64
LSTM_LAYERS     = 2
LSTM_EPOCHS     = 60
LSTM_LR         = 1e-3

# Génération
GEN_DEFAULT_N   = 10
GEN_NOISE_STD   = 0.15        # σ relative pour le bruit

# ─────────────────────────────────────────────────────────────────
# PROFILS DE RÉFÉRENCE (fallback sans données réelles)
# ─────────────────────────────────────────────────────────────────
# Puissance normalisée [0,1] — 48 pas (24h)
import numpy as np

def _make_rp_profile() -> np.ndarray:
    """Résidence Principale : deux pics (matin + soir), stable la nuit."""
    t = np.linspace(0, 1, STEPS_PER_DAY)
    # Nuit : faible
    base  = 0.18
    # Pic matin 7h-9h
    morn  = 0.45 * np.exp(-((t - 7.5/24)**2) / (0.02))
    # Creux midi
    mid   = 0.0
    # Pic soir 18h-22h
    eve   = 0.60 * np.exp(-((t - 19.5/24)**2) / (0.025))
    profile = base + morn + eve
    return np.clip(profile / profile.max(), 0, 1)

def _make_rs_profile() -> np.ndarray:
    """Résidence Secondaire : profil plat bas avec éventuels pics le soir."""
    t = np.linspace(0, 1, STEPS_PER_DAY)
    base  = 0.06
    eve   = 0.35 * np.exp(-((t - 20/24)**2) / (0.03))
    profile = base + eve
    return np.clip(profile / profile.max(), 0, 1)

RP_REFERENCE_PROFILE : np.ndarray = _make_rp_profile()
RS_REFERENCE_PROFILE : np.ndarray = _make_rs_profile()

# ─────────────────────────────────────────────────────────────────
# LABELS FR
# ─────────────────────────────────────────────────────────────────
DAY_FR: Dict[str, str] = {
    "Monday":"Lundi","Tuesday":"Mardi","Wednesday":"Mercredi",
    "Thursday":"Jeudi","Friday":"Vendredi",
    "Saturday":"Samedi","Sunday":"Dimanche",
}
DAY_FR_SHORT: Dict[str, str] = {
    "Monday":"Lun","Tuesday":"Mar","Wednesday":"Mer",
    "Thursday":"Jeu","Friday":"Ven","Saturday":"Sam","Sunday":"Dim",
}
