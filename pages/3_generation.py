"""
Page 3 — Génération de courbes synthétiques
Charge un générateur calibré (ou profils par défaut), génère N courbes RS/RP,
explique ce que représentent les données générées.
"""

import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

import pickle, math
from pathlib import Path
from datetime import datetime, timedelta

import numpy as np
import pandas as pd
import streamlit as st
import plotly.graph_objects as go
import plotly.express as px
from plotly.subplots import make_subplots

from utils.parsing     import parse_enedis_csv, parse_labels_csv
from utils.features    import build_features
from models.generator  import CurveGenerator
from models.classifier import auto_label
from config import PAL, STEPS_PER_DAY, GEN_DEFAULT_N, GEN_NOISE_STD

# ─────────────────────────────────────────────────────────────────
# PERSISTANCE DU GÉNÉRATEUR
# ─────────────────────────────────────────────────────────────────
MODEL_DIR  = Path(__file__).parent.parent / "saved_models"
GEN_PATH   = MODEL_DIR / "generator.pkl"
GEN_META   = MODEL_DIR / "generator_meta.pkl"

def save_gen(g: CurveGenerator, meta: dict):
    MODEL_DIR.mkdir(exist_ok=True)
    with open(GEN_PATH, "wb") as f: pickle.dump(g, f)
    with open(GEN_META, "wb") as f: pickle.dump(meta, f)

def load_gen():
    if not GEN_PATH.exists(): return None, None
    try:
        with open(GEN_PATH, "rb") as f: g    = pickle.load(f)
        with open(GEN_META, "rb") as f: meta = pickle.load(f)
        return g, meta
    except Exception:
        return None, None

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

# ─────────────────────────────────────────────────────────────────
# HEADER
# ─────────────────────────────────────────────────────────────────
st.markdown("""
<div class="page-hero">
  <div class="page-hero-title">🎲 Génération de courbes</div>
  <div class="page-hero-sub">
    Créez des courbes de consommation synthétiques réalistes ·
    RS · RP · Données d'entraînement · Tests
  </div>
</div>""", unsafe_allow_html=True)

# ─────────────────────────────────────────────────────────────────
# SIDEBAR
# ─────────────────────────────────────────────────────────────────
with st.sidebar:
    st.markdown("### 📂 Calibration (optionnel)")
    up_ref = st.file_uploader("CSV timeseries de référence", type=["csv","txt"], key="gen_ref",
        help="Courbes de consommation réelles — le générateur apprend leurs profils")
    up_labels_gen = st.file_uploader("CSV labels (optionnel)", type=["csv","txt"],
                                     key="gen_labels",
                                     help="id · label (0=RP, 1=RS) · cluster — remplace le KMeans")
    st.markdown("---")
    st.markdown("### ⚙️ Paramètres")
    gen_type = st.radio("Type à générer",
                        ["RS — Secondaire 🏖️","RP — Principale 🏠","Mixte RS + RP"],
                        index=2)
    if "Mixte" in gen_type:
        n_rs = st.slider("Courbes RS",1,50,GEN_DEFAULT_N)
        n_rp = st.slider("Courbes RP",1,50,GEN_DEFAULT_N)
        n_curves = n_rs + n_rp; gt = "Mixte"
    elif "RS" in gen_type:
        n_curves = st.slider("Nombre de courbes",1,100,GEN_DEFAULT_N); gt="RS"; n_rs=n_curves; n_rp=0
    else:
        n_curves = st.slider("Nombre de courbes",1,100,GEN_DEFAULT_N); gt="RP"; n_rs=0; n_rp=n_curves

    n_days    = st.slider("Durée (jours)",    1, 30, 7)
    noise_std = st.slider("Niveau de bruit", 0.0, 0.6, GEN_NOISE_STD, 0.01,
                          help="0 = profil lisse · 0.6 = très variable")
    seed      = int(st.number_input("Graine aléatoire",value=42,step=1))
    st.markdown("---")
    show_n = st.slider("Courbes à visualiser",1,min(n_curves,20),min(5,n_curves))
    st.markdown("---")
    gen_disk, meta_gen = load_gen()
    if gen_disk:
        st.success(f"✅ Générateur calibré\n\n{meta_gen.get('date','?')}")
        if st.button("🗑️ Réinitialiser"):
            GEN_PATH.unlink(missing_ok=True)
            GEN_META.unlink(missing_ok=True)
            st.rerun()
    else:
        st.info("Profils de référence utilisés.\nUploadez un CSV pour calibrer.")

