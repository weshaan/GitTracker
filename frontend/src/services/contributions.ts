import { endOfUtcDay, startOfUtcDay, type DateRange } from "@/lib/dates"
import {
  chunkIds,
  fetchAllRows,
  fetchAllRowsForIdChunks,
  firstRelation,
  IN_FILTER_CHUNK_SIZE,
  throwIfError,
} from "@/lib/query"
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
  repositoryIds?: string[]
  range: DateRange
  page: number
  pageSize: number
  classification?: PullRequestClassification
}

function hasEmptyRepositoryScope(query: { repositoryId?: string; repositoryIds?: string[] }): boolean {
  if (query.repositoryIds && query.repositoryIds.length === 0) {
    return true
  }
  if (
    query.repositoryId &&
    query.repositoryId !== "all" &&
    query.repositoryIds &&
    !query.repositoryIds.includes(query.repositoryId)
  ) {
    return true
  }
  return false
}

type RepositoryScopeQuery = {
  eq: (column: string, value: string) => RepositoryScopeQuery
  in: (column: string, values: string[]) => RepositoryScopeQuery
}

function applyRepositoryScope<T>(
  request: T,
  query: { repositoryId?: string; repositoryIds?: string[] },
): T {
  let next = request as RepositoryScopeQuery
  if (query.repositoryId && query.repositoryId !== "all") {
    next = next.eq("repository_id", query.repositoryId)
  } else if (query.repositoryIds) {
    next = next.in("repository_id", query.repositoryIds)
  }
  return next as T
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

function needsIdChunk(ids: string[] | undefined): boolean {
  return Boolean(ids && ids.length > IN_FILTER_CHUNK_SIZE)
}

async function loadChunkedHistory<T extends { id: string }>(
  options: Omit<HistoryQuery, "page" | "pageSize">,
  load: (next: Omit<HistoryQuery, "page" | "pageSize">) => Promise<T[]>,
  timestamp: (row: T) => string,
): Promise<T[] | null> {
  if (needsIdChunk(options.studentIds)) {
    const rows: T[] = []
    for (const studentIds of chunkIds(options.studentIds ?? [])) {
      rows.push(...(await load({ ...options, studentIds })))
    }
    return dedupeHistoryRows(rows, timestamp)
  }
  if (needsIdChunk(options.repositoryIds)) {
    const rows: T[] = []
    for (const repositoryIds of chunkIds(options.repositoryIds ?? [])) {
      rows.push(...(await load({ ...options, repositoryIds })))
    }
    return dedupeHistoryRows(rows, timestamp)
  }
  return null
}

function dedupeHistoryRows<T extends { id: string }>(rows: T[], timestamp: (row: T) => string): T[] {
  const unique = new Map<string, T>()
  for (const row of rows) {
    unique.set(row.id, row)
  }
  return [...unique.values()].sort((left, right) => timestamp(right).localeCompare(timestamp(left)))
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
  if ((query.studentIds && query.studentIds.length === 0) || hasEmptyRepositoryScope(query)) {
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
  request = applyRepositoryScope(request, query)
  const { data, error, count } = await request
  throwIfError(error, "Unable to load pull requests.")
  return { rows: normalizePullRequests(data), total: count ?? 0 }
}

export async function listAllPullRequests(options: Omit<HistoryQuery, "page" | "pageSize">): Promise<PullRequest[]> {
  if ((options.studentIds && options.studentIds.length === 0) || hasEmptyRepositoryScope(options)) {
    return []
  }
  const chunked = await loadChunkedHistory(options, listAllPullRequests, (row) => row.created_at_github)
  if (chunked) {
    return chunked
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
    request = applyRepositoryScope(request, options)
    return request
  })
  return normalizePullRequests(rows)
}

export async function listIssues(query: HistoryQuery): Promise<{ rows: Issue[]; total: number }> {
  if ((query.studentIds && query.studentIds.length === 0) || hasEmptyRepositoryScope(query)) {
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
  request = applyRepositoryScope(request, query)
  const { data, error, count } = await request
  throwIfError(error, "Unable to load issues.")
  return { rows: normalizeIssues(data), total: count ?? 0 }
}

export async function listAllIssues(options: Omit<HistoryQuery, "page" | "pageSize">): Promise<Issue[]> {
  if ((options.studentIds && options.studentIds.length === 0) || hasEmptyRepositoryScope(options)) {
    return []
  }
  const chunked = await loadChunkedHistory(options, listAllIssues, (row) => row.created_at_github)
  if (chunked) {
    return chunked
  }
  const client = requireSupabase()
  const rows = await fetchAllRows<Issue>((from, to) => {
    let request = client.from("issues").select(ISSUE_SELECT).order("created_at_github", { ascending: false }).range(from, to)
    request = applyTimestampRange(request, "created_at_github", options.range)
    if (options.studentIds) {
      request = request.in("student_id", options.studentIds)
    }
    request = applyRepositoryScope(request, options)
    return request
  })
  return normalizeIssues(rows)
}

export async function listCommits(query: HistoryQuery): Promise<{ rows: Commit[]; total: number }> {
  if ((query.studentIds && query.studentIds.length === 0) || hasEmptyRepositoryScope(query)) {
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
  request = applyRepositoryScope(request, query)
  const { data, error, count } = await request
  throwIfError(error, "Unable to load commits.")
  return { rows: normalizeCommits(data), total: count ?? 0 }
}

export async function listAllCommits(options: Omit<HistoryQuery, "page" | "pageSize">): Promise<Commit[]> {
  if ((options.studentIds && options.studentIds.length === 0) || hasEmptyRepositoryScope(options)) {
    return []
  }
  const chunked = await loadChunkedHistory(options, listAllCommits, (row) => row.authored_at)
  if (chunked) {
    return chunked
  }
  const client = requireSupabase()
  const rows = await fetchAllRows<Commit>((from, to) => {
    let request = client.from("commits").select(COMMIT_SELECT).order("authored_at", { ascending: false }).range(from, to)
    request = applyTimestampRange(request, "authored_at", options.range)
    if (options.studentIds) {
      request = request.in("student_id", options.studentIds)
    }
    request = applyRepositoryScope(request, options)
    return request
  })
  return normalizeCommits(rows)
}

export async function listReviewsGiven(query: HistoryQuery): Promise<{ rows: Review[]; total: number }> {
  if ((query.studentIds && query.studentIds.length === 0) || hasEmptyRepositoryScope(query)) {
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
  const repositoryFilterActive =
    (query.repositoryId && query.repositoryId !== "all") || Boolean(query.repositoryIds)
  if (repositoryFilterActive) {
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
    rows = all.filter((row) => {
      const repositoryId = row.pull_requests?.repository_id
      if (!repositoryId) {
        return false
      }
      if (query.repositoryId && query.repositoryId !== "all") {
        return repositoryId === query.repositoryId
      }
      return query.repositoryIds ? query.repositoryIds.includes(repositoryId) : true
    })
    const pageBounds = rangeBounds(query.page, query.pageSize)
    return { rows: rows.slice(pageBounds.from, pageBounds.to + 1), total: rows.length }
  }
  return { rows, total: count ?? 0 }
}

export async function listAllReviewsGiven(
  options: Omit<HistoryQuery, "page" | "pageSize">,
): Promise<Review[]> {
  if ((options.studentIds && options.studentIds.length === 0) || hasEmptyRepositoryScope(options)) {
    return []
  }
  const chunked = await loadChunkedHistory(options, listAllReviewsGiven, (row) => row.submitted_at ?? "")
  if (chunked) {
    return chunked
  }
  const result = await listReviewsGiven({
    ...options,
    page: 1,
    pageSize: 1000,
  })
  if (result.total <= result.rows.length) {
    return result.rows
  }
  const all = await listReviewsGiven({
    ...options,
    page: 1,
    pageSize: result.total,
  })
  return all.rows
}

export async function listReviewsReceived(
  studentId: string,
  range: DateRange,
  repositoryIds?: string[],
): Promise<Review[]> {
  if (repositoryIds && repositoryIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  const pullRequests = await fetchAllRows<{ id: string; repository_id: string }>((from, to) =>
    client.from("pull_requests").select("id, repository_id").eq("student_id", studentId).range(from, to),
  )
  const ids = pullRequests
    .filter((row) => !repositoryIds || repositoryIds.includes(row.repository_id))
    .map((row) => row.id)
  if (ids.length === 0) {
    return []
  }

  const reviews = await fetchAllRowsForIdChunks<Review>(ids, (chunk, from, to) => {
    let request = client
      .from("reviews")
      .select(REVIEW_SELECT)
      .in("pull_request_id", chunk)
      .order("submitted_at", { ascending: false })
      .range(from, to)
    request = applyTimestampRange(request, "submitted_at", range)
    return request
  })

  return normalizeReviews(reviews).filter((review) => review.reviewer_student_id !== studentId)
}

export async function countStudentPullRequestStates(
  studentId: string,
  repositoryIds?: string[],
): Promise<{
  open: number
  merged: number
  closed: number
}> {
  if (repositoryIds && repositoryIds.length === 0) {
    return { open: 0, merged: 0, closed: 0 }
  }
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
    if (repositoryIds) {
      query = query.in("repository_id", repositoryIds)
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

export async function countCohortPullRequestStates(studentIds: string[]): Promise<{
  open: number
  merged: number
  closed: number
}> {
  if (studentIds.length === 0) {
    return { open: 0, merged: 0, closed: 0 }
  }

  const client = requireSupabase()

  async function countMatching(
    ids: string[],
    isMerged: boolean,
    state?: string,
  ): Promise<number> {
    let query = client
      .from("pull_requests")
      .select("id", { count: "exact", head: true })
      .in("student_id", ids)
      .eq("is_merged", isMerged)
    if (state) {
      query = query.eq("state", state)
    }
    const { count, error } = await query
    throwIfError(error, "Unable to count pull requests.")
    return count ?? 0
  }

  let open = 0
  let merged = 0
  let closed = 0
  for (const ids of chunkIds(studentIds)) {
    const [chunkOpen, chunkMerged, chunkClosed] = await Promise.all([
      countMatching(ids, false, "open"),
      countMatching(ids, true),
      countMatching(ids, false, "closed"),
    ])
    open += chunkOpen
    merged += chunkMerged
    closed += chunkClosed
  }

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
  const repositories = await fetchAllRowsForIdChunks<Repository>(ids, (chunk, from, to) =>
    client
      .from("repositories")
      .select("id, github_repo_id, owner, name, full_name, html_url, description")
      .in("id", chunk)
      .order("full_name")
      .range(from, to),
  )
  return repositories.sort((left, right) => left.full_name.localeCompare(right.full_name))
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
  return listContributionRecords(options)
}

export async function listContributionRecords(options: {
  studentIds: string[]
  repositoryId?: string
  repositoryIds?: string[]
  range: DateRange
}): Promise<{
  pullRequests: PullRequest[]
  issues: Issue[]
  commits: Commit[]
  reviews: Review[]
}> {
  if (options.studentIds.length === 0 || hasEmptyRepositoryScope(options)) {
    return { pullRequests: [], issues: [], commits: [], reviews: [] }
  }

  const [pullRequests, issues, commits, reviews] = await Promise.all([
    listAllPullRequests(options),
    listAllIssues(options),
    listAllCommits(options),
    listAllReviewsGiven(options),
  ])

  return { pullRequests, issues, commits, reviews }
}
