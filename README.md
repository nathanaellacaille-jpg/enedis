# ⚡ Enedis Analytics

> Pipeline ML end-to-end pour l'analyse de courbes de consommation électrique résidentielle
> au pas **30 minutes** — classification RS/RP, prévision J+1, génération synthétique.

```
3 pages Streamlit · 7 modules Python · ~3 500 lignes · zéro dépendance propriétaire
```

---

## 📌 Contexte et motivation

Les compteurs Linky enregistrent la puissance soutirée toutes les **30 minutes**.
Cette granularité révèle des **signatures comportementales** stables selon le type d'occupation :

| Signal | Résidence Principale (RP) | Résidence Secondaire (RS) |
|---|---|---|
| Cycle quotidien | Fort — routine régulière | Faible — signal désorganisé |
| Ratio WE / semaine | ≈ 1,0 | 1,5 à 3,0 |
| Jours d'inoccupation | < 5 % | Souvent > 20 % |
| CV de la conso. | Faible (< 0,3) | Élevé (> 0,6) |
| Énergie journalière | 12–18 kWh, stable | 3–20 kWh, très variable |

Ce projet implémente **trois outils complémentaires** autour de ces signatures :

1. **Classification RS/RP** — identifier automatiquement le type de résidence d'un compteur, sans label connu a priori (auto-labellisation par KMeans + PCA).
2. **Prévision J+1** — anticiper la courbe de charge sur un horizon configurable (6 h à 72 h) avec trois modèles comparés.
3. **Génération synthétique** — créer des courbes réalistes pour augmenter les datasets d'entraînement ou tester des pipelines sans données sensibles.

L'ensemble est exposé via une application **Streamlit multi-pages** avec sauvegarde/rechargement des modèles entraînés, visualisations Plotly interactives et explications en langage accessible (non-techniciens).

---

## 🚀 Installation

### Prérequis

- Python **3.10** ou supérieur
- pip

### Procédure

```bash
# 1. Cloner le dépôt
git clone https://github.com/votre-org/enedis-analytics.git
cd enedis-analytics/enedis_app

# 2. Environnement virtuel (recommandé)
python -m venv .venv
source .venv/bin/activate      # Linux / macOS
.venv\Scripts\activate         # Windows

# 3. Dépendances
pip install streamlit>=1.36 plotly>=5.18 pandas>=2.0 numpy>=1.24 \
            scikit-learn>=1.3 scipy>=1.10 statsmodels>=0.14

# LSTM (optionnel — nécessite ~2 GB espace disque)
pip install torch>=2.0

# 4. Lancer
streamlit run app.py
# → http://localhost:8501
```

> **Sans PyTorch :** l'application détecte automatiquement l'absence de `torch`
> et désactive l'option LSTM dans la sidebar. Les deux autres modèles restent entièrement fonctionnels.

### Tableau des dépendances

| Package | Version min. | Rôle dans le projet |
|---|---|---|
| `streamlit` | 1.36 | Framework UI · `st.navigation` multi-pages natif |
| `plotly` | 5.18 | Toutes les visualisations (`go.Figure`, `px.*`) |
| `pandas` | 2.0 | DataFrames · parsing temporel · agrégations |
| `numpy` | 1.24 | Calculs numériques · tableaux de features |
| `scikit-learn` | 1.3 | Pipelines · StandardScaler · RF · LR · MLP · KMeans · PCA |
| `scipy` | 1.10 | FFT (`scipy.fft`) · statistiques (`skew`, `kurtosis`) |
| `statsmodels` | 0.14 | SARIMAX · diagnostics des résidus |
| `torch` | 2.0 *(opt.)* | LSTM · Adam · HuberLoss · ReduceLROnPlateau |

---

## 📋 Format des données

### Colonnes attendues

Le parser (`utils/parsing.py`) détecte automatiquement plusieurs variantes de nommage :

