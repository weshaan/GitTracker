import type { ContributionStatus } from "@/lib/metrics"
import { contributionStatus } from "@/lib/metrics"
import type { DailySnapshot, StudentSyncState, StudentWithRelations } from "@/types/database"

export type StudentSortKey =
  | "name"
  | "username"
  | "prs"
  | "merged"
  | "issues"
  | "commits"
  | "reviews"
  | "lastActivity"
  | "enrolled"

export type StudentListFilters = {
  search: string
  cohortId: string
  active: "all" | "active" | "inactive"
  activity: "all" | ContributionStatus
}

export type StudentActivityRow = {
  student: StudentWithRelations
  totals: {
    prsCreated: number
    prsMerged: number
    issuesCreated: number
    commits: number
    reviewsGiven: number
    totalActivity: number
  }
  lastActivity: string | null
  status: ContributionStatus
  synced: boolean
}

export function unwrapSyncState(
  value: StudentWithRelations["student_sync_states"],
): StudentSyncState | null {
  if (!value) {
    return null
  }
  return Array.isArray(value) ? (value[0] ?? null) : value
}

export function studentDisplayName(student: {
  full_name?: string | null
  github_name: string | null
  github_username: string
}): string {
  return student.full_name?.trim() || student.github_name?.trim() || student.github_username
}

export function studentLabelWithUsername(student: {
  full_name?: string | null
  github_name: string | null
  github_username: string
}): string {
  const name = studentDisplayName(student)
  if (name.toLowerCase() === student.github_username.toLowerCase()) {
    return student.github_username
  }
  return `${name} (${student.github_username})`
}

function studentSearchText(student: {
  full_name?: string | null
  github_name: string | null
  github_username: string
}): string {
  return [student.full_name, student.github_name, student.github_username]
    .map((value) => value?.trim().toLowerCase() ?? "")
    .filter(Boolean)
    .join(" ")
}

export function lastActivityDate(snapshots: DailySnapshot[], studentId: string): string | null {
  let latest: string | null = null
  for (const snapshot of snapshots) {
    if (snapshot.student_id !== studentId || snapshot.total_activity <= 0) {
      continue
    }
    if (!latest || snapshot.date > latest) {
      latest = snapshot.date
    }
  }
  return latest
}

export function buildStudentActivityRows(
  students: StudentWithRelations[],
  snapshots: DailySnapshot[],
  lifetimeSnapshots: DailySnapshot[],
): StudentActivityRow[] {
  return students.map((student) => {
    const studentSnapshots = snapshots.filter((row) => row.student_id === student.id)
    const totals = studentSnapshots.reduce(
      (acc, row) => {
        acc.prsCreated += row.prs_created
        acc.prsMerged += row.prs_merged
        acc.issuesCreated += row.issues_created
        acc.commits += row.commits
        acc.reviewsGiven += row.reviews_given
        acc.totalActivity += row.total_activity
        return acc
      },
      {
        prsCreated: 0,
        prsMerged: 0,
        issuesCreated: 0,
        commits: 0,
        reviewsGiven: 0,
        totalActivity: 0,
      },
    )
    const syncState = unwrapSyncState(student.student_sync_states)
    const synced = Boolean(syncState?.last_successful_sync_at)
    return {
      student,
      totals,
      lastActivity: lastActivityDate(lifetimeSnapshots, student.id),
      status: contributionStatus(syncState, totals.totalActivity),
      synced,
    }
  })
}

export function filterStudentRows(
  rows: StudentActivityRow[],
  filters: StudentListFilters,
): StudentActivityRow[] {
  const search = filters.search.trim().toLowerCase()
  return rows.filter((row) => {
    if (filters.cohortId !== "all" && row.student.cohort_id !== filters.cohortId) {
      return false
    }
    if (filters.active === "active" && !row.student.is_active) {
      return false
    }
    if (filters.active === "inactive" && row.student.is_active) {
      return false
    }
    if (filters.activity !== "all" && row.status !== filters.activity) {
      return false
    }
    if (!search) {
      return true
    }
    return studentSearchText(row.student).includes(search)
  })
}

export function sortStudentRows(
  rows: StudentActivityRow[],
  key: StudentSortKey,
  direction: "asc" | "desc",
): StudentActivityRow[] {
  const sorted = [...rows].sort((left, right) => {
    const compare = compareStudentRows(left, right, key)
    return direction === "asc" ? compare : -compare
  })
  return sorted
}

function compareStudentRows(
  left: StudentActivityRow,
  right: StudentActivityRow,
  key: StudentSortKey,
): number {
  switch (key) {
    case "name":
      return studentDisplayName(left.student).localeCompare(studentDisplayName(right.student))
    case "username":
      return left.student.github_username.localeCompare(right.student.github_username)
    case "prs":
      return left.totals.prsCreated - right.totals.prsCreated
    case "merged":
      return left.totals.prsMerged - right.totals.prsMerged
    case "issues":
      return left.totals.issuesCreated - right.totals.issuesCreated
    case "commits":
      return left.totals.commits - right.totals.commits
    case "reviews":
      return left.totals.reviewsGiven - right.totals.reviewsGiven
    case "lastActivity":
      return (left.lastActivity ?? "").localeCompare(right.lastActivity ?? "")
    case "enrolled":
      return left.student.enrolled_at.localeCompare(right.student.enrolled_at)
  }
}

export function metricDisplay(synced: boolean, value: number): string {
  return synced ? String(value) : "—"
}