# ─────────────────────────────────────────────────────────────────
# CALIBRATION / CHARGEMENT DU GÉNÉRATEUR
# ─────────────────────────────────────────────────────────────────
@st.cache_resource(show_spinner="Calibration du générateur sur vos données…")
def calibrate(raw: bytes, raw_labels: bytes | None, rs_seed: int) -> CurveGenerator:
    df  = parse_enedis_csv(raw)
    X   = build_features(df)
    if raw_labels is not None:
        lab_d, _       = parse_labels_csv(raw_labels)
        y_arr          = [lab_d.get(str(mid)) for mid in X.index]
        mask           = [v is not None for v in y_arr]
        labels_for_gen = {str(mid): lbl for mid, lbl, ok in zip(X.index, y_arr, mask) if ok}
        labels_source  = "file"
    else:
        y_arr          = auto_label(X, rs=rs_seed)
        labels_for_gen = {str(mid): lbl for mid, lbl in zip(X.index, y_arr)}
        labels_source  = "auto"
    gen = CurveGenerator()
    gen.fit(df, labels_for_gen)
    gen._labels_source = labels_source
    return gen

if up_ref is not None:
    _raw_ref    = up_ref.read()
    _raw_labels = up_labels_gen.read() if up_labels_gen is not None else None
    gen = calibrate(_raw_ref, _raw_labels, seed)
    meta_g = {
        "date":          datetime.now().strftime("%d/%m/%Y %H:%M"),
        "calibrated":    True,
        "labels_source": getattr(gen, "_labels_source", "auto"),
    }
    save_gen(gen, meta_g)
    st.toast("💾 Générateur calibré et sauvegardé", icon="✅")
    calibrated = True
elif gen_disk is not None:
    gen = gen_disk
    calibrated = True
else:
    gen = CurveGenerator()
    calibrated = False

if not calibrated:
    st.markdown(_callout(
        "ℹ️", "Profils de référence actifs",
        "Aucune donnée réelle fournie — le générateur utilise des profils types "
        "issus de la littérature sur la consommation résidentielle française. "
        "Uploadez un CSV timeseries (+ CSV labels optionnel) dans la sidebar "
        "pour des courbes calibrées sur vos compteurs réels.",
        bg="#EFF6FF", border="#3B82F6",
    ), unsafe_allow_html=True)
elif calibrated and meta_gen:
    src     = meta_gen.get("labels_source", "auto")
    src_txt = "Labels réels fournis 🏷️" if src == "file" else "Auto-label KMeans 🤖"
    st.markdown(_callout(
        "✅", f"Générateur calibré — {src_txt}",
        f"Les profils RS et RP ont été appris depuis vos données réelles. "
        f"Source des étiquettes : **{src_txt}**.",
        bg="#D1FAE5", border="#10B981",
    ), unsafe_allow_html=True)

# ─────────────────────────────────────────────────────────────────
# GÉNÉRATION
# ─────────────────────────────────────────────────────────────────
@st.cache_data(show_spinner="Génération des courbes synthétiques…")
def generate_curves(gtype, nrs, nrp, ncurves, nd, ns, s):
    if gtype == "Mixte":
        return gen.generate_mixed(n_rs=nrs,n_rp=nrp,n_days=nd,noise_std=ns,seed=s)
    return gen.generate(gtype,n_curves=ncurves,n_days=nd,noise_std=ns,seed=s)

