import { useEffect, useRef } from "react"

import { useOptionalNotifications } from "@/hooks/notifications-context"
import { commentNotificationSignature } from "@/lib/comment-notification-signature"

export function useReloadOnCommentNotifications(
  reload: () => void,
  studentId?: string | null,
) {
  const notifications = useOptionalNotifications()
  const seenRef = useRef<string | null>(null)
  const signature =
    notifications?.status === "ready"
      ? commentNotificationSignature(notifications.rows, studentId)
      : null

  useEffect(() => {
    if (signature === null) {
      return
    }
    if (seenRef.current === null) {
      seenRef.current = signature
      return
    }
    if (seenRef.current !== signature) {
      seenRef.current = signature
      reload()
    }
  }, [reload, signature])
}
