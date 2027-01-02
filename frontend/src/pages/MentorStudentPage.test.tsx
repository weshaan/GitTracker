import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorStudentPage } from "@/pages/MentorStudentPage"
import { listAdminStudentReviews } from "@/services/admin-student-reviews"
import { listMentorNoteAdminComments } from "@/services/mentor-note-admin-comments"
import { loadAdditionalMentorStudentWorkspace } from "@/services/mentor-additional-students"
import { listMentorStudentMeetings } from "@/services/mentor-meetings"
import {
  loadAdminMentorStudentActivity,
  loadMentorOrganizationStudentWorkspace,
} from "@/services/mentor-organization-workspace"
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
    loadAdminMentorStudentActivity: vi.fn(),
  }
})

vi.mock("@/services/mentor-additional-students", () => ({
  loadAdditionalMentorStudentWorkspace: vi.fn(),
}))

vi.mock("@/services/mentor-meetings", () => ({
  listMentorStudentMeetings: vi.fn(),
}))

vi.mock("@/services/admin-student-reviews", () => ({
  listAdminStudentReviews: vi.fn(),
}))

vi.mock("@/services/mentor-note-admin-comments", () => ({
  listMentorNoteAdminComments: vi.fn(),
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
    vi.mocked(loadAdminMentorStudentActivity).mockResolvedValue([])
    vi.mocked(loadAdditionalMentorStudentWorkspace).mockResolvedValue(null)
    vi.mocked(listMentorStudentMeetings).mockResolvedValue([])
    vi.mocked(listAdminStudentReviews).mockResolvedValue([])
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([])
    HTMLElement.prototype.hasPointerCapture = () => false
    HTMLElement.prototype.setPointerCapture = () => {}
    HTMLElement.prototype.releasePointerCapture = () => {}
    HTMLElement.prototype.scrollIntoView = () => {}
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
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([
      {
        id: "comment-1",
        note_id: "note-1",
        goal_id: null,
        mentor_id: "mentor-1",
        student_id: "student-1",
        content: "Please add more detail.",
        author_name: "Administrator",
        created_by: "admin-1",
        created_at: "2026-12-30T11:00:00.000Z",
        updated_at: "2026-12-30T11:00:00.000Z",
        acknowledged_at: null,
        acknowledged_by: null,
      },
    ])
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
    expect(screen.queryByText("Administrator feedback waiting")).not.toBeInTheDocument()
    expect(
      screen.queryByText(
        "You have 1 comment from an administrator on your mentoring notes. Open Mentoring History and click the check mark when you have addressed it.",
      ),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/· Priya Shah/)).not.toBeInTheDocument()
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
    expect(screen.getByText("Last meet on")).toBeInTheDocument()
    expect(screen.queryByText("Meets taken")).not.toBeInTheDocument()
    expect(screen.queryByText("Pending goals")).not.toBeInTheDocument()
    expect(screen.queryByText("undefined")).not.toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: "Open change" })[0]).toHaveAttribute(
      "href",
      "https://github.com/numpy/numpy/pull/12",
    )

    expect(screen.getAllByRole("link", { name: "Open change" }).length).toBeGreaterThan(1)
    await userEvent.click(screen.getByRole("combobox", { name: "State" }))
    await userEvent.click(await screen.findByRole("option", { name: "Merged" }))
    expect(screen.getByRole("link", { name: "Merged change" })).toHaveAttribute(
      "href",
      "https://github.com/numpy/numpy/pull/11",
    )
    expect(screen.getAllByRole("link", { name: "Open change" })).toHaveLength(1)
    expect(screen.getByRole("combobox", { name: "Review" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Mark #11 as reviewed" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Goals" })).toBeInTheDocument()
    expect(screen.getByText("Open a second pull request")).toBeInTheDocument()
    expect(screen.queryByText("Overdue")).not.toBeInTheDocument()
    await userEvent.click(
      screen.getAllByRole("button", { name: "View details and administrator comments" })[0]!,
    )
    const goalDialog = screen.getByRole("dialog")
    await userEvent.click(within(goalDialog).getByRole("button", { name: "Details" }))
    expect(within(goalDialog).getByText("Overdue")).toBeInTheDocument()
    await userEvent.click(within(goalDialog).getByRole("button", { name: "Close" }))
    expect(screen.getByRole("heading", { name: "Mentoring History" })).toBeInTheDocument()
    expect(screen.getByText("Opened first pull request")).toBeInTheDocument()
    expect(screen.getByText("Mentoring notes")).toBeInTheDocument()
    const goals = screen.getByRole("heading", { name: "Goals" })
    const history = screen.getByRole("heading", { name: "Mentoring History" })
    const organizations = screen.getByRole("heading", { name: "Organizations and repositories" })
    expect(goals.compareDocumentPosition(history) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(history.compareDocumentPosition(organizations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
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

  it("opens combined student activity from My Students and allows writes after choosing an organization", async () => {
    const user = userEvent.setup()
    const baseStudent = {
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
    }

    vi.mocked(loadAdminMentorStudentActivity).mockResolvedValue([
      {
        student: baseStudent,
        organizationId: "org-1",
        organizationName: "NumFOCUS",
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
            key: "gsoc:org-1",
            name: "NumFOCUS",
            kind: "gsoc",
            repositoryCount: 1,
            pullRequestCount: 1,
            mergedPullRequestCount: 0,
            openPullRequestCount: 1,
          },
        ],
        pullRequests: [
          {
            ...pullRequest({ id: "pr-numfocus", title: "NumFOCUS change", state: "open", is_merged: false }),
            mentorReview: null,
            reviewEvents: [],
          },
        ],
        issues: [],
        commits: [],
        recentActivity: [],
        notes: [
          {
            id: "note-1",
            mentor_id: "mentor-1",
            student_id: "student-1",
            organization_id: "org-1",
            note_type: "progress",
            title: "NumFOCUS note",
            content: "Work in NumFOCUS.",
            created_by: "user-1",
            created_at: "2026-12-20T10:00:00.000Z",
            updated_at: "2026-12-20T10:00:00.000Z",
          },
        ],
        goals: [],
        mentoringSummary: {
          totalGoals: 0,
          completedGoals: 0,
          pendingGoals: 0,
          overdueGoals: 0,
          reviewedPullRequests: 0,
          totalNotes: 1,
          lastMentoringUpdate: "2026-12-20T10:00:00.000Z",
        },
      },
      {
        student: baseStudent,
        organizationId: "org-2",
        organizationName: "FOSSASIA",
        stats: {
          totalPullRequests: 2,
          openPullRequests: 0,
          mergedPullRequests: 2,
          closedPullRequests: 0,
          totalIssues: 0,
          openIssues: 0,
          closedIssues: 0,
          totalCommits: 0,
          organizationCount: 1,
          lastActivityAt: "2026-12-21T00:00:00.000Z",
        },
        organizations: [
          {
            key: "gsoc:org-2",
            name: "FOSSASIA",
            kind: "gsoc",
            repositoryCount: 1,
            pullRequestCount: 2,
            mergedPullRequestCount: 2,
            openPullRequestCount: 0,
          },
        ],
        pullRequests: [
          {
            ...pullRequest({
              id: "pr-fossasia",
              title: "FOSSASIA change",
              state: "closed",
              is_merged: true,
              number: 8,
            }),
            mentorReview: null,
            reviewEvents: [],
          },
        ],
        issues: [],
        commits: [],
        recentActivity: [],
        notes: [
          {
            id: "note-2",
            mentor_id: "mentor-1",
            student_id: "student-1",
            organization_id: "org-2",
            note_type: "progress",
            title: "FOSSASIA note",
            content: "Work in FOSSASIA.",
            created_by: "user-1",
            created_at: "2026-12-21T10:00:00.000Z",
            updated_at: "2026-12-21T10:00:00.000Z",
          },
        ],
        goals: [],
        mentoringSummary: {
          totalGoals: 0,
          completedGoals: 0,
          pendingGoals: 0,
          overdueGoals: 0,
          reviewedPullRequests: 0,
          totalNotes: 1,
          lastMentoringUpdate: "2026-12-21T10:00:00.000Z",
        },
      },
    ])

    render(
      <MemoryRouter initialEntries={["/mentor/students/student-1"]}>
        <Routes>
          <Route path="/mentor/students/:studentId" element={<MentorStudentPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument()
    expect(loadAdminMentorStudentActivity).toHaveBeenCalledWith("mentor-1", "student-1")
    expect(screen.getByText("Priya Shah's mentoring activity with this student.")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Overview" })).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Pull requests" })).not.toBeInTheDocument()
    expect(screen.queryByText("These totals do not score student performance.")).not.toBeInTheDocument()
    expect(
      screen.getByText("Counts from this mentor's notes, goals, and pull request reviews in all organizations."),
    ).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "All org activity" })).toBeInTheDocument()
    expect(screen.getByText("NumFOCUS note")).toBeInTheDocument()
    expect(screen.getByText("FOSSASIA note")).toBeInTheDocument()
    expect(screen.getByText("Total PRs in Priya Shah orgs")).toBeInTheDocument()
    const goals = screen.getByRole("heading", { name: "Goals" })
    const history = screen.getByRole("heading", { name: "Mentoring History" })
    const organizations = screen.getByRole("heading", { name: "Organizations and repositories" })
    expect(goals.compareDocumentPosition(history) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(history.compareDocumentPosition(organizations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole("button", { name: /Mark #\d+ as reviewed/ })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add remark" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "FOSSASIA" }))

    expect(screen.getByText("Total PRs in FOSSASIA")).toBeInTheDocument()
    expect(screen.getByText("FOSSASIA note")).toBeInTheDocument()
    expect(screen.queryByText("NumFOCUS note")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Add remark" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Add goal" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Mark #\d+ as reviewed/ })).toBeInTheDocument()
  })

  it("opens an additional student mentoring profile without pull request review", async () => {
    vi.mocked(loadAdditionalMentorStudentWorkspace).mockResolvedValue({
      student: {
        id: "student-2",
        full_name: "Grace Hopper",
        github_username: "ghopper",
        github_name: null,
        profile_url: "https://github.com/ghopper",
        avatar_url: null,
        is_active: true,
        cohort_id: "cohort-1",
        enrolled_at: "2026-01-15T00:00:00.000Z",
        cohorts: null,
        assigned_at: "2026-12-22T00:00:00.000Z",
      },
      organizationId: "additional",
      organizationName: "Additional student",
      stats: {
        totalPullRequests: 1,
        openPullRequests: 1,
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
      pullRequests: [
        {
          ...pullRequest({
            id: "pr-open",
            title: "Open change",
            state: "open",
            is_merged: false,
            student_id: "student-2",
          }),
          mentorReview: null,
          reviewEvents: [],
        },
      ],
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

    render(
      <MemoryRouter initialEntries={["/mentor/students/student-2"]}>
        <Routes>
          <Route path="/mentor/students/:studentId" element={<MentorStudentPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(await screen.findByRole("heading", { name: "Grace Hopper" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Add remark" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Add goal" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Mark #\d+ as reviewed/ })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Schedule meeting" })).toHaveAttribute(
      "href",
      "/mentor/calendar?student=student-2&organization=none",
    )
  })

  it("hides a deleted administrator comment without a page reload", async () => {
    const comment = {
      id: "comment-1",
      note_id: "note-1",
      goal_id: null,
      mentor_id: "mentor-1",
      student_id: "student-1",
      content: "Please add more detail.",
      author_name: "Administrator",
      created_by: "admin-1",
      created_at: "2026-12-30T11:00:00.000Z",
      updated_at: "2026-12-30T11:00:00.000Z",
      acknowledged_at: null,
      acknowledged_by: null,
    }
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([comment])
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
      goals: [],
      mentoringSummary: {
        totalGoals: 0,
        completedGoals: 0,
        pendingGoals: 0,
        overdueGoals: 0,
        reviewedPullRequests: 0,
        totalNotes: 1,
        lastMentoringUpdate: "2026-12-20T10:00:00.000Z",
      },
    })

    renderPage()

    expect(await screen.findByRole("img", { name: "Has administrator comments" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "View details and administrator comments" }))
    expect(await screen.findByText("Please add more detail.")).toBeInTheDocument()

    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([])
    document.dispatchEvent(new Event("visibilitychange"))

    await waitFor(() => {
      expect(screen.queryByText("Please add more detail.")).not.toBeInTheDocument()
    })
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    await waitFor(() => {
      expect(screen.queryByRole("img", { name: "Has administrator comments" })).not.toBeInTheDocument()
    })
  })

  it("does not start a second comment poll when the info dialog is open", async () => {
    const comment = {
      id: "comment-1",
      note_id: "note-1",
      goal_id: null,
      mentor_id: "mentor-1",
      student_id: "student-1",
      content: "Please add more detail.",
      author_name: "Administrator",
      created_by: "admin-1",
      created_at: "2026-12-30T11:00:00.000Z",
      updated_at: "2026-12-30T11:00:00.000Z",
      acknowledged_at: null,
      acknowledged_by: null,
    }
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([comment])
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
      goals: [],
      mentoringSummary: {
        totalGoals: 0,
        completedGoals: 0,
        pendingGoals: 0,
        overdueGoals: 0,
        reviewedPullRequests: 0,
        totalNotes: 1,
        lastMentoringUpdate: "2026-12-20T10:00:00.000Z",
      },
    })

    renderPage()

    expect(await screen.findByRole("img", { name: "Has administrator comments" })).toBeInTheDocument()
    await waitFor(() => {
      expect(vi.mocked(listMentorNoteAdminComments).mock.calls.length).toBeGreaterThanOrEqual(2)
    })
    const callsBeforeOpen = vi.mocked(listMentorNoteAdminComments).mock.calls.length
    await userEvent.click(screen.getByRole("button", { name: "View details and administrator comments" }))
    expect(await screen.findByText("Please add more detail.")).toBeInTheDocument()
    expect(vi.mocked(listMentorNoteAdminComments).mock.calls.length).toBe(callsBeforeOpen)
    document.dispatchEvent(new Event("visibilitychange"))
    await waitFor(() => {
      expect(vi.mocked(listMentorNoteAdminComments).mock.calls.length).toBe(callsBeforeOpen + 1)
    })
  })
})
