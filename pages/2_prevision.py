"""
Page 2 — Prévision J+1
Charge un prédicteur sauvegardé, affiche la prévision de consommation,
explique ce que ça signifie en termes opérationnels.
"""

import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

import pickle, time
from pathlib import Path
from datetime import datetime

import numpy as np
import pandas as pd
import streamlit as st
import plotly.graph_objects as go
from plotly.subplots import make_subplots

from utils.parsing    import parse_enedis_csv, parse_labels_csv
from utils.metrics    import compute_metrics
from models.forecaster import RidgeForecaster, ARIMAForecaster, torch_available
from config import PAL, STEPS_PER_DAY, FCST_HORIZON_H

# ─────────────────────────────────────────────────────────────────
# PERSISTANCE DES MODÈLES
# ─────────────────────────────────────────────────────────────────
MODEL_DIR = Path(__file__).parent.parent / "saved_models"

def _mpath(meter_id: str, model: str) -> Path:
    safe = meter_id.replace("/","_").replace(" ","_")
    return MODEL_DIR / f"fcst_{safe}_{model}.pkl"

def save_fcst(model_obj, meter_id: str, model: str):
    MODEL_DIR.mkdir(exist_ok=True)
    with open(_mpath(meter_id, model), "wb") as f:
        pickle.dump(model_obj, f)

def load_fcst(meter_id: str, model: str):
    p = _mpath(meter_id, model)
    if not p.exists(): return None
    try:
        with open(p,"rb") as f: return pickle.load(f)
    except Exception:
        return None

# ─────────────────────────────────────────────────────────────────
# UI HELPERS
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
  <div style="font-weight:600;color:#0F172A;margin-bottom:.3rem">{title}</div>
  <div style="font-size:.87rem;color:#334155;line-height:1.65">{body}</div>
</div>"""

def _metric_verdict(mae: float, naive_mae: float) -> tuple[str,str,str]:
    ratio = mae / max(naive_mae, 0.01)
    if ratio < .60:  return "✅ Excellent","#D1FAE5","#10B981"
    if ratio < .80:  return "🟡 Bon",      "#FEF3C7","#F59E0B"
    return "⚠️ Limite","#FEE2E2","#EF4444"

# ─────────────────────────────────────────────────────────────────
# HEADER
# ─────────────────────────────────────────────────────────────────
st.markdown("""
<div class="page-hero">
  <div class="page-hero-title">📈 Prévision J+1</div>
  <div class="page-hero-sub">
    Anticipez la consommation des prochaines heures ·
    Régression Linéaire · ARIMA · (LSTM optionnel)
  </div>
