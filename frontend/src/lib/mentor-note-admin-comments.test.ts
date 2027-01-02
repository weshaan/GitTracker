import { describe, expect, it } from "vitest"

import {
  applyMentorNoteAdminCommentPatches,
  countPendingMentorNoteAdminComments,
  groupMentorNoteAdminCommentsByGoalId,
  groupMentorNoteAdminCommentsByNoteId,
} from "@/lib/mentor-note-admin-comments"
import type { MentorNoteAdminComment } from "@/types/database"

function comment(
  partial: Partial<MentorNoteAdminComment> & Pick<MentorNoteAdminComment, "id"> & { note_id?: string | null; goal_id?: string | null },
): MentorNoteAdminComment {
  return {
    note_id: null,
    goal_id: null,
    mentor_id: "mentor-1",
    student_id: "student-1",
    content: "Please follow up.",
    author_name: "Admin",
    created_by: "admin-1",
    created_at: "2026-12-30T10:00:00.000Z",
    updated_at: "2026-12-30T10:00:00.000Z",
    acknowledged_at: null,
    acknowledged_by: null,
    ...partial,
  }
}

describe("mentor-note-admin-comments helpers", () => {
  it("groups comments by note id in chronological order", () => {
    const grouped = groupMentorNoteAdminCommentsByNoteId([
      comment({ id: "c2", note_id: "note-1", created_at: "2026-12-30T11:00:00.000Z" }),
      comment({ id: "c1", note_id: "note-1", created_at: "2026-12-30T10:00:00.000Z" }),
      comment({ id: "c3", note_id: "note-2", created_at: "2026-12-30T09:00:00.000Z" }),
    ])
    expect(grouped["note-1"].map((item) => item.id)).toEqual(["c1", "c2"])
    expect(grouped["note-2"].map((item) => item.id)).toEqual(["c3"])
  })

  it("groups comments by goal id", () => {
    const grouped = groupMentorNoteAdminCommentsByGoalId([
      comment({ id: "c1", goal_id: "goal-1", note_id: null }),
    ])
    expect(grouped["goal-1"]).toHaveLength(1)
    expect(groupMentorNoteAdminCommentsByNoteId([
      comment({ id: "c1", goal_id: "goal-1", note_id: null }),
    ])).toEqual({})
  })

  it("does not attach a goal comment when goal_id was not loaded", () => {
    const grouped = groupMentorNoteAdminCommentsByGoalId([
      comment({ id: "c1", note_id: null, goal_id: null }),
    ])
    expect(grouped).toEqual({})
  })

  it("keeps a newly saved comment visible before the parent reload finishes", () => {
    const patched = applyMentorNoteAdminCommentPatches(
      [],
      [comment({ id: "c-new", goal_id: "goal-1", note_id: null, content: "Just saved." })],
      [],
    )
    expect(patched.map((item) => item.id)).toEqual(["c-new"])
  })

  it("hides a deleted comment before the parent reload finishes", () => {
    const patched = applyMentorNoteAdminCommentPatches(
      [comment({ id: "c1", note_id: "note-1" })],
      [],
      ["c1"],
    )
    expect(patched).toEqual([])
  })

  it("counts pending comments", () => {
    expect(
      countPendingMentorNoteAdminComments([
        comment({ id: "c1", note_id: "note-1" }),
        comment({
          id: "c2",
          note_id: "note-1",
          acknowledged_at: "2026-12-30T12:00:00.000Z",
          acknowledged_by: "mentor-user",
        }),
      ]),
    ).toBe(1)
  })
})