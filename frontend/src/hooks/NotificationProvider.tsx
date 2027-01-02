import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"

import { useAuth } from "@/hooks/auth-context"
import { NotificationsContext } from "@/hooks/notifications-context"
import { countUnreadNotifications } from "@/lib/notification-groups"
import { supabase } from "@/lib/supabase"
import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/notifications"
import type { UserNotificationWithEvent } from "@/types/notifications"

const POLL_MS = 60_000

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, status } = useAuth()
  const userId = user?.id ?? null
  const [rows, setRows] = useState<UserNotificationWithEvent[]>([])
  const [loadStatus, setLoadStatus] = useState<"idle" | "loading" | "ready" | "error">("idle")
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const reload = useCallback(() => {
    setReloadToken((value) => value + 1)
  }, [])

  useEffect(() => {
    if (!userId || status !== "authenticated") {
      return
    }

    let cancelled = false

    listUserNotifications()
      .then((next) => {
        if (!cancelled) {
          setRows(next)
          setError(null)
          setLoadStatus("ready")
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "Unable to load notifications.")
          setLoadStatus("error")
        }
      })

    return () => {
      cancelled = true
    }
  }, [reloadToken, status, userId])

  useEffect(() => {
    if (!userId || !supabase) {
      return
    }

    const client = supabase
    let channel: ReturnType<typeof client.channel> | null = null

    try {
      channel = client
        .channel(`user-notifications:${userId}:${crypto.randomUUID()}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "user_notifications",
            filter: `recipient_user_id=eq.${userId}`,
          },
          () => {
            setReloadToken((value) => value + 1)
          },
        )
        .subscribe()
    } catch {
      channel = null
    }

    const poll = window.setInterval(() => {
      setReloadToken((value) => value + 1)
    }, POLL_MS)

    return () => {
      window.clearInterval(poll)
      if (channel) {
        void client.removeChannel(channel)
      }
    }
  }, [userId])

  const unreadCount = useMemo(() => countUnreadNotifications(rows), [rows])

  const markRead = useCallback(async (notificationId: string) => {
    await markNotificationRead(notificationId)
    setRows((current) =>
      current.map((row) =>
        row.id === notificationId
          ? { ...row, is_read: true, read_at: row.read_at ?? new Date().toISOString() }
          : row,
      ),
    )
  }, [])

  const markAllRead = useCallback(async () => {
    await markAllNotificationsRead()
    const readAt = new Date().toISOString()
    setRows((current) =>
      current.map((row) => (row.is_read ? row : { ...row, is_read: true, read_at: readAt })),
    )
  }, [])

  const value = useMemo(
    () => ({
      rows,
      status: loadStatus,
      error,
      unreadCount,
      markRead,
      markAllRead,
      reload,
    }),
    [error, loadStatus, markAllRead, markRead, reload, rows, unreadCount],
  )

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}
