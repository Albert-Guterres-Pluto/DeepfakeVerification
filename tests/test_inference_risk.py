import pytest

from scripts.inference_risk import risk_fields, with_risk

AUDIO = "speech-context-v2"
VIDEO = "patch-temporal-v2"


@pytest.mark.parametrize(
    "version, raw, level, priority",
    [
        (AUDIO, 0, "low", 0.1),
        (AUDIO, 0.34999, "low", 0.1),
        (AUDIO, 0.35, "medium", 0.5),
        (AUDIO, 0.69999, "medium", 0.5),
        (AUDIO, 0.7, "high", 0.9),
        (AUDIO, 1, "high", 0.9),
        (VIDEO, 0, "high", 0.9),
        (VIDEO, 1, "high", 0.9),
        (VIDEO, 1.00001, "medium", 0.5),
        (VIDEO, 3.99999, "medium", 0.5),
        (VIDEO, 4, "low", 0.1),
        (VIDEO, 10, "low", 0.1),
        ("linear-rank-v3", -0.4, None, None),
        ("unknown", 0, None, None),
    ],
)
def test_risk_boundaries(version, raw, level, priority):
    assert risk_fields(version, raw) == {"risk_level": level, "risk_score": priority}


@pytest.mark.parametrize("version, scores", [(AUDIO, [0.1, 0.8, 0.4]), (VIDEO, [5, 0.8, 2])])
def test_file_and_windows_preserve_raw_values(version, scores):
    original = {
        "model_version": version,
        "score": scores[1],
        "windows": [{"score": s, "start_seconds": i * 6} for i, s in enumerate(scores)],
    }
    result = with_risk(original)
    assert result["risk_level"] == "high"
    assert result["risk_score"] == max(w["risk_score"] for w in result["windows"]) == 0.9
    assert result["score"] == original["score"]
    assert [w["risk_level"] for w in result["windows"]] == ["low", "high", "medium"]
    for window, before in zip(result["windows"], original["windows"], strict=True):
        assert before.items() <= window.items()
        assert "risk_level" not in before


def test_unrated_windows_do_not_look_safe():
    result = with_risk(
        {"model_version": "linear-rank-v3", "score": -1.1, "windows": [{"score": -1.1}]}
    )
    for item in (result, result["windows"][0]):
        assert item["risk_level"] is None and item["risk_score"] is None
        assert item["score"] == -1.1


def test_nonfinite_score_cannot_be_rated():
    with pytest.raises(ValueError):
        risk_fields(VIDEO, float("nan"))
