import { useMemo, useState } from "react"

import { EmptyState } from "@/components/layout/EmptyState"
import { GithubLink } from "@/components/layout/GithubLink"
import { PaginationBar } from "@/components/layout/PaginationBar"
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatUtcDateTime } from "@/lib/dates"
import {
  filterPullRequests,
  filterPullRequestsByReviewStatus,
  isPullRequestReviewed,
  reviewActionLabel,
  sortPullRequestsForReview,
  type PullRequestFilter,
  type ReviewStatusFilter,
} from "@/lib/mentor-workspace"
import { classifyPullRequest } from "@/lib/metrics"
import { paginate } from "@/lib/pagination"
import { listMentorPrReviewEvents, setMentorPrReviewStatus } from "@/services/mentor-pr-reviews"
import type { MentorReviewedPullRequest } from "@/services/mentor-workspace"
import type { MentorPrReviewEvent } from "@/types/database"

const PAGE_SIZE = 10

const STATE_FILTERS: Array<{ value: PullRequestFilter; label: string }> = [
  { value: "all", label: "All PRs" },
  { value: "open", label: "Open" },
  { value: "merged", label: "Merged" },
  { value: "closed", label: "Closed" },
]

const REVIEW_FILTERS: Array<{ value: ReviewStatusFilter; label: string }> = [
  { value: "all", label: "All reviews" },
  { value: "awaiting", label: "Awaiting Review" },
  { value: "reviewed", label: "Reviewed" },
]

function reviewStatusLabel(reviewed: boolean): string {
  return reviewed ? "Reviewed" : "Awaiting review"
}

