import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AdminMentorStudentPage } from "@/pages/AdminMentorStudentPage"
import { loadAdditionalMentorStudentWorkspace } from "@/services/mentor-additional-students"
import { listAdminStudentReviews } from "@/services/admin-student-reviews"
import { listMentorNoteAdminComments } from "@/services/mentor-note-admin-comments"
import { listMentorStudentMeetings } from "@/services/mentor-meetings"
import { loadAdminMentorStudentActivity } from "@/services/mentor-organization-workspace"
import { getMentor } from "@/services/mentors"
import type { PullRequest } from "@/types/database"

vi.mock("@/services/mentor-organization-workspace", async () => {
  const actual = await vi.importActual<typeof import("@/services/mentor-organization-workspace")>(
    "@/services/mentor-organization-workspace",
  )
  return {
    ...actual,
    loadAdminMentorStudentActivity: vi.fn(),
  }
})

vi.mock("@/services/mentor-additional-students", () => ({
  loadAdditionalMentorStudentWorkspace: vi.fn(),
}))

vi.mock("@/services/mentors", async () => {
  const actual = await vi.importActual<typeof import("@/services/mentors")>("@/services/mentors")
  return {
    ...actual,
    getMentor: vi.fn(),
  }
})

vi.mock("@/services/mentor-meetings", () => ({
  listMentorStudentMeetings: vi.fn(),
}))

vi.mock("@/services/admin-student-reviews", () => ({
  listAdminStudentReviews: vi.fn(),
}))

vi.mock("@/services/mentor-note-admin-comments", () => ({
  listMentorNoteAdminComments: vi.fn(),
}))

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => ({
    user: { id: "admin-user-1" },
    mentor: null,
    isAdmin: true,
    isMentor: false,
  }),
}))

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

