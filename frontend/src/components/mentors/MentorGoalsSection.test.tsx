import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorGoalsSection } from "@/components/mentors/MentorGoalsSection"
import { createMentorStudentGoal, updateMentorStudentGoal } from "@/services/mentor-mentoring"
import type { MentorStudentGoal } from "@/types/database"

vi.mock("@/services/mentor-mentoring", () => ({
  createMentorStudentGoal: vi.fn(),
  updateMentorStudentGoal: vi.fn(),
  deleteMentorStudentGoal: vi.fn(),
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
    expect(screen.getByText("Overdue")).toBeInTheDocument()
    expect(screen.getByText(/Completed 2026-12-20 10:00 UTC/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Completed" }))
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
})
