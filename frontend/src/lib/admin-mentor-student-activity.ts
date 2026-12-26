import { mentoringSummary, sortNotesNewestFirst } from "@/lib/mentor-mentoring"
import {
  latestTimestamp,
  reviewedPullRequestCount,
  sortPullRequestsForReview,
} from "@/lib/mentor-workspace"
import type { MentorStudentWorkspace } from "@/services/mentor-workspace"

export const ALL_ORG_ACTIVITY = "all"

export type AdminMentorStudentWorkspace = MentorStudentWorkspace & {
  organizationId: string
  organizationName: string
}

function uniqueById<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>()
  const unique: T[] = []
  for (const row of rows) {
    if (seen.has(row.id)) {
      continue
    }
    seen.add(row.id)
    unique.push(row)
  }
  return unique
}

export function sortAdminMentorStudentWorkspaces(
  workspaces: AdminMentorStudentWorkspace[],
): AdminMentorStudentWorkspace[] {
  return [...workspaces].sort((left, right) =>
    (left.organizationName || "Organization").localeCompare(right.organizationName || "Organization"),
  )
}

export function combineAdminMentorStudentWorkspaces(
  workspaces: AdminMentorStudentWorkspace[],
): AdminMentorStudentWorkspace {
  const first = workspaces[0]
  if (!first) {
    throw new Error("No mentor student activity to combine.")
  }
  if (workspaces.length === 1) {
    return first
  }

  const pullRequests = sortPullRequestsForReview(
    uniqueById(workspaces.flatMap((workspace) => workspace.pullRequests)),
  )
  const issues = uniqueById(workspaces.flatMap((workspace) => workspace.issues)).sort((left, right) =>
    right.created_at_github.localeCompare(left.created_at_github),
  )
  const commits = uniqueById(workspaces.flatMap((workspace) => workspace.commits)).sort((left, right) =>
    right.authored_at.localeCompare(left.authored_at),
  )
  const notes = sortNotesNewestFirst(uniqueById(workspaces.flatMap((workspace) => workspace.notes)))
  const goals = uniqueById(workspaces.flatMap((workspace) => workspace.goals))
  const organizations = [
    ...new Map(
      workspaces.flatMap((workspace) => workspace.organizations).map((organization) => [
        organization.key,
        organization,
      ]),
    ).values(),
  ]
  const recentActivity = uniqueById(workspaces.flatMap((workspace) => workspace.recentActivity))
    .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))
    .slice(0, 8)

  return {
    student: first.student,
    organizationId: ALL_ORG_ACTIVITY,
    organizationName: "all organizations",
    stats: {
      totalPullRequests: workspaces.reduce((total, workspace) => total + workspace.stats.totalPullRequests, 0),
      openPullRequests: workspaces.reduce((total, workspace) => total + workspace.stats.openPullRequests, 0),
      mergedPullRequests: workspaces.reduce((total, workspace) => total + workspace.stats.mergedPullRequests, 0),
      closedPullRequests: workspaces.reduce((total, workspace) => total + workspace.stats.closedPullRequests, 0),
      totalIssues: workspaces.reduce((total, workspace) => total + workspace.stats.totalIssues, 0),
      openIssues: workspaces.reduce((total, workspace) => total + workspace.stats.openIssues, 0),
      closedIssues: workspaces.reduce((total, workspace) => total + workspace.stats.closedIssues, 0),
      totalCommits: workspaces.reduce((total, workspace) => total + workspace.stats.totalCommits, 0),
      organizationCount: workspaces.length,
      lastActivityAt: latestTimestamp(workspaces.map((workspace) => workspace.stats.lastActivityAt)),
    },
    organizations,
    pullRequests,
    issues,
    commits,
    recentActivity,
    notes,
    goals,
    mentoringSummary: {
      ...mentoringSummary(notes, goals),
      reviewedPullRequests: reviewedPullRequestCount(pullRequests),
    },
  }
}

export function selectAdminMentorStudentWorkspace(
  workspaces: AdminMentorStudentWorkspace[],
  scope: string,
): AdminMentorStudentWorkspace {
  if (scope !== ALL_ORG_ACTIVITY) {
    const selected = workspaces.find((workspace) => workspace.organizationId === scope)
    if (selected) {
      return selected
    }
  }
  return combineAdminMentorStudentWorkspaces(workspaces)
}
