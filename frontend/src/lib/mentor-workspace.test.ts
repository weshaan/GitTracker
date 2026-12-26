import { describe, expect, it } from "vitest"

import {
  countPullRequestStates,
  filterPullRequests,
  filterPullRequestsByReviewStatus,
  formatDaysOpen,
  groupOrganizationActivity,
  lastGithubActivityAt,
  reviewedPullRequestCount,
  reviewSummaryForOpenPullRequests,
  sortPullRequestsByRecentActivity,
  sortPullRequestsForReview,
  studentContributionStats,
} from "@/lib/mentor-workspace"
import type { GsocOrganization, GsocRepository, PullRequest, Repository } from "@/types/database"

function organization(
  overrides: Partial<GsocOrganization> & Pick<GsocOrganization, "id" | "name">,
): GsocOrganization {
  return {
    participation_years: [2025],
    verified_owners: [],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  }
}

function registered(
  overrides: Partial<GsocRepository> & Pick<GsocRepository, "organization_id" | "github_owner" | "github_repo">,
): GsocRepository {
  return {
    id: `${overrides.github_owner}/${overrides.github_repo}`,
    source_year: 2025,
    source_project: null,
    source_url: null,
    added_manually: false,
    admin_removed: false,
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  }
}

function repository(overrides: Partial<Repository> & Pick<Repository, "id" | "owner" | "name">): Repository {
  return {
    github_repo_id: 1,
    full_name: `${overrides.owner}/${overrides.name}`,
    html_url: `https://github.com/${overrides.owner}/${overrides.name}`,
    description: null,
    ...overrides,
  }
}

function pullRequest(
  overrides: Partial<PullRequest> & Pick<PullRequest, "id" | "repository_id" | "state" | "is_merged">,
): PullRequest {
  return {
    github_pr_id: 1,
    student_id: "student-1",
    number: 1,
    title: "Example",
    is_draft: false,
    created_at_github: "2026-12-01T00:00:00.000Z",
    updated_at_github: "2026-12-02T00:00:00.000Z",
    closed_at: null,
    merged_at: overrides.is_merged ? "2026-12-02T00:00:00.000Z" : null,
    html_url: "https://github.com/example/repo/pull/1",
    ...overrides,
  }
}

