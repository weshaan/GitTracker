import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorStudentPage } from "@/pages/MentorStudentPage"
import { loadMentorOrganizationStudentWorkspace } from "@/services/mentor-organization-workspace"
import type { AuthContextValue } from "@/types/auth"
import type { PullRequest } from "@/types/database"

const useAuthMock = vi.fn<() => AuthContextValue>()

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => useAuthMock(),
}))

vi.mock("@/services/mentor-organization-workspace", async () => {
  const actual = await vi.importActual<typeof import("@/services/mentor-organization-workspace")>(
    "@/services/mentor-organization-workspace",
  )
  return {
    ...actual,
    loadMentorOrganizationStudentWorkspace: vi.fn(),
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

function pullRequest(overrides: Partial<PullRequest> & Pick<PullRequest, "id" | "title" | "state" | "is_merged">): PullRequest {
  return {
    github_pr_id: 1,
    student_id: "student-1",
    repository_id: "repo-1",
    number: 12,
    is_draft: false,
    created_at_github: "2026-12-01T00:00:00.000Z",
    updated_at_github: "2026-12-10T00:00:00.000Z",
    closed_at: overrides.is_merged || overrides.state === "closed" ? "2026-12-10T00:00:00.000Z" : null,
    merged_at: overrides.is_merged ? "2026-12-10T00:00:00.000Z" : null,
    html_url: `https://github.com/numpy/numpy/pull/${overrides.number ?? 12}`,
    repositories: { full_name: "numpy/numpy", html_url: "https://github.com/numpy/numpy" },
    ...overrides,
  }
}

function renderPage(studentId = "student-1", organizationId = "org-1") {
  return render(
    <MemoryRouter initialEntries={[`/mentor/organizations/${organizationId}/students/${studentId}`]}>
      <Routes>
        <Route
          path="/mentor/organizations/:organizationId/students/:studentId"
          element={<MentorStudentPage />}
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe("MentorStudentPage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue(mentorAuth())
    vi.mocked(loadMentorOrganizationStudentWorkspace).mockResolvedValue(null)
  })

  it("blocks students who are not in an assigned organization", async () => {
    renderPage("unassigned-student")

    expect(await screen.findByText("Student not available")).toBeInTheDocument()
    expect(loadMentorOrganizationStudentWorkspace).toHaveBeenCalledWith(
      "unassigned-student",
      "mentor-1",
      "org-1",
    )
    expect(screen.getByRole("link", { name: "Back to My Students" })).toHaveAttribute("href", "/mentor/students")
  })

  it("shows assigned student details, GitHub links, and pull request filters", async () => {
    vi.mocked(loadMentorOrganizationStudentWorkspace).mockResolvedValue({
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
        cohorts: { id: "cohort-1", name: "Alpha" },
        assigned_at: "2026-12-22T00:00:00.000Z",
      },
      organizationId: "org-1",
      organizationName: "NumFOCUS",
      stats: {
        totalPullRequests: 2,
        openPullRequests: 1,
        mergedPullRequests: 1,
        closedPullRequests: 0,
        totalIssues: 1,
        openIssues: 0,
        closedIssues: 1,
        totalCommits: 1,
        organizationCount: 1,
        lastActivityAt: "2026-12-10T00:00:00.000Z",
      },
      organizations: [
        {
          key: "gsoc:org-1",
          name: "NumFOCUS",
          kind: "gsoc",
          repositoryCount: 1,
          pullRequestCount: 2,
          mergedPullRequestCount: 1,
          openPullRequestCount: 1,
        },
      ],
      pullRequests: [
        {
          ...pullRequest({ id: "pr-open", title: "Open change", state: "open", is_merged: false, number: 12 }),
          mentorReview: null,
          reviewEvents: [],
        },
        {
          ...pullRequest({ id: "pr-merged", title: "Merged change", state: "closed", is_merged: true, number: 11 }),
          mentorReview: null,
          reviewEvents: [],
        },
      ],
      issues: [
        {
          id: "issue-1",
          github_issue_id: 1,
          student_id: "student-1",
          repository_id: "repo-1",
          number: 4,
          title: "Closed issue",
          state: "closed",
          created_at_github: "2026-12-02T00:00:00.000Z",
          closed_at: "2026-12-03T00:00:00.000Z",
          html_url: "https://github.com/numpy/numpy/issues/4",
          repositories: { full_name: "numpy/numpy", html_url: "https://github.com/numpy/numpy" },
        },
      ],
      commits: [
        {
          id: "commit-1",
          github_sha: "abcdef123456",
          student_id: "student-1",
          repository_id: "repo-1",
          message: "Fix docs",
          authored_at: "2026-12-04T00:00:00.000Z",
          html_url: "https://github.com/numpy/numpy/commit/abcdef123456",
          repositories: { full_name: "numpy/numpy", html_url: "https://github.com/numpy/numpy" },
        },
      ],
      recentActivity: [
        {
          id: "pr-pr-open",
          type: "pull_request",
          title: "Open change",
          repository: "numpy/numpy",
          occurredAt: "2026-12-10T00:00:00.000Z",
          htmlUrl: "https://github.com/numpy/numpy/pull/12",
        },
      ],
      notes: [
        {
          id: "note-1",
          mentor_id: "mentor-1",
          student_id: "student-1",
          organization_id: "org-1",
          note_type: "progress",
          title: "Opened first pull request",
          content: "Ada opened a documentation pull request.",
          created_by: "user-1",
          created_at: "2026-12-20T10:00:00.000Z",
          updated_at: "2026-12-20T10:00:00.000Z",
        },
      ],
      goals: [
        {
          id: "goal-1",
          mentor_id: "mentor-1",
          student_id: "student-1",
          organization_id: "org-1",
          title: "Open a second pull request",
          description: "Follow up on the first contribution.",
          status: "pending",
          priority: "high",
          due_date: "2026-12-01",
          completed_at: null,
          created_by: "user-1",
          created_at: "2026-12-18T10:00:00.000Z",
          updated_at: "2026-12-18T10:00:00.000Z",
        },
      ],
      mentoringSummary: {
        totalGoals: 1,
        completedGoals: 0,
        pendingGoals: 1,
        overdueGoals: 1,
        reviewedPullRequests: 0,
        totalNotes: 1,
        lastMentoringUpdate: "2026-12-20T10:00:00.000Z",
      },
    })

    renderPage()

    expect(await screen.findByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument()
    expect(screen.getByText(/· Priya Shah/)).toBeInTheDocument()
    expect(screen.queryByText("Assigned mentor")).not.toBeInTheDocument()
    expect(screen.queryByText(/GitHub profile:/)).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "@adalovelace" })).toHaveAttribute(
      "href",
      "https://github.com/adalovelace",
    )
    expect(screen.getByText("NumFOCUS")).toBeInTheDocument()
    expect(screen.getByText("GSoC organisation")).toBeInTheDocument()
    expect(screen.queryByText("Student identity and lifetime tracker totals.")).not.toBeInTheDocument()
    expect(screen.getByText("Total PRs in NumFOCUS")).toBeInTheDocument()
    expect(screen.queryByText("Total PRs")).not.toBeInTheDocument()
    expect(screen.getByText("PRs reviewed")).toBeInTheDocument()
    expect(screen.getByText("Meets taken")).toBeInTheDocument()
    expect(screen.queryByText("Pending goals")).not.toBeInTheDocument()
    expect(screen.queryByText("undefined")).not.toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: "Open change" })[0]).toHaveAttribute(
      "href",
      "https://github.com/numpy/numpy/pull/12",
    )

    expect(screen.getAllByRole("link", { name: "Open change" }).length).toBeGreaterThan(1)
    await userEvent.click(screen.getByRole("button", { name: "Merged" }))
    expect(screen.getByRole("link", { name: "Merged change" })).toHaveAttribute(
      "href",
      "https://github.com/numpy/numpy/pull/11",
    )
    expect(screen.getAllByRole("link", { name: "Open change" })).toHaveLength(1)
    expect(screen.getByRole("button", { name: "Awaiting Review" })).toBeInTheDocument()
    expect(screen.getAllByRole("button", { name: "Mark as Reviewed" }).length).toBeGreaterThan(0)
    expect(screen.getByRole("heading", { name: "Goals" })).toBeInTheDocument()
    expect(screen.getByText("Open a second pull request")).toBeInTheDocument()
    expect(screen.getByText("Overdue")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Mentoring History" })).toBeInTheDocument()
    expect(screen.getByText("Opened first pull request")).toBeInTheDocument()
    expect(screen.getByText("Mentoring notes")).toBeInTheDocument()
  })

  it("shows empty states when an assigned student has no stored activity", async () => {
    vi.mocked(loadMentorOrganizationStudentWorkspace).mockResolvedValue({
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
        cohorts: { id: "cohort-1", name: "Alpha" },
        assigned_at: "2026-12-22T00:00:00.000Z",
      },
      organizationId: "org-1",
      organizationName: "NumFOCUS",
      stats: {
        totalPullRequests: 0,
        openPullRequests: 0,
        mergedPullRequests: 0,
        closedPullRequests: 0,
        totalIssues: 0,
        openIssues: 0,
        closedIssues: 0,
        totalCommits: 0,
        organizationCount: 0,
        lastActivityAt: null,
      },
      organizations: [],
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
    })

    renderPage()

    expect(await screen.findByText("No organizations yet")).toBeInTheDocument()
    expect(screen.getByText("This student has no stored pull requests.")).toBeInTheDocument()
    expect(screen.getByText("This student has no stored issues.")).toBeInTheDocument()
    expect(screen.getByText("This student has no stored commits.")).toBeInTheDocument()
    expect(
      screen.getByText("No mentoring notes yet. Add your first observation to start tracking this student's progress."),
    ).toBeInTheDocument()
    expect(screen.getByText("Add a goal to track the next step for this student.")).toBeInTheDocument()
  })
})