function renderPage(path = "/mentors/mentor-1/students/student-1") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/mentors/:mentorId/students/:studentId" element={<AdminMentorStudentPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe("AdminMentorStudentPage", () => {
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
    vi.mocked(loadAdminMentorStudentActivity).mockResolvedValue([])
    vi.mocked(loadAdditionalMentorStudentWorkspace).mockResolvedValue(null)
    vi.mocked(listMentorStudentMeetings).mockResolvedValue([])
    vi.mocked(listAdminStudentReviews).mockResolvedValue([])
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([])
  })

  it("shows a missing student state when the mentor has no current activity with that student", async () => {
    renderPage()

    expect(await screen.findByText("Student not available")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Back to mentor" })).toHaveAttribute(
      "href",
      "/mentors/mentor-1?tab=students",
    )
  })

  it("shows the mentor's read-only activity with the student", async () => {
    vi.mocked(loadAdminMentorStudentActivity).mockResolvedValue([
      {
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
            ...pullRequest({ id: "pr-open", title: "Open change", state: "open", is_merged: false }),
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
      },
    ])
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([
      {
        id: "comment-1",
        note_id: null,
        goal_id: "goal-1",
        mentor_id: "mentor-1",
        student_id: "student-1",
        content: "test admin comment on mentor remark",
        author_name: "Administrator",
        created_by: "admin-1",
        created_at: "2026-12-31T10:41:34.000Z",
        updated_at: "2026-12-31T10:41:34.000Z",
        acknowledged_at: null,
        acknowledged_by: null,
      },
    ])
    vi.mocked(listMentorStudentMeetings).mockResolvedValue([
      {
        id: "meeting-1",
        mentor_id: "mentor-1",
        student_id: "student-1",
        organization_id: "org-1",
        title: "1:1 session with Ada Lovelace",
        description: null,
        start_at: "2026-12-26T06:45:00.000Z",
        end_at: "2026-12-26T07:15:00.000Z",
        timezone: "Asia/Kolkata",
        status: "completed",
        meeting_url: null,
        google_calendar_event_id: null,
        google_calendar_sync_status: "manual",
        cancelled_at: null,
        cancelled_by: null,
        completed_at: "2026-12-26T07:16:00.000Z",
        created_by: "user-1",
        created_at: "2026-12-26T06:00:00.000Z",
        updated_at: "2026-12-26T07:16:00.000Z",
      },
    ])

    renderPage()

    expect(await screen.findByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument()
    expect(screen.getByText("Priya Shah's mentoring activity with this student.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "All org activity" })).not.toBeInTheDocument()
    expect(screen.getByText("Opened first pull request")).toBeInTheDocument()
    expect(screen.getByText("Open a second pull request")).toBeInTheDocument()
    expect(screen.queryByText("test admin comment on mentor remark")).not.toBeInTheDocument()
    const goalCard = screen.getByText("Open a second pull request").closest("[data-slot=card]")
    expect(goalCard).not.toBeNull()
    expect(within(goalCard as HTMLElement).getByRole("img", { name: "Has administrator comments" })).toBeInTheDocument()
    await userEvent.click(
      within(goalCard as HTMLElement).getByRole("button", { name: "View details and administrator comments" }),
    )
    const goalDialog = screen.getByRole("dialog")
    expect(within(goalDialog).getByText("Administrator comments")).toBeInTheDocument()
    expect(within(goalDialog).getByText("test admin comment on mentor remark")).toBeInTheDocument()
    await userEvent.click(within(goalDialog).getByRole("button", { name: "Close" }))
    const goals = screen.getByRole("heading", { name: "Goals" })
    const history = screen.getByRole("heading", { name: "Mentoring History" })
    const organizations = screen.getByRole("heading", { name: "Organizations and repositories" })
    expect(goals.compareDocumentPosition(history) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(history.compareDocumentPosition(organizations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText("GitHub username")).not.toBeInTheDocument()
    expect(screen.queryByText("Cohort")).not.toBeInTheDocument()
    expect(screen.queryByText("Enrollment date")).not.toBeInTheDocument()
    expect(screen.queryByText("Assigned mentor")).not.toBeInTheDocument()
    expect(screen.queryByText(/GitHub profile:/)).not.toBeInTheDocument()
    expect(screen.getByText("Total PRs in NumFOCUS")).toBeInTheDocument()
    expect(screen.queryByText("Total PRs")).not.toBeInTheDocument()
    expect(screen.queryByText("Student identity and lifetime tracker totals.")).not.toBeInTheDocument()
    expect(screen.getByText("PRs reviewed")).toBeInTheDocument()
    expect(screen.getByText("Last meet on")).toBeInTheDocument()
    expect(screen.getByText("26/12/2026 12:15")).toBeInTheDocument()
    expect(screen.queryByText("Meets taken")).not.toBeInTheDocument()
    expect(screen.queryByText("Pending goals")).not.toBeInTheDocument()
    expect(screen.queryByText("Overdue goals")).not.toBeInTheDocument()
    expect(screen.queryByText("undefined")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Mark #\d+ as reviewed/ })).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Not reviewed #12" })).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Add note" })).not.toBeInTheDocument()
    expect(loadAdminMentorStudentActivity).toHaveBeenCalledWith("mentor-1", "student-1")
  })

  it("shows organization notes without a separate historical records view", async () => {
    vi.mocked(loadAdminMentorStudentActivity).mockResolvedValue([
      {
        student: {
          id: "student-1",
          full_name: "Aditya Sharma",
          github_username: "adityasharma-wrk",
          github_name: null,
          profile_url: "https://github.com/adityasharma-wrk",
          avatar_url: null,
          is_active: true,
          cohort_id: "cohort-1",
          enrolled_at: "2026-01-15T00:00:00.000Z",
          cohorts: { id: "cohort-1", name: "Alpha" },
          assigned_at: "2026-12-22T00:00:00.000Z",
        },
        organizationId: "org-1",
        organizationName: "FOSSASIA",
        stats: {
          totalPullRequests: 4,
          openPullRequests: 0,
          mergedPullRequests: 4,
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
            name: "FOSSASIA",
            kind: "gsoc",
            repositoryCount: 1,
            pullRequestCount: 4,
            mergedPullRequestCount: 4,
            openPullRequestCount: 0,
          },
        ],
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
            title: "good progress",
            content: "actively communicating and working on feedback",
            created_by: "user-1",
            created_at: "2026-12-22T18:24:41.000Z",
            updated_at: "2026-12-22T18:24:41.000Z",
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
          lastMentoringUpdate: "2026-12-22T18:24:41.000Z",
        },
        legacyNotes: [
          {
            id: "note-legacy",
            mentor_id: "mentor-1",
            student_id: "student-1",
            organization_id: null,
            note_type: "progress",
            title: "unscoped leftover",
            content: "This should stay hidden.",
            created_by: "user-1",
            created_at: "2026-12-22T18:24:41.000Z",
            updated_at: "2026-12-22T18:24:41.000Z",
          },
        ],
        legacyGoals: [],
      },
    ])

    renderPage()

    expect(await screen.findByRole("heading", { name: "Aditya Sharma" })).toBeInTheDocument()
    expect(screen.getByText("good progress")).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Historical records requiring review" })).not.toBeInTheDocument()
    expect(screen.queryByText("unscoped leftover")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add note" })).not.toBeInTheDocument()
  })

  it("shows one activity view with all-org and per-org filters", async () => {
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

    renderPage()

    expect(await screen.findByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "All org activity" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "FOSSASIA" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "NumFOCUS" })).toBeInTheDocument()
    expect(screen.getByText("NumFOCUS note")).toBeInTheDocument()
    expect(screen.getByText("FOSSASIA note")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "NumFOCUS change" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "FOSSASIA change" })).toBeInTheDocument()
    expect(screen.getAllByText("Mentoring summary")).toHaveLength(1)
    expect(screen.getByText("Total PRs in Priya Shah orgs")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "FOSSASIA" }))

    expect(screen.getByText("Total PRs in FOSSASIA")).toBeInTheDocument()
    expect(screen.getByText("FOSSASIA note")).toBeInTheDocument()
    expect(screen.queryByText("NumFOCUS note")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "FOSSASIA change" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "NumFOCUS change" })).not.toBeInTheDocument()
    expect(screen.getByText("Counts from this mentor's notes, goals, and pull request reviews in FOSSASIA.")).toBeInTheDocument()
  })

  it("shows a deleted-note notice when a notification opens a missing note", async () => {
    vi.mocked(loadAdminMentorStudentActivity).mockResolvedValue([
      {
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
          organizationCount: 1,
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
      },
    ])

    renderPage("/mentors/mentor-1/students/student-1?openNote=deleted-note")

    expect(await screen.findByRole("heading", { name: "Ada Lovelace" })).toBeInTheDocument()
    const overlay = screen.getByRole("alert")
    expect(overlay).toHaveTextContent("Note has been deleted.")
    expect(overlay).toHaveClass("fixed", "bottom-4", "left-4")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })
})
