"""
Page 1 — Classification RS / RP
Charge un modèle sauvegardé, prédit le type de résidence, explique le résultat
en langage clair pour un public non technique.
"""

import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

import pickle
from pathlib import Path
from datetime import datetime

import numpy as np
import pandas as pd
import streamlit as st
import plotly.graph_objects as go
import plotly.express as px

from utils.parsing     import parse_enedis_csv, parse_labels_csv
from utils.features    import build_features
from models.classifier import RSRPClassifier, auto_label, balanced_test_split
from config import PAL, CLF_N_COMP_PCA

# ─────────────────────────────────────────────────────────────────
# PERSISTANCE DU MODÈLE
# ─────────────────────────────────────────────────────────────────
MODEL_DIR  = Path(__file__).parent.parent / "saved_models"
MODEL_PATH = MODEL_DIR / "classifier.pkl"
META_PATH  = MODEL_DIR / "classifier_meta.pkl"

def save_model(clf: RSRPClassifier, meta: dict):
    MODEL_DIR.mkdir(exist_ok=True)
    with open(MODEL_PATH, "wb") as f: pickle.dump(clf, f)
    with open(META_PATH,  "wb") as f: pickle.dump(meta, f)

def load_model():
    if not MODEL_PATH.exists(): return None, None
    try:
        with open(MODEL_PATH, "rb") as f: clf  = pickle.load(f)
        with open(META_PATH,  "rb") as f: meta = pickle.load(f)
        return clf, meta
    except Exception:
        return None, None

# ─────────────────────────────────────────────────────────────────
# TEXTES ACCESSIBLES
# ─────────────────────────────────────────────────────────────────
FEATURE_STORIES = {
    "cv":               ("🎢", "Irrégularité de consommation",
                         "RP = conso régulière · RS = forte variabilité"),
    "ratio_we_wd":      ("📅", "Activité week-end vs semaine",
                         "RP ≈ identique · RS = beaucoup plus le WE"),
    "cv_daily_energy":  ("📊", "Variation jour à jour",
                         "RP = stable · RS = certains jours quasi-vides"),
    "frac_low_days":    ("🌑", "Jours d'inoccupation",
                         "RP ≈ 0% · RS = souvent >20%"),
    "fft_spectral_entropy": ("🎵","Régularité du rythme",
                             "RP = signal structuré · RS = signal chaotique"),
    "fft_power_daily":  ("🌅", "Force du cycle 24 h",
                         "RP = fort cycle jour/nuit · RS = cycle faible"),
}

# ─────────────────────────────────────────────────────────────────
# HELPERS UI
# ─────────────────────────────────────────────────────────────────
def _kpi(label, value, sub="", border="#3B82F6"):
    return f"""
<div style="background:#fff;border-left:4px solid {border};border-radius:0 8px 8px 0;
            padding:.85rem 1.1rem;box-shadow:0 1px 4px rgba(0,0,0,.05)">
  <div style="font-size:.62rem;font-family:var(--mono);color:#64748B;
              text-transform:uppercase;letter-spacing:.1em;margin-bottom:.25rem">{label}</div>
  <div style="font-size:1.55rem;font-weight:700;font-family:var(--mono);color:#0F172A">{value}</div>
  {"<div style='font-size:.7rem;color:#64748B;margin-top:.2rem'>"+sub+"</div>" if sub else ""}
</div>"""

def _callout(icon, title, body, bg="#F8FAFC", border="#E2E8F0"):
    return f"""
<div style="background:{bg};border:1px solid {border};border-radius:10px;
            padding:1rem 1.25rem;margin-bottom:.8rem">
  <div style="font-size:1.3rem;margin-bottom:.3rem">{icon}</div>
  <div style="font-weight:600;color:#0F172A;margin-bottom:.3rem;font-size:.95rem">{title}</div>
  <div style="font-size:.87rem;color:#334155;line-height:1.65">{body}</div>
</div>"""

# ─────────────────────────────────────────────────────────────────
# HEADER
# ─────────────────────────────────────────────────────────────────
st.markdown("""
<div class="page-hero">
  <div class="page-hero-title">🏠 Classification RS / RP</div>
  <div class="page-hero-sub">
    Résidence Principale ou Secondaire ?
    Chargez une courbe de consommation pour obtenir la réponse instantanément.
  </div>
</div>""", unsafe_allow_html=True)

# ─────────────────────────────────────────────────────────────────
# SIDEBAR
# ─────────────────────────────────────────────────────────────────
with st.sidebar:
    st.markdown("### 📂 Fichiers")
    up_train = st.file_uploader("CSV timeseries (multi-compteurs)",
                                type=["csv","txt"], key="clf_train",
                                help="Colonnes : id · horodate · valeur (kW)")
    up_labels_file = st.file_uploader("CSV labels (optionnel)",
                                type=["csv","txt"], key="clf_labels",
                                help="Colonnes : id · label (0=RP, 1=RS) · cluster")
    up_pred  = st.file_uploader("CSV à analyser (optionnel)",
                                type=["csv","txt"], key="clf_pred",
                                help="Laissez vide pour analyser le CSV d'entraînement")
    st.markdown("---")
    st.markdown("### ⚙️ Réglages")
    model_choice = st.selectbox("Algorithme",
                                ["Random Forest","Logistic Regression","MLP"])
    if up_labels_file is None:
        n_comp = st.slider("Précision du regroupement initial", 2, 10, CLF_N_COMP_PCA,
                           help="Composantes PCA pour la labellisation automatique KMeans")
    else:
        n_comp = CLF_N_COMP_PCA
    rs_    = int(st.number_input("Graine aléatoire", value=42, step=1))
    st.markdown("---")
    # Statut modèle
    clf_disk, meta_disk = load_model()
    if clf_disk:
        src_labels = meta_disk.get("labels_source","auto")
        src_badge  = "🏷️ Labels réels" if src_labels == "file" else "🤖 Auto-label KMeans"
        st.success(f"✅ **Modèle chargé**\n\n"
                   f"Entraîné le {meta_disk.get('date','?')}\n\n"
                   f"{meta_disk.get('n_meters','?')} compteurs · {src_badge}")
        if st.button("🗑️ Réinitialiser le modèle"):
            MODEL_PATH.unlink(missing_ok=True)
            META_PATH.unlink(missing_ok=True)
            st.rerun()
    else:
        st.info("Aucun modèle sauvegardé.\nUploadez un CSV timeseries.")

