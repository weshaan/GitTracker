import { describe, expect, it } from "vitest"

import {
  filterAdminDashboardMentorRows,
  sortAdminDashboardMentorRows,
} from "@/lib/admin-dashboard-mentors"
import type { AdminDashboardMentorRow } from "@/services/admin-dashboard-mentors"
import type { MentorProfile } from "@/types/mentors"

function mentor(id: string, name: string, active = true): MentorProfile {
  return {
    id,
    user_id: `user-${id}`,
    full_name: name,
    github_username: null,
    email: `${id}@example.com`,
    is_active: active,
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    assigned_student_count: 0,
    assigned_organization_count: 0,
  }
}

function row(
  mentorProfile: MentorProfile,
  overrides: Partial<Omit<AdminDashboardMentorRow, "mentor">> = {},
): AdminDashboardMentorRow {
  return {
    mentor: mentorProfile,
    assignedOrganizationCount: 1,
    studentCount: 2,
    meetsTaken: 3,
    totalPullRequests: 10,
    reviewedPullRequests: 6,
    pendingPullRequests: 4,
    noteCount: 5,
    goalCount: 7,
    lastMentoringActivity: "2026-12-20T00:00:00.000Z",
    ...overrides,
  }
}

describe("admin dashboard mentor rows", () => {
  it("filters mentors by search and active status", () => {
    const rows = [
      row(mentor("m1", "Ansh Kumar", true)),
      row(mentor("m2", "Eshaan Verma", false)),
    ]

    expect(
      filterAdminDashboardMentorRows(rows, { search: "ansh", active: "all" }).map((item) => item.mentor.id),
    ).toEqual(["m1"])
    expect(
      filterAdminDashboardMentorRows(rows, { search: "", active: "active" }).map((item) => item.mentor.id),
    ).toEqual(["m1"])
    expect(
      filterAdminDashboardMentorRows(rows, { search: "example.com", active: "inactive" }).map(
        (item) => item.mentor.id,
      ),
    ).toEqual(["m2"])
  })

  it("sorts mentors by mentoring metrics", () => {
    const rows = [
      row(mentor("m1", "Alpha"), { pendingPullRequests: 2 }),
      row(mentor("m2", "Beta"), { pendingPullRequests: 8 }),
    ]

    expect(
      sortAdminDashboardMentorRows(rows, "pendingPrs", "desc").map((item) => item.mentor.id),
    ).toEqual(["m2", "m1"])
    expect(
      sortAdminDashboardMentorRows(rows, "name", "asc").map((item) => item.mentor.full_name),
    ).toEqual(["Alpha", "Beta"])
  })
})