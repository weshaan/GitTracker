import { describe, expect, it } from "vitest"

import { uniqueAdminMentorStudents } from "@/services/mentor-organization-workspace"

describe("uniqueAdminMentorStudents", () => {
  it("merges the same student across assigned organizations", () => {
    expect(
      uniqueAdminMentorStudents([
        {
          organizationId: "org-1",
          organizationName: "NumFOCUS",
          studentCount: 1,
          openPullRequests: 1,
          reviewedPullRequests: 0,
          pendingPullRequests: 1,
          mergedPullRequests: 0,
          noteCount: 0,
          meetingCount: 0,
          goalsCreated: 0,
          goalsCompleted: 0,
          goalsPending: 0,
          goalsOverdue: 0,
          lastMentoringActivity: null,
          students: [
            {
              studentId: "student-1",
              studentName: "Ada Lovelace",
              githubUsername: "adalovelace",
              avatarUrl: null,
              openPullRequests: 1,
              reviewedPullRequests: 0,
              pendingPullRequests: 1,
              mergedPullRequests: 1,
              lastActivityAt: "2026-12-10T00:00:00.000Z",
            },
          ],
        },
        {
          organizationId: "org-2",
          organizationName: "Python",
          studentCount: 1,
          openPullRequests: 2,
          reviewedPullRequests: 0,
          pendingPullRequests: 2,
          mergedPullRequests: 0,
          noteCount: 0,
          meetingCount: 0,
          goalsCreated: 0,
          goalsCompleted: 0,
          goalsPending: 0,
          goalsOverdue: 0,
          lastMentoringActivity: null,
          students: [
            {
              studentId: "student-1",
              studentName: "Ada Lovelace",
              githubUsername: "adalovelace",
              avatarUrl: null,
              openPullRequests: 2,
              reviewedPullRequests: 0,
              pendingPullRequests: 2,
              mergedPullRequests: 1,
              lastActivityAt: "2026-12-12T00:00:00.000Z",
            },
          ],
        },
      ]),
    ).toEqual([
      {
        studentId: "student-1",
        studentName: "Ada Lovelace",
        githubUsername: "adalovelace",
        avatarUrl: null,
        organizationNames: ["NumFOCUS", "Python"],
        openPullRequests: 3,
        mergedPullRequests: 2,
        lastActivityAt: "2026-12-12T00:00:00.000Z",
      },
    ])
  })
})
