"""Supabase persistence for GitHub synchronization."""

from __future__ import annotations

import logging
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any, Callable

import httpx
from supabase import Client, create_client

logger = logging.getLogger(__name__)

RETRYABLE_DB_ERRORS = (
    httpx.TimeoutException,
    httpx.NetworkError,
    httpx.RemoteProtocolError,
)
STALE_RUNNING_HOURS = 6


class SyncAlreadyRunningError(RuntimeError):
    """Raised when another synchronization run is already in progress."""


class Database:
    def __init__(
        self,
        url: str,
        service_role_key: str,
        *,
        max_retries: int = 5,
        sleeper: Callable[[float], None] = time.sleep,
    ) -> None:
        if not url or not service_role_key:
            raise ValueError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required")
        self.client: Client = create_client(url, service_role_key)
        self.max_retries = max_retries
        self._sleeper = sleeper

    def _execute(self, query: Any) -> Any:
        """Run a PostgREST query, retrying transient connection failures.

        GitHub pagination can leave the Supabase HTTP/2 connection idle long
        enough for the remote side to close it. The next write then fails with
        an SSL EOF unless the request is retried on a fresh connection.
        """
        attempt = 0
        last_error: Exception | None = None
        while attempt <= self.max_retries:
            attempt += 1
            try:
                return query.execute()
            except RETRYABLE_DB_ERRORS as exc:
                last_error = exc
                if attempt > self.max_retries:
                    break
                delay = float(min(2 ** attempt, 16))
                logger.warning(
                    "Supabase network error on attempt %s/%s: %s; retrying in %.1fs",
                    attempt,
                    self.max_retries,
                    exc.__class__.__name__,
                    delay,
                )
                self._sleeper(delay)
        raise last_error  # type: ignore[misc]

    def list_active_students(self) -> list[dict[str, Any]]:
        response = self._execute(
            self.client.table("students")
            .select("*")
            .eq("is_active", True)
            .order("github_username")
        )
        return list(response.data or [])

    def list_failed_active_students(self) -> list[dict[str, Any]]:
        states = self._execute(
            self.client.table("student_sync_states")
            .select("student_id")
            .eq("status", "failed")
        )
        failed_ids = [row["student_id"] for row in (states.data or []) if row.get("student_id")]
        if not failed_ids:
            return []
        response = self._execute(
            self.client.table("students")
            .select("*")
            .eq("is_active", True)
            .in_("id", failed_ids)
            .order("github_username")
        )
        return list(response.data or [])

    def get_student_by_username(self, username: str) -> dict[str, Any] | None:
        response = self._execute(
            self.client.table("students")
            .select("*")
            .ilike("github_username", username)
            .limit(1)
        )
        rows = response.data or []
        return rows[0] if rows else None

    def list_students_for_reviewer_lookup(self) -> list[dict[str, Any]]:
        response = self._execute(
            self.client.table("students").select("id, github_username, github_user_id")
        )
        return list(response.data or [])

    def update_student_profile(self, student_id: str, profile: dict[str, Any]) -> None:
        # full_name is administrator-entered and must survive GitHub profile sync.
        payload = {
            "github_username": profile["github_username"],
            "github_user_id": profile["github_user_id"],
            "github_name": profile.get("github_name"),
            "avatar_url": profile.get("avatar_url"),
            "profile_url": profile.get("profile_url"),
        }
        self._execute(self.client.table("students").update(payload).eq("id", student_id))

    def get_sync_state(self, student_id: str) -> dict[str, Any] | None:
        response = self._execute(
            self.client.table("student_sync_states")
            .select("*")
            .eq("student_id", student_id)
            .limit(1)
        )
        rows = response.data or []
        return rows[0] if rows else None

    def upsert_sync_state(self, student_id: str, values: dict[str, Any]) -> None:
        payload = {"student_id": student_id, **values}
        self._execute(
            self.client.table("student_sync_states").upsert(
                payload,
                on_conflict="student_id",
            )
        )

    def expire_stale_sync_runs(self, stale_hours: int = STALE_RUNNING_HOURS) -> None:
        cutoff = datetime.now(timezone.utc) - timedelta(hours=stale_hours)
        self._execute(
            self.client.table("sync_runs")
            .update(
                {
                    "status": "failed",
                    "completed_at": datetime.now(timezone.utc).isoformat(),
                    "error_summary": {
                        "errors": {
                            "_run": "Marked failed because the run stayed in running past the stale timeout"
                        }
                    },
                }
            )
            .eq("status", "running")
            .lt("started_at", cutoff.isoformat())
        )

    def get_running_sync_run(self) -> dict[str, Any] | None:
        response = self._execute(
            self.client.table("sync_runs")
            .select("id, started_at, status")
            .eq("status", "running")
            .limit(1)
        )
        rows = response.data or []
        return rows[0] if rows else None

    def create_sync_run(self, total_students: int) -> str:
        self.expire_stale_sync_runs()
        running = self.get_running_sync_run()
        if running:
            raise SyncAlreadyRunningError(
                f"Synchronization run {running['id']} is already running"
            )
        try:
            response = self._execute(
                self.client.table("sync_runs").insert(
                    {
                        "status": "running",
                        "total_students": total_students,
                        "successful_students": 0,
                        "failed_students": 0,
                    }
                )
            )
        except Exception as exc:
            if _is_unique_violation(exc):
                raise SyncAlreadyRunningError(
                    "Another synchronization run is already running"
                ) from exc
            raise
        rows = response.data or []
        if not rows:
            raise RuntimeError("Failed to create sync_runs row")
        return str(rows[0]["id"])

    def finish_sync_run(
        self,
        run_id: str,
        *,
        status: str,
        successful_students: int,
        failed_students: int,
        error_summary: dict[str, Any] | None,
        completed_at: datetime,
    ) -> None:
        self._execute(
            self.client.table("sync_runs")
            .update(
                {
                    "status": status,
                    "successful_students": successful_students,
                    "failed_students": failed_students,
                    "error_summary": error_summary,
                    "completed_at": completed_at.isoformat(),
                }
            )
            .eq("id", run_id)
        )

    def upsert_repository(self, repository: dict[str, Any]) -> str:
        payload = {
            "github_repo_id": repository["github_repo_id"],
            "owner": repository["owner"],
            "name": repository["name"],
            "full_name": repository["full_name"],
            "html_url": repository["html_url"],
            "description": repository.get("description"),
        }
        existing = self._find_repository_for_upsert(payload)
        if existing:
            return self._update_repository_row(str(existing["id"]), payload)

        try:
            response = self._execute(self.client.table("repositories").insert(payload))
        except Exception as exc:
            if not _is_unique_violation(exc):
                raise
            existing = self._find_repository_for_upsert(payload)
            if not existing:
                raise
            return self._update_repository_row(str(existing["id"]), payload)

        rows = response.data or []
        if rows:
            return str(rows[0]["id"])
        existing = self._find_repository_for_upsert(payload)
        if not existing:
            raise RuntimeError(f"Failed to upsert repository {repository['full_name']}")
        return str(existing["id"])

    def _find_repository_for_upsert(self, payload: dict[str, Any]) -> dict[str, Any] | None:
        by_id = self._find_repository(github_repo_id=payload["github_repo_id"])
        if by_id:
            return by_id
        by_full_name = self._find_repository(full_name=payload["full_name"])
        if by_full_name:
            return by_full_name
        return self._find_repository(owner=payload["owner"], name=payload["name"])

    def _find_repository(self, **filters: Any) -> dict[str, Any] | None:
        query = self.client.table("repositories").select(
            "id, github_repo_id, owner, name, full_name"
        )
        for column, value in filters.items():
            query = query.eq(column, value)
        response = self._execute(query.limit(1))
        rows = response.data or []
        return rows[0] if rows else None

    def _update_repository_row(self, row_id: str, payload: dict[str, Any]) -> str:
        stored = self._find_repository(id=row_id)
        if stored and stored.get("github_repo_id") != payload["github_repo_id"]:
            logger.info(
                "Updating repository %s from GitHub ID %s to %s",
                payload["full_name"],
                stored.get("github_repo_id"),
                payload["github_repo_id"],
            )
        self._execute(self.client.table("repositories").update(payload).eq("id", row_id))
        return row_id

    def get_pull_request_by_github_id(self, github_pr_id: int) -> dict[str, Any] | None:
        response = self._execute(
            self.client.table("pull_requests")
            .select("*")
            .eq("github_pr_id", github_pr_id)
            .limit(1)
        )
        rows = response.data or []
        return rows[0] if rows else None

    def upsert_pull_request(self, pull_request: dict[str, Any]) -> str:
        existing = self.get_pull_request_by_github_id(pull_request["github_pr_id"])
        student_id = pull_request.get("student_id")
        if existing and existing.get("student_id") and not student_id:
            student_id = existing["student_id"]

        payload = {
            "github_pr_id": pull_request["github_pr_id"],
            "github_node_id": pull_request.get("github_node_id"),
            "student_id": student_id,
            "repository_id": pull_request["repository_id"],
            "number": pull_request["number"],
            "title": pull_request["title"],
            "state": pull_request["state"],
            "is_merged": pull_request["is_merged"],
            "is_draft": pull_request["is_draft"],
            "created_at_github": _iso(pull_request["created_at_github"]),
            "updated_at_github": _iso(pull_request["updated_at_github"]),
            "closed_at": _iso(pull_request.get("closed_at")),
            "merged_at": _iso(pull_request.get("merged_at")),
            "additions": pull_request["additions"],
            "deletions": pull_request["deletions"],
            "changed_files": pull_request["changed_files"],
            "html_url": pull_request["html_url"],
        }
        response = self._execute(
            self.client.table("pull_requests").upsert(payload, on_conflict="github_pr_id")
        )
        rows = response.data or []
        if rows:
            return str(rows[0]["id"])
        stored = self.get_pull_request_by_github_id(pull_request["github_pr_id"])
        if not stored:
            raise RuntimeError(f"Failed to upsert pull request {pull_request['github_pr_id']}")
        return str(stored["id"])

    def upsert_issue(self, issue: dict[str, Any]) -> str:
        payload = {
            "github_issue_id": issue["github_issue_id"],
            "student_id": issue["student_id"],
            "repository_id": issue["repository_id"],
            "number": issue["number"],
            "title": issue["title"],
            "state": issue["state"],
            "comments_count": issue["comments_count"],
            "created_at_github": _iso(issue["created_at_github"]),
            "closed_at": _iso(issue.get("closed_at")),
            "html_url": issue["html_url"],
        }
        response = self._execute(
            self.client.table("issues").upsert(
                payload,
                on_conflict="github_issue_id",
            )
        )
        rows = response.data or []
        if rows:
            return str(rows[0]["id"])
        lookup = self._execute(
            self.client.table("issues")
            .select("id")
            .eq("github_issue_id", issue["github_issue_id"])
            .limit(1)
        )
        found = lookup.data or []
        if not found:
            raise RuntimeError(f"Failed to upsert issue {issue['github_issue_id']}")
        return str(found[0]["id"])

    def upsert_commit(self, commit: dict[str, Any]) -> str:
        payload = {
            "github_sha": commit["github_sha"],
            "student_id": commit["student_id"],
            "repository_id": commit["repository_id"],
            "message": commit["message"],
            "authored_at": _iso(commit["authored_at"]),
            "html_url": commit["html_url"],
        }
        response = self._execute(
            self.client.table("commits").upsert(
                payload,
                on_conflict="repository_id,github_sha",
            )
        )
        rows = response.data or []
        if rows:
            return str(rows[0]["id"])
        lookup = self._execute(
            self.client.table("commits")
            .select("id")
            .eq("repository_id", commit["repository_id"])
            .eq("github_sha", commit["github_sha"])
            .limit(1)
        )
        found = lookup.data or []
        if not found:
            raise RuntimeError(f"Failed to upsert commit {commit['github_sha']}")
        return str(found[0]["id"])

    def upsert_review(self, review: dict[str, Any]) -> str:
        payload = {
            "github_review_id": review["github_review_id"],
            "pull_request_id": review["pull_request_id"],
            "reviewer_student_id": review.get("reviewer_student_id"),
            "state": review["state"],
            "submitted_at": _iso(review.get("submitted_at")),
            "html_url": review.get("html_url"),
        }
        response = self._execute(
            self.client.table("reviews").upsert(
                payload,
                on_conflict="github_review_id",
            )
        )
        rows = response.data or []
        if rows:
            return str(rows[0]["id"])
        lookup = self._execute(
            self.client.table("reviews")
            .select("id")
            .eq("github_review_id", review["github_review_id"])
            .limit(1)
        )
        found = lookup.data or []
        if not found:
            raise RuntimeError(f"Failed to upsert review {review['github_review_id']}")
        return str(found[0]["id"])

    def list_student_pull_requests(self, student_id: str) -> list[dict[str, Any]]:
        response = self._execute(
            self.client.table("pull_requests").select("*").eq("student_id", student_id)
        )
        return list(response.data or [])

    def list_student_issues(self, student_id: str) -> list[dict[str, Any]]:
        response = self._execute(
            self.client.table("issues").select("*").eq("student_id", student_id)
        )
        return list(response.data or [])

    def list_student_commits(self, student_id: str) -> list[dict[str, Any]]:
        response = self._execute(
            self.client.table("commits").select("*").eq("student_id", student_id)
        )
        return list(response.data or [])

    def list_reviews_for_pull_requests(self, pull_request_ids: list[str]) -> list[dict[str, Any]]:
        if not pull_request_ids:
            return []
        response = self._execute(
            self.client.table("reviews").select("*").in_("pull_request_id", pull_request_ids)
        )
        return list(response.data or [])

    def list_reviews_given_by_student(self, student_id: str) -> list[dict[str, Any]]:
        response = self._execute(
            self.client.table("reviews").select("*").eq("reviewer_student_id", student_id)
        )
        return list(response.data or [])

    def upsert_daily_snapshot(self, snapshot: dict[str, Any]) -> None:
        payload = dict(snapshot)
        if isinstance(payload.get("date"), date):
            payload["date"] = payload["date"].isoformat()
        self._execute(
            self.client.table("daily_snapshots").upsert(
                payload,
                on_conflict="student_id,date",
            )
        )


def _iso(value: datetime | str | None) -> str | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    return value


def _is_unique_violation(exc: Exception) -> bool:
    code = getattr(exc, "code", None)
    if code in {"23505", 23505}:
        return True
    message = str(exc).lower()
    return "duplicate" in message or "unique" in message or "23505" in message