df_gen = generate_curves(gt, n_rs, n_rp, n_curves, n_days, noise_std, seed)
all_ids = df_gen["curve_id"].unique()

n_rs_g = df_gen[df_gen["curve_type"]=="RS"]["curve_id"].nunique()
n_rp_g = df_gen[df_gen["curve_type"]=="RP"]["curve_id"].nunique()
e_mean  = df_gen.groupby("curve_id")["energie_kWh"].sum().mean()
e_std   = df_gen.groupby("curve_id")["energie_kWh"].sum().std()

# ─────────────────────────────────────────────────────────────────
# KPIs
# ─────────────────────────────────────────────────────────────────
k1,k2,k3,k4,k5 = st.columns(5)
k1.markdown(_kpi("Courbes générées",  str(len(all_ids)),   f"{n_days} jours"), unsafe_allow_html=True)
k2.markdown(_kpi("Secondaires 🏖️",   str(n_rs_g),         "Résidences RS",  PAL.RS), unsafe_allow_html=True)
k3.markdown(_kpi("Principales 🏠",   str(n_rp_g),         "Résidences RP",  PAL.RP), unsafe_allow_html=True)
k4.markdown(_kpi("Énergie moy.",      f"{e_mean:.1f} kWh", f"± {e_std:.1f} kWh / jour",PAL.ARIMA), unsafe_allow_html=True)
k5.markdown(_kpi("Points de données",f"{len(df_gen):,}",   "pas de 30 min",  "#94A3B8"), unsafe_allow_html=True)
st.markdown("---")

# ─────────────────────────────────────────────────────────────────
# TABS
# ─────────────────────────────────────────────────────────────────
tab_courbes, tab_profils, tab_comparer, tab_stats, tab_export = st.tabs([
    "📈 Courbes générées",
    "🌗 Profils RS vs RP",
    "🔍 Comparer deux courbes",
    "📊 Statistiques",
    "⬇️ Export",
])