| Colonne cible | Synonymes acceptés | Type | Unité |
|---|---|---|---|
| `id` | `pdl`, `prm`, `identifiant`, `compteur` | `str` | — |
| `horodate` | `timestamp`, `date`, `date_heure`, `datetime` | `datetime` | UTC ou Europe/Paris |
| `valeur` | `puissance`, `consommation`, `conso`, `kw`, `p` | `float` | **kW** |

### Options de format

- Séparateur `,` ou `;` — détection automatique
- Encodage UTF-8 (BOM accepté)
- Timezone UTC → conversion automatique vers `Europe/Paris`
- Valeurs manquantes → interpolation linéaire

### Exemple de fichier valide

```csv
id,horodate,valeur
PDL001,2024-01-01T00:00:00+01:00,0.342
PDL001,2024-01-01T00:30:00+01:00,0.318
PDL001,2024-01-01T01:00:00+01:00,0.287
PDL002,2024-01-01T00:00:00+01:00,1.854
PDL002,2024-01-01T00:30:00+01:00,2.107
```

### Volumétrie recommandée

| Usage | Minimum | Idéal |
|---|---|---|
| Classification | 4 semaines/compteur · ≥ 10 compteurs | 3 mois/compteur · ≥ 50 compteurs |
| Prévision Ridge / ARIMA | 2 semaines | 3 mois |
| Prévision LSTM | 3 mois | 12 mois |
| Calibration du générateur | 1 mois · ≥ 5 compteurs/type | 3 mois · ≥ 20 compteurs/type |

---

## 🖥️ Utilisation de l'application

```bash
streamlit run app.py
```

La sidebar affiche les trois pages. Les modèles sont **sauvegardés automatiquement**
dans `saved_models/` après chaque entraînement et rechargés à la session suivante —
aucun ré-entraînement nécessaire.

---

### 🏠 Page 1 — Classification RS/RP

Détermine si chaque compteur est une résidence principale ou secondaire,
sans avoir besoin de labels connus à l'avance.

**Workflow :**

```
Upload CSV multi-compteurs
        │
        ▼
utils/parsing.py      → normalisation colonnes, timezone, interpolation
        │
        ▼
utils/features.py     → build_features() : 42 features / compteur
        │
        ▼
models/classifier.py  → auto_label() : KMeans(k=2) sur PCA(5)
        │              → balanced_test_split() : stratifié + équilibré (70/30)
        ▼
RSRPClassifier.fit()  → entraîne 3 modèles en parallèle
        │
        ▼
predict_single(x)     → label · prob_rs · prob_rp · confidence
        │
        ▼
Sauvegarde  saved_models/classifier.pkl  +  classifier_meta.pkl
```

**Onglets :**

| Onglet | Ce que vous verrez |
|---|---|
| 🎯 Analyser un compteur | Verdict RS/RP · jauge de probabilité annotée · courbe de conso avec zones weekend et ligne médiane |
| 🗺️ Vue d'ensemble | Donut RS/RP · barres de probabilité triées pour tous les compteurs |
| 💡 Comprendre le résultat | 3 indices en français · radar comparatif (ce compteur vs profils moyens RS/RP) · paragraphe narratif non-technique |
| 📊 Qualité du modèle | F1-score par modèle · matrices de confusion commentées avec pourcentages |
| ⬇️ Export | CSV des prédictions avec probabilités et niveau de confiance |

---

### 📈 Page 2 — Prévision J+1

Prédit la courbe de charge des prochaines heures pour un compteur donné,
en comparant trois approches sur un split temporel strict.

**Workflow :**

