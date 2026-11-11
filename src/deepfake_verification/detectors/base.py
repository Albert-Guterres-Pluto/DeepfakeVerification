"""Internal adapter contract for future local inference workers."""

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from deepfake_verification.schemas import Modality


@dataclass(frozen=True)
class DetectionResult:
    model_id: str
    model_version: str
    modality: Modality
    score: float
    score_description: str


class Detector(Protocol):
    """Adapters own preprocessing and document score direction and limitations."""

    def predict(self, media_path: Path) -> DetectionResult: ...