# ══════════════════════════════════════════════════════════════════
# TAB 1 — VISUALISATION DES COURBES
# ══════════════════════════════════════════════════════════════════
with tab_courbes:
    ids_show = list(all_ids[:show_n])
    mode_viz = st.radio("Affichage", ["Superposées","Grille individuelle"],
                        horizontal=True, label_visibility="collapsed")

    if mode_viz == "Superposées":
        fig = go.Figure()
        # Zones weekend en fond
        for d in range(n_days):
            wd = d % 7
            if wd >= 5:
                fig.add_vrect(x0=d*24, x1=(d+1)*24,
                              fillcolor="rgba(148,163,184,.07)", line_width=0)
        for cid in ids_show:
            sub   = df_gen[df_gen["curve_id"]==cid]
            ctype = sub["curve_type"].iloc[0]
            C_c   = PAL.RS if ctype=="RS" else PAL.RP
            for day in sorted(sub["day"].unique()):
                sd = sub[sub["day"]==day]
                fig.add_trace(go.Scatter(
                    x=sd["heure_dec"]+day*24,
                    y=sd["valeur"],
                    mode="lines", name=ctype,
                    legendgroup=ctype,
                    showlegend=bool(day==0 and cid==ids_show[0]),
                    line=dict(color=C_c,width=1.3),
                    opacity=.55,
                    hovertemplate=f"<b>{cid}</b> J{day+1} — "
                                  "%{x:.1f}h : <b>%{y:.2f} kW</b><extra></extra>",
                ))
        # Annotations jours
        for d in range(n_days):
            fig.add_annotation(x=d*24+0.3,y=df_gen["valeur"].max()*1.02,
                               text=f"J{d+1}",showarrow=False,
                               font=dict(size=8,color="#94A3B8",
                                         family="IBM Plex Mono"))
        fig.update_layout(
            height=400, hovermode="closest",
            xaxis=dict(title="Heure (cumul)",gridcolor="#F1F5F9"),
            yaxis=dict(title="Puissance (kW)",gridcolor="#F1F5F9",rangemode="tozero"),
            legend=dict(orientation="h",y=1.08,font=dict(size=11)),
            plot_bgcolor="white",paper_bgcolor="white",
            margin=dict(l=55,r=20,t=40,b=55),
        )
        st.plotly_chart(fig, use_container_width=True)
        st.caption(f"Affichage de {len(ids_show)} courbe(s) sur {len(all_ids)} · "
                   "Zones grisées = week-ends")

    else:
        ncols = min(3, len(ids_show))
        nrows = math.ceil(len(ids_show)/ncols)
        fig_g = make_subplots(rows=nrows,cols=ncols,
                              subplot_titles=ids_show,
                              vertical_spacing=.08,horizontal_spacing=.05)
        for i,cid in enumerate(ids_show):
            sub   = df_gen[df_gen["curve_id"]==cid]
            ctype = sub["curve_type"].iloc[0]
            C_c   = PAL.RS if ctype=="RS" else PAL.RP
            r,c   = divmod(i,ncols)
            for day in sorted(sub["day"].unique()):
                sd = sub[sub["day"]==day]
                fig_g.add_trace(go.Scatter(
                    x=sd["heure_dec"],y=sd["valeur"],
                    mode="lines",name=cid,showlegend=False,
                    line=dict(color=C_c,width=1.5),opacity=.75,
                    hovertemplate="J%{customdata} %{x:.1f}h : <b>%{y:.2f} kW</b><extra></extra>",
                    customdata=[day+1]*len(sd),
                ),row=r+1,col=c+1)
            fig_g.update_xaxes(showgrid=True,gridcolor="#F1F5F9",
                                row=r+1,col=c+1)
            fig_g.update_yaxes(showgrid=True,gridcolor="#F1F5F9",
                                rangemode="tozero",row=r+1,col=c+1)
        fig_g.update_layout(
            height=max(250*nrows,400),
            plot_bgcolor="white",paper_bgcolor="white",
            margin=dict(l=20,r=10,t=50,b=30),
        )
        st.plotly_chart(fig_g, use_container_width=True)