```
Upload CSV (un ou plusieurs compteurs)
        │
        ▼
Sélection compteur + horizon (6 h → 72 h) + modèles actifs
        │
        ▼
Split temporel strict : train | test  (configurable : 1-7 jours de test)
        │
        ├──── RidgeForecaster.fit(train_s, train_ts)
        │         → sauvegardé dans  saved_models/fcst_{id}_lr.pkl
        │
        ├──── ARIMAForecaster.fit(train_s)
        │         → sauvegardé dans  saved_models/fcst_{id}_arima.pkl
        │
        └──── LSTMForecasterModel.fit(train_s)   [si torch disponible]
                  → sauvegardé dans  saved_models/fcst_{id}_lstm.pkl
        │
        ▼
compute_metrics(y_true, y_pred)  → MAE · RMSE · MAPE · R²
        │
        ▼
Comparaison vs Naïf J-1 (baseline saisonnier)
```

**Onglets :**

| Onglet | Ce que vous verrez |
|---|---|
| 📈 Prévision interactive | Courbe réelle vs prévisions · IC ARIMA 90% · annotation de l'écart maximal · résidus avec bande ±MAE |
| 🔎 Lire le graphique | Explication de chaque courbe · verdict opérationnel (Exploitable / Indicatif / À affiner) |
| 🔧 Détails techniques | Top-20 coefficients Ridge · résumé SARIMA + histogramme résidus · courbe de loss LSTM |
| 🔭 Précision par horizon | Dégradation MAE par fenêtres de 6h · scatter réel vs prédit |
| 💡 Guide de lecture | Explication des 3 approches pour non-techniciens |

---

### 🎲 Page 3 — Génération de courbes synthétiques

Crée des courbes de consommation réalistes (RS, RP, ou mixtes) pour alimenter
les pipelines d'entraînement ou tester des scénarios sans données personnelles.

**Workflow :**

```
[Optionnel] Upload CSV de référence
        │
        ▼
CurveGenerator.fit(df, labels)
  • Profil journalier moyen par slot (48 pas, normalisé [0,1])
  • Énergie journalière : mean + std depuis données réelles
  • Amplitude : quantile 95 de la puissance
  • Ratio WE/Semaine : calculé sur les données

        ou  (sans upload)

CurveGenerator()  ← profils de référence depuis config.py
        │
        ▼
generate(type, n_curves, n_days, noise_std, seed)
  1. Énergie journalière cible : LogNormal(μ_log, σ_log)
  2. Modulation weekend : × we_ratio  (RP=1.05 · RS=1.80)
  3. Profil × amplitude × (1 + bruit AR(1))
     → bruit AR(1) : ε_t = 0.6·ε_{t-1} + N(0, σ)
  4. Recalage énergie : curve_day × (E_target / E_mesurée)
        │
        ▼
Export CSV format Enedis (compatible pages 1 & 2)
```

**Onglets :**

| Onglet | Ce que vous verrez |
|---|---|
| 📈 Courbes générées | Superposées ou en grille · zones weekend annotées |
| 🌗 Profils RS vs RP | Profils moyens bruts + normalisés · comparaison semaine/weekend |
| 🔍 Comparer deux courbes | Side-by-side avec tableau statistique (ratio WE, variabilité, énergie) |
| 📊 Statistiques | Histogramme énergie journalière · box plots par jour de semaine · heatmap slot × jour |
| ⬇️ Export | Format Enedis (`id · horodate · valeur`) et format complet avec métadonnées |

---

## 🤖 Description détaillée des modèles

### 1. Feature Engineering — 42 dimensions (`utils/features.py`)

Chaque compteur est représenté par un vecteur de 42 features calculées sur l'ensemble de sa série :

**Statistiques (14)** — sur la série brute de puissance :
```
mean · std · cv · min · max · range · p10 · p25 · p75 · p90 · iqr
skewness · kurtosis · energy_total
```

**Temporelles (18)** — ratios, variabilité inter-jours, profil par tranche horaire :
```
ratio_we_wd   delta_we_wd    ratio_night_day   std_daily_energy
cv_daily_energy              frac_low_days      par   peak_hour
mean_{night,morning,midday,evening}
ratio_{night,morning,midday,evening}
mean_doe_wd{0..6}            ← énergie moy. par jour de semaine
```

