from github.normalizers import (
    NormalizationError,
    is_pull_request_issue,
    normalize_commit,
    normalize_issue,
    normalize_profile,
    normalize_pull_request,
    normalize_review,
)
import pytest


def test_normalize_profile() -> None:
    profile = normalize_profile(
        {
            "id": 583231,
            "login": "octocat",
            "name": "The Octocat",
            "avatar_url": "https://avatars.githubusercontent.com/u/583231?v=4",
            "html_url": "https://github.com/octocat",
            "node_id": "MDQ6VXNlcjU4MzIzMQ==",
        }
    )
    assert profile["github_user_id"] == 583231
    assert profile["github_username"] == "octocat"
    assert profile["profile_url"] == "https://github.com/octocat"


def test_normalize_merged_pull_request_is_closed_and_merged() -> None:
    pull_request = normalize_pull_request(
        {
            "id": "PR_kwDOA",
            "databaseId": 101,
            "number": 7,
            "title": "Add sync engine",
            "state": "MERGED",
            "isDraft": False,
            "merged": True,
            "createdAt": "2026-01-02T10:00:00Z",
            "updatedAt": "2026-01-03T10:00:00Z",
            "closedAt": "2026-01-03T10:00:00Z",
            "mergedAt": "2026-01-03T10:00:00Z",
            "additions": 12,
            "deletions": 3,
            "changedFiles": 2,
            "url": "https://github.com/acme/demo/pull/7",
            "author": {"login": "octocat", "databaseId": 583231},
            "repository": {
                "databaseId": 55,
                "name": "demo",
                "nameWithOwner": "acme/demo",
                "url": "https://github.com/acme/demo",
                "description": "Demo",
                "isPrivate": False,
                "owner": {"login": "acme"},
            },
        }
    )
    assert pull_request["state"] == "closed"
    assert pull_request["is_merged"] is True
    assert pull_request["github_node_id"] == "PR_kwDOA"


def test_closed_unmerged_pull_request_is_not_merged() -> None:
    pull_request = normalize_pull_request(
        {
            "databaseId": 102,
            "number": 8,
            "title": "Abandoned change",
            "state": "CLOSED",
            "merged": False,
            "createdAt": "2026-01-02T10:00:00Z",
            "updatedAt": "2026-01-04T10:00:00Z",
            "closedAt": "2026-01-04T10:00:00Z",
            "url": "https://github.com/acme/demo/pull/8",
            "repository": {
                "databaseId": 55,
                "name": "demo",
                "nameWithOwner": "acme/demo",
                "url": "https://github.com/acme/demo",
                "owner": {"login": "acme"},
            },
        }
    )
    assert pull_request["state"] == "closed"
    assert pull_request["is_merged"] is False


def test_normalize_issue_and_exclude_pull_requests() -> None:
    issue = normalize_issue(
        {
            "databaseId": 201,
            "number": 4,
            "title": "Bug report",
            "state": "OPEN",
            "createdAt": "2026-02-01T00:00:00Z",
            "url": "https://github.com/acme/demo/issues/4",
            "comments": {"totalCount": 2},
            "repository": {
                "databaseId": 55,
                "name": "demo",
                "nameWithOwner": "acme/demo",
                "url": "https://github.com/acme/demo",
                "owner": {"login": "acme"},
            },
        }
    )
    assert issue["comments_count"] == 2
    assert issue["state"] == "open"

    rest_issue_that_is_pr = {
        "id": 202,
        "number": 9,
        "title": "Looks like an issue",
        "state": "open",
        "html_url": "https://github.com/acme/demo/pull/9",
        "pull_request": {"url": "https://api.github.com/repos/acme/demo/pulls/9"},
        "repository": {
            "id": 55,
            "name": "demo",
            "full_name": "acme/demo",
            "html_url": "https://github.com/acme/demo",
            "owner": "acme",
        },
    }
    assert is_pull_request_issue(rest_issue_that_is_pr) is True
    with pytest.raises(NormalizationError):
        normalize_issue(rest_issue_that_is_pr)


def test_normalize_commit_and_review() -> None:
    repository = {
        "github_repo_id": 55,
        "owner": "acme",
        "name": "demo",
        "full_name": "acme/demo",
        "html_url": "https://github.com/acme/demo",
        "description": None,
        "is_private": False,
    }
    commit = normalize_commit(
        {
            "oid": "abc123",
            "message": "Fix typo",
            "authoredDate": "2026-03-01T12:00:00Z",
            "url": "https://github.com/acme/demo/commit/abc123",
        },
        repository,
    )
    assert commit["github_sha"] == "abc123"

    review = normalize_review(
        {
            "databaseId": 301,
            "state": "APPROVED",
            "submittedAt": "2026-03-02T12:00:00Z",
            "url": "https://github.com/acme/demo/pull/7#pullrequestreview-301",
            "author": {"login": "mentor", "databaseId": 99},
        }
    )
    assert review["reviewer_login"] == "mentor"
    assert review["state"] == "APPROVED"

    with pytest.raises(NormalizationError):
        normalize_review({"databaseId": 302, "state": "PENDING"})