# ─────────────────────────────────────────────────────────────────
# ÉTAT VIDE
# ─────────────────────────────────────────────────────────────────
if up_train is None and clf_disk is None:
    cols = st.columns(3)
    for col, ico, num, txt in [
        (cols[0], "📂", "1", "Chargez un CSV timeseries avec l'historique de consommation de vos compteurs"),
        (cols[1], "🏷️", "2", "Ajoutez (optionnel) un CSV labels id·label·cluster pour utiliser vos vraies étiquettes RS/RP"),
        (cols[2], "💬", "3", "Obtenez une prédiction claire avec une explication compréhensible par tous"),
    ]:
        col.markdown(f"""
<div style="text-align:center;padding:1.5rem 1rem;background:#fff;
            border:1px solid #E2E8F0;border-radius:10px">
  <div style="font-size:2rem">{ico}</div>
  <div style="font-size:.6rem;font-family:var(--mono);color:#94A3B8;
              text-transform:uppercase;letter-spacing:.12em;margin:.5rem 0 .25rem">Étape {num}</div>
  <div style="font-size:.84rem;color:#1E293B">{txt}</div>
</div>""", unsafe_allow_html=True)
    st.stop()

# ─────────────────────────────────────────────────────────────────
# PARSING DES LABELS (si fournis)
# ─────────────────────────────────────────────────────────────────
labels_dict:   dict = {}   # {str(id): 'RS'|'RP'}
clusters_dict: dict = {}   # {str(id): int}
labels_source: str  = "auto"

if up_labels_file is not None:
    labels_dict, clusters_dict = parse_labels_csv(up_labels_file.read())
    labels_source = "file"
    n_labels = len(labels_dict)
    n_rs_lab = sum(1 for v in labels_dict.values() if v == "RS")
    n_rp_lab = n_labels - n_rs_lab
    st.markdown(_callout(
        "🏷️", f"Labels réels chargés — {n_labels} compteurs",
        f"**{n_rs_lab} Résidences Secondaires (RS)** · "
        f"**{n_rp_lab} Résidences Principales (RP)**"
        + (f" · {len(set(clusters_dict.values()))} clusters" if clusters_dict else "")
        + "  \nLes étiquettes fournies remplacent la labellisation automatique KMeans.",
        bg="#EFF6FF", border="#3B82F6",
    ), unsafe_allow_html=True)

# ─────────────────────────────────────────────────────────────────
# CHARGEMENT / ENTRAÎNEMENT
# ─────────────────────────────────────────────────────────────────
def _build_y_from_labels(X: pd.DataFrame, lab_dict: dict) -> np.ndarray:
    """Construit y à partir du dict de labels — np.nan pour les compteurs absents."""
    return np.array([lab_dict.get(str(mid), None) for mid in X.index])

@st.cache_data(show_spinner="Extraction des signaux de consommation…")
def featurize(raw: bytes, n_comp: int, rs: int, raw_labels: bytes | None):
    df = parse_enedis_csv(raw)
    X  = build_features(df)
    if raw_labels is not None:
        lab_d, _ = parse_labels_csv(raw_labels)
        y = _build_y_from_labels(X, lab_d)
        # Conserver uniquement les compteurs avec un label connu
        mask = np.array([v is not None for v in y])
        X    = X[mask]
        y    = y[mask]
    else:
        y = auto_label(X, n_comp=n_comp, rs=rs)
    return df, X, y

raw_labels_bytes = up_labels_file.read() if up_labels_file is not None else None
# re-wind si déjà lu
if up_labels_file is not None:
    up_labels_file.seek(0)
    raw_labels_bytes = up_labels_file.read()

if up_train is not None:
    raw_bytes = up_train.read()
    df_train, X_full, y_auto = featurize(raw_bytes, n_comp, rs_, raw_labels_bytes)

    @st.cache_resource(show_spinner="Entraînement du classificateur…")
    def do_train(raw, nc, rs, raw_lab):
        _df, _X, _y = featurize(raw, nc, rs, raw_lab)
        X_tr, X_te, y_tr, y_te = balanced_test_split(_X.values, _y, rs=rs)
        _clf = RSRPClassifier(random_state=rs)
        _clf.fit(pd.DataFrame(X_tr, columns=_X.columns), y_tr)
        return _clf, _clf.evaluate(X_te, y_te), X_te, y_te

    clf, eval_res, X_te_eval, y_te_eval = do_train(raw_bytes, n_comp, rs_, raw_labels_bytes)
    meta = {
        "n_meters":      len(X_full),
        "n_rs":          int((y_auto=="RS").sum()),
        "n_rp":          int((y_auto=="RP").sum()),
        "feat_cols":     list(X_full.columns),
        "date":          datetime.now().strftime("%d/%m/%Y %H:%M"),
        "labels_source": labels_source,
    }
    save_model(clf, meta)
    st.toast("💾 Modèle sauvegardé", icon="✅")