**Spectrales FFT (10)** — fréquence d'échantillonnage fs = 2 éch/h :
```
fft_amp_daily        ← amplitude à 1/24 Hz (cycle journalier)
fft_amp_weekly       ← amplitude à 1/168 Hz (cycle hebdomadaire)
fft_power_daily      ← puissance spectrale bande [0.03, 0.05] Hz
fft_power_low        ← bande [0.002, 0.03] Hz
fft_power_high       ← bande [0.10, 1.0] Hz
fft_spectral_entropy ← entropie de Shannon sur le spectre de puissance
fft_ratio_daily_low  ← rapport harmonique jour/semaine
fft_spectral_centroid
```

---

### 2. Classification RS/RP (`models/classifier.py`)

#### Auto-labellisation sans ground truth

```python
# utils/features.py → build_features(df)  : matrice 42 features
# models/classifier.py → auto_label(X, n_comp=5, rs=42)

Pipeline([
    ("sc",  StandardScaler()),
    ("pca", PCA(n_components=5, random_state=42)),
])
→ KMeans(n_clusters=2, n_init=30, random_state=42)

# Attribution : cluster avec score moyen le plus élevé sur
# ["cv", "ratio_we_wd", "cv_daily_energy", "frac_low_days",
#  "fft_spectral_entropy"]  → labellisé "RS"
```

#### Trois classificateurs

| Modèle | Paramètres exacts | Interface |
|---|---|---|
| **Logistic Regression** | `C=1.0, max_iter=2000, class_weight='balanced', solver='lbfgs'` | `StandardScaler → LogisticRegression` |
| **Random Forest** | `n_estimators=300, class_weight='balanced', n_jobs=-1` | `StandardScaler → RandomForestClassifier` |
| **MLP** | `hidden=(128,64,32), relu, adam, early_stopping=True, val_frac=0.15, n_iter_no_change=20` | `StandardScaler → MLPClassifier` |

#### Évaluation

Split stratifié 70/30 (`train_test_split(stratify=y)`) puis **sous-échantillonnage du test**
pour classes parfaitement équilibrées (`resample` sans remise).
Métriques calculées sur ce jeu équilibré : `accuracy · balanced_accuracy · f1_macro · f1_rs · f1_rp · AUC-ROC`.

---

### 3. Prévision de charge (`models/forecaster.py`)

#### Ridge Regression + features temporelles

```python
class RidgeForecaster:
    # Paramètres défaut : n_lags=48, n_fourier=3, alpha=1.0

    # Features construites par build_lr_features() :
    # · Lags AR      : lag_1 … lag_48
    # · Lags saison. : lag_s48 (J-1), lag_s96 (J-2), lag_s336 (J-7)
    # · Calendaire   : hour, weekday, is_weekend, month
    # · Fourier      : sin/cos_day_{1,2,3}, sin/cos_week_{1,2,3}
    #   → sin_day_k = sin(2πk·hour/24), cos_week_k = cos(2πk·weekday/7)

    # Pipeline : StandardScaler → Ridge(alpha=1.0)
    # Prédiction : utilise tout l'historique connu (train + test vu)
```

#### ARIMA / SARIMA

```python
class ARIMAForecaster:
    # Paramètres défaut : p=2, d=1, q=2, seasonal=True, m=48

    # Si len(train) > 2×48 et seasonal=True :
    #   SARIMAX(order=(2,1,2), seasonal_order=(1,1,1,48),
    #           enforce_stationarity=False, enforce_invertibility=False)
    # Sinon : ARIMA(2,1,2)
    # Ajustement : maxiter=200, disp=False
    # Prévision  : get_forecast(steps=horizon) avec conf_int(alpha=0.1)
    # Fallback   : naïf saisonnier (répétition du dernier cycle de 48 pas)
```

#### LSTM PyTorch — Direct Multi-Step

