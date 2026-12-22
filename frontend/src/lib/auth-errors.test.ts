import { describe, expect, it } from "vitest"

import {
  getInactiveMentorMessage,
  getNotAdminMessage,
  homePathForRole,
  mapAuthError,
  validateLoginInput,
} from "@/lib/auth-errors"

describe("validateLoginInput", () => {
  it("requires an email address", () => {
    expect(validateLoginInput("", "secret")).toBe("Email is required.")
  })

  it("rejects malformed email addresses", () => {
    expect(validateLoginInput("not-an-email", "secret")).toBe(
      "Enter a valid email address.",
    )
  })

  it("requires a password", () => {
    expect(validateLoginInput("admin@example.com", "")).toBe(
      "Password is required.",
    )
  })

  it("accepts a valid email and password", () => {
    expect(validateLoginInput("admin@example.com", "secret")).toBeNull()
  })
})

describe("mapAuthError", () => {
  it("maps invalid credentials to a generic message", () => {
    expect(mapAuthError(new Error("Invalid login credentials"))).toBe(
      "Invalid email or password.",
    )
  })

  it("maps unauthorized admin access", () => {
    expect(mapAuthError(new Error(getNotAdminMessage()))).toBe(
      getNotAdminMessage(),
    )
  })

  it("maps inactive mentor access", () => {
    expect(mapAuthError(new Error(getInactiveMentorMessage()))).toBe(
      getInactiveMentorMessage(),
    )
  })

  it("sends mentors to the mentor workspace", () => {
    expect(homePathForRole("mentor")).toBe("/mentor")
    expect(homePathForRole("admin")).toBe("/")
  })

  it("maps network failures", () => {
    expect(mapAuthError(new Error("Failed to fetch"))).toBe(
      "Unable to reach the authentication service. Check your connection and try again.",
    )
  })

  it("falls back when the error has no message", () => {
    expect(mapAuthError({})).toBe("Unable to sign in. Please try again.")
  })
})
