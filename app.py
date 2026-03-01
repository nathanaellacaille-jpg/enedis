"""
╔══════════════════════════════════════════════════════════════════════════════╗
║   Enedis Analytics — Application multi-pages                               ║
║                                                                              ║
║   Structure :                                                                ║
║     app.py              ← point d'entrée (ici)                              ║
║     config.py           ← constantes & palette                              ║
║     utils/              ← parsing, features, métriques                      ║
║     models/             ← classifier, forecaster, generator                 ║
║     pages/              ← les 3 pages Streamlit                             ║
║     assets/style.css    ← CSS global                                        ║
║                                                                              ║
║   Lancer :  streamlit run app.py                                            ║
╚══════════════════════════════════════════════════════════════════════════════╝
"""

import streamlit as st
from pathlib import Path

# ── Chargement du CSS global ────────────────────────────────────────────────
def load_css():
    css_path = Path(__file__).parent / "assets" / "style.css"
    if css_path.exists():
        with open(css_path, encoding="utf-8") as f:
            st.markdown(f"<style>{f.read()}</style>", unsafe_allow_html=True)

# ── Définition des pages ────────────────────────────────────────────────────
pg_classification = st.Page(
    "pages/1_classification.py",
    title="Classification RS/RP",
    icon="🏠",
    default=True,
)
pg_prevision = st.Page(
    "pages/2_prevision.py",
    title="Prévision J+1",
    icon="📈",
)
pg_generation = st.Page(
    "pages/3_generation.py",
    title="Génération de courbes",
    icon="🎲",
)

# ── Navigation ───────────────────────────────────────────────────────────────
def main():
    st.set_page_config(
        page_title="Enedis Analytics",
        page_icon="⚡",
        layout="wide",
        initial_sidebar_state="expanded",
    )
    load_css()

    # Header global
    st.markdown(
        """
        <div class="app-header">
            <div class="app-header-inner">
                <span class="app-logo">⚡</span>
                <div>
                    <div class="app-title">Enedis Analytics</div>
                    <div class="app-subtitle">
                        Classification · Prévision · Génération — Courbes 30 min
                    </div>
                </div>
            </div>
        </div>
        """,
        unsafe_allow_html=True,
    )

    # Router
    pg = st.navigation(
        [pg_classification, pg_prevision, pg_generation],
        position="sidebar",
        expanded=True,
    )

    # Sidebar footer
    with st.sidebar:
        st.markdown("---")
        st.markdown(
            """
            <div class="sidebar-footer">
                <div class="sidebar-badge">RES2-6-9 kVA</div>
                <div class="sidebar-info">Données en kW · Pas 30 min</div>
                <div class="sidebar-info">Format : id · horodate · valeur</div>
            </div>
            """,
            unsafe_allow_html=True,
        )

    pg.run()


if __name__ == "__main__":
    main()
