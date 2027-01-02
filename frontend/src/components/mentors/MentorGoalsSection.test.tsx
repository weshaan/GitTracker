import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorGoalsSection } from "@/components/mentors/MentorGoalsSection"
import {
  createMentorNoteAdminComment,
  deleteMentorNoteAdminComment,
  listMentorNoteAdminComments,
} from "@/services/mentor-note-admin-comments"
import { createMentorStudentGoal, updateMentorStudentGoal } from "@/services/mentor-mentoring"
import type { MentorStudentGoal } from "@/types/database"

vi.mock("@/services/mentor-mentoring", () => ({
  createMentorStudentGoal: vi.fn(),
  updateMentorStudentGoal: vi.fn(),
  deleteMentorStudentGoal: vi.fn(),
}))

vi.mock("@/services/mentor-note-admin-comments", () => ({
  createMentorNoteAdminComment: vi.fn(),
  deleteMentorNoteAdminComment: vi.fn(),
  acknowledgeMentorNoteAdminComment: vi.fn(),
  listMentorNoteAdminComments: vi.fn(async () => []),
}))

function goal(
  overrides: Partial<MentorStudentGoal> & Pick<MentorStudentGoal, "id" | "title" | "status">,
): MentorStudentGoal {
  return {
    mentor_id: "mentor-1",
    student_id: "student-1",
    organization_id: "org-1",
    description: "Follow up on the first contribution.",
    priority: "high",
    due_date: "2026-12-01",
    completed_at: overrides.status === "completed" ? "2026-12-20T10:00:00.000Z" : null,
    created_by: "user-1",
    created_at: "2026-12-18T10:00:00.000Z",
    updated_at: "2026-12-18T10:00:00.000Z",
    ...overrides,
  }
}

