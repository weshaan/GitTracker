import { useMemo, useState } from "react"
import { Link } from "react-router-dom"

import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { PaginationBar } from "@/components/layout/PaginationBar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAsync } from "@/hooks/useAsync"
import { formatUtcDate } from "@/lib/dates"
import { pageCount, paginate } from "@/lib/pagination"
import { listMentors } from "@/services/mentors"
import {
  assignOrganizationToMentor,
  listOrganizationDirectory,
  listUnmappedRepositoryActivity,
} from "@/services/organizations"

const PAGE_SIZE = 20

export function OrganizationsPage({
  mentorView = false,
}: {
  mentorView?: boolean
}) {
  const [search, setSearch] = useState("")
  const [assignmentFilter, setAssignmentFilter] = useState<"all" | "assigned" | "unassigned">("all")
  const [page, setPage] = useState(1)
  const [unmappedPage, setUnmappedPage] = useState(1)
  const [assigningId, setAssigningId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const detailBase = mentorView ? "/mentor/organizations" : "/organizations"

  const state = useAsync(async () => {
    const [directory, unmapped, mentors] = await Promise.all([
      listOrganizationDirectory(),
      mentorView ? Promise.resolve([]) : listUnmappedRepositoryActivity(),
      mentorView ? Promise.resolve([]) : listMentors(),
    ])
    return { directory, unmapped, mentors }
  }, mentorView ? "mentor-organizations" : "admin-organizations")

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (state.data?.directory ?? []).filter((row) => {
      if (query && !row.name.toLowerCase().includes(query) && !(row.mentor_name ?? "").toLowerCase().includes(query)) {
        return false
      }
      if (assignmentFilter === "assigned" && !row.mentor_id) {
        return false
      }
      if (assignmentFilter === "unassigned" && row.mentor_id) {
        return false
      }
      return true
    }).sort((left, right) => right.student_count - left.student_count || left.name.localeCompare(right.name))
  }, [assignmentFilter, search, state.data?.directory])

  const safePage = Math.min(page, pageCount(filtered.length, PAGE_SIZE))
  const paged = paginate(filtered, safePage, PAGE_SIZE)
  const unmapped = state.data?.unmapped ?? []
  const safeUnmappedPage = Math.min(unmappedPage, pageCount(unmapped.length, PAGE_SIZE))
  const pagedUnmapped = paginate(unmapped, safeUnmappedPage, PAGE_SIZE)

  async function handleAssign(organizationId: string, mentorId: string) {
    setAssigningId(organizationId)
    setActionError(null)
    try {
      await assignOrganizationToMentor(organizationId, mentorId)
      state.reload()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to assign the organization.")
    } finally {
      setAssigningId(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Organizations"
        description="GSoC organizations with recorded contribution activity from enrolled students."
      />

      {state.status === "loading" ? <LoadingBlock rows={6} /> : null}
      {state.status === "error" ? (
        <ErrorState message={state.error ?? "Unable to load organizations."} onRetry={state.reload} />
      ) : null}
      {actionError ? <ErrorState message={actionError} /> : null}

      {state.status === "success" ? (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              placeholder="Search organizations"
              aria-label="Search organizations"
            />
            <div className="flex gap-2">
              {(["all", "assigned", "unassigned"] as const).map((value) => (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant={assignmentFilter === value ? "default" : "outline"}
                  onClick={() => {
                    setAssignmentFilter(value)
                    setPage(1)
                  }}
                >
                  {value === "all" ? "All" : value === "assigned" ? "Assigned" : "Unassigned"}
                </Button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="No organizations found"
              description="Organizations appear here after enrolled students have mapped contribution activity."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Organization</TableHead>
                  <TableHead>Students</TableHead>
                  <TableHead>Open PRs</TableHead>
                  <TableHead>Merged PRs</TableHead>
                  <TableHead>Closed PRs</TableHead>
                  <TableHead>Assigned mentor</TableHead>
                  <TableHead>Last activity</TableHead>
                  {mentorView ? null : <TableHead>Assign</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.map((row) => (
                  <TableRow key={row.organization_id}>
                    <TableCell>
                      <Link className="font-medium underline-offset-4 hover:underline" to={`${detailBase}/${row.organization_id}`}>
                        {row.name}
                      </Link>
                    </TableCell>
                    <TableCell>{row.student_count}</TableCell>
                    <TableCell>{row.open_pull_requests}</TableCell>
                    <TableCell>{row.merged_pull_requests}</TableCell>
                    <TableCell>{row.closed_pull_requests}</TableCell>
                    <TableCell>{row.mentor_name ?? (row.mentor_id ? "Assigned" : "Unassigned")}</TableCell>
                    <TableCell>{formatUtcDate(row.last_activity_at)}</TableCell>
                    {mentorView ? null : (
                      <TableCell>
                        <select
                          className="h-8 rounded-md border bg-background px-2 text-sm"
                          disabled={assigningId === row.organization_id}
                          value={row.mentor_id ?? ""}
                          onChange={(event) => {
                            if (event.target.value) {
                              void handleAssign(row.organization_id, event.target.value)
                            }
                          }}
                        >
                          <option value="">Assign mentor</option>
                          {(state.data?.mentors ?? [])
                            .filter((mentor) => mentor.is_active)
                            .map((mentor) => (
                              <option key={mentor.id} value={mentor.id}>
                                {mentor.full_name}
                              </option>
                            ))}
                        </select>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {filtered.length > PAGE_SIZE ? (
            <PaginationBar page={safePage} pageSize={PAGE_SIZE} total={filtered.length} onPageChange={setPage} />
          ) : null}

          {mentorView ? null : (
            <section className="space-y-3">
              <div>
                <h3 className="text-lg font-medium">Unmapped contribution activity</h3>
                <p className="text-sm text-muted-foreground">
                  These repositories cannot be uniquely mapped to a GSoC organization. They are not assigned to any organization.
                </p>
              </div>
              {unmapped.length === 0 ? (
                <EmptyState title="No unmapped activity" description="Every stored contribution repository mapped to one organization." />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Repository</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Students</TableHead>
                      <TableHead>Open PRs</TableHead>
                      <TableHead>Merged PRs</TableHead>
                      <TableHead>Last activity</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pagedUnmapped.map((row) => (
                      <TableRow key={row.repository_id}>
                        <TableCell>{row.full_name}</TableCell>
                        <TableCell>{row.mapping_status}</TableCell>
                        <TableCell>{row.student_count}</TableCell>
                        <TableCell>{row.open_pull_requests}</TableCell>
                        <TableCell>{row.merged_pull_requests}</TableCell>
                        <TableCell>{formatUtcDate(row.last_activity_at)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              {unmapped.length > PAGE_SIZE ? (
                <PaginationBar
                  page={safeUnmappedPage}
                  pageSize={PAGE_SIZE}
                  total={unmapped.length}
                  onPageChange={setUnmappedPage}
                />
              ) : null}
            </section>
          )}
        </>
      ) : null}
    </div>
  )
}
