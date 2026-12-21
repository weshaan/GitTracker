from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from services.database import SyncAlreadyRunningError


class FakeDatabase:
    def __init__(self, students: list[dict[str, Any]] | None = None) -> None:
        self.students = {student["id"]: dict(student) for student in students or []}
        self.sync_states: dict[str, dict[str, Any]] = {}
        self.sync_runs: dict[str, dict[str, Any]] = {}
        self.repositories: dict[int, dict[str, Any]] = {}
        self.pull_requests: dict[int, dict[str, Any]] = {}
        self.issues: dict[int, dict[str, Any]] = {}
        self.commits: dict[tuple[str, str], dict[str, Any]] = {}
        self.reviews: dict[int, dict[str, Any]] = {}
        self.snapshots: dict[tuple[str, str], dict[str, Any]] = {}
        self._ids = 0

    def _next_id(self) -> str:
        self._ids += 1
        return f"id-{self._ids}"

    def list_active_students(self) -> list[dict[str, Any]]:
        return [student for student in self.students.values() if student.get("is_active", True)]

    def list_failed_active_students(self) -> list[dict[str, Any]]:
        failed: list[dict[str, Any]] = []
        for student in self.list_active_students():
            state = self.sync_states.get(student["id"]) or {}
            if state.get("status") == "failed":
                failed.append(student)
        return failed

    def get_student_by_username(self, username: str) -> dict[str, Any] | None:
        for student in self.students.values():
            if student["github_username"].lower() == username.lower():
                return student
        return None

    def list_students_for_reviewer_lookup(self) -> list[dict[str, Any]]:
        return list(self.students.values())

    def update_student_profile(self, student_id: str, profile: dict[str, Any]) -> None:
        self.students[student_id].update(profile)

    def get_sync_state(self, student_id: str) -> dict[str, Any] | None:
        return self.sync_states.get(student_id)

    def upsert_sync_state(self, student_id: str, values: dict[str, Any]) -> None:
        current = self.sync_states.get(student_id, {"student_id": student_id})
        current.update(values)
        self.sync_states[student_id] = current

    def expire_stale_sync_runs(self, stale_hours: int = 6) -> None:
        return None

    def get_running_sync_run(self) -> dict[str, Any] | None:
        for run in self.sync_runs.values():
            if run.get("status") == "running":
                return run
        return None

    def create_sync_run(self, total_students: int) -> str:
        if self.get_running_sync_run():
            raise SyncAlreadyRunningError("Another synchronization run is already running")
        run_id = self._next_id()
        self.sync_runs[run_id] = {
            "id": run_id,
            "status": "running",
            "total_students": total_students,
            "started_at": datetime.now(timezone.utc).isoformat(),
        }
        return run_id

    def finish_sync_run(self, run_id: str, **values: Any) -> None:
        self.sync_runs[run_id].update(values)

    def upsert_repository(self, repository: dict[str, Any]) -> str:
        existing = self.repositories.get(repository["github_repo_id"])
        if existing is None:
            for row in self.repositories.values():
                if row.get("full_name") == repository["full_name"] or (
                    row.get("owner") == repository["owner"] and row.get("name") == repository["name"]
                ):
                    existing = row
                    break
        row_id = existing["id"] if existing else self._next_id()
        if existing and existing.get("github_repo_id") != repository["github_repo_id"]:
            self.repositories.pop(existing["github_repo_id"], None)
        self.repositories[repository["github_repo_id"]] = {**repository, "id": row_id}
        return row_id

    def get_pull_request_by_github_id(self, github_pr_id: int) -> dict[str, Any] | None:
        return self.pull_requests.get(github_pr_id)

    def upsert_pull_request(self, pull_request: dict[str, Any]) -> str:
        existing = self.pull_requests.get(pull_request["github_pr_id"])
        row_id = existing["id"] if existing else self._next_id()
        student_id = pull_request.get("student_id")
        if existing and existing.get("student_id") and not student_id:
            student_id = existing["student_id"]
        self.pull_requests[pull_request["github_pr_id"]] = {
            **pull_request,
            "id": row_id,
            "student_id": student_id,
        }
        return row_id

    def upsert_issue(self, issue: dict[str, Any]) -> str:
        existing = self.issues.get(issue["github_issue_id"])
        row_id = existing["id"] if existing else self._next_id()
        self.issues[issue["github_issue_id"]] = {**issue, "id": row_id}
        return row_id

    def upsert_commit(self, commit: dict[str, Any]) -> str:
        key = (commit["repository_id"], commit["github_sha"])
        existing = self.commits.get(key)
        row_id = existing["id"] if existing else self._next_id()
        self.commits[key] = {**commit, "id": row_id}
        return row_id

    def upsert_review(self, review: dict[str, Any]) -> str:
        existing = self.reviews.get(review["github_review_id"])
        row_id = existing["id"] if existing else self._next_id()
        self.reviews[review["github_review_id"]] = {**review, "id": row_id}
        return row_id

    def list_student_pull_requests(self, student_id: str) -> list[dict[str, Any]]:
        return [row for row in self.pull_requests.values() if row.get("student_id") == student_id]

    def list_student_issues(self, student_id: str) -> list[dict[str, Any]]:
        return [row for row in self.issues.values() if row.get("student_id") == student_id]

    def list_student_commits(self, student_id: str) -> list[dict[str, Any]]:
        return [row for row in self.commits.values() if row.get("student_id") == student_id]

    def list_reviews_for_pull_requests(self, pull_request_ids: list[str]) -> list[dict[str, Any]]:
        return [
            row for row in self.reviews.values() if row.get("pull_request_id") in pull_request_ids
        ]

    def list_reviews_given_by_student(self, student_id: str) -> list[dict[str, Any]]:
        return [
            row for row in self.reviews.values() if row.get("reviewer_student_id") == student_id
        ]

    def upsert_daily_snapshot(self, snapshot: dict[str, Any]) -> None:
        day = snapshot["date"]
        key = (snapshot["student_id"], day.isoformat() if hasattr(day, "isoformat") else str(day))
        self.snapshots[key] = snapshot
