"""Daily snapshot calculation from stored contribution records."""

from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any


def snapshot_date(value: datetime | str | None) -> date | None:
    """Return the UTC calendar date for a stored timestamp."""
    if value is None:
        return None
    if isinstance(value, str):
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    else:
        parsed = value
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).date()


def daterange(start: date, end: date) -> list[date]:
    if end < start:
        return []
    days: list[date] = []
    current = start
    while current <= end:
        days.append(current)
        current += timedelta(days=1)
    return days


def build_daily_snapshots(
    *,
    student_id: str,
    start: date,
    end: date,
    pull_requests: list[dict[str, Any]],
    issues: list[dict[str, Any]],
    commits: list[dict[str, Any]],
    reviews_given: list[dict[str, Any]],
    reviews_received: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    counters: dict[date, dict[str, int]] = {
        day: {
            "prs_created": 0,
            "prs_merged": 0,
            "prs_closed": 0,
            "issues_created": 0,
            "issues_closed": 0,
            "commits": 0,
            "reviews_given": 0,
            "reviews_received": 0,
        }
        for day in daterange(start, end)
    }

    authored_prs = [row for row in pull_requests if row.get("student_id") == student_id]

    for pull_request in authored_prs:
        created = snapshot_date(pull_request.get("created_at_github"))
        if created in counters:
            counters[created]["prs_created"] += 1

        merged = snapshot_date(pull_request.get("merged_at"))
        if pull_request.get("is_merged") and merged in counters:
            counters[merged]["prs_merged"] += 1

        closed = snapshot_date(pull_request.get("closed_at"))
        if (
            pull_request.get("state") == "closed"
            and not pull_request.get("is_merged")
            and closed in counters
        ):
            counters[closed]["prs_closed"] += 1

    for issue in issues:
        created = snapshot_date(issue.get("created_at_github"))
        if created in counters:
            counters[created]["issues_created"] += 1
        closed = snapshot_date(issue.get("closed_at"))
        if issue.get("state") == "closed" and closed in counters:
            counters[closed]["issues_closed"] += 1

    for commit in commits:
        authored = snapshot_date(commit.get("authored_at"))
        if authored in counters:
            counters[authored]["commits"] += 1

    for review in reviews_given:
        submitted = snapshot_date(review.get("submitted_at"))
        if submitted in counters:
            counters[submitted]["reviews_given"] += 1

    for review in reviews_received:
        submitted = snapshot_date(review.get("submitted_at"))
        if submitted in counters:
            counters[submitted]["reviews_received"] += 1

    snapshots: list[dict[str, Any]] = []
    for day, values in counters.items():
        total = sum(values.values())
        snapshots.append(
            {
                "student_id": student_id,
                "date": day,
                **values,
                "total_activity": total,
            }
        )
    return snapshots


def reviews_received_on_student_prs(
    student_id: str,
    pull_requests: list[dict[str, Any]],
    reviews: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    authored_ids = {
        row["id"] for row in pull_requests if row.get("student_id") == student_id
    }
    received: list[dict[str, Any]] = []
    for review in reviews:
        if review.get("pull_request_id") not in authored_ids:
            continue
        if review.get("reviewer_student_id") == student_id:
            continue
        received.append(review)
    return received
