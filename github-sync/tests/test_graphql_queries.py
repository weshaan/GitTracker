import re

from github import graphql
from github.normalizers import normalize_pull_request, normalize_review

QUERY_NAMES = (
    "USER_PROFILE_QUERY",
    "USER_PULL_REQUESTS_QUERY",
    "USER_ISSUES_QUERY",
    "CONTRIBUTIONS_QUERY",
    "PULL_REQUEST_REVIEWS_QUERY",
    "COMMIT_HISTORY_QUERY",
)

AUTHOR_BLOCK = re.compile(
    r"author\s*\{(?P<body>(?:[^{}]|\{[^{}]*\})*)\}",
    re.MULTILINE,
)
USER_FRAGMENT = re.compile(r"\.\.\.\s+on\s+User\s*\{[^{}]*\}", re.MULTILINE)


def _queries() -> list[tuple[str, str]]:
    return [(name, getattr(graphql, name)) for name in QUERY_NAMES]


def test_actor_database_id_is_requested_only_through_user_fragment() -> None:
    invalid: list[str] = []

    for name, query in _queries():
        for match in AUTHOR_BLOCK.finditer(query):
            body = match.group("body")
            without_user_fragment = USER_FRAGMENT.sub("", body)
            if "databaseId" in without_user_fragment:
                invalid.append(f"{name}: {match.group(0).strip()}")

        if "author { login databaseId }" in query:
            invalid.append(f"{name}: requests databaseId directly on Actor")

    assert invalid == []


def test_pull_request_and_review_queries_use_user_inline_fragments() -> None:
    for name in (
        "USER_PULL_REQUESTS_QUERY",
        "CONTRIBUTIONS_QUERY",
        "PULL_REQUEST_REVIEWS_QUERY",
    ):
        query = getattr(graphql, name)
        assert "... on User" in query
        assert "databaseId" in query
        assert "author { login databaseId }" not in query


def test_normalized_user_author_payload_still_keeps_database_id() -> None:
    pull_request = normalize_pull_request(
        {
            "id": "PR_kwDOA",
            "databaseId": 101,
            "number": 7,
            "title": "Add sync engine",
            "state": "OPEN",
            "createdAt": "2026-01-02T10:00:00Z",
            "updatedAt": "2026-01-03T10:00:00Z",
            "url": "https://github.com/acme/demo/pull/7",
            "author": {"login": "octocat", "databaseId": 583231},
            "repository": {
                "databaseId": 55,
                "name": "demo",
                "nameWithOwner": "acme/demo",
                "url": "https://github.com/acme/demo",
                "owner": {"login": "acme"},
            },
        }
    )
    review = normalize_review(
        {
            "databaseId": 301,
            "state": "COMMENTED",
            "submittedAt": "2026-03-02T12:00:00Z",
            "url": "https://github.com/acme/demo/pull/7#pullrequestreview-301",
            "author": {"login": "octocat", "databaseId": 583231},
        }
    )

    assert pull_request["author_github_user_id"] == 583231
    assert review["reviewer_github_user_id"] == 583231
