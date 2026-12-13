"""Single-file inference using the NII model card's architecture."""

import json
import sys
import time
from pathlib import Path

sys.path.insert(
    0, str(Path(__file__).resolve().parents[1] / "local_models/antideepfake/src/fairseq")
)

import torch  # noqa: E402
import torchaudio  # noqa: E402
from fairseq.models.wav2vec import Wav2Vec2Config, Wav2Vec2Model  # noqa: E402
from safetensors.torch import load_model  # noqa: E402

MODEL_ID = "nii-yamagishilab/wav2vec-small-anti-deepfake"
SAMPLE_RATE = 16000
WINDOW_SECONDS = 6
CONTEXT_SECONDS = 1


class SpeechEncoder(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.model = Wav2Vec2Model(
            Wav2Vec2Config(
                encoder_layers=12,
                encoder_embed_dim=768,
                quantize_targets=True,
                latent_dim=256,
                final_dim=256,
            )
        )

    def forward(self, waveform):
        return self.model(waveform, mask=False, features_only=True)["x"]


class Detector(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.m_ssl = SpeechEncoder()
        self.adap_pool1d = torch.nn.AdaptiveAvgPool1d(1)
        self.proj_fc = torch.nn.Linear(768, 2)

    def forward(self, waveform):
        features = self.m_ssl(waveform).transpose(1, 2)
        return self.proj_fc(self.adap_pool1d(features).squeeze(-1))


@torch.inference_mode()
def score_windows(model, waveform, context_seconds=CONTEXT_SECONDS):
    if not waveform.numel():
        raise ValueError("Audio has no samples.")
    windows = []
    window_samples = WINDOW_SECONDS * SAMPLE_RATE
    context = context_seconds * SAMPLE_RATE
    for start in range(0, waveform.numel(), window_samples):
        end = min(start + window_samples, waveform.numel())
        left = max(0, start - context)
        right = min(waveform.numel(), end + context)
        chunk = waveform[left:right]
        chunk = torch.nn.functional.layer_norm(chunk, chunk.shape)
        # The wav2vec convolution stack needs at least 400 samples.
        if chunk.numel() < 400:
            chunk = torch.nn.functional.pad(chunk, (0, 400 - chunk.numel()))
        score = model(chunk.unsqueeze(0)).softmax(dim=1)[0, 0].item()
        windows.append(
            {
                "start_seconds": start / SAMPLE_RATE,
                "end_seconds": end / SAMPLE_RATE,
                "context_start_seconds": left / SAMPLE_RATE,
                "context_end_seconds": right / SAMPLE_RATE,
                "score": score,
            }
        )
    return windows


if __name__ == "__main__":
    if __package__:
        from .inference_risk import with_risk
    else:
        from inference_risk import with_risk

    started = time.perf_counter()
    weights = Path(__file__).resolve().parents[1] / "local_models/antideepfake/weights"
    model = Detector().eval()
    load_model(model, weights / "model.safetensors")
    waveform, rate = torchaudio.load(sys.argv[1])
    waveform = torchaudio.functional.resample(waveform.mean(dim=0), rate, SAMPLE_RATE)
    windows = score_windows(model, waveform)
    print(
        json.dumps(
            with_risk(
                {
                    "modality": "audio",
                    "model_id": MODEL_ID,
                    "model_version": "speech-context-v2",
                    "score": max(window["score"] for window in windows),
                    "score_description": (
                        "Maximum window fake-class score; higher is more suspicious."
                    ),
                    "windows": windows,
                    "elapsed_ms": round((time.perf_counter() - started) * 1000),
                }
            )
        )
    )
