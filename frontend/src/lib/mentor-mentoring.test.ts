import { describe, expect, it } from "vitest"

import {
  filterGoalsByStatus,
  filterNotesByType,
  isGoalApproachingDeadline,
  isGoalOverdue,
  mentoringSummary,
  needsMentoringCheckIn,
  sortNotesNewestFirst,
} from "@/lib/mentor-mentoring"
import type { MentorStudentGoal, MentorStudentNote } from "@/types/database"

function note(overrides: Partial<MentorStudentNote> & Pick<MentorStudentNote, "id" | "created_at">): MentorStudentNote {
  return {
    mentor_id: "mentor-1",
    student_id: "student-1",
    note_type: "general",
    title: "Observation",
    content: "Noted progress.",
    created_by: "user-1",
    updated_at: overrides.created_at,
    ...overrides,
  }
}

function goal(
  overrides: Partial<MentorStudentGoal> & Pick<MentorStudentGoal, "id" | "status" | "due_date">,
): MentorStudentGoal {
  return {
    mentor_id: "mentor-1",
    student_id: "student-1",
    title: "Next step",
    description: null,
    priority: "medium",
    completed_at: overrides.status === "completed" ? "2026-12-20T10:00:00.000Z" : null,
    created_by: "user-1",
    created_at: "2026-12-18T10:00:00.000Z",
    updated_at: "2026-12-18T10:00:00.000Z",
    ...overrides,
  }
}

describe("mentor mentoring helpers", () => {
  it("sorts notes newest first and filters by category", () => {
    const notes = [
      note({ id: "older", created_at: "2026-12-18T10:00:00.000Z", note_type: "general" }),
      note({ id: "newer", created_at: "2026-12-21T10:00:00.000Z", note_type: "meeting" }),
    ]

    expect(sortNotesNewestFirst(notes).map((row) => row.id)).toEqual(["newer", "older"])
    expect(filterNotesByType(notes, "meeting").map((row) => row.id)).toEqual(["newer"])
  })

  it("identifies overdue and approaching goals without treating completed goals as open", () => {
    const today = "2026-12-22"
    expect(isGoalOverdue(goal({ id: "late", status: "pending", due_date: "2026-12-21" }), today)).toBe(true)
    expect(isGoalOverdue(goal({ id: "done", status: "completed", due_date: "2026-12-21" }), today)).toBe(false)
    expect(isGoalApproachingDeadline(goal({ id: "soon", status: "in_progress", due_date: "2026-12-25" }), today)).toBe(
      true,
    )
    expect(isGoalApproachingDeadline(goal({ id: "late", status: "pending", due_date: "2026-12-21" }), today)).toBe(false)
    expect(filterGoalsByStatus([goal({ id: "late", status: "pending", due_date: "2026-12-21" })], "completed")).toEqual(
      [],
    )
  })

  it("summarizes notes and goals and flags students who need a check-in reminder", () => {
    const notes = [note({ id: "note-1", created_at: "2026-12-10T10:00:00.000Z" })]
    const goals = [
      goal({ id: "pending", status: "pending", due_date: "2026-12-21" }),
      goal({ id: "done", status: "completed", due_date: "2026-12-30" }),
    ]

    expect(mentoringSummary(notes, goals, "2026-12-22")).toEqual({
      totalGoals: 2,
      completedGoals: 1,
      pendingGoals: 1,
      overdueGoals: 1,
      reviewedPullRequests: 0,
      totalNotes: 1,
      lastMentoringUpdate: "2026-12-10T10:00:00.000Z",
    })
    expect(needsMentoringCheckIn(null, new Date("2026-12-22T00:00:00.000Z"))).toBe(true)
    expect(needsMentoringCheckIn("2026-12-20T00:00:00.000Z", new Date("2026-12-22T00:00:00.000Z"))).toBe(false)
    expect(needsMentoringCheckIn("2026-12-14T00:00:00.000Z", new Date("2026-12-22T00:00:00.000Z"))).toBe(true)
  })
})
