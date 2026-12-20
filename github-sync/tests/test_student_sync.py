from datetime import date, datetime, timezone

import pytest

from github.client import GitHubNotFoundError
from services.snapshots import build_daily_snapshots
from services.student_sync import StudentSyncService
from tests.fakes import FakeDatabase


class FakeContributionSync:
    def __init__(self, failures: set[str] | None = None) -> None:
        self.failures = failures or set()
        self.synced: list[str] = []

    def validate_and_update_profile(self, student):
        username = student["github_username"]
        if username in self.failures:
            raise GitHubNotFoundError(f"missing {username}")
        return {
            "github_user_id": 1,
            "github_username": username,
            "github_name": username,
            "avatar_url": None,
            "profile_url": f"https://github.com/{username}",
            "node_id": "NODE",
        }

    def sync_contributions(self, **kwargs):
        username = kwargs["profile"]["github_username"]
        self.synced.append(username)
        return {"pull_requests": 1, "issues": 0, "commits": 0, "reviews": 0}


def _student(student_id: str, username: str) -> dict:
    return {
        "id": student_id,
        "github_username": username,
        "github_user_id": None,
        "is_active": True,
    }


def test_missing_github_account_marks_student_failed() -> None:
    database = FakeDatabase([_student("s1", "ghost")])
    service = StudentSyncService(
        database,  # type: ignore[arg-type]
        FakeContributionSync(failures={"ghost"}),  # type: ignore[arg-type]
        default_start_date=date(2026, 1, 1),
        overlap_days=2,
    )

    with pytest.raises(GitHubNotFoundError):
        service.sync_student(database.students["s1"], mode="backfill", start_date=date(2026, 1, 1))

    assert database.sync_states["s1"]["status"] == "failed"
    assert database.sync_states["s1"]["retry_count"] == 1


def test_one_student_failure_does_not_stop_others() -> None:
    database = FakeDatabase([_student("s1", "ghost"), _student("s2", "octocat")])
    contribution_sync = FakeContributionSync(failures={"ghost"})
    service = StudentSyncService(
        database,  # type: ignore[arg-type]
        contribution_sync,  # type: ignore[arg-type]
        default_start_date=date(2026, 1, 1),
        overlap_days=2,
    )

    result = service.sync_students(
        list(database.students.values()),
        mode="backfill",
        start_date=date(2026, 1, 1),
    )

    assert result["status"] == "partial_failure"
    assert result["successful_students"] == 1
    assert result["failed_students"] == 1
    assert contribution_sync.synced == ["octocat"]
    assert database.sync_states["s1"]["status"] == "failed"
    assert database.sync_states["s2"]["status"] == "success"
    run = next(iter(database.sync_runs.values()))
    assert run["status"] == "partial_failure"


def test_successful_sync_updates_status() -> None:
    database = FakeDatabase([_student("s1", "octocat")])
    service = StudentSyncService(
        database,  # type: ignore[arg-type]
        FakeContributionSync(),  # type: ignore[arg-type]
        default_start_date=date(2026, 1, 1),
        overlap_days=2,
    )
    service.sync_student(database.students["s1"], mode="backfill", start_date=date(2026, 1, 1))
    assert database.sync_states["s1"]["status"] == "success"
    assert database.sync_states["s1"]["last_successful_sync_at"] is not None


def test_idempotent_upserts_do_not_duplicate_records() -> None:
    database = FakeDatabase()
    repository = {
        "github_repo_id": 55,
        "owner": "acme",
        "name": "demo",
        "full_name": "acme/demo",
        "html_url": "https://github.com/acme/demo",
        "description": None,
        "is_private": False,
    }
    repo_id = database.upsert_repository(repository)
    database.upsert_repository(repository)
    pull_request = {
        "github_pr_id": 101,
        "student_id": "s1",
        "repository_id": repo_id,
        "number": 1,
        "title": "One",
        "state": "open",
        "is_merged": False,
        "is_draft": False,
        "created_at_github": datetime(2026, 1, 2, tzinfo=timezone.utc),
        "updated_at_github": datetime(2026, 1, 2, tzinfo=timezone.utc),
        "closed_at": None,
        "merged_at": None,
        "additions": 1,
        "deletions": 0,
        "changed_files": 1,
        "html_url": "https://github.com/acme/demo/pull/1",
    }
    database.upsert_pull_request(pull_request)
    pull_request["title"] = "One updated"
    database.upsert_pull_request(pull_request)

    assert len(database.repositories) == 1
    assert len(database.pull_requests) == 1
    assert database.pull_requests[101]["title"] == "One updated"


def test_snapshot_calculations_distinguish_merged_and_closed() -> None:
    snapshots = build_daily_snapshots(
        student_id="s1",
        start=date(2026, 1, 2),
        end=date(2026, 1, 3),
        pull_requests=[
            {
                "id": "pr1",
                "student_id": "s1",
                "created_at_github": "2026-01-02T10:00:00Z",
                "closed_at": "2026-01-03T10:00:00Z",
                "merged_at": "2026-01-03T10:00:00Z",
                "is_merged": True,
                "state": "closed",
            },
            {
                "id": "pr2",
                "student_id": "s1",
                "created_at_github": "2026-01-02T11:00:00Z",
                "closed_at": "2026-01-03T12:00:00Z",
                "merged_at": None,
                "is_merged": False,
                "state": "closed",
            },
        ],
        issues=[
            {
                "created_at_github": "2026-01-02T09:00:00Z",
                "closed_at": "2026-01-03T09:00:00Z",
                "state": "closed",
            }
        ],
        commits=[{"authored_at": "2026-01-02T08:00:00Z"}],
        reviews_given=[{"submitted_at": "2026-01-03T08:00:00Z"}],
        reviews_received=[{"submitted_at": "2026-01-03T07:00:00Z"}],
    )
    by_date = {item["date"]: item for item in snapshots}
    assert by_date[date(2026, 1, 2)]["prs_created"] == 2
    assert by_date[date(2026, 1, 2)]["commits"] == 1
    assert by_date[date(2026, 1, 3)]["prs_merged"] == 1
    assert by_date[date(2026, 1, 3)]["prs_closed"] == 1
    assert by_date[date(2026, 1, 3)]["issues_closed"] == 1
    assert by_date[date(2026, 1, 3)]["reviews_given"] == 1
    assert by_date[date(2026, 1, 3)]["reviews_received"] == 1
    assert by_date[date(2026, 1, 3)]["total_activity"] == 5
