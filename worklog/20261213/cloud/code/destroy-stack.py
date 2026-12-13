#!/usr/bin/env python3
"""Destroy stack resources while preserving VPC, subnet, and security groups.

Default behavior:
  - delete RDS, Redis, ECS, EIP, EVS, keypair, OBS bucket + object versions
  - keep VPC, subnet, security groups, and security-group rules
"""
from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

SKILL_DIR = Path(__file__).resolve().parent.parent
SKILLS_ROOT = SKILL_DIR.parent
OBS_SCRIPTS = SKILLS_ROOT / "obs-deploy" / "scripts"


def eprint(message: str) -> None:
    print(message, file=sys.stderr)


def terraform_env(workdir: Path) -> dict:
    env = os.environ.copy()
    env["TF_CLI_CONFIG_FILE"] = str(workdir / ".tfrc")
    return env


def terraform(workdir: Path, args: list[str], capture: bool = False) -> subprocess.CompletedProcess:
    cmd = ["terraform", "-chdir=" + str(workdir), *args]
    eprint(f"[stack] {' '.join(cmd)}")
    return subprocess.run(
        cmd,
        env=terraform_env(workdir),
        check=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        stdout=subprocess.PIPE if capture else None,
        stderr=subprocess.PIPE if capture else None,
    )


def remove_security_group_state(workdir: Path) -> None:
    """Remove SG addresses from state so Terraform cannot delete them."""
    if not (workdir / "terraform.tfstate").exists():
        return
    result = terraform(workdir, ["state", "list"], capture=True)
    addresses = [
        line.strip()
        for line in (result.stdout or "").splitlines()
        if line.strip().startswith("huaweicloud_networking_secgroup")
    ]
    if not addresses:
        eprint(f"[stack] no security groups in state: {workdir}")
        return
    eprint(f"[stack] preserving {len(addresses)} security-group state entries in {workdir}")
    terraform(workdir, ["state", "rm", *addresses])


def backup_state(workdir: Path) -> Path | None:
    state = workdir / "terraform.tfstate"
    if not state.exists():
        return None
    backup = workdir / "terraform.tfstate.preserve-sg"
    shutil.copy2(state, backup)
    return backup


def restore_state(workdir: Path, backup: Path | None) -> None:
    if backup and backup.exists():
        shutil.copy2(backup, workdir / "terraform.tfstate")
        eprint(f"[stack] restored state after plan-only: {workdir}")


def run_destroy(script: Path, workdir: Path, args: argparse.Namespace) -> None:
    flags: list[str] = []
    if args.plan_only:
        flags.append("--plan-only")
    if args.auto_approve:
        flags.append("--auto-approve")
    cmd = [sys.executable, str(script), "--workdir", str(workdir), *flags]
    eprint(f"[stack] {' '.join(cmd)}")
    subprocess.run(cmd, check=True)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Destroy stack resources but keep VPC, subnet, and security groups."
    )
    parser.add_argument("--stack-workdir", required=True)
    parser.add_argument("--ecs-workdir", default="")
    parser.add_argument("--rds-workdir", default="")
    parser.add_argument("--redis-workdir", default="")
    parser.add_argument("--obs-workdir", default="")
    parser.add_argument("--plan-only", action="store_true")
    parser.add_argument("--auto-approve", action="store_true")
    parser.add_argument(
        "--keep-obs",
        action="store_true",
        help="Keep the OBS evidence bucket. Off by default: OBS is destroyed with the stack.",
    )
    parser.add_argument(
        "--delete-security-groups",
        action="store_true",
        help="Also delete security groups. Off by default.",
    )
    args = parser.parse_args()

    stack = Path(args.stack_workdir).expanduser().resolve()
    if not stack.exists():
        raise SystemExit(f"stack workdir not found: {stack}")

    rds = Path(args.rds_workdir).expanduser().resolve() if args.rds_workdir else stack / "rds"
    redis = Path(args.redis_workdir).expanduser().resolve() if args.redis_workdir else stack / "redis"
    obs = Path(args.obs_workdir).expanduser().resolve() if args.obs_workdir else stack / "obs"
    ecs_dir = Path(args.ecs_workdir).expanduser().resolve() if args.ecs_workdir else stack / "ecs"
    ecs_tf = ecs_dir / "terraform"

    if not args.delete_security_groups:
        # Do this before destroy plans so Terraform no longer owns the SGs.
        backups: dict[Path, Path | None] = {}
        for workdir in (rds, redis, ecs_tf):
            if (workdir / "terraform.tfstate").exists():
                backups[workdir] = backup_state(workdir)
                remove_security_group_state(workdir)
    else:
        backups = {}
        eprint("[stack] --delete-security-groups enabled; SGs will be destroyed")

    try:
        if (rds / "terraform.tfstate").exists():
            run_destroy(SKILLS_ROOT / "rds-deploy" / "scripts" / "destroy_rds.py", rds, args)
        if (redis / "terraform.tfstate").exists():
            run_destroy(SKILLS_ROOT / "redis-deploy" / "scripts" / "destroy_redis.py", redis, args)
        if (ecs_tf / "terraform.tfstate").exists():
            run_destroy(SKILLS_ROOT / "auto-deploy" / "scripts" / "destroy.py", ecs_tf, args)
        if not args.keep_obs:
            run_destroy(OBS_SCRIPTS / "destroy_obs.py", obs, args)
    finally:
        if args.plan_only and backups:
            for workdir, backup in backups.items():
                restore_state(workdir, backup)

    eprint("[stack] destroy requested; VPC/subnet/security groups preserved")
    if args.keep_obs:
        eprint("[stack] OBS bucket kept (--keep-obs)")
    elif args.plan_only:
        eprint("[stack] OBS destroy plan included; nothing was deleted")
    else:
        eprint("[stack] OBS bucket and object versions destroyed")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except subprocess.CalledProcessError as exc:
        raise SystemExit(exc.returncode)