# ══════════════════════════════════════════════════════════════════
# TAB 2 — PROFILS RS vs RP
# ══════════════════════════════════════════════════════════════════
with tab_profils:
    mp = df_gen.groupby(["curve_type","slot"])["valeur"].mean().reset_index()

    col_p1, col_p2 = st.columns(2)
    with col_p1:
        st.markdown("**Profil moyen sur 24h**")
        fig_p = go.Figure()
        for ct,C_ct in [("RS",PAL.RS),("RP",PAL.RP)]:
            sub_p = mp[mp["curve_type"]==ct]
            if not len(sub_p): continue
            fig_p.add_trace(go.Scatter(
                x=sub_p["slot"]/2, y=sub_p["valeur"],
                mode="lines", name=f"{ct}",
                line=dict(color=C_ct,width=2.5),
                fill="tozeroy",
                fillcolor=f"rgba{(*[int(C_ct.lstrip('#')[i:i+2],16) for i in(0,2,4)],0.09)}",
                hovertemplate="%{x:.1f}h — <b>%{y:.2f} kW</b><extra>"+ct+"</extra>",
            ))
        fig_p.update_layout(
            height=300,
            xaxis=dict(title="Heure",tickvals=list(range(0,25,3)),
                       ticktext=[f"{h}h" for h in range(0,25,3)],
                       gridcolor="#F1F5F9"),
            yaxis=dict(title="Puissance moy. (kW)",gridcolor="#F1F5F9",rangemode="tozero"),
            plot_bgcolor="white",paper_bgcolor="white",
            legend=dict(orientation="h",y=1.1,font=dict(size=11)),
            margin=dict(l=55,r=20,t=20,b=55),
        )
        st.plotly_chart(fig_p, use_container_width=True)

    with col_p2:
        st.markdown("**Profil normalisé (formes comparées)**")
        fig_n = go.Figure()
        for ct,C_ct in [("RS",PAL.RS),("RP",PAL.RP)]:
            sub_p = mp[mp["curve_type"]==ct].copy()
            if not len(sub_p): continue
            vmax = sub_p["valeur"].max()
            sub_p["norm"] = sub_p["valeur"]/vmax if vmax else 0
            fig_n.add_trace(go.Scatter(
                x=sub_p["slot"]/2, y=sub_p["norm"],
                mode="lines", name=ct,
                line=dict(color=C_ct,width=2.5),
                hovertemplate="%{x:.1f}h — <b>%{y:.1%}</b><extra>"+ct+"</extra>",
            ))
        fig_n.update_layout(
            height=300,
            xaxis=dict(title="Heure",tickvals=list(range(0,25,3)),
                       ticktext=[f"{h}h" for h in range(0,25,3)],
                       gridcolor="#F1F5F9"),
            yaxis=dict(title="Puissance normalisée [0–1]",range=[0,1.05],
                       gridcolor="#F1F5F9"),
            plot_bgcolor="white",paper_bgcolor="white",
            legend=dict(orientation="h",y=1.1),
            margin=dict(l=55,r=20,t=20,b=55),
        )
        st.plotly_chart(fig_n, use_container_width=True)
        st.caption("Les formes normalisées révèlent les différences de rythme "
                   "indépendamment du niveau de consommation.")

    # Semaine vs Week-end
    st.markdown("---")
    st.markdown("**Comportement Semaine vs Week-end**")
    col_w1, col_w2 = st.columns(2)
    for col_w, we_flag, title_w in [
        (col_w1, False, "Jours de semaine"),
        (col_w2, True,  "Week-end"),
    ]:
        sub_we = df_gen[df_gen["weekday"].isin([5,6])==we_flag]
        mp_we  = sub_we.groupby(["curve_type","slot"])["valeur"].mean().reset_index()
        fig_we = go.Figure()
        for ct,C_ct in [("RS",PAL.RS),("RP",PAL.RP)]:
            s = mp_we[mp_we["curve_type"]==ct]
            if not len(s): continue
            fig_we.add_trace(go.Scatter(
                x=s["slot"]/2, y=s["valeur"],
                mode="lines", name=ct,
                line=dict(color=C_ct,width=2),
                hovertemplate="%{x:.1f}h — <b>%{y:.2f} kW</b><extra>"+ct+"</extra>",
            ))
        fig_we.update_layout(
            height=250, title=dict(text=title_w,font=dict(size=12,family="IBM Plex Mono")),
            xaxis=dict(tickvals=list(range(0,25,3)),
                       ticktext=[f"{h}h" for h in range(0,25,3)],
                       gridcolor="#F1F5F9"),
            yaxis=dict(title="kW",gridcolor="#F1F5F9",rangemode="tozero"),
            plot_bgcolor="white",paper_bgcolor="white",
            legend=dict(orientation="h",y=1.1,font=dict(size=10)),
            margin=dict(l=55,r=10,t=45,b=50),
        )
        col_w.plotly_chart(fig_we, use_container_width=True)

    # Explication
    st.markdown(_callout(
        "📅", "Pourquoi le week-end est-il si révélateur ?",
        "La Résidence Secondaire a souvent un ratio WE/Semaine de 2 à 3 : "
        "les occupants arrivent le vendredi soir, chauffent / climatisent, "
        "cuisinent davantage, et repartent le dimanche soir. "
        "La Résidence Principale, elle, reste relativement stable toute la semaine "
        "(les habitants sont là en permanence). C'est l'un des meilleurs indicateurs "
        "pour la classification.",
    ), unsafe_allow_html=True)


