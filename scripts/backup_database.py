#!/usr/bin/env python3
"""Export GitTracker application tables to a private directory outside the repository."""

from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from supabase import create_client

TABLES = [
    "admins",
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
PAGE_SIZE = 1000
REPO_ROOT = Path(__file__).resolve().parents[1]


def load_secrets() -> tuple[str, str]:
    load_dotenv(REPO_ROOT / ".env")
    load_dotenv(REPO_ROOT / "github-sync" / ".env")
    load_dotenv(Path.cwd() / ".env")
    load_dotenv(Path.cwd() / "github-sync" / ".env")
    url = (os.getenv("SUPABASE_URL") or os.getenv("VITE_SUPABASE_URL") or "").strip()
    key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
    if not url or not key:
        raise SystemExit("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required")
    return url, key


def fetch_table(client, table: str) -> list[dict]:
    rows: list[dict] = []
    start = 0
    while True:
        response = (
            client.table(table)
            .select("*")
            .range(start, start + PAGE_SIZE - 1)
            .execute()
        )
        page = list(response.data or [])
        rows.extend(page)
        if len(page) < PAGE_SIZE:
            break
        start += PAGE_SIZE
    return rows


def default_output_dir() -> Path:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    return Path.home() / "GitTracker-backups" / stamp


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Private directory for the backup. Defaults to ~/GitTracker-backups/<utc-timestamp>",
    )
    args = parser.parse_args()
    output_dir = (args.out or default_output_dir()).expanduser().resolve()
    if REPO_ROOT in output_dir.parents or output_dir == REPO_ROOT:
        raise SystemExit("Refusing to write backups inside the GitTracker repository")

    url, key = load_secrets()
    client = create_client(url, key)
    output_dir.mkdir(parents=True, exist_ok=True)

    manifest = {
        "created_at": datetime.now(timezone.utc).isoformat(),
        "project_url_host": url.split("//", 1)[-1],
        "tables": {},
    }
    for table in TABLES:
        rows = fetch_table(client, table)
        path = output_dir / f"{table}.json"
        path.write_text(json.dumps(rows, indent=2, default=str) + "\n", encoding="utf-8")
        manifest["tables"][table] = len(rows)
        print(f"{table}\t{len(rows)}")

    (output_dir / "manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"backup_dir\t{output_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
