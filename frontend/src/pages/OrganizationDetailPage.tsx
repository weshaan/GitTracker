import { useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"

import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { PaginationBar } from "@/components/layout/PaginationBar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useAuth } from "@/hooks/auth-context"
import { useAsync } from "@/hooks/useAsync"
import { formatUtcDate } from "@/lib/dates"
import { pageCount, paginate } from "@/lib/pagination"
import { listAllCommits, listAllIssues, listAllPullRequests } from "@/services/contributions"
import { listMentors, mentorStudentDisplayName } from "@/services/mentors"
import {
  assignOrganizationToMentor,
  getOrganizationDirectoryRow,
  listMentorOrganizationAssignments,
  listRepositoryOrganizationMap,
  listStudentOrganizationActivity,
  listStudentsByIds,
  unassignOrganizationFromMentor,
} from "@/services/organizations"
import { lifetimeRange } from "@/lib/mentor-workspace"

const PAGE_SIZE = 20

export function OrganizationDetailPage({
  mentorView = false,
}: {
  mentorView?: boolean
}) {
  const { organizationId } = useParams()
  const { mentor } = useAuth()
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [prPage, setPrPage] = useState(1)
  const [actionError, setActionError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const listPath = mentorView ? "/mentor/organizations" : "/organizations"
  const studentBase = mentorView ? "/mentor/activity" : "/students"

  const state = useAsync(async () => {
    if (!organizationId) {
      throw new Error("Organization not found.")
    }
    const [directory, activity, repositoryMap, assignments, mentors] = await Promise.all([
      getOrganizationDirectoryRow(organizationId),
      listStudentOrganizationActivity(undefined, organizationId),
      listRepositoryOrganizationMap(),
      listMentorOrganizationAssignments({ activeOnly: true }),
      mentorView ? Promise.resolve([]) : listMentors(),
    ])
    if (!directory) {
      throw new Error("Organization not found.")
    }
    const orgActivity = activity
    const students = await listStudentsByIds(orgActivity.map((row) => row.student_id))
    const repoIds = repositoryMap
      .filter((row) => row.organization_id === organizationId)
      .map((row) => row.repository_id)
    const range = lifetimeRange()
    const [pullRequests, issues, commits] = await Promise.all([
      repoIds.length === 0 ? Promise.resolve([]) : listAllPullRequests({ repositoryIds: repoIds, range }),
      repoIds.length === 0 ? Promise.resolve([]) : listAllIssues({ studentIds: students.map((student) => student.id), range }),
      repoIds.length === 0 ? Promise.resolve([]) : listAllCommits({ studentIds: students.map((student) => student.id), range }),
    ])
    return {
      directory,
      orgActivity,
      students,
      repositoryMap: repositoryMap.filter((row) => row.organization_id === organizationId),
      assignment: assignments.find((row) => row.organization_id === organizationId) ?? null,
      mentors,
      pullRequests: pullRequests.filter((row) => repoIds.includes(row.repository_id)),
      issues: issues.filter((row) => repoIds.includes(row.repository_id)),
      commits: commits.filter((row) => repoIds.includes(row.repository_id)),
    }
  }, `${organizationId ?? "missing"}:${mentorView ? "mentor" : "admin"}`)

  const studentsById = useMemo(
    () => new Map((state.data?.students ?? []).map((student) => [student.id, student])),
    [state.data?.students],
  )
  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (state.data?.orgActivity ?? [])
      .map((row) => ({ row, student: studentsById.get(row.student_id) }))
      .filter((item) => {
        if (!item.student) {
          return false
        }
        if (!query) {
          return true
        }
        return (
          mentorStudentDisplayName(item.student).toLowerCase().includes(query) ||
          item.student.github_username.toLowerCase().includes(query)
        )
      })
      .sort((left, right) => right.row.open_pull_requests - left.row.open_pull_requests)
  }, [search, state.data?.orgActivity, studentsById])

  const safePage = Math.min(page, pageCount(filteredStudents.length, PAGE_SIZE))
  const pagedStudents = paginate(filteredStudents, safePage, PAGE_SIZE)
  const recentPullRequests = [...(state.data?.pullRequests ?? [])].sort((left, right) =>
    (right.updated_at_github || right.created_at_github).localeCompare(left.updated_at_github || left.created_at_github),
  )
  const safePrPage = Math.min(prPage, pageCount(recentPullRequests.length, PAGE_SIZE))
  const pagedPullRequests = paginate(recentPullRequests, safePrPage, PAGE_SIZE)
  const canMentor =
    mentorView &&
    Boolean(mentor?.id) &&
    state.data?.assignment?.mentor_id === mentor?.id

  async function handleAssign(mentorId: string) {
    if (!organizationId) {
      return
    }
    setSaving(true)
    setActionError(null)
    try {
      await assignOrganizationToMentor(organizationId, mentorId)
      state.reload()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to assign the organization.")
    } finally {
      setSaving(false)
    }
  }

  async function handleUnassign() {
    if (!organizationId) {
      return
    }
    setSaving(true)
    setActionError(null)
    try {
      await unassignOrganizationFromMentor(organizationId)
      state.reload()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to remove the organization assignment.")
    } finally {
      setSaving(false)
    }
  }

  if (state.status === "loading") {
    return <LoadingBlock rows={8} />
  }
  if (state.status === "error" || !state.data) {
    return <ErrorState message={state.error ?? "Unable to load the organization."} onRetry={state.reload} />
  }

  const { directory, repositoryMap, pullRequests, issues, commits } = state.data

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader
          title={directory.name}
          description="Contribution activity, students, and mentoring assignment for this organization."
        />
        <Button variant="outline" asChild>
          <Link to={listPath}>Back to organizations</Link>
        </Button>
      </div>
      {actionError ? <ErrorState message={actionError} /> : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Students", directory.student_count],
          ["Open PRs", directory.open_pull_requests],
          ["Merged PRs", directory.merged_pull_requests],
          ["Closed PRs", directory.closed_pull_requests],
          ["Last activity", formatUtcDate(directory.last_activity_at)],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardHeader>
              <CardTitle className="text-sm text-muted-foreground">{label}</CardTitle>
            </CardHeader>
            <CardContent className="text-xl font-medium">{value}</CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Assigned mentor</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p>{directory.mentor_name ?? (directory.mentor_id ? "Assigned" : "Unassigned")}</p>
          {mentorView ? (
            <p className="text-sm text-muted-foreground">
              {canMentor
                ? "You can mentor students in this organization."
                : "This organization is read-only unless it is assigned to you."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <select
                className="h-8 rounded-md border bg-background px-2 text-sm"
                disabled={saving}
                value={directory.mentor_id ?? ""}
                onChange={(event) => {
                  if (event.target.value) {
                    void handleAssign(event.target.value)
                  }
                }}
              >
                <option value="">Assign mentor</option>
                {state.data.mentors
                  .filter((item) => item.is_active)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.full_name}
                    </option>
                  ))}
              </select>
              {directory.mentor_id ? (
                <Button variant="outline" size="sm" disabled={saving} onClick={() => void handleUnassign()}>
                  Remove assignment
                </Button>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h3 className="text-lg font-medium">Contributing students</h3>
        <Input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(1)
          }}
          placeholder="Search students"
          aria-label="Search students"
        />
        {filteredStudents.length === 0 ? (
          <EmptyState title="No contributing students" description="No enrolled student currently has mapped activity in this organization." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Open PRs</TableHead>
                <TableHead>Merged PRs</TableHead>
                <TableHead>Closed PRs</TableHead>
                <TableHead>Last activity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedStudents.map(({ row, student }) =>
                student ? (
                  <TableRow key={student.id}>
                    <TableCell>
                      <Link
                        className="underline-offset-4 hover:underline"
                        to={
                          canMentor
                            ? `/mentor/organizations/${directory.organization_id}/students/${student.id}`
                            : `${studentBase}/${student.id}`
                        }
                      >
                        {mentorStudentDisplayName(student)}
                      </Link>
                    </TableCell>
                    <TableCell>{row.open_pull_requests}</TableCell>
                    <TableCell>{row.merged_pull_requests}</TableCell>
                    <TableCell>{row.closed_pull_requests}</TableCell>
                    <TableCell>{formatUtcDate(row.last_activity_at)}</TableCell>
                  </TableRow>
                ) : null,
              )}
            </TableBody>
          </Table>
        )}
        {filteredStudents.length > PAGE_SIZE ? (
          <PaginationBar page={safePage} pageSize={PAGE_SIZE} total={filteredStudents.length} onPageChange={setPage} />
        ) : null}
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-medium">Repository activity</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Repository</TableHead>
              <TableHead>Pull requests</TableHead>
              <TableHead>Issues</TableHead>
              <TableHead>Commits</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {repositoryMap.map((repository) => (
              <TableRow key={repository.repository_id}>
                <TableCell>{repository.full_name}</TableCell>
                <TableCell>
                  {pullRequests.filter((row) => row.repository_id === repository.repository_id).length}
                </TableCell>
                <TableCell>
                  {issues.filter((row) => row.repository_id === repository.repository_id).length}
                </TableCell>
                <TableCell>
                  {commits.filter((row) => row.repository_id === repository.repository_id).length}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-medium">Recent pull requests</h3>
        {recentPullRequests.length === 0 ? (
          <EmptyState title="No pull requests" description="No stored pull requests are mapped to this organization." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pull request</TableHead>
                <TableHead>Student</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedPullRequests.map((pullRequest) => {
                const student = pullRequest.student_id ? studentsById.get(pullRequest.student_id) : undefined
                return (
                  <TableRow key={pullRequest.id}>
                    <TableCell>
                      #{pullRequest.number} {pullRequest.title}
                    </TableCell>
                    <TableCell>{student ? mentorStudentDisplayName(student) : "—"}</TableCell>
                    <TableCell>{pullRequest.is_merged ? "merged" : pullRequest.state}</TableCell>
                    <TableCell>{formatUtcDate(pullRequest.updated_at_github)}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
        {recentPullRequests.length > PAGE_SIZE ? (
          <PaginationBar page={safePrPage} pageSize={PAGE_SIZE} total={recentPullRequests.length} onPageChange={setPrPage} />
        ) : null}
      </section>
    </div>
  )
}
