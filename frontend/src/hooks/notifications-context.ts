import { createContext, useContext } from "react"

import type { UserNotificationWithEvent } from "@/types/notifications"

export type NotificationsContextValue = {
  rows: UserNotificationWithEvent[]
  status: "idle" | "loading" | "ready" | "error"
  error: string | null
  unreadCount: number
  markRead: (notificationId: string) => Promise<void>
  markAllRead: () => Promise<void>
  reload: () => void
}

export const NotificationsContext = createContext<NotificationsContextValue | null>(null)

export function useNotifications(): NotificationsContextValue {
  const context = useContext(NotificationsContext)
  if (!context) {
    throw new Error("useNotifications must be used within a NotificationProvider.")
  }
  return context
}

export function useOptionalNotifications(): NotificationsContextValue | null {
  return useContext(NotificationsContext)
}
