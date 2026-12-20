from datetime import date, datetime, timezone
from pathlib import Path

import pytest

from config import load_settings
from run_workflow_sync import build_cli_args, require_workflow_secrets
from services.database import SyncAlreadyRunningError
from services.student_sync import StudentSyncService
from services.usernames import validate_github_username
from sync_students import exit_code_for_status, parse_args
from tests.fakes import FakeDatabase
from tests.test_student_sync import FakeContributionSync, _student

WORKFLOW_PATH = Path(__file__).resolve().parents[2] / ".github" / "workflows" / "daily-sync.yml"


def test_workflow_yaml_contains_required_schedule_and_dispatch() -> None:
    text = WORKFLOW_PATH.read_text()
    assert "cron: \"30 20 * * *\"" in text
    assert "workflow_dispatch:" in text
    assert "python-version: \"3.12\"" in text
    assert "actions/checkout@v7" in text
    assert "actions/setup-python@v7" in text
    assert "actions/checkout@v4" not in text
    assert "actions/setup-python@v5" not in text
    assert "github-sync/requirements.txt" in text
    assert "group: github-contribution-sync" in text
    assert "cancel-in-progress: false" in text
    assert "permissions:" in text
    assert "contents: read" in text
    assert "secrets.GH_SYNC_TOKEN" in text
    assert "secrets.SUPABASE_URL" in text
    assert "secrets.SUPABASE_SERVICE_ROLE_KEY" in text
    assert "secrets.GITHUB_TOKEN" not in text
    assert "python run_workflow_sync.py" in text
    assert "inputs.username" in text
    assert "run: python sync_students.py --username ${{" not in text


def test_manual_dispatch_inputs_are_declared() -> None:
    text = WORKFLOW_PATH.read_text()
    assert "mode:" in text
    assert "start_date:" in text
    assert "username:" in text
    assert "failed_only:" in text
    assert "- incremental" in text
    assert "- backfill" in text


def test_environment_variable_loading_requires_secrets(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GITHUB_TOKEN", "token-value")
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-role-value")
    monkeypatch.setenv("SYNC_OVERLAP_DAYS", "")
    settings = load_settings(require_secrets=True)
    assert settings.github_token == "token-value"
    assert settings.overlap_days == 2


def test_workflow_secret_check_does_not_require_printing_values(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("GITHUB_TOKEN", raising=False)
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-role-value")
    with pytest.raises(ValueError, match="GITHUB_TOKEN"):
        require_workflow_secrets()


def test_username_validation_rejects_shell_metacharacters() -> None:
    with pytest.raises(ValueError):
        validate_github_username("octocat; rm -rf /")
    assert validate_github_username("  octocat  ") == "octocat"


def test_cli_accepts_failed_only_retry() -> None:
    args = parse_args(["--failed-only", "--mode", "incremental"])
    assert args.failed_only is True
    assert args.mode == "incremental"


def test_workflow_runner_builds_targeted_and_retry_commands() -> None:
    assert build_cli_args(mode="incremental") == ["--all", "--mode", "incremental"]
    assert build_cli_args(mode="backfill", start_date="2026-01-01") == [
        "--all",
        "--mode",
        "backfill",
        "--start-date",
        "2026-01-01",
    ]
    assert build_cli_args(username="octocat") == [
        "--username",
        "octocat",
        "--mode",
        "incremental",
    ]
    assert build_cli_args(failed_only="true") == ["--failed-only", "--mode", "incremental"]


def test_workflow_runner_rejects_invalid_username() -> None:
    with pytest.raises(ValueError):
        build_cli_args(username="$(whoami)")


def test_incremental_window_uses_last_success_minus_overlap() -> None:
    database = FakeDatabase([_student("s1", "octocat")])
    database.sync_states["s1"] = {
        "student_id": "s1",
        "last_successful_sync_at": "2026-12-18T02:00:00+00:00",
        "status": "success",
        "retry_count": 0,
    }
    service = StudentSyncService(
        database,  # type: ignore[arg-type]
        FakeContributionSync(),  # type: ignore[arg-type]
        default_start_date=date(2026, 1, 1),
        overlap_days=2,
    )
    start = service._window_start(
        "s1",
        mode="incremental",
        start_date=None,
        now=datetime(2026, 12, 20, tzinfo=timezone.utc),
    )
    assert start == datetime(2026, 12, 16, 2, 0, tzinfo=timezone.utc)


def test_backfill_requires_start_date() -> None:
    database = FakeDatabase([_student("s1", "octocat")])
    service = StudentSyncService(
        database,  # type: ignore[arg-type]
        FakeContributionSync(),  # type: ignore[arg-type]
        default_start_date=None,
        overlap_days=2,
    )
    with pytest.raises(ValueError, match="Backfill requires"):
        service._window_start(
            "s1",
            mode="backfill",
            start_date=None,
            now=datetime(2026, 12, 20, tzinfo=timezone.utc),
        )


def test_all_students_failed_records_failed_status() -> None:
    database = FakeDatabase([_student("s1", "ghost")])
    service = StudentSyncService(
        database,  # type: ignore[arg-type]
        FakeContributionSync(failures={"ghost"}),  # type: ignore[arg-type]
        default_start_date=date(2026, 1, 1),
        overlap_days=2,
    )
    result = service.sync_students(
        list(database.students.values()),
        mode="backfill",
        start_date=date(2026, 1, 1),
    )
    assert result["status"] == "failed"
    assert result["successful_students"] == 0
    assert exit_code_for_status(result["status"], result["failed_students"]) == 1


def test_partial_failure_is_not_reported_as_success() -> None:
    assert exit_code_for_status("partial_failure", 1) == 2
    assert exit_code_for_status("success", 0) == 0


def test_snapshot_upsert_is_idempotent() -> None:
    database = FakeDatabase()
    snapshot = {
        "student_id": "s1",
        "date": date(2026, 12, 20),
        "prs_created": 1,
        "total_activity": 1,
    }
    database.upsert_daily_snapshot(snapshot)
    snapshot["prs_created"] = 2
    snapshot["total_activity"] = 2
    database.upsert_daily_snapshot(snapshot)
    assert len(database.snapshots) == 1
    assert database.snapshots[("s1", "2026-12-20")]["prs_created"] == 2


def test_concurrent_run_is_rejected() -> None:
    database = FakeDatabase([_student("s1", "octocat")])
    database.create_sync_run(1)
    service = StudentSyncService(
        database,  # type: ignore[arg-type]
        FakeContributionSync(),  # type: ignore[arg-type]
        default_start_date=date(2026, 1, 1),
        overlap_days=2,
    )
    with pytest.raises(SyncAlreadyRunningError):
        service.sync_students(
            list(database.students.values()),
            mode="backfill",
            start_date=date(2026, 1, 1),
        )


def test_failed_student_retry_selects_only_failed_active_students() -> None:
    database = FakeDatabase(
        [
            _student("s1", "ghost"),
            _student("s2", "octocat"),
            {**_student("s3", "inactive-user"), "is_active": False},
        ]
    )
    database.sync_states["s1"] = {"status": "failed", "retry_count": 1}
    database.sync_states["s2"] = {"status": "success", "retry_count": 0}
    database.sync_states["s3"] = {"status": "failed", "retry_count": 2}
    failed = database.list_failed_active_students()
    assert [student["github_username"] for student in failed] == ["ghost"]
