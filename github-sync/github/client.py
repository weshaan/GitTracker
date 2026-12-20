"""Authenticated GitHub HTTP client with rate-limit and retry handling."""

from __future__ import annotations

import logging
import time
from typing import Any, Callable

import httpx

logger = logging.getLogger(__name__)

GITHUB_GRAPHQL_URL = "https://api.github.com/graphql"
GITHUB_REST_URL = "https://api.github.com"
RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}


class GitHubAPIError(RuntimeError):
    """Raised when GitHub returns a non-retryable or exhausted error."""

    def __init__(self, message: str, *, status_code: int | None = None) -> None:
        super().__init__(message)
        self.status_code = status_code


class GitHubNotFoundError(GitHubAPIError):
    """Raised when a GitHub resource does not exist or is inaccessible."""


class GitHubClient:
    def __init__(
        self,
        token: str,
        *,
        timeout_seconds: float = 30,
        max_retries: int = 5,
        transport: httpx.BaseTransport | None = None,
        sleeper: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.time,
    ) -> None:
        if not token:
            raise ValueError("GITHUB_TOKEN is required")

        self.max_retries = max_retries
        self._sleeper = sleeper
        self._clock = clock
        self._client = httpx.Client(
            timeout=timeout_seconds,
            transport=transport,
            headers={
                "Authorization": f"Bearer {token}",
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
                "User-Agent": "opensource-progress-tracker-sync",
            },
        )

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> GitHubClient:
        return self

    def __exit__(self, *args: object) -> None:
        self.close()

    def graphql(self, query: str, variables: dict[str, Any] | None = None) -> dict[str, Any]:
        payload = self._request(
            "POST",
            GITHUB_GRAPHQL_URL,
            json={"query": query, "variables": variables or {}},
        )
        if not isinstance(payload, dict):
            raise GitHubAPIError("GitHub GraphQL response was not an object")

        errors = payload.get("errors")
        if errors:
            messages = "; ".join(
                str(error.get("message", error)) for error in errors if isinstance(error, dict)
            ) or str(errors)
            if any(
                isinstance(error, dict) and error.get("type") == "NOT_FOUND"
                for error in errors
            ):
                raise GitHubNotFoundError(messages)
            raise GitHubAPIError(f"GitHub GraphQL error: {messages}")

        data = payload.get("data")
        if not isinstance(data, dict):
            raise GitHubAPIError("GitHub GraphQL response did not include data")
        return data

    def rest(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
    ) -> Any:
        url = path if path.startswith("http") else f"{GITHUB_REST_URL}{path}"
        return self._request(method, url, params=params)

    def rest_pages(
        self,
        path: str,
        *,
        params: dict[str, Any] | None = None,
    ) -> list[Any]:
        query = dict(params or {})
        query.setdefault("per_page", 100)
        url: str | None = path if path.startswith("http") else f"{GITHUB_REST_URL}{path}"
        items: list[Any] = []
        first_page = True

        while url:
            response = self._send("GET", url, params=query if first_page else None)
            payload = self._decode(response)
            if not isinstance(payload, list):
                raise GitHubAPIError(f"Expected a list from {path}")
            items.extend(payload)
            url = _next_link(response.headers.get("Link"))
            first_page = False

        return items

    def _request(
        self,
        method: str,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        json: dict[str, Any] | None = None,
    ) -> Any:
        response = self._send(method, url, params=params, json=json)
        return self._decode(response)

    def _send(
        self,
        method: str,
        url: str,
        *,
        params: dict[str, Any] | None = None,
        json: dict[str, Any] | None = None,
    ) -> httpx.Response:
        attempt = 0
        last_error: Exception | None = None

        while attempt <= self.max_retries:
            attempt += 1
            try:
                response = self._client.request(method, url, params=params, json=json)
            except (httpx.TimeoutException, httpx.NetworkError) as exc:
                last_error = exc
                if attempt > self.max_retries:
                    break
                delay = _backoff_seconds(attempt)
                logger.warning(
                    "GitHub network error on attempt %s/%s: %s; retrying in %.1fs",
                    attempt,
                    self.max_retries,
                    exc.__class__.__name__,
                    delay,
                )
                self._sleeper(delay)
                continue

            self._respect_rate_limit_headers(response)

            if response.status_code == 404:
                raise GitHubNotFoundError(
                    f"GitHub resource not found: {url}",
                    status_code=404,
                )

            if self._should_retry(response):
                if attempt > self.max_retries:
                    raise GitHubAPIError(
                        f"GitHub request failed after retries: HTTP {response.status_code}",
                        status_code=response.status_code,
                    )
                delay = self._retry_delay(response, attempt)
                logger.warning(
                    "GitHub HTTP %s on attempt %s/%s; retrying in %.1fs",
                    response.status_code,
                    attempt,
                    self.max_retries,
                    delay,
                )
                self._sleeper(delay)
                continue

            if response.status_code >= 400:
                raise GitHubAPIError(
                    f"GitHub request failed: HTTP {response.status_code}",
                    status_code=response.status_code,
                )

            return response

        raise GitHubAPIError(f"GitHub request failed after retries: {last_error}")

    def _decode(self, response: httpx.Response) -> Any:
        if not response.content:
            return None
        try:
            return response.json()
        except ValueError as exc:
            raise GitHubAPIError("GitHub returned a non-JSON response") from exc

    def _should_retry(self, response: httpx.Response) -> bool:
        if response.status_code in RETRYABLE_STATUS_CODES:
            return True
        if response.status_code == 403:
            return _is_rate_limit_response(response)
        if response.status_code == 200:
            payload = _safe_json(response)
            if isinstance(payload, dict) and payload.get("errors"):
                messages = " ".join(
                    str(error.get("message", ""))
                    for error in payload["errors"]
                    if isinstance(error, dict)
                ).lower()
                return "rate limit" in messages
        return False

    def _retry_delay(self, response: httpx.Response, attempt: int) -> float:
        retry_after = response.headers.get("Retry-After")
        if retry_after:
            try:
                return max(float(retry_after), 1.0)
            except ValueError:
                pass

        remaining = response.headers.get("X-RateLimit-Remaining")
        reset = response.headers.get("X-RateLimit-Reset")
        if remaining == "0" and reset:
            try:
                wait_for = float(reset) - self._clock()
                return max(wait_for, 1.0)
            except ValueError:
                pass

        if _is_secondary_rate_limit(response):
            return max(_backoff_seconds(attempt), 60.0)

        return _backoff_seconds(attempt)

    def _respect_rate_limit_headers(self, response: httpx.Response) -> None:
        remaining = response.headers.get("X-RateLimit-Remaining")
        reset = response.headers.get("X-RateLimit-Reset")
        if remaining is None or reset is None:
            return
        try:
            remaining_count = int(remaining)
            reset_at = float(reset)
        except ValueError:
            return
        if remaining_count > 1:
            return
        wait_for = reset_at - self._clock()
        if wait_for > 0:
            logger.warning("GitHub rate limit nearly exhausted; sleeping %.1fs", wait_for)
            self._sleeper(wait_for)


