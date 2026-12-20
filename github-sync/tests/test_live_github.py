"""Optional live GitHub checks. Skipped unless GITHUB_TOKEN is configured."""

from __future__ import annotations

import os

import pytest

from github.client import GitHubClient
from github.normalizers import normalize_profile
from github.rest import GitHubREST

pytestmark = pytest.mark.skipif(
    not os.getenv("GITHUB_TOKEN"),
    reason="GITHUB_TOKEN is required for live GitHub integration tests",
)


@pytest.mark.parametrize("username", ["octocat", "torvalds"])
def test_live_public_profile_validation(username: str) -> None:
    token = os.environ["GITHUB_TOKEN"]
    with GitHubClient(token) as client:
        payload = GitHubREST(client).fetch_user_by_login(username)
    profile = normalize_profile(payload)
    assert profile["github_username"].lower() == username
    assert profile["github_user_id"] > 0
