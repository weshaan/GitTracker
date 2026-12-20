"""GitHub REST helpers for profile lookup and fallbacks."""

from __future__ import annotations

from typing import Any

from github.client import GitHubClient, GitHubNotFoundError


class GitHubREST:
    def __init__(self, client: GitHubClient) -> None:
        self.client = client

    def fetch_user_by_login(self, login: str) -> dict[str, Any]:
        payload = self.client.rest("GET", f"/users/{login}")
        if not isinstance(payload, dict):
            raise GitHubNotFoundError(f"GitHub user not found: {login}")
        return payload

    def fetch_user_by_id(self, user_id: int) -> dict[str, Any]:
        payload = self.client.rest("GET", f"/user/{user_id}")
        if not isinstance(payload, dict):
            raise GitHubNotFoundError(f"GitHub user id not found: {user_id}")
        return payload

    def fetch_user(self, *, login: str, user_id: int | None = None) -> dict[str, Any]:
        if user_id:
            try:
                return self.fetch_user_by_id(user_id)
            except GitHubNotFoundError:
                # Fall back to the stored username if the numeric ID lookup fails.
                pass
        return self.fetch_user_by_login(login)
