import { describe, expect, it } from "vitest"

import { countUnreadNotifications, groupNotifications } from "@/lib/notification-groups"
import type { NotificationEvent, UserNotificationWithEvent } from "@/types/notifications"

function event(overrides: Partial<NotificationEvent> = {}): NotificationEvent {
  return {
    id: "event-1",
    actor_user_id: "mentor-user",
    actor_display_name: "Garvit",
    event_type: "mentor_note_created",
    student_id: "student-1",
    organization_id: null,
    mentor_id: "mentor-1",
    source_type: "mentor_student_note",
    source_id: "note-1",
    context_note_id: "note-1",
    context_goal_id: null,
    student_display_name: "Aarav Sharma",
    title: "GSoC preparation progress",
    summary: null,
    created_at: "2026-12-31T08:00:00.000Z",
    ...overrides,
  }
}

function row(
  id: string,
  createdAt: string,
  overrides: Partial<NotificationEvent> = {},
  isRead = false,
): UserNotificationWithEvent {
  const nextEvent = event({ ...overrides, created_at: createdAt, id: `event-${id}` })
  return {
    id,
    notification_event_id: nextEvent.id,
    recipient_user_id: "admin-1",
    is_read: isRead,
    read_at: isRead ? createdAt : null,
    created_at: createdAt,
    event: nextEvent,
  }
}

describe("groupNotifications", () => {
  it("groups recent activity from the same actor", () => {
    const groups = groupNotifications([
      row("n1", "2026-12-31T10:00:00.000Z"),
      row("n2", "2026-12-31T09:00:00.000Z", {
        event_type: "mentor_goal_created",
        source_type: "mentor_student_goal",
        source_id: "goal-1",
        title: "Complete first five PRs",
        student_display_name: "Riya",
      }),
    ])

    expect(groups).toHaveLength(1)
    expect(groups[0]?.headline).toBe("Garvit shared something!")
    expect(groups[0]?.items).toHaveLength(2)
    expect(countUnreadNotifications(groups[0]?.items ?? [])).toBe(2)
  })

  it("keeps activity from different people in separate rows", () => {
    const groups = groupNotifications([
      row("n1", "2026-12-31T10:00:00.000Z"),
      row(
        "n2",
        "2026-12-31T09:30:00.000Z",
        {
          actor_user_id: "admin-user",
          actor_display_name: "Admin",
          event_type: "student_profile_remark_created",
          source_type: "admin_student_review",
          source_id: "review-1",
        },
      ),
    ])

    expect(groups).toHaveLength(2)
    expect(groups.map((group) => group.headline)).toEqual([
      "Garvit shared something!",
      "Admin shared something!",
    ])
  })
})
