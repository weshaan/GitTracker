import { notificationActorLabel } from "@/lib/notification-labels"
import type { UserNotificationWithEvent } from "@/types/notifications"

export type NotificationGroup = {
  key: string
  actorUserId: string | null
  actorDisplayName: string
  headline: string
  unreadCount: number
  latestAt: string
  items: UserNotificationWithEvent[]
}

export function countUnreadNotifications(rows: UserNotificationWithEvent[]): number {
  return rows.filter((row) => !row.is_read).length
}

export function groupNotifications(rows: UserNotificationWithEvent[]): NotificationGroup[] {
  const sorted = [...rows].sort((left, right) => right.created_at.localeCompare(left.created_at))
  const groups: NotificationGroup[] = []

  for (const row of sorted) {
    const actorKey = row.event.actor_user_id ?? row.event.actor_display_name
    const existing = groups.find(
      (group) => (group.actorUserId ?? group.actorDisplayName) === actorKey,
    )

    if (existing) {
      existing.items.push(row)
      if (!row.is_read) {
        existing.unreadCount += 1
      }
      if (row.created_at > existing.latestAt) {
        existing.latestAt = row.created_at
      }
      continue
    }

    groups.push({
      key: actorKey,
      actorUserId: row.event.actor_user_id,
      actorDisplayName: row.event.actor_display_name,
      headline: notificationActorLabel(row.event.actor_display_name),
      unreadCount: row.is_read ? 0 : 1,
      latestAt: row.created_at,
      items: [row],
    })
  }

  return groups
}
