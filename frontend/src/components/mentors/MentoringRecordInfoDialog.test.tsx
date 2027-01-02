import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { MentoringRecordInfoDialog } from "@/components/mentors/MentoringRecordInfoDialog"
import type { MentorNoteAdminComment, MentorStudentNote } from "@/types/database"

vi.mock("@/services/mentor-note-admin-comments", () => ({
  acknowledgeMentorNoteAdminComment: vi.fn(),
  createMentorNoteAdminComment: vi.fn(),
  deleteMentorNoteAdminComment: vi.fn(),
}))

import {
  acknowledgeMentorNoteAdminComment,
  createMentorNoteAdminComment,
  deleteMentorNoteAdminComment,
} from "@/services/mentor-note-admin-comments"

const note: MentorStudentNote = {
  id: "note-1",
  mentor_id: "mentor-1",
  student_id: "student-1",
  organization_id: "org-1",
  note_type: "progress",
  title: "Weekly check-in",
  content: "Strong commits this week.",
  created_by: "user-1",
  created_at: "2026-12-30T10:00:00.000Z",
  updated_at: "2026-12-30T10:00:00.000Z",
}

const comment: MentorNoteAdminComment = {
  id: "comment-1",
  note_id: "note-1",
  goal_id: null,
  mentor_id: "mentor-1",
  student_id: "student-1",
  content: "Follow up",
  author_name: "Admin",
  created_by: "admin-1",
  created_at: "2026-12-30T11:00:00.000Z",
  updated_at: "2026-12-30T11:00:00.000Z",
  acknowledged_at: null,
  acknowledged_by: null,
}

describe("MentoringRecordInfoDialog", () => {
  it("shows the full note and administrator comments", () => {
    render(
      <MentoringRecordInfoDialog
        open
        onOpenChange={vi.fn()}
        note={note}
        mentorLabel="Priya Shah"
        comments={[]}
      />,
    )
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(screen.getByText("Strong commits this week.")).toBeInTheDocument()
    expect(screen.queryByText("Administrator comments")).not.toBeInTheDocument()
  })

  it("lets administrators save a comment", async () => {
    const onChanged = vi.fn()
    vi.mocked(createMentorNoteAdminComment).mockResolvedValue({
      id: "comment-1",
      note_id: "note-1",
      goal_id: null,
      mentor_id: "mentor-1",
      student_id: "student-1",
      content: "Please add more detail.",
      author_name: "Admin",
      created_by: "admin-1",
      created_at: "2026-12-30T11:00:00.000Z",
      updated_at: "2026-12-30T11:00:00.000Z",
      acknowledged_at: null,
      acknowledged_by: null,
    })
    render(
      <MentoringRecordInfoDialog
        open
        onOpenChange={vi.fn()}
        note={note}
        mentorLabel="Priya Shah"
        comments={[]}
        canAdminComment
        onChanged={onChanged}
      />,
    )
    await userEvent.type(screen.getByLabelText("Write a comment"), "Please add more detail.")
    await userEvent.click(screen.getByRole("button", { name: "Comment" }))
    expect(createMentorNoteAdminComment).toHaveBeenCalled()
    expect(onChanged).toHaveBeenCalled()
    expect(await screen.findByText("Please add more detail.")).toBeInTheDocument()
    expect(screen.getByText("Administrator comments")).toBeInTheDocument()
  })

  it("lets mentors acknowledge comments without a compose box", async () => {
    const onChanged = vi.fn()
    vi.mocked(acknowledgeMentorNoteAdminComment).mockResolvedValue({
      ...comment,
      acknowledged_at: "2026-12-30T12:00:00.000Z",
      acknowledged_by: "mentor-user",
    })
    render(
      <MentoringRecordInfoDialog
        open
        onOpenChange={vi.fn()}
        note={note}
        mentorLabel="Priya Shah"
        canMentorAcknowledge
        comments={[comment]}
        onChanged={onChanged}
      />,
    )
    expect(screen.queryByLabelText("Write a comment")).not.toBeInTheDocument()
    expect(screen.getByText("Follow up")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Acknowledge" }))
    expect(acknowledgeMentorNoteAdminComment).toHaveBeenCalledWith("comment-1")
  })

  it("removes a deleted administrator comment immediately", async () => {
    const onCommentDeleted = vi.fn()
    vi.mocked(deleteMentorNoteAdminComment).mockResolvedValue()
    render(
      <MentoringRecordInfoDialog
        open
        onOpenChange={vi.fn()}
        note={note}
        mentorLabel="Priya Shah"
        currentUserId="admin-1"
        canAdminComment
        comments={[comment]}
        onCommentDeleted={onCommentDeleted}
      />,
    )
    await userEvent.click(screen.getByRole("button", { name: "Delete" }))
    expect(deleteMentorNoteAdminComment).toHaveBeenCalledWith("comment-1")
    expect(onCommentDeleted).toHaveBeenCalledWith("comment-1")
    expect(screen.queryByText("Follow up")).not.toBeInTheDocument()
  })

  it("shows a newly arrived administrator comment from the shared comment list", () => {
    const { rerender } = render(
      <MentoringRecordInfoDialog
        open
        onOpenChange={vi.fn()}
        note={note}
        mentorLabel="Priya Shah"
        comments={[]}
      />,
    )
    expect(screen.queryByText("Please add more detail.")).not.toBeInTheDocument()

    rerender(
      <MentoringRecordInfoDialog
        open
        onOpenChange={vi.fn()}
        note={note}
        mentorLabel="Priya Shah"
        comments={[
          {
            ...comment,
            id: "comment-fresh",
            content: "Please add more detail.",
            created_at: "2026-12-31T12:00:00.000Z",
            updated_at: "2026-12-31T12:00:00.000Z",
          },
        ]}
      />,
    )
    expect(screen.getByText("Please add more detail.")).toBeInTheDocument()
  })

  it("drops an administrator comment when the shared comment list no longer includes it", () => {
    const { rerender } = render(
      <MentoringRecordInfoDialog
        open
        onOpenChange={vi.fn()}
        note={note}
        mentorLabel="Priya Shah"
        comments={[comment]}
      />,
    )
    expect(screen.getByText("Follow up")).toBeInTheDocument()

    rerender(
      <MentoringRecordInfoDialog
        open
        onOpenChange={vi.fn()}
        note={note}
        mentorLabel="Priya Shah"
        comments={[]}
      />,
    )
    expect(screen.queryByText("Follow up")).not.toBeInTheDocument()
  })
})
