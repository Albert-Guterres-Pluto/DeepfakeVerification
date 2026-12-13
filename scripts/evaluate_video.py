"""Compare legacy D3 and the patch-weighted variant on local MP4 files."""

import argparse
import hashlib
import json
from pathlib import Path
from statistics import mean

from infer_local_video import D3_model, infer_video


def compare(paths, encoder, first_four_seconds):
    scores = {}
    for path in paths:
        scores[path] = []
        for legacy in (True, False):
            windows = infer_video(
                path, encoder, baseline=legacy, first_four_seconds=first_four_seconds
            )
            scores[path].append(min(w["score"] for w in windows))
        print(json.dumps({"sample": path.name, "scores": scores[path]}), flush=True)
    return scores


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("--real", default="*-real.mp4")
    parser.add_argument("--fake", nargs="+", default=["*-edited.mp4"])
    parser.add_argument("--paired", action="store_true", help="Match ID-real and ID-edited")
    parser.add_argument("--first-four-seconds", action="store_true", help="Require 32 frames")
    args = parser.parse_args()
    real = sorted(args.folder.glob(args.real))
    fake = sorted({path for pattern in args.fake for path in args.folder.glob(pattern)})
    if not real or not fake or set(real).intersection(fake):
        parser.error("Expected two non-empty, disjoint groups.")
    if args.paired and [p.stem.removesuffix("-real") for p in real] != [
        p.stem.removesuffix("-edited") for p in fake
    ]:
        parser.error("Source IDs do not match.")
    seen = {}
    for path in real + fake:
        with path.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if digest in seen:
            parser.error(f"Duplicate videos: {seen[digest]} and {path}")
        seen[digest] = path
    encoder = D3_model(encoder_type="XCLIP-16", loss_type="l2").cuda().eval().encoder
    scores = compare(real + fake, encoder, args.first_four_seconds)
    for i, version in enumerate(("legacy", "patch-temporal-v2")):
        # Higher scores rank toward real. Tied pairs contribute half a win.
        auc = mean(
            (scores[r][i] > scores[f][i]) + 0.5 * (scores[r][i] == scores[f][i])
            for r in real
            for f in fake
        )
        result = {"version": version, "real": len(real), "fake": len(fake), "auc": auc}
        if args.paired:
            result["correct_pairs"] = sum(scores[r][i] > scores[f][i] for r, f in zip(real, fake))
        print(json.dumps(result))


if __name__ == "__main__":
    main()
