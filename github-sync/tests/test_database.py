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


class UniqueViolation(Exception):
    def __init__(self, constraint: str) -> None:
        super().__init__(f'duplicate key value violates unique constraint "{constraint}"')
        self.code = "23505"


class FakeResponse:
    def __init__(self, data: list[dict[str, object]]) -> None:
        self.data = data


class FakeRepositoriesQuery:
    def __init__(self, store: "FakeRepositoriesTable") -> None:
        self.store = store
        self.filters: dict[str, object] = {}
        self.payload: dict[str, object] | None = None
        self.action = "select"
        self.limit_count: int | None = None

    def select(self, _columns: str) -> "FakeRepositoriesQuery":
        self.action = "select"
        return self

    def insert(self, payload: dict[str, object]) -> "FakeRepositoriesQuery":
        self.action = "insert"
        self.payload = payload
        return self

    def update(self, payload: dict[str, object]) -> "FakeRepositoriesQuery":
        self.action = "update"
        self.payload = payload
        return self

    def eq(self, column: str, value: object) -> "FakeRepositoriesQuery":
        self.filters[column] = value
        return self

    def limit(self, count: int) -> "FakeRepositoriesQuery":
        self.limit_count = count
        return self

    def execute(self) -> FakeResponse:
        if self.action == "insert":
            assert self.payload is not None
            return FakeResponse([self.store.insert(self.payload)])
        if self.action == "update":
            assert self.payload is not None
            return FakeResponse(self.store.update(self.filters, self.payload))
        rows = self.store.select(self.filters)
        if self.limit_count is not None:
            rows = rows[: self.limit_count]
        return FakeResponse(rows)


class FakeRepositoriesTable:
    def __init__(self) -> None:
        self.rows: list[dict[str, object]] = []
        self._ids = 0

    def insert(self, payload: dict[str, object]) -> dict[str, object]:
        self._assert_unique(payload)
        self._ids += 1
        row = {"id": f"repo-{self._ids}", **payload}
        self.rows.append(row)
        return dict(row)

    def update(self, filters: dict[str, object], payload: dict[str, object]) -> list[dict[str, object]]:
        updated: list[dict[str, object]] = []
        for row in self.rows:
            if all(row.get(column) == value for column, value in filters.items()):
                candidate = {**row, **payload}
                self._assert_unique(candidate, ignore_id=str(row["id"]))
                row.update(payload)
                updated.append(dict(row))
        return updated

    def select(self, filters: dict[str, object]) -> list[dict[str, object]]:
        return [
            dict(row)
            for row in self.rows
            if all(row.get(column) == value for column, value in filters.items())
        ]

    def _assert_unique(self, payload: dict[str, object], ignore_id: str | None = None) -> None:
        for row in self.rows:
            if ignore_id and row["id"] == ignore_id:
                continue
            if row["github_repo_id"] == payload["github_repo_id"]:
                raise UniqueViolation("repositories_github_repo_id_key")
            if row["full_name"] == payload["full_name"]:
                raise UniqueViolation("repositories_full_name_key")
            if row["owner"] == payload["owner"] and row["name"] == payload["name"]:
                raise UniqueViolation("repositories_owner_name_key")


class FakeRepositoriesClient:
    def __init__(self, store: FakeRepositoriesTable) -> None:
        self.store = store

    def table(self, name: str) -> FakeRepositoriesQuery:
        assert name == "repositories"
        return FakeRepositoriesQuery(self.store)


def _repository(**overrides: object) -> dict[str, object]:
    payload = {
        "github_repo_id": 1504367223,
        "owner": "adityasharma-wrk",
        "name": "adityasharma-wrk",
        "full_name": "adityasharma-wrk/adityasharma-wrk",
        "html_url": "https://github.com/adityasharma-wrk/adityasharma-wrk",
        "description": None,
    }
    payload.update(overrides)
    return payload


def _database_with_repositories() -> tuple[Database, FakeRepositoriesTable]:
    store = FakeRepositoriesTable()
    database = _database()
    database.client = FakeRepositoriesClient(store)  # type: ignore[assignment]
    return database, store


def test_upsert_repository_reuses_row_when_github_recreates_same_name() -> None:
    database, store = _database_with_repositories()
    original_id = database.upsert_repository(_repository())
    recreated_id = database.upsert_repository(_repository(github_repo_id=1504509208))

    assert recreated_id == original_id
    assert len(store.rows) == 1
    assert store.rows[0]["github_repo_id"] == 1504509208
    assert store.rows[0]["full_name"] == "adityasharma-wrk/adityasharma-wrk"


def test_upsert_repository_updates_name_when_github_repo_id_is_unchanged() -> None:
    database, store = _database_with_repositories()
    original_id = database.upsert_repository(_repository())
    renamed_id = database.upsert_repository(
        _repository(
            name="profile",
            full_name="adityasharma-wrk/profile",
            html_url="https://github.com/adityasharma-wrk/profile",
        )
    )

    assert renamed_id == original_id
    assert len(store.rows) == 1
    assert store.rows[0]["full_name"] == "adityasharma-wrk/profile"
