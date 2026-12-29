import { describe, expect, it } from "vitest"

import { adminAuthorLabel, adminAuthorNames } from "@/lib/admin-author-names"

describe("admin author names", () => {
  it("maps admin ids to display names", () => {
    const names = adminAuthorNames([
      { user_id: "a1", email: "one@example.com", full_name: "One Admin" },
      { user_id: "a2", email: "two@example.com", full_name: null },
    ])
    expect(adminAuthorLabel(names, "a1")).toBe("One Admin")
    expect(adminAuthorLabel(names, "a2")).toBe("two@example.com")
  })
})