# ══════════════════════════════════════════════════════════════════
# TAB 3 — COMPARER DEUX COURBES
# ══════════════════════════════════════════════════════════════════
with tab_comparer:
    st.markdown("### 🔍 Comparer deux courbes côte à côte")
    c_sel1, c_sel2 = st.columns(2)
    id1 = c_sel1.selectbox("Courbe A", list(all_ids), key="cmp1")
    id2 = c_sel2.selectbox("Courbe B", list(all_ids),
                            index=min(1,len(all_ids)-1), key="cmp2")

    sub1 = df_gen[df_gen["curve_id"]==id1]
    sub2 = df_gen[df_gen["curve_id"]==id2]
    t1   = sub1["curve_type"].iloc[0]
    t2   = sub2["curve_type"].iloc[0]
    C1   = PAL.RS if t1=="RS" else PAL.RP
    C2   = PAL.RS if t2=="RS" else PAL.RP

    fig_cmp = make_subplots(rows=1,cols=2,
                             subplot_titles=[f"{id1} ({t1})",f"{id2} ({t2})"],
                             shared_yaxes=True)
    for col_i,(sub,C_c,cid,ct) in enumerate([(sub1,C1,id1,t1),(sub2,C2,id2,t2)],1):
        for day in sorted(sub["day"].unique()):
            sd = sub[sub["day"]==day]
            fig_cmp.add_trace(go.Scatter(
                x=sd["heure_dec"],y=sd["valeur"],
                mode="lines",showlegend=bool(day==0 and col_i==1),
                name=f"J{day+1}",
                line=dict(color=C_c,width=1.5),opacity=.7+.3*(day==0),
                hovertemplate=f"J{day+1} %{{x:.1f}}h : <b>%{{y:.2f}} kW</b><extra></extra>",
            ),row=1,col=col_i)
        fig_cmp.update_xaxes(
            tickvals=list(range(0,25,6)),
            ticktext=[f"{h}h" for h in range(0,25,6)],
            title_text="Heure",gridcolor="#F1F5F9",row=1,col=col_i)
        fig_cmp.update_yaxes(title_text="kW",gridcolor="#F1F5F9",
                              rangemode="tozero",row=1,col=1)

    fig_cmp.update_layout(
        height=320,plot_bgcolor="white",paper_bgcolor="white",
        showlegend=False,margin=dict(l=55,r=10,t=50,b=50),
    )
    st.plotly_chart(fig_cmp, use_container_width=True)

    # Tableau comparatif des stats
    st.markdown("---")
    stats_comp = []
    for cid, sub, ct in [(id1,sub1,t1),(id2,sub2,t2)]:
        daily_e = sub.groupby("day")["energie_kWh"].sum()
        we_e    = sub[sub["weekday"]>=5]["valeur"].mean()
        wd_e    = sub[sub["weekday"]< 5]["valeur"].mean()
        stats_comp.append({
            "Courbe": cid,
            "Type": "🏖️ Secondaire" if ct=="RS" else "🏠 Principale",
            "Conso. moy.": f"{sub['valeur'].mean():.2f} kW",
            "Pic max": f"{sub['valeur'].max():.2f} kW",
            "Énergie moy./j": f"{daily_e.mean():.1f} kWh",
            "Ratio WE/Sem": f"{we_e/max(wd_e,0.01):.2f}",
            "Variabilité": f"{sub['valeur'].std()/max(sub['valeur'].mean(),0.01):.1%}",
        })
    df_cmp = pd.DataFrame(stats_comp).set_index("Courbe")
    st.dataframe(df_cmp, use_container_width=True)
    st.caption("Le Ratio WE/Sem est l'un des meilleurs indicateurs : >1.5 → probablement RS")