elif clf_disk is not None:
    clf       = clf_disk
    meta      = meta_disk
    X_full    = None
    y_auto    = None
    eval_res  = None
    df_train  = None

else:
    st.warning("Uploadez un fichier CSV timeseries pour commencer."); st.stop()

# Source de données pour les prédictions
if up_pred is not None:
    df_src   = parse_enedis_csv(up_pred.read())
    X_src    = build_features(df_src)
elif X_full is not None:
    df_src   = df_train
    X_src    = X_full
else:
    st.info("Uploadez un CSV à analyser dans la sidebar."); st.stop()

# Alignement des features
feat_cols = meta.get("feat_cols", list(X_src.columns))
def align(X: pd.DataFrame) -> np.ndarray:
    out = np.zeros((len(X), len(feat_cols)))
    for i, c in enumerate(feat_cols):
        if c in X.columns: out[:,i] = X[c].values
    return out

# Prédictions batch
preds_list = []
for mid in X_src.index:
    p = clf.predict_single(align(X_src.loc[[mid]])[0], model_name=model_choice)
    preds_list.append({"id": mid, **p})
df_all_preds = pd.DataFrame(preds_list)
n_rs_p = (df_all_preds["label"]=="RS").sum()
n_rp_p = (df_all_preds["label"]=="RP").sum()

# ─────────────────────────────────────────────────────────────────
# KPIs
# ─────────────────────────────────────────────────────────────────
k1,k2,k3,k4 = st.columns(4)
k1.markdown(_kpi("Compteurs analysés", str(len(df_all_preds))), unsafe_allow_html=True)
k2.markdown(_kpi("Secondaires 🏖️", str(n_rs_p),
                 f"{n_rs_p/max(1,len(df_all_preds)):.0%} du total", PAL.RS), unsafe_allow_html=True)
k3.markdown(_kpi("Principales 🏠", str(n_rp_p),
                 f"{n_rp_p/max(1,len(df_all_preds)):.0%} du total", PAL.RP), unsafe_allow_html=True)
conf_moy = df_all_preds["confidence"].mean()
k4.markdown(_kpi("Confiance moyenne",f"{conf_moy:.0%}",
                 "✅ Fiable" if conf_moy>.78 else "🟡 Modérée", PAL.ARIMA), unsafe_allow_html=True)

st.markdown("---")

# ─────────────────────────────────────────────────────────────────
# TABS
# ─────────────────────────────────────────────────────────────────
tab_pred, tab_overview, tab_why, tab_perf, tab_dl = st.tabs([
    "🎯 Analyser un compteur",
    "🗺️ Vue d'ensemble",
    "💡 Comprendre le résultat",
    "📊 Qualité du modèle",
    "⬇️ Export",
])

