import { describe, expect, it } from "vitest"

import { rangeFromPreset } from "@/lib/dates"
import {
  classifyPullRequest,
  contributionStatus,
  countReviewsGiven,
  countReviewsReceived,
  periodChange,
  sumSnapshots,
} from "@/lib/metrics"
import type { DailySnapshot, PullRequest, Review } from "@/types/database"

const snapshots: DailySnapshot[] = [
  {
    id: "1",
    student_id: "s1",
    date: "2026-12-01",
    prs_created: 2,
    prs_merged: 1,
    prs_closed: 0,
    issues_created: 1,
    issues_closed: 0,
    commits: 3,
    reviews_given: 1,
    reviews_received: 2,
    total_activity: 10,
  },
  {
    id: "2",
    student_id: "s1",
    date: "2026-12-02",
    prs_created: 1,
    prs_merged: 0,
    prs_closed: 1,
    issues_created: 0,
    issues_closed: 1,
    commits: 1,
    reviews_given: 0,
    reviews_received: 0,
    total_activity: 4,
  },
]

describe("dashboard metric calculations", () => {
  it("sums snapshot totals without mixing merged and closed pull requests", () => {
    expect(sumSnapshots(snapshots)).toEqual({
      prsCreated: 3,
      prsMerged: 1,
      prsClosed: 1,
      issuesCreated: 1,
      issuesClosed: 1,
      commits: 4,
      reviewsGiven: 1,
      reviewsReceived: 2,
      totalActivity: 14,
    })
  })

  it("does not invent a previous-period change for all-time ranges", () => {
    expect(periodChange(10, null)).toBeNull()
    expect(periodChange(12, 10)).toBe("+2 vs previous period")
  })
})

describe("PR state classification", () => {
  it("classifies merged pull requests separately from ordinary closed pull requests", () => {
    const merged = { state: "closed", is_merged: true } as PullRequest
    const closed = { state: "closed", is_merged: false } as PullRequest
    const open = { state: "open", is_merged: false } as PullRequest
    expect(classifyPullRequest(merged)).toBe("merged")
    expect(classifyPullRequest(closed)).toBe("closed")
    expect(classifyPullRequest(open)).toBe("open")
  })
})

describe("review calculations", () => {
  const reviews: Review[] = [
    {
      id: "r1",
      github_review_id: 1,
      pull_request_id: "pr-student",
      reviewer_student_id: "s1",
      state: "APPROVED",
      submitted_at: "2026-12-02T10:00:00.000Z",
      html_url: null,
    },
    {
      id: "r2",
      github_review_id: 2,
      pull_request_id: "pr-student",
      reviewer_student_id: "s2",
      state: "COMMENTED",
      submitted_at: "2026-12-03T10:00:00.000Z",
      html_url: null,
    },
    {
      id: "r3",
      github_review_id: 3,
      pull_request_id: "pr-other",
      reviewer_student_id: "s1",
      state: "APPROVED",
      submitted_at: "2026-12-04T10:00:00.000Z",
      html_url: null,
    },
  ]

  it("counts reviews given and received separately and excludes self-reviews", () => {
    const range = rangeFromPreset("custom", "2026-12-01", "2026-12-31")
    expect(countReviewsGiven(reviews, "s1", range)).toBe(2)
    expect(countReviewsReceived(reviews, "s1", new Set(["pr-student"]), range)).toBe(1)
  })
})

describe("contribution status", () => {
  it("distinguishes unsynchronized students from zero activity", () => {
    expect(contributionStatus(null, 0)).toBe("unsynced")
    expect(
      contributionStatus(
        {
          student_id: "s1",
          last_synced_at: "2026-12-02T00:00:00.000Z",
          last_successful_sync_at: null,
          status: "failed",
          error_message: "not found",
          retry_count: 1,
        },
        0,
      ),
    ).toBe("sync_failed")
    expect(
      contributionStatus(
        {
          student_id: "s1",
          last_synced_at: "2026-12-02T00:00:00.000Z",
          last_successful_sync_at: "2026-12-02T00:00:00.000Z",
          status: "success",
          error_message: null,
          retry_count: 0,
        },
        0,
      ),
    ).toBe("none")
  })
})
