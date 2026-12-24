import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorHomePage } from "@/pages/MentorHomePage"
import { loadMentorOrganizationDashboard } from "@/services/mentor-organization-workspace"
import type { AuthContextValue } from "@/types/auth"

const useAuthMock = vi.fn<() => AuthContextValue>()

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => useAuthMock(),
}))

vi.mock("@/services/mentor-organization-workspace", () => ({
  loadMentorOrganizationDashboard: vi.fn(),
}))

function mentorAuth(): AuthContextValue {
  return {
    status: "authenticated",
    session: null,
    user: null,
    role: "mentor",
    isAdmin: false,
    isMentor: true,
    mentor: {
      id: "mentor-1",
      user_id: "user-1",
      full_name: "Priya Shah",
      github_username: "priyashah",
      email: "priya@example.com",
      is_active: true,
    },
    error: null,
    signIn: vi.fn(),
    signOut: vi.fn(),
  }
}

const emptyDashboard = {
  students: [],
  assignedStudentCount: 0,
  assignedOrganizationCount: 0,
  mergedPullRequestCount: 0,
  organizationGroups: [],
  openPullRequestCount: 0,
  organizationCount: 0,
  recentlyUpdatedStudents: [],
  reviewSummary: {
    openPullRequests: 0,
    reviewedPullRequests: 0,
    pendingPullRequests: 0,
    completionPercent: null,
  },
  pendingReviews: [],
  recentlyUpdatedRecords: [],
  approachingGoals: [],
  overdueGoals: [],
  studentsNeedingCheckIn: [],
}

describe("MentorHomePage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue(mentorAuth())
    vi.mocked(loadMentorOrganizationDashboard).mockResolvedValue(emptyDashboard)
  })

  it("shows the assigned organization empty state", async () => {
    render(
      <MemoryRouter>
        <MentorHomePage />
      </MemoryRouter>,
    )

    expect(screen.getByText("My Students")).toBeInTheDocument()
    expect(
      await screen.findByText(
        "You don't have any organizations assigned yet. Contact an administrator for organization allocation.",
      ),
    ).toBeInTheDocument()
    expect(loadMentorOrganizationDashboard).toHaveBeenCalledWith("mentor-1")
  })

  it("groups students by organization and opens the organization student profile", async () => {
    vi.mocked(loadMentorOrganizationDashboard).mockResolvedValue({
      ...emptyDashboard,
      assignedStudentCount: 1,
      assignedOrganizationCount: 1,
      organizationCount: 1,
      organizationGroups: [
        {
          organizationId: "org-1",
          organizationName: "Org A",
          students: [
            {
              id: "student-1",
              cohort_id: "cohort-1",
              github_username: "adalovelace",
              github_user_id: 1,
              full_name: "Ada Lovelace",
              github_name: null,
              avatar_url: null,
              profile_url: "https://github.com/adalovelace",
              is_active: true,
              enrolled_at: "2026-12-01T00:00:00.000Z",
              created_at: "2026-12-01T00:00:00.000Z",
              updated_at: "2026-12-01T00:00:00.000Z",
              openPullRequests: 2,
              reviewedPullRequests: 1,
              mergedPullRequests: 3,
              lastActivityAt: "2026-12-20T00:00:00.000Z",
            },
          ],
        },
      ],
    })

    render(
      <MemoryRouter>
        <MentorHomePage />
      </MemoryRouter>,
    )

    expect(await screen.findByText("Org A")).toBeInTheDocument()
    const studentLink = screen.getByRole("link", { name: "Ada Lovelace" })
    expect(studentLink).toHaveAttribute("href", "/mentor/organizations/org-1/students/student-1")
  })
})
