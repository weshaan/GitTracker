import type { DailySnapshot, PullRequest, Review, StudentSyncState } from "@/types/database"
import type { DateRange } from "@/lib/dates"
import { isDateInRange } from "@/lib/dates"

export type SnapshotTotals = {
  prsCreated: number
  prsMerged: number
  prsClosed: number
  issuesCreated: number
  issuesClosed: number
  commits: number
  reviewsGiven: number
  reviewsReceived: number
  totalActivity: number
}

export type ContributionStatus =
  | "unsynced"
  | "sync_failed"
  | "none"
  | "low"
  | "moderate"
  | "high"

export const CONTRIBUTION_STATUS_HELP =
  "Status uses snapshot total_activity in the selected UTC date range. Unsynced means no successful GitHub sync yet. None = 0, Low = 1–9, Moderate = 10–29, High = 30+."

export function emptyTotals(): SnapshotTotals {
  return {
    prsCreated: 0,
    prsMerged: 0,
    prsClosed: 0,
    issuesCreated: 0,
    issuesClosed: 0,
    commits: 0,
    reviewsGiven: 0,
    reviewsReceived: 0,
    totalActivity: 0,
  }
}

export function sumSnapshots(rows: DailySnapshot[]): SnapshotTotals {
  return rows.reduce<SnapshotTotals>((totals, row) => {
    totals.prsCreated += row.prs_created
    totals.prsMerged += row.prs_merged
    totals.prsClosed += row.prs_closed
    totals.issuesCreated += row.issues_created
    totals.issuesClosed += row.issues_closed
    totals.commits += row.commits
    totals.reviewsGiven += row.reviews_given
    totals.reviewsReceived += row.reviews_received
    totals.totalActivity += row.total_activity
    return totals
  }, emptyTotals())
}

export function snapshotsInRange(rows: DailySnapshot[], range: DateRange): DailySnapshot[] {
  return rows.filter((row) => isDateInRange(row.date, range))
}

export function classifyPullRequest(pr: Pick<PullRequest, "state" | "is_merged">): "open" | "merged" | "closed" {
  if (pr.is_merged) {
    return "merged"
  }
  if (pr.state === "closed") {
    return "closed"
  }
  return "open"
}

export function countReviewsGiven(reviews: Review[], studentId: string, range?: DateRange): number {
  return reviews.filter((review) => {
    if (review.reviewer_student_id !== studentId) {
      return false
    }
    return range ? isDateInRange(review.submitted_at, range) : true
  }).length
}

export function countReviewsReceived(
  reviews: Review[],
  studentId: string,
  authoredPrIds: Set<string>,
  range?: DateRange,
): number {
  return reviews.filter((review) => {
    if (!authoredPrIds.has(review.pull_request_id)) {
      return false
    }
    if (review.reviewer_student_id === studentId) {
      return false
    }
    return range ? isDateInRange(review.submitted_at, range) : true
  }).length
}

export function contributionStatus(
  syncState: StudentSyncState | null | undefined,
  totalActivity: number,
): ContributionStatus {
  if (!syncState?.last_successful_sync_at) {
    return syncState?.status === "failed" ? "sync_failed" : "unsynced"
  }
  if (totalActivity <= 0) {
    return "none"
  }
  if (totalActivity < 10) {
    return "low"
  }
  if (totalActivity < 30) {
    return "moderate"
  }
  return "high"
}

export function statusLabel(status: ContributionStatus): string {
  switch (status) {
    case "unsynced":
      return "Not synchronized"
    case "sync_failed":
      return "Sync failed"
    case "none":
      return "No activity"
    case "low":
      return "Low"
    case "moderate":
      return "Moderate"
    case "high":
      return "High"
  }
}

export function periodChange(current: number, previous: number | null): string | null {
  if (previous === null) {
    return null
  }
  const delta = current - previous
  if (delta === 0) {
    return "No change vs previous period"
  }
  const sign = delta > 0 ? "+" : ""
  return `${sign}${delta} vs previous period`
}

export function comparisonHint(
  current: number,
  previous: number | null,
  previousHasData: boolean,
): string | null {
  if (previous === null) {
    return "All-time totals have no previous period."
  }
  if (!previousHasData) {
    return "Previous period has no snapshot data."
  }
  return periodChange(current, previous)
}

export function uniqueCommitKey(repositoryId: string, sha: string): string {
  return `${repositoryId}:${sha}`
}
