import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorMentoringHistory } from "@/components/mentors/MentorMentoringHistory"
import {
  createMentorStudentNote,
  deleteMentorStudentNote,
  updateMentorStudentNote,
} from "@/services/mentor-mentoring"
import type { MentorStudentNote } from "@/types/database"

vi.mock("@/services/mentor-mentoring", () => ({
  createMentorStudentNote: vi.fn(),
  updateMentorStudentNote: vi.fn(),
  deleteMentorStudentNote: vi.fn(),
}))

function note(overrides: Partial<MentorStudentNote> & Pick<MentorStudentNote, "id" | "title" | "created_at">): MentorStudentNote {
  return {
    mentor_id: "mentor-1",
    student_id: "student-1",
    organization_id: "org-1",
    note_type: "general",
    content: "Noted progress.",
    created_by: "user-1",
    updated_at: overrides.created_at,
    ...overrides,
  }
}

describe("MentorMentoringHistory", () => {
  beforeEach(() => {
    vi.mocked(createMentorStudentNote).mockReset()
    vi.mocked(updateMentorStudentNote).mockReset()
    vi.mocked(deleteMentorStudentNote).mockReset()
  })

  it("shows the empty state and newest notes first", () => {
    const { rerender } = render(
      <MentorMentoringHistory notes={[]} mentorId="mentor-1" studentId="student-1" organizationId="org-1" authorName="Priya Shah" canEdit />,
    )

    expect(
      screen.getByText("No mentoring notes yet. Add your first observation to start tracking this student's progress."),
    ).toBeInTheDocument()

    rerender(
      <MentorMentoringHistory
        notes={[
          note({ id: "older", title: "Older note", created_at: "2026-12-18T10:00:00.000Z" }),
          note({
            id: "newer",
            title: "Weekly check-in",
            note_type: "meeting",
            created_at: "2026-12-21T10:00:00.000Z",
          }),
        ]}
        mentorId="mentor-1"
        studentId="student-1"
        organizationId="org-1"
        authorName="Priya Shah"
        canEdit
      />,
    )

    const titles = screen.getAllByText(/Older note|Weekly check-in/).map((node) => node.textContent)
    expect(titles[0]).toBe("Weekly check-in")
    expect(screen.getAllByText(/Priya Shah/).length).toBeGreaterThan(0)
  })

  it("filters notes by category and can add a remark", async () => {
    vi.mocked(createMentorStudentNote).mockResolvedValue(
      note({ id: "created", title: "New remark", created_at: "2026-12-22T10:00:00.000Z" }),
    )
    const onChanged = vi.fn()

    render(
      <MentorMentoringHistory
        notes={[
          note({ id: "general", title: "General note", created_at: "2026-12-18T10:00:00.000Z" }),
          note({
            id: "meeting",
            title: "Weekly check-in",
            note_type: "meeting",
            created_at: "2026-12-21T10:00:00.000Z",
          }),
        ]}
        mentorId="mentor-1"
        studentId="student-1"
        organizationId="org-1"
        authorName="Priya Shah"
        canEdit
        onChanged={onChanged}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Meeting Notes" }))
    expect(screen.getByText("Weekly check-in")).toBeInTheDocument()
    expect(screen.queryByText("General note")).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Add remark" }))
    await userEvent.type(screen.getByLabelText("Note"), "Follow up on the first pull request.")
    await userEvent.click(screen.getByRole("button", { name: "Add note" }))

    expect(createMentorStudentNote).toHaveBeenCalledWith({
      mentorId: "mentor-1",
      studentId: "student-1",
      organizationId: "org-1",
      noteType: "general",
      title: "",
      content: "Follow up on the first pull request.",
    })
    expect(onChanged).toHaveBeenCalled()
  })
})