# ══════════════════════════════════════════════════════════════════
# TAB 1 — PRÉDICTION INDIVIDUELLE
# ══════════════════════════════════════════════════════════════════
with tab_pred:
    sel = st.selectbox("Choisir un compteur à analyser",
                       list(X_src.index), key="sel_single")
    x_s  = align(X_src.loc[[sel]])[0]
    pred = clf.predict_single(x_s, model_name=model_choice)

    label, prob_rs, prob_rp, conf = (pred["label"], pred["prob_rs"],
                                     pred["prob_rp"], pred["confidence"])
    is_rs  = label == "RS"
    C      = PAL.RS if is_rs else PAL.RP
    Csoft  = PAL.RS_soft if is_rs else PAL.RP_soft
    icon   = "🏖️" if is_rs else "🏠"
    nom    = "Résidence Secondaire" if is_rs else "Résidence Principale"

    # Vrai label et cluster (si fichier labels fourni)
    true_label   = labels_dict.get(str(sel))
    true_cluster = clusters_dict.get(str(sel))
    has_true     = true_label is not None

    col_v, col_g = st.columns([1,1], gap="large")

    with col_v:
        conf_txt  = "Très fiable" if conf>.85 else "Fiable" if conf>.70 else "Incertain"
        conf_c    = "#10B981" if conf>.85 else "#F59E0B" if conf>.70 else "#EF4444"

        # Bandeau vrai label si disponible
        correct   = (has_true and true_label == label)
        vl_badge  = ""
        if has_true:
            vl_c     = "#10B981" if correct else "#EF4444"
            vl_icon  = "✅" if correct else "⚠️"
            vl_txt   = f"Vrai label : <b>{true_label}</b>"
            if true_cluster is not None:
                vl_txt += f" · Cluster {true_cluster}"
            vl_badge = (
                f'<div style="margin-top:.8rem;background:white;border:1.5px solid {vl_c};'
                f'border-radius:8px;padding:.4rem .9rem;font-size:.8rem;color:{vl_c};'
                f'font-weight:600">{vl_icon} {vl_txt}</div>'
            )

        st.markdown(f"""
<div style="background:{Csoft};border:2px solid {C};border-radius:14px;
            padding:1.75rem;text-align:center">
  <div style="font-size:3rem;margin-bottom:.4rem">{icon}</div>
  <div style="font-size:1.6rem;font-weight:800;color:{C};letter-spacing:-.02em">{nom}</div>
  <div style="font-size:.85rem;color:#475569;margin-top:.4rem;font-family:var(--mono)">
    Compteur <b>{sel}</b>
  </div>
  <div style="display:flex;justify-content:center;gap:2rem;margin-top:1.1rem">
    <div>
      <div style="font-size:1.5rem;font-weight:800;color:{PAL.RS};font-family:var(--mono)">{prob_rs:.0%}</div>
      <div style="font-size:.68rem;color:#94A3B8">P(Secondaire)</div>
    </div>
    <div style="border-left:1px solid #CBD5E1"></div>
    <div>
      <div style="font-size:1.5rem;font-weight:800;color:{PAL.RP};font-family:var(--mono)">{prob_rp:.0%}</div>
      <div style="font-size:.68rem;color:#94A3B8">P(Principale)</div>
    </div>
  </div>
  <div style="margin-top:1rem;display:inline-block;background:white;
              border:1px solid {conf_c};border-radius:20px;
              padding:.3rem .9rem;font-size:.78rem;color:{conf_c};font-weight:600">
    {conf_txt} — {conf:.0%}
  </div>
  {vl_badge}
</div>""", unsafe_allow_html=True)

    with col_g:
        # Jauge de probabilité
        fig_g = go.Figure(go.Indicator(
            mode="gauge+number",
            value=prob_rs * 100,
            title={"text": "Score Résidence Secondaire",
                   "font": {"size": 13, "family": "IBM Plex Sans", "color": "#334155"}},
            gauge={
                "axis":  {"range":[0,100],
                          "tickvals":[0,25,50,75,100],
                          "ticktext":["0","","50","","100"],
                          "tickfont":{"size":10,"family":"IBM Plex Mono"}},
                "bar":   {"color": C, "thickness": .22},
                "bgcolor": "white",
                "steps": [
                    {"range":[0, 30],  "color":"#DBEAFE"},
                    {"range":[30,70],  "color":"#FEF9C3"},
                    {"range":[70,100], "color":"#FEE2E2"},
                ],
                "threshold":{"line":{"color":"#0F172A","width":3},"value":50},
            },
            number={"suffix":"%","font":{"size":30,"family":"IBM Plex Mono","color":C}},
        ))
        fig_g.add_annotation(x=0.18,y=0.22, text="🏠 RP",
                             font=dict(size=11,family="IBM Plex Sans",color=PAL.RP),
                             showarrow=False)
        fig_g.add_annotation(x=0.82,y=0.22, text="🏖️ RS",
                             font=dict(size=11,family="IBM Plex Sans",color=PAL.RS),
                             showarrow=False)
        fig_g.update_layout(height=270,margin=dict(l=20,r=20,t=50,b=10),
                            paper_bgcolor="white")
        st.plotly_chart(fig_g, use_container_width=True)
        st.caption("**0–30 %** = Résidence Principale · **30–70 %** = Zone incertaine · "
                   "**70–100 %** = Résidence Secondaire")

    # ── Courbe annotée ────────────────────────────────────────────
    if df_src is not None and sel in df_src["id"].values:
        st.markdown("---")
        sub = df_src[df_src["id"]==sel].copy().sort_values("horodate")
        sub["valeur"] = sub["valeur"].interpolate()

        # Statistiques rapides
        s1,s2,s3,s4 = st.columns(4)
        s1.metric("Conso. moyenne", f"{sub['valeur'].mean():.2f} kW")
        s2.metric("Pic de puissance", f"{sub['valeur'].max():.2f} kW")
        wk  = sub[sub["horodate"].dt.dayofweek>=5]["valeur"].mean()
        wd_ = sub[sub["horodate"].dt.dayofweek< 5]["valeur"].mean()
        s3.metric("Ratio WE/Semaine", f"{wk/max(wd_,0.01):.2f}",
                  delta="élevé → RS" if wk/max(wd_,0.01)>1.3 else "normal → RP",
                  delta_color="normal")
        daily = sub.groupby(sub["horodate"].dt.date)["valeur"].sum()*0.5
        s4.metric("Énergie journalière", f"{daily.mean():.1f} kWh",
                  delta=f"± {daily.std():.1f} kWh variabilité")

        st.markdown("**Courbe de consommation — données brutes**")
        fig_c = go.Figure()
        # Zones weekend
        we_dates = sub[sub["horodate"].dt.dayofweek>=5]["horodate"].dt.date.unique()
        for wd_date in we_dates[:10]:
            t0 = pd.Timestamp(wd_date, tz="Europe/Paris") if hasattr(sub["horodate"].iloc[0],"tz") else pd.Timestamp(wd_date)
            t1 = t0 + pd.Timedelta(days=1)
            fig_c.add_vrect(x0=t0,x1=t1, fillcolor="rgba(148,163,184,.08)", line_width=0)
        fig_c.add_trace(go.Scatter(
            x=sub["horodate"], y=sub["valeur"], mode="lines",
            line=dict(color=C,width=1.5),
            fill="tozeroy",
            fillcolor=f"rgba{(*[int(C.lstrip('#')[i:i+2],16) for i in(0,2,4)],0.07)}",
            name="Puissance (kW)",
            hovertemplate="%{x|%d/%m %H:%M} — <b>%{y:.2f} kW</b><extra></extra>",
        ))
        # Médiane
        med_val = sub["valeur"].median()
        fig_c.add_hline(y=med_val, line_dash="dot", line_color="#94A3B8",
                        annotation_text=f"Médiane {med_val:.2f} kW",
                        annotation_font_size=10,
                        annotation_font_family="IBM Plex Mono")
        fig_c.update_layout(
            height=290, hovermode="x unified",
            xaxis_title="Date / Heure", yaxis_title="kW",
            plot_bgcolor="white", paper_bgcolor="white",
            margin=dict(l=50,r=20,t=20,b=50),
            font=dict(family="IBM Plex Sans"),
            showlegend=False,
        )
        fig_c.update_xaxes(showgrid=True,gridcolor="#F1F5F9")
        fig_c.update_yaxes(showgrid=True,gridcolor="#F1F5F9",rangemode="tozero")
        st.plotly_chart(fig_c, use_container_width=True)
        st.caption("Zones grisées = week-ends · Ligne pointillée = consommation médiane")