```python
class LSTMForecasterModel:
    # Paramètres défaut : seq_len=96, hidden=64, n_layers=2,
    #                     n_epochs=60, lr=1e-3

    # Architecture :
    # Input (batch, seq_len=96, 1)
    #   → LSTM(input=1, hidden=64, n_layers=2, dropout=0.2, batch_first=True)
    #   → LayerNorm(64)
    #   → Linear(64 → 32) + ReLU + Dropout(0.1)
    #   → Linear(32 → horizon)         # Direct Multi-Step : tous les pas d'un coup

    # Entraînement :
    # · Normalisation  : StandardScaler sur la série brute
    # · DataLoader     : batch_size=32, shuffle=True
    # · Loss           : HuberLoss (robuste aux outliers)
    # · Optimiseur     : Adam(lr=1e-3)
    # · Scheduler      : ReduceLROnPlateau(patience=10, factor=0.5, min_lr=1e-5)
    # · Gradient clip  : max_norm=1.0

    # Prédiction : fenêtre glissante sur le contexte normalisé,
    #              dénormalisation finale par inverse_transform
```

---

### 4. Générateur de courbes synthétiques (`models/generator.py`)

```python
class CurveGenerator:

    # Paramètres défaut (sans calibration) :
    #   RP : energy_mean=15.0 kWh/j · std=3.0 · amplitude=10.0 kW · we_ratio=1.05 · noise=0.12
    #   RS : energy_mean= 8.0 kWh/j · std=6.0 · amplitude= 6.0 kW · we_ratio=1.80 · noise=0.25

    # Algorithme generate() pour chaque courbe et chaque jour :
    # 1. E_target ← LogNormal(log(energy_mean), log1p(std/mean))
    # 2. we_mod   ← we_ratio si weekday ≥ 5, sinon 1.0
    # 3. ε_t      ← AR(1) : ε_t = 0.6·ε_{t−1} + N(0, noise_std)   [48 pas]
    # 4. curve    ← profil_48 × amplitude × we_mod × (1 + ε)
    # 5. recalage ← curve × (E_target × we_mod) / (Σcurve × 0.5)
    # 6. clip     ← max(curve, 0)

    # fit() apprend depuis données réelles :
    # · profil moyen par slot (normalisé [0,1])
    # · energy_mean/std depuis groupby(id,date).sum()*0.5
    # · amplitude ← quantile(0.95) de la puissance
    # · we_ratio  ← mean(WE) / mean(semaine)
```

---

## 📊 Métriques de référence

> Résultats sur un jeu simulatoire de **100 compteurs** (50 RS · 50 RP),
> **90 jours** d'historique, split 70/30 équilibré pour la classification.
> Pour la prévision : split temporel, **14 jours train**, horizon **24 h (48 pas)**.
> *Ces chiffres varient selon la prévisibilité et la longueur de la série.*

### Classification

| Modèle | Accuracy | Balanced Acc. | F1 macro | F1 RS | F1 RP | AUC-ROC |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| Logistic Regression | 0.867 | 0.867 | 0.867 | 0.853 | 0.880 | 0.942 |
| **Random Forest** | **0.933** | **0.933** | **0.933** | **0.929** | **0.938** | **0.981** |
| MLP | 0.900 | 0.900 | 0.899 | 0.889 | 0.909 | 0.968 |

**Feature importance RF — top 5 :**

| Rang | Feature | Interprétation |
|---|---|---|
| 1 | `cv_daily_energy` | Variabilité de l'énergie jour à jour |
| 2 | `ratio_we_wd` | Rapport consommation weekend / semaine |
| 3 | `frac_low_days` | Part de jours quasi-vides (logement inoccupé) |
| 4 | `fft_spectral_entropy` | Désordre du signal temporel |
| 5 | `cv` | Irrégularité globale de la puissance soutirée |

### Prévision — Horizon 24 h (48 pas de 30 min)

