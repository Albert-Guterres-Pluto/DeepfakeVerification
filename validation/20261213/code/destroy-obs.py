#!/usr/bin/env python3
"""Destroy the VeriSpect OBS evidence bucket.

Versioned buckets cannot be deleted while object versions remain, so this
script first removes every version and delete marker, then lets Terraform
destroy the bucket. Use --plan-only to inspect without deleting anything.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parent.parent
SKILLS_ROOT = SKILL_DIR.parent
AUTO_SCRIPTS = SKILLS_ROOT / "auto-deploy" / "scripts"
sys.path.insert(0, str(AUTO_SCRIPTS))
from env_utils import merged_env  # noqa: E402


def eprint(message: str) -> None:
    print(message, file=sys.stderr)


def read_dotenv(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        match = re.match(r"^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$", line)
        if not match:
            continue
        value = match.group(2).strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        values[match.group(1)] = value
    return values


def terraform(workdir: Path, args: list[str]) -> subprocess.CompletedProcess:
    env = merged_env()
    env["TF_CLI_CONFIG_FILE"] = str(workdir / ".tfrc")
    cmd = ["terraform", "-chdir=" + str(workdir), *args]
    eprint(f"[obs] {' '.join(cmd)}")
    return subprocess.run(
        cmd,
        env=env,
        check=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def empty_bucket(workdir: Path, values: dict[str, str]) -> None:
    """Delete all object versions using the OBS Node SDK."""
    repo = workdir.parent.parent
    node_path = repo / "node_modules"
    script = r"""
'use strict';
const Obs = require('esdk-obs-nodejs');
const c = new Obs({
  access_key_id: process.env.OBS_ACCESS_KEY,
  secret_access_key: process.env.OBS_SECRET_KEY,
  server: process.env.OBS_ENDPOINT,
  is_secure: true,
  max_retry_count: 3,
});
const call = (method, params) => new Promise((resolve, reject) => {
  c[method](params, (error, result) => error ? reject(error) : resolve(result));
});
(async () => {
  let keyMarker = '';
  let versionMarker = '';
  let removed = 0;
  for (let page = 0; page < 1000; page++) {
    const result = await call('listVersions', {
      Bucket: process.env.OBS_BUCKET,
      KeyMarker: keyMarker,
      VersionIdMarker: versionMarker,
      MaxKeys: 1000,
    });
    const data = result.InterfaceResult || {};
    const items = [...(data.Versions || []), ...(data.DeleteMarkers || [])];
    if (items.length) {
      await call('deleteObjects', {
        Bucket: process.env.OBS_BUCKET,
        Quiet: true,
        Objects: items.map((item) => ({ Key: item.Key, VersionId: item.VersionId })),
      });
      removed += items.length;
    }
    if (String(data.IsTruncated) !== 'true') break;
    keyMarker = data.NextKeyMarker || '';
    versionMarker = data.NextVersionIdMarker || '';
  }
  console.log(JSON.stringify({ removed }));
})().catch((error) => {
  console.error(error.code || '', error.message || error);
  process.exit(1);
});
"""
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8", newline="\n") as handle:
        handle.write(script)
        script_path = Path(handle.name)
    env = merged_env()
    env.update({
        "OBS_BUCKET": values["OBS_BUCKET"],
        "OBS_ENDPOINT": values.get("OBS_ENDPOINT", "obs.cn-north-4.myhuaweicloud.com"),
        "OBS_ACCESS_KEY": values["OBS_ACCESS_KEY"],
        "OBS_SECRET_KEY": values["OBS_SECRET_KEY"],
        "NODE_PATH": str(node_path),
    })
    try:
        result = subprocess.run(
            ["node", str(script_path)],
            cwd=str(repo),
            env=env,
            check=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
        payload = json.loads(result.stdout.strip() or "{}")
        eprint(f"[obs] removed object versions: {payload.get('removed', 0)}")
    finally:
        script_path.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="Destroy the OBS evidence bucket (version-aware).")
    parser.add_argument("--workdir", required=True)
    parser.add_argument("--plan-only", action="store_true")
    parser.add_argument("--auto-approve", action="store_true")
    args = parser.parse_args()

    workdir = Path(args.workdir).expanduser().resolve()
    if not workdir.exists():
        eprint(f"[obs] workdir not found: {workdir}")
        return 0
    values = read_dotenv(workdir / "obs.env")
    state = workdir / "terraform.tfstate"
    if not values.get("OBS_BUCKET"):
        eprint("[obs] obs.env missing; skip")
        return 0
    if not state.exists():
        eprint("[obs] no terraform state; skip")
        return 0

    if args.plan_only:
        terraform(workdir, ["plan", "-destroy", "-input=false"])
        return 0

    empty_bucket(workdir, values)
    terraform(workdir, ["destroy", "-auto-approve", "-input=false"])
    eprint(f"[obs] destroyed bucket {values['OBS_BUCKET']}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except subprocess.CalledProcessError as exc:
        raise SystemExit(exc.returncode)
