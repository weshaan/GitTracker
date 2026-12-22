import { useMemo, useState } from "react"

import { EmptyState } from "@/components/layout/EmptyState"
import { GithubLink } from "@/components/layout/GithubLink"
import { PaginationBar } from "@/components/layout/PaginationBar"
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
  type PullRequestFilter,
} from "@/lib/mentor-workspace"
import { classifyPullRequest } from "@/lib/metrics"
import { paginate } from "@/lib/pagination"
import type { PullRequest } from "@/types/database"

const PAGE_SIZE = 10

const FILTERS: Array<{ value: PullRequestFilter; label: string }> = [
  { value: "all", label: "All PRs" },
  { value: "open", label: "Open" },
  { value: "merged", label: "Merged" },
  { value: "closed", label: "Closed" },
]

export function MentorPullRequestList({ pullRequests }: { pullRequests: PullRequest[] }) {
  const [filter, setFilter] = useState<PullRequestFilter>("all")
  const [page, setPage] = useState(1)
  const filtered = useMemo(() => filterPullRequests(pullRequests, filter), [filter, pullRequests])
  const paged = paginate(filtered, page, PAGE_SIZE)

  return (
    <section id="pull-requests" className="space-y-4">
      <div>
        <h3 className="text-lg font-semibold">Pull requests</h3>
        <p className="text-sm text-muted-foreground">
          Stored pull requests for this student, with the most recently updated first.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={filter === option.value ? "default" : "outline"}
            onClick={() => {
              setFilter(option.value)
              setPage(1)
            }}
          >
            {option.label}
          </Button>
        ))}
      </div>
      {filtered.length === 0 ? (
        <EmptyState
          title="No pull requests"
          description={
            pullRequests.length === 0
              ? "This student has no stored pull requests."
              : "No pull requests match the current filter."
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
                <TableHead>Merged</TableHead>
                <TableHead>GitHub</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.map((row) => (
                <TableRow key={row.id}>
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
                  <TableCell>{row.is_merged ? "Yes" : "No"}</TableCell>
                  <TableCell>
                    <GithubLink href={row.html_url}>Open</GithubLink>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <PaginationBar page={page} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />
        </>
      )}
    </section>
  )
}
