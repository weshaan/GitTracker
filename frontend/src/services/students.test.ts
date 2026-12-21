import { beforeEach, describe, expect, it, vi } from "vitest"

const insert = vi.fn()
const update = vi.fn()
const from = vi.fn()

vi.mock("@/lib/supabase", () => ({
  requireSupabase: () => ({ from }),
}))

import { enrollStudent, updateStudent } from "@/services/students"

describe("student enrollment service", () => {
  beforeEach(() => {
    insert.mockReset()
    update.mockReset()
    from.mockReset()
  })

  it("rejects duplicate usernames before writing", async () => {
    await expect(
      enrollStudent({ fullName: "The Octocat", githubUsername: "octocat", cohortId: "c1" }, ["octocat"]),
    ).rejects.toThrow("already enrolled")
    expect(from).not.toHaveBeenCalled()
  })

  it("stores a new student without calling GitHub from the browser", async () => {
    const single = vi.fn().mockResolvedValue({
      data: { id: "s1", github_username: "octocat" },
      error: null,
    })
    insert.mockReturnValue({ select: () => ({ single }) })
    from.mockReturnValue({ insert })

    await enrollStudent({ fullName: "The Octocat", githubUsername: "octocat", cohortId: "c1" }, [])
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        full_name: "The Octocat",
        github_username: "octocat",
        cohort_id: "c1",
        profile_url: "https://github.com/octocat",
      }),
    )
  })

  it("deactivates a student without deleting contribution history", async () => {
    const single = vi.fn().mockResolvedValue({
      data: { id: "s1", is_active: false },
      error: null,
    })
    const eq = vi.fn().mockReturnValue({ select: () => ({ single }) })
    update.mockReturnValue({ eq })
    from.mockReturnValue({ update })

    await updateStudent(
      "s1",
      {
        fullName: "The Octocat",
        githubUsername: "octocat",
        cohortId: "c1",
        enrolledAt: "2026-01-01",
        isActive: false,
      },
      "octocat",
      ["octocat"],
    )

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        is_active: false,
        github_username: "octocat",
      }),
    )
    expect(update.mock.calls[0]?.[0]).not.toHaveProperty("github_user_id")
  })
})
