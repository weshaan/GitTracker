import { requireSupabase } from "@/lib/supabase"
import { throwIfError } from "@/lib/query"
import type {
  NotificationEvent,
  UserNotification,
  UserNotificationWithEvent,
} from "@/types/notifications"

type UserNotificationRow = UserNotification & {
  notification_events: NotificationEvent | NotificationEvent[] | null
}

function mapRow(row: UserNotificationRow): UserNotificationWithEvent | null {
  const event = Array.isArray(row.notification_events)
    ? row.notification_events[0]
    : row.notification_events
  if (!event) {
    return null
  }
  return {
    id: row.id,
    notification_event_id: row.notification_event_id,
    recipient_user_id: row.recipient_user_id,
    is_read: row.is_read,
    read_at: row.read_at,
    created_at: row.created_at,
    event,
  }
}

export async function listUserNotifications(limit = 80): Promise<UserNotificationWithEvent[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("user_notifications")
    .select("*, notification_events (*)")
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error?.message?.includes("does not exist") || error?.code === "42P01" || error?.code === "PGRST205") {
    throw new Error("Notifications are not available until the database migration is applied.")
  }
  throwIfError(error, "Unable to load notifications.")

  return ((data as UserNotificationRow[] | null) ?? [])
    .map(mapRow)
    .filter((row): row is UserNotificationWithEvent => row !== null)
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.rpc("mark_user_notification_read", {
    p_notification_id: notificationId,
  })
  throwIfError(error, "Unable to mark the notification as read.")
}

export async function markAllNotificationsRead(): Promise<number> {
  const client = requireSupabase()
  const { data, error } = await client.rpc("mark_all_user_notifications_read")
  throwIfError(error, "Unable to mark notifications as read.")
  return typeof data === "number" ? data : 0
}
