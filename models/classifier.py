"""
models/classifier.py — Classificateur RS / RP.

Pipeline : features (build_features) → StandardScaler → PCA → RandomForest
Labels bootstrap : KMeans k=2 (si pas de labels fournis).
"""

from __future__ import annotations
import numpy as np
import pandas as pd
import warnings
warnings.filterwarnings("ignore")

from sklearn.pipeline         import Pipeline
from sklearn.preprocessing    import StandardScaler, LabelEncoder
from sklearn.decomposition    import PCA
from sklearn.cluster          import KMeans
from sklearn.ensemble         import RandomForestClassifier
from sklearn.linear_model     import LogisticRegression
from sklearn.neural_network   import MLPClassifier
from sklearn.base             import BaseEstimator, ClassifierMixin
from sklearn.model_selection  import train_test_split
from sklearn.metrics          import (
    accuracy_score, f1_score, confusion_matrix,
    roc_curve, auc, balanced_accuracy_score,
)
from sklearn.utils            import resample


# ─────────────────────────────────────────────────────────────────
# WRAPPER MLP — sklearn ≥ 1.4 a cassé early_stopping avec labels str
# On encode/décode les labels en interne pour contourner le bug.
# ─────────────────────────────────────────────────────────────────

class _MLPStringLabels(BaseEstimator, ClassifierMixin):
    """MLPClassifier compatible avec les labels string sur sklearn ≥ 1.4."""

    def __init__(self, hidden_layer_sizes=(100,), activation="relu",
                 solver="adam", max_iter=200, early_stopping=True,
                 validation_fraction=0.1, n_iter_no_change=10, random_state=None):
        self.hidden_layer_sizes  = hidden_layer_sizes
        self.activation          = activation
        self.solver              = solver
        self.max_iter            = max_iter
        self.early_stopping      = early_stopping
        self.validation_fraction = validation_fraction
        self.n_iter_no_change    = n_iter_no_change
        self.random_state        = random_state

    def fit(self, X: np.ndarray, y: np.ndarray) -> "_MLPStringLabels":
        self._le  = LabelEncoder()
        y_enc     = self._le.fit_transform(y)
        self._mlp = MLPClassifier(
            hidden_layer_sizes=self.hidden_layer_sizes,
            activation=self.activation, solver=self.solver,
            max_iter=self.max_iter, early_stopping=self.early_stopping,
            validation_fraction=self.validation_fraction,
            n_iter_no_change=self.n_iter_no_change,
            random_state=self.random_state,
        )
        self._mlp.fit(X, y_enc)
        self.classes_ = self._le.classes_
        return self

    def predict(self, X: np.ndarray) -> np.ndarray:
        return self._le.inverse_transform(self._mlp.predict(X))

    def predict_proba(self, X: np.ndarray) -> np.ndarray:
        return self._mlp.predict_proba(X)

from config import CLF_N_COMP_PCA, CLF_N_TREES, CLF_TEST_SIZE


# ─────────────────────────────────────────────────────────────────
# AUTO-LABELLISATION VIA KMEANS
# ─────────────────────────────────────────────────────────────────

_RS_SIGNALS = ["cv", "ratio_we_wd", "cv_daily_energy",
               "frac_low_days", "fft_spectral_entropy"]

def auto_label(X: pd.DataFrame, n_comp: int = CLF_N_COMP_PCA, rs: int = 42) -> np.ndarray:
    """
    Attribue les labels RS/RP via KMeans(k=2) sur les composantes PCA.
    Le cluster avec le score RS le plus élevé (features discriminantes)
    est labellisé 'RS'.
    """
    pip = Pipeline([
        ("sc",  StandardScaler()),
        ("pca", PCA(n_components=min(n_comp, len(X) - 1), random_state=rs)),
    ])
    X_pca  = pip.fit_transform(X)
    km     = KMeans(n_clusters=2, random_state=rs, n_init=30)
    labels = km.fit_predict(X_pca)

    avail  = [f for f in _RS_SIGNALS if f in X.columns]
    scores = {
        ci: X.loc[labels == ci, avail].mean().mean()
        for ci in range(2)
    }
    rs_cluster = max(scores, key=scores.get)
    return np.where(labels == rs_cluster, "RS", "RP")


# ─────────────────────────────────────────────────────────────────
# CLASSIFICATEUR PRINCIPAL
# ─────────────────────────────────────────────────────────────────

class RSRPClassifier:
    """
    Encapsule les 3 modèles de classification RS/RP.
    Usage :
        clf = RSRPClassifier()
        clf.fit(X, y)                   # y = array de 'RS'/'RP'
        results = clf.evaluate(X_te, y_te)
        proba = clf.predict_proba_single(x_one_row)
    """

    MODELS = {
        "Logistic Regression": lambda rs: Pipeline([
            ("sc",  StandardScaler()),
            ("clf", LogisticRegression(
                max_iter=2000, C=1.0, class_weight="balanced",
                solver="lbfgs", random_state=rs,
            )),
        ]),
        "Random Forest": lambda rs: Pipeline([
            ("sc",  StandardScaler()),
            ("clf", RandomForestClassifier(
                n_estimators=CLF_N_TREES, class_weight="balanced",
                random_state=rs, n_jobs=-1,
            )),
        ]),
        "MLP": lambda rs: Pipeline([
            ("sc",  StandardScaler()),
            ("clf", _MLPStringLabels(
                hidden_layer_sizes=(128, 64, 32), activation="relu",
                solver="adam", max_iter=1000, early_stopping=True,
                validation_fraction=0.15, n_iter_no_change=20,
                random_state=rs,
            )),
        ]),
    }

    def __init__(self, random_state: int = 42):
        self.rs       = random_state
        self._fitted  : dict = {}
        self.feat_names: list = []

    # ── Entraînement ─────────────────────────────────────────────
    def fit(self, X: pd.DataFrame, y: np.ndarray) -> "RSRPClassifier":
        self.feat_names = list(X.columns)
        for name, factory in self.MODELS.items():
            m = factory(self.rs)
            m.fit(X.values, y)
            self._fitted[name] = m
        return self

    # ── Évaluation (jeu de test équilibré) ───────────────────────
    def evaluate(self, X_te: np.ndarray, y_te: np.ndarray) -> dict:
        results = {}
        for name, model in self._fitted.items():
            y_pred  = model.predict(X_te)
            y_proba = model.predict_proba(X_te)[:, 1] if hasattr(model, "predict_proba") else None

            # ROC
            from sklearn.preprocessing import LabelEncoder
            le       = LabelEncoder().fit(["RP","RS"])
            y_te_bin = le.transform(y_te)

            roc_data = {}
            if y_proba is not None:
                fpr, tpr, _ = roc_curve(y_te_bin, y_proba)
                roc_data = {"fpr": fpr, "tpr": tpr, "auc": auc(fpr, tpr)}

            results[name] = {
                "accuracy":   accuracy_score(y_te, y_pred),
                "bal_acc":    balanced_accuracy_score(y_te, y_pred),
                "f1_macro":   f1_score(y_te, y_pred, average="macro"),
                "f1_rs":      f1_score(y_te, y_pred, pos_label="RS"),
                "f1_rp":      f1_score(y_te, y_pred, pos_label="RP"),
                "cm":         confusion_matrix(y_te, y_pred, labels=["RS","RP"]),
                "y_pred":     y_pred,
                "y_proba":    y_proba,
                **roc_data,
            }
        return results

    # ── Prédiction d'une courbe unique ────────────────────────────
    def predict_single(self, x: np.ndarray, model_name: str = "Random Forest") -> dict:
        """
        Prédit RS ou RP pour une seule courbe (vecteur de features).
        Retourne label, probabilité, et confiance.
        """
        if model_name not in self._fitted:
            raise ValueError(f"Modèle '{model_name}' non entraîné.")
        model   = self._fitted[model_name]
        label   = model.predict(x.reshape(1, -1))[0]
        proba   = model.predict_proba(x.reshape(1, -1))[0]  # [P(RP), P(RS)]
        classes = model.classes_
        prob_rs = proba[list(classes).index("RS")] if "RS" in classes else 0.5
        return {
            "label":      label,
            "prob_rs":    float(prob_rs),
            "prob_rp":    float(1 - prob_rs),
            "confidence": float(max(prob_rs, 1 - prob_rs)),
        }

    def is_fitted(self) -> bool:
        return len(self._fitted) > 0


# ─────────────────────────────────────────────────────────────────
# HELPER : split équilibré
# ─────────────────────────────────────────────────────────────────

def balanced_test_split(
    X: np.ndarray, y: np.ndarray,
    test_size: float = CLF_TEST_SIZE,
    rs: int = 42,
) -> tuple:
    """
    Split stratifié puis sous-échantillonnage du test pour classes équilibrées.
    Retourne (X_train, X_test_bal, y_train, y_test_bal).
    """
    X_tr, X_te, y_tr, y_te = train_test_split(
        X, y, test_size=test_size, stratify=y, random_state=rs,
    )
    df_te = pd.DataFrame(X_te)
    df_te["__y__"] = y_te
    min_n = df_te["__y__"].value_counts().min()
    parts = [
        resample(df_te[df_te["__y__"] == c], n_samples=min_n, random_state=rs, replace=False)
        for c in df_te["__y__"].unique()
    ]
    balanced = pd.concat(parts).sample(frac=1, random_state=rs)
    return X_tr, balanced.drop(columns="__y__").values, y_tr, balanced["__y__"].values
