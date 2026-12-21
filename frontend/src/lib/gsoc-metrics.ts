import { contributionStatus } from "@/lib/metrics"
import { totalsFromRecords } from "@/lib/repository-metrics"
import {
  unwrapSyncState,
  type StudentActivityRow,
} from "@/lib/students"
import type { Commit, Issue, PullRequest, Review, StudentWithRelations } from "@/types/database"

export type ContributionRecords = {
  pullRequests: PullRequest[]
  issues: Issue[]
  commits: Commit[]
  reviews: Review[]
}

export function filterRecordsByRepositoryIds(
  records: ContributionRecords,
  repositoryIds: Set<string>,
): ContributionRecords {
  return {
    pullRequests: records.pullRequests.filter((row) => repositoryIds.has(row.repository_id)),
    issues: records.issues.filter((row) => repositoryIds.has(row.repository_id)),
    commits: records.commits.filter((row) => repositoryIds.has(row.repository_id)),
    reviews: records.reviews.filter(
      (row) => row.pull_requests?.repository_id && repositoryIds.has(row.pull_requests.repository_id),
    ),
  }
}

function lastRecordDate(records: ContributionRecords, studentId: string): string | null {
  const dates: string[] = []
  for (const row of records.pullRequests) {
    if (row.student_id === studentId) {
      dates.push(row.created_at_github)
    }
  }
  for (const row of records.issues) {
    if (row.student_id === studentId) {
      dates.push(row.created_at_github)
    }
  }
  for (const row of records.commits) {
    if (row.student_id === studentId) {
      dates.push(row.authored_at)
    }
  }
  for (const row of records.reviews) {
    if (row.reviewer_student_id === studentId && row.submitted_at) {
      dates.push(row.submitted_at)
    }
  }
  return dates.sort().at(-1) ?? null
}

export function buildStudentActivityRowsFromRecords(
  students: StudentWithRelations[],
  records: ContributionRecords,
): StudentActivityRow[] {
  return students.map((student) => {
    const studentRecords: ContributionRecords = {
      pullRequests: records.pullRequests.filter((row) => row.student_id === student.id),
      issues: records.issues.filter((row) => row.student_id === student.id),
      commits: records.commits.filter((row) => row.student_id === student.id),
      reviews: records.reviews.filter((row) => row.reviewer_student_id === student.id),
    }
    const totals = totalsFromRecords(studentRecords)
    const syncState = unwrapSyncState(student.student_sync_states)
    const synced = Boolean(syncState?.last_successful_sync_at)
    return {
      student,
      totals: {
        prsCreated: totals.prsCreated,
        prsMerged: totals.prsMerged,
        issuesCreated: totals.issuesCreated,
        commits: totals.commits,
        reviewsGiven: totals.reviewsGiven,
        totalActivity: totals.totalActivity,
      },
      lastActivity: lastRecordDate(records, student.id),
      status: contributionStatus(syncState, totals.totalActivity),
      synced,
    }
  })
}

export function studentsWithActivity(rows: StudentActivityRow[]): number {
  return rows.filter((row) => row.synced && row.totals.totalActivity > 0).length
}
