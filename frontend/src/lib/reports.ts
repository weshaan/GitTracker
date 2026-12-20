import { toCsv } from "@/lib/csv"
import { classifyPullRequest } from "@/lib/metrics"
import { studentDisplayName, type StudentActivityRow } from "@/lib/students"
import type { Commit, DailySnapshot, Issue, PullRequest, Review, StudentWithRelations } from "@/types/database"

export function studentSummaryCsv(rows: StudentActivityRow[]): string {
  return toCsv(
    [
      "name",
      "github_username",
      "cohort",
      "active",
      "prs_created",
      "prs_merged",
      "issues_created",
      "commits",
      "reviews_given",
      "total_activity",
      "last_activity",
      "contribution_status",
      "synced",
    ],
    rows.map((row) => [
      studentDisplayName(row.student),
      row.student.github_username,
      row.student.cohorts?.name ?? "",
      row.student.is_active,
      row.synced ? row.totals.prsCreated : "",
      row.synced ? row.totals.prsMerged : "",
      row.synced ? row.totals.issuesCreated : "",
      row.synced ? row.totals.commits : "",
      row.synced ? row.totals.reviewsGiven : "",
      row.synced ? row.totals.totalActivity : "",
      row.lastActivity ?? "",
      row.status,
      row.synced,
    ]),
  )
}

export function studentReportCsv(
  _student: StudentWithRelations,
  snapshots: DailySnapshot[],
): string {
  return toCsv(
    [
      "date",
      "prs_created",
      "prs_merged",
      "prs_closed",
      "issues_created",
      "issues_closed",
      "commits",
      "reviews_given",
      "reviews_received",
      "total_activity",
    ],
    snapshots.map((row) => [
      row.date,
      row.prs_created,
      row.prs_merged,
      row.prs_closed,
      row.issues_created,
      row.issues_closed,
      row.commits,
      row.reviews_given,
      row.reviews_received,
      row.total_activity,
    ]),
  )
}

export function cohortSummaryCsv(
  cohortName: string,
  rows: StudentActivityRow[],
): string {
  const totals = rows.reduce(
    (acc, row) => {
      if (!row.synced) {
        acc.unsynced += 1
        return acc
      }
      acc.prsCreated += row.totals.prsCreated
      acc.prsMerged += row.totals.prsMerged
      acc.issuesCreated += row.totals.issuesCreated
      acc.commits += row.totals.commits
      acc.reviewsGiven += row.totals.reviewsGiven
      acc.totalActivity += row.totals.totalActivity
      return acc
    },
    {
      prsCreated: 0,
      prsMerged: 0,
      issuesCreated: 0,
      commits: 0,
      reviewsGiven: 0,
      totalActivity: 0,
      unsynced: 0,
    },
  )

  return toCsv(
    [
      "cohort",
      "students",
      "unsynced_students",
      "prs_created",
      "prs_merged",
      "issues_created",
      "commits",
      "reviews_given",
      "total_activity",
    ],
    [
      [
        cohortName,
        rows.length,
        totals.unsynced,
        totals.prsCreated,
        totals.prsMerged,
        totals.issuesCreated,
        totals.commits,
        totals.reviewsGiven,
        totals.totalActivity,
      ],
    ],
  )
}

export function pullRequestHistoryCsv(rows: PullRequest[], students: StudentWithRelations[]): string {
  const byId = new Map(students.map((student) => [student.id, student]))
  return toCsv(
    [
      "student",
      "github_username",
      "repository",
      "number",
      "title",
      "state",
      "classification",
      "merged",
      "created_at",
      "updated_at",
      "html_url",
    ],
    rows.map((row) => {
      const student = row.student_id ? byId.get(row.student_id) : undefined
      return [
        student ? studentDisplayName(student) : "",
        student?.github_username ?? "",
        row.repositories?.full_name ?? "",
        row.number,
        row.title,
        row.state,
        classifyPullRequest(row),
        row.is_merged,
        row.created_at_github,
        row.updated_at_github,
        row.html_url,
      ]
    }),
  )
}

export function issueHistoryCsv(rows: Issue[], students: StudentWithRelations[]): string {
  const byId = new Map(students.map((student) => [student.id, student]))
  return toCsv(
    [
      "student",
      "github_username",
      "repository",
      "number",
      "title",
      "state",
      "created_at",
      "closed_at",
      "html_url",
    ],
    rows.map((row) => {
      const student = byId.get(row.student_id)
      return [
        student ? studentDisplayName(student) : "",
        student?.github_username ?? "",
        row.repositories?.full_name ?? "",
        row.number,
        row.title,
        row.state,
        row.created_at_github,
        row.closed_at ?? "",
        row.html_url,
      ]
    }),
  )
}

export function contributionActivityCsv(rows: DailySnapshot[], students: StudentWithRelations[]): string {
  const byId = new Map(students.map((student) => [student.id, student]))
  return toCsv(
    [
      "date",
      "student",
      "github_username",
      "prs_created",
      "prs_merged",
      "prs_closed",
      "issues_created",
      "issues_closed",
      "commits",
      "reviews_given",
      "reviews_received",
      "total_activity",
    ],
    rows.map((row) => {
      const student = byId.get(row.student_id)
      return [
        row.date,
        student ? studentDisplayName(student) : "",
        student?.github_username ?? "",
        row.prs_created,
        row.prs_merged,
        row.prs_closed,
        row.issues_created,
        row.issues_closed,
        row.commits,
        row.reviews_given,
        row.reviews_received,
        row.total_activity,
      ]
    }),
  )
}

export function commitHistoryCsv(rows: Commit[]): string {
  return toCsv(
    ["sha", "repository", "message", "authored_at", "html_url"],
    rows.map((row) => [
      row.github_sha,
      row.repositories?.full_name ?? "",
      row.message,
      row.authored_at,
      row.html_url,
    ]),
  )
}

export function reviewHistoryCsv(rows: Review[]): string {
  return toCsv(
    ["pull_request", "repository", "state", "submitted_at", "html_url"],
    rows.map((row) => [
      row.pull_requests?.title ?? "",
      row.pull_requests?.repositories?.full_name ?? "",
      row.state,
      row.submitted_at ?? "",
      row.html_url ?? row.pull_requests?.html_url ?? "",
    ]),
  )
}
