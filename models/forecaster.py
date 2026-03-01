"""
models/forecaster.py — Prévision de consommation électrique (pas 30 min).

3 modèles :
  - RidgeForecaster  : Ridge + features temporelles + Fourier
  - ARIMAForecaster  : SARIMA via statsmodels
  - LSTMForecaster   : LSTM PyTorch (Direct Multi-Step)
"""

from __future__ import annotations
import math
import time
import warnings
import numpy as np
import pandas as pd
warnings.filterwarnings("ignore")

from sklearn.linear_model  import Ridge
from sklearn.preprocessing import StandardScaler

from utils.features import build_lr_features
from utils.metrics  import compute_metrics
from config         import (
    FCST_N_LAGS, FCST_N_FOURIER, FCST_ARIMA_P, FCST_ARIMA_D, FCST_ARIMA_Q,
    LSTM_SEQ_LEN, LSTM_HIDDEN, LSTM_LAYERS, LSTM_EPOCHS, LSTM_LR,
    STEPS_PER_DAY,
)


# ─────────────────────────────────────────────────────────────────
# 1. RIDGE REGRESSION
# ─────────────────────────────────────────────────────────────────

class RidgeForecaster:

    def __init__(self, n_lags: int = FCST_N_LAGS,
                 n_fourier: int = FCST_N_FOURIER, alpha: float = 1.0):
        self.n_lags    = n_lags
        self.n_fourier = n_fourier
        self.alpha     = alpha
        self._model    = None
        self._scaler   = None
        self._feat_names: list = []
        self.fit_time  = 0.0

    def fit(self, series: np.ndarray, timestamps: pd.DatetimeIndex) -> "RidgeForecaster":
        t0 = time.time()
        X  = build_lr_features(series, timestamps, self.n_lags, self.n_fourier)
        X  = X.dropna()
        y  = series[X.index]

        self._scaler     = StandardScaler()
        X_s              = self._scaler.fit_transform(X)
        self._model      = Ridge(alpha=self.alpha)
        self._model.fit(X_s, y)
        self._feat_names = list(X.columns)
        self.fit_time    = time.time() - t0
        self._train_series = series
        self._train_ts     = timestamps
        return self

    def predict(self, test_series: np.ndarray,
                test_ts: pd.DatetimeIndex) -> np.ndarray:
        full_s  = np.concatenate([self._train_series, test_series])
        full_ts = self._train_ts.append(test_ts)
        n_tr    = len(self._train_series)

        X_full  = build_lr_features(full_s, full_ts, self.n_lags, self.n_fourier)
        X_test  = X_full.iloc[n_tr:]
        X_fill  = X_test.fillna(X_test.median())
        X_s     = self._scaler.transform(X_fill)
        y_pred  = self._model.predict(X_s)
        return np.clip(y_pred, 0, None)

    @property
    def coef_(self) -> pd.Series:
        return pd.Series(self._model.coef_, index=self._feat_names)


# ─────────────────────────────────────────────────────────────────
# 2. ARIMA / SARIMA
# ─────────────────────────────────────────────────────────────────

class ARIMAForecaster:

    def __init__(self, p: int = FCST_ARIMA_P, d: int = FCST_ARIMA_D,
                 q: int = FCST_ARIMA_Q, seasonal: bool = True, m: int = 48):
        self.p        = p
        self.d        = d
        self.q        = q
        self.seasonal = seasonal
        self.m        = m
        self._result  = None
        self._train   = None
        self.fit_time = 0.0
        self.label    = ""

    def fit(self, series: np.ndarray) -> "ARIMAForecaster":
        from statsmodels.tsa.statespace.sarimax import SARIMAX
        t0 = time.time()
        self._train = series

        use_sar = self.seasonal and len(series) > 2 * self.m
        if use_sar:
            model = SARIMAX(series, order=(self.p, self.d, self.q),
                            seasonal_order=(1, 1, 1, self.m),
                            enforce_stationarity=False,
                            enforce_invertibility=False)
            self.label = f"SARIMA({self.p},{self.d},{self.q})(1,1,1)[{self.m}]"
        else:
            model = SARIMAX(series, order=(self.p, self.d, self.q),
                            enforce_stationarity=False,
                            enforce_invertibility=False)
            self.label = f"ARIMA({self.p},{self.d},{self.q})"

        self._result  = model.fit(disp=False, maxiter=200)
        self.fit_time = time.time() - t0
        return self

    def predict(self, horizon: int) -> tuple[np.ndarray, pd.DataFrame | None]:
        if self._result is None:
            return self._naive(horizon), None
        try:
            fc      = self._result.get_forecast(steps=horizon)
            y_pred  = np.clip(fc.predicted_mean, 0, None)
            conf_int = fc.conf_int(alpha=0.1)
            return y_pred, conf_int
        except Exception:
            return self._naive(horizon), None

    def _naive(self, horizon: int) -> np.ndarray:
        """Fallback : répétition du dernier cycle journalier."""
        cycle = self._train[-self.m:] if len(self._train) >= self.m else self._train
        reps  = math.ceil(horizon / len(cycle))
        return np.clip(np.tile(cycle, reps)[:horizon], 0, None)

    @property
    def summary(self) -> str:
        return str(self._result.summary()) if self._result else "Modèle non ajusté."

    @property
    def residuals(self) -> np.ndarray:
        return self._result.resid if self._result is not None else np.array([])


