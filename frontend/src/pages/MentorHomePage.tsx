import { useMemo, useState } from "react"
import { Link } from "react-router-dom"

import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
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
import { loadMentorOrganizationDashboard } from "@/services/mentor-organization-workspace"
import { mentorStudentDisplayName } from "@/services/mentors"

export function MentorHomePage() {
  const { mentor } = useAuth()
  const [search, setSearch] = useState("")
  const state = useAsync(async () => {
    if (!mentor?.id) {
      return null
    }
    return loadMentorOrganizationDashboard(mentor.id)
  }, mentor?.id ?? "mentor-home")

  const groups = useMemo(() => {
    const query = search.trim().toLowerCase()
    return (state.data?.organizationGroups ?? []).map((group) => ({
      ...group,
      students: group.students.filter((student) => {
        if (!query) {
          return true
        }
        return (
          mentorStudentDisplayName(student).toLowerCase().includes(query) ||
          student.github_username.toLowerCase().includes(query) ||
          group.organizationName.toLowerCase().includes(query)
        )
      }),
    }))
  }, [search, state.data?.organizationGroups])

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Students"
        description="Students appear here when they have contribution activity in an organization assigned to you."
      />

      {state.status === "loading" ? <LoadingBlock rows={6} /> : null}
      {state.status === "error" ? (
        <ErrorState message={state.error ?? "Unable to load assigned organizations."} onRetry={state.reload} />
      ) : null}

      {state.status === "success" && (state.data?.assignedOrganizationCount ?? 0) === 0 ? (
        <EmptyState
          title="No organizations assigned"
          description="You don't have any organizations assigned yet. Contact an administrator for organization allocation."
        />
      ) : null}

      {state.status === "success" && (state.data?.assignedOrganizationCount ?? 0) > 0 ? (
        <div className="space-y-6">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search students or organizations"
            aria-label="Search students or organizations"
          />
          {groups.map((group) => (
            <section key={group.organizationId} className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-medium">{group.organizationName}</h3>
                <Link
                  className="text-sm underline-offset-4 hover:underline"
                  to={`/mentor/organizations/${group.organizationId}`}
                >
                  Open organization
                </Link>
              </div>
              {group.students.length === 0 ? (
                <EmptyState
                  title="No current activity"
                  description="No enrolled student currently has mapped contribution activity in this organization."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Student</TableHead>
                      <TableHead>Open PRs</TableHead>
                      <TableHead>Reviewed</TableHead>
                      <TableHead>Merged PRs</TableHead>
                      <TableHead>Last activity</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {group.students.map((student) => (
                      <TableRow key={`${group.organizationId}:${student.id}`}>
                        <TableCell>
                          <Link
                            className="font-medium underline-offset-4 hover:underline"
                            to={`/mentor/organizations/${group.organizationId}/students/${student.id}`}
                          >
                            {mentorStudentDisplayName(student)}
                          </Link>
                        </TableCell>
                        <TableCell>{student.openPullRequests}</TableCell>
                        <TableCell>{student.reviewedPullRequests}</TableCell>
                        <TableCell>{student.mergedPullRequests}</TableCell>
                        <TableCell>{formatUtcDate(student.lastActivityAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </section>
          ))}
        </div>
      ) : null}
    </div>
  )
}
