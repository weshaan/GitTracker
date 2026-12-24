import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorPullRequestList } from "@/components/mentors/MentorPullRequestList"
import { listMentorPrReviewEvents, setMentorPrReviewStatus } from "@/services/mentor-pr-reviews"
import type { MentorReviewedPullRequest } from "@/services/mentor-workspace"

vi.mock("@/services/mentor-pr-reviews", () => ({
  setMentorPrReviewStatus: vi.fn(),
  listMentorPrReviewEvents: vi.fn(),
}))

function pullRequest(
  overrides: Partial<MentorReviewedPullRequest> & Pick<MentorReviewedPullRequest, "id" | "title" | "state" | "is_merged">,
): MentorReviewedPullRequest {
  return {
    github_pr_id: 1,
    student_id: "student-1",
    repository_id: "repo-1",
    number: 12,
    is_draft: false,
    created_at_github: "2026-12-01T00:00:00.000Z",
    updated_at_github: "2026-12-10T00:00:00.000Z",
    closed_at: overrides.is_merged || overrides.state === "closed" ? "2026-12-10T00:00:00.000Z" : null,
    merged_at: overrides.is_merged ? "2026-12-10T00:00:00.000Z" : null,
    html_url: `https://github.com/numpy/numpy/pull/${overrides.number ?? 12}`,
    repositories: { full_name: "numpy/numpy", html_url: "https://github.com/numpy/numpy" },
    mentorReview: null,
    reviewEvents: [],
    ...overrides,
  }
}

describe("MentorPullRequestList", () => {
  beforeEach(() => {
    vi.mocked(setMentorPrReviewStatus).mockReset()
    vi.mocked(listMentorPrReviewEvents).mockReset()
  })

  it("does not treat a merged pull request as reviewed", () => {
    render(
      <MentorPullRequestList
        canReview
        organizationId="org-1"
        pullRequests={[
          pullRequest({ id: "pr-merged", title: "Merged change", state: "closed", is_merged: true, number: 11 }),
        ]}
      />,
    )

    expect(screen.getByRole("button", { name: "Mark as Reviewed" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Reviewed. Click to mark pending" })).not.toBeInTheDocument()
  })

  it("marks a pull request reviewed and can undo it", async () => {
    vi.mocked(setMentorPrReviewStatus)
      .mockResolvedValueOnce({
        id: "review-1",
        mentor_id: "mentor-1",
        student_id: "student-1",
        pull_request_id: "pr-open",
        organization_id: "org-1",
        status: true,
        reviewed_at: "2026-12-22T10:00:00.000Z",
        reviewed_by: "user-1",
        created_at: "2026-12-22T10:00:00.000Z",
        updated_at: "2026-12-22T10:00:00.000Z",
      })
      .mockResolvedValueOnce({
        id: "review-1",
        mentor_id: "mentor-1",
        student_id: "student-1",
        pull_request_id: "pr-open",
        organization_id: "org-1",
        status: false,
        reviewed_at: null,
        reviewed_by: "user-1",
        created_at: "2026-12-22T10:00:00.000Z",
        updated_at: "2026-12-22T11:00:00.000Z",
      })
    vi.mocked(listMentorPrReviewEvents)
      .mockResolvedValueOnce([
        {
          id: "event-1",
          mentor_pr_review_id: "review-1",
          action: "marked_reviewed",
          performed_by: "user-1",
          performed_at: "2026-12-22T10:00:00.000Z",
        },
      ])
      .mockResolvedValueOnce([
        {
          id: "event-2",
          mentor_pr_review_id: "review-1",
          action: "marked_pending",
          performed_by: "user-1",
          performed_at: "2026-12-22T11:00:00.000Z",
        },
        {
          id: "event-1",
          mentor_pr_review_id: "review-1",
          action: "marked_reviewed",
          performed_by: "user-1",
          performed_at: "2026-12-22T10:00:00.000Z",
        },
      ])

    render(
      <MentorPullRequestList
        canReview
        organizationId="org-1"
        pullRequests={[
          pullRequest({ id: "pr-open", title: "Open change", state: "open", is_merged: false }),
        ]}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Mark as Reviewed" }))
    expect(setMentorPrReviewStatus).toHaveBeenCalledWith("pr-open", true, "org-1")
    expect(await screen.findByRole("button", { name: "Reviewed. Click to mark pending" })).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Reviewed. Click to mark pending" }))
    expect(screen.getByRole("heading", { name: "Mark as pending" })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Mark as pending" }))
    expect(setMentorPrReviewStatus).toHaveBeenCalledWith("pr-open", false, "org-1")
    expect(await screen.findByRole("button", { name: "Mark as Reviewed" })).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Review history" }))
    expect(screen.getByText(/Marked pending/)).toBeInTheDocument()
    expect(screen.getByText(/Marked reviewed/)).toBeInTheDocument()
  })

  it("combines state and review filters", async () => {
    render(
      <MentorPullRequestList
        pullRequests={[
          pullRequest({
            id: "pr-open",
            title: "Open change",
            state: "open",
            is_merged: false,
            mentorReview: {
              id: "review-1",
              mentor_id: "mentor-1",
              student_id: "student-1",
              pull_request_id: "pr-open",
              status: true,
              reviewed_at: "2026-12-22T10:00:00.000Z",
              reviewed_by: "user-1",
              created_at: "2026-12-22T10:00:00.000Z",
              updated_at: "2026-12-22T10:00:00.000Z",
            },
          }),
          pullRequest({
            id: "pr-merged",
            title: "Merged change",
            state: "closed",
            is_merged: true,
            number: 11,
          }),
        ]}
      />,
    )

    await userEvent.click(screen.getByRole("button", { name: "Open" }))
    await userEvent.click(screen.getByRole("button", { name: "Reviewed" }))
    expect(screen.getByRole("link", { name: "Open change" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Merged change" })).not.toBeInTheDocument()
  })
})
