import { describe, expect, it } from "vitest"

import {
  mentorAuthorNames,
  mentorDisplayName,
  mentoringRecordMentorLabel,
} from "@/lib/mentor-author-names"

describe("mentorDisplayName", () => {
  it("prefers full name, then email, then GitHub username", () => {
    expect(mentorDisplayName({ full_name: " Pushpinder Singh ", email: "p@example.com" })).toBe(
      "Pushpinder Singh",
    )
    expect(mentorDisplayName({ full_name: null, email: "p@example.com", github_username: "ps" })).toBe(
      "p@example.com",
    )
    expect(mentorDisplayName({ full_name: "", github_username: "ps" })).toBe("ps")
  })
})

describe("mentoringRecordMentorLabel", () => {
  it("uses authorNames when present", () => {
    expect(
      mentoringRecordMentorLabel("m1", {
        authorNames: { m1: "Priya Shah", m2: "Other" },
        authorName: "Fallback",
        contextMentorId: "m2",
      }),
    ).toBe("Priya Shah")
  })

  it("uses authorName for the context mentor without a map", () => {
    expect(
      mentoringRecordMentorLabel("m1", {
        authorName: "Pushpinder Singh",
        contextMentorId: "m1",
      }),
    ).toBe("Pushpinder Singh")
  })

  it("does not use authorName for another mentor's record when a map is provided", () => {
    expect(
      mentoringRecordMentorLabel("m2", {
        authorNames: { m1: "Priya Shah" },
        authorName: "Priya Shah",
        contextMentorId: "m1",
      }),
    ).toBe("Mentor")
  })
})

describe("mentorAuthorNames", () => {
  it("builds an id map with display names", () => {
    expect(
      mentorAuthorNames([{ id: "m1", full_name: "Ada", email: "ada@example.com" }]),
    ).toEqual({ m1: "Ada" })
  })
})