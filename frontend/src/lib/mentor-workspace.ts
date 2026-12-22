import { classifyPullRequest } from "@/lib/metrics"
import {
  canonicalRepositoryIdentity,
  normalizeGithubOwner,
  repositoryIdentity,
} from "@/lib/gsoc-github"
import type {
  Commit,
  GsocOrganization,
  GsocRepository,
  Issue,
  PullRequest,
  Repository,
} from "@/types/database"

export type PullRequestFilter = "all" | "open" | "merged" | "closed"
export type ReviewStatusFilter = "all" | "awaiting" | "reviewed"

export type MentorPrReviewSummary = {
  openPullRequests: number
  reviewedPullRequests: number
  pendingPullRequests: number
  completionPercent: number | null
}

export type OrganizationKind = "gsoc" | "other"

export type OrganizationActivity = {
  key: string
  name: string
  kind: OrganizationKind
  repositoryCount: number
  pullRequestCount: number
  mergedPullRequestCount: number
  openPullRequestCount: number
}

export type StudentContributionStats = {
  totalPullRequests: number
  openPullRequests: number
  mergedPullRequests: number
  closedPullRequests: number
  totalIssues: number
  openIssues: number
  closedIssues: number
  totalCommits: number
  organizationCount: number
  lastActivityAt: string | null
}

export type MentorActivityEvent = {
  id: string
  type: "pull_request" | "issue" | "commit"
  title: string
  repository: string
  occurredAt: string
  htmlUrl: string | null
}

const ALL_TIME_RANGE = { preset: "all" as const, start: null, end: null }

export function lifetimeRange() {
  return ALL_TIME_RANGE
}

export function latestTimestamp(values: Array<string | null | undefined>): string | null {
  let latest: string | null = null
  for (const value of values) {
    if (!value) {
      continue
    }
    if (!latest || value > latest) {
      latest = value
    }
  }
  return latest
}

export function lastGithubActivityAt(
  pullRequests: Array<Pick<PullRequest, "updated_at_github" | "created_at_github">>,
  issues: Array<Pick<Issue, "created_at_github" | "closed_at">>,
  commits: Array<Pick<Commit, "authored_at">>,
): string | null {
  return latestTimestamp([
    ...pullRequests.flatMap((row) => [row.updated_at_github, row.created_at_github]),
    ...issues.flatMap((row) => [row.created_at_github, row.closed_at]),
    ...commits.map((row) => row.authored_at),
  ])
}

export function countPullRequestStates(pullRequests: Array<Pick<PullRequest, "state" | "is_merged">>): {
  total: number
  open: number
  merged: number
  closed: number
} {
  const counts = { total: pullRequests.length, open: 0, merged: 0, closed: 0 }
  for (const pullRequest of pullRequests) {
    counts[classifyPullRequest(pullRequest)] += 1
  }
  return counts
}

export function filterPullRequests<T extends Pick<PullRequest, "state" | "is_merged">>(
  pullRequests: T[],
  filter: PullRequestFilter,
): T[] {
  if (filter === "all") {
    return pullRequests
  }
  return pullRequests.filter((pullRequest) => classifyPullRequest(pullRequest) === filter)
}

export function sortPullRequestsByRecentActivity<T extends Pick<PullRequest, "updated_at_github" | "created_at_github">>(
  pullRequests: T[],
): T[] {
  return [...pullRequests].sort((left, right) => {
    const leftTime = left.updated_at_github || left.created_at_github
    const rightTime = right.updated_at_github || right.created_at_github
    return rightTime.localeCompare(leftTime)
  })
}

export function isPullRequestReviewed(review: { status: boolean } | null | undefined): boolean {
  return review?.status === true
}

export function filterPullRequestsByReviewStatus<T extends { mentorReview?: { status: boolean } | null }>(
  pullRequests: T[],
  filter: ReviewStatusFilter,
): T[] {
  if (filter === "all") {
    return pullRequests
  }
  return pullRequests.filter((pullRequest) =>
    filter === "reviewed" ? isPullRequestReviewed(pullRequest.mentorReview) : !isPullRequestReviewed(pullRequest.mentorReview),
  )
}

