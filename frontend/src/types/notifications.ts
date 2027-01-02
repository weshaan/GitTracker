export type NotificationEventType =
  | "mentor_note_created"
  | "mentor_goal_created"
  | "mentor_note_commented"
  | "mentor_goal_commented"
  | "mentor_note_comment_acknowledged"
  | "mentor_goal_comment_acknowledged"
  | "student_profile_remark_created"

export type NotificationSourceType =
  | "mentor_student_note"
  | "mentor_student_goal"
  | "mentor_note_admin_comment"
  | "admin_student_review"

export type NotificationEvent = {
  id: string
  actor_user_id: string | null
  actor_display_name: string
  event_type: NotificationEventType
  student_id: string | null
  organization_id: string | null
  mentor_id: string | null
  source_type: NotificationSourceType
  source_id: string
  context_note_id: string | null
  context_goal_id: string | null
  student_display_name: string
  title: string
  summary: string | null
  created_at: string
}

export type UserNotification = {
  id: string
  notification_event_id: string
  recipient_user_id: string
  is_read: boolean
  read_at: string | null
  created_at: string
}

export type UserNotificationWithEvent = UserNotification & {
  event: NotificationEvent
}
