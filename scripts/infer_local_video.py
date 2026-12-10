"""Single-file wrapper around D3's preprocessing and score calculation."""

import json
import os
import shutil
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

FPS = 8
CLIP_FRAMES = 2 * FPS
WINDOW_FRAMES = 6 * FPS

if __name__ == "__main__":
    started = time.perf_counter()
    windows = []
    with tempfile.TemporaryDirectory() as frames:
        frame_dir = Path(frames)
        subprocess.run(
            [
                imageio_ffmpeg.get_ffmpeg_exe(),
                "-nostdin",
                "-loglevel",
                "error",
                "-i",
                sys.argv[1],
                "-map",
                "0:v:0",
                "-vf",
                f"fps={FPS}:start_time=0:round=up",
                str(frame_dir / "%08d.jpg"),
            ],
            check=True,
        )
        image_paths = sorted(frame_dir.glob("*.jpg"))
        if not image_paths:
            raise ValueError("Video has no decodable frames.")
        model = D3_model(encoder_type="XCLIP-16", loss_type="l2").cuda().eval()
        preprocessing = set_preprocessing(None, None)
        with torch.inference_mode():
            for start in range(0, len(image_paths), WINDOW_FRAMES):
                end = min(start + WINDOW_FRAMES, len(image_paths))
                scores = []
                for clip_start in range(start, end, CLIP_FRAMES):
                    clip_frames = image_paths[clip_start : min(clip_start + CLIP_FRAMES, end)]
                    # Pad the final partial clip so D3 can use every sampled frame.
                    clip_frames += [clip_frames[-1]] * (CLIP_FRAMES - len(clip_frames))
                    with tempfile.TemporaryDirectory(dir=frames) as clip:
                        for index, path in enumerate(clip_frames):
                            shutil.copyfile(path, Path(clip) / f"{index:02d}.jpg")
                        inputs = read_video(clip, preprocessing).unsqueeze(0)
                    _, _, score = model(inputs.cuda())
                    scores.append(score.item())
                windows.append(
                    {"start_seconds": start / FPS, "end_seconds": end / FPS, "score": min(scores)}
                )
    print(
        json.dumps(
            {
                "modality": "video",
                "model_id": "D3/XCLIP-16",
                "score": min(window["score"] for window in windows),
                "score_description": "Minimum window D3 raw score; lower is more suspicious.",
                "windows": windows,
                "elapsed_ms": round((time.perf_counter() - started) * 1000),
                "peak_gpu_allocated_mib": round(torch.cuda.max_memory_allocated() / (1024**2), 1),
            }
        )
    )
