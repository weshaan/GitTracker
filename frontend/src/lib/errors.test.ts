import { describe, expect, it } from "vitest"

import { queryErrorMessage } from "@/lib/errors"

describe("queryErrorMessage", () => {
  it("maps network failures to a database outage message", () => {
    expect(queryErrorMessage(new Error("Failed to fetch"))).toBe(
      "Unable to reach the database. Check the connection and try again.",
    )
  })

  it("maps expired sessions to a sign-in prompt", () => {
    expect(queryErrorMessage({ message: "JWT expired" })).toBe(
      "Your session expired. Sign in again to continue.",
    )
  })

  it("keeps ordinary query errors", () => {
    expect(queryErrorMessage({ message: "permission denied" })).toBe("permission denied")
  })
})