# ══════════════════════════════════════════════════════════════════
# TAB 2 — VUE D'ENSEMBLE
# ══════════════════════════════════════════════════════════════════
with tab_overview:
    st.markdown("### Répartition de tous les compteurs analysés")
    c_donut, c_strip = st.columns([1,2])

    with c_donut:
        fig_d = go.Figure(go.Pie(
            labels=["Secondaires 🏖️","Principales 🏠"],
            values=[n_rs_p, n_rp_p],
            hole=.62,
            marker_colors=[PAL.RS, PAL.RP],
            textinfo="percent",
            textfont=dict(family="IBM Plex Mono", size=13),
            hovertemplate="<b>%{label}</b><br>%{value} compteurs<br>%{percent}<extra></extra>",
        ))
        fig_d.add_annotation(
            text=f"<b>{len(df_all_preds)}</b><br>compteurs",
            x=.5,y=.5, showarrow=False,
            font=dict(size=15,family="IBM Plex Mono",color="#0F172A"),
        )
        fig_d.update_layout(height=280,margin=dict(l=10,r=10,t=20,b=20),
                            paper_bgcolor="white",
                            legend=dict(font=dict(size=11),orientation="h",y=-.08))
        st.plotly_chart(fig_d, use_container_width=True)

    with c_strip:
        # Barres horizontales triées par probabilité RS
        dv = df_all_preds.sort_values("prob_rs", ascending=True).copy()
        dv["color"] = dv["label"].map({"RS":PAL.RS,"RP":PAL.RP})
        # Ajouter vrai label si disponible
        dv["true_label"] = dv["id"].astype(str).map(labels_dict)
        dv["cluster"]    = dv["id"].astype(str).map(clusters_dict)
        has_true_labels  = dv["true_label"].notna().any()

        fig_b = go.Figure()
        fig_b.add_trace(go.Bar(
            y=dv["id"].astype(str),
            x=dv["prob_rs"],
            orientation="h",
            marker_color=dv["color"].tolist(),
            customdata=dv[["label","confidence","true_label","cluster"]].fillna("—").values,
            hovertemplate=(
                "<b>%{y}</b> → Prédit: %{customdata[0]}<br>"
                "Probabilité RS : %{x:.1%}<br>"
                "Confiance : %{customdata[1]:.0%}<br>"
                + ("Vrai label : %{customdata[2]}<br>Cluster : %{customdata[3]}" if has_true_labels else "")
                + "<extra></extra>"
            ),
        ))
        fig_b.add_vline(x=.5, line_dash="dash", line_color="#94A3B8",
                        annotation_text="Seuil 50%",
                        annotation_font=dict(size=10,family="IBM Plex Mono"))
        fig_b.update_layout(
            height=max(240, len(dv)*22+60),
            xaxis=dict(title="Probabilité Résidence Secondaire",
                       tickformat=".0%",range=[0,1.12],gridcolor="#F1F5F9"),
            yaxis=dict(tickfont=dict(size=10,family="IBM Plex Mono")),
            plot_bgcolor="white",paper_bgcolor="white",
            margin=dict(l=20,r=50,t=20,b=40),
        )
        st.plotly_chart(fig_b, use_container_width=True)
        st.caption("🔴 Rouge = Résidence Secondaire · 🔵 Bleu = Résidence Principale")

    # ── Clusters (si fichier labels fourni) ─────────────────────────
    if clusters_dict and labels_dict:
        st.markdown("---")
        st.markdown("### 🗂️ Répartition par cluster")
        st.caption("Les clusters sont les sous-groupes définis dans le fichier labels. "
                   "Chaque RS et RP se subdivise en profils comportementaux distincts.")

        # Construire DataFrame cluster
        cluster_rows = []
        for meter_id, cl in clusters_dict.items():
            lab = labels_dict.get(meter_id, "?")
            pred_row = df_all_preds[df_all_preds["id"].astype(str)==meter_id]
            pred_lab = pred_row["label"].values[0] if len(pred_row) else "?"
            cluster_rows.append({"id": meter_id, "cluster": cl,
                                  "vrai_label": lab, "predit": pred_lab})
        df_cl = pd.DataFrame(cluster_rows)
        cl_count = df_cl.groupby(["cluster","vrai_label"]).size().reset_index(name="n")
        cl_count["couleur"] = cl_count["vrai_label"].map({"RS":PAL.RS,"RP":PAL.RP,"?":"#94A3B8"})

        fig_cl = go.Figure()
        for lab, C_lab in [("RS", PAL.RS), ("RP", PAL.RP)]:
            sub_cl = cl_count[cl_count["vrai_label"]==lab].sort_values("cluster")
            if len(sub_cl):
                fig_cl.add_trace(go.Bar(
                    x=sub_cl["cluster"].astype(str),
                    y=sub_cl["n"],
                    name=f"{'Secondaire 🏖️' if lab=='RS' else 'Principale 🏠'}",
                    marker_color=C_lab,
                    hovertemplate="Cluster %{x} · %{y} compteurs<extra></extra>",
                ))
        fig_cl.update_layout(
            barmode="group",
            height=280,
            xaxis=dict(title="Cluster",tickfont=dict(family="IBM Plex Mono")),
            yaxis=dict(title="Nombre de compteurs",gridcolor="#F1F5F9"),
            plot_bgcolor="white",paper_bgcolor="white",
            legend=dict(orientation="h",y=1.08,font=dict(size=11)),
            margin=dict(l=50,r=20,t=30,b=50),
        )
        st.plotly_chart(fig_cl, use_container_width=True)

        # Tableau récapitulatif par cluster
        pivot = df_cl.groupby(["cluster","vrai_label"]).size().unstack(fill_value=0)
        pivot.index.name = "Cluster"
        pivot.columns.name = None
        st.dataframe(pivot.rename(columns={"RS":"Secondaires 🏖️","RP":"Principales 🏠"}),
                     use_container_width=True)

