import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { FilterProvider } from "@/hooks/FilterProvider"
import { GsocModeProvider } from "@/hooks/GsocModeProvider"
import { StudentProfilePage } from "@/pages/StudentProfilePage"

vi.mock("@/services/students", () => ({
  getStudent: vi.fn(),
  listStudents: vi.fn(),
}))
vi.mock("@/services/cohorts", () => ({
  listCohorts: vi.fn(),
}))
vi.mock("@/services/repositories", () => ({
  listRepositories: vi.fn(),
}))
vi.mock("@/services/snapshots", () => ({
  listSnapshots: vi.fn(),
}))
vi.mock("@/services/contributions", () => ({
  listPullRequests: vi.fn(),
  listIssues: vi.fn(),
  listCommits: vi.fn(),
  listReviewsGiven: vi.fn(),
  listReviewsReceived: vi.fn(),
  countStudentPullRequestStates: vi.fn(),
  listContributedRepositories: vi.fn(),
  listAllPullRequests: vi.fn(),
  listAllIssues: vi.fn(),
  listContributionRecords: vi.fn(),
}))
vi.mock("@/services/gsoc-scope", () => ({
  loadGsocClassification: vi.fn(),
  scopedRepositoryIds: vi.fn(),
}))
vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => ({
    mentor: null,
    user: { id: "admin-user-1" },
    isAdmin: true,
    isMentor: false,
  }),
}))
vi.mock("@/services/organizations", () => ({
  listStudentOrganizationActivity: vi.fn(),
  listMentorOrganizationStudents: vi.fn(),
}))
vi.mock("@/services/gsoc-organizations", () => ({
  listGsocOrganizations: vi.fn(),
}))
vi.mock("@/services/mentor-mentoring", () => ({
  listMentorStudentNotes: vi.fn(),
  listMentorStudentGoals: vi.fn(),
}))
vi.mock("@/services/mentors", () => ({
  listMentors: vi.fn(),
}))
vi.mock("@/services/admins", () => ({
  listAdmins: vi.fn(),
}))
vi.mock("@/services/admin-student-reviews", () => ({
  listAdminStudentReviews: vi.fn(),
}))
vi.mock("@/services/mentor-note-admin-comments", () => ({
  listMentorNoteAdminComments: vi.fn(),
}))

import { listCohorts } from "@/services/cohorts"
import {
  listCommits,
  listContributedRepositories,
  listIssues,
  listPullRequests,
  listReviewsGiven,
  listReviewsReceived,
  countStudentPullRequestStates,
  listContributionRecords,
} from "@/services/contributions"
import { listRepositories } from "@/services/repositories"
import { listSnapshots } from "@/services/snapshots"
import { listGsocOrganizations } from "@/services/gsoc-organizations"
import { listMentorStudentGoals, listMentorStudentNotes } from "@/services/mentor-mentoring"
import { listAdmins } from "@/services/admins"
import { listAdminStudentReviews } from "@/services/admin-student-reviews"
import { listMentorNoteAdminComments } from "@/services/mentor-note-admin-comments"
import { listMentors } from "@/services/mentors"
import { listMentorOrganizationStudents, listStudentOrganizationActivity } from "@/services/organizations"
import { getStudent, listStudents } from "@/services/students"

