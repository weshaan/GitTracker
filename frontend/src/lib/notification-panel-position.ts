export const NOTIFICATION_PANEL_WIDTH = 320
export const NOTIFICATION_PANEL_HEIGHT = 520
export const NOTIFICATION_PANEL_GAP = 8
export const NOTIFICATION_PANEL_VIEWPORT_PAD = 16

export type NotificationPanelPlacement = "up" | "down"

export type NotificationPanelBox = {
  left: number
  width: number
  height: number
  top?: number
  bottom?: number
}

export function notificationPanelBox(
  anchor: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
  placement: NotificationPanelPlacement,
  viewportWidth: number,
  viewportHeight: number,
): NotificationPanelBox {
  const width = Math.min(
    NOTIFICATION_PANEL_WIDTH,
    Math.max(0, viewportWidth - NOTIFICATION_PANEL_VIEWPORT_PAD * 2),
  )
  const preferredLeft = placement === "up" ? anchor.left : anchor.right - width
  const maxLeft = Math.max(
    NOTIFICATION_PANEL_VIEWPORT_PAD,
    viewportWidth - width - NOTIFICATION_PANEL_VIEWPORT_PAD,
  )
  const left = Math.min(Math.max(NOTIFICATION_PANEL_VIEWPORT_PAD, preferredLeft), maxLeft)

  if (placement === "up") {
    const available = Math.max(0, anchor.top - NOTIFICATION_PANEL_GAP - NOTIFICATION_PANEL_VIEWPORT_PAD)
    return {
      left,
      width,
      height: Math.min(NOTIFICATION_PANEL_HEIGHT, available || NOTIFICATION_PANEL_HEIGHT),
      bottom: viewportHeight - anchor.top + NOTIFICATION_PANEL_GAP,
    }
  }

  const available = Math.max(
    0,
    viewportHeight - anchor.bottom - NOTIFICATION_PANEL_GAP - NOTIFICATION_PANEL_VIEWPORT_PAD,
  )
  return {
    left,
    width,
    height: Math.min(NOTIFICATION_PANEL_HEIGHT, available || NOTIFICATION_PANEL_HEIGHT),
    top: anchor.bottom + NOTIFICATION_PANEL_GAP,
  }
}
