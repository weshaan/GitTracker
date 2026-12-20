"""Environment-based configuration for the GitHub sync engine."""

from __future__ import annotations

import os
from dataclasses import dataclass
from datetime import date, datetime, timezone
from pathlib import Path

from dotenv import load_dotenv

PACKAGE_DIR = Path(__file__).resolve().parent
REPO_ROOT = PACKAGE_DIR.parent


def _load_env_files() -> None:
    load_dotenv(REPO_ROOT / ".env")
    load_dotenv(PACKAGE_DIR / ".env")


def _require(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise ValueError(f"Missing required environment variable: {name}")
    return value


def _optional_date(name: str) -> date | None:
    raw = os.getenv(name, "").strip()
    if not raw:
        return None
    return date.fromisoformat(raw)


@dataclass(frozen=True)
class Settings:
    github_token: str
    supabase_url: str
    supabase_service_role_key: str
    sync_start_date: date | None
    overlap_days: int
    timezone_name: str
    request_timeout_seconds: float
    max_retries: int

    @property
    def utcnow(self) -> datetime:
        return datetime.now(timezone.utc)


def load_settings(*, require_secrets: bool = True) -> Settings:
    _load_env_files()

    overlap_days = int((os.getenv("SYNC_OVERLAP_DAYS") or "2").strip() or "2")
    if overlap_days < 0:
        raise ValueError("SYNC_OVERLAP_DAYS must be >= 0")

    timeout = float((os.getenv("GITHUB_API_TIMEOUT_SECONDS") or "30").strip() or "30")
    max_retries = int((os.getenv("GITHUB_MAX_RETRIES") or "5").strip() or "5")
    timezone_name = os.getenv("SYNC_TIMEZONE", "UTC").strip() or "UTC"
    if timezone_name != "UTC":
        raise ValueError("SYNC_TIMEZONE currently supports only UTC")

    if require_secrets:
        github_token = _require("GITHUB_TOKEN")
        supabase_url = _require("SUPABASE_URL")
        service_role_key = _require("SUPABASE_SERVICE_ROLE_KEY")
    else:
        github_token = os.getenv("GITHUB_TOKEN", "").strip()
        supabase_url = os.getenv("SUPABASE_URL", "").strip()
        service_role_key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()

    if service_role_key and service_role_key == os.getenv("VITE_SUPABASE_ANON_KEY", "").strip():
        raise ValueError("SUPABASE_SERVICE_ROLE_KEY must not be the frontend anon key")

    return Settings(
        github_token=github_token,
        supabase_url=supabase_url,
        supabase_service_role_key=service_role_key,
        sync_start_date=_optional_date("SYNC_START_DATE"),
        overlap_days=overlap_days,
        timezone_name=timezone_name,
        request_timeout_seconds=timeout,
        max_retries=max_retries,
    )
