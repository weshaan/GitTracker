import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useNavigate } from "react-router-dom"
import { Bell, ChevronLeft } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useAuth } from "@/hooks/auth-context"
import { useNotifications } from "@/hooks/useNotifications"
import { formatCommentTimestamp } from "@/lib/dates"
import { groupNotifications, type NotificationGroup } from "@/lib/notification-groups"
import { notificationActivityLine } from "@/lib/notification-labels"
import { buildNotificationDeepLink } from "@/lib/notification-navigation"
import {
  notificationPanelBox,
  type NotificationPanelBox,
} from "@/lib/notification-panel-position"
import { cn } from "@/lib/utils"
import type { UserNotificationWithEvent } from "@/types/notifications"

export function NotificationCentre({ placement = "up" }: { placement?: "up" | "down" }) {
  const [open, setOpen] = useState(false)
  const [openGroupKey, setOpenGroupKey] = useState<string | null>(null)
  const [panelBox, setPanelBox] = useState<NotificationPanelBox | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()
  const { isAdmin, isMentor } = useAuth()
  const { rows, status, error, unreadCount, markRead, markAllRead, reload } = useNotifications()
  const groups = useMemo(() => groupNotifications(rows), [rows])
  const openGroup = groups.find((group) => group.key === openGroupKey) ?? null

  const updatePosition = useCallback(() => {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) {
      return
    }
    setPanelBox(notificationPanelBox(rect, placement, window.innerWidth, window.innerHeight))
  }, [placement])

  useLayoutEffect(() => {
    if (!open) {
      return
    }

    window.addEventListener("resize", updatePosition)
    window.addEventListener("scroll", updatePosition, true)
    return () => {
      window.removeEventListener("resize", updatePosition)
      window.removeEventListener("scroll", updatePosition, true)
    }
  }, [open, updatePosition])

  function closePanel() {
    setOpen(false)
    setOpenGroupKey(null)
  }

  function toggleOpen() {
    if (open) {
      closePanel()
      return
    }

    updatePosition()
    setOpen(true)
    void reload()
  }

  async function handleOpenActivity(item: UserNotificationWithEvent) {
    const link = buildNotificationDeepLink(item.event, { isAdmin, isMentor })
    if (!item.is_read) {
      try {
        await markRead(item.id)
      } catch {
        // Keep navigation available even if the read receipt fails.
      }
    }
    closePanel()
    navigate(link.path)
  }

  const panel =
    open && panelBox
      ? createPortal(
          <>
            <button
              type="button"
              className="fixed inset-0 z-40 cursor-default"
              aria-label="Close notifications"
              onClick={closePanel}
            />
            <div
              role="dialog"
              aria-label="Notifications"
              className="fixed z-50 flex flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg"
              style={{
                left: panelBox.left,
                width: panelBox.width,
                height: panelBox.height,
                top: panelBox.top,
                bottom: panelBox.bottom,
              }}
            >
              <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
                {openGroup ? (
                  <div className="flex min-w-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0"
                      aria-label="Back to notifications"
                      onClick={() => setOpenGroupKey(null)}
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <p className="truncate text-sm font-medium">{openGroup.headline}</p>
                  </div>
                ) : (
                  <p className="text-sm font-medium">Notifications</p>
                )}
                {unreadCount > 0 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      void markAllRead()
                    }}
                  >
                    Mark all as read
                  </Button>
                ) : null}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {status === "loading" && rows.length === 0 ? (
                  <p className="px-3 py-6 text-center text-sm text-muted-foreground">Loading…</p>
                ) : error ? (
                  <p className="px-3 py-6 text-center text-sm text-destructive">{error}</p>
                ) : groups.length === 0 ? (
                  <p className="px-3 py-6 text-center text-sm text-muted-foreground">No notifications</p>
                ) : openGroup ? (
                  <NotificationThread items={openGroup.items} onOpenActivity={handleOpenActivity} />
                ) : (
                  <ul className="divide-y">
                    {groups.map((group) => (
                      <NotificationPersonRow
                        key={group.key}
                        group={group}
                        onOpen={() => setOpenGroupKey(group.key)}
                      />
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </>,
          document.body,
        )
      : null

  return (
    <div className="relative">
      <Button
        ref={buttonRef}
        type="button"
        variant="ghost"
        size="icon"
        className="relative size-8 shrink-0"
        aria-label={
          unreadCount > 0
            ? `Notifications, ${unreadCount > 9 ? "9 plus" : unreadCount} unread`
            : "Notifications"
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={toggleOpen}
      >
        <Bell className="size-4" />
        {unreadCount > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 flex min-w-[1.1rem] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </Button>
      {panel}
    </div>
  )
}

function NotificationPersonRow({
  group,
  onOpen,
}: {
  group: NotificationGroup
  onOpen: () => void
}) {
  const unread = group.unreadCount > 0
  const stamp = formatCommentTimestamp(group.latestAt)
  const latest = group.items[0]
  const preview = latest ? notificationActivityLine(latest.event) : ""

  return (
    <li>
      <button
        type="button"
        className={cn(
          "flex w-full items-start gap-2 px-3 py-2.5 text-left hover:bg-muted/60",
          unread ? "bg-muted/30" : null,
        )}
        onClick={onOpen}
      >
        <span
          className={cn(
            "mt-1.5 size-2 shrink-0 rounded-full",
            unread ? "bg-primary" : "bg-transparent",
          )}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-sm", unread ? "font-medium" : "text-muted-foreground")}>
            {group.headline}
          </span>
          {preview ? (
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">{preview}</span>
          ) : null}
          <span className="mt-0.5 block text-xs text-muted-foreground">{stamp.display}</span>
        </span>
      </button>
    </li>
  )
}

function NotificationThread({
  items,
  onOpenActivity,
}: {
  items: UserNotificationWithEvent[]
  onOpenActivity: (item: UserNotificationWithEvent) => void
}) {
  return (
    <ul className="divide-y">
      {items.map((item) => {
        const itemStamp = formatCommentTimestamp(item.created_at)
        return (
          <li key={item.id}>
            <button
              type="button"
              className={cn(
                "w-full px-3 py-2.5 text-left hover:bg-muted/60",
                item.is_read ? "text-muted-foreground" : "font-medium",
              )}
              onClick={() => {
                void onOpenActivity(item)
              }}
            >
              <span className="block text-sm">{notificationActivityLine(item.event)}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{itemStamp.display}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