# ══════════════════════════════════════════════════════════════════
# TAB 4 — STATISTIQUES
# ══════════════════════════════════════════════════════════════════
with tab_stats:
    daily_e_all = df_gen.groupby(["curve_id","curve_type","day"])["valeur"].sum()*0.5
    daily_e_df  = daily_e_all.reset_index().rename(columns={"valeur":"energie_kWh"})

    col_s1,col_s2 = st.columns(2)
    with col_s1:
        st.markdown("**Distribution de l'énergie journalière**")
        fig_h = px.histogram(daily_e_df, x="energie_kWh", color="curve_type",
                             color_discrete_map={"RS":PAL.RS,"RP":PAL.RP},
                             nbins=30, barmode="overlay", opacity=.7,
                             labels={"energie_kWh":"Énergie journalière (kWh)",
                                     "curve_type":"Type"})
        fig_h.update_layout(height=280,plot_bgcolor="white",paper_bgcolor="white",
                            legend=dict(orientation="h",y=1.1,font=dict(size=11)),
                            margin=dict(l=50,r=10,t=20,b=50))
        fig_h.update_xaxes(showgrid=True,gridcolor="#F1F5F9")
        st.plotly_chart(fig_h, use_container_width=True)
        st.caption("RP = distribution resserrée · RS = distribution étalée (forte variabilité)")

    with col_s2:
        st.markdown("**Énergie par jour de semaine**")
        dnames = {0:"Lun",1:"Mar",2:"Mer",3:"Jeu",4:"Ven",5:"Sam",6:"Dim"}
        df_gen_w = df_gen.copy()
        df_gen_w["jour_nom"] = df_gen_w["weekday"].map(dnames)
        daily2 = df_gen_w.groupby(["curve_id","curve_type","weekday","jour_nom"]) \
                         ["energie_kWh"].sum().reset_index()
        order = ["Lun","Mar","Mer","Jeu","Ven","Sam","Dim"]
        fig_b = px.box(daily2, x="jour_nom", y="energie_kWh", color="curve_type",
                       color_discrete_map={"RS":PAL.RS,"RP":PAL.RP},
                       category_orders={"jour_nom":order},
                       labels={"energie_kWh":"Énergie (kWh)","curve_type":"Type",
                                "jour_nom":"Jour"})
        fig_b.update_layout(height=280,plot_bgcolor="white",paper_bgcolor="white",
                            legend=dict(orientation="h",y=1.1,font=dict(size=11)),
                            margin=dict(l=50,r=10,t=20,b=50))
        fig_b.update_yaxes(showgrid=True,gridcolor="#F1F5F9")
        st.plotly_chart(fig_b, use_container_width=True)
        st.caption("RS : forte hausse le week-end · RP : distribution plus stable toute la semaine")

    # Heatmap slot × jour
    st.markdown("---")
    ht_type = st.radio("Type pour la heatmap","RS RP".split(),horizontal=True,key="ht_t")
    sub_h   = df_gen[df_gen["curve_type"]==ht_type]
    if len(sub_h):
        pv = sub_h.pivot_table(index="slot",columns="day",values="valeur",aggfunc="mean")
        fig_hm = px.imshow(pv,
                           color_continuous_scale="YlOrRd" if ht_type=="RS" else "Blues",
                           labels={"x":"Jour","y":"Slot (30min)","color":"kW moy."},
                           aspect="auto")
        fig_hm.update_yaxes(
            tickmode="array",
            tickvals=[0,6,12,18,24,30,36,42,47],
            ticktext=["0h","3h","6h","9h","12h","15h","18h","21h","23h30"],
        )
        fig_hm.update_layout(height=360,margin=dict(l=60,r=20,t=20,b=40))
        st.plotly_chart(fig_hm, use_container_width=True)
        st.caption(
            f"Heatmap {ht_type} : chaque cellule = puissance moyenne (kW) à un slot donné un jour donné. "
            f"{'Typique RS : zones claires en semaine, chaudes le week-end.' if ht_type=='RS' else 'Typique RP : pattern régulier, pics matin et soir.'}"
        )

    # Table statistiques descriptives
    st.markdown("---")
    desc = daily_e_df.groupby("curve_type")["energie_kWh"].describe().round(1)
    desc.columns = ["N jours","Moy. kWh","Écart-type","Min","Q1","Médiane","Q3","Max"]
    desc.index   = ["Principale 🏠" if i=="RP" else "Secondaire 🏖️" for i in desc.index]
    st.dataframe(desc, use_container_width=True)


