#!/usr/bin/env python3
"""One-command VeriSpect cloud stack: ECS -> RDS -> Redis -> OBS -> env -> schema -> verify."""
from __future__ import annotations

import argparse
import http.client
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parent.parent
SKILLS_ROOT = SKILL_DIR.parent
AUTO_SCRIPTS = SKILLS_ROOT / "auto-deploy" / "scripts"
RDS_SCRIPTS = SKILLS_ROOT / "rds-deploy" / "scripts"
REDIS_SCRIPTS = SKILLS_ROOT / "redis-deploy" / "scripts"
sys.path.insert(0, str(AUTO_SCRIPTS))
from env_utils import merged_env  # noqa: E402


def eprint(message: str) -> None:
    print(message, file=sys.stderr)


def run(cmd: list[str], cwd: Path, capture: bool = False, env_extra: dict | None = None) -> subprocess.CompletedProcess:
    eprint(f"[stack] {' '.join(cmd)}")
    env = merged_env()
    if env_extra:
        env.update(env_extra)
    return subprocess.run(
        cmd,
        cwd=str(cwd),
        env=env,
        check=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.PIPE if capture else None,
    )


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8-sig"))


def write_json(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def write_private(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="\n") as handle:
        handle.write(text)
    try:
        path.chmod(0o600)
    except OSError:
        pass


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


def dotenv_text(values: dict[str, str]) -> str:
    return "\n".join(f"{key}='{value}'" for key, value in values.items()) + "\n"


def public_ip() -> str:
    for url in ("https://www.cloudflare.com/cdn-cgi/trace", "https://ifconfig.me/ip"):
        try:
            with urllib.request.urlopen(url, timeout=8) as response:
                text = response.read().decode("utf-8", errors="replace")
            for line in text.splitlines():
                if line.startswith("ip="):
                    return line[3:].strip()
            candidate = text.strip()
            if re.match(r"^\d+\.\d+\.\d+\.\d+$", candidate):
                return candidate
        except Exception:
            continue
    return ""


def ssh_cmd(info: dict, app: str, key_dir: Path) -> list[str]:
    key = Path(str(info.get("ssh_key_path", "")))
    if not key.exists():
        key = key_dir / f"auto-deploy-key-{app}"
    if not key.exists():
        raise RuntimeError(f"SSH key not found: {key}")
    return [
        "ssh",
        "-o",
        "StrictHostKeyChecking=no",
        "-o",
        "ConnectTimeout=15",
        "-i",
        str(key),
        f"{info.get('ssh_user') or 'root'}@{info['public_ip']}",
    ]


def scp_cmd(info: dict, app: str, key_dir: Path) -> list[str]:
    return ["scp", "-o", "StrictHostKeyChecking=no", "-i", str((key_dir / f"auto-deploy-key-{app}"))]


def run_remote(info: dict, app: str, key_dir: Path, command: str) -> None:
    run([*ssh_cmd(info, app, key_dir), command], cwd=Path.cwd())


def scp_to(info: dict, app: str, key_dir: Path, local: Path, remote: str) -> None:
    key = Path(str(info.get("ssh_key_path", "")))
    if not key.exists():
        key = key_dir / f"auto-deploy-key-{app}"
    if not key.exists():
        raise RuntimeError(f"SSH key not found: {key}")
    run([
        "scp",
        "-o",
        "StrictHostKeyChecking=no",
        "-i",
        str(key),
        str(local),
        f"{info.get('ssh_user') or 'root'}@{info['public_ip']}:{remote}",
    ], cwd=Path.cwd())


def http_json(url: str, method: str = "GET", body: bytes | None = None, headers: dict | None = None, timeout: int = 60) -> dict:
    request = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def upload_and_analyze(host: str, port: int, sample: Path) -> dict:
    conn = http.client.HTTPConnection(host, port, timeout=120)
    content_type = "audio/wav" if sample.suffix.lower() == ".wav" else "video/mp4"
    body = sample.read_bytes()
    conn.request(
        "POST",
        "/api/upload",
        body=body,
        headers={
            "Content-Type": content_type,
            "Content-Length": str(len(body)),
            "x-file-name": sample.name,
            "x-file-type": content_type,
        },
    )
    upload_res = conn.getresponse()
    upload_data = json.loads(upload_res.read().decode("utf-8"))
    upload_id = (upload_data.get("upload") or {}).get("id")
    if not upload_id:
        raise RuntimeError(f"upload failed: {upload_data}")

    payload = json.dumps({"uploadId": upload_id, "kind": "audio" if sample.suffix.lower() == ".wav" else "video", "mode": "deep"}).encode()
    conn.request("POST", "/api/analyze", body=payload, headers={"Content-Type": "application/json", "Content-Length": str(len(payload))})
    analyze_res = conn.getresponse()
    analyze_data = json.loads(analyze_res.read().decode("utf-8"))
    conn.close()
    if analyze_res.status != 201:
        raise RuntimeError(f"analyze HTTP {analyze_res.status}: {analyze_data}")
    return analyze_data


def deploy_obs(region: str, workdir: Path, bucket: str) -> dict[str, str]:
    """Create a private OBS bucket and return its runtime env values."""
    workdir.mkdir(parents=True, exist_ok=True)
    main_tf = """terraform {
  required_providers {
    huaweicloud = {
      source  = "huaweicloud/huaweicloud"
      version = "~> 1.90.0"
    }
  }
}
provider "huaweicloud" {
  region = var.region
}
variable "region" { type = string }
variable "bucket" { type = string }
resource "huaweicloud_obs_bucket" "evidence" {
  bucket        = var.bucket
  acl           = "private"
  storage_class = "STANDARD"
  versioning    = true
  force_destroy = false
}
output "bucket" { value = huaweicloud_obs_bucket.evidence.bucket }
output "endpoint" { value = "obs.${var.region}.myhuaweicloud.com" }
"""
    tfrc = """provider_installation {
  network_mirror {
    url     = "https://mirrors.huaweicloud.com/terraform/"
    include = ["registry.terraform.io/huaweicloud/*"]
  }
  direct {
    exclude = ["registry.terraform.io/huaweicloud/*"]
  }
}
"""
    write_private(workdir / "main.tf", main_tf)
    write_private(workdir / "terraform.tfvars.json", json.dumps({"region": region, "bucket": bucket}, ensure_ascii=False))
    write_private(workdir / ".tfrc", tfrc)
    tf_env = {"TF_CLI_CONFIG_FILE": str(workdir / ".tfrc")}
    run(["terraform", "init", "-input=false"], cwd=workdir, env_extra=tf_env)
    run(["terraform", "apply", "-auto-approve", "-input=false"], cwd=workdir, env_extra=tf_env)

    env = merged_env()
    if not env.get("HW_ACCESS_KEY") or not env.get("HW_SECRET_KEY"):
        raise RuntimeError("OBS 需要 HW_ACCESS_KEY / HW_SECRET_KEY")
    values = {
        "OBS_BUCKET": bucket,
        "OBS_ENDPOINT": f"obs.{region}.myhuaweicloud.com",
        "OBS_ACCESS_KEY": env["HW_ACCESS_KEY"],
        "OBS_SECRET_KEY": env["HW_SECRET_KEY"],
    }
    write_private(workdir / "obs.env", dotenv_text(values))
    return values


def grant_and_schema(info: dict, app: str, ecs_key_dir: Path, rds_env: dict, admin_env: dict, app_dir: str, schema: Path | None) -> None:
    js = """'use strict';
const fs = require('node:fs');
const path = require('node:path');
const mysql = require(path.join(process.env.APP_DIR, 'node_modules/mysql2/promise'));
(async () => {
  const connection = await mysql.createConnection({
    host: process.env.RDS_HOST,
    port: Number(process.env.RDS_PORT || 3306),
    user: 'root',
    password: process.env.RDS_ROOT_PASSWORD,
    multipleStatements: true,
    connectTimeout: 15000,
  });
  await connection.query("GRANT ALL PRIVILEGES ON `" + process.env.RDS_DATABASE + "`.* TO '" + process.env.RDS_USER + "'@'%'");
  await connection.query('FLUSH PRIVILEGES');
  if (process.env.SCHEMA_PATH && fs.existsSync(process.env.SCHEMA_PATH)) {
    await connection.query(fs.readFileSync(process.env.SCHEMA_PATH, 'utf8'));
  }
  const [tables] = await connection.query('SHOW TABLES FROM `' + process.env.RDS_DATABASE + '`');
  console.log('granted');
  console.log(JSON.stringify(tables));
  await connection.end();
})().catch((error) => { console.error(error.message); process.exit(1); });
"""
    local_js = Path(os.environ.get("TEMP", ".")) / "stack-grant-schema.js"
    local_env = Path(os.environ.get("TEMP", ".")) / "stack-grant-schema.env"
    write_private(local_js, js)
    env_values = {
        "APP_DIR": app_dir,
        "RDS_HOST": rds_env["RDS_HOST"],
        "RDS_PORT": rds_env.get("RDS_PORT", "3306"),
        "RDS_DATABASE": rds_env["RDS_DATABASE"],
        "RDS_USER": rds_env.get("RDS_USER", "verispect_app"),
        "RDS_ROOT_PASSWORD": admin_env["RDS_ROOT_PASSWORD"],
        "SCHEMA_PATH": "/tmp/stack-schema.sql" if schema else "",
    }
    write_private(local_env, dotenv_text(env_values))
    try:
        scp_to(info, app, ecs_key_dir, local_js, "/tmp/stack-grant-schema.js")
        if schema:
            scp_to(info, app, ecs_key_dir, schema, "/tmp/stack-schema.sql")
        scp_to(info, app, ecs_key_dir, local_env, "/tmp/stack-grant-schema.env")
        run_remote(
            info,
            app,
            ecs_key_dir,
            "sed -i 's/\\r$//' /tmp/stack-grant-schema.env; chmod 600 /tmp/stack-grant-schema.env; set -a; . /tmp/stack-grant-schema.env; set +a; node /tmp/stack-grant-schema.js; rc=$?; rm -f /tmp/stack-grant-schema.js /tmp/stack-grant-schema.env /tmp/stack-schema.sql; exit $rc",
        )
    finally:
        local_js.unlink(missing_ok=True)
        local_env.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description="One-command cloud stack for VeriSpect: ECS, RDS, Redis, OBS, env, schema, verify.")
    parser.add_argument("--repo", required=True)
    parser.add_argument("--app-name", default="verispect")
    parser.add_argument("--region", default="cn-north-4")
    parser.add_argument("--network-mode", choices=["reuse"], default="reuse")
    parser.add_argument("--existing-vpc-id", default="")
    parser.add_argument("--existing-subnet-id", default="")
    parser.add_argument("--ssh-cidr", default="")
    parser.add_argument("--app-port", type=int, default=8080)
    parser.add_argument("--stack-workdir", default="")
    parser.add_argument("--ecs-workdir", default="")
    parser.add_argument("--rds-workdir", default="")
    parser.add_argument("--redis-workdir", default="")
    parser.add_argument("--obs-workdir", default="")
    parser.add_argument("--obs-bucket", default="")
    parser.add_argument("--model-api-base", default=os.environ.get("MODEL_API_BASE", ""))
    parser.add_argument("--model-api-token", default=os.environ.get("MODEL_API_TOKEN", ""))
    parser.add_argument("--model-api-token-file", default="")
    parser.add_argument("--model-timeout-ms", default="180000")
    parser.add_argument("--model-max-bytes", default="33554432")
    parser.add_argument("--video-fake-threshold", default="1.0")
    parser.add_argument("--video-real-threshold", default="4.0")
    parser.add_argument("--schema-file", default="")
    parser.add_argument("--sample-file", default="")
    parser.add_argument("--remote-app-dir", default="")
    parser.add_argument("--service-name", default="")
    parser.add_argument("--skip-ecs", action="store_true")
    parser.add_argument("--skip-rds", action="store_true")
    parser.add_argument("--skip-redis", action="store_true")
    parser.add_argument("--skip-obs", action="store_true")
    parser.add_argument("--skip-grant", action="store_true")
    parser.add_argument("--skip-schema", action="store_true")
    parser.add_argument("--skip-verify", action="store_true")
    parser.add_argument("--allow-mock", action="store_true", help="Skip model requirement and use mock inference.")
    parser.add_argument("--yes", action="store_true")
    args = parser.parse_args()

    repo = Path(args.repo).expanduser().resolve()
    if not repo.exists():
        raise SystemExit(f"--repo not found: {repo}")
    stack_dir = Path(args.stack_workdir).expanduser().resolve() if args.stack_workdir else repo / ".auto-deploy-stack"
    ecs_dir = Path(args.ecs_workdir).expanduser().resolve() if args.ecs_workdir else stack_dir / "ecs"
    rds_dir = Path(args.rds_workdir).expanduser().resolve() if args.rds_workdir else stack_dir / "rds"
    redis_dir = Path(args.redis_workdir).expanduser().resolve() if args.redis_workdir else stack_dir / "redis"
    obs_dir = Path(args.obs_workdir).expanduser().resolve() if args.obs_workdir else stack_dir / "obs"
    schema = Path(args.schema_file).expanduser().resolve() if args.schema_file else repo / "db" / "schema.sql"
    sample = Path(args.sample_file).expanduser().resolve() if args.sample_file else repo / "samples" / "wav" / "zh_female_hello.wav"
    token = args.model_api_token.strip()
    if args.model_api_token_file:
        token = Path(args.model_api_token_file).expanduser().read_text(encoding="utf-8").strip()
    if not args.allow_mock and (not args.model_api_base.strip() or not token):
        raise SystemExit("MODEL_API_BASE and MODEL_API_TOKEN are required unless --allow-mock.")
    if not args.yes:
        answer = input("Create billable ECS/RDS/Redis/OBS resources? Type 'yes' to continue: ")
        if answer.strip().lower() != "yes":
            raise SystemExit("cancelled")

    stack_dir.mkdir(parents=True, exist_ok=True)
    base_env = stack_dir / "base.env"
    base_values = {
        "PORT": str(args.app_port),
        "HOST": "0.0.0.0",
        "NODE_ENV": "production",
        "HUAWEI_REGION": args.region,
        "HUAWEI_CLOUD_MODE": "production",
        "STORAGE_MODE": "json",
        "INFERENCE_MODE": "mock",
    }
    write_private(base_env, dotenv_text(base_values))

    if not args.skip_ecs:
        cmd = [
            sys.executable,
            str(AUTO_SCRIPTS / "auto_deploy.py"),
            "--repo", str(repo),
            "--app-name", args.app_name,
            "--region", args.region,
            "--workdir", str(ecs_dir),
            "--env-file", str(base_env),
            "--allow-missing-env",
            "--app-port", str(args.app_port),
            "--yes",
        ]
        if args.existing_vpc_id and args.existing_subnet_id:
            cmd += ["--network-mode", "reuse", "--existing-vpc-id", args.existing_vpc_id, "--existing-subnet-id", args.existing_subnet_id]
        if args.ssh_cidr:
            cmd += ["--ssh-cidr", args.ssh_cidr]
        elif public_ip():
            cmd += ["--ssh-cidr", f"{public_ip()}/32"]
        run(cmd, cwd=repo.parent)

    ecs_info = load_json(ecs_dir / "resource-info.json")
    ecs_key_dir = ecs_dir / "keys"
    if not args.skip_ecs:
        try:
            run_remote(
                ecs_info,
                args.app_name,
                ecs_key_dir,
                "command -v ffmpeg >/dev/null 2>&1 || (apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg)",
            )
        except subprocess.CalledProcessError:
            eprint("[stack] ffmpeg install failed; evidence images will be skipped")

    if not args.skip_rds:
        run([
            sys.executable,
            str(RDS_SCRIPTS / "deploy_rds.py"),
            "--repo", str(repo),
            "--auto-deploy-info", str(ecs_dir / "resource-info.json"),
            "--app-name", args.app_name,
            "--workdir", str(rds_dir),
            "--skip-privilege",
            "--yes",
        ], cwd=repo)

    if not args.skip_redis:
        run([
            sys.executable,
            str(REDIS_SCRIPTS / "deploy_redis.py"),
            "--repo", str(repo),
            "--auto-deploy-info", str(ecs_dir / "resource-info.json"),
            "--app-name", args.app_name,
            "--workdir", str(redis_dir),
            "--yes",
        ], cwd=repo)

    obs_values: dict[str, str] = {}
    if not args.skip_obs:
        existing_obs = read_dotenv(obs_dir / "obs.env")
        bucket = args.obs_bucket.strip() or existing_obs.get("OBS_BUCKET") or f"verispect-evidence-{secrets.token_hex(3)}"
        obs_values = deploy_obs(args.region, obs_dir, bucket)
    else:
        obs_values = read_dotenv(obs_dir / "obs.env")

    rds_env = read_dotenv(rds_dir / "rds.env")
    redis_env = read_dotenv(redis_dir / "redis.env")
    admin_env = read_dotenv(rds_dir / "rds-admin.env")
    if not args.skip_grant and admin_env:
        app_dir = args.remote_app_dir.strip() or f"/opt/auto-deploy/{args.app_name}/current"
        schema_arg = schema if (schema.exists() and not args.skip_schema) else None
        grant_and_schema(ecs_info, args.app_name, ecs_key_dir, rds_env, admin_env, app_dir, schema_arg)

    env_values = {
        "PORT": str(args.app_port),
        "HOST": "0.0.0.0",
        "NODE_ENV": "production",
        "HUAWEI_REGION": args.region,
        "HUAWEI_CLOUD_MODE": "production",
        "STORAGE_MODE": "rds",
        "INFERENCE_MODE": "mock" if args.allow_mock else "remote",
        "MODEL_TIMEOUT_MS": str(args.model_timeout_ms),
        "MODEL_MAX_BYTES": str(args.model_max_bytes),
        "MAX_UPLOAD_BYTES": str(args.model_max_bytes),
        "VIDEO_FAKE_THRESHOLD": str(args.video_fake_threshold),
        "VIDEO_REAL_THRESHOLD": str(args.video_real_threshold),
        "VIDEO_SCORE_SCALE": "1",
    }
    if not args.allow_mock:
        env_values["MODEL_API_BASE"] = args.model_api_base.strip().rstrip("/")
        env_values["MODEL_API_TOKEN"] = token
    env_values.update({key: rds_env[key] for key in ("RDS_HOST", "RDS_PORT", "RDS_USER", "RDS_PASSWORD", "RDS_DATABASE") if key in rds_env})
    env_values.update({key: redis_env[key] for key in ("REDIS_HOST", "REDIS_PORT", "REDIS_PASSWORD", "REDIS_DB") if key in redis_env})
    env_values.update({key: obs_values[key] for key in ("OBS_BUCKET", "OBS_ENDPOINT", "OBS_ACCESS_KEY", "OBS_SECRET_KEY") if key in obs_values})
    env_path = stack_dir / "verispect.env"
    write_private(env_path, dotenv_text(env_values))

    remote_env = f"/etc/auto-deploy/{args.app_name}.env"
    scp_to(ecs_info, args.app_name, ecs_key_dir, env_path, remote_env)
    service = args.service_name.strip() or f"{args.app_name}.service"
    run_remote(ecs_info, args.app_name, ecs_key_dir, f"chmod 600 {remote_env}; systemctl restart {service}; sleep 3; systemctl is-active {service}")

    host = ecs_info["public_ip"]
    health_url = f"http://{host}:{args.app_port}/api/health"
    health = {}
    for _ in range(20):
        try:
            health = http_json(health_url, timeout=10)
            checks = health.get("checks", {})
            if checks.get("rds") == "ok" and checks.get("redis") == "ok" and (args.skip_obs or checks.get("obs") == "ok"):
                break
        except Exception:
            pass
        time.sleep(2)

    report = None
    if not args.skip_verify and sample.exists():
        report = upload_and_analyze(host, args.app_port, sample)

    summary = {
        "app": args.app_name,
        "ecs": {
            "public_ip": host,
            "private_ip": ecs_info.get("private_ip"),
            "instance_id": ecs_info.get("instance_id"),
        },
        "rds": {
            "host": rds_env.get("RDS_HOST"),
            "port": rds_env.get("RDS_PORT"),
            "database": rds_env.get("RDS_DATABASE"),
        },
        "redis": {
            "host": redis_env.get("REDIS_HOST"),
            "port": redis_env.get("REDIS_PORT"),
        },
        "obs": {
            "bucket": obs_values.get("OBS_BUCKET"),
            "endpoint": obs_values.get("OBS_ENDPOINT"),
        },
        "health": health.get("checks", {}),
        "report": None if not report else {
            "id": report.get("report", {}).get("id"),
            "isDemo": report.get("report", {}).get("isDemo"),
            "verdict": report.get("report", {}).get("verdict"),
            "rawScore": report.get("report", {}).get("rawScore"),
            "modelId": report.get("report", {}).get("modelId"),
            "taskDriver": (report.get("task") or {}).get("driver"),
        },
    }
    write_json(stack_dir / "stack-info.json", summary)

    eprint("[stack] done")
    eprint(f"[stack] url=http://{host}:{args.app_port}/")
    eprint(f"[stack] health={json.dumps(summary['health'], ensure_ascii=False)}")
    if summary["report"]:
        eprint(f"[stack] report={summary['report']['id']} isDemo={summary['report']['isDemo']} raw={summary['report']['rawScore']}")
    checks = summary["health"]
    ok = checks.get("rds") == "ok" and checks.get("redis") == "ok" and (args.skip_obs or checks.get("obs") == "ok")
    return 0 if ok else 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except subprocess.CalledProcessError as exc:
        raise SystemExit(exc.returncode)
