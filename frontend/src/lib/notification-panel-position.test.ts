import { describe, expect, it } from "vitest"

import {
  NOTIFICATION_PANEL_HEIGHT,
  NOTIFICATION_PANEL_WIDTH,
  notificationPanelBox,
} from "@/lib/notification-panel-position"

describe("notificationPanelBox", () => {
  it("opens a fixed portrait panel from the sidebar bell and keeps it on screen", () => {
    const box = notificationPanelBox(
      { left: 208, right: 240, top: 720, bottom: 752 },
      "up",
      1280,
      800,
    )

    expect(box.left).toBe(208)
    expect(box.width).toBe(NOTIFICATION_PANEL_WIDTH)
    expect(box.height).toBe(NOTIFICATION_PANEL_HEIGHT)
    expect(box.height).toBeGreaterThan(box.width)
    expect(box.left + box.width).toBeLessThanOrEqual(1280 - 16)
    expect(box.bottom).toBe(800 - 720 + 8)
  })

  it("keeps a right-aligned header panel inside the viewport", () => {
    const box = notificationPanelBox(
      { left: 330, right: 362, top: 12, bottom: 44 },
      "down",
      390,
      844,
    )

    expect(box.left).toBeGreaterThanOrEqual(16)
    expect(box.left + box.width).toBeLessThanOrEqual(390 - 16)
    expect(box.top).toBe(52)
    expect(box.height).toBe(NOTIFICATION_PANEL_HEIGHT)
    expect(box.height).toBeGreaterThan(box.width)
  })

  it("shifts a sidebar panel inward when the viewport is narrow", () => {
    const box = notificationPanelBox(
      { left: 240, right: 272, top: 640, bottom: 672 },
      "up",
      390,
      844,
    )

    expect(box.left).toBeGreaterThanOrEqual(16)
    expect(box.left + box.width).toBeLessThanOrEqual(390 - 16)
    expect(box.height).toBeGreaterThan(box.width)
  })
})
