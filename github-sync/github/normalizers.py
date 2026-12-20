"""Normalize GitHub API payloads into database-ready records."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any


class NormalizationError(ValueError):
    """Raised when a GitHub payload cannot be normalized."""


def parse_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    normalized = value.replace("Z", "+00:00")
    parsed = datetime.fromisoformat(normalized)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def require_datetime(value: str | None, field_name: str) -> datetime:
    parsed = parse_datetime(value)
    if parsed is None:
        raise NormalizationError(f"Missing timestamp: {field_name}")
    return parsed


def normalize_profile(payload: dict[str, Any]) -> dict[str, Any]:
    user_id = payload.get("id")
    login = (payload.get("login") or "").strip()
    if not isinstance(user_id, int) or user_id <= 0:
        raise NormalizationError("GitHub profile is missing a numeric user ID")
    if not login:
        raise NormalizationError("GitHub profile is missing a login")

    return {
        "github_user_id": user_id,
        "github_username": login,
        "github_name": payload.get("name"),
        "avatar_url": payload.get("avatar_url"),
        "profile_url": payload.get("html_url"),
        "node_id": payload.get("node_id"),
    }


def normalize_repository(payload: dict[str, Any]) -> dict[str, Any]:
    repo_id = payload.get("databaseId", payload.get("id"))
    owner = payload.get("owner")
    if isinstance(owner, dict):
        owner_login = owner.get("login")
    else:
        owner_login = owner

    name = payload.get("name")
    full_name = payload.get("nameWithOwner") or payload.get("full_name")
    html_url = payload.get("url") or payload.get("html_url")

    if not isinstance(repo_id, int) or repo_id <= 0:
        raise NormalizationError("Repository is missing a numeric GitHub ID")
    if not owner_login or not name or not full_name or not html_url:
        raise NormalizationError("Repository payload is incomplete")

    return {
        "github_repo_id": repo_id,
        "owner": owner_login,
        "name": name,
        "full_name": full_name,
        "html_url": html_url,
        "description": payload.get("description"),
        "is_private": bool(payload.get("isPrivate", payload.get("private", False))),
    }


def _pr_state(payload: dict[str, Any]) -> tuple[str, bool]:
    raw_state = str(payload.get("state") or "").upper()
    merged = bool(payload.get("merged") or payload.get("mergedAt") or payload.get("merged_at"))
    if raw_state == "MERGED" or merged:
        return "closed", True
    if raw_state in {"CLOSED", "CLOSE"}:
        return "closed", False
    if raw_state in {"OPEN", ""}:
        return "open", False
    raise NormalizationError(f"Unsupported pull request state: {raw_state}")


def normalize_pull_request(payload: dict[str, Any]) -> dict[str, Any]:
    pr_id = payload.get("databaseId", payload.get("id"))
    number = payload.get("number")
    title = (payload.get("title") or "").strip()
    html_url = payload.get("url") or payload.get("html_url")
    repository = payload.get("repository") or payload.get("base", {}).get("repo")
    if not isinstance(pr_id, int) or pr_id <= 0:
        raise NormalizationError("Pull request is missing a numeric GitHub ID")
    if not isinstance(number, int) or number <= 0:
        raise NormalizationError("Pull request is missing a number")
    if not title or not html_url:
        raise NormalizationError("Pull request is missing a title or URL")
    if not isinstance(repository, dict):
        raise NormalizationError("Pull request is missing repository data")

    state, is_merged = _pr_state(payload)
    merged_at = parse_datetime(payload.get("mergedAt") or payload.get("merged_at"))
    if is_merged and merged_at is None:
        raise NormalizationError("Merged pull request is missing merged_at")

    return {
        "github_pr_id": pr_id,
        "github_node_id": payload.get("id") if isinstance(payload.get("id"), str) else payload.get("node_id"),
        "number": number,
        "title": title,
        "state": state,
        "is_merged": is_merged,
        "is_draft": bool(payload.get("isDraft", payload.get("draft", False))),
        "created_at_github": require_datetime(
            payload.get("createdAt") or payload.get("created_at"),
            "created_at",
        ),
        "updated_at_github": require_datetime(
            payload.get("updatedAt") or payload.get("updated_at"),
            "updated_at",
        ),
        "closed_at": parse_datetime(payload.get("closedAt") or payload.get("closed_at")),
        "merged_at": merged_at,
        "additions": int(payload.get("additions") or 0),
        "deletions": int(payload.get("deletions") or 0),
        "changed_files": int(payload.get("changedFiles") or payload.get("changed_files") or 0),
        "html_url": html_url,
        "repository": normalize_repository(repository),
        "author_login": _nested_login(payload.get("author") or payload.get("user")),
        "author_github_user_id": _nested_database_id(payload.get("author") or payload.get("user")),
    }


def is_pull_request_issue(payload: dict[str, Any]) -> bool:
    if payload.get("pull_request") is not None:
        return True
    typename = payload.get("__typename")
    if typename == "PullRequest":
        return True
    html_url = str(payload.get("html_url") or payload.get("url") or "")
    return "/pull/" in html_url


def normalize_issue(payload: dict[str, Any]) -> dict[str, Any]:
    if is_pull_request_issue(payload):
        raise NormalizationError("Pull requests must not be normalized as issues")

    issue_id = payload.get("databaseId", payload.get("id"))
    number = payload.get("number")
    title = (payload.get("title") or "").strip()
    html_url = payload.get("url") or payload.get("html_url")
    repository = payload.get("repository")
    comments = payload.get("comments")
    if isinstance(comments, dict):
        comments_count = int(comments.get("totalCount") or 0)
    else:
        comments_count = int(payload.get("comments_count") or payload.get("comments") or 0)

    raw_state = str(payload.get("state") or "").upper()
    if raw_state in {"OPEN"}:
        state = "open"
    elif raw_state in {"CLOSED"}:
        state = "closed"
    else:
        raise NormalizationError(f"Unsupported issue state: {raw_state}")

    if not isinstance(issue_id, int) or issue_id <= 0:
        raise NormalizationError("Issue is missing a numeric GitHub ID")
    if not isinstance(number, int) or number <= 0:
        raise NormalizationError("Issue is missing a number")
    if not title or not html_url:
        raise NormalizationError("Issue is missing a title or URL")
    if not isinstance(repository, dict):
        raise NormalizationError("Issue is missing repository data")

    return {
        "github_issue_id": issue_id,
        "number": number,
        "title": title,
        "state": state,
        "comments_count": comments_count,
        "created_at_github": require_datetime(
            payload.get("createdAt") or payload.get("created_at"),
            "created_at",
        ),
        "closed_at": parse_datetime(payload.get("closedAt") or payload.get("closed_at")),
        "html_url": html_url,
        "repository": normalize_repository(repository),
    }


def normalize_commit(payload: dict[str, Any], repository: dict[str, Any]) -> dict[str, Any]:
    sha = (payload.get("oid") or payload.get("sha") or "").strip()
    commit_data = payload.get("commit") if isinstance(payload.get("commit"), dict) else payload
    message = (commit_data.get("message") or payload.get("message") or "").strip() or "(no message)"
    html_url = payload.get("url") or payload.get("html_url")
    author = commit_data.get("author") if isinstance(commit_data.get("author"), dict) else {}
    authored_at = (
        payload.get("authoredDate")
        or author.get("date")
        or payload.get("authored_at")
    )

    if not sha:
        raise NormalizationError("Commit is missing a SHA")
    if not html_url:
        html_url = f"{repository['html_url'].rstrip('/')}/commit/{sha}"

    return {
        "github_sha": sha,
        "message": message,
        "authored_at": require_datetime(authored_at, "authored_at"),
        "html_url": html_url,
        "repository": repository,
    }


def normalize_review(payload: dict[str, Any]) -> dict[str, Any]:
    review_id = payload.get("databaseId", payload.get("id"))
    raw_state = str(payload.get("state") or "").upper()
    allowed = {"APPROVED", "CHANGES_REQUESTED", "COMMENTED", "DISMISSED", "PENDING"}
    if raw_state not in allowed:
        raise NormalizationError(f"Unsupported review state: {raw_state}")
    if raw_state == "PENDING":
        raise NormalizationError("Pending reviews are not submitted reviews")
    if not isinstance(review_id, int) or review_id <= 0:
        raise NormalizationError("Review is missing a numeric GitHub ID")

    author = payload.get("author") or payload.get("user") or {}
    return {
        "github_review_id": review_id,
        "state": raw_state,
        "submitted_at": parse_datetime(
            payload.get("submittedAt") or payload.get("submitted_at")
        ),
        "html_url": payload.get("url") or payload.get("html_url"),
        "reviewer_login": _nested_login(author),
        "reviewer_github_user_id": _nested_database_id(author),
    }


def _nested_login(value: Any) -> str | None:
    if isinstance(value, dict):
        login = value.get("login")
        return str(login) if login else None
    return None


def _nested_database_id(value: Any) -> int | None:
    if isinstance(value, dict):
        database_id = value.get("databaseId", value.get("id"))
        if isinstance(database_id, int):
            return database_id
    return None
