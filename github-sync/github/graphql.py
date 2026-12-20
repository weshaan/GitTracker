"""GitHub GraphQL queries used by the sync engine."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from github.client import GitHubClient, paginate_connection

USER_PROFILE_QUERY = """
query UserProfile($login: String!) {
  user(login: $login) {
    id
    databaseId
    login
    name
    avatarUrl
    url
  }
}
"""

USER_PULL_REQUESTS_QUERY = """
query UserPullRequests($login: String!, $cursor: String) {
  user(login: $login) {
    pullRequests(
      first: 50
      after: $cursor
      orderBy: {field: UPDATED_AT, direction: DESC}
    ) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        databaseId
        number
        title
        state
        isDraft
        merged
        createdAt
        updatedAt
        closedAt
        mergedAt
        additions
        deletions
        changedFiles
        url
        author {
          login
          ... on User {
            databaseId
          }
        }
        repository {
          databaseId
          name
          nameWithOwner
          url
          description
          isPrivate
          owner { login }
        }
      }
    }
  }
}
"""

USER_ISSUES_QUERY = """
query UserIssues($login: String!, $cursor: String) {
  user(login: $login) {
    issues(
      first: 50
      after: $cursor
      orderBy: {field: UPDATED_AT, direction: DESC}
    ) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        databaseId
        number
        title
        state
        createdAt
        updatedAt
        closedAt
        url
        comments { totalCount }
        repository {
          databaseId
          name
          nameWithOwner
          url
          description
          isPrivate
          owner { login }
        }
      }
    }
  }
}
"""

CONTRIBUTIONS_QUERY = """
query UserContributions($login: String!, $from: DateTime!, $to: DateTime!, $reviewCursor: String) {
  user(login: $login) {
    contributionsCollection(from: $from, to: $to) {
      startedAt
      endedAt
      commitContributionsByRepository(maxRepositories: 100) {
        repository {
          databaseId
          name
          nameWithOwner
          url
          description
          isPrivate
          owner { login }
        }
      }
      pullRequestReviewContributions(first: 50, after: $reviewCursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          occurredAt
          pullRequest {
            id
            databaseId
            number
            title
            state
            isDraft
            merged
            createdAt
            updatedAt
            closedAt
            mergedAt
            additions
            deletions
            changedFiles
            url
            author {
              login
              ... on User {
                databaseId
              }
            }
            repository {
              databaseId
              name
              nameWithOwner
              url
              description
              isPrivate
              owner { login }
            }
          }
        }
      }
    }
  }
}
"""

PULL_REQUEST_REVIEWS_QUERY = """
query PullRequestReviews($owner: String!, $name: String!, $number: Int!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      reviews(first: 50, after: $cursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          id
          databaseId
          state
          submittedAt
          url
          author {
            login
            ... on User {
              databaseId
            }
          }
        }
      }
    }
  }
}
"""

COMMIT_HISTORY_QUERY = """
query RepoCommitHistory(
  $owner: String!
  $name: String!
  $authorId: ID!
  $since: GitTimestamp!
  $until: GitTimestamp!
  $cursor: String
) {
  repository(owner: $owner, name: $name) {
    defaultBranchRef {
      target {
        ... on Commit {
          history(
            first: 50
            after: $cursor
            since: $since
            until: $until
            author: {id: $authorId}
          ) {
            pageInfo { hasNextPage endCursor }
            nodes {
              oid
              message
              authoredDate
              url
            }
          }
        }
      }
    }
  }
}
"""


def isoformat(value: datetime) -> str:
    return value.astimezone(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def contribution_windows(start: datetime, end: datetime) -> list[tuple[datetime, datetime]]:
    """Split a range into GitHub's maximum one-year contribution windows."""
    if end < start:
        return []

    windows: list[tuple[datetime, datetime]] = []
    cursor = start
    max_span = timedelta(days=365)
    while cursor <= end:
        window_end = min(cursor + max_span, end)
        windows.append((cursor, window_end))
        if window_end >= end:
            break
        cursor = window_end + timedelta(seconds=1)
    return windows


class GitHubGraphQL:
    def __init__(self, client: GitHubClient) -> None:
        self.client = client

    def fetch_user_profile(self, login: str) -> dict[str, Any] | None:
        data = self.client.graphql(USER_PROFILE_QUERY, {"login": login})
        user = data.get("user")
        return user if isinstance(user, dict) else None

    def fetch_pull_requests(self, login: str) -> list[dict[str, Any]]:
        def fetch_page(cursor: str | None) -> dict[str, Any]:
            data = self.client.graphql(
                USER_PULL_REQUESTS_QUERY,
                {"login": login, "cursor": cursor},
            )
            user = data.get("user") or {}
            return user.get("pullRequests") or {}

        return paginate_connection(fetch_page)

    def fetch_issues(self, login: str) -> list[dict[str, Any]]:
        def fetch_page(cursor: str | None) -> dict[str, Any]:
            data = self.client.graphql(
                USER_ISSUES_QUERY,
                {"login": login, "cursor": cursor},
            )
            user = data.get("user") or {}
            return user.get("issues") or {}

        return paginate_connection(fetch_page)

    def fetch_contribution_repositories_and_reviewed_prs(
        self,
        login: str,
        start: datetime,
        end: datetime,
    ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        repositories: dict[int, dict[str, Any]] = {}
        reviewed_prs: dict[int, dict[str, Any]] = {}

        for window_start, window_end in contribution_windows(start, end):
            cursor: str | None = None
            while True:
                data = self.client.graphql(
                    CONTRIBUTIONS_QUERY,
                    {
                        "login": login,
                        "from": isoformat(window_start),
                        "to": isoformat(window_end),
                        "reviewCursor": cursor,
                    },
                )
                user = data.get("user") or {}
                collection = user.get("contributionsCollection") or {}
                for item in collection.get("commitContributionsByRepository") or []:
                    repository = item.get("repository") if isinstance(item, dict) else None
                    if isinstance(repository, dict) and repository.get("databaseId"):
                        repositories[int(repository["databaseId"])] = repository

                reviews = collection.get("pullRequestReviewContributions") or {}
                for node in reviews.get("nodes") or []:
                    pull_request = node.get("pullRequest") if isinstance(node, dict) else None
                    if isinstance(pull_request, dict) and pull_request.get("databaseId"):
                        reviewed_prs[int(pull_request["databaseId"])] = pull_request

                page_info = reviews.get("pageInfo") or {}
                if not page_info.get("hasNextPage"):
                    break
                cursor = page_info.get("endCursor")
                if not cursor:
                    break

        return list(repositories.values()), list(reviewed_prs.values())

    def fetch_pull_request_reviews(
        self,
        owner: str,
        name: str,
        number: int,
    ) -> list[dict[str, Any]]:
        def fetch_page(cursor: str | None) -> dict[str, Any]:
            data = self.client.graphql(
                PULL_REQUEST_REVIEWS_QUERY,
                {"owner": owner, "name": name, "number": number, "cursor": cursor},
            )
            repository = data.get("repository") or {}
            pull_request = repository.get("pullRequest") or {}
            return pull_request.get("reviews") or {}

        return paginate_connection(fetch_page)

    def fetch_default_branch_commits(
        self,
        owner: str,
        name: str,
        author_node_id: str,
        start: datetime,
        end: datetime,
    ) -> list[dict[str, Any]]:
        def fetch_page(cursor: str | None) -> dict[str, Any]:
            data = self.client.graphql(
                COMMIT_HISTORY_QUERY,
                {
                    "owner": owner,
                    "name": name,
                    "authorId": author_node_id,
                    "since": isoformat(start),
                    "until": isoformat(end),
                    "cursor": cursor,
                },
            )
            repository = data.get("repository") or {}
            default_branch = repository.get("defaultBranchRef") or {}
            target = default_branch.get("target") or {}
            return target.get("history") or {}

        return paginate_connection(fetch_page)
