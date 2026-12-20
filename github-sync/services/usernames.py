"""GitHub username validation for synchronization inputs."""

from __future__ import annotations

import re

USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$")


def normalize_github_username(value: str) -> str:
    return value.strip()


def validate_github_username(value: str) -> str:
    username = normalize_github_username(value)
    if not username:
        raise ValueError("GitHub username is required")
    if len(username) > 39 or not USERNAME_PATTERN.fullmatch(username):
        raise ValueError(
            "GitHub username must be 1-39 characters of letters, numbers, and single hyphens"
        )
    return username
