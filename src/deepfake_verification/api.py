"""Service entry point. Inference is deliberately unavailable until a model is wired in."""

from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse

from deepfake_verification import __version__
from deepfake_verification.schemas import (
    DetectorCapability,
    HealthResponse,
    Modality,
    ReadinessResponse,
)


def create_app() -> FastAPI:
    app = FastAPI(title="DeepfakeVerification", version=__version__)

    @app.get("/healthz", response_model=HealthResponse)
    def health() -> HealthResponse:
        return HealthResponse(version=__version__)

    @app.get("/api/v1/capabilities", response_model=list[DetectorCapability])
    def capabilities() -> list[DetectorCapability]:
        return [DetectorCapability(modality=modality) for modality in Modality]

    @app.get(
        "/readyz", response_model=ReadinessResponse, responses={503: {"model": ReadinessResponse}}
    )
    def readiness() -> JSONResponse:
        body = ReadinessResponse(ready=False, detectors=capabilities())
        return JSONResponse(status_code=503, content=body.model_dump(mode="json"))

    @app.post(
        "/api/v1/detections/{modality}",
        status_code=503,
        description="检测尚未实现，目前返回 503：模型未配置。",
        responses={503: {"description": "模型未配置（检测尚未实现）"}},
    )
    def detect(modality: Modality) -> None:
        raise HTTPException(
            status_code=503,
            detail={"code": "model_not_configured", "modality": modality.value},
        )

    return app


app = create_app()
