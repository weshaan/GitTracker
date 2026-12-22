import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorHomePage } from "@/pages/MentorHomePage"
import { loadMentorDashboard } from "@/services/mentor-workspace"
import type { AuthContextValue } from "@/types/auth"

const useAuthMock = vi.fn<() => AuthContextValue>()

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => useAuthMock(),
}))

vi.mock("@/services/mentor-workspace", async () => {
  const actual = await vi.importActual<typeof import("@/services/mentor-workspace")>(
    "@/services/mentor-workspace",
  )
  return {
    ...actual,
    loadMentorDashboard: vi.fn(),
  }
})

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

describe("MentorHomePage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue(mentorAuth())
    vi.mocked(loadMentorDashboard).mockResolvedValue({
      students: [],
      assignedStudentCount: 0,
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
    })
  })

  it("welcomes the signed-in mentor by name", async () => {
    render(
      <MemoryRouter>
        <MentorHomePage />
      </MemoryRouter>,
    )

    expect(screen.getByText("Welcome, Priya Shah")).toBeInTheDocument()
    expect(
      await screen.findByText(
        "You don't have any students assigned yet. Contact an administrator for student allocation.",
      ),
    ).toBeInTheDocument()
    expect(loadMentorDashboard).toHaveBeenCalledWith("mentor-1")
  })

  it("lists assigned students with tracker statistics", async () => {
    vi.mocked(loadMentorDashboard).mockResolvedValue({
      assignedStudentCount: 1,
      openPullRequestCount: 2,
      organizationCount: 1,
      recentlyUpdatedStudents: [],
      reviewSummary: {
        openPullRequests: 2,
        reviewedPullRequests: 1,
        pendingPullRequests: 1,
        completionPercent: 50,
      },
      pendingReviews: [
        {
          pullRequestId: "pr-open",
          studentId: "student-1",
          studentName: "Ada Lovelace",
          repository: "numpy/numpy",
          number: 12,
          title: "Open change",
          htmlUrl: "https://github.com/numpy/numpy/pull/12",
          createdAt: "2026-12-01T00:00:00.000Z",
          openFor: "Open for 21 days",
        },
      ],
      recentlyUpdatedRecords: [
        {
          studentId: "student-1",
          studentName: "Ada Lovelace",
          updatedAt: "2026-12-20T10:00:00.000Z",
        },
      ],
      approachingGoals: [
        {
          goalId: "goal-soon",
          studentId: "student-1",
          studentName: "Ada Lovelace",
          title: "Finish docs follow-up",
          dueDate: "2026-12-24",
          status: "pending",
          priority: "medium",
        },
      ],
      overdueGoals: [
        {
          goalId: "goal-late",
          studentId: "student-1",
          studentName: "Ada Lovelace",
          title: "Open a second pull request",
          dueDate: "2026-12-01",
          status: "pending",
          priority: "high",
        },
      ],
      studentsNeedingCheckIn: [
        {
          studentId: "student-1",
          studentName: "Ada Lovelace",
          lastNoteAt: null,
        },
      ],
      students: [
        {
          id: "student-1",
          full_name: "Ada Lovelace",
          github_username: "adalovelace",
          github_name: null,
          profile_url: "https://github.com/adalovelace",
          avatar_url: null,
          is_active: true,
          cohort_id: "cohort-1",
          cohorts: { id: "cohort-1", name: "Alpha" },
          assigned_at: "2026-12-22T00:00:00.000Z",
          assignment_id: "assignment-1",
          stats: {
            totalPullRequests: 4,
            openPullRequests: 2,
            mergedPullRequests: 1,
            closedPullRequests: 1,
            totalIssues: 0,
            openIssues: 0,
            closedIssues: 0,
            totalCommits: 3,
            organizationCount: 1,
            lastActivityAt: "2026-12-20T00:00:00.000Z",
          },
        },
      ],
    })

    render(
      <MemoryRouter>
        <MentorHomePage />
      </MemoryRouter>,
    )

    expect(await screen.findByRole("link", { name: /@adalovelace/ })).toBeInTheDocument()
    expect(screen.getAllByText("Ada Lovelace").length).toBeGreaterThan(0)
    expect(screen.getByText("@adalovelace")).toBeInTheDocument()
    expect(screen.getByText("Alpha")).toBeInTheDocument()
    expect(screen.getByText("Open PRs: 2")).toBeInTheDocument()
    expect(screen.getByText("Merged PRs: 1")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /@adalovelace/ })).toHaveAttribute(
      "href",
      "/mentor/students/student-1",
    )
    expect(screen.getByText("Reviewed PRs")).toBeInTheDocument()
    expect(screen.getByText("50%")).toBeInTheDocument()
    expect(screen.getByText("Pending PR Reviews")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Open change/ })).toHaveAttribute(
      "href",
      "/mentor/students/student-1#pull-requests",
    )
    expect(screen.getByText("Recently updated student records")).toBeInTheDocument()
    expect(screen.getByText("Students to check in with")).toBeInTheDocument()
    expect(screen.getByText(/This is a reminder to check in, not a performance judgment/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Finish docs follow-up/ })).toHaveAttribute(
      "href",
      "/mentor/students/student-1#goals",
    )
    expect(screen.getByRole("link", { name: /Open a second pull request/ })).toHaveAttribute(
      "href",
      "/mentor/students/student-1#goals",
    )
  })
})
