"""
utils/parsing.py — Parsing robuste des fichiers CSV Enedis.

Deux fonctions principales :
  parse_enedis_csv(bytes)  → DataFrame [id, horodate, valeur]
  parse_labels_csv(bytes)  → (labels_dict, clusters_dict)
      labels_dict   : {id_str : 'RS' | 'RP'}   (label 0 → RP, label 1 → RS)
      clusters_dict : {id_str : int}             (sous-groupe 0-N)

Format labels attendu :
  id,label,cluster
  1704875583,0,3      ← 0 = RP
  11239534806,1,6     ← 1 = RS

Format timeseries attendu :
  id (ou pdl/prm) | horodate (ou timestamp) | valeur (ou puissance) [kW]
  Séparateur , ou ;  ·  Timezone UTC ou Europe/Paris
"""

import io
import pandas as pd
import streamlit as st


# Synonymes acceptés pour chaque colonne cible
_COL_SYNONYMS = {
    "id":       {"id","identifiant","pdl","prm","meter_id","compteur"},
    "horodate": {"horodate","horodatage","timestamp","date","datetime","date_heure","time"},
    "valeur":   {"valeur","value","puissance","consommation","conso","p","kw","watt"},
}


def _detect_column_mapping(columns: list[str]) -> dict[str, str]:
    mapping = {}
    for col in columns:
        c_norm = col.strip().lower()
        for target, synonyms in _COL_SYNONYMS.items():
            if c_norm in synonyms and target not in mapping.values():
                mapping[col] = target
                break
    return mapping


def parse_enedis_csv(file_bytes: bytes) -> pd.DataFrame:
    """
    Parse un fichier CSV Enedis et retourne un DataFrame normalisé
    avec les colonnes : id (str), horodate (DatetimeTZDtype), valeur (float64).

    Lève une erreur Streamlit si les colonnes requises sont introuvables.
    """
    raw        = file_bytes.decode("utf-8", errors="replace")
    first_line = raw.splitlines()[0] if raw.splitlines() else ""

    # ── Détection du format doublement quoté ────────────────────
    if first_line.startswith('"') and '""' in first_line:
        rows = []
        for line in raw.splitlines():
            line = line.strip()
            if not line:
                continue
            inner = line[1:-1] if (line.startswith('"') and line.endswith('"')) else line
            inner = inner.replace('""', "\x00")
            rows.append([p.replace("\x00", "") for p in inner.split(",")])
        if not rows:
            st.error("Fichier vide ou illisible.")
            st.stop()
        df = pd.DataFrame(rows[1:], columns=rows[0])

    # ── CSV standard ─────────────────────────────────────────────
    else:
        sep = ";" if first_line.count(";") > first_line.count(",") else ","
        try:
            df = pd.read_csv(io.BytesIO(file_bytes), sep=sep, dtype=str)
        except Exception as e:
            st.error(f"Erreur de lecture CSV : {e}")
            st.stop()
        df.columns = df.columns.str.strip().str.lower()

    # ── Normalisation des colonnes ────────────────────────────────
    col_map = _detect_column_mapping(list(df.columns))
    df      = df.rename(columns=col_map)

    missing = {"id", "horodate", "valeur"} - set(df.columns)
    if missing:
        st.error(
            f"**Colonnes manquantes** : `{missing}`  \n"
            f"Colonnes trouvées : `{list(df.columns)}`  \n"
            f"Colonnes attendues : `id` (ou pdl/prm), `horodate` (ou timestamp), `valeur` (ou puissance)"
        )
        st.stop()

    # ── Typage ───────────────────────────────────────────────────
    df["valeur"] = pd.to_numeric(df["valeur"], errors="coerce")
    df["id"]     = df["id"].astype(str).str.strip()

    try:
        df["horodate"] = (
            pd.to_datetime(df["horodate"], utc=True)
            .dt.tz_convert("Europe/Paris")
        )
    except Exception:
        try:
            df["horodate"] = pd.to_datetime(df["horodate"], errors="coerce")
        except Exception:
            st.error("Impossible de parser la colonne `horodate`.")
            st.stop()

    # ── Nettoyage ────────────────────────────────────────────────
    n_before = len(df)
    df = df.dropna(subset=["horodate"]).sort_values(["id", "horodate"]).reset_index(drop=True)
    n_after  = len(df)

    if n_after < n_before:
        st.warning(f"⚠️ {n_before - n_after} lignes supprimées (horodate invalide).")

    if df.empty:
        st.error("Le fichier ne contient aucune ligne valide après nettoyage.")
        st.stop()

    return df


# ─────────────────────────────────────────────────────────────────
# PARSING DU FICHIER DE LABELS
# ─────────────────────────────────────────────────────────────────

def parse_labels_csv(file_bytes: bytes) -> tuple[dict, dict]:
    """
    Parse un fichier de labels au format :
        id,label,cluster
        1704875583,0,3
        11239534806,1,6

    Convention : label 0 → 'RP'  ·  label 1 → 'RS'

    Retourne :
        labels_dict   : {str(id) : 'RS' | 'RP'}
        clusters_dict : {str(id) : int}
    """
    raw = file_bytes.decode("utf-8", errors="replace")
    sep = ";" if raw.splitlines()[0].count(";") > raw.splitlines()[0].count(",") else ","
    try:
        df = pd.read_csv(io.BytesIO(file_bytes), sep=sep, dtype=str)
        df.columns = df.columns.str.strip().str.lower()
    except Exception as e:
        st.error(f"Impossible de lire le fichier de labels : {e}")
        st.stop()

    # Colonnes requises
    missing = {"id", "label"} - set(df.columns)
    if missing:
        st.error(
            f"Fichier de labels : colonnes manquantes `{missing}`.  \n"
            f"Format attendu : `id,label,cluster`  \n"
            f"Colonnes trouvées : `{list(df.columns)}`"
        )
        st.stop()

    df["id"]    = df["id"].astype(str).str.strip()
    df["label"] = pd.to_numeric(df["label"], errors="coerce")

    invalid = df["label"].isna().sum()
    if invalid:
        st.warning(f"⚠️ {invalid} ligne(s) avec label invalide ignorées.")
    df = df.dropna(subset=["label"])
    df["label"] = df["label"].astype(int)

    unknown = set(df["label"].unique()) - {0, 1}
    if unknown:
        st.warning(f"⚠️ Valeurs de label inconnues ignorées : {unknown}. Seuls 0 et 1 sont reconnus.")
        df = df[df["label"].isin([0, 1])]

    # Mapping : 0 → RP, 1 → RS
    labels_dict = {row["id"]: ("RS" if row["label"] == 1 else "RP")
                   for _, row in df.iterrows()}

    # Clusters (optionnel)
    clusters_dict: dict = {}
    if "cluster" in df.columns:
        df["cluster"] = pd.to_numeric(df["cluster"], errors="coerce")
        clusters_dict = {row["id"]: int(row["cluster"])
                         for _, row in df.iterrows()
                         if pd.notna(row.get("cluster"))}

    n_rs = sum(1 for v in labels_dict.values() if v == "RS")
    n_rp = sum(1 for v in labels_dict.values() if v == "RP")
    st.toast(f"✅ Labels chargés : {n_rs} RS · {n_rp} RP "
             f"{'· ' + str(len(clusters_dict)) + ' clusters' if clusters_dict else ''}",
             icon="🏷️")

    return labels_dict, clusters_dict