# ══════════════════════════════════════════════════════════════════
# TAB 3 — POURQUOI CE RÉSULTAT ?
# ══════════════════════════════════════════════════════════════════
with tab_why:
    exp_id = st.selectbox("Compteur à expliquer", list(X_src.index), key="exp_why")
    x_e    = align(X_src.loc[[exp_id]])[0]
    pred_e = clf.predict_single(x_e, model_name=model_choice)
    is_rs_e = pred_e["label"] == "RS"
    Ce      = PAL.RS if is_rs_e else PAL.RP

    # ── Top 3 raisons ─────────────────────────────────────────────
    st.markdown("### 🔍 Les 3 indices qui ont décidé")
    rf_pipe = clf._fitted.get("Random Forest")
    top3 = ["cv","ratio_we_wd","cv_daily_energy"]
    if rf_pipe and len(feat_cols)==len(rf_pipe.named_steps["clf"].feature_importances_):
        imp  = pd.Series(rf_pipe.named_steps["clf"].feature_importances_, index=feat_cols)
        top3 = imp.nlargest(3).index.tolist()

    x_df   = X_src.loc[[exp_id]]
    c1,c2,c3 = st.columns(3)
    for col_r, feat in zip([c1,c2,c3], top3[:3]):
        if feat not in FEATURE_STORIES: continue
        ico, name_f, desc = FEATURE_STORIES[feat]
        val = float(x_df[feat].values[0]) if feat in x_df.columns else 0
        # Interprétation humaine
        if feat=="ratio_we_wd":
            msg = (f"Ce compteur consomme **{val:.1f}× plus** le week-end qu'en semaine. "
                   f"{('Typique d une résidence secondaire.' if val>1.4 else 'Comparable à une résidence principale.')}")
        elif feat=="cv":
            pct = val*100
            msg = (f"La puissance soutirée varie de **{pct:.0f}%** en moyenne. "
                   f"{'Signal très irrégulier → résidence secondaire.' if pct>60 else 'Signal régulier → résidence principale.'}")
        elif feat=="cv_daily_energy":
            pct = val*100
            msg = (f"L'énergie journalière varie de **{pct:.0f}%** d'un jour à l'autre. "
                   f"{'Jours très inégaux → secondaire.' if pct>40 else 'Jours réguliers → principale.'}")
        elif feat=="frac_low_days":
            pct = val*100
            msg = (f"**{pct:.0f}%** des jours ont une consommation quasi nulle. "
                   f"{'Logement souvent inoccupé.' if pct>15 else 'Logement occupé en permanence.'}")
        elif feat=="fft_power_daily":
            msg = (f"Le cycle jour/nuit représente **{val*100:.1f}%** du signal. "
                   f"{'Rythme quotidien bien marqué → principale.' if val>.05 else 'Rythme faible → secondaire.'}")
        else:
            msg = f"Valeur mesurée : {val:.3f}"
        col_r.markdown(f"""
<div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:10px;
            padding:1.1rem;height:180px">
  <div style="font-size:1.8rem">{ico}</div>
  <div style="font-weight:600;font-size:.87rem;color:#0F172A;margin:.25rem 0">{name_f}</div>
  <div style="font-size:.82rem;color:#334155;line-height:1.55">{msg}</div>
  <div style="font-size:.66rem;color:#94A3B8;margin-top:.5rem;
              font-family:var(--mono)">{desc}</div>
</div>""", unsafe_allow_html=True)

    # ── Radar comparatif ─────────────────────────────────────────
    st.markdown("---")
    st.markdown("### 📡 Ce compteur comparé aux deux profils types")
    if X_full is not None:
        # Utiliser les vrais labels si disponibles, sinon y_auto
        y_for_radar = y_auto
        if labels_dict and y_auto is not None:
            y_from_labels = _build_y_from_labels(X_full, labels_dict)
            valid_mask    = np.array([v is not None for v in y_from_labels])
            if valid_mask.any():
                y_for_radar = np.where(valid_mask, y_from_labels, y_auto)

        rad_feats = [f for f in FEATURE_STORIES if f in X_src.columns and f in X_full.columns]
        if rad_feats:
            vmin = X_full[rad_feats].min()
            vmax = X_full[rad_feats].max()
            norm = lambda df_: (df_[rad_feats]-vmin)/(vmax-vmin+1e-9)
            rs_m  = norm(X_full)[y_for_radar=="RS"].mean()
            rp_m  = norm(X_full)[y_for_radar=="RP"].mean()
            this_ = norm(X_src.loc[[exp_id]]).iloc[0]
            labs  = [FEATURE_STORIES[f][1] for f in rad_feats]
            labs_c = labs + [labs[0]]
            fig_r  = go.Figure()
            for vals, name_r, col_r, dashtype in [
                (rp_m.values, "Profil RP moyen 🏠", PAL.RP, "dot"),
                (rs_m.values, "Profil RS moyen 🏖️", PAL.RS, "dot"),
                (this_.values, f"Ce compteur ({exp_id})", Ce, "solid"),
            ]:
                v = list(vals) + [vals[0]]
                fig_r.add_trace(go.Scatterpolar(
                    r=v, theta=labs_c, name=name_r,
                    fill="toself" if "Ce compteur" in name_r else None,
                    fillcolor=f"rgba{(*[int(Ce.lstrip('#')[i:i+2],16) for i in(0,2,4)],0.13)}"
                              if "Ce compteur" in name_r else "rgba(0,0,0,0)",
                    line=dict(color=col_r, width=2.5 if "Ce" in name_r else 1.8, dash=dashtype),
                    opacity=1 if "Ce" in name_r else 0.6,
                ))
            fig_r.update_layout(
                polar=dict(radialaxis=dict(visible=True,range=[0,1],
                                           tickfont=dict(family="IBM Plex Mono",size=9)),
                           angularaxis=dict(tickfont=dict(family="IBM Plex Sans",size=11))),
                height=400,
                legend=dict(orientation="h",y=-0.1,x=.5,xanchor="center",
                            font=dict(size=11)),
                margin=dict(l=50,r=50,t=40,b=90),
            )
            st.plotly_chart(fig_r, use_container_width=True)
            if is_rs_e:
                st.caption(
                    "La surface colorée (ce compteur) s'étend vers les mêmes zones que le profil "
                    "RS moyen (ligne rouge), confirmant la classification Résidence Secondaire."
                )
            else:
                st.caption(
                    "La surface colorée (ce compteur) épouse le profil RP moyen (ligne bleue), "
                    "confirmant la classification Résidence Principale."
                )
    else:
        st.info("Chargez un fichier d'entraînement pour voir la comparaison radar.")

    # ── Explication grand public ─────────────────────────────────
    st.markdown("---")
    st.markdown("### 📖 En langage simple")
    if is_rs_e:
        st.markdown(_callout(
            "🏖️", "Ce logement ressemble à une résidence secondaire",
            "Son compteur électrique raconte une histoire précise : de longues périodes "
            "de silence (logement vide), suivies de pics de consommation le week-end ou "
            "pendant les vacances. Ce comportement est très différent d'un foyer occupé "
            "tous les jours. C'est comme regarder l'empreinte digitale de quelqu'un qui "
            "n'est là que le week-end.",
            bg=PAL.RS_soft, border=PAL.RS
        ), unsafe_allow_html=True)
    else:
        st.markdown(_callout(
            "🏠", "Ce logement ressemble à une résidence principale",
            "Son compteur suit un rythme stable et prévisible : actif le matin "
            "et le soir, plus calme la nuit, avec peu de différences entre les jours. "
            "C'est la signature d'un foyer habité en permanence, où la routine quotidienne "
            "s'imprime directement dans la courbe de consommation.",
            bg=PAL.RP_soft, border=PAL.RP
        ), unsafe_allow_html=True)
    st.markdown(_callout(
        "⚡", "Pourquoi cette information est utile ?",
        "Identifier les résidences secondaires permet à Enedis d'anticiper les variations "
        "de charge saisonnières (afflux de vacanciers en été ou en hiver), d'optimiser "
        "la planification du réseau, et de produire des estimations de consommation plus "
        "précises pour chaque quartier.",
    ), unsafe_allow_html=True)

