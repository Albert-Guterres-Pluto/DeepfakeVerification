import pytest
from fastapi.testclient import TestClient

from deepfake_verification.api import create_app


@pytest.fixture
def client():
    with TestClient(create_app()) as test_client:
        yield test_client


def test_liveness_does_not_claim_inference_is_ready(client):
    assert client.get("/healthz").status_code == 200
    response = client.get("/readyz")
    assert response.status_code == 503
    assert response.json()["ready"] is False
    assert all(not item["available"] for item in response.json()["detectors"])


def test_capabilities_cover_audio_and_video(client):
    response = client.get("/api/v1/capabilities")
    assert response.status_code == 200
    assert {item["modality"] for item in response.json()} == {"audio", "video"}


@pytest.mark.parametrize("modality", ["audio", "video"])
def test_unconfigured_models_return_no_fabricated_prediction(client, modality):
    response = client.post(f"/api/v1/detections/{modality}")
    assert response.status_code == 503
    assert response.json() == {"detail": {"code": "model_not_configured", "modality": modality}}


def test_unknown_modality_is_rejected(client):
    assert client.post("/api/v1/detections/image").status_code == 422
