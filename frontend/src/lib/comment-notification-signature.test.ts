import { describe, expect, it } from "vitest"

import { commentNotificationSignature } from "@/lib/comment-notification-signature"
import type { UserNotificationWithEvent } from "@/types/notifications"

function row(
  id: string,
  eventType: UserNotificationWithEvent["event"]["event_type"],
  studentId: string,
): UserNotificationWithEvent {
  return {
    id,
    notification_event_id: `event-${id}`,
    recipient_user_id: "mentor-user",
    is_read: false,
    read_at: null,
    created_at: "2026-12-31T10:00:00.000Z",
    event: {
      id: `event-${id}`,
      actor_user_id: "admin-user",
      actor_display_name: "Nalin",
      event_type: eventType,
      student_id: studentId,
      organization_id: "org-1",
      mentor_id: "mentor-1",
      source_type: "mentor_note_admin_comment",
      source_id: `comment-${id}`,
      context_note_id: "note-1",
      context_goal_id: null,
      student_display_name: "Aarav Sharma",
      title: "GSoC preparation progress",
      summary: null,
      created_at: "2026-12-31T10:00:00.000Z",
    },
  }
}

describe("commentNotificationSignature", () => {
  it("tracks comment notifications for the current student", () => {
    expect(
      commentNotificationSignature(
        [
          row("n1", "mentor_note_commented", "student-1"),
          row("n2", "mentor_goal_created", "student-1"),
          row("n3", "mentor_goal_commented", "student-2"),
        ],
        "student-1",
      ),
    ).toBe("n1")
  })
})
