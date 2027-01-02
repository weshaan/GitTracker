import { describe, expect, it } from "vitest"

import { buildNotificationDeepLink, notificationActivityLine } from "@/lib/notification-navigation"
import type { NotificationEvent } from "@/types/notifications"

function event(overrides: Partial<NotificationEvent>): NotificationEvent {
  return {
    id: "event-1",
    actor_user_id: "user-1",
    actor_display_name: "Garvit",
    event_type: "mentor_note_created",
    student_id: "student-1",
    organization_id: "org-1",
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

describe("buildNotificationDeepLink", () => {
  it("opens the mentor student workspace for admin note notifications", () => {
    const link = buildNotificationDeepLink(event({}), { isAdmin: true, isMentor: false })
    expect(link.path).toBe("/mentors/mentor-1/students/student-1?openNote=note-1")
  })

  it("opens the parent note for mentor comment notifications", () => {
    const link = buildNotificationDeepLink(
      event({
        event_type: "mentor_note_commented",
        source_type: "mentor_note_admin_comment",
        source_id: "comment-1",
        context_note_id: "note-1",
      }),
      { isAdmin: false, isMentor: true },
    )
    expect(link.path).toContain("/mentor/organizations/org-1/students/student-1")
    expect(link.path).toContain("openNote=note-1")
    expect(link.path).toContain("focusComment=comment-1")
  })

  it("opens the student profile remark for admins and mentors", () => {
    const remark = event({
      event_type: "student_profile_remark_created",
      source_type: "admin_student_review",
      source_id: "review-1",
      mentor_id: null,
      organization_id: null,
      summary: "Student needs help with proposal preparation.",
    })
    expect(buildNotificationDeepLink(remark, { isAdmin: true, isMentor: false }).path).toBe(
      "/students/student-1?openReview=review-1",
    )
    expect(buildNotificationDeepLink(remark, { isAdmin: false, isMentor: true }).path).toBe(
      "/mentor/activity/student-1?openReview=review-1",
    )
    expect(notificationActivityLine(remark)).toBe(
      "remark on Aarav Sharma : GSoC preparation progress",
    )
  })

  it("formats note, goal, and comment activity lines", () => {
    expect(notificationActivityLine(event({}))).toBe(
      "note on Aarav Sharma : GSoC preparation progress",
    )
    expect(
      notificationActivityLine(
        event({
          event_type: "mentor_goal_created",
          title: "Complete first five PRs",
        }),
      ),
    ).toBe("goal on Aarav Sharma : Complete first five PRs")
    expect(
      notificationActivityLine(
        event({
          event_type: "mentor_note_commented",
          title: "GSoC preparation progress",
        }),
      ),
    ).toBe("comment on Aarav Sharma : GSoC preparation progress")
    expect(
      notificationActivityLine(
        event({
          event_type: "mentor_note_comment_acknowledged",
          title: "GSoC preparation progress",
        }),
      ),
    ).toBe("acknowledgement on Aarav Sharma : GSoC preparation progress")
  })

  it("opens the acknowledged note or goal for the commenting administrator", () => {
    const noteAck = event({
      event_type: "mentor_note_comment_acknowledged",
      source_type: "mentor_note_admin_comment",
      source_id: "comment-1",
      context_note_id: "note-1",
    })
    expect(buildNotificationDeepLink(noteAck, { isAdmin: true, isMentor: false }).path).toBe(
      "/mentors/mentor-1/students/student-1?openNote=note-1&focusComment=comment-1",
    )

    const goalAck = event({
      event_type: "mentor_goal_comment_acknowledged",
      source_type: "mentor_note_admin_comment",
      source_id: "comment-2",
      context_note_id: null,
      context_goal_id: "goal-1",
    })
    expect(buildNotificationDeepLink(goalAck, { isAdmin: true, isMentor: false }).path).toBe(
      "/mentors/mentor-1/students/student-1?openGoal=goal-1&focusComment=comment-2",
    )
  })
})