export function MentorPullRequestList({
  pullRequests,
  canReview = false,
  organizationId,
  sectionId = "pull-requests",
}: {
  pullRequests: MentorReviewedPullRequest[]
  canReview?: boolean
  organizationId?: string | null
  sectionId?: string
}) {
  const [rows, setRows] = useState(pullRequests)
  const [sourceRows, setSourceRows] = useState(pullRequests)
  const [stateFilter, setStateFilter] = useState<PullRequestFilter>("all")
  const [reviewFilter, setReviewFilter] = useState<ReviewStatusFilter>("all")
  const [page, setPage] = useState(1)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [undoTarget, setUndoTarget] = useState<MentorReviewedPullRequest | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)

  if (sourceRows !== pullRequests) {
    setSourceRows(pullRequests)
    setRows(pullRequests)
  }

  const filtered = useMemo(() => {
    const byState = filterPullRequests(rows, stateFilter)
    return sortPullRequestsForReview(filterPullRequestsByReviewStatus(byState, reviewFilter))
  }, [reviewFilter, rows, stateFilter])
  const paged = paginate(filtered, page, PAGE_SIZE)

  async function saveReview(pullRequest: MentorReviewedPullRequest, reviewed: boolean) {
    if (savingId) {
      return
    }
    setSavingId(pullRequest.id)
    setError(null)
    try {
      if (!organizationId) {
        throw new Error("Review status requires an organization.")
      }
      const saved = await setMentorPrReviewStatus(pullRequest.id, reviewed, organizationId)
      const events = await listMentorPrReviewEvents([saved.id])
      setRows((current) =>
        current.map((row) =>
          row.id === pullRequest.id
            ? { ...row, mentorReview: saved, reviewEvents: events }
            : row,
        ),
      )
      setUndoTarget(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save the review status.")
    } finally {
      setSavingId(null)
    }
  }

  return (
    <section id={sectionId} className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Pull requests</h3>
        <p className="text-sm text-muted-foreground">
          Stored pull requests for this student. Open pull requests awaiting mentor review are listed first.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {STATE_FILTERS.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={stateFilter === option.value ? "default" : "outline"}
            onClick={() => {
              setStateFilter(option.value)
              setPage(1)
            }}
          >
            {option.label}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {REVIEW_FILTERS.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={reviewFilter === option.value ? "default" : "outline"}
            onClick={() => {
              setReviewFilter(option.value)
              setPage(1)
            }}
          >
            {option.label}
          </Button>
        ))}
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>Unable to save review</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {filtered.length === 0 ? (
        <EmptyState
          title="No pull requests"
          description={
            rows.length === 0
              ? "This student has no stored pull requests."
              : "No pull requests match the current filters."
          }
        />
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Number</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Repository</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Last updated</TableHead>
                <TableHead>Review</TableHead>
                <TableHead>GitHub</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.map((row) => {
                const reviewed = isPullRequestReviewed(row.mentorReview)
                const saving = savingId === row.id
                return (
                  <TableRow key={row.id} id={`pr-${row.id}`}>
                    <TableCell className="tabular-nums">#{row.number}</TableCell>
                    <TableCell className="max-w-xs truncate">
                      <GithubLink href={row.html_url}>{row.title}</GithubLink>
                    </TableCell>
                    <TableCell>
                      <GithubLink href={row.repositories?.html_url}>
                        {row.repositories?.full_name ?? "—"}
                      </GithubLink>
                    </TableCell>
                    <TableCell>{classifyPullRequest(row)}</TableCell>
                    <TableCell>{formatUtcDateTime(row.created_at_github)}</TableCell>
                    <TableCell>{formatUtcDateTime(row.updated_at_github)}</TableCell>
                    <TableCell className="min-w-44">
                      <ReviewCell
                        pullRequest={row}
                        reviewed={reviewed}
                        canReview={canReview}
                        saving={saving}
                        disabled={Boolean(savingId)}
                        expanded={expandedId === row.id}
                        onToggleHistory={() => setExpandedId((current) => (current === row.id ? null : row.id))}
                        onMarkReviewed={() => {
                          void saveReview(row, true)
                        }}
                        onUndo={() => setUndoTarget(row)}
                      />
                    </TableCell>
                    <TableCell>
                      <GithubLink href={row.html_url}>Open</GithubLink>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <PaginationBar page={page} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />
        </>
      )}
      <ConfirmDialog
        open={Boolean(undoTarget)}
        title="Mark as pending"
        description={
          undoTarget
            ? `Mark #${undoTarget.number} ${undoTarget.title} as pending again? The previous review stays in history.`
            : "This pull request will return to pending."
        }
        confirmLabel="Mark as pending"
        confirmVariant="default"
        submitting={Boolean(savingId)}
        onOpenChange={(open) => {
          if (!open && !savingId) {
            setUndoTarget(null)
          }
        }}
        onConfirm={() => {
          if (undoTarget) {
            return saveReview(undoTarget, false)
          }
        }}
      />
    </section>
  )
}

function ReviewCell({
  pullRequest,
  reviewed,
  canReview,
  saving,
  disabled,
  expanded,
  onToggleHistory,
  onMarkReviewed,
  onUndo,
}: {
  pullRequest: MentorReviewedPullRequest
  reviewed: boolean
  canReview: boolean
  saving: boolean
  disabled: boolean
  expanded: boolean
  onToggleHistory: () => void
  onMarkReviewed: () => void
  onUndo: () => void
}) {
  const latestReviewedAt = pullRequest.mentorReview?.reviewed_at
  return (
    <div className="space-y-2">
      {canReview ? (
        reviewed ? (
          <Button
            type="button"
            size="sm"
            className="bg-emerald-600 text-white hover:bg-emerald-600/90"
            disabled={disabled}
            aria-label="Reviewed. Click to mark pending"
            onClick={onUndo}
          >
            {saving ? "Saving..." : "Reviewed"}
          </Button>
        ) : (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="bg-muted text-muted-foreground hover:bg-muted/80"
            disabled={disabled}
            onClick={onMarkReviewed}
          >
            {saving ? "Saving..." : "Mark as Reviewed"}
          </Button>
        )
      ) : (
        <span className={reviewed ? "font-medium text-emerald-700" : "text-muted-foreground"}>
          {reviewStatusLabel(reviewed)}
        </span>
      )}
      <p className="text-xs text-muted-foreground">
        {reviewed && latestReviewedAt
          ? `Reviewed ${formatUtcDateTime(latestReviewedAt)}`
          : "Not marked reviewed"}
      </p>
      {pullRequest.reviewEvents.length > 0 ? (
        <div>
          <button
            type="button"
            className="text-xs underline-offset-4 hover:underline"
            onClick={onToggleHistory}
          >
            {expanded ? "Hide history" : "Review history"}
          </button>
          {expanded ? <ReviewHistory events={pullRequest.reviewEvents} /> : null}
        </div>
      ) : null}
    </div>
  )
}

function ReviewHistory({ events }: { events: MentorPrReviewEvent[] }) {
  return (
    <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
      {events.map((event) => (
        <li key={event.id}>
          {reviewActionLabel(event.action)} · {formatUtcDateTime(event.performed_at)}
        </li>
      ))}
    </ul>
  )
}