</div>""", unsafe_allow_html=True)

# ─────────────────────────────────────────────────────────────────
# SIDEBAR
# ─────────────────────────────────────────────────────────────────
with st.sidebar:
    st.markdown("### 📂 Données")
    uploaded = st.file_uploader("CSV timeseries", type=["csv","txt"], key="fcst_file",
                                help="Colonnes : id · horodate · valeur (kW)")
    up_labels_fcst = st.file_uploader("CSV labels (optionnel)", type=["csv","txt"],
                                      key="fcst_labels",
                                      help="Colonnes : id · label (0=RP, 1=RS) · cluster")
    if uploaded is None:
        st.info("Chargez un CSV timeseries pour commencer."); st.stop()

    st.markdown("---")
    st.markdown("### ⚙️ Réglages")
    test_days  = st.slider("Jours de test",   1, 7, 2)
    horizon_h  = st.slider("Horizon (heures)",6, 72, FCST_HORIZON_H)
    horizon    = horizon_h * 2

    st.markdown("**Modèles**")
    use_lr    = st.checkbox("📐 Régression Linéaire", True)
    use_arima = st.checkbox("📊 ARIMA / SARIMA",      True)
    use_lstm  = st.checkbox("🧠 LSTM (PyTorch)", torch_available(),
                            disabled=not torch_available())
    if use_lstm and not torch_available():
        st.caption("`pip install torch` requis")
        use_lstm = False

    st.markdown("---")
    if use_lr:
        st.markdown("**Ridge Regression**")
        n_lags    = st.slider("Lags AR",    24,96,48)
        n_fourier = st.slider("Harmoniques",1, 6, 3)
        alpha_lr  = st.select_slider("α Ridge",[.01,.1,1.,10.,100.],1.)
    if use_arima:
        st.markdown("**ARIMA**")
        p_ar = st.slider("p",0,5,2); d_ar = st.slider("d",0,2,1); q_ar = st.slider("q",0,5,2)
        sar  = st.checkbox("Saisonnalité 48 (SARIMA)",True)
    if use_lstm:
        st.markdown("**LSTM**")
        seq_len = st.slider("Fenêtre (pas)",48,192,96)
        hidden  = st.select_slider("Hidden size",[32,64,128,256],64)
        n_lay   = st.slider("Couches",1,3,2)
        n_ep    = st.slider("Epochs",20,150,60)

# ─────────────────────────────────────────────────────────────────
# DONNÉES
# ─────────────────────────────────────────────────────────────────
@st.cache_data(show_spinner="Chargement…")
def load_df(raw): return parse_enedis_csv(raw)

df_all = load_df(uploaded.read())
all_ids = sorted(df_all["id"].unique())

# ── Labels (si fournis) ──────────────────────────────────────────
labels_fcst:   dict = {}
clusters_fcst: dict = {}
if up_labels_fcst is not None:
    labels_fcst, clusters_fcst = parse_labels_csv(up_labels_fcst.read())

meter_id = st.selectbox("Compteur à prévoir", all_ids)

# Badge type du compteur sélectionné
_mid_str = str(meter_id)
if _mid_str in labels_fcst:
    _true_type = labels_fcst[_mid_str]
    _cl_txt    = f" · Cluster {clusters_fcst[_mid_str]}" if _mid_str in clusters_fcst else ""
    _badge_c   = "#EF4444" if _true_type == "RS" else "#3B82F6"
    _badge_ico = "🏖️" if _true_type == "RS" else "🏠"
    st.markdown(
        f'<div style="background:{"#FEE2E2" if _true_type=="RS" else "#DBEAFE"};'
        f'border:1.5px solid {_badge_c};border-radius:8px;padding:.45rem .9rem;'
        f'font-size:.82rem;font-weight:600;color:{_badge_c};margin-bottom:.5rem">'
        f'{_badge_ico} Vrai label : <b>{_true_type}</b>{_cl_txt}</div>',
        unsafe_allow_html=True,
    )

df_m = df_all[df_all["id"]==meter_id].copy().sort_values("horodate")
df_m["valeur"] = df_m["valeur"].interpolate().fillna(0)
series = df_m["valeur"].values
ts     = pd.DatetimeIndex(df_m["horodate"])

n_test  = min(test_days*STEPS_PER_DAY, len(series)//3)
n_train = len(series) - n_test
h_eff   = min(horizon, n_test)

train_s, test_s   = series[:n_train], series[n_train:]
train_ts, test_ts = ts[:n_train], ts[n_train:]
y_true            = test_s[:h_eff]

if n_train < STEPS_PER_DAY*3:
    st.error(f"Série trop courte ({n_train} points train). Minimum {STEPS_PER_DAY*3} points.")
    st.stop()

# ─────────────────────────────────────────────────────────────────
# ENTRAÎNEMENT / CHARGEMENT
# ─────────────────────────────────────────────────────────────────
preds, metrics_d, model_objs = {}, {}, {}

# Naïf saisonnier (référence)
cycle   = train_s[-STEPS_PER_DAY:] if len(train_s)>=STEPS_PER_DAY else train_s
reps    = -(-h_eff//len(cycle))
y_naive = np.tile(cycle,reps)[:h_eff]
preds["Naïf J-1"]   = y_naive
metrics_d["Naïf J-1"] = compute_metrics(y_true, y_naive)

if use_lr:
    cached_lr = load_fcst(meter_id, "lr")
    if cached_lr and getattr(cached_lr,"_train_series",None) is not None:
        lr_m = cached_lr
        with st.spinner("Prévision Ridge Regression (modèle chargé)…"):
            y_lr = lr_m.predict(test_s[:h_eff], test_ts[:h_eff])
    else:
        with st.spinner("Entraînement Ridge Regression…"):
            lr_m = RidgeForecaster(n_lags=n_lags, n_fourier=n_fourier, alpha=alpha_lr)
            lr_m.fit(train_s, train_ts)
            save_fcst(lr_m, meter_id, "lr")
            y_lr = lr_m.predict(test_s[:h_eff], test_ts[:h_eff])
    preds["Régression Linéaire"]   = y_lr
    metrics_d["Régression Linéaire"] = compute_metrics(y_true, y_lr)
    model_objs["lr"] = lr_m

if use_arima:
    with st.spinner("Ajustement ARIMA…"):
        ar_m = ARIMAForecaster(p=p_ar,d=d_ar,q=q_ar,seasonal=sar)
        ar_m.fit(train_s)
        y_ar, ci_ar = ar_m.predict(h_eff)
        save_fcst(ar_m, meter_id, "arima")
    preds["ARIMA"]   = y_ar
    metrics_d["ARIMA"] = compute_metrics(y_true, y_ar)
    model_objs["arima"] = ar_m

if use_lstm:
    from models.forecaster import LSTMForecasterModel
    lstm_m = LSTMForecasterModel(seq_len=seq_len, hidden=hidden, n_layers=n_lay,
                                  horizon=h_eff, n_epochs=n_ep)
    prog = st.progress(0,"Entraînement LSTM…")
    def _cb(e,t,l): prog.progress(e/t, f"Epoch {e}/{t} — Loss {l:.4f}")
    lstm_m.fit(train_s, progress_cb=_cb)
    prog.empty()
    y_lstm = lstm_m.predict(h_eff)
    save_fcst(lstm_m, meter_id, "lstm")
    preds["LSTM"]   = y_lstm
    metrics_d["LSTM"] = compute_metrics(y_true, y_lstm)
    model_objs["lstm"] = lstm_m

# Meilleur modèle
best_m = min({k:v for k,v in metrics_d.items() if k!="Naïf J-1"},
              key=lambda k: metrics_d[k]["MAE"], default="Naïf J-1")
best_y = preds[best_m]

COLORS = {
    "Régression Linéaire": PAL.LR,
    "ARIMA":               PAL.ARIMA,
    "LSTM":                PAL.LSTM,
    "Naïf J-1":            PAL.NAIVE,
}
DASHES = {
    "Régression Linéaire": "dash",
    "ARIMA":               "dot",
    "LSTM":                "longdash",
    "Naïf J-1":            "dashdot",
}

# ─────────────────────────────────────────────────────────────────
# KPIs
# ─────────────────────────────────────────────────────────────────
st.markdown(f"**Compteur `{meter_id}` · Train : {n_train} pts ({n_train/STEPS_PER_DAY:.1f}j) "
            f"· Test : {h_eff} pts ({h_eff/2:.0f}h)**")
cols_k = st.columns(len(metrics_d))
for col_k, (mn, m) in zip(cols_k, metrics_d.items()):
    brd = "#10B981" if mn==best_m else COLORS.get(mn,"#94A3B8")
    col_k.markdown(_kpi(mn, f"{m['MAE']:.2f} kW",
                        f"MAPE {m['MAPE']:.1f}% · R² {m['R²']:.3f}"
                        +(" 🏆" if mn==best_m else ""),
                        brd), unsafe_allow_html=True)
st.markdown("---")

# ─────────────────────────────────────────────────────────────────
# TABS
# ─────────────────────────────────────────────────────────────────
tab_viz, tab_interp, tab_detail, tab_horizon_tab, tab_guide = st.tabs([
    "📈 Prévision interactive",
    "🔎 Lire le graphique",
    "🔧 Détails techniques",
    "🔭 Précision par horizon",
    "💡 Guide de lecture",
])

# ══════════════════════════════════════════════════════════════════
# TAB 1 — GRAPHIQUE PRINCIPAL
# ══════════════════════════════════════════════════════════════════
with tab_viz:
    show_naive = st.checkbox("Afficher le modèle naïf (référence)", True)
    show_ci    = st.checkbox("Afficher l'intervalle de confiance ARIMA", True) if use_arima else False

    fig = go.Figure()
    # Historique récent (3 derniers jours)
    n_hist = min(3*STEPS_PER_DAY, n_train)
    fig.add_trace(go.Scatter(
        x=train_ts[-n_hist:], y=train_s[-n_hist:],
        name="Historique connu", mode="lines",
        line=dict(color="#CBD5E1",width=1),
        hovertemplate="%{x|%d/%m %H:%M} — %{y:.2f} kW<extra>Historique</extra>",
    ))
    # Réel
    fig.add_trace(go.Scatter(
        x=test_ts[:h_eff], y=y_true,
        name="Consommation réelle", mode="lines",
        line=dict(color=PAL.REAL,width=2.5),
        hovertemplate="%{x|%d/%m %H:%M} — <b>%{y:.2f} kW</b><extra>Réel</extra>",
    ))
    # Meilleur modèle mis en avant
    fig.add_trace(go.Scatter(
        x=test_ts[:h_eff], y=best_y,
        name=f"✨ {best_m} (meilleur · MAE {metrics_d[best_m]['MAE']:.2f} kW)",
        mode="lines",
        line=dict(color=COLORS.get(best_m,"#334155"), width=3),
        hovertemplate="%{x|%d/%m %H:%M} — <b>%{y:.2f} kW</b><extra>"+best_m+"</extra>",
    ))
    # Autres modèles
    for mn, yp in preds.items():
        if mn in (best_m,"Naïf J-1"): continue
        fig.add_trace(go.Scatter(
            x=test_ts[:h_eff], y=yp,
            name=f"{mn} (MAE {metrics_d[mn]['MAE']:.2f})",
            mode="lines",
            line=dict(color=COLORS.get(mn,"#94A3B8"),width=1.8,
                      dash=DASHES.get(mn,"dash")),
            opacity=0.65,
            hovertemplate="%{x|%d/%m %H:%M} — %{y:.2f} kW<extra>"+mn+"</extra>",
        ))
    # Naïf optionnel
    if show_naive:
        fig.add_trace(go.Scatter(
            x=test_ts[:h_eff], y=y_naive,
            name="Naïf J-1 (référence)", mode="lines",
            line=dict(color="#CBD5E1",width=1.2,dash="dashdot"),
            opacity=0.5,
        ))
    # IC ARIMA
    if show_ci and use_arima and "ci_ar" in dir() and ci_ar is not None:
        ci_lo = np.clip(ci_ar.iloc[:h_eff,0].values,0,None)
        ci_hi = np.clip(ci_ar.iloc[:h_eff,1].values,0,None)
        fig.add_trace(go.Scatter(
            x=list(test_ts[:h_eff])+list(test_ts[:h_eff])[::-1],
            y=list(ci_hi)+list(ci_lo)[::-1],
            fill="toself",fillcolor="rgba(16,185,129,.1)",
            line_color="rgba(0,0,0,0)",name="Incertitude ARIMA (90%)",
        ))
    # Séparateur train/test
    fig.add_vline(x=test_ts[0],line_dash="solid",line_color="#64748B",line_width=1.5)
    fig.add_annotation(x=test_ts[0],y=max(y_true)*1.05,
                       text="  Début de la prévision →",
                       font=dict(size=11,family="IBM Plex Mono",color="#475569"),
                       showarrow=False,xanchor="left")
    # Annotation erreur maximale
    errs = np.abs(y_true - best_y)
    idx_max = np.argmax(errs)
    if errs[idx_max] > metrics_d[best_m]["MAE"]*1.5:
        fig.add_annotation(
            x=test_ts[idx_max], y=y_true[idx_max],
            text=f"Écart max :{errs[idx_max]:.1f} kW",
            showarrow=True,arrowhead=2,arrowcolor="#EF4444",
            font=dict(size=10,color="#EF4444",family="IBM Plex Mono"),
            bgcolor="white",bordercolor="#EF4444",borderwidth=1,
        )

    fig.update_layout(
        height=460, hovermode="x unified",
        xaxis_title="Date / Heure",
        yaxis_title="Puissance (kW)",
        legend=dict(orientation="h",y=1.09,x=.5,xanchor="center",
                    font=dict(size=10,family="IBM Plex Sans"),
                    bgcolor="rgba(255,255,255,.9)"),
        plot_bgcolor="white",paper_bgcolor="white",
        margin=dict(l=55,r=20,t=50,b=55),
        font=dict(family="IBM Plex Sans"),
    )
    fig.update_xaxes(showgrid=True,gridcolor="#F1F5F9")
    fig.update_yaxes(showgrid=True,gridcolor="#F1F5F9",rangemode="tozero")
    st.plotly_chart(fig, use_container_width=True)

    # ── Résidus ───────────────────────────────────────────────────
    with st.expander("📉 Afficher les résidus (Réel − Prédit)", expanded=False):
        fig_r = go.Figure()
        for mn, yp in preds.items():
            if mn == "Naïf J-1": continue
            fig_r.add_trace(go.Scatter(
                x=test_ts[:h_eff], y=y_true-yp,
                name=mn, mode="lines",
                line=dict(color=COLORS.get(mn,"#94A3B8"),width=1.5),
                hovertemplate="%{x|%d/%m %H:%M} — résidu %{y:.2f} kW<extra>"+mn+"</extra>",
            ))
        fig_r.add_hline(y=0,line_dash="dash",line_color="#94A3B8")
        # Zone ±MAE du meilleur
        mae_b = metrics_d[best_m]["MAE"]
        fig_r.add_hrect(y0=-mae_b,y1=mae_b,
                        fillcolor="rgba(59,130,246,.06)",line_width=0,
                        annotation_text=f"Zone MAE ±{mae_b:.2f} kW",
                        annotation_font_size=10)
        fig_r.update_layout(
            height=230,hovermode="x unified",
            xaxis_title="Date / Heure",yaxis_title="Résidu (kW)",
            legend=dict(orientation="h",y=1.1,font=dict(size=10)),
            plot_bgcolor="white",paper_bgcolor="white",
            margin=dict(l=55,r=20,t=20,b=50),
        )
        fig_r.update_xaxes(showgrid=True,gridcolor="#F1F5F9")
        fig_r.update_yaxes(showgrid=True,gridcolor="#F1F5F9")
        st.plotly_chart(fig_r, use_container_width=True)
        st.caption("Un résidu centré en 0 sans tendance = modèle non biaisé. "
                   "La bande bleue représente la zone d'erreur typique (±MAE).")

# ══════════════════════════════════════════════════════════════════
# TAB 2 — LECTURE DU GRAPHIQUE EN LANGAGE CLAIR
# ══════════════════════════════════════════════════════════════════
with tab_interp:
    st.markdown("### 🧑‍💻 Comment lire ce graphique ?")
    c_l, c_r = st.columns(2)
    with c_l:
        st.markdown(_callout("📊","La ligne noire : la réalité",
            "C'est la consommation électrique que le compteur a réellement enregistrée "
            "pendant la période de test. C'est notre référence — ce que l'on cherche à prédire."),
            unsafe_allow_html=True)
        st.markdown(_callout("✨",f"La ligne colorée brillante : la prévision ({best_m})",
            f"C'est ce que le modèle avait prédit <i>sans connaître</i> la réalité. "
            f"En moyenne, il s'est trompé de <b>{metrics_d[best_m]['MAE']:.2f} kW</b> "
            f"par demi-heure, soit <b>{metrics_d[best_m]['MAPE']:.1f}%</b> d'erreur relative."),
            unsafe_allow_html=True)
    with c_r:
        st.markdown(_callout("🔵","La zone bleue (si ARIMA activé) : l'incertitude",
            "Le modèle ARIMA fournit une estimation de son propre doute. "
            "Il dit : 'La valeur réelle a 90% de chances de se trouver dans cette zone.' "
            "Plus cette zone est étroite, plus le modèle est sûr de lui."),
            unsafe_allow_html=True)
        st.markdown(_callout("📐","La ligne grise : le modèle naïf",
            "C'est la référence la plus simple : on suppose que demain ressemblera "
            "à hier à la même heure. C'est notre point de comparaison — si le modèle "
            "avancé ne fait pas mieux, il ne sert à rien."),
            unsafe_allow_html=True)

    # Bilan chiffré
    st.markdown("---")
    st.markdown("### 📋 Bilan de performance")
    for mn, m in metrics_d.items():
        if mn == "Naïf J-1": continue
        verd, bg_v, bd_v = _metric_verdict(m["MAE"], metrics_d["Naïf J-1"]["MAE"])
        amelio = (1 - m["MAE"]/max(metrics_d["Naïf J-1"]["MAE"],0.01))*100
        st.markdown(f"""
