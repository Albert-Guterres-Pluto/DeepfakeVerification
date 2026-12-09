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


if __name__ == "__main__":
    started = time.perf_counter()
    weights = Path(__file__).resolve().parents[1] / "local_models/antideepfake/weights"
    model = Detector().eval()
    load_model(model, weights / "model.safetensors")
    waveform, rate = torchaudio.load(sys.argv[1])
    waveform = torchaudio.functional.resample(waveform.mean(dim=0), rate, 16000)
    waveform = torch.nn.functional.layer_norm(waveform, waveform.shape)
    with torch.inference_mode():
        score = model(waveform.unsqueeze(0)).softmax(dim=1)[0, 0].item()
    print(
        json.dumps(
            {
                "modality": "audio",
                "model_id": MODEL_ID,
                "score": score,
                "score_description": "Fake-class softmax score; higher means more suspicious.",
                "elapsed_ms": round((time.perf_counter() - started) * 1000),
            }
        )
    )