# ─────────────────────────────────────────────────────────────────
# 3. LSTM PYTORCH
# ─────────────────────────────────────────────────────────────────

def torch_available() -> bool:
    try:
        import torch
        return True
    except ImportError:
        return False


class LSTMForecasterModel:
    """
    LSTM PyTorch — Direct Multi-Step Strategy.

    Architecture :
      Input(seq_len, 1) → LSTM(n_layers, hidden) → LayerNorm
                       → Linear → ReLU → Dropout → Linear(horizon)
    """

    def __init__(self, seq_len: int = LSTM_SEQ_LEN, hidden: int = LSTM_HIDDEN,
                 n_layers: int = LSTM_LAYERS, horizon: int = STEPS_PER_DAY,
                 n_epochs: int = LSTM_EPOCHS, lr: float = LSTM_LR):
        self.seq_len   = seq_len
        self.hidden    = hidden
        self.n_layers  = n_layers
        self.horizon   = horizon
        self.n_epochs  = n_epochs
        self.lr        = lr
        self._net      = None
        self._scaler   = StandardScaler()
        self._device   = None
        self.losses    : list = []
        self.fit_time  = 0.0
        self._train_s  = None

    def fit(self, series: np.ndarray,
            progress_cb=None) -> "LSTMForecasterModel":
        import torch
        import torch.nn as nn
        from torch.utils.data import DataLoader, TensorDataset

        self._device  = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self._train_s = series.copy()

        # Normalisation
        s_sc = self._scaler.fit_transform(series.reshape(-1, 1)).flatten()

        # Séquences
        Xs, ys = [], []
        for i in range(len(s_sc) - self.seq_len - self.horizon + 1):
            Xs.append(s_sc[i : i + self.seq_len])
            ys.append(s_sc[i + self.seq_len : i + self.seq_len + self.horizon])

        if not Xs:
            raise ValueError(
                f"Série trop courte pour seq_len={self.seq_len}, horizon={self.horizon}"
            )

        X_t = torch.FloatTensor(np.array(Xs)).unsqueeze(-1).to(self._device)
        y_t = torch.FloatTensor(np.array(ys)).to(self._device)
        dl  = DataLoader(TensorDataset(X_t, y_t), batch_size=32, shuffle=True)

        # Architecture
        class _Net(nn.Module):
            def __init__(self, hidden, n_layers, horizon):
                super().__init__()
                self.lstm = nn.LSTM(1, hidden, n_layers, batch_first=True,
                                    dropout=0.2 if n_layers > 1 else 0.0)
                self.norm = nn.LayerNorm(hidden)
                self.head = nn.Sequential(
                    nn.Linear(hidden, hidden // 2), nn.ReLU(),
                    nn.Dropout(0.1), nn.Linear(hidden // 2, horizon),
                )
            def forward(self, x):
                out, _ = self.lstm(x)
                return self.head(self.norm(out[:, -1]))

        self._net  = _Net(self.hidden, self.n_layers, self.horizon).to(self._device)
        opt        = torch.optim.Adam(self._net.parameters(), lr=self.lr)
        scheduler  = torch.optim.lr_scheduler.ReduceLROnPlateau(
            opt, patience=10, factor=0.5, min_lr=1e-5,
        )
        loss_fn    = nn.HuberLoss()

        t0 = time.time()
        self._net.train()
        self.losses = []

        for epoch in range(self.n_epochs):
            total = 0.0
            for Xb, yb in dl:
                opt.zero_grad()
                loss = loss_fn(self._net(Xb), yb)
                loss.backward()
                nn.utils.clip_grad_norm_(self._net.parameters(), 1.0)
                opt.step()
                total += loss.item()
            avg = total / len(dl)
            self.losses.append(avg)
            scheduler.step(avg)
            if progress_cb:
                progress_cb(epoch + 1, self.n_epochs, avg)

        self.fit_time = time.time() - t0
        return self

    def predict(self, n_steps: int) -> np.ndarray:
        import torch
        self._net.eval()
        s_sc    = self._scaler.transform(self._train_s.reshape(-1, 1)).flatten()
        context = list(s_sc[-self.seq_len:])
        preds   = []

        while len(preds) < n_steps:
            ctx = np.array(context[-self.seq_len:])
            t   = torch.FloatTensor(ctx).unsqueeze(0).unsqueeze(-1).to(self._device)
            with torch.no_grad():
                nxt = self._net(t).cpu().numpy().flatten()
            take = min(self.horizon, n_steps - len(preds))
            preds.extend(nxt[:take].tolist())
            context.extend(nxt[:take].tolist())

        y_pred = self._scaler.inverse_transform(
            np.array(preds[:n_steps]).reshape(-1, 1)
        ).flatten()
        return np.clip(y_pred, 0, None)