# ══════════════════════════════════════════════════════════════════
# TAB 5 — EXPORT
# ══════════════════════════════════════════════════════════════════
with tab_export:
    st.markdown("### ⬇️ Télécharger les données générées")

    st.markdown(_callout(
        "🔄","Ces courbes peuvent être utilisées directement dans les pages Classification et Prévision",
        "Le format CSV Enedis exporté ci-dessous est compatible avec les deux autres pages "
        "de l'application. Idéal pour tester les modèles, augmenter un jeu d'entraînement "
        "trop petit, ou valider votre pipeline.",
        bg="#EFF6FF", border="#3B82F6",
    ), unsafe_allow_html=True)

    @st.cache_data
    def build_enedis_csv(df_json: str) -> bytes:
        df  = pd.read_json(df_json)
        base = pd.Timestamp("2024-01-01", tz="Europe/Paris")
        rows = []
        for _,row in df.iterrows():
            t = base + pd.Timedelta(days=int(row["day"])) + pd.Timedelta(minutes=int(row["slot"])*30)
            rows.append({"id":row["curve_id"],"horodate":t.isoformat(),
                         "valeur":round(float(row["valeur"]),4)})
        return pd.DataFrame(rows).to_csv(index=False).encode()

    col_dl1,col_dl2 = st.columns(2)
    with col_dl1:
        st.markdown("**Format Enedis (id · horodate · valeur)**")
        csv_enedis = build_enedis_csv(df_gen.to_json())
        st.download_button("⬇️ Télécharger CSV Enedis",
                           data=csv_enedis,
                           file_name=f"synthétiques_{gt}_{len(all_ids)}c.csv",
                           mime="text/csv",use_container_width=True)
        st.caption(f"{len(all_ids)} courbes × {n_days} jours × 48 pas = "
                   f"{len(all_ids)*n_days*48:,} lignes")
    with col_dl2:
        st.markdown("**Format complet (avec métadonnées)**")
        st.download_button("⬇️ Télécharger CSV complet",
                           data=df_gen.to_csv(index=False).encode(),
                           file_name=f"synthétiques_complet_{gt}.csv",
                           mime="text/csv",use_container_width=True)
        st.caption("Inclut : curve_id · type · day · weekday · slot · valeur · énergie_kWh")

    st.markdown("---")
    st.markdown("**Paramètres du générateur utilisé**")
    for ct in (["RS","RP"] if gt=="Mixte" else [gt]):
        p = gen._params.get(ct,{})
        c_l,c_r = st.columns(2)
        c_l.markdown(f"**{ct}**")
        c_r.json({
            "Énergie moy. (kWh/j)": f"{p.get('energy_mean_kWh',0):.1f}",
            "Énergie std (kWh/j)":  f"{p.get('energy_std_kWh',0):.1f}",
            "Amplitude max (kW)":   f"{p.get('amplitude_kW',0):.1f}",
            "Ratio WE/Semaine":     f"{p.get('we_ratio',0):.2f}",
            "Calibré":              str(gen._is_fitted),
        })

    # Explication grand public
    st.markdown("---")
    st.markdown(_callout("💡","Pourquoi générer des données synthétiques ?",
        "En pratique, les données de consommation réelles sont parfois rares, "
        "incomplètes ou trop sensibles pour être partagées. Les courbes synthétiques "
        "permettent de : tester un algorithme de classification avant d'avoir des données "
        "réelles · enrichir un jeu d'entraînement trop petit · simuler des scénarios "
        "(vague de froid, départ en vacances) · partager des exemples sans données personnelles.",
    ), unsafe_allow_html=True)
