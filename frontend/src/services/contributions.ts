import { endOfUtcDay, startOfUtcDay, type DateRange } from "@/lib/dates"
import { fetchAllRows, firstRelation, throwIfError } from "@/lib/query"
import { rangeBounds } from "@/lib/pagination"
import { requireSupabase } from "@/lib/supabase"
import type { Commit, Issue, PullRequest, Repository, Review } from "@/types/database"

const PR_SELECT =
  "id, github_pr_id, student_id, repository_id, number, title, state, is_merged, is_draft, created_at_github, updated_at_github, closed_at, merged_at, html_url, repositories(full_name, html_url)"
const ISSUE_SELECT =
  "id, github_issue_id, student_id, repository_id, number, title, state, created_at_github, closed_at, html_url, repositories(full_name, html_url)"
const COMMIT_SELECT =
  "id, github_sha, student_id, repository_id, message, authored_at, html_url, repositories(full_name, html_url)"
const REVIEW_SELECT =
  "id, github_review_id, pull_request_id, reviewer_student_id, state, submitted_at, html_url, pull_requests(title, html_url, student_id, repository_id, repositories(full_name, html_url))"

export type PullRequestClassification = "all" | "open" | "merged" | "closed"

export type HistoryQuery = {
  studentIds?: string[]
  repositoryId?: string
  range: DateRange
  page: number
  pageSize: number
  classification?: PullRequestClassification
}

type RangeQuery = {
  gte: (column: string, value: string) => RangeQuery
  lte: (column: string, value: string) => RangeQuery
}

function applyTimestampRange<T>(query: T, column: string, range: DateRange): T {
  let next = query as RangeQuery
  if (range.start) {
    next = next.gte(column, startOfUtcDay(range.start))
  }
  if (range.end) {
    next = next.lte(column, endOfUtcDay(range.end))
  }
  return next as T
}

type PullRequestFilterQuery = {
  eq: (column: string, value: string | boolean) => PullRequestFilterQuery
}

function applyPullRequestClassification<T>(
  query: T,
  classification: PullRequestClassification | undefined,
): T {
  if (!classification || classification === "all") {
    return query
  }
  let next = query as PullRequestFilterQuery
  if (classification === "merged") {
    next = next.eq("is_merged", true)
  } else if (classification === "open") {
    next = next.eq("is_merged", false).eq("state", "open")
  } else {
    next = next.eq("is_merged", false).eq("state", "closed")
  }
  return next as T
}

function normalizeRepositoryJoin<T extends { repositories?: unknown }>(row: T): T {
  return {
    ...row,
    repositories: firstRelation(
      row.repositories as
        | { full_name: string; html_url: string }
        | Array<{ full_name: string; html_url: string }>
        | null,
    ),
  }
}

function normalizePullRequests(rows: unknown): PullRequest[] {
  return ((rows as PullRequest[] | null) ?? []).map((row) => normalizeRepositoryJoin(row))
}

function normalizeIssues(rows: unknown): Issue[] {
  return ((rows as Issue[] | null) ?? []).map((row) => normalizeRepositoryJoin(row))
}

function normalizeCommits(rows: unknown): Commit[] {
  return ((rows as Commit[] | null) ?? []).map((row) => normalizeRepositoryJoin(row))
}

function normalizeReviews(rows: unknown): Review[] {
  return ((rows as Review[] | null) ?? []).map((row) => {
    const pullRequest = firstRelation(
      row.pull_requests as Review["pull_requests"] | Array<NonNullable<Review["pull_requests"]>>,
    )
    return {
      ...row,
      pull_requests: pullRequest
        ? {
            ...pullRequest,
            repositories: firstRelation(
              pullRequest.repositories as
                | { full_name: string; html_url: string }
                | Array<{ full_name: string; html_url: string }>
                | null,
            ),
          }
        : null,
    }
  })
}

export async function listPullRequests(query: HistoryQuery): Promise<{ rows: PullRequest[]; total: number }> {
  if (query.studentIds && query.studentIds.length === 0) {
    return { rows: [], total: 0 }
  }
  const client = requireSupabase()
  const bounds = rangeBounds(query.page, query.pageSize)
  let request = client
    .from("pull_requests")
    .select(PR_SELECT, { count: "exact" })
    .not("student_id", "is", null)
    .order("created_at_github", { ascending: false })
    .range(bounds.from, bounds.to)
  request = applyTimestampRange(request, "created_at_github", query.range)
  request = applyPullRequestClassification(request, query.classification)
  if (query.studentIds) {
    request = request.in("student_id", query.studentIds)
  }
  if (query.repositoryId && query.repositoryId !== "all") {
    request = request.eq("repository_id", query.repositoryId)
  }
  const { data, error, count } = await request
  throwIfError(error, "Unable to load pull requests.")
  return { rows: normalizePullRequests(data), total: count ?? 0 }
}

