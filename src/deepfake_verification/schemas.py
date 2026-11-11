"""Public contracts; no uncalibrated model scores are exposed as probabilities."""

from enum import Enum

from pydantic import BaseModel


class Modality(str, Enum):
    AUDIO = "audio"
    VIDEO = "video"


class HealthResponse(BaseModel):
    status: str = "ok"
    version: str


class DetectorCapability(BaseModel):
    modality: Modality
    available: bool = False
    reason: str = "model_not_configured"


class ReadinessResponse(BaseModel):
    ready: bool
    detectors: list[DetectorCapability]
