import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorDetailPage } from "@/pages/MentorDetailPage"
import { loadAdminMentorOrganizationMonitoring } from "@/services/mentor-organization-workspace"
import { getMentor } from "@/services/mentors"
import { listOrganizationDirectory } from "@/services/organizations"

vi.mock("@/services/mentor-organization-workspace", async () => {
  const actual = await vi.importActual<typeof import("@/services/mentor-organization-workspace")>(
    "@/services/mentor-organization-workspace",
  )
  return {
    ...actual,
    loadAdminMentorOrganizationMonitoring: vi.fn(),
  }
})

vi.mock("@/services/mentors", () => ({
  getMentor: vi.fn(),
  setMentorActive: vi.fn(),
  updateMentor: vi.fn(),
}))

vi.mock("@/services/organizations", () => ({
  assignOrganizationToMentor: vi.fn(),
  listOrganizationDirectory: vi.fn(),
  unassignOrganizationFromMentor: vi.fn(),
}))

function renderPage(path = "/mentors/mentor-1") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/mentors/:mentorId" element={<MentorDetailPage />} />
        <Route path="/mentors/:mentorId/students/:studentId" element={<div>Mentor student activity</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe("MentorDetailPage", () => {
  beforeEach(() => {
    vi.mocked(getMentor).mockResolvedValue({
      id: "mentor-1",
      user_id: "user-1",
      full_name: "Priya Shah",
      github_username: "priyashah",
      email: "priya@example.com",
      is_active: true,
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-01T00:00:00.000Z",
      assigned_student_count: 1,
      assigned_organization_count: 1,
    })
    vi.mocked(listOrganizationDirectory).mockResolvedValue([])
    vi.mocked(loadAdminMentorOrganizationMonitoring).mockResolvedValue({
      assignedOrganizationCount: 1,
      uniqueStudentCount: 1,
      openPullRequests: 2,
      mergedPullRequests: 1,
      reviewedPullRequests: 1,
      pendingPullRequests: 1,
      noteCount: 1,
      goalCount: 1,
      completedGoals: 0,
      pendingGoals: 1,
      overdueGoals: 0,
      organizations: [
        {
          organizationId: "org-1",
          organizationName: "NumFOCUS",
          studentCount: 1,
          openPullRequests: 2,
          reviewedPullRequests: 1,
          pendingPullRequests: 1,
          mergedPullRequests: 1,
          noteCount: 1,
          meetingCount: 0,
          goalsCreated: 1,
          goalsCompleted: 0,
          goalsPending: 1,
          goalsOverdue: 0,
          lastMentoringActivity: "2026-12-20T10:00:00.000Z",
          students: [
            {
              studentId: "student-1",
              studentName: "Ada Lovelace",
              githubUsername: "adalovelace",
              avatarUrl: null,
              openPullRequests: 2,
              reviewedPullRequests: 1,
              pendingPullRequests: 1,
              mergedPullRequests: 1,
              lastActivityAt: "2026-12-10T00:00:00.000Z",
            },
          ],
        },
      ],
      assignmentHistory: [],
      legacyNotes: [],
      legacyGoals: [],
      legacyReviews: [],
    })
  })

  it("shows mentor students as boxes instead of historical records", async () => {
    const user = userEvent.setup()
    renderPage("/mentors/mentor-1?tab=students")

    expect(await screen.findByRole("tab", { name: "Students" })).toBeInTheDocument()
    expect(screen.queryByRole("tab", { name: "Historical records" })).not.toBeInTheDocument()
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument()
    expect(screen.getByText("@adalovelace")).toBeInTheDocument()
    expect(screen.getByText("NumFOCUS")).toBeInTheDocument()
    expect(screen.getByText("2 open PRs · 1 merged PR")).toBeInTheDocument()
    expect(screen.queryByText(/Last activity/)).not.toBeInTheDocument()

    await user.click(screen.getByRole("link", { name: /Ada Lovelace/ }))
    expect(await screen.findByText("Mentor student activity")).toBeInTheDocument()
  })
})