describe("mentor workspace aggregation", () => {
  it("classifies merged pull requests separately from closed ones", () => {
    expect(
      countPullRequestStates([
        { state: "open", is_merged: false },
        { state: "closed", is_merged: true },
        { state: "closed", is_merged: false },
      ]),
    ).toEqual({ total: 3, open: 1, merged: 1, closed: 1 })
  })

  it("filters pull requests by open, merged, and closed", () => {
    const rows = [
      pullRequest({ id: "1", repository_id: "repo-1", state: "open", is_merged: false }),
      pullRequest({ id: "2", repository_id: "repo-1", state: "closed", is_merged: true }),
      pullRequest({ id: "3", repository_id: "repo-1", state: "closed", is_merged: false }),
    ]
    expect(filterPullRequests(rows, "open").map((row) => row.id)).toEqual(["1"])
    expect(filterPullRequests(rows, "merged").map((row) => row.id)).toEqual(["2"])
    expect(filterPullRequests(rows, "closed").map((row) => row.id)).toEqual(["3"])
  })

  it("sorts pull requests by last updated activity", () => {
    const rows = [
      pullRequest({
        id: "older",
        repository_id: "repo-1",
        state: "open",
        is_merged: false,
        updated_at_github: "2026-12-01T00:00:00.000Z",
      }),
      pullRequest({
        id: "newer",
        repository_id: "repo-1",
        state: "open",
        is_merged: false,
        updated_at_github: "2026-12-10T00:00:00.000Z",
      }),
    ]
    expect(sortPullRequestsByRecentActivity(rows).map((row) => row.id)).toEqual(["newer", "older"])
  })

  it("groups GSoC organisations separately from other repository owners", () => {
    const organizations = [
      organization({ id: "org-1", name: "NumFOCUS", verified_owners: ["numfocus"] }),
    ]
    const registeredRepositories = [
      registered({ organization_id: "org-1", github_owner: "numpy", github_repo: "numpy" }),
    ]
    const repositories = [
      repository({ id: "repo-1", owner: "numpy", name: "numpy" }),
      repository({ id: "repo-2", owner: "numfocus", name: "other-repo" }),
      repository({ id: "repo-3", owner: "personal", name: "notes" }),
    ]
    const grouped = groupOrganizationActivity({
      repositories,
      pullRequests: [
        { repository_id: "repo-1", state: "open", is_merged: false },
        { repository_id: "repo-2", state: "closed", is_merged: true },
        { repository_id: "repo-3", state: "closed", is_merged: false },
      ],
      organizations,
      registeredRepositories,
    })

    expect(grouped).toEqual([
      {
        key: "gsoc:org-1",
        name: "NumFOCUS",
        kind: "gsoc",
        repositoryCount: 2,
        pullRequestCount: 2,
        mergedPullRequestCount: 1,
        openPullRequestCount: 1,
      },
      {
        key: "other:personal",
        name: "personal",
        kind: "other",
        repositoryCount: 1,
        pullRequestCount: 1,
        mergedPullRequestCount: 0,
        openPullRequestCount: 0,
      },
    ])
  })

  it("uses the latest stored GitHub timestamp as last activity", () => {
    expect(
      lastGithubActivityAt(
        [{ created_at_github: "2026-12-01T00:00:00.000Z", updated_at_github: "2026-12-03T00:00:00.000Z" }],
        [{ created_at_github: "2026-12-02T00:00:00.000Z", closed_at: "2026-12-04T00:00:00.000Z" }],
        [{ authored_at: "2026-12-05T00:00:00.000Z" }],
      ),
    ).toBe("2026-12-05T00:00:00.000Z")
  })

  it("builds student totals from stored contribution records", () => {
    const stats = studentContributionStats({
      pullRequests: [
        pullRequest({ id: "1", repository_id: "repo-1", state: "open", is_merged: false }),
        pullRequest({ id: "2", repository_id: "repo-1", state: "closed", is_merged: true }),
      ],
      issues: [
        {
          state: "open",
          created_at_github: "2026-12-01T00:00:00.000Z",
          closed_at: null,
        },
        {
          state: "closed",
          created_at_github: "2026-12-02T00:00:00.000Z",
          closed_at: "2026-12-03T00:00:00.000Z",
        },
      ],
      commits: [{ authored_at: "2026-12-04T00:00:00.000Z" }],
      repositories: [repository({ id: "repo-1", owner: "personal", name: "notes" })],
      organizations: [],
      registeredRepositories: [],
    })

    expect(stats.totalPullRequests).toBe(2)
    expect(stats.openPullRequests).toBe(1)
    expect(stats.mergedPullRequests).toBe(1)
    expect(stats.totalIssues).toBe(2)
    expect(stats.closedIssues).toBe(1)
    expect(stats.totalCommits).toBe(1)
    expect(stats.organizationCount).toBe(1)
  })

  it("does not treat merged or closed GitHub state as a mentor review", () => {
    const summary = reviewSummaryForOpenPullRequests([
      { state: "open", is_merged: false, mentorReview: null },
      { state: "closed", is_merged: true, mentorReview: { status: true } },
      { state: "open", is_merged: false, mentorReview: { status: true } },
    ])
    expect(summary).toEqual({
      openPullRequests: 2,
      reviewedPullRequests: 1,
      pendingPullRequests: 1,
      completionPercent: 50,
    })
  })

  it("counts reviewed pull requests across open, merged, and closed states", () => {
    expect(
      reviewedPullRequestCount([
        { mentorReview: null },
        { mentorReview: { status: true } },
        { mentorReview: { status: false } },
        { mentorReview: { status: true } },
      ]),
    ).toBe(2)
  })

  it("sorts open pending pull requests ahead of reviewed and closed ones", () => {
    const rows = [
      {
        id: "closed",
        state: "closed" as const,
        is_merged: false,
        updated_at_github: "2026-12-12T00:00:00.000Z",
        created_at_github: "2026-12-01T00:00:00.000Z",
        mentorReview: null,
      },
      {
        id: "reviewed-open",
        state: "open" as const,
        is_merged: false,
        updated_at_github: "2026-12-11T00:00:00.000Z",
        created_at_github: "2026-12-01T00:00:00.000Z",
        mentorReview: { status: true },
      },
      {
        id: "pending-open",
        state: "open" as const,
        is_merged: false,
        updated_at_github: "2026-12-10T00:00:00.000Z",
        created_at_github: "2026-12-01T00:00:00.000Z",
        mentorReview: null,
      },
    ]
    expect(sortPullRequestsForReview(rows).map((row) => row.id)).toEqual([
      "pending-open",
      "reviewed-open",
      "closed",
    ])
    expect(filterPullRequestsByReviewStatus(rows, "awaiting").map((row) => row.id)).toEqual([
      "closed",
      "pending-open",
    ])
  })

  it("describes how long a pull request has been open", () => {
    expect(formatDaysOpen("2026-12-22T00:00:00.000Z", new Date("2026-12-22T12:00:00.000Z"))).toBe(
      "Opened today",
    )
    expect(formatDaysOpen("2026-12-21T00:00:00.000Z", new Date("2026-12-22T00:00:00.000Z"))).toBe(
      "Open for 1 day",
    )
  })
})
