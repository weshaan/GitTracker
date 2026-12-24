import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorOverviewPage } from "@/pages/MentorOverviewPage"
import { countCohortPullRequestStates } from "@/services/contributions"
import { loadMentorOrganizationDashboard } from "@/services/mentor-organization-workspace"
import { listStudents } from "@/services/students"
import type { AuthContextValue } from "@/types/auth"

const useAuthMock = vi.fn<() => AuthContextValue>()

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => useAuthMock(),
}))

vi.mock("@/services/mentor-organization-workspace", () => ({
  loadMentorOrganizationDashboard: vi.fn(),
}))

vi.mock("@/services/students", () => ({
  listStudents: vi.fn(),
}))

vi.mock("@/services/contributions", () => ({
  countCohortPullRequestStates: vi.fn(),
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

describe("MentorOverviewPage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue(mentorAuth())
    vi.mocked(listStudents).mockResolvedValue([])
    vi.mocked(countCohortPullRequestStates).mockResolvedValue({ open: 0, merged: 0, closed: 0 })
    vi.mocked(loadMentorOrganizationDashboard).mockResolvedValue(emptyDashboard)
  })

  it("shows the mentoring overview empty state", async () => {
    render(
      <MemoryRouter>
        <MentorOverviewPage />
      </MemoryRouter>,
    )

    expect(screen.getByText("Overview")).toBeInTheDocument()
    expect(
      await screen.findByText(
        "You don't have any organizations assigned yet. Contact an administrator for organization allocation.",
      ),
    ).toBeInTheDocument()
    expect(loadMentorOrganizationDashboard).toHaveBeenCalledWith("mentor-1")
  })

  it("shows assigned-organization reviews, goals, and check-in reminders", async () => {
    vi.mocked(listStudents).mockResolvedValue([
      {
        id: "student-1",
        github_username: "adalovelace",
      } as Awaited<ReturnType<typeof listStudents>>[number],
    ])
    vi.mocked(countCohortPullRequestStates).mockResolvedValue({ open: 2, merged: 1, closed: 1 })
    vi.mocked(loadMentorOrganizationDashboard).mockResolvedValue({
      ...emptyDashboard,
      assignedStudentCount: 1,
      assignedOrganizationCount: 1,
      openPullRequestCount: 2,
      mergedPullRequestCount: 1,
      organizationCount: 1,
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
          organizationId: "org-1",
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
          organizationId: "org-1",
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
          organizationId: "org-1",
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
          assignment_id: "student-1",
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
          reviewedPullRequests: 1,
          pendingPullRequests: 1,
          openGoals: 2,
          overdueGoals: 1,
          noteCount: 1,
          lastNoteAt: "2026-12-20T10:00:00.000Z",
        },
      ],
    })

    render(
      <MemoryRouter>
        <MentorOverviewPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText("50%")).toBeInTheDocument()
    expect(screen.getByText("Pending PR Reviews")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Open change/ })).toHaveAttribute(
      "href",
      "/mentor/organizations/org-1/students/student-1#pull-requests",
    )
    expect(screen.getByText("Recently updated student records")).toBeInTheDocument()
    expect(screen.getByText("Students to check in with")).toBeInTheDocument()
    expect(screen.getByText(/This is a reminder to check in, not a performance judgment/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Finish docs follow-up/ })).toHaveAttribute(
      "href",
      "/mentor/organizations/org-1/students/student-1#goals",
    )
    expect(screen.getByRole("link", { name: /Open a second pull request/ })).toHaveAttribute(
      "href",
      "/mentor/organizations/org-1/students/student-1#goals",
    )
    expect(screen.getByRole("link", { name: "My Students" })).toHaveAttribute("href", "/mentor/students")
  })
})