# ══════════════════════════════════════════════════════════════════
# TAB 4 — QUALITÉ DU MODÈLE
# ══════════════════════════════════════════════════════════════════
with tab_perf:
    # ── Accuracy contre vrais labels (si fournis) ─────────────────
    if labels_dict and len(df_all_preds) > 0:
        df_eval_true = df_all_preds.copy()
        df_eval_true["true_label"] = df_eval_true["id"].astype(str).map(labels_dict)
        df_eval_true = df_eval_true.dropna(subset=["true_label"])
        if len(df_eval_true) > 0:
            n_correct  = (df_eval_true["label"] == df_eval_true["true_label"]).sum()
            acc_true   = n_correct / len(df_eval_true)
            n_wrong    = len(df_eval_true) - n_correct
            bg_acc = "#D1FAE5" if acc_true>.85 else "#FEF3C7" if acc_true>.70 else "#FEE2E2"
            bd_acc = "#10B981" if acc_true>.85 else "#F59E0B" if acc_true>.70 else "#EF4444"
            st.markdown(f"""
<div style="background:{bg_acc};border:2px solid {bd_acc};border-radius:12px;
            padding:1.2rem 1.5rem;margin-bottom:1rem">
  <div style="font-size:.65rem;font-family:var(--mono);text-transform:uppercase;
              letter-spacing:.1em;color:#374151;margin-bottom:.3rem">
    🏷️ Accuracy contre vos labels réels ({len(df_eval_true)} compteurs)
  </div>
  <div style="display:flex;align-items:center;gap:2rem">
    <div style="font-size:2.5rem;font-weight:800;font-family:var(--mono);color:#0F172A">
      {acc_true:.1%}
    </div>
    <div style="font-size:.9rem;color:#374151">
      <b>{n_correct}</b> prédictions correctes · <b>{n_wrong}</b> erreurs
    </div>
  </div>
</div>""", unsafe_allow_html=True)

    if eval_res is None:
        st.markdown(_callout("🔄","Ré-uploadez un fichier d'entraînement",
                             "Les métriques de qualité ne sont disponibles qu'après "
                             "un entraînement sur nouvelles données."), unsafe_allow_html=True)
    else:
        st.markdown("### 🎯 Le modèle est-il fiable ?")
        st.markdown(_callout(
            "📏", "Comment lire ces chiffres ?",
            "La **précision (accuracy)** dit : sur 100 compteurs inconnus, combien le modèle "
            "classifie correctement. Le **F1-score** est plus équilibré : il tient compte "
            "des erreurs dans les deux sens (classer une RS en RP, et vice versa). "
            "**> 80 %** = excellent · **70-80 %** = bon · **< 70 %** = à améliorer.",
        ), unsafe_allow_html=True)

        c1,c2,c3 = st.columns(3)
        for col_p, (mname,res) in zip([c1,c2,c3], eval_res.items()):
            f1 = res["f1_macro"]; acc = res["accuracy"]
            qual = "✅ Excellent" if f1>.82 else "🟡 Bon" if f1>.70 else "⚠️ Limite"
            bg_p = "#D1FAE5" if f1>.82 else "#FEF3C7" if f1>.70 else "#FEE2E2"
            bd_p = "#10B981" if f1>.82 else "#F59E0B" if f1>.70 else "#EF4444"
            col_p.markdown(f"""
<div style="background:{bg_p};border:2px solid {bd_p};border-radius:10px;
            padding:1.2rem;text-align:center">
  <div style="font-size:.65rem;font-family:var(--mono);text-transform:uppercase;
              letter-spacing:.1em;color:#374151;margin-bottom:.5rem">{mname}</div>
  <div style="font-size:2.1rem;font-weight:800;font-family:var(--mono);
              color:#0F172A">{f1:.0%}</div>
  <div style="font-size:.72rem;color:#6B7280">F1-score</div>
  <div style="font-weight:600;margin-top:.6rem;font-size:.88rem">{qual}</div>
  <div style="font-size:.72rem;color:#6B7280;margin-top:.3rem">
    Précision globale {acc:.1%}
  </div>
</div>""", unsafe_allow_html=True)

        st.markdown("---")
        st.markdown("### 🔲 Tableau des prédictions correctes et incorrectes")
        st.markdown(
            "Chaque cellule montre combien de compteurs ont été correctement ou "
            "incorrectement classifiés. **La diagonale** = bonnes prédictions (en bleu). "
            "**Hors diagonale** = erreurs (en blanc)."
        )
        cc = st.columns(3)
        for idx,(mname,res) in enumerate(eval_res.items()):
            cm = res["cm"]
            labs = ["Secondaire 🏖️","Principale 🏠"]
            cmn  = cm.astype(float)/cm.sum(axis=1,keepdims=True)*100
            fig_cm = go.Figure(go.Heatmap(
                z=cmn, x=labs, y=labs,
                colorscale=[[0,"#F0F9FF"],[0.5,"#60A5FA"],[1,"#1D4ED8"]],
                showscale=False,
                text=[[f"<b>{cm[i,j]}</b><br>{cmn[i,j]:.0f}%"
                       for j in range(2)] for i in range(2)],
                texttemplate="%{text}",
                hovertemplate="Réel : %{y}<br>Prédit : %{x}<br>"
                              "%{text}<extra></extra>",
            ))
            fig_cm.update_layout(
                title=dict(text=mname, font=dict(family="IBM Plex Mono",size=11)),
                height=230,
                xaxis=dict(title="Prédit",tickfont=dict(size=10)),
                yaxis=dict(title="Réel",autorange="reversed",tickfont=dict(size=10)),
                margin=dict(l=60,r=10,t=45,b=55),
            )
            cc[idx].plotly_chart(fig_cm, use_container_width=True)
        st.caption("Idéal : toutes les valeurs sur la diagonale bleue.")