describe("MentorGoalsSection", () => {
  beforeEach(() => {
    vi.mocked(createMentorStudentGoal).mockReset()
    vi.mocked(updateMentorStudentGoal).mockReset()
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([])
    HTMLElement.prototype.hasPointerCapture = () => false
    HTMLElement.prototype.setPointerCapture = () => {}
    HTMLElement.prototype.releasePointerCapture = () => {}
    HTMLElement.prototype.scrollIntoView = () => {}
  })

  it("shows overdue goals and filters by status", async () => {
    render(
      <MentorGoalsSection
        goals={[
          goal({ id: "pending", title: "Open a second pull request", status: "pending" }),
          goal({
            id: "done",
            title: "Open the first pull request",
            status: "completed",
            due_date: "2026-12-10",
          }),
        ]}
        mentorId="mentor-1"
        studentId="student-1"
        organizationId="org-1"
        canEdit
      />,
    )

    expect(screen.getByText("Open a second pull request")).toBeInTheDocument()
    expect(screen.queryByRole("img", { name: "Has administrator comments" })).not.toBeInTheDocument()
    expect(screen.queryByText("Overdue")).not.toBeInTheDocument()

    const infoButtons = screen.getAllByRole("button", { name: "View details and administrator comments" })
    await userEvent.click(infoButtons[0]!)
    const pendingDialog = screen.getByRole("dialog")
    await userEvent.click(within(pendingDialog).getByRole("button", { name: "Details" }))
    expect(within(pendingDialog).getByText("Overdue")).toBeInTheDocument()
    await userEvent.click(within(pendingDialog).getByRole("button", { name: "Close" }))

    await userEvent.click(infoButtons[1]!)
    const completedDialog = screen.getByRole("dialog")
    await userEvent.click(within(completedDialog).getByRole("button", { name: "Details" }))
    expect(within(completedDialog).getByText(/20\/12\/2026 15:30 IST/)).toBeInTheDocument()
    await userEvent.click(within(completedDialog).getByRole("button", { name: "Close" }))

    await userEvent.click(screen.getByRole("combobox", { name: "Status" }))
    await userEvent.click(await screen.findByRole("option", { name: "Completed" }))
    expect(screen.getByText("Open the first pull request")).toBeInTheDocument()
    expect(screen.queryByText("Open a second pull request")).not.toBeInTheDocument()
  })

  it("marks a goal completed and can reopen it", async () => {
    const pending = goal({ id: "pending", title: "Open a second pull request", status: "pending" })
    vi.mocked(updateMentorStudentGoal).mockResolvedValue({
      ...pending,
      status: "completed",
      completed_at: "2026-12-22T10:00:00.000Z",
    })
    const onChanged = vi.fn()

    const { rerender } = render(
      <MentorGoalsSection
        goals={[pending]}
        mentorId="mentor-1"
        studentId="student-1"
        organizationId="org-1"
        canEdit
        onChanged={onChanged}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Mark completed" }))
    expect(updateMentorStudentGoal).toHaveBeenCalledWith("pending", {
      title: "Open a second pull request",
      description: "Follow up on the first contribution.",
      status: "completed",
      priority: "high",
      dueDate: "2026-12-01",
    })
    expect(onChanged).toHaveBeenCalled()

    rerender(
      <MentorGoalsSection
        goals={[{ ...pending, status: "completed", completed_at: "2026-12-22T10:00:00.000Z" }]}
        mentorId="mentor-1"
        studentId="student-1"
        organizationId="org-1"
        canEdit
        onChanged={onChanged}
      />,
    )
    expect(screen.getByRole("button", { name: "Reopen" })).toBeInTheDocument()
  })

  it("shows three goals until Expand is clicked", async () => {
    render(
      <MentorGoalsSection
        goals={[
          goal({ id: "one", title: "Goal one", status: "pending" }),
          goal({ id: "two", title: "Goal two", status: "pending" }),
          goal({ id: "three", title: "Goal three", status: "pending" }),
          goal({ id: "four", title: "Goal four", status: "pending" }),
        ]}
        mentorId="mentor-1"
        studentId="student-1"
        organizationId="org-1"
      />,
    )

    expect(screen.getByText("Goal one")).toBeInTheDocument()
    expect(screen.getByText("Goal three")).toBeInTheDocument()
    expect(screen.queryByText("Goal four")).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Expand" }))
    expect(screen.getByText("Goal four")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Show less" }))
    expect(screen.queryByText("Goal four")).not.toBeInTheDocument()
  })

  it("shows the mentor name on each goal in the info dialog when author names are provided", async () => {
    render(
      <MentorGoalsSection
        goals={[
          goal({ id: "one", title: "Goal one", status: "pending", mentor_id: "mentor-1" }),
          goal({ id: "two", title: "Goal two", status: "pending", mentor_id: "mentor-2" }),
        ]}
        studentId="student-1"
        authorNames={{ "mentor-1": "Priya Shah", "mentor-2": "Eshaan Walia" }}
      />,
    )

    const infoButtons = screen.getAllByRole("button", { name: "View details and administrator comments" })
    await userEvent.click(infoButtons[0]!)
    const firstDialog = screen.getByRole("dialog")
    expect(within(firstDialog).getByText("Priya Shah")).toBeInTheDocument()
    await userEvent.click(within(firstDialog).getByRole("button", { name: "Close" }))
    await userEvent.click(infoButtons[1]!)
    const secondDialog = screen.getByRole("dialog")
    expect(within(secondDialog).getByText("Eshaan Walia")).toBeInTheDocument()
  })

  it("shows administrator comments in the goal info dialog", async () => {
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
    render(
      <MentorGoalsSection
        goals={[goal({ id: "goal-1", title: "Find new orgs.", status: "in_progress" })]}
        mentorId="mentor-1"
        studentId="student-1"
        goalAdminCommentsByGoalId={{
          "goal-1": [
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
          ],
        }}
      />,
    )

    expect(screen.queryByText("test admin comment on mentor remark")).not.toBeInTheDocument()
    expect(screen.getByRole("img", { name: "Has administrator comments" })).toHaveClass("text-destructive")
    expect(screen.getByRole("button", { name: "View details and administrator comments" })).toHaveClass(
      "text-destructive",
    )
    await userEvent.click(screen.getByRole("button", { name: "View details and administrator comments" }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByText("Administrator comments")).toBeInTheDocument()
    expect(await within(dialog).findByText("test admin comment on mentor remark")).toBeInTheDocument()
  })

  it("shows a saved administrator comment on the card without waiting for a parent reload", async () => {
    vi.mocked(createMentorNoteAdminComment).mockResolvedValue({
      id: "comment-new",
      note_id: null,
      goal_id: "goal-1",
      mentor_id: "mentor-1",
      student_id: "student-1",
      content: "Please add a second org.",
      author_name: "Administrator",
      created_by: "admin-1",
      created_at: "2026-12-31T12:00:00.000Z",
      updated_at: "2026-12-31T12:00:00.000Z",
      acknowledged_at: null,
      acknowledged_by: null,
    })
    render(
      <MentorGoalsSection
        goals={[goal({ id: "goal-1", title: "Find new orgs.", status: "in_progress" })]}
        mentorId="mentor-1"
        studentId="student-1"
        currentUserId="admin-1"
        canAdminCommentOnGoals
      />,
    )

    expect(screen.queryByRole("img", { name: "Has administrator comments" })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "View details and administrator comments" }))
    await userEvent.type(screen.getByLabelText("Write a comment"), "Please add a second org.")
    await userEvent.click(screen.getByRole("button", { name: "Comment" }))
    expect(await screen.findByText("Please add a second org.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(screen.getByRole("img", { name: "Has administrator comments" })).toBeInTheDocument()
  })

  it("hides a deleted administrator comment on the card without waiting for a parent reload", async () => {
    vi.mocked(listMentorNoteAdminComments).mockResolvedValue([
      {
        id: "comment-1",
        note_id: null,
        goal_id: "goal-1",
        mentor_id: "mentor-1",
        student_id: "student-1",
        content: "Please add a second org.",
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
      <MentorGoalsSection
        goals={[goal({ id: "goal-1", title: "Find new orgs.", status: "in_progress" })]}
        mentorId="mentor-1"
        studentId="student-1"
        currentUserId="admin-1"
        canAdminCommentOnGoals
        goalAdminCommentsByGoalId={{
          "goal-1": [
            {
              id: "comment-1",
              note_id: null,
              goal_id: "goal-1",
              mentor_id: "mentor-1",
              student_id: "student-1",
              content: "Please add a second org.",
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
    expect(screen.queryByText("Please add a second org.")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(screen.queryByRole("img", { name: "Has administrator comments" })).not.toBeInTheDocument()
  })

  it("shows a temporary notice when a deep-linked goal has been deleted", () => {
    render(
      <MentorGoalsSection
        goals={[goal({ id: "goal-1", title: "Open a second pull request", status: "pending" })]}
        mentorId="mentor-1"
        studentId="student-1"
        organizationId="org-1"
        initialOpenGoalId="deleted-goal"
      />,
    )

    const overlay = screen.getByRole("alert")
    expect(overlay).toHaveTextContent("Goal has been deleted.")
    expect(overlay).toHaveClass("fixed", "bottom-4", "left-4")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })
})
