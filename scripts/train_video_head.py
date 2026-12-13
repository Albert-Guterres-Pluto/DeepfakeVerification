"""Fit a linear ranking head on frozen XCLIP features from the FakeParts subsets."""

import argparse
import hashlib
import json
from pathlib import Path
from statistics import mean

from infer_local_video import FEATURES, D3_model, infer_video, rank_score, torch


def extract(root):
    encoder = D3_model(encoder_type="XCLIP-16", loss_type="l2").cuda().eval().encoder
    encoder.requires_grad_(False)
    for group in ("paired", "fullvideo", "holdout", "propainter"):
        for path in sorted((root / group).glob("*.mp4")):
            with path.open("rb") as stream:
                digest = hashlib.file_digest(stream, "sha256").hexdigest()
            windows = infer_video(path, encoder, collect_features=True)
            yield {
                "name": path.name,
                "group": group,
                "sha256": digest,
                "features": [w["features"] for w in windows],
            }


def split(records):
    by_group = {}
    hashes = set()
    for row in records:
        if row["sha256"] in hashes:
            raise ValueError(f"Repeated file content: {row['name']}")
        hashes.add(row["sha256"])
        by_group.setdefault(row["group"], []).append(row)

    def pairs(group):
        items = by_group[group]
        real = {
            r["name"].removesuffix("-real.mp4"): r for r in items if r["name"].endswith("-real.mp4")
        }
        fake = {
            r["name"].removesuffix("-edited.mp4"): r
            for r in items
            if r["name"].endswith("-edited.mp4")
        }
        if real.keys() != fake.keys() or len(real) * 2 != len(items):
            raise ValueError(f"Unmatched source IDs in {group}")
        return [(real[k], fake[k]) for k in sorted(real)]

    paired = pairs("paired")
    unseen = pairs("propainter")
    if {r["name"] for r, _ in paired} & {r["name"] for r, _ in unseen}:
        raise ValueError("Source ID shared with ProPainter holdout")

    def subset(group, prefix):
        return sorted(
            (r for r in by_group[group] if r["name"].startswith(prefix)),
            key=lambda r: r["name"],
        )

    real = subset("fullvideo", "tenk_youtube-")
    wan = subset("fullvideo", "wan21-")
    veo = subset("fullvideo", "veo2-")
    if len(paired) <= 12 or len(real) <= 6 or min(len(wan), len(veo)) <= 3:
        raise ValueError("Incomplete FakeParts development or validation split")
    train = paired[:12], real[:6], wan[:3] + veo[:3]
    holdout = by_group["holdout"]
    generated = [
        r for r in holdout if r["name"].startswith(("hunyuanvideo-", "verified-cogvideox-"))
    ]
    tests = {
        "DiffuEraser": tuple(zip(*paired[12:])),
        "Wan/Veo": (real[6:], wan[3:] + veo[3:]),
        "Hunyuan/CogVideoX": (subset("holdout", "tenk_youtube-"), generated),
        "ProPainter": tuple(zip(*unseen)),
    }
    return train, tests


def fit(pairs, real, generated):
    # Each training video has one six-second window or less.
    rows = [row for pair in pairs for row in pair] + real + generated
    if any(len(row["features"]) != 1 for row in rows):
        raise ValueError("Training requires individually labelled single-window clips")
    x = torch.tensor([r["features"][0] for r in rows], dtype=torch.float64)
    center = x.mean(0)
    scale = x.std(0).clamp_min(1e-6)
    z = (x - center) / scale
    n = 2 * len(pairs)
    paired_delta = z[:n:2] - z[1:n:2]
    cross_delta = z[n : n + len(real), None] - z[None, n + len(real) :]
    weights = torch.zeros(len(FEATURES), dtype=x.dtype, requires_grad=True)
    optimizer = torch.optim.LBFGS([weights], max_iter=80, line_search_fn="strong_wolfe")

    def objective():
        optimizer.zero_grad()
        # Equal task weight. Each positive margin ranks a real clip above a fake.
        paired_loss = torch.nn.functional.softplus(-(paired_delta @ weights)).mean()
        full_loss = torch.nn.functional.softplus(-(cross_delta @ weights)).mean()
        loss = 0.5 * (paired_loss + full_loss) + 0.1 * weights.square().sum()
        loss.backward()
        return loss

    optimizer.step(objective)
    raw = weights.detach() / scale
    return {"features": list(FEATURES), "weights": raw.tolist(), "bias": -(raw @ center).item()}


def evaluate(head, tests):
    for group, (real, fake) in tests.items():
        for version in ("v2", "v3"):

            def score(row):
                return min(
                    x[0] if version == "v2" else rank_score(x, head) for x in row["features"]
                )

            a, b = list(map(score, real)), list(map(score, fake))
            auc = mean((x > y) + 0.5 * (x == y) for x in a for y in b)
            result = {
                "group": group,
                "version": version,
                "real": len(a),
                "fake": len(b),
                "auc": auc,
            }
            if group in ("DiffuEraser", "ProPainter"):
                result["correct_pairs"] = sum(x > y for x, y in zip(a, b, strict=True))
            print(json.dumps(result))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    train, tests = split(list(extract(args.root)))
    head = fit(*train)
    evaluate(head, tests)
    args.output.write_text(json.dumps(head, indent=2, allow_nan=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
