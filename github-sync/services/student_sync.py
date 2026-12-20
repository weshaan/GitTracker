"""Per-student and multi-student synchronization orchestration."""

from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from typing import Any

from github.client import GitHubAPIError, GitHubNotFoundError
from services.contribution_sync import ContributionSync
from services.database import Database, SyncAlreadyRunningError
from services.snapshots import build_daily_snapshots, reviews_received_on_student_prs

logger = logging.getLogger(__name__)


class StudentSyncService:
    def __init__(
        self,
        database: Database,
        contribution_sync: ContributionSync,
        *,
        default_start_date: date | None,
        overlap_days: int,
    ) -> None:
        self.database = database
        self.contribution_sync = contribution_sync
        self.default_start_date = default_start_date
        self.overlap_days = overlap_days

    def sync_students(
        self,
        students: list[dict[str, Any]],
        *,
        mode: str,
        start_date: date | None,
    ) -> dict[str, Any]:
        started_at = datetime.now(timezone.utc)
        try:
            run_id = self.database.create_sync_run(len(students))
        except SyncAlreadyRunningError:
            logger.error("Refusing to start synchronization because another run is active")
            raise

        logger.info(
            "Sync run %s started at %s mode=%s students=%s",
            run_id,
            started_at.isoformat(),
            mode,
            len(students),
        )
        successes = 0
        failures = 0
        errors: dict[str, str] = {}

        for student in students:
            username = student.get("github_username", student.get("id"))
            logger.info("Processing student %s for run %s", username, run_id)
            try:
                counts = self.sync_student(student, mode=mode, start_date=start_date)
                successes += 1
                logger.info("Student %s succeeded for run %s: %s", username, run_id, counts)
            except Exception as exc:  # noqa: BLE001 - isolate student failures
                failures += 1
                errors[str(username)] = str(exc)
                logger.exception("Student synchronization failed for %s", username)

        if failures == 0:
            status = "success"
        elif successes == 0:
            status = "failed"
        else:
            status = "partial_failure"

        completed_at = datetime.now(timezone.utc)
        self.database.finish_sync_run(
            run_id,
            status=status,
            successful_students=successes,
            failed_students=failures,
            error_summary={"errors": errors} if errors else None,
            completed_at=completed_at,
        )
        logger.info(
            "Sync run %s finished at %s status=%s success=%s failed=%s duration_seconds=%.1f",
            run_id,
            completed_at.isoformat(),
            status,
            successes,
            failures,
            (completed_at - started_at).total_seconds(),
        )
        return {
            "run_id": run_id,
            "status": status,
            "successful_students": successes,
            "failed_students": failures,
            "errors": errors,
        }

    def sync_student(
        self,
        student: dict[str, Any],
        *,
        mode: str,
        start_date: date | None,
    ) -> dict[str, int]:
        student_id = student["id"]
        username = student["github_username"]
        now = datetime.now(timezone.utc)
        window_start = self._window_start(student_id, mode=mode, start_date=start_date, now=now)

        logger.info(
            "Starting %s sync for %s from %s to %s",
            mode,
            username,
            window_start.isoformat(),
            now.isoformat(),
        )
        self._mark_syncing(student_id)

        try:
            profile = self.contribution_sync.validate_and_update_profile(student)
            counts = self.contribution_sync.sync_contributions(
                student=student,
                profile=profile,
                start=window_start,
                end=now,
            )
            self._write_snapshots(student_id, window_start.date(), now.date())
            self.database.upsert_sync_state(
                student_id,
                {
                    "last_synced_at": now.isoformat(),
                    "last_successful_sync_at": now.isoformat(),
                    "status": "success",
                    "error_message": None,
                    "retry_count": 0,
                },
            )
            logger.info("Finished sync for %s: %s", username, counts)
            return counts
        except Exception as exc:
            previous = self.database.get_sync_state(student_id) or {}
            retry_count = int(previous.get("retry_count") or 0) + 1
            self.database.upsert_sync_state(
                student_id,
                {
                    "last_synced_at": now.isoformat(),
                    "last_successful_sync_at": previous.get("last_successful_sync_at"),
                    "status": "failed",
                    "error_message": str(exc),
                    "retry_count": retry_count,
                },
            )
            if isinstance(exc, (GitHubNotFoundError, GitHubAPIError)):
                logger.error("GitHub sync failed for %s: %s", username, exc)
            raise

    def _window_start(
        self,
        student_id: str,
        *,
        mode: str,
        start_date: date | None,
        now: datetime,
    ) -> datetime:
        configured_start = start_date or self.default_start_date
        if mode == "backfill":
            if configured_start is None:
                raise ValueError("Backfill requires --start-date or SYNC_START_DATE")
            return datetime.combine(configured_start, datetime.min.time(), tzinfo=timezone.utc)

        state = self.database.get_sync_state(student_id) or {}
        last_success = state.get("last_successful_sync_at")
        if last_success:
            parsed = datetime.fromisoformat(str(last_success).replace("Z", "+00:00"))
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=timezone.utc)
            return parsed - timedelta(days=self.overlap_days)

        if configured_start is None:
            raise ValueError(
                "Incremental sync needs a previous successful sync, --start-date, or SYNC_START_DATE"
            )
        return datetime.combine(configured_start, datetime.min.time(), tzinfo=timezone.utc)

    def _mark_syncing(self, student_id: str) -> None:
        previous = self.database.get_sync_state(student_id) or {}
        self.database.upsert_sync_state(
            student_id,
            {
                "last_synced_at": previous.get("last_synced_at"),
                "last_successful_sync_at": previous.get("last_successful_sync_at"),
                "status": "syncing",
                "error_message": None,
                "retry_count": int(previous.get("retry_count") or 0),
            },
        )

    def _write_snapshots(self, student_id: str, start: date, end: date) -> None:
        pull_requests = self.database.list_student_pull_requests(student_id)
        issues = self.database.list_student_issues(student_id)
        commits = self.database.list_student_commits(student_id)
        reviews_given = self.database.list_reviews_given_by_student(student_id)
        authored_pr_ids = [row["id"] for row in pull_requests]
        reviews_on_prs = self.database.list_reviews_for_pull_requests(authored_pr_ids)
        reviews_received = reviews_received_on_student_prs(
            student_id,
            pull_requests,
            reviews_on_prs,
        )
        snapshots = build_daily_snapshots(
            student_id=student_id,
            start=start,
            end=end,
            pull_requests=pull_requests,
            issues=issues,
            commits=commits,
            reviews_given=reviews_given,
            reviews_received=reviews_received,
        )
        for snapshot in snapshots:
            self.database.upsert_daily_snapshot(snapshot)
        logger.info("Wrote %s daily snapshots for student %s", len(snapshots), student_id)