describe("student profile data loading", () => {
  beforeEach(() => {
    vi.mocked(listCohorts).mockResolvedValue([])
    vi.mocked(listStudents).mockResolvedValue([])
    vi.mocked(listRepositories).mockResolvedValue([])
    vi.mocked(listSnapshots).mockResolvedValue([])
    vi.mocked(listPullRequests).mockResolvedValue({ rows: [], total: 0 })
    vi.mocked(listIssues).mockResolvedValue({ rows: [], total: 0 })
    vi.mocked(listCommits).mockResolvedValue({ rows: [], total: 0 })
    vi.mocked(listReviewsGiven).mockResolvedValue({ rows: [], total: 0 })
    vi.mocked(listReviewsReceived).mockResolvedValue([])
    vi.mocked(countStudentPullRequestStates).mockResolvedValue({ open: 0, merged: 0, closed: 0 })
    vi.mocked(listContributedRepositories).mockResolvedValue([])
    vi.mocked(listContributionRecords).mockResolvedValue({
      pullRequests: [],
      issues: [],
      commits: [],
      reviews: [],
    })
    vi.mocked(listMentorOrganizationStudents).mockResolvedValue([])
    vi.mocked(listStudentOrganizationActivity).mockResolvedValue([])
    vi.mocked(listGsocOrganizations).mockResolvedValue([])
    vi.mocked(listMentorStudentNotes).mockResolvedValue([])
    vi.mocked(listMentorStudentGoals).mockResolvedValue([])
    vi.mocked(listMentors).mockResolvedValue([])
    vi.mocked(listAdmins).mockResolvedValue([])
    vi.mocked(listAdminStudentReviews).mockResolvedValue([])
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([])
  })

  it("shows a not-found state when the student does not exist", async () => {
    vi.mocked(getStudent).mockResolvedValue(null)
    render(
      <MemoryRouter initialEntries={["/students/missing"]}>
        <FilterProvider>
          <GsocModeProvider>
            <Routes>
              <Route path="/students/:studentId" element={<StudentProfilePage />} />
            </Routes>
          </GsocModeProvider>
        </FilterProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText("Student not found")).toBeInTheDocument()
  })

  it("renders profile details from loaded student data", async () => {
    vi.mocked(getStudent).mockResolvedValue({
      id: "s1",
      cohort_id: "c1",
      github_username: "octocat",
      github_user_id: 1,
      full_name: "Ada Lovelace",
      github_name: "The Octocat",
      avatar_url: null,
      profile_url: "https://github.com/octocat",
      is_active: true,
      enrolled_at: "2026-01-01T00:00:00.000Z",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      cohorts: { id: "c1", name: "Alpha", is_active: true },
      student_sync_states: {
        student_id: "s1",
        last_synced_at: "2026-12-20T00:00:00.000Z",
        last_successful_sync_at: "2026-12-20T00:00:00.000Z",
        status: "success",
        error_message: null,
        retry_count: 0,
      },
    })

    render(
      <MemoryRouter initialEntries={["/students/s1"]}>
        <FilterProvider>
          <GsocModeProvider>
            <Routes>
              <Route path="/students/:studentId" element={<StudentProfilePage />} />
            </Routes>
          </GsocModeProvider>
        </FilterProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByRole("heading", { name: "Ada Lovelace", level: 3 })).toBeInTheDocument()
    const heading = screen.getByRole("heading", { name: "Student profile", level: 2 })
    expect(heading).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Ada Lovelace", level: 2 })).not.toBeInTheDocument()
    const dateRange = screen.getByText("Date range")
    const cohort = screen.getByText("Cohort")
    const repository = screen.getByText("Repository")
    expect(dateRange.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(cohort.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(repository.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText("Public GitHub contribution history for this enrolled student.")).not.toBeInTheDocument()
    expect(
      screen.queryByText("GitHub profile details are incomplete until synchronization validates this account."),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Range metrics come from daily snapshots/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Current merged count:/)).not.toBeInTheDocument()
    expect(screen.getByText(/@octocat/)).toBeInTheDocument()
    expect(screen.getByText("GitHub profile")).toBeInTheDocument()
    const totalPrs = screen.getByText("Total PRs")
    const mergedPrs = screen.getByText("Merged PRs")
    const openPrs = screen.getByText("Open PRs")
    const organizations = screen.getByRole("heading", { name: "GSoC Organizations" })
    expect(totalPrs.compareDocumentPosition(organizations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(mergedPrs.compareDocumentPosition(organizations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(openPrs.compareDocumentPosition(organizations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const goals = screen.getByRole("heading", { name: "Goals" })
    const adminReviews = screen.getByRole("heading", { name: "Admin reviews" })
    const notes = screen.getByRole("heading", { name: "Mentoring notes" })
    expect(goals.compareDocumentPosition(adminReviews) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(adminReviews.compareDocumentPosition(notes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(notes.compareDocumentPosition(organizations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.getByText("This student has no goals from mentors yet.")).toBeInTheDocument()
    expect(screen.getByText("This student has no mentoring notes from mentors yet.")).toBeInTheDocument()
    expect(listMentorStudentNotes).toHaveBeenCalledWith({ studentId: "s1" })
    expect(listMentorStudentGoals).toHaveBeenCalledWith({ studentId: "s1" })
  })

  it("shows goals and mentoring notes from every mentor above GSoC organizations", async () => {
    vi.mocked(getStudent).mockResolvedValue({
      id: "s1",
      cohort_id: "c1",
      github_username: "octocat",
      github_user_id: 1,
      full_name: "Ada Lovelace",
      github_name: "The Octocat",
      avatar_url: null,
      profile_url: "https://github.com/octocat",
      is_active: true,
      enrolled_at: "2026-01-01T00:00:00.000Z",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      cohorts: { id: "c1", name: "Alpha", is_active: true },
      student_sync_states: {
        student_id: "s1",
        last_synced_at: "2026-12-20T00:00:00.000Z",
        last_successful_sync_at: "2026-12-20T00:00:00.000Z",
        status: "success",
        error_message: null,
        retry_count: 0,
      },
    })
    vi.mocked(listMentors).mockResolvedValue([
      {
        id: "mentor-1",
        user_id: "user-1",
        full_name: "Priya Shah",
        github_username: null,
        email: "priya@example.com",
        is_active: true,
        created_at: "2026-12-01T00:00:00.000Z",
        updated_at: "2026-12-01T00:00:00.000Z",
        assigned_student_count: 1,
        assigned_organization_count: 1,
      },
      {
        id: "mentor-2",
        user_id: "user-2",
        full_name: "Eshaan Walia",
        github_username: null,
        email: "eshaan@example.com",
        is_active: true,
        created_at: "2026-12-01T00:00:00.000Z",
        updated_at: "2026-12-01T00:00:00.000Z",
        assigned_student_count: 1,
        assigned_organization_count: 1,
      },
    ])
    vi.mocked(listMentorStudentGoals).mockResolvedValue([
      {
        id: "goal-1",
        mentor_id: "mentor-1",
        student_id: "s1",
        organization_id: "org-1",
        title: "Open a second pull request",
        description: "Follow up after the first merge.",
        status: "pending",
        priority: "high",
        due_date: "2026-12-30",
        completed_at: null,
        created_by: "user-1",
        created_at: "2026-12-18T10:00:00.000Z",
        updated_at: "2026-12-18T10:00:00.000Z",
      },
      {
        id: "goal-2",
        mentor_id: "mentor-2",
        student_id: "s1",
        organization_id: null,
        title: "Write a weekly update",
        description: null,
        status: "in_progress",
        priority: "medium",
        due_date: null,
        completed_at: null,
        created_by: "user-2",
        created_at: "2026-12-20T10:00:00.000Z",
        updated_at: "2026-12-20T10:00:00.000Z",
      },
    ])
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([
      {
        id: "comment-1",
        note_id: null,
        goal_id: "goal-1",
        mentor_id: "mentor-1",
        student_id: "s1",
        content: "test admin comment on mentor remark",
        author_name: "Administrator",
        created_by: "admin-user-1",
        created_at: "2026-12-31T10:41:34.000Z",
        updated_at: "2026-12-31T10:41:34.000Z",
        acknowledged_at: null,
        acknowledged_by: null,
      },
    ])
    vi.mocked(listMentorStudentNotes).mockResolvedValue([
      {
        id: "note-1",
        mentor_id: "mentor-2",
        student_id: "s1",
        organization_id: "org-2",
        note_type: "meeting",
        title: "Weekly check-in",
        content: "Reviewed open pull requests.",
        created_by: "user-2",
        created_at: "2026-12-21T10:00:00.000Z",
        updated_at: "2026-12-21T10:00:00.000Z",
      },
      {
        id: "note-2",
        mentor_id: "mentor-1",
        student_id: "s1",
        organization_id: "org-1",
        note_type: "general",
        title: "First observation",
        content: "Started contributing.",
        created_by: "user-1",
        created_at: "2026-12-18T10:00:00.000Z",
        updated_at: "2026-12-18T10:00:00.000Z",
      },
    ])

    render(
      <MemoryRouter initialEntries={["/students/s1"]}>
        <FilterProvider>
          <GsocModeProvider>
            <Routes>
              <Route path="/students/:studentId" element={<StudentProfilePage />} />
            </Routes>
          </GsocModeProvider>
        </FilterProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByText("Open a second pull request")).toBeInTheDocument()
    expect(screen.queryByText("test admin comment on mentor remark")).not.toBeInTheDocument()
    const goalCard = screen.getByText("Open a second pull request").closest("[data-slot=card]")
    expect(goalCard).not.toBeNull()
    expect(within(goalCard as HTMLElement).getByRole("img", { name: "Has administrator comments" })).toBeInTheDocument()
    const otherGoalCard = screen.getByText("Write a weekly update").closest("[data-slot=card]")
    expect(otherGoalCard).not.toBeNull()
    expect(
      within(otherGoalCard as HTMLElement).queryByRole("img", { name: "Has administrator comments" }),
    ).not.toBeInTheDocument()
    await userEvent.click(
      within(goalCard as HTMLElement).getByRole("button", { name: "View details and administrator comments" }),
    )
    const goalDialog = screen.getByRole("dialog")
    expect(within(goalDialog).getByText("Administrator comments")).toBeInTheDocument()
    expect(within(goalDialog).getByText("test admin comment on mentor remark")).toBeInTheDocument()
    await userEvent.click(within(goalDialog).getByRole("button", { name: "Close" }))
    expect(screen.getByText("Write a weekly update")).toBeInTheDocument()
    expect(screen.getByText("Weekly check-in")).toBeInTheDocument()
    expect(screen.getByText("First observation")).toBeInTheDocument()
    expect(screen.queryByText(/Given by:/)).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add goal" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add remark" })).not.toBeInTheDocument()
    const notes = screen.getByRole("heading", { name: "Mentoring notes" })
    const organizations = screen.getByRole("heading", { name: "GSoC Organizations" })
    expect(notes.compareDocumentPosition(organizations) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it("does not show mentoring goals or notes on the mentor student activity profile", async () => {
    vi.mocked(getStudent).mockResolvedValue({
      id: "s1",
      cohort_id: "c1",
      github_username: "octocat",
      github_user_id: 1,
      full_name: "Ada Lovelace",
      github_name: "The Octocat",
      avatar_url: null,
      profile_url: "https://github.com/octocat",
      is_active: true,
      enrolled_at: "2026-01-01T00:00:00.000Z",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      cohorts: { id: "c1", name: "Alpha", is_active: true },
      student_sync_states: {
        student_id: "s1",
        last_synced_at: "2026-12-20T00:00:00.000Z",
        last_successful_sync_at: "2026-12-20T00:00:00.000Z",
        status: "success",
        error_message: null,
        retry_count: 0,
      },
    })

    render(
      <MemoryRouter initialEntries={["/mentor/activity/s1"]}>
        <FilterProvider>
          <GsocModeProvider>
            <Routes>
              <Route
                path="/mentor/activity/:studentId"
                element={<StudentProfilePage readOnly listPath="/mentor/activity" />}
              />
            </Routes>
          </GsocModeProvider>
        </FilterProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByRole("heading", { name: "Ada Lovelace", level: 3 })).toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Goals" })).not.toBeInTheDocument()
    expect(screen.queryByRole("heading", { name: "Mentoring notes" })).not.toBeInTheDocument()
    expect(await screen.findByRole("heading", { name: "Admin reviews" })).toBeInTheDocument()
    expect(listMentorStudentNotes).not.toHaveBeenCalled()
    expect(listMentorStudentGoals).not.toHaveBeenCalled()
    expect(listMentors).not.toHaveBeenCalled()
    expect(listAdmins).not.toHaveBeenCalled()
    expect(listAdminStudentReviews).toHaveBeenCalledWith({ studentId: "s1" })
  })
})