<div style="background:{bg_v};border:1px solid {bd_v};border-radius:10px;
            padding:1rem 1.25rem;margin-bottom:.6rem;
            display:flex;align-items:center;gap:1.5rem">
  <div style="font-size:1.4rem">{verd.split()[0]}</div>
  <div style="flex:1">
    <div style="font-weight:600;font-size:.95rem;color:#0F172A">{mn}</div>
    <div style="font-size:.84rem;color:#374151;margin-top:.2rem">
      Erreur moyenne de <b>{m['MAE']:.2f} kW</b> ·
      {f"<b>{amelio:.0f}% plus précis</b> que le modèle naïf" if amelio>0 else "Comparable au modèle naïf"}
    </div>
  </div>
  <div style="font-family:var(--mono);font-size:1.3rem;font-weight:700;color:{bd_v}">
    {m['MAPE']:.1f}%
  </div>
</div>""", unsafe_allow_html=True)

    # ── Recommandation opérationnelle ─────────────────────────────
    st.markdown("---")
    best_mape = metrics_d[best_m]["MAPE"]
    if best_mape < 8:
        st.markdown(_callout("🟢","Prévision exploitable opérationnellement",
            f"Avec une erreur de {best_mape:.1f}%, la prévision est suffisamment précise "
            f"pour être utilisée dans la planification de la charge réseau. "
            f"Le modèle <b>{best_m}</b> est recommandé pour ce compteur.",
            bg="#D1FAE5",border="#10B981"), unsafe_allow_html=True)
    elif best_mape < 15:
        st.markdown(_callout("🟡","Prévision indicative",
            f"Avec {best_mape:.1f}% d'erreur, la prévision donne une tendance fiable "
            f"mais ne doit pas être utilisée seule pour des décisions critiques. "
            f"Des données supplémentaires (météo, calendrier) amélioreraient la précision.",
            bg="#FEF3C7",border="#F59E0B"), unsafe_allow_html=True)
    else:
        st.markdown(_callout("🔴","Prévision à affiner",
            f"Une erreur de {best_mape:.1f}% suggère que le comportement de ce compteur "
            f"est difficile à anticiper avec l'historique disponible seul. "
            f"Causes possibles : série trop courte, comportement atypique, données manquantes.",
            bg="#FEE2E2",border="#EF4444"), unsafe_allow_html=True)

# ══════════════════════════════════════════════════════════════════
# TAB 3 — DÉTAILS TECHNIQUES
# ══════════════════════════════════════════════════════════════════
with tab_detail:
    st.markdown("### 🔧 Sous le capot")

    if use_lr and "lr" in model_objs:
        with st.expander("📐 Régression Linéaire — les features les plus influentes"):
            st.markdown(_callout("📌","Comment fonctionne ce modèle ?",
                "La régression linéaire regarde combien de kW le compteur consommait "
                "exactement 24h avant (lag 48), 30 min avant (lag 1), etc., et calcule "
                "une combinaison pondérée de ces valeurs passées. "
                "Les coefficients ci-dessous montrent quels souvenirs du passé "
                "comptent le plus dans la prévision."), unsafe_allow_html=True)
            coefs = model_objs["lr"].coef_.abs().nlargest(20).sort_values()
            fig_cof = go.Figure(go.Bar(
                x=coefs.values, y=coefs.index, orientation="h",
                marker_color=PAL.LR, opacity=.85,
                hovertemplate="<b>%{y}</b> : %{x:.4f}<extra></extra>",
            ))
            fig_cof.update_layout(
                height=420,plot_bgcolor="white",paper_bgcolor="white",
                xaxis=dict(title="Importance (|coefficient|)",gridcolor="#F1F5F9"),
                yaxis=dict(tickfont=dict(size=10,family="IBM Plex Mono")),
                margin=dict(l=10,r=20,t=10,b=40),
            )
            st.plotly_chart(fig_cof, use_container_width=True)
            st.caption("Les features `lag_48` et `lag_s48` correspondent à J-1 à la même heure. "
                       "Les features `sin_day_*`/`cos_day_*` encodent le cycle journalier.")

    if use_arima and "arima" in model_objs:
        with st.expander("📊 ARIMA — Résumé & Diagnostic"):
            st.markdown(_callout("📌","Qu'est-ce qu'ARIMA ?",
                "ARIMA modélise la série temporelle comme une combinaison de : "
                "ses valeurs passées (AR), la tendance (I = différenciation), "
                "et les erreurs passées (MA). Le modèle SARIMA ajoute une composante "
                "saisonnière pour tenir compte du rythme quotidien."), unsafe_allow_html=True)
            try:
                st.code(model_objs["arima"].summary, language="text")
            except Exception:
                st.info("Résumé indisponible.")
            res_ar = model_objs["arima"].residuals
            if len(res_ar):
                fig_res = go.Figure()
                fig_res.add_trace(go.Histogram(x=res_ar,nbinsx=30,
                    marker_color=PAL.ARIMA,opacity=.75,name="Résidus"))
                fig_res.update_layout(height=200,plot_bgcolor="white",
                    paper_bgcolor="white",xaxis_title="Résidu (kW)",
                    yaxis_title="Fréquence",margin=dict(l=50,r=10,t=10,b=40))
                st.plotly_chart(fig_res, use_container_width=True)
                st.caption("Un bon modèle ARIMA produit des résidus en cloche centrée sur 0.")

    if use_lstm and "lstm" in model_objs:
        with st.expander("🧠 LSTM — Convergence de l'apprentissage"):
            st.markdown(_callout("📌","Qu'est-ce que le LSTM ?",
                "Le LSTM est un réseau de neurones avec une 'mémoire' : il lit "
                "les dernières 96 demi-heures (48h d'historique) et apprend seul "
                "les patterns temporels. La courbe ci-dessous montre comment "
                "ses erreurs ont diminué au fil de l'entraînement."), unsafe_allow_html=True)
            losses = model_objs["lstm"].losses
            if losses:
                fig_l = go.Figure()
                fig_l.add_trace(go.Scatter(y=losses,mode="lines",
                    line=dict(color=PAL.LSTM,width=2),name="Loss"))
                ma = pd.Series(losses).rolling(max(3,len(losses)//10)).mean()
                fig_l.add_trace(go.Scatter(y=ma,mode="lines",name="Moy. mobile",
                    line=dict(color=PAL.RS,width=1.5,dash="dash")))
                fig_l.update_layout(height=240,xaxis_title="Epoch",
                    yaxis_title="Huber Loss",plot_bgcolor="white",
                    paper_bgcolor="white",legend=dict(orientation="h",y=1.1),
                    margin=dict(l=50,r=10,t=10,b=40))
                st.plotly_chart(fig_l, use_container_width=True)
                if losses[-1] < losses[0]*.5:
                    st.success(f"✅ Bonne convergence : la loss a diminué de {(1-losses[-1]/losses[0]):.0%}")
                else:
                    st.warning("⚠️ Convergence partielle. Essayez plus d'epochs.")

# ══════════════════════════════════════════════════════════════════
# TAB 4 — PRÉCISION PAR HORIZON
# ══════════════════════════════════════════════════════════════════
with tab_horizon_tab:
    st.markdown("### 🔭 La précision se dégrade-t-elle avec l'horizon ?")
    st.markdown(
        "Plus on essaie de prévoir loin dans le futur, moins les modèles sont précis. "
        "Ce graphique montre comment l'erreur (MAE) évolue selon l'horizon en heures."
    )
    window  = 6
    n_steps = h_eff // window
    fig_hor = go.Figure()
    for mn, yp in preds.items():
        maes, xs = [], []
        for i in range(n_steps):
            sl  = slice(i*window,(i+1)*window)
            yt_ = y_true[sl]; yp_ = yp[sl]
            if len(yt_):
                maes.append(compute_metrics(yt_,yp_)["MAE"])
                xs.append((i*window+(i+1)*window)/4)
        if maes:
            fig_hor.add_trace(go.Scatter(
                x=xs, y=maes, mode="lines+markers", name=mn,
                line=dict(color=COLORS.get(mn,"#94A3B8"),width=2,
                          dash=DASHES.get(mn,"solid")),
                marker=dict(size=7),
                hovertemplate="Horizon %{x}h — MAE <b>%{y:.2f} kW</b><extra>"+mn+"</extra>",
            ))
    # Annotation
    fig_hor.add_hrect(y0=0, y1=metrics_d[best_m]["MAE"],
                      fillcolor="rgba(59,130,246,.06)",line_width=0,
                      annotation_text=f"MAE globale {best_m}",
                      annotation_font_size=9)
    fig_hor.update_layout(
        height=340,xaxis_title="Horizon (heures)",yaxis_title="MAE (kW)",
        hovermode="x unified",
        legend=dict(orientation="h",y=1.08,font=dict(size=10)),
        plot_bgcolor="white",paper_bgcolor="white",
        margin=dict(l=55,r=20,t=40,b=55),
    )
    fig_hor.update_xaxes(showgrid=True,gridcolor="#F1F5F9")
    fig_hor.update_yaxes(showgrid=True,gridcolor="#F1F5F9",rangemode="tozero")
    st.plotly_chart(fig_hor, use_container_width=True)
    st.caption(
        "Un bon modèle : courbe relativement plate. "
        "Une courbe fortement croissante = les erreurs s'accumulent avec le temps."
    )

    # Scatter réel vs prédit pour le meilleur
    st.markdown(f"---")
    st.markdown(f"### Prédictions vs Réalité — {best_m}")
    fig_sc = go.Figure()
    lim = max(y_true.max(), best_y.max())*1.05
    fig_sc.add_trace(go.Scatter(
        x=[0,lim],y=[0,lim],mode="lines",
        line=dict(color="#94A3B8",dash="dash"),name="Prédiction parfaite",
    ))
    fig_sc.add_trace(go.Scatter(
        x=y_true, y=best_y, mode="markers",
        marker=dict(color=COLORS.get(best_m,PAL.RP),size=5,opacity=.55),
        name=best_m,
        hovertemplate="Réel %{x:.2f} kW → Prédit %{y:.2f} kW<extra></extra>",
    ))
    fig_sc.update_layout(
        height=320,
        xaxis=dict(title="Consommation réelle (kW)",gridcolor="#F1F5F9",range=[0,lim]),
        yaxis=dict(title="Consommation prévue (kW)",gridcolor="#F1F5F9",range=[0,lim]),
        plot_bgcolor="white",paper_bgcolor="white",
        margin=dict(l=55,r=20,t=20,b=55),
    )
    st.plotly_chart(fig_sc, use_container_width=True)
    st.caption("Points proches de la diagonale = bonnes prédictions. "
               "Points au-dessus = sous-estimation · Points en-dessous = sur-estimation.")

# ══════════════════════════════════════════════════════════════════
# TAB 5 — GUIDE DE LECTURE
# ══════════════════════════════════════════════════════════════════
with tab_guide:
    st.markdown("### 💡 Comprendre la prévision sans être expert")
    st.markdown(_callout("📐","Régression Linéaire — La méthode de l'habitude",
        "Ce modèle dit : 'Hier à cette heure il faisait X kW, la semaine dernière "
        "à cette heure il faisait Y kW — donc demain ce sera environ Z kW.' "
        "C'est rapide, transparent, et déjà très utile pour des horizons courts (< 24h). "
        "<br><b>Avantage :</b> on peut expliquer chaque prédiction. "
        "<br><b>Limite :</b> ne voit pas les changements soudains de comportement."),
        unsafe_allow_html=True)
    st.markdown(_callout("📊","ARIMA — La méthode statistique",
        "ARIMA cherche des régularités mathématiques dans la série : "
        "'La consommation tend à remonter chaque soir vers 19h, "
        "avec une légère baisse le week-end.' "
        "Il quantifie aussi son propre doute, ce qui donne les intervalles de confiance. "
        "<br><b>Avantage :</b> intervalles de confiance natifs, fondements solides. "
        "<br><b>Limite :</b> strictement linéaire, lent sur longues séries."),
        unsafe_allow_html=True)
    st.markdown(_callout("🧠","LSTM — La mémoire artificielle",
        "Le LSTM est un réseau de neurones entraîné à reconnaître des schémas complexes. "
        "Il 'lit' les dernières 48h de consommation comme vous lisez un paragraphe, "
        "en retenant les informations importantes. "
        "<br><b>Avantage :</b> capture les comportements non-linéaires et les longues dépendances. "
        "<br><b>Limite :</b> a besoin de beaucoup de données, difficile à expliquer."),
        unsafe_allow_html=True)
    st.markdown("---")
    st.markdown(_callout("⚡","L'essentiel à retenir",
        "Pour la plupart des compteurs résidentiels : "
        "la <b>Régression Linéaire est suffisante</b> pour J+1 (< 24h). "
        "L'<b>ARIMA</b> apporte les intervalles de confiance utiles pour la planification. "
        "Le <b>LSTM</b> devient intéressant quand vous avez plusieurs mois de données "
        "et des patterns complexes (vacanciers, pointes thermosensibles)."),
        unsafe_allow_html=True)
