import type { ActivityEvent } from "@/lib/activity"
import { mergeActivityEvents } from "@/lib/activity"
import type { DateRange } from "@/lib/dates"
import { studentDisplayName } from "@/lib/students"
import { listCommits, listIssues, listPullRequests, listReviewsGiven } from "@/services/contributions"
import type { StudentWithRelations } from "@/types/database"

const FETCH_LIMIT = 100

export async function listRecentActivity(options: {
  students: StudentWithRelations[]
  range: DateRange
  repositoryId: string
  repositoryIds?: string[]
  contributionType: ActivityEvent["type"] | "all"
}): Promise<ActivityEvent[]> {
  const studentIds = options.students.map((student) => student.id)
  const byId = new Map(options.students.map((student) => [student.id, student]))
  const query = {
    studentIds,
    repositoryId: options.repositoryId,
    repositoryIds: options.repositoryIds,
    range: options.range,
    page: 1,
    pageSize: FETCH_LIMIT,
  }

  const [pullRequests, issues, commits, reviews] = await Promise.all([
    options.contributionType === "all" || options.contributionType === "pull_request"
      ? listPullRequests(query)
      : Promise.resolve({ rows: [], total: 0 }),
    options.contributionType === "all" || options.contributionType === "issue"
      ? listIssues(query)
      : Promise.resolve({ rows: [], total: 0 }),
    options.contributionType === "all" || options.contributionType === "commit"
      ? listCommits(query)
      : Promise.resolve({ rows: [], total: 0 }),
    options.contributionType === "all" || options.contributionType === "review"
      ? listReviewsGiven(query)
      : Promise.resolve({ rows: [], total: 0 }),
  ])

  const events: ActivityEvent[] = [
    ...pullRequests.rows.map((row) => {
      const student = row.student_id ? byId.get(row.student_id) : undefined
      return {
        id: `pr-${row.id}`,
        studentId: row.student_id,
        studentName: student ? studentDisplayName(student) : "Unknown student",
        githubUsername: student?.github_username ?? "",
        type: "pull_request" as const,
        repository: row.repositories?.full_name ?? "Unknown repository",
        repositoryUrl: row.repositories?.html_url ?? null,
        title: row.title,
        occurredAt: row.created_at_github,
        htmlUrl: row.html_url,
      }
    }),
    ...issues.rows.map((row) => {
      const student = byId.get(row.student_id)
      return {
        id: `issue-${row.id}`,
        studentId: row.student_id,
        studentName: student ? studentDisplayName(student) : "Unknown student",
        githubUsername: student?.github_username ?? "",
        type: "issue" as const,
        repository: row.repositories?.full_name ?? "Unknown repository",
        repositoryUrl: row.repositories?.html_url ?? null,
        title: row.title,
        occurredAt: row.created_at_github,
        htmlUrl: row.html_url,
      }
    }),
    ...commits.rows.map((row) => {
      const student = byId.get(row.student_id)
      return {
        id: `commit-${row.id}`,
        studentId: row.student_id,
        studentName: student ? studentDisplayName(student) : "Unknown student",
        githubUsername: student?.github_username ?? "",
        type: "commit" as const,
        repository: row.repositories?.full_name ?? "Unknown repository",
        repositoryUrl: row.repositories?.html_url ?? null,
        title: row.message.split("\n")[0] ?? row.message,
        occurredAt: row.authored_at,
        htmlUrl: row.html_url,
      }
    }),
    ...reviews.rows.map((row) => {
      const student = row.reviewer_student_id ? byId.get(row.reviewer_student_id) : undefined
      return {
        id: `review-${row.id}`,
        studentId: row.reviewer_student_id,
        studentName: student ? studentDisplayName(student) : "Unknown student",
        githubUsername: student?.github_username ?? "",
        type: "review" as const,
        repository: row.pull_requests?.repositories?.full_name ?? "Unknown repository",
        repositoryUrl: row.pull_requests?.repositories?.html_url ?? null,
        title: row.pull_requests?.title ?? "Review",
        occurredAt: row.submitted_at ?? "",
        htmlUrl: row.html_url ?? row.pull_requests?.html_url ?? null,
      }
    }),
  ]

  return mergeActivityEvents(events.filter((event) => event.occurredAt))
}
