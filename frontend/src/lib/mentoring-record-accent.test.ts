import { describe, expect, it } from "vitest"

import {
  adminReviewCardBorderClass,
  adminReviewControlAccent,
  adminReviewHeaderClass,
  goalRecordControlAccent,
  goalRecordHeaderClass,
  noteRecordControlAccent,
  noteRecordHeaderClass,
} from "@/lib/mentoring-record-accent"

describe("mentoring record header accents", () => {
  it("maps note categories to distinct header classes", () => {
    expect(noteRecordHeaderClass("concern")).toContain("destructive")
    expect(noteRecordHeaderClass("achievement")).toContain("emerald")
  })

  it("uses a violet admin review treatment distinct from mentor cards", () => {
    expect(adminReviewHeaderClass("general")).toContain("violet")
    expect(adminReviewCardBorderClass).toContain("violet")
  })

  it("prefers completed and overdue goal states over priority", () => {
    expect(
      goalRecordHeaderClass({
        status: "completed",
        priority: "high",
        due_date: "2026-01-01",
      }),
    ).toContain("emerald")
    expect(
      goalRecordHeaderClass({
        status: "pending",
        priority: "low",
        due_date: "2020-01-01",
      }),
    ).toContain("destructive")
  })

  it("matches comment and info control colors to the card theme", () => {
    expect(noteRecordControlAccent("meeting").iconClassName).toContain("sky")
    expect(noteRecordControlAccent("achievement").buttonClassName).toContain("emerald")
    expect(noteRecordControlAccent("concern").highlightClassName).toContain("destructive")
    expect(
      goalRecordControlAccent({
        status: "completed",
        priority: "high",
        due_date: "2026-01-01",
      }).iconClassName,
    ).toContain("emerald")
    expect(
      goalRecordControlAccent({
        status: "pending",
        priority: "high",
        due_date: "2027-12-31",
      }).buttonClassName,
    ).toContain("orange")
    expect(adminReviewControlAccent.buttonClassName).toContain("violet")
  })
})