def paginate_connection(fetch_page: Callable[[str | None], dict[str, Any]]) -> list[dict[str, Any]]:
    nodes: list[dict[str, Any]] = []
    cursor: str | None = None
    while True:
        connection = fetch_page(cursor)
        page_nodes = connection.get("nodes") or []
        nodes.extend(node for node in page_nodes if isinstance(node, dict))
        page_info = connection.get("pageInfo") or {}
        if not page_info.get("hasNextPage"):
            break
        cursor = page_info.get("endCursor")
        if not cursor:
            break
    return nodes


def _backoff_seconds(attempt: int) -> float:
    return float(min(2 ** attempt, 32))


def _next_link(link_header: str | None) -> str | None:
    if not link_header:
        return None
    for part in link_header.split(","):
        section = part.strip()
        if 'rel="next"' not in section:
            continue
        start = section.find("<")
        end = section.find(">")
        if start != -1 and end != -1:
            return section[start + 1 : end]
    return None


def _safe_json(response: httpx.Response) -> Any:
    try:
        return response.json()
    except ValueError:
        return None


def _is_rate_limit_response(response: httpx.Response) -> bool:
    if response.headers.get("X-RateLimit-Remaining") == "0":
        return True
    if response.headers.get("Retry-After"):
        return True
    body = response.text.lower()
    return "rate limit" in body or "secondary rate limit" in body


def _is_secondary_rate_limit(response: httpx.Response) -> bool:
    return "secondary rate limit" in response.text.lower()
