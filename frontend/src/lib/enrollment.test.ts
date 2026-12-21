import { describe, expect, it } from "vitest"

import { previewCsvEnrollment, validateEnrollmentInput } from "@/lib/enrollment"
import { validateGithubUsername } from "@/lib/github-username"

describe("student enrollment", () => {
  it("validates GitHub username format", () => {
    expect(validateGithubUsername("octocat")).toBeNull()
    expect(validateGithubUsername("-bad")).toContain("valid GitHub username")
    expect(validateGithubUsername("")).toContain("required")
  })

  it("requires a student name", () => {
    expect(
      validateEnrollmentInput(
        { fullName: "  ", githubUsername: "octocat", cohortId: "c1" },
        [],
      ),
    ).toBe("Student name is required.")
  })

  it("prevents duplicate enrollment", () => {
    expect(
      validateEnrollmentInput(
        { fullName: "The Octocat", githubUsername: "Octocat", cohortId: "c1" },
        ["octocat"],
      ),
    ).toBe("That GitHub username is already enrolled.")
  })

  it("allows editing a student without treating their current username as a duplicate", () => {
    expect(
      validateEnrollmentInput(
        { fullName: "The Octocat", githubUsername: "octocat", cohortId: "c1" },
        ["octocat"],
        { ignoreUsername: "octocat" },
      ),
    ).toBeNull()
  })
})

describe("CSV validation and import preview", () => {
  it("rejects missing headers", () => {
    const preview = previewCsvEnrollment("username,cohort\noctocat,Alpha\n", [], ["Alpha"])
    expect(preview.fileError).toContain("missing required columns")
  })

  it("identifies invalid, duplicate, and already enrolled rows without skipping them", () => {
    const csv = [
      "student_name,github_username,cohort_name,enrolled_at",
      "The Octocat,octocat,Alpha,2026-01-01",
      "The Octocat,octocat,Alpha,2026-01-02",
      "Bad User,bad user,Alpha,2026-01-01",
      "Hubot,hubot,Missing,2026-01-01",
      "Chris Wanstrath,defunkt,Alpha,2026-01-03",
    ].join("\n")
    const preview = previewCsvEnrollment(csv, ["defunkt"], ["Alpha"])
    expect(preview.fileError).toBeNull()
    expect(preview.rows).toHaveLength(5)
    expect(preview.rows[0]?.valid).toBe(true)
    expect(preview.rows[1]?.errors.join(" ")).toContain("Duplicate username")
    expect(preview.rows[2]?.valid).toBe(false)
    expect(preview.rows[3]?.errors.join(" ")).toContain("does not exist")
    expect(preview.rows[4]?.errors.join(" ")).toContain("already enrolled")
  })

  it("requires a student name on every CSV row", () => {
    const preview = previewCsvEnrollment(
      "student_name,github_username,cohort_name,enrolled_at\n,octocat,Alpha,2026-01-01\n",
      [],
      ["Alpha"],
    )
    expect(preview.rows[0]?.valid).toBe(false)
    expect(preview.rows[0]?.errors.join(" ")).toContain("Student name is required")
  })
})
