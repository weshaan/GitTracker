import { classifyPullRequest, emptyTotals, type SnapshotTotals } from "@/lib/metrics"
import type { TrendPoint } from "@/lib/charts"
import { emptyTrendPoint } from "@/lib/charts"
import { eachUtcDate, type DateRange } from "@/lib/dates"
import type { Commit, Issue, PullRequest, Review } from "@/types/database"

export function totalsFromRecords(input: {
  pullRequests: PullRequest[]
  issues: Issue[]
  commits: Commit[]
  reviews: Review[]
}): SnapshotTotals {
  const totals = emptyTotals()
  totals.prsCreated = input.pullRequests.length
  totals.prsMerged = input.pullRequests.filter((row) => classifyPullRequest(row) === "merged").length
  totals.prsClosed = input.pullRequests.filter((row) => classifyPullRequest(row) === "closed").length
  totals.issuesCreated = input.issues.length
  totals.issuesClosed = input.issues.filter((row) => row.state === "closed").length
  totals.commits = input.commits.length
  totals.reviewsGiven = input.reviews.length
  totals.totalActivity =
    totals.prsCreated +
    totals.prsMerged +
    totals.prsClosed +
    totals.issuesCreated +
    totals.issuesClosed +
    totals.commits +
    totals.reviewsGiven
  return totals
}

export function trendsFromRecords(
  input: {
    pullRequests: PullRequest[]
    issues: Issue[]
    commits: Commit[]
    reviews: Review[]
  },
  range: DateRange,
): TrendPoint[] {
  const byDate = new Map<string, TrendPoint>()

  const bump = (date: string | null | undefined, field: keyof Omit<TrendPoint, "date" | "activity">) => {
    if (!date) {
      return
    }
    const day = date.slice(0, 10)
    const current = byDate.get(day) ?? emptyTrendPoint(day)
    current[field] += 1
    current.activity += 1
    byDate.set(day, current)
  }

  for (const pullRequest of input.pullRequests) {
    bump(pullRequest.created_at_github, "prsCreated")
    if (pullRequest.is_merged) {
      bump(pullRequest.merged_at, "prsMerged")
    }
  }
  for (const issue of input.issues) {
    bump(issue.created_at_github, "issuesCreated")
    if (issue.state === "closed") {
      bump(issue.closed_at, "issuesClosed")
    }
  }
  for (const commit of input.commits) {
    bump(commit.authored_at, "commits")
  }
  for (const review of input.reviews) {
    bump(review.submitted_at, "reviewsGiven")
  }

  if (range.start && range.end) {
    return eachUtcDate(range.start, range.end).map((date) => byDate.get(date) ?? emptyTrendPoint(date))
  }
  return [...byDate.values()].sort((left, right) => left.date.localeCompare(right.date))
}