export async function listAllPullRequests(options: Omit<HistoryQuery, "page" | "pageSize">): Promise<PullRequest[]> {
  if (options.studentIds && options.studentIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  const rows = await fetchAllRows<PullRequest>((from, to) => {
    let request = client
      .from("pull_requests")
      .select(PR_SELECT)
      .not("student_id", "is", null)
      .order("created_at_github", { ascending: false })
      .range(from, to)
    request = applyTimestampRange(request, "created_at_github", options.range)
    if (options.studentIds) {
      request = request.in("student_id", options.studentIds)
    }
    if (options.repositoryId && options.repositoryId !== "all") {
      request = request.eq("repository_id", options.repositoryId)
    }
    return request
  })
  return normalizePullRequests(rows)
}

export async function listIssues(query: HistoryQuery): Promise<{ rows: Issue[]; total: number }> {
  if (query.studentIds && query.studentIds.length === 0) {
    return { rows: [], total: 0 }
  }
  const client = requireSupabase()
  const bounds = rangeBounds(query.page, query.pageSize)
  let request = client
    .from("issues")
    .select(ISSUE_SELECT, { count: "exact" })
    .order("created_at_github", { ascending: false })
    .range(bounds.from, bounds.to)
  request = applyTimestampRange(request, "created_at_github", query.range)
  if (query.studentIds) {
    request = request.in("student_id", query.studentIds)
  }
  if (query.repositoryId && query.repositoryId !== "all") {
    request = request.eq("repository_id", query.repositoryId)
  }
  const { data, error, count } = await request
  throwIfError(error, "Unable to load issues.")
  return { rows: normalizeIssues(data), total: count ?? 0 }
}

export async function listAllIssues(options: Omit<HistoryQuery, "page" | "pageSize">): Promise<Issue[]> {
  if (options.studentIds && options.studentIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  const rows = await fetchAllRows<Issue>((from, to) => {
    let request = client.from("issues").select(ISSUE_SELECT).order("created_at_github", { ascending: false }).range(from, to)
    request = applyTimestampRange(request, "created_at_github", options.range)
    if (options.studentIds) {
      request = request.in("student_id", options.studentIds)
    }
    if (options.repositoryId && options.repositoryId !== "all") {
      request = request.eq("repository_id", options.repositoryId)
    }
    return request
  })
  return normalizeIssues(rows)
}

export async function listCommits(query: HistoryQuery): Promise<{ rows: Commit[]; total: number }> {
  if (query.studentIds && query.studentIds.length === 0) {
    return { rows: [], total: 0 }
  }
  const client = requireSupabase()
  const bounds = rangeBounds(query.page, query.pageSize)
  let request = client
    .from("commits")
    .select(COMMIT_SELECT, { count: "exact" })
    .order("authored_at", { ascending: false })
    .range(bounds.from, bounds.to)
  request = applyTimestampRange(request, "authored_at", query.range)
  if (query.studentIds) {
    request = request.in("student_id", query.studentIds)
  }
  if (query.repositoryId && query.repositoryId !== "all") {
    request = request.eq("repository_id", query.repositoryId)
  }
  const { data, error, count } = await request
  throwIfError(error, "Unable to load commits.")
  return { rows: normalizeCommits(data), total: count ?? 0 }
}

export async function listReviewsGiven(query: HistoryQuery): Promise<{ rows: Review[]; total: number }> {
  if (query.studentIds && query.studentIds.length === 0) {
    return { rows: [], total: 0 }
  }
  const client = requireSupabase()
  const bounds = rangeBounds(query.page, query.pageSize)
  let request = client
    .from("reviews")
    .select(REVIEW_SELECT, { count: "exact" })
    .order("submitted_at", { ascending: false })
    .range(bounds.from, bounds.to)
  request = applyTimestampRange(request, "submitted_at", query.range)
  if (query.studentIds) {
    request = request.in("reviewer_student_id", query.studentIds)
  }
  const { data, error, count } = await request
  throwIfError(error, "Unable to load reviews.")
  let rows = normalizeReviews(data)
  if (query.repositoryId && query.repositoryId !== "all") {
    const all = normalizeReviews(await fetchAllRows<Review>((from, to) => {
      let allRequest = client
        .from("reviews")
        .select(REVIEW_SELECT)
        .order("submitted_at", { ascending: false })
        .range(from, to)
      allRequest = applyTimestampRange(allRequest, "submitted_at", query.range)
      if (query.studentIds) {
        allRequest = allRequest.in("reviewer_student_id", query.studentIds)
      }
      return allRequest
    }))
    rows = all.filter((row) => row.pull_requests?.repository_id === query.repositoryId)
    const bounds = rangeBounds(query.page, query.pageSize)
    return { rows: rows.slice(bounds.from, bounds.to + 1), total: rows.length }
  }
  return { rows, total: count ?? 0 }
}

export async function listReviewsReceived(studentId: string, range: DateRange): Promise<Review[]> {
  const client = requireSupabase()
  const pullRequests = await fetchAllRows<{ id: string }>((from, to) =>
    client.from("pull_requests").select("id").eq("student_id", studentId).range(from, to),
  )
  const ids = pullRequests.map((row) => row.id)
  if (ids.length === 0) {
    return []
  }

  const reviews = await fetchAllRows<Review>((from, to) => {
    let request = client
      .from("reviews")
      .select(REVIEW_SELECT)
      .in("pull_request_id", ids)
      .order("submitted_at", { ascending: false })
      .range(from, to)
    request = applyTimestampRange(request, "submitted_at", range)
    return request
  })

  return normalizeReviews(reviews).filter((review) => review.reviewer_student_id !== studentId)
}

export async function countStudentPullRequestStates(studentId: string): Promise<{
  open: number
  merged: number
  closed: number
}> {
  const client = requireSupabase()

  async function countMatching(isMerged: boolean, state?: string): Promise<number> {
    let query = client
      .from("pull_requests")
      .select("id", { count: "exact", head: true })
      .eq("student_id", studentId)
      .eq("is_merged", isMerged)
    if (state) {
      query = query.eq("state", state)
    }
    const { count, error } = await query
    throwIfError(error, "Unable to count pull requests.")
    return count ?? 0
  }

  const [open, merged, closed] = await Promise.all([
    countMatching(false, "open"),
    countMatching(true),
    countMatching(false, "closed"),
  ])

  return { open, merged, closed }
}

export async function listContributedRepositories(studentId: string): Promise<Repository[]> {
  const client = requireSupabase()
  const [prs, issues, commits] = await Promise.all([
    fetchAllRows<{ repository_id: string }>((from, to) =>
      client.from("pull_requests").select("repository_id").eq("student_id", studentId).range(from, to),
    ),
    fetchAllRows<{ repository_id: string }>((from, to) =>
      client.from("issues").select("repository_id").eq("student_id", studentId).range(from, to),
    ),
    fetchAllRows<{ repository_id: string }>((from, to) =>
      client.from("commits").select("repository_id").eq("student_id", studentId).range(from, to),
    ),
  ])
  const ids = [...new Set([...prs, ...issues, ...commits].map((row) => row.repository_id))]
  if (ids.length === 0) {
    return []
  }
  const { data, error } = await client
    .from("repositories")
    .select("id, github_repo_id, owner, name, full_name, html_url, description")
    .in("id", ids)
    .order("full_name")
  throwIfError(error, "Unable to load contributed repositories.")
  return (data ?? []) as Repository[]
}

export async function listRepositoryScopedRecords(options: {
  studentIds: string[]
  repositoryId: string
  range: DateRange
}): Promise<{
  pullRequests: PullRequest[]
  issues: Issue[]
  commits: Commit[]
  reviews: Review[]
}> {
  const [pullRequests, issues, commits, reviews] = await Promise.all([
    listAllPullRequests({ ...options, studentIds: options.studentIds }),
    listAllIssues({ ...options, studentIds: options.studentIds }),
    (async () => {
      const client = requireSupabase()
      const rows = await fetchAllRows<Commit>((from, to) => {
        let request = client
          .from("commits")
          .select(COMMIT_SELECT)
          .in("student_id", options.studentIds)
          .eq("repository_id", options.repositoryId)
          .order("authored_at", { ascending: false })
          .range(from, to)
        request = applyTimestampRange(request, "authored_at", options.range)
        return request
      })
      return normalizeCommits(rows)
    })(),
    (async () => {
      const result = await listReviewsGiven({
        studentIds: options.studentIds,
        repositoryId: options.repositoryId,
        range: options.range,
        page: 1,
        pageSize: 1000,
      })
      return result.rows
    })(),
  ])

  return { pullRequests, issues, commits, reviews }
}
