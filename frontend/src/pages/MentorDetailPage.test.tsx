import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorDetailPage } from "@/pages/MentorDetailPage"
import { loadMentorAdditionalStudentRows } from "@/services/mentor-additional-students"
import { listMentorMeetings } from "@/services/mentor-meetings"
import { listMentorStudentGoals, listMentorStudentNotes } from "@/services/mentor-mentoring"
import { listMentorNoteAdminComments } from "@/services/mentor-note-admin-comments"
import { loadAdminMentorOrganizationMonitoring } from "@/services/mentor-organization-workspace"
import { getMentor } from "@/services/mentors"
import { listOrganizationDirectory, listStudentsByIds } from "@/services/organizations"
import type { MentorMeetingView } from "@/types/meetings"

vi.mock("@/services/mentor-organization-workspace", async () => {
  const actual = await vi.importActual<typeof import("@/services/mentor-organization-workspace")>(
    "@/services/mentor-organization-workspace",
  )
  return {
    ...actual,
    loadAdminMentorOrganizationMonitoring: vi.fn(),
  }
})

vi.mock("@/services/mentors", async () => {
  const actual = await vi.importActual<typeof import("@/services/mentors")>("@/services/mentors")
  return {
    ...actual,
    getMentor: vi.fn(),
    setMentorActive: vi.fn(),
    updateMentor: vi.fn(),
  }
})

vi.mock("@/services/organizations", () => ({
  assignOrganizationToMentor: vi.fn(),
  listOrganizationDirectory: vi.fn(),
  listStudentsByIds: vi.fn(),
  unassignOrganizationFromMentor: vi.fn(),
}))

vi.mock("@/services/mentor-meetings", () => ({
  listMentorMeetings: vi.fn().mockResolvedValue([]),
  upcomingMeetings: () => [],
}))

vi.mock("@/services/mentor-additional-students", () => ({
  loadMentorAdditionalStudentRows: vi.fn(),
}))

vi.mock("@/services/mentor-mentoring", () => ({
  listMentorStudentNotes: vi.fn(),
  listMentorStudentGoals: vi.fn(),
}))

vi.mock("@/services/mentor-note-admin-comments", () => ({
  listMentorNoteAdminComments: vi.fn(),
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
    vi.mocked(listMentorMeetings).mockResolvedValue([])
    vi.mocked(loadMentorAdditionalStudentRows).mockResolvedValue([])
    vi.mocked(listMentorStudentNotes).mockResolvedValue([])
    vi.mocked(listMentorStudentGoals).mockResolvedValue([])
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([])
    vi.mocked(listStudentsByIds).mockResolvedValue([])
    vi.mocked(loadAdminMentorOrganizationMonitoring).mockResolvedValue({
      assignedOrganizationCount: 1,
      uniqueStudentCount: 1,
      openPullRequests: 2,
      totalPullRequests: 3,
      mergedPullRequests: 1,
      reviewedPullRequests: 1,
      pendingPullRequests: 2,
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
          totalPullRequests: 3,
          reviewedPullRequests: 1,
          pendingPullRequests: 2,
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
              totalPullRequests: 3,
              reviewedPullRequests: 1,
              pendingPullRequests: 2,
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
    expect(screen.queryByText("Organization Students")).not.toBeInTheDocument()
    expect(
      screen.getByText(
        "Students appear here when they have contribution activity in an organization assigned to this mentor.",
      ),
    ).toBeInTheDocument()
    expect(screen.getByText("Additional Students")).toBeInTheDocument()
    expect(screen.getByText("This mentor has no additional students.")).toBeInTheDocument()
    expect(
      screen.queryByText(/Organization students \d+ · Additional students \d+ · Total unique students \d+/),
    ).not.toBeInTheDocument()
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument()
    expect(screen.getByText("@adalovelace")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add Students" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Remove from My Students" })).not.toBeInTheDocument()
    expect(screen.getByText("NumFOCUS")).toBeInTheDocument()
    expect(screen.getByText("2 open PRs · 1 merged PR")).toBeInTheDocument()
    expect(screen.queryByText(/Last activity/)).not.toBeInTheDocument()

    await user.click(screen.getByRole("link", { name: /Ada Lovelace/ }))
    expect(await screen.findByText("Mentor student activity")).toBeInTheDocument()
  })

  it("shows additional students separately from organization students", async () => {
    vi.mocked(loadMentorAdditionalStudentRows).mockResolvedValue([
      {
        id: "rel-1",
        mentor_id: "mentor-1",
        student_id: "student-2",
        added_at: "2026-12-20T00:00:00.000Z",
        added_by: "user-1",
        is_active: true,
        removed_at: null,
        removed_by: null,
        created_at: "2026-12-20T00:00:00.000Z",
        updated_at: "2026-12-20T00:00:00.000Z",
        studentName: "Grace Hopper",
        githubUsername: "ghopper",
        avatarUrl: null,
        cohortName: "Alpha",
        openPullRequests: 1,
        mergedPullRequests: 2,
        lastActivityAt: "2026-12-11T00:00:00.000Z",
        lastMentoringUpdate: null,
        nextMeetingAt: null,
        alsoOrganizationStudent: false,
      },
      {
        id: "rel-2",
        mentor_id: "mentor-1",
        student_id: "student-1",
        added_at: "2026-12-20T00:00:00.000Z",
        added_by: "user-1",
        is_active: true,
        removed_at: null,
        removed_by: null,
        created_at: "2026-12-20T00:00:00.000Z",
        updated_at: "2026-12-20T00:00:00.000Z",
        studentName: "Ada Lovelace",
        githubUsername: "adalovelace",
        avatarUrl: null,
        cohortName: "Alpha",
        openPullRequests: 2,
        mergedPullRequests: 1,
        lastActivityAt: "2026-12-10T00:00:00.000Z",
        lastMentoringUpdate: null,
        nextMeetingAt: null,
        alsoOrganizationStudent: true,
      },
    ])

    renderPage("/mentors/mentor-1?tab=students")

    expect(await screen.findByText("Ada Lovelace")).toBeInTheDocument()
    expect(screen.getByText("Additional Students")).toBeInTheDocument()
    expect(
      screen.getByText("Students this mentor mentors independently, outside assigned organizations."),
    ).toBeInTheDocument()
    expect(screen.getByText("Grace Hopper")).toBeInTheDocument()
    expect(screen.getByText("@ghopper")).toBeInTheDocument()
    expect(screen.getByText("1 open PR · 2 merged PRs")).toBeInTheDocument()
    expect(screen.getAllByText("Ada Lovelace")).toHaveLength(1)
    expect(screen.queryByRole("button", { name: "Add Students" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Remove from My Students" })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Grace Hopper/ })).toHaveAttribute(
      "href",
      "/mentors/mentor-1/students/student-2",
    )
  })

  it("keeps one Students count on the mentor overview", async () => {
    renderPage()

    expect(await screen.findByText("Assigned organizations")).toBeInTheDocument()
    expect(screen.getAllByText("Students").length).toBeGreaterThan(0)
    expect(screen.queryByText("Organization students")).not.toBeInTheDocument()
    expect(screen.queryByText("Additional students")).not.toBeInTheDocument()
    expect(screen.getByText("Meets taken")).toBeInTheDocument()
    expect(screen.queryByText("Meets taken this week")).not.toBeInTheDocument()
    expect(screen.getByText("Total PRs")).toBeInTheDocument()
    expect(screen.queryByText("Open PRs")).not.toBeInTheDocument()
    expect(screen.getByText("Total PRs").closest("[data-slot=card]")?.textContent).toContain("3")
    expect(screen.getByText("Reviewed PRs")).toBeInTheDocument()
    expect(screen.getByText("Reviewed PRs").closest("[data-slot=card]")?.textContent).toContain("1")
    expect(screen.getByRole("tab", { name: "Recent notes and goals" })).toBeInTheDocument()
    expect(screen.queryByText("To view all goals and notes, visit the student's profile.")).not.toBeInTheDocument()
  })

  it("reveals the latest mentor goals and note for a student", async () => {
    const user = userEvent.setup()
    vi.mocked(listMentorStudentGoals).mockResolvedValue([
      {
        id: "goal-1",
        mentor_id: "mentor-1",
        student_id: "student-1",
        organization_id: "org-1",
        title: "Open a second pull request",
        description: null,
        status: "pending",
        priority: "medium",
        due_date: null,
        completed_at: null,
        created_by: "user-1",
        created_at: "2026-12-20T10:00:00.000Z",
        updated_at: "2026-12-20T10:00:00.000Z",
      },
    ])
    vi.mocked(listMentorStudentNotes).mockResolvedValue([
      {
        id: "note-1",
        mentor_id: "mentor-1",
        student_id: "student-1",
        organization_id: "org-1",
        note_type: "progress",
        title: "Latest check-in",
        content: "Ada opened a follow-up pull request.",
        created_by: "user-1",
        created_at: "2026-12-21T10:00:00.000Z",
        updated_at: "2026-12-21T10:00:00.000Z",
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

    renderPage("/mentors/mentor-1?tab=notes")

    expect(await screen.findByRole("tab", { name: "Recent notes and goals" })).toBeInTheDocument()
    expect(screen.getByText("To view all goals and notes, visit the student's profile.")).toBeInTheDocument()
    expect(screen.queryByText("Open a second pull request")).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /Ada Lovelace/ }))
    expect(screen.getByText("Open a second pull request")).toBeInTheDocument()
    expect(screen.queryByText("test admin comment on mentor remark")).not.toBeInTheDocument()
    const goalCard = screen.getByText("Open a second pull request").closest("[data-slot=card]")
    expect(goalCard).not.toBeNull()
    await user.click(
      within(goalCard as HTMLElement).getByRole("button", { name: "View details and administrator comments" }),
    )
    expect(screen.getByRole("dialog")).toHaveTextContent("test admin comment on mentor remark")
    await user.click(screen.getByRole("button", { name: "Close" }))
    expect(screen.getByText("Latest check-in")).toBeInTheDocument()
    expect(screen.getByText("Ada opened a follow-up pull request.")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Goals" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Mentoring History" })).toBeInTheDocument()
  })

  it("counts every held meeting on the mentor overview", async () => {
    const meeting = (
      id: string,
      startAt: string,
      endAt: string,
      status: MentorMeetingView["status"],
    ): MentorMeetingView => ({
      id,
      mentor_id: "mentor-1",
      student_id: "student-1",
      organization_id: "org-1",
      title: "1:1 session with Ada Lovelace",
      description: null,
      start_at: startAt,
      end_at: endAt,
      timezone: "Asia/Kolkata",
      status,
      meeting_url: null,
      google_calendar_event_id: null,
      google_calendar_sync_status: "manual",
      cancelled_at: status === "cancelled" ? startAt : null,
      cancelled_by: null,
      completed_at: status === "completed" ? endAt : null,
      created_by: "user-1",
      created_at: startAt,
      updated_at: startAt,
      studentName: "Ada Lovelace",
      githubUsername: "adalovelace",
      organizationName: "NumFOCUS",
    })
    vi.mocked(listMentorMeetings).mockResolvedValue([
      meeting("held", "2026-12-28T04:30:00.000Z", "2026-12-28T05:00:00.000Z", "completed"),
      meeting("cancelled", "2026-12-28T06:30:00.000Z", "2026-12-28T07:00:00.000Z", "cancelled"),
      meeting("earlier", "2026-12-20T04:30:00.000Z", "2026-12-20T05:00:00.000Z", "completed"),
    ])

    renderPage()

    expect(await screen.findByText("Meets taken")).toBeInTheDocument()
    expect(screen.getByText("Meets taken").closest("[data-slot=card]")?.textContent).toContain("2")
  })

  it("shows a read-only mentor calendar", async () => {
    const user = userEvent.setup()
    renderPage()

    expect(await screen.findByRole("tab", { name: "Calendar" })).toBeInTheDocument()
    await user.click(screen.getByRole("tab", { name: "Calendar" }))
    expect(screen.getByText("Previous week")).toBeInTheDocument()
    expect(screen.getByText("Today")).toBeInTheDocument()
    expect(screen.getByText("Next week")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Schedule meeting" })).not.toBeInTheDocument()
  })
})
