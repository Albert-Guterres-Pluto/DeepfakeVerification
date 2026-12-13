"""Local inference gateway. Each model runs in its own Python environment."""

import json
import os
import secrets
import subprocess
import tempfile
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from starlette.concurrency import run_in_threadpool

app = FastAPI(title="Local model inference")
MAX_BYTES = 32 * 1024 * 1024


def run_model(command: list[str], path: Path) -> dict:
    try:
        process = subprocess.run(
            [*command, str(path)],
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=180,
            check=True,
        )
        return json.loads(process.stdout.splitlines()[-1])
    except subprocess.TimeoutExpired as exc:
        raise HTTPException(504, detail={"code": "inference_timeout"}) from exc
    except subprocess.CalledProcessError as exc:
        if path.suffix == ".mp4" and exc.returncode == 65:
            raise HTTPException(422, detail={"code": "insufficient_video_frames"}) from exc
        raise HTTPException(502, detail={"code": "inference_failed"}) from exc
    except (OSError, ValueError, IndexError) as exc:
        raise HTTPException(502, detail={"code": "inference_failed"}) from exc


@app.post("/v1/infer/{modality}")
async def infer(modality: str, request: Request) -> dict:
    suffixes = {"audio": ".wav", "video": ".mp4"}
    if modality not in suffixes:
        raise HTTPException(404, detail={"code": "unsupported_modality"})
    token = os.environ.get("LOCAL_INFERENCE_TOKEN")
    if not token:
        raise HTTPException(503, detail={"code": "auth_not_configured"})
    provided = request.headers.get("authorization", "").encode()
    if not secrets.compare_digest(provided, f"Bearer {token}".encode()):
        raise HTTPException(
            401, detail={"code": "unauthorized"}, headers={"WWW-Authenticate": "Bearer"}
        )
    command = os.environ.get(f"LOCAL_INFERENCE_{modality.upper()}_COMMAND")
    if not command:
        raise HTTPException(503, detail={"code": "model_not_configured"})
    try:
        argv = json.loads(command)
    except ValueError as exc:
        raise HTTPException(503, detail={"code": "invalid_model_command"}) from exc
    if not isinstance(argv, list) or not argv or not all(isinstance(arg, str) for arg in argv):
        raise HTTPException(503, detail={"code": "invalid_model_command"})
    if request.headers.get("content-type") != "application/octet-stream":
        raise HTTPException(415, detail={"code": "unsupported_media_type"})

    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / ("input" + suffixes[modality])
        size = 0
        with path.open("wb") as output:
            async for chunk in request.stream():
                size += len(chunk)
                if size > MAX_BYTES:
                    raise HTTPException(413, detail={"code": "file_too_large"})
                output.write(chunk)
        if not size:
            raise HTTPException(400, detail={"code": "empty_file"})
        return await run_in_threadpool(run_model, argv, path)