# ══════════════════════════════════════════════════════════════════
# TAB 5 — EXPORT
# ══════════════════════════════════════════════════════════════════
with tab_dl:
    st.markdown("### ⬇️ Télécharger les prédictions")
    df_exp = df_all_preds.copy()
    # Ajouter vrais labels et clusters si disponibles
    if labels_dict:
        df_exp["Vrai label"]  = df_exp["id"].astype(str).map(labels_dict)
        df_exp["Correct"]     = df_exp.apply(
            lambda r: "✅" if r.get("Vrai label") == r["label"] else "❌"
            if r.get("Vrai label") is not None else "", axis=1)
    if clusters_dict:
        df_exp["Cluster"] = df_exp["id"].astype(str).map(clusters_dict)

    df_exp = df_exp.rename(columns={
        "id":"Compteur","label":"Prédiction",
        "prob_rs":"P(Secondaire)","prob_rp":"P(Principale)","confidence":"Confiance",
    })
    for c in ["P(Secondaire)","P(Principale)","Confiance"]:
        df_exp[c] = df_exp[c].apply(lambda x: f"{x:.1%}")
    st.dataframe(df_exp.set_index("Compteur"), use_container_width=True, height=300)
    c_dl1, c_dl2 = st.columns(2)
    c_dl1.download_button("⬇️ CSV des prédictions",
                          data=df_exp.to_csv(index=False).encode(),
                          file_name="predictions_rs_rp.csv", mime="text/csv",
                          use_container_width=True)
    c_dl2.markdown(_callout("💡","À quoi sert ce fichier ?",
        "Le tableau peut être importé dans votre SIG ou vos outils de reporting. "
        "Chaque ligne donne la prédiction et la confiance pour faciliter "
        "la priorisation des vérifications terrain."
        + (" La colonne **Correct** compare la prédiction au vrai label fourni." if labels_dict else "")),
        unsafe_allow_html=True)
