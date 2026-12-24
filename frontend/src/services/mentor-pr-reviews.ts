import { fetchAllRows, fetchAllRowsForIdChunks, throwIfError } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type { MentorPrReview, MentorPrReviewEvent } from "@/types/database"

const REVIEW_SELECT =
  "id, mentor_id, student_id, pull_request_id, organization_id, status, reviewed_at, reviewed_by, created_at, updated_at"
const EVENT_SELECT = "id, mentor_pr_review_id, action, performed_by, performed_at"

export async function listMentorPrReviews(options?: {
  mentorId?: string
  studentId?: string
  pullRequestIds?: string[]
}): Promise<MentorPrReview[]> {
  if (options?.pullRequestIds && options.pullRequestIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  const loadPage = (pullRequestIds: string[] | undefined, from: number, to: number) => {
    let request = client.from("mentor_pr_reviews").select(REVIEW_SELECT).order("updated_at", { ascending: false }).range(from, to)
    if (options?.mentorId) {
      request = request.eq("mentor_id", options.mentorId)
    }
    if (options?.studentId) {
      request = request.eq("student_id", options.studentId)
    }
    if (pullRequestIds) {
      request = request.in("pull_request_id", pullRequestIds)
    }
    return request
  }

  if (options?.pullRequestIds) {
    return fetchAllRowsForIdChunks<MentorPrReview>(options.pullRequestIds, (chunk, from, to) =>
      loadPage(chunk, from, to),
    )
  }

  return fetchAllRows<MentorPrReview>((from, to) => loadPage(undefined, from, to))
}

export async function listMentorPrReviewEvents(reviewIds: string[]): Promise<MentorPrReviewEvent[]> {
  if (reviewIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  return fetchAllRowsForIdChunks<MentorPrReviewEvent>(reviewIds, (chunk, from, to) =>
    client
      .from("mentor_pr_review_events")
      .select(EVENT_SELECT)
      .in("mentor_pr_review_id", chunk)
      .order("performed_at", { ascending: false })
      .range(from, to),
  )
}

export async function setMentorPrReviewStatus(
  pullRequestId: string,
  reviewed: boolean,
  organizationId: string,
): Promise<MentorPrReview> {
  const client = requireSupabase()
  const { data, error } = await client.rpc("set_mentor_pr_review_status", {
    p_pull_request_id: pullRequestId,
    p_reviewed: reviewed,
    p_organization_id: organizationId,
  })
  throwIfError(error, reviewed ? "Unable to mark the pull request as reviewed." : "Unable to mark the pull request as pending.")
  const saved = (Array.isArray(data) ? data[0] : data) as MentorPrReview | undefined
  if (!saved) {
    throw new Error("The review status could not be saved.")
  }
  return saved
}
