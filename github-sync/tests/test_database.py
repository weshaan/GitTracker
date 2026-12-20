import httpx
import pytest

from services.database import Database


class FlakyQuery:
    def __init__(self, failures: int, error: Exception) -> None:
        self.failures = failures
        self.error = error
        self.calls = 0

    def execute(self) -> dict[str, str]:
        self.calls += 1
        if self.calls <= self.failures:
            raise self.error
        return {"data": "ok"}


def _database() -> Database:
    database = Database.__new__(Database)
    database.max_retries = 3
    database._sleeper = lambda _seconds: None
    return database


def test_execute_retries_transient_supabase_connect_error() -> None:
    query = FlakyQuery(2, httpx.ConnectError("SSL EOF"))
    result = _database()._execute(query)
    assert result == {"data": "ok"}
    assert query.calls == 3


def test_execute_raises_after_exhausting_retries() -> None:
    query = FlakyQuery(10, httpx.ConnectError("SSL EOF"))
    with pytest.raises(httpx.ConnectError):
        _database()._execute(query)
    assert query.calls == 4