export function sortPullRequestsForReview<
  T extends Pick<PullRequest, "state" | "is_merged" | "updated_at_github" | "created_at_github"> & {
    mentorReview?: { status: boolean } | null
  },
>(pullRequests: T[]): T[] {
  return [...pullRequests].sort((left, right) => {
    const leftOpen = classifyPullRequest(left) === "open" ? 0 : 1
    const rightOpen = classifyPullRequest(right) === "open" ? 0 : 1
    if (leftOpen !== rightOpen) {
      return leftOpen - rightOpen
    }
    const leftPending = isPullRequestReviewed(left.mentorReview) ? 1 : 0
    const rightPending = isPullRequestReviewed(right.mentorReview) ? 1 : 0
    if (leftPending !== rightPending) {
      return leftPending - rightPending
    }
    const leftTime = left.updated_at_github || left.created_at_github
    const rightTime = right.updated_at_github || right.created_at_github
    return rightTime.localeCompare(leftTime)
  })
}

export function reviewSummaryForOpenPullRequests(
  pullRequests: Array<Pick<PullRequest, "state" | "is_merged"> & { mentorReview?: { status: boolean } | null }>,
): MentorPrReviewSummary {
  const open = pullRequests.filter((pullRequest) => classifyPullRequest(pullRequest) === "open")
  const reviewed = open.filter((pullRequest) => isPullRequestReviewed(pullRequest.mentorReview)).length
  const pending = open.length - reviewed
  return {
    openPullRequests: open.length,
    reviewedPullRequests: reviewed,
    pendingPullRequests: pending,
    completionPercent: open.length === 0 ? null : Math.round((reviewed / open.length) * 100),
  }
}

export function daysOpen(createdAt: string, now = new Date()): number {
  const created = Date.parse(createdAt)
  if (Number.isNaN(created)) {
    return 0
  }
  return Math.max(0, Math.floor((now.getTime() - created) / 86_400_000))
}

export function formatDaysOpen(createdAt: string, now = new Date()): string {
  const days = daysOpen(createdAt, now)
  if (days === 0) {
    return "Opened today"
  }
  return days === 1 ? "Open for 1 day" : `Open for ${days} days`
}

export function reviewActionLabel(action: "marked_reviewed" | "marked_pending"): string {
  return action === "marked_reviewed" ? "Marked reviewed" : "Marked pending"
}

function organizationForRepository(
  repository: Pick<Repository, "owner" | "name" | "full_name">,
  organizations: GsocOrganization[],
  registeredRepositories: GsocRepository[],
): { key: string; name: string; kind: OrganizationKind } {
  const identity = canonicalRepositoryIdentity(repository)
  const owner = repository.owner?.trim()
    ? normalizeGithubOwner(repository.owner)
    : identity?.split("/")[0] ?? ""

  const visibleRegistered = registeredRepositories.filter((row) => !row.admin_removed)
  const registered = identity
    ? visibleRegistered.find(
        (row) => repositoryIdentity(row.github_owner, row.github_repo) === identity,
      )
    : undefined
  if (registered) {
    const organization = organizations.find((row) => row.id === registered.organization_id)
    if (organization) {
      return { key: `gsoc:${organization.id}`, name: organization.name, kind: "gsoc" }
    }
  }

  if (owner) {
    const verified = organizations
      .filter((organization) =>
        (organization.verified_owners ?? []).some((value) => normalizeGithubOwner(value) === owner),
      )
      .sort((left, right) => left.name.localeCompare(right.name))[0]
    if (verified) {
      return { key: `gsoc:${verified.id}`, name: verified.name, kind: "gsoc" }
    }
  }

  const fallbackName = repository.owner?.trim() || owner || "Unknown owner"
  return { key: `other:${owner || fallbackName.toLowerCase()}`, name: fallbackName, kind: "other" }
}