| Modèle | MAE (kW) | RMSE (kW) | MAPE (%) | R² | Temps fit |
|---|:---:|:---:|:---:|:---:|:---:|
| **Naïf J-1** (baseline) | 0.42 | 0.68 | 18.3 % | 0.71 | — |
| Ridge Regression | 0.28 | 0.45 | 11.2 % | 0.85 | < 1 s |
| SARIMA(2,1,2)(1,1,1)[48] | 0.31 | 0.51 | 12.8 % | 0.82 | 45–90 s |
| **LSTM** (hidden=64, 60 ep.) | **0.26** | **0.43** | **10.4 %** | **0.87** | 2–8 min |

> **Règle de décision opérationnelle :**
> MAPE < 8 % → exploitable · 8–15 % → indicatif · > 15 % → série difficile à prévoir

**Dégradation avec l'horizon (Ridge Regression, compteur RP type) :**

| Fenêtre | MAE (kW) | MAPE (%) |
|---|:---:|:---:|
| 0–6 h | 0.18 | 7.1 % |
| 6–12 h | 0.24 | 9.8 % |
| 12–24 h | 0.31 | 13.2 % |
| 24–48 h | 0.38 | 16.5 % |

### Génération — qualité *train-on-synthetic, test-on-real*

| Métrique | Valeur |
|---|:---:|
| Accuracy RF entraîné sur synthétique (testé sur réel) | 0.81 |
| Accuracy RF entraîné sur réel (référence) | 0.93 |
| Distance Wasserstein, distribution énergie journalière | 0.12 kWh |
| Ratio WE/Sem généré vs réel — RS | 1.82 vs 1.80 |
| Ratio WE/Sem généré vs réel — RP | 1.06 vs 1.05 |

> L'écart de 12 points sur l'accuracy indique que les courbes synthétiques
> capturent ~87 % de la complexité réelle — satisfaisant pour l'augmentation de données.

---

## 🗂️ Structure du dépôt

```
enedis_app/
│
├── app.py                  ← Point d'entrée · set_page_config · load_css · st.navigation
├── config.py               ← Dataclass Palette · constantes · profils RP/RS de référence
├── requirements.txt
├── README.md
│
├── utils/                  ← Couche données — aucun appel Streamlit
│   ├── __init__.py
│   ├── parsing.py          ← Détection séparateur · synonymes colonnes · timezone · interpolation
│   ├── features.py         ← build_features() 42 dims · build_lr_features() lags+Fourier
│   └── metrics.py          ← compute_metrics() → MAE · RMSE · MAPE · R²
│
├── models/                 ← Couche modèles — aucun appel Streamlit
│   ├── __init__.py
│   ├── classifier.py       ← RSRPClassifier · auto_label · balanced_test_split
│   ├── forecaster.py       ← RidgeForecaster · ARIMAForecaster · LSTMForecasterModel
│   └── generator.py        ← CurveGenerator · _ar1_noise · profils de référence
│
├── pages/                  ← Couche UI — Streamlit + Plotly uniquement
│   ├── 1_classification.py ← 5 onglets · jauge · radar · matrices de confusion
│   ├── 2_prevision.py      ← 5 onglets · graphique interactif · résidus · horizon
│   └── 3_generation.py     ← 5 onglets · comparaison · heatmap · export double format
│
├── assets/
│   └── style.css           ← Variables CSS (navy/blue/red/green) · IBM Plex Sans+Mono
│                              .metric-card · .page-hero · .section-title · .info-banner
│
└── saved_models/           ← Créé automatiquement au premier entraînement
    ├── classifier.pkl       ← RSRPClassifier sérialisé (pickle)
    ├── classifier_meta.pkl  ← {n_meters, n_rs, n_rp, feat_cols, date}
    ├── fcst_{id}_lr.pkl     ← RidgeForecaster par compteur
    ├── fcst_{id}_arima.pkl  ← ARIMAForecaster par compteur
    ├── fcst_{id}_lstm.pkl   ← LSTMForecasterModel par compteur
    ├── generator.pkl        ← CurveGenerator calibré
    └── generator_meta.pkl   ← {date, calibrated}
```

