"""Ordinal review priorities for the default models, never calibrated probabilities."""

from math import isfinite


def risk_fields(version, score):
    """Match the single-modality defaults in app/src/inference/remote.js."""
    if not isfinite(score):
        raise ValueError("Model returned a non-finite score")
    if version == "speech-context-v2":
        high, low = score >= 0.70, score < 0.35
    elif version == "patch-temporal-v2":
        high, low = score <= 1.0, score >= 4.0
    else:
        # The optional linear ranking head has its own uncalibrated scale.
        return {"risk_level": None, "risk_score": None}
    if high:
        return {"risk_level": "high", "risk_score": 0.9}
    if low:
        return {"risk_level": "low", "risk_score": 0.1}
    return {"risk_level": "medium", "risk_score": 0.5}


def with_risk(result):
    """Preserve raw scores for existing clients, including every time window."""
    version = result["model_version"]
    return {
        **result,
        **risk_fields(version, result["score"]),
        "windows": [
            {**window, **risk_fields(version, window["score"])} for window in result["windows"]
        ],
    }
