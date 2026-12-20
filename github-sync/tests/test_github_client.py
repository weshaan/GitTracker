import httpx
import pytest

from datetime import datetime, timezone

from github.client import GitHubClient, GitHubNotFoundError, paginate_connection
from github.graphql import contribution_windows
from github.normalizers import normalize_profile
from github.rest import GitHubREST


def _client(handler, sleeper=lambda _seconds: None) -> GitHubClient:
    transport = httpx.MockTransport(handler)
    return GitHubClient("test-token", transport=transport, sleeper=sleeper, max_retries=3)


def test_profile_validation_normalizes_existing_user() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "id": 583231,
                "login": "octocat",
                "name": "The Octocat",
                "avatar_url": "https://example.com/avatar.png",
                "html_url": "https://github.com/octocat",
                "node_id": "MDQ6VXNlcjU4MzIzMQ==",
            },
        )

    with _client(handler) as client:
        profile = normalize_profile(GitHubREST(client).fetch_user_by_login("octocat"))

    assert profile["github_user_id"] == 583231
    assert profile["github_username"] == "octocat"


def test_profile_404_raises_not_found() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(404, json={"message": "Not Found"})

    with _client(handler) as client:
        with pytest.raises(GitHubNotFoundError):
            client.rest("GET", "/users/missing-user")


def test_retries_after_429_then_succeeds() -> None:
    calls = {"count": 0}
    sleeps: list[float] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls["count"] += 1
        if calls["count"] == 1:
            return httpx.Response(429, headers={"Retry-After": "1"}, json={"message": "slow down"})
        return httpx.Response(200, json={"login": "octocat", "id": 1})

    with _client(handler, sleeper=sleeps.append) as client:
        payload = client.rest("GET", "/users/octocat")

    assert payload["login"] == "octocat"
    assert calls["count"] == 2
    assert sleeps == [1.0]


def test_retries_secondary_rate_limit_403() -> None:
    calls = {"count": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["count"] += 1
        if calls["count"] == 1:
            return httpx.Response(
                403,
                headers={"Retry-After": "2"},
                text="You have exceeded a secondary rate limit",
            )
        return httpx.Response(200, json={"ok": True})

    with _client(handler) as client:
        payload = client.rest("GET", "/rate-limit")

    assert payload["ok"] is True
    assert calls["count"] == 2


def test_paginate_connection_follows_cursors() -> None:
    pages = {
        None: {
            "nodes": [{"id": 1}],
            "pageInfo": {"hasNextPage": True, "endCursor": "cursor-1"},
        },
        "cursor-1": {
            "nodes": [{"id": 2}],
            "pageInfo": {"hasNextPage": False, "endCursor": None},
        },
    }

    nodes = paginate_connection(lambda cursor: pages[cursor])
    assert [node["id"] for node in nodes] == [1, 2]


def test_rest_pagination_reads_link_header() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if "page=2" in str(request.url):
            return httpx.Response(200, json=[{"id": 2}])
        return httpx.Response(
            200,
            json=[{"id": 1}],
            headers={
                "Link": '<https://api.github.com/user/1/repos?page=2>; rel="next"',
            },
        )

    with _client(handler) as client:
        items = client.rest_pages("/user/1/repos")

    assert [item["id"] for item in items] == [1, 2]


def test_contribution_windows_split_ranges_longer_than_one_year() -> None:
    start = datetime(2024, 1, 1, tzinfo=timezone.utc)
    end = datetime(2026, 1, 1, tzinfo=timezone.utc)
    windows = contribution_windows(start, end)
    assert len(windows) >= 2
    assert windows[0][0] == start
    assert windows[-1][1] == end
