import type { UserNotificationWithEvent } from "@/types/notifications"

export function commentNotificationSignature(
  rows: UserNotificationWithEvent[],
  studentId?: string | null,
): string {
  return rows
    .filter((row) => {
      const eventType = row.event.event_type
      if (eventType !== "mentor_note_commented" && eventType !== "mentor_goal_commented") {
        return false
      }
      if (studentId && row.event.student_id !== studentId) {
        return false
      }
      return true
    })
    .map((row) => row.id)
    .sort()
    .join(",")
}
