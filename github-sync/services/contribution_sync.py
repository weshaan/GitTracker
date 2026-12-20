"""Fetch and persist one student's public GitHub contributions."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any

from github.client import GitHubNotFoundError
from github.graphql import GitHubGraphQL
from github.normalizers import (
    NormalizationError,
    normalize_commit,
    normalize_issue,
    normalize_pull_request,
    normalize_repository,
    normalize_review,
    parse_datetime,
)
from github.rest import GitHubREST
from services.database import Database

logger = logging.getLogger(__name__)


class ContributionSync:
    def __init__(self, graphql: GitHubGraphQL, rest: GitHubREST, database: Database) -> None:
        self.graphql = graphql
        self.rest = rest
        self.database = database

    def validate_and_update_profile(self, student: dict[str, Any]) -> dict[str, Any]:
        username = student["github_username"]
        user_id = student.get("github_user_id")
        try:
            payload = self.rest.fetch_user(login=username, user_id=user_id)
        except GitHubNotFoundError as exc:
            raise GitHubNotFoundError(
                f"GitHub account not found or inaccessible for {username}",
                status_code=404,
            ) from exc

        from github.normalizers import normalize_profile

        profile = normalize_profile(payload)
        self.database.update_student_profile(student["id"], profile)
        logger.info(
            "Updated GitHub profile for %s (id=%s, login=%s)",
            username,
            profile["github_user_id"],
            profile["github_username"],
        )
        return profile

    def sync_contributions(
        self,
        *,
        student: dict[str, Any],
        profile: dict[str, Any],
        start: datetime,
        end: datetime,
    ) -> dict[str, int]:
        login = profile["github_username"]
        student_id = student["id"]
        reviewer_lookup = self._reviewer_lookup()

        pull_requests = self._public_nodes(self.graphql.fetch_pull_requests(login))
        issues = self._public_nodes(self.graphql.fetch_issues(login))
        commit_repos, reviewed_prs = self.graphql.fetch_contribution_repositories_and_reviewed_prs(
            login,
            start,
            end,
        )

        stored_prs = 0
        stored_issues = 0
        stored_commits = 0
        stored_reviews = 0
        stored_repos = 0

        authored_pr_rows: list[tuple[dict[str, Any], str]] = []
        for raw_pr in pull_requests:
            if not self._in_range(raw_pr.get("updatedAt") or raw_pr.get("createdAt"), start, end, inclusive_created=raw_pr.get("createdAt")):
                continue
            try:
                normalized = normalize_pull_request(raw_pr)
            except NormalizationError as exc:
                logger.warning("Skipping pull request for %s: %s", login, exc)
                continue
            if normalized["repository"]["is_private"]:
                continue
            repo_id = self.database.upsert_repository(normalized["repository"])
            stored_repos += 1
            normalized["student_id"] = student_id
            normalized["repository_id"] = repo_id
            pr_row_id = self.database.upsert_pull_request(normalized)
            authored_pr_rows.append((normalized, pr_row_id))
            stored_prs += 1

        for raw_issue in issues:
            if not self._in_range(raw_issue.get("updatedAt") or raw_issue.get("createdAt"), start, end, inclusive_created=raw_issue.get("createdAt")):
                continue
            try:
                normalized = normalize_issue(raw_issue)
            except NormalizationError as exc:
                logger.warning("Skipping issue for %s: %s", login, exc)
                continue
            if normalized["repository"]["is_private"]:
                continue
            repo_id = self.database.upsert_repository(normalized["repository"])
            stored_repos += 1
            normalized["student_id"] = student_id
            normalized["repository_id"] = repo_id
            self.database.upsert_issue(normalized)
            stored_issues += 1

        author_node_id = profile.get("node_id")
        if not author_node_id:
            raise RuntimeError(f"GitHub profile for {login} is missing node_id")

        seen_commits: set[tuple[int, str]] = set()
        for raw_repo in commit_repos:
            try:
                repository = normalize_repository(raw_repo)
            except NormalizationError as exc:
                logger.warning("Skipping contribution repository for %s: %s", login, exc)
                continue
            if repository["is_private"]:
                continue
            repo_id = self.database.upsert_repository(repository)
            stored_repos += 1
            try:
                commits = self.graphql.fetch_default_branch_commits(
                    repository["owner"],
                    repository["name"],
                    author_node_id,
                    start,
                    end,
                )
            except GitHubNotFoundError:
                logger.warning(
                    "Repository %s was missing while fetching commits for %s",
                    repository["full_name"],
                    login,
                )
                continue

            for raw_commit in commits:
                try:
                    normalized = normalize_commit(raw_commit, repository)
                except NormalizationError as exc:
                    logger.warning("Skipping commit for %s: %s", login, exc)
                    continue
                key = (repository["github_repo_id"], normalized["github_sha"])
                if key in seen_commits:
                    continue
                seen_commits.add(key)
                normalized["student_id"] = student_id
                normalized["repository_id"] = repo_id
                self.database.upsert_commit(normalized)
                stored_commits += 1

        review_targets: dict[int, dict[str, Any]] = {}
        for normalized, _pr_row_id in authored_pr_rows:
            review_targets[normalized["github_pr_id"]] = normalized
        for raw_pr in reviewed_prs:
            try:
                normalized = normalize_pull_request(raw_pr)
            except NormalizationError as exc:
                logger.warning("Skipping reviewed pull request for %s: %s", login, exc)
                continue
            if normalized["repository"]["is_private"]:
                continue
            review_targets[normalized["github_pr_id"]] = normalized

        for normalized in review_targets.values():
            repo_id = self.database.upsert_repository(normalized["repository"])
            stored_repos += 1
            author_student_id = self._student_id_for_author(
                normalized.get("author_github_user_id"),
                normalized.get("author_login"),
                reviewer_lookup,
            )
            if author_student_id == student_id:
                normalized["student_id"] = student_id
            elif author_student_id:
                normalized["student_id"] = author_student_id
            else:
                normalized["student_id"] = None
            normalized["repository_id"] = repo_id
            pr_row_id = self.database.upsert_pull_request(normalized)

            try:
                raw_reviews = self.graphql.fetch_pull_request_reviews(
                    normalized["repository"]["owner"],
                    normalized["repository"]["name"],
                    normalized["number"],
                )
            except GitHubNotFoundError:
                logger.warning(
                    "Pull request %s#%s disappeared while fetching reviews",
                    normalized["repository"]["full_name"],
                    normalized["number"],
                )
                continue

            for raw_review in raw_reviews:
                try:
                    review = normalize_review(raw_review)
                except NormalizationError:
                    continue
                review["pull_request_id"] = pr_row_id
                review["reviewer_student_id"] = self._student_id_for_author(
                    review.get("reviewer_github_user_id"),
                    review.get("reviewer_login"),
                    reviewer_lookup,
                )
                self.database.upsert_review(review)
                stored_reviews += 1

        counts = {
            "repositories": stored_repos,
            "pull_requests": stored_prs,
            "issues": stored_issues,
            "commits": stored_commits,
            "reviews": stored_reviews,
        }
        logger.info("Stored contributions for %s: %s", login, counts)
        return counts

    def _public_nodes(self, nodes: list[dict[str, Any]]) -> list[dict[str, Any]]:
        public_nodes: list[dict[str, Any]] = []
        for node in nodes:
            repository = node.get("repository") or {}
            if repository.get("isPrivate"):
                continue
            public_nodes.append(node)
        return public_nodes

    def _in_range(
        self,
        updated_at: str | None,
        start: datetime,
        end: datetime,
        *,
        inclusive_created: str | None = None,
    ) -> bool:
        updated = parse_datetime(updated_at)
        created = parse_datetime(inclusive_created)
        candidate = updated or created
        if candidate is None:
            return False
        if candidate > end:
            return False
        if candidate >= start:
            return True
        return bool(created and created >= start)

    def _reviewer_lookup(self) -> dict[str, str]:
        lookup: dict[str, str] = {}
        for student in self.database.list_students_for_reviewer_lookup():
            if student.get("github_user_id"):
                lookup[f"id:{student['github_user_id']}"] = student["id"]
            if student.get("github_username"):
                lookup[f"login:{student['github_username'].lower()}"] = student["id"]
        return lookup

    def _student_id_for_author(
        self,
        github_user_id: int | None,
        login: str | None,
        lookup: dict[str, str],
    ) -> str | None:
        if github_user_id and f"id:{github_user_id}" in lookup:
            return lookup[f"id:{github_user_id}"]
        if login and f"login:{login.lower()}" in lookup:
            return lookup[f"login:{login.lower()}"]
        return None
