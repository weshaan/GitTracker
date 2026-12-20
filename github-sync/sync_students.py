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
from services.database import Database
from services.student_sync import StudentSyncService


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Synchronize public GitHub contributions")
    target = parser.add_mutually_exclusive_group(required=True)
    target.add_argument("--username", help="Synchronize one enrolled student by GitHub username")
    target.add_argument("--all", action="store_true", help="Synchronize all active students")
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
    return parser.parse_args(argv)


def configure_logging(level: str) -> None:
    logging.basicConfig(
        level=getattr(logging, level),
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    configure_logging(args.log_level)
    logger = logging.getLogger("sync_students")

    mode = "backfill" if args.backfill else args.mode
    settings = load_settings(require_secrets=True)

    database = Database(settings.supabase_url, settings.supabase_service_role_key)
    if args.username:
        student = database.get_student_by_username(args.username)
        if not student:
            logger.error("No enrolled student found for username %s", args.username)
            return 1
        students = [student]
    else:
        students = database.list_active_students()

    if not students:
        logger.warning("No students to synchronize")
        return 0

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

    logger.info("Synchronization result: %s", result["status"])
    return 0 if result["failed_students"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
