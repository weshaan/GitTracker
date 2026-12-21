#!/usr/bin/env python3
"""Restore a GitTracker JSON backup into a temporary local Postgres database."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
TABLES = [
    "cohorts",
    "students",
    "repositories",
    "pull_requests",
    "issues",
    "commits",
    "reviews",
    "daily_snapshots",
    "sync_runs",
    "student_sync_states",
    "gsoc_organizations",
    "gsoc_repositories",
]


def run_psql(database: str, sql: str | None = None, file: Path | None = None) -> str:
    command = ["psql", "-d", database, "-v", "ON_ERROR_STOP=1", "-q"]
    if file is not None:
        command.extend(["-f", str(file)])
        result = subprocess.run(command, check=True, capture_output=True, text=True)
        return result.stdout
    result = subprocess.run(command, input=sql, check=True, capture_output=True, text=True)
    return result.stdout


def sql_literal(value: object) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, (dict, list)):
        encoded = json.dumps(value).replace("'", "''")
        return f"'{encoded}'::jsonb"
    encoded = str(value).replace("'", "''")
    return f"'{encoded}'"


def insert_rows(database: str, table: str, rows: list[dict]) -> None:
    if not rows:
        return
    columns = list(rows[0].keys())
    column_sql = ", ".join(columns)
    for row in rows:
        values = ", ".join(sql_literal(row.get(column)) for column in columns)
        run_psql(
            database,
            f"INSERT INTO public.{table} ({column_sql}) VALUES ({values});",
        )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("backup_dir", type=Path)
    parser.add_argument("--database", default="opensource_tracker_m5_restore")
    args = parser.parse_args()
    backup_dir = args.backup_dir.expanduser().resolve()
    database = args.database

    subprocess.run(["dropdb", "--if-exists", database], check=True)
    subprocess.run(["createdb", database], check=True)
    try:
        run_psql(database, file=REPO_ROOT / "supabase" / "local_auth_stub.sql")
        for migration in sorted((REPO_ROOT / "supabase" / "migrations").glob("*.sql")):
            run_psql(database, file=migration)

        expected: dict[str, int] = {}
        for table in TABLES:
            rows = json.loads((backup_dir / f"{table}.json").read_text(encoding="utf-8"))
            insert_rows(database, table, rows)
            expected[table] = len(rows)

        for table, count in expected.items():
            actual = run_psql(
                database,
                f"SELECT count(*) FROM public.{table};",
            )
            # psql -q still prints tuples unless -t is used; re-query with tuples only.
            counted = subprocess.run(
                ["psql", "-d", database, "-tAc", f"SELECT count(*) FROM public.{table};"],
                check=True,
                capture_output=True,
                text=True,
            ).stdout.strip()
            print(f"{table}\texpected={count}\trestored={counted}")
            if int(counted) != count:
                raise SystemExit(f"Restore count mismatch for {table}")
            _ = actual
        print("restore_test\tok")
        return 0
    finally:
        subprocess.run(["dropdb", "--if-exists", database], check=True)


if __name__ == "__main__":
    sys.exit(main())
