import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorMentoringHistory } from "@/components/mentors/MentorMentoringHistory"
import {
  createMentorNoteAdminComment,
  deleteMentorNoteAdminComment,
  listMentorNoteAdminComments,
} from "@/services/mentor-note-admin-comments"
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

vi.mock("@/services/mentor-note-admin-comments", () => ({
  createMentorNoteAdminComment: vi.fn(),
  deleteMentorNoteAdminComment: vi.fn(),
  acknowledgeMentorNoteAdminComment: vi.fn(),
  listMentorNoteAdminComments: vi.fn(async () => []),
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
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([])
    HTMLElement.prototype.hasPointerCapture = () => false
    HTMLElement.prototype.setPointerCapture = () => {}
    HTMLElement.prototype.releasePointerCapture = () => {}
    HTMLElement.prototype.scrollIntoView = () => {}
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
    expect(screen.queryByText(/Priya Shah/)).not.toBeInTheDocument()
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

    await userEvent.click(screen.getByRole("combobox", { name: "Category" }))
    await userEvent.click(await screen.findByRole("option", { name: "Meeting Notes" }))
    expect(screen.getByText("Weekly check-in")).toBeInTheDocument()
    expect(screen.queryByText("General note")).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Add remark" }))
    await userEvent.type(screen.getByLabelText("Note"), "Follow up on the first pull request.")
    await userEvent.click(screen.getByRole("button", { name: "Add remark" }))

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

  it("shows three notes until Expand is clicked", async () => {
    render(
      <MentorMentoringHistory
        notes={[
          note({ id: "one", title: "Note one", created_at: "2026-12-22T10:00:00.000Z" }),
          note({ id: "two", title: "Note two", created_at: "2026-12-21T10:00:00.000Z" }),
          note({ id: "three", title: "Note three", created_at: "2026-12-20T10:00:00.000Z" }),
          note({ id: "four", title: "Note four", created_at: "2026-12-19T10:00:00.000Z" }),
        ]}
        mentorId="mentor-1"
        studentId="student-1"
        organizationId="org-1"
        authorName="Priya Shah"
      />,
    )

    expect(screen.getByText("Note one")).toBeInTheDocument()
    expect(screen.getByText("Note three")).toBeInTheDocument()
    expect(screen.queryByText("Note four")).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Expand" }))
    expect(screen.getByText("Note four")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Show less" }))
    expect(screen.queryByText("Note four")).not.toBeInTheDocument()
  })

  it("shows each note author's mentor name in the info dialog", async () => {
    render(
      <MentorMentoringHistory
        notes={[
          note({ id: "one", title: "Note one", created_at: "2026-12-22T10:00:00.000Z", mentor_id: "mentor-1" }),
          note({ id: "two", title: "Note two", created_at: "2026-12-21T10:00:00.000Z", mentor_id: "mentor-2" }),
        ]}
        studentId="student-1"
        authorNames={{ "mentor-1": "Priya Shah", "mentor-2": "Eshaan Walia" }}
        title="Mentoring notes"
      />,
    )

    expect(screen.getByRole("heading", { name: "Mentoring notes" })).toBeInTheDocument()
    expect(screen.queryByText("Given by: Priya Shah")).not.toBeInTheDocument()

    const infoButtons = screen.getAllByRole("button", { name: "View details and administrator comments" })
    await userEvent.click(infoButtons[0]!)
    const firstDialog = screen.getByRole("dialog")
    expect(within(firstDialog).getByText("Priya Shah")).toBeInTheDocument()

    await userEvent.click(within(firstDialog).getByRole("button", { name: "Close" }))
    await userEvent.click(infoButtons[1]!)
    const secondDialog = screen.getByRole("dialog")
    expect(within(secondDialog).getByText("Eshaan Walia")).toBeInTheDocument()
  })

  it("shows administrator comments in the note info dialog", async () => {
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
    render(
      <MentorMentoringHistory
        notes={[note({ id: "note-1", title: "Weekly check-in", created_at: "2026-12-21T10:00:00.000Z" })]}
        mentorId="mentor-1"
        studentId="student-1"
        noteAdminCommentsByNoteId={{
          "note-1": [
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
          ],
        }}
      />,
    )

    expect(screen.queryByText("Please add more detail.")).not.toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Has administrator comments" })).toHaveClass("text-muted-foreground")
    expect(screen.getByRole("button", { name: "View details and administrator comments" })).toHaveClass(
      "text-muted-foreground",
    )
    await userEvent.click(screen.getByRole("button", { name: "View details and administrator comments" }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByText("Administrator comments")).toBeInTheDocument()
    expect(await within(dialog).findByText("Please add more detail.")).toBeInTheDocument()
  })

  it("shows a saved administrator comment on the card without waiting for a parent reload", async () => {
    vi.mocked(createMentorNoteAdminComment).mockResolvedValue({
      id: "comment-new",
      note_id: "note-1",
      goal_id: null,
      mentor_id: "mentor-1",
      student_id: "student-1",
      content: "Please add more detail.",
      author_name: "Administrator",
      created_by: "admin-1",
      created_at: "2026-12-31T12:00:00.000Z",
      updated_at: "2026-12-31T12:00:00.000Z",
      acknowledged_at: null,
      acknowledged_by: null,
    })
    render(
      <MentorMentoringHistory
        notes={[note({ id: "note-1", title: "Weekly check-in", created_at: "2026-12-21T10:00:00.000Z" })]}
        mentorId="mentor-1"
        studentId="student-1"
        currentUserId="admin-1"
        canAdminCommentOnNotes
      />,
    )

    expect(screen.queryByRole("img", { name: "Has administrator comments" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "View details and administrator comments" }))
    await userEvent.type(screen.getByLabelText("Write a comment"), "Please add more detail.")
    await userEvent.click(screen.getByRole("button", { name: "Comment" }))
    expect(await screen.findByText("Please add more detail.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(screen.getByRole("img", { name: "Has administrator comments" })).toBeInTheDocument()
  })

  it("hides a deleted administrator comment on the card without waiting for a parent reload", async () => {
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
        created_at: "2026-12-31T12:00:00.000Z",
        updated_at: "2026-12-31T12:00:00.000Z",
        acknowledged_at: null,
        acknowledged_by: null,
      },
    ])
    vi.mocked(deleteMentorNoteAdminComment).mockResolvedValue()
    render(
      <MentorMentoringHistory
        notes={[note({ id: "note-1", title: "Weekly check-in", created_at: "2026-12-21T10:00:00.000Z" })]}
        mentorId="mentor-1"
        studentId="student-1"
        currentUserId="admin-1"
        canAdminCommentOnNotes
        noteAdminCommentsByNoteId={{
          "note-1": [
            {
              id: "comment-1",
              note_id: "note-1",
              goal_id: null,
              mentor_id: "mentor-1",
              student_id: "student-1",
              content: "Please add more detail.",
              author_name: "Administrator",
              created_by: "admin-1",
              created_at: "2026-12-31T12:00:00.000Z",
              updated_at: "2026-12-31T12:00:00.000Z",
              acknowledged_at: null,
              acknowledged_by: null,
            },
          ],
        }}
      />,
    )

    expect(screen.getByRole("img", { name: "Has administrator comments" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "View details and administrator comments" }))
    await userEvent.click(screen.getByRole("button", { name: "Delete" }))
    expect(screen.queryByText("Please add more detail.")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(screen.queryByRole("img", { name: "Has administrator comments" })).not.toBeInTheDocument()
  })

  it("shows a temporary notice when a deep-linked note has been deleted", () => {
    render(
      <MentorMentoringHistory
        notes={[note({ id: "note-1", title: "Weekly check-in", created_at: "2026-12-21T10:00:00.000Z" })]}
        mentorId="mentor-1"
        studentId="student-1"
        organizationId="org-1"
        initialOpenNoteId="deleted-note"
      />,
    )

    const overlay = screen.getByRole("alert")
    expect(overlay).toHaveTextContent("Note has been deleted.")
    expect(overlay).toHaveClass("fixed", "bottom-4", "left-4")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })
})
