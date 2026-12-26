import { describe, expect, it } from "vitest"

import {
  ALL_ORG_ACTIVITY,
  combineAdminMentorStudentWorkspaces,
  selectAdminMentorStudentWorkspace,
  type AdminMentorStudentWorkspace,
} from "@/lib/admin-mentor-student-activity"

function workspace(
  overrides: Partial<AdminMentorStudentWorkspace> &
    Pick<AdminMentorStudentWorkspace, "organizationId" | "organizationName">,
): AdminMentorStudentWorkspace {
  return {
    student: {
      id: "student-1",
      full_name: "Ada Lovelace",
      github_username: "adalovelace",
      github_name: null,
      profile_url: "https://github.com/adalovelace",
      avatar_url: null,
      is_active: true,
      cohort_id: "cohort-1",
      enrolled_at: "2026-01-15T00:00:00.000Z",
      cohorts: null,
      assigned_at: "2026-12-22T00:00:00.000Z",
    },
    stats: {
      totalPullRequests: 1,
      openPullRequests: 1,
      mergedPullRequests: 0,
      closedPullRequests: 0,
      totalIssues: 0,
      openIssues: 0,
      closedIssues: 0,
      totalCommits: 0,
      organizationCount: 1,
      lastActivityAt: "2026-12-10T00:00:00.000Z",
    },
    organizations: [
      {
        key: `gsoc:${overrides.organizationId}`,
        name: overrides.organizationName,
        kind: "gsoc",
        repositoryCount: 1,
        pullRequestCount: 1,
        mergedPullRequestCount: 0,
        openPullRequestCount: 1,
      },
    ],
    pullRequests: [],
    issues: [],
    commits: [],
    recentActivity: [],
    notes: [],
    goals: [],
    mentoringSummary: {
      totalGoals: 0,
      completedGoals: 0,
      pendingGoals: 0,
      overdueGoals: 0,
      reviewedPullRequests: 0,
      totalNotes: 0,
      lastMentoringUpdate: null,
    },
    ...overrides,
  }
}

describe("combineAdminMentorStudentWorkspaces", () => {
  it("adds contribution totals and keeps notes from every organization", () => {
    const combined = combineAdminMentorStudentWorkspaces([
      workspace({
        organizationId: "org-1",
        organizationName: "NumFOCUS",
        notes: [
          {
            id: "note-1",
            mentor_id: "mentor-1",
            student_id: "student-1",
            organization_id: "org-1",
            note_type: "progress",
            title: "NumFOCUS note",
            content: "First org.",
            created_by: "user-1",
            created_at: "2026-12-20T10:00:00.000Z",
            updated_at: "2026-12-20T10:00:00.000Z",
          },
        ],
      }),
      workspace({
        organizationId: "org-2",
        organizationName: "FOSSASIA",
        stats: {
          totalPullRequests: 2,
          openPullRequests: 0,
          mergedPullRequests: 2,
          closedPullRequests: 0,
          totalIssues: 1,
          openIssues: 0,
          closedIssues: 1,
          totalCommits: 3,
          organizationCount: 1,
          lastActivityAt: "2026-12-21T00:00:00.000Z",
        },
        notes: [
          {
            id: "note-2",
            mentor_id: "mentor-1",
            student_id: "student-1",
            organization_id: "org-2",
            note_type: "progress",
            title: "FOSSASIA note",
            content: "Second org.",
            created_by: "user-1",
            created_at: "2026-12-21T10:00:00.000Z",
            updated_at: "2026-12-21T10:00:00.000Z",
          },
        ],
      }),
    ])

    expect(combined.organizationId).toBe(ALL_ORG_ACTIVITY)
    expect(combined.stats.totalPullRequests).toBe(3)
    expect(combined.stats.mergedPullRequests).toBe(2)
    expect(combined.stats.totalIssues).toBe(1)
    expect(combined.stats.totalCommits).toBe(3)
    expect(combined.stats.organizationCount).toBe(2)
    expect(combined.notes.map((note) => note.title)).toEqual(["FOSSASIA note", "NumFOCUS note"])
    expect(combined.organizations.map((organization) => organization.name)).toEqual(["NumFOCUS", "FOSSASIA"])
  })

  it("returns one organization workspace when that organization is selected", () => {
    const workspaces = [
      workspace({ organizationId: "org-1", organizationName: "NumFOCUS" }),
      workspace({ organizationId: "org-2", organizationName: "FOSSASIA" }),
    ]

    expect(selectAdminMentorStudentWorkspace(workspaces, "org-2").organizationName).toBe("FOSSASIA")
    expect(selectAdminMentorStudentWorkspace(workspaces, ALL_ORG_ACTIVITY).organizationName).toBe(
      "all organizations",
    )
  })
})
