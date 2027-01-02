import { describe, expect, it } from "vitest"

import { goalVisualKind } from "@/lib/mentoring-record-icon-data"

describe("goalVisualKind", () => {
  it("prioritizes completed and overdue over priority", () => {
    expect(
      goalVisualKind({ status: "completed", priority: "high", due_date: "2020-01-01" }),
    ).toBe("completed")
    expect(goalVisualKind({ status: "pending", priority: "low", due_date: "2020-01-01" })).toBe(
      "overdue",
    )
  })
})