export function groupOrganizationActivity(options: {
  repositories: Repository[]
  pullRequests: Array<Pick<PullRequest, "repository_id" | "state" | "is_merged">>
  organizations: GsocOrganization[]
  registeredRepositories: GsocRepository[]
}): OrganizationActivity[] {
  const groups = new Map<
    string,
    OrganizationActivity & { repositoryIds: Set<string> }
  >()

  for (const repository of options.repositories) {
    const organization = organizationForRepository(
      repository,
      options.organizations,
      options.registeredRepositories,
    )
    const current = groups.get(organization.key) ?? {
      key: organization.key,
      name: organization.name,
      kind: organization.kind,
      repositoryCount: 0,
      pullRequestCount: 0,
      mergedPullRequestCount: 0,
      openPullRequestCount: 0,
      repositoryIds: new Set<string>(),
    }
    current.repositoryIds.add(repository.id)
    groups.set(organization.key, current)
  }

  const repositoryGroup = new Map<string, string>()
  for (const group of groups.values()) {
    for (const repositoryId of group.repositoryIds) {
      repositoryGroup.set(repositoryId, group.key)
    }
  }

  for (const pullRequest of options.pullRequests) {
    const groupKey = repositoryGroup.get(pullRequest.repository_id)
    if (!groupKey) {
      continue
    }
    const group = groups.get(groupKey)
    if (!group) {
      continue
    }
    group.pullRequestCount += 1
    const classification = classifyPullRequest(pullRequest)
    if (classification === "merged") {
      group.mergedPullRequestCount += 1
    } else if (classification === "open") {
      group.openPullRequestCount += 1
    }
  }

  return [...groups.values()]
    .map(({ repositoryIds, ...group }) => ({
      ...group,
      repositoryCount: repositoryIds.size,
    }))
    .sort((left, right) => {
      if (left.kind !== right.kind) {
        return left.kind === "gsoc" ? -1 : 1
      }
      return left.name.localeCompare(right.name)
    })
}

export function organizationCountForRepositories(
  repositories: Repository[],
  organizations: GsocOrganization[],
  registeredRepositories: GsocRepository[],
): number {
  return groupOrganizationActivity({
    repositories,
    pullRequests: [],
    organizations,
    registeredRepositories,
  }).length
}

export function studentContributionStats(options: {
  pullRequests: Array<Pick<PullRequest, "state" | "is_merged" | "updated_at_github" | "created_at_github" | "repository_id">>
  issues: Array<Pick<Issue, "state" | "created_at_github" | "closed_at">>
  commits: Array<Pick<Commit, "authored_at">>
  repositories: Repository[]
  organizations: GsocOrganization[]
  registeredRepositories: GsocRepository[]
}): StudentContributionStats {
  const pullRequests = countPullRequestStates(options.pullRequests)
  return {
    totalPullRequests: pullRequests.total,
    openPullRequests: pullRequests.open,
    mergedPullRequests: pullRequests.merged,
    closedPullRequests: pullRequests.closed,
    totalIssues: options.issues.length,
    openIssues: options.issues.filter((issue) => issue.state === "open").length,
    closedIssues: options.issues.filter((issue) => issue.state === "closed").length,
    totalCommits: options.commits.length,
    organizationCount: organizationCountForRepositories(
      options.repositories,
      options.organizations,
      options.registeredRepositories,
    ),
    lastActivityAt: lastGithubActivityAt(options.pullRequests, options.issues, options.commits),
  }
}

export function recentMentorActivity(options: {
  pullRequests: PullRequest[]
  issues: Issue[]
  commits: Commit[]
  limit?: number
}): MentorActivityEvent[] {
  const events: MentorActivityEvent[] = [
    ...options.pullRequests.map((row) => ({
      id: `pr-${row.id}`,
      type: "pull_request" as const,
      title: row.title,
      repository: row.repositories?.full_name ?? "Unknown repository",
      occurredAt: row.updated_at_github || row.created_at_github,
      htmlUrl: row.html_url,
    })),
    ...options.issues.map((row) => ({
      id: `issue-${row.id}`,
      type: "issue" as const,
      title: row.title,
      repository: row.repositories?.full_name ?? "Unknown repository",
      occurredAt: row.closed_at || row.created_at_github,
      htmlUrl: row.html_url,
    })),
    ...options.commits.map((row) => ({
      id: `commit-${row.id}`,
      type: "commit" as const,
      title: row.message.split("\n")[0] || row.github_sha.slice(0, 7),
      repository: row.repositories?.full_name ?? "Unknown repository",
      occurredAt: row.authored_at,
      htmlUrl: row.html_url,
    })),
  ]

  return events
    .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))
    .slice(0, options.limit ?? 8)
}