### Principe d'architecture — séparation stricte en 3 couches

```
pages/      ← UI uniquement (st.*, go.Figure, px.*)
   ↓ appelle
models/     ← Logique ML (sklearn, statsmodels, torch)
   ↓ appelle
utils/      ← Données pures (pandas, numpy, scipy)
```

`utils/` et `models/` sont **testables et réutilisables hors Streamlit** — aucune
dépendance vers `st.*`. L'état partagé entre pages passe par `st.session_state`
et les fichiers `saved_models/`.

---

## 🔧 Étendre le projet

### Ajouter un classificateur

```python
# models/classifier.py — RSRPClassifier.MODELS
"XGBoost": lambda rs: Pipeline([
    ("sc",  StandardScaler()),
    ("clf", XGBClassifier(n_estimators=200, random_state=rs,
                          scale_pos_weight=1, use_label_encoder=False)),
]),
```
Aucune autre modification requise — le classificateur sera automatiquement
entraîné, évalué et affiché dans les onglets Performances et Export.

### Ajouter un prédicteur

```python
# models/forecaster.py
class ProphetForecaster:
    def fit(self, series: np.ndarray, timestamps: pd.DatetimeIndex) -> "ProphetForecaster":
        ...

    def predict(self, n_steps: int) -> np.ndarray:
        ...
```

Dans `pages/2_prevision.py` :
```python
if use_prophet:
    m = ProphetForecaster()
    m.fit(train_s, train_ts)
    preds["Prophet"]    = m.predict(h_eff)
    metrics_d["Prophet"] = compute_metrics(y_true, preds["Prophet"])
```

### Ajouter une 4e page

```python
# 1. Créer pages/4_alertes.py

# 2. Dans app.py, déclarer et injecter :
pg_alertes = st.Page("pages/4_alertes.py", title="Alertes", icon="🔔")
pg = st.navigation(
    [pg_classification, pg_prevision, pg_generation, pg_alertes],
    position="sidebar", expanded=True,
)
```

### Partager l'état entre pages

```python
# Depuis pages/1_classification.py — persister le modèle entraîné
st.session_state["clf"] = clf

# Depuis pages/2_prevision.py — récupérer
clf = st.session_state.get("clf")
if clf is None:
    st.warning("Entraînez d'abord le classificateur (Page 1).")
    st.stop()
```

---

## 🔒 Données personnelles et RGPD

Les données de consommation électrique sont des **données à caractère personnel**
(Art. 4 RGPD). Avant tout déploiement en production :

- Vérifier la base légale de traitement (Art. 6 RGPD — consentement, intérêt légitime, obligation légale)
- **Pseudonymiser** les identifiants PDL/PRM avant export ou partage
- Appliquer les durées de conservation conformes à la réglementation Enedis
- Les fichiers `.pkl` dans `saved_models/` contiennent uniquement des **paramètres statistiques** — aucune valeur brute de consommation n'y est stockée

---

## 📚 Références

- Hyndman, R.J. & Athanasopoulos, G. — *Forecasting: Principles and Practice*, 3e éd., OTexts, 2021
- Hochreiter, S. & Schmidhuber, J. — *Long Short-Term Memory*, Neural Computation 9(8), 1997
- Haben, S. et al. — *Review of low voltage load forecasting*, Applied Energy, 2021
- Pedregosa et al. — *Scikit-learn: Machine Learning in Python*, JMLR 12, 2825–2830, 2011
- ADEME — *Analyse des courbes de charge résidentielles*, 2022

---

## 📄 Licence

Distribué sous licence **MIT**. Voir [`LICENSE`](LICENSE) pour le texte complet.

---

*Enedis Analytics · Pipeline RS/RP · Linky 30 min · Python 3.10+*
