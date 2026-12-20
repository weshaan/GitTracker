#!/usr/bin/env python3
"""Validate GitHub Actions inputs and run the existing synchronization CLI."""

from __future__ import annotations

import logging
import os
import sys
from datetime import date
from pathlib import Path

PACKAGE_DIR = Path(__file__).resolve().parent
if str(PACKAGE_DIR) not in sys.path:
    sys.path.insert(0, str(PACKAGE_DIR))

from services.usernames import validate_github_username
from sync_students import main as sync_main

REQUIRED_SECRETS = ("GITHUB_TOKEN", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY")
ALLOWED_MODES = {"incremental", "backfill"}


def _truthy(value: str | None) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes", "on"}


def require_workflow_secrets() -> None:
    missing = [name for name in REQUIRED_SECRETS if not os.getenv(name, "").strip()]
    if missing:
        raise ValueError("Missing required environment variables: " + ", ".join(missing))


def build_cli_args(
    *,
    mode: str | None = None,
    start_date: str | None = None,
    username: str | None = None,
    failed_only: str | None = None,
) -> list[str]:
    resolved_mode = (mode or "incremental").strip() or "incremental"
    if resolved_mode not in ALLOWED_MODES:
        raise ValueError("Sync mode must be incremental or backfill")

    args = ["--all", "--mode", resolved_mode]
    raw_username = (username or "").strip()
    retry_failed = _truthy(failed_only)

    if raw_username and retry_failed:
        raise ValueError("Provide either a student username or failed-only retry, not both")
    if raw_username:
        args = ["--username", validate_github_username(raw_username), "--mode", resolved_mode]
    elif retry_failed:
        args = ["--failed-only", "--mode", resolved_mode]

    raw_start = (start_date or "").strip()
    if raw_start:
        parsed = date.fromisoformat(raw_start)
        args.extend(["--start-date", parsed.isoformat()])
    elif resolved_mode == "backfill" and not os.getenv("SYNC_START_DATE", "").strip():
        raise ValueError("Backfill requires a start date or SYNC_START_DATE")

    return args


def main() -> int:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    logger = logging.getLogger("run_workflow_sync")
    require_workflow_secrets()

    args = build_cli_args(
        mode=os.getenv("SYNC_MODE"),
        start_date=os.getenv("SYNC_INPUT_START_DATE"),
        username=os.getenv("SYNC_USERNAME"),
        failed_only=os.getenv("SYNC_FAILED_ONLY"),
    )
    logger.info(
        "Workflow synchronization starting actions_run_id=%s args=%s",
        os.getenv("GITHUB_ACTIONS_RUN_ID", "local"),
        " ".join(args),
    )
    return sync_main(args)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except ValueError as exc:
        logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
        logging.getLogger("run_workflow_sync").error("%s", exc)
        raise SystemExit(1) from exc
