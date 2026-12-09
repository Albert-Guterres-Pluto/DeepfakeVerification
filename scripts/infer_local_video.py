"""Single-file wrapper around D3's preprocessing and score calculation."""

import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

model_root = Path(__file__).resolve().parents[1] / "local_models/d3"
sys.path[:0] = [str(model_root / item) for item in ("deps", "support", "runtime", "src/D3")]
os.environ.setdefault("HF_HOME", str(model_root / "weights"))

import imageio_ffmpeg  # noqa: E402
import torch  # noqa: E402
from data.datasets import read_video, set_preprocessing  # noqa: E402
from models import D3_model  # noqa: E402

if __name__ == "__main__":
    started = time.perf_counter()
    with tempfile.TemporaryDirectory() as frames:
        subprocess.run(
            [
                imageio_ffmpeg.get_ffmpeg_exe(),
                "-nostdin",
                "-loglevel",
                "error",
                "-i",
                sys.argv[1],
                "-t",
                "2",
                "-vf",
                "fps=8",
                str(Path(frames) / "%d.jpg"),
            ],
            check=True,
        )
        inputs = read_video(frames, set_preprocessing(None, None)).unsqueeze(0)
    model = D3_model(encoder_type="XCLIP-16", loss_type="l2").cuda().eval()
    with torch.inference_mode():
        _, _, score = model(inputs.cuda())
        value = score.item()
    print(
        json.dumps(
            {
                "modality": "video",
                "model_id": "D3/XCLIP-16",
                "score": value,
                "score_description": "D3 raw score; higher ranks toward real.",
                "elapsed_ms": round((time.perf_counter() - started) * 1000),
                "peak_gpu_allocated_mib": round(torch.cuda.max_memory_allocated() / (1024**2), 1),
            }
        )
    )
