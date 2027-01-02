import { describe, expect, it } from "vitest"

import {
  adminAuthorLabel,
  adminAuthorNames,
  adminStudentReviewAuthorLabel,
} from "@/lib/admin-author-names"

describe("admin author names", () => {
  it("maps admin ids to display names", () => {
    const names = adminAuthorNames([
      { user_id: "a1", email: "one@example.com", full_name: "One Admin" },
      { user_id: "a2", email: "two@example.com", full_name: null },
    ])
    expect(adminAuthorLabel(names, "a1")).toBe("One Admin")
    expect(adminAuthorLabel(names, "a2")).toBe("two@example.com")
  })

  it("resolves admin review author labels", () => {
    expect(
      adminStudentReviewAuthorLabel(
        { created_by: "a1", author_name: "Stored Name" },
        { a1: "Live Name" },
      ),
    ).toBe("Live Name")
    expect(
      adminStudentReviewAuthorLabel({ created_by: "a1", author_name: "Stored Name" }, undefined),
    ).toBe("Stored Name")
  })
})