import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"

import { MentorRecentNotesGoals } from "@/components/mentors/MentorRecentNotesGoals"
import { listMentorNoteAdminComments } from "@/services/mentor-note-admin-comments"
import type { MentorStudentGoal, MentorStudentNote } from "@/types/database"

vi.mock("@/services/mentor-note-admin-comments", () => ({
  listMentorNoteAdminComments: vi.fn(async () => []),
}))

const goals: MentorStudentGoal[] = [
  {
    id: "goal-new",
    mentor_id: "mentor-1",
    student_id: "student-1",
    organization_id: "org-1",
    title: "Open a second pull request",
    description: "Follow up on review comments.",
    status: "in_progress",
    priority: "medium",
    due_date: "2026-12-24",
    completed_at: null,
    created_by: "user-1",
    created_at: "2026-12-20T10:00:00.000Z",
    updated_at: "2026-12-20T10:00:00.000Z",
  },
  {
    id: "goal-old",
    mentor_id: "mentor-1",
    student_id: "student-1",
    organization_id: "org-1",
    title: "Older goal",
    description: null,
    status: "pending",
    priority: "low",
    due_date: null,
    completed_at: null,
    created_by: "user-1",
    created_at: "2026-12-01T10:00:00.000Z",
    updated_at: "2026-12-01T10:00:00.000Z",
  },
]

const notes: MentorStudentNote[] = [
  {
    id: "note-new",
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
  {
    id: "note-old",
    mentor_id: "mentor-1",
    student_id: "student-1",
    organization_id: "org-1",
    note_type: "general",
    title: "Older note",
    content: "Earlier observation.",
    created_by: "user-1",
    created_at: "2026-12-10T10:00:00.000Z",
    updated_at: "2026-12-10T10:00:00.000Z",
  },
]

describe("MentorRecentNotesGoals", () => {
  it("reveals the latest goals and note after a student is opened", async () => {
    const user = userEvent.setup()
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([
      {
        id: "comment-1",
        note_id: null,
        goal_id: "goal-new",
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
    render(
      <MemoryRouter>
        <MentorRecentNotesGoals
          students={[{ studentId: "student-1", studentName: "Ada Lovelace" }]}
          notes={notes}
          goals={goals}
          mentorId="mentor-1"
          mentorName="Priya Shah"
          studentPath={(studentId) => `/mentors/mentor-1/students/${studentId}`}
          goalAdminCommentsByGoalId={{
            "goal-new": [
              {
                id: "comment-1",
                note_id: null,
                goal_id: "goal-new",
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
            ],
          }}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText("To view all goals and notes, visit the student's profile.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Ada Lovelace/ })).toBeInTheDocument()
    expect(screen.queryByText("Open a second pull request")).not.toBeInTheDocument()
    expect(screen.queryByText("Latest check-in")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /Ada Lovelace/ }))

    expect(screen.getByRole("heading", { name: "Goals" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Mentoring History" })).toBeInTheDocument()
    expect(screen.getByText("Open a second pull request")).toBeInTheDocument()
    expect(screen.queryByText("Please add more detail.")).not.toBeInTheDocument()
    const goalCard = screen.getByText("Open a second pull request").closest("[data-slot=card]")
    expect(goalCard).not.toBeNull()
    await user.click(
      within(goalCard as HTMLElement).getByRole("button", { name: "View details and administrator comments" }),
    )
    expect(await screen.findByRole("dialog")).toHaveTextContent("Please add more detail.")
    await user.click(screen.getByRole("button", { name: "Close" }))
    expect(screen.getByText("Older goal")).toBeInTheDocument()
    expect(screen.getByText("Latest check-in")).toBeInTheDocument()
    expect(screen.queryByText("Older note")).not.toBeInTheDocument()
    expect(screen.getByText("Open a second pull request").closest("[data-slot=card]")).not.toBeNull()
    expect(screen.getByText("Latest check-in").closest("[data-slot=card]")).not.toBeNull()
    expect(screen.getByRole("link", { name: "Open student profile" })).toHaveAttribute(
      "href",
      "/mentors/mentor-1/students/student-1",
    )
  })
})
