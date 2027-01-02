import type { NotificationEvent, NotificationEventType } from "@/types/notifications"

export function notificationActorLabel(actorDisplayName: string): string {
  const name = actorDisplayName.trim() || "Someone"
  return `${name} shared something!`
}

export function notificationActivityKind(
  eventType: NotificationEventType,
): "note" | "goal" | "comment" | "acknowledgement" | "remark" {
  switch (eventType) {
    case "mentor_note_created":
      return "note"
    case "mentor_goal_created":
      return "goal"
    case "mentor_note_commented":
    case "mentor_goal_commented":
      return "comment"
    case "mentor_note_comment_acknowledged":
    case "mentor_goal_comment_acknowledged":
      return "acknowledgement"
    case "student_profile_remark_created":
      return "remark"
  }
}

export function notificationActivityLine(event: NotificationEvent): string {
  const student = event.student_display_name.trim() || "student"
  const title =
    event.event_type === "student_profile_remark_created"
      ? event.title.trim() || event.summary?.trim() || "Student remark"
      : event.title.trim() || "Untitled"
  return `${notificationActivityKind(event.event_type)} on ${student} : ${title}`
}
