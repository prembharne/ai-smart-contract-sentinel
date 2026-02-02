"""IsolationForest-based anomaly detector for Guardian Angel."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Dict, List

import joblib
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"
MODEL_PATH = MODELS_DIR / "isolation_model.pkl"
SCALER_PATH = MODELS_DIR / "scaler.pkl"

ANOMALY_THRESHOLD = 70  # percentage risk score that triggers mitigation


def _generate_synthetic_dataset(n_samples: int = 1000, n_features: int = 6) -> np.ndarray:
    """Create a synthetic dataset resembling transaction metrics."""
    normal = np.random.normal(loc=0.0, scale=1.0, size=(int(n_samples * 0.9), n_features))
    anomalies = np.random.normal(loc=5.0, scale=1.5, size=(n_samples - normal.shape[0], n_features))
    data = np.vstack([normal, anomalies])
    np.random.shuffle(data)
    return data


def _ensure_model_artifacts() -> IsolationForest:
    MODELS_DIR.mkdir(exist_ok=True)

    if MODEL_PATH.exists() and SCALER_PATH.exists():
        try:
            scaler = joblib.load(SCALER_PATH)
            model = joblib.load(MODEL_PATH)
            model.scaler = scaler
            return model
        except Exception:  # pylint: disable=broad-except
            MODEL_PATH.unlink(missing_ok=True)
            SCALER_PATH.unlink(missing_ok=True)

    data = _generate_synthetic_dataset()
    scaler = StandardScaler()
    scaled_data = scaler.fit_transform(data)

    model = IsolationForest(contamination=0.08, random_state=42)
    model.fit(scaled_data)
    joblib.dump(model, MODEL_PATH)
    joblib.dump(scaler, SCALER_PATH)
    model.scaler = scaler
    return model


MODEL = _ensure_model_artifacts()


def detect_anomaly(values: List[float]) -> Dict[str, float | bool]:
    """Return anomaly metadata for a list of transaction metrics."""
    if not values:
        raise ValueError("At least one metric value is required")

    vector = np.array(values, dtype=np.float64).reshape(1, -1)

    scaler = getattr(MODEL, "scaler", None)
    if scaler is None:
        raise RuntimeError("Scaler not found on IsolationForest model")

    # Some runtime metric extractors may emit fewer/more features than the model
    # was trained on. Align to expected feature width to avoid hard failures.
    expected = int(getattr(scaler, "n_features_in_", vector.shape[1]) or vector.shape[1])
    current = int(vector.shape[1])
    if current < expected:
        pad = np.zeros((1, expected - current), dtype=np.float64)
        vector = np.concatenate([vector, pad], axis=1)
    elif current > expected:
        vector = vector[:, :expected]

    scaled_vector = scaler.transform(vector)
    decision_score = MODEL.decision_function(scaled_vector)[0]
    prediction = MODEL.predict(scaled_vector)[0]

    # IsolationForest returns higher scores for normal points. Convert to risk 0-100
    normalized = float(np.interp(-decision_score, [-1.0, 0.5], [0, 100]))
    normalized = max(0.0, min(100.0, normalized))

    is_anomaly = prediction == -1 or normalized >= ANOMALY_THRESHOLD

    return {
        "risk_score": round(normalized, 2),
        "is_anomaly": bool(is_anomaly),
        "decision_score": round(float(decision_score), 4),
    }
