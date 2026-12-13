"""Score a video using D3 and local changes in XCLIP patch features."""

import json
import math
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from statistics import median

model_root = Path(__file__).resolve().parents[1] / "local_models/d3"
sys.path[:0] = [str(model_root / item) for item in ("deps", "support", "runtime", "src/D3")]
os.environ.setdefault("HF_HOME", str(model_root / "weights"))

import cv2  # noqa: E402
import imageio_ffmpeg  # noqa: E402
import torch  # noqa: E402
from data.datasets import crop_center_by_percentage, set_preprocessing  # noqa: E402
from models import D3_model  # noqa: E402

FPS = 8
CLIP_FRAMES = 2 * FPS
WINDOW_FRAMES = 6 * FPS


class InsufficientFramesError(ValueError):
    """The clip cannot provide two second differences."""


def temporal_variation(features):
    """D3 standard deviation, averaging spatial distances before differencing."""
    distances = features.diff(dim=0).norm(dim=-1)
    if distances.ndim == 2:
        distances = distances.mean(dim=1)
    return distances.diff().std()


def clip_features(output, valid_frames, *, extended):
    # XCLIP needs fixed-size groups. Exclude padded positions from all statistics.
    global_score = temporal_variation(output.pooler_output[:valid_frames])
    patch_variation = []
    texture = []
    motion = []
    for layer in (3, 12):
        patches = output.hidden_states[layer][:valid_frames, 1:]
        patches = torch.nn.functional.normalize(patches, dim=-1)
        patch_variation.append(temporal_variation(patches))
        if extended:
            motion.append(patches.diff(dim=0).norm(dim=-1).mean())
            # ViT-B/16 yields a 14 x 14 patch grid for each 224 x 224 frame.
            grid = patches.reshape(valid_frames, 14, 14, -1)
            texture.append(grid.diff(dim=2).norm(dim=-1).mean())
    shallow, deep = patch_variation
    # Bound the influence of patch noise, particularly on near-static scenes.
    factor = ((shallow + 1e-6) / (deep + 1e-6)).clamp(0.5, 2.0)
    if not extended:
        return [(global_score * factor).item()]
    return torch.stack(
        [global_score * factor, global_score, shallow, deep, *motion, *texture]
    ).tolist()


FEATURES = ("v2", "d3", "diff3", "diff12", "motion3", "motion12", "texture3", "texture12")


def load_head(path):
    head = json.loads(Path(path).read_text(encoding="utf-8"))
    if head["features"] != list(FEATURES) or len(head["weights"]) != len(FEATURES):
        raise ValueError("Incompatible XCLIP feature layout")
    if not all(math.isfinite(x) for x in [*head["weights"], head["bias"]]):
        raise ValueError("Nonfinite video head parameters")
    return head


def rank_score(features, head):
    return head["bias"] + sum(x * w for x, w in zip(features, head["weights"], strict=True))


def encode_clip(encoder, preprocessing, paths):
    frames = []
    for path in paths:
        image = cv2.imread(str(path))
        if image is None:
            raise ValueError("Failed to decode a video frame.")
        image = crop_center_by_percentage(image, 0.1)
        image = preprocessing(image=image)["image"]
        frames.append(torch.from_numpy(image.transpose(2, 0, 1)))
    frames.extend([frames[-1]] * (CLIP_FRAMES - len(frames)))
    return encoder(torch.stack(frames).cuda(), output_hidden_states=True)


@torch.inference_mode()
def infer_video(
    path, encoder, *, baseline=False, first_four_seconds=False, head=None, collect_features=False
):
    extended = head is not None or collect_features
    if baseline and extended:
        raise ValueError("Legacy scoring does not support a learned head or feature collection")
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
                str(path),
                "-map",
                "0:v:0",
                "-vf",
                f"fps={FPS}:start_time=0:round=up",
                str(frame_dir / "%08d.jpg"),
            ],
            check=True,
        )
        image_paths = sorted(frame_dir.glob("*.jpg"))
        if first_four_seconds:
            if len(image_paths) < 4 * FPS:
                raise InsufficientFramesError(f"Need four seconds for evaluation: {path}")
            image_paths = image_paths[: 4 * FPS]
        if len(image_paths) < 4:
            # A sample standard deviation requires at least two second differences.
            raise InsufficientFramesError("D3 requires at least four sampled frames.")
        preprocessing = set_preprocessing(None, None)
        for start in range(0, len(image_paths), WINDOW_FRAMES):
            end = min(start + WINDOW_FRAMES, len(image_paths))
            clips = []
            for clip_start in range(start, end, CLIP_FRAMES):
                clip_end = min(clip_start + CLIP_FRAMES, end)
                if not baseline and clip_end - clip_start < FPS:
                    # Use preceding context for a sub-second tail, even at a window boundary.
                    clip_start = max(0, clip_end - CLIP_FRAMES)
                paths = image_paths[clip_start:clip_end]
                output = encode_clip(encoder, preprocessing, paths)
                if baseline:
                    clips.append([temporal_variation(output.pooler_output).item()])
                else:
                    clips.append(clip_features(output, len(paths), extended=extended))
                del output
            features = [median(column) for column in zip(*clips)]
            score = min(clip[0] for clip in clips) if baseline else features[0]
            if head is not None:
                score = rank_score(features, head)
            window = {"start_seconds": start / FPS, "end_seconds": end / FPS, "score": score}
            if collect_features:
                window["features"] = features
            windows.append(window)
    return windows


if __name__ == "__main__":
    if __package__:
        from .inference_risk import with_risk
    else:
        from inference_risk import with_risk

    started = time.perf_counter()
    model = D3_model(encoder_type="XCLIP-16", loss_type="l2").cuda().eval()
    head_path = os.environ.get("D3_VIDEO_HEAD")
    head = load_head(head_path) if head_path else None
    try:
        windows = infer_video(sys.argv[1], model.encoder, head=head)
    except InsufficientFramesError:
        sys.exit(65)
    print(
        json.dumps(
            with_risk(
                {
                    "modality": "video",
                    "model_id": "D3/XCLIP-16",
                    "model_version": "linear-rank-v3" if head else "patch-temporal-v2",
                    "score": min(window["score"] for window in windows),
                    "score_description": (
                        "Minimum learned ranking score; lower is more suspicious."
                        if head
                        else "Patch-weighted D3 window minimum; lower is more suspicious."
                    ),
                    "windows": windows,
                    "elapsed_ms": round((time.perf_counter() - started) * 1000),
                    "peak_gpu_allocated_mib": round(
                        torch.cuda.max_memory_allocated() / (1024**2), 1
                    ),
                }
            )
        )
    )
