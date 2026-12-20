#!/usr/bin/env python3
"""CLI entry point for GitHub contribution synchronization."""

from __future__ import annotations

import argparse
import logging
import sys
from datetime import date
from pathlib import Path

PACKAGE_DIR = Path(__file__).resolve().parent
if str(PACKAGE_DIR) not in sys.path:
    sys.path.insert(0, str(PACKAGE_DIR))

from config import load_settings
from github.client import GitHubClient
from github.graphql import GitHubGraphQL
from github.rest import GitHubREST
from services.contribution_sync import ContributionSync
from services.database import Database, SyncAlreadyRunningError
from services.student_sync import StudentSyncService
from services.usernames import validate_github_username


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Synchronize public GitHub contributions")
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--username", help="Synchronize one enrolled student by GitHub username")
    target.add_argument("--all", action="store_true", help="Synchronize all active students")
    target.add_argument(
        "--failed-only",
        action="store_true",
        help="Retry active students whose last synchronization failed",
    )
    parser.add_argument(
        "--mode",
        choices=("incremental", "backfill"),
        default="incremental",
        help="Synchronization mode. Default: incremental",
    )
    parser.add_argument(
        "--backfill",
        action="store_true",
        help="Shortcut for --mode backfill",
    )
    parser.add_argument(
        "--start-date",
        type=date.fromisoformat,
        help="Inclusive UTC start date for backfill or first-time incremental sync",
    )
    parser.add_argument(
        "--log-level",
        default="INFO",
        choices=("DEBUG", "INFO", "WARNING", "ERROR"),
    )
    args = parser.parse_args(argv)
    if args.username:
        try:
            args.username = validate_github_username(args.username)
        except ValueError as exc:
            parser.error(str(exc))
    return args


def configure_logging(level: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )


def exit_code_for_status(status: str, failed_students: int) -> int:
    if status == "success" and failed_students == 0:
        return 0
    if status == "partial_failure":
        return 2
    return 1


def select_students(database: Database, args: argparse.Namespace) -> list[dict]:
    if args.username:
        student = database.get_student_by_username(args.username)
        if not student:
            raise LookupError(f"No enrolled student found for username {args.username}")
        return [student]
    if args.failed_only:
        return database.list_failed_active_students()
    return database.list_active_students()


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    configure_logging(args.log_level)
    logger = logging.getLogger("sync_students")

    mode = "backfill" if args.backfill else args.mode
    settings = load_settings(require_secrets=True)

    database = Database(settings.supabase_url, settings.supabase_service_role_key)
    try:
        students = select_students(database, args)
    except LookupError as exc:
        logger.error("%s", exc)
        return 1

    if not students:
        logger.warning("No students to synchronize")
        return 0

    logger.info(
        "Starting synchronization mode=%s students=%s overlap_days=%s",
        mode,
        len(students),
        settings.overlap_days,
    )

    try:
        with GitHubClient(
            settings.github_token,
            timeout_seconds=settings.request_timeout_seconds,
            max_retries=settings.max_retries,
        ) as client:
            service = StudentSyncService(
                database,
                ContributionSync(GitHubGraphQL(client), GitHubREST(client), database),
                default_start_date=settings.sync_start_date,
                overlap_days=settings.overlap_days,
            )
            result = service.sync_students(
                students,
                mode=mode,
                start_date=args.start_date,
            )
    except SyncAlreadyRunningError as exc:
        logger.error("%s", exc)
        return 1

    logger.info(
        "Synchronization result: status=%s success=%s failed=%s run_id=%s",
        result["status"],
        result["successful_students"],
        result["failed_students"],
        result["run_id"],
    )
    return exit_code_for_status(result["status"], result["failed_students"])


if __name__ == "__main__":
    raise SystemExit(main())
