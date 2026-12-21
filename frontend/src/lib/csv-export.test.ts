import { describe, expect, it } from "vitest"

import { parseCsv, toCsv } from "@/lib/csv"
import { paginate, pageCount } from "@/lib/pagination"
import { pullRequestHistoryCsv, studentSummaryCsv } from "@/lib/reports"
import type { StudentActivityRow } from "@/lib/students"
import type { PullRequest } from "@/types/database"

describe("CSV exports", () => {
  it("escapes commas, quotes, and newlines so rows stay intact", () => {
    const csv = toCsv(["title", "note"], [['Fix "login", now', "line1\nline2"]])
    const parsed = parseCsv(csv)
    expect(parsed.error).toBeNull()
    expect(parsed.rows[0]?.title).toBe('Fix "login", now')
    expect(parsed.rows[0]?.note).toBe("line1\nline2")
  })

  it("neutralizes spreadsheet formula prefixes in exported cells", () => {
    const csv = toCsv(["title"], [["=CMD()"], ["+1+1"], ["-2+3"], ["@SUM(A1)"]])
    expect(csv).toContain("'=CMD()")
    expect(csv).toContain("'+1+1")
    expect(csv).toContain("'-2+3")
    expect(csv).toContain("'@SUM(A1)")
  })

  it("exports unsynchronized students without inventing zero metrics", () => {
    const row = {
      student: {
        full_name: "Ada Lovelace",
        github_name: null,
        github_username: "octocat",
        is_active: true,
        cohorts: { name: "Alpha" },
      },
      totals: {
        prsCreated: 0,
        prsMerged: 0,
        issuesCreated: 0,
        commits: 0,
        reviewsGiven: 0,
        totalActivity: 0,
      },
      lastActivity: null,
      status: "unsynced",
      synced: false,
    } as StudentActivityRow
    const csv = studentSummaryCsv([row])
    expect(csv).toContain("Ada Lovelace")
    expect(csv).toContain("octocat")
    expect(csv.split("\n")[1]).toContain(",unsynced,false")
    expect(csv.split("\n")[1]?.split(",")[4]).toBe("")
  })

  it("classifies merged pull requests in exported history", () => {
    const csv = pullRequestHistoryCsv(
      [
        {
          id: "1",
          github_pr_id: 1,
          student_id: "s1",
          repository_id: "r1",
          number: 4,
          title: "Add dashboard",
          state: "closed",
          is_merged: true,
          is_draft: false,
          created_at_github: "2026-12-01T00:00:00.000Z",
          updated_at_github: "2026-12-02T00:00:00.000Z",
          closed_at: "2026-12-02T00:00:00.000Z",
          merged_at: "2026-12-02T00:00:00.000Z",
          html_url: "https://github.com/example/repo/pull/4",
          repositories: { full_name: "example/repo", html_url: "https://github.com/example/repo" },
        } as PullRequest,
      ],
      [],
    )
    expect(csv).toContain("merged")
  })
})

describe("pagination", () => {
  it("returns the requested page and total page count", () => {
    expect(paginate([1, 2, 3, 4, 5], 2, 2)).toEqual([3, 4])
    expect(pageCount(5, 2)).toBe(3)
    expect(pageCount(0, 10)).toBe(1)
  })
})
