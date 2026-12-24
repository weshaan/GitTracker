import { useState } from "react"
import { Link } from "react-router-dom"

import { MetricCards } from "@/components/dashboard/MetricCards"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { PaginationBar } from "@/components/layout/PaginationBar"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
import { countCohortPullRequestStates } from "@/services/contributions"
import { loadMentorOrganizationDashboard } from "@/services/mentor-organization-workspace"
import { mentorStudentDisplayName } from "@/services/mentors"
import { listStudents } from "@/services/students"

const PENDING_PAGE_SIZE = 10
const LIST_PAGE_SIZE = 8

function clampPage(page: number, total: number, pageSize: number): number {
  return Math.min(page, pageCount(total, pageSize))
}

export function MentorOverviewPage() {
  const { mentor } = useAuth()
  const [pendingPage, setPendingPage] = useState(1)
  const [checkInPage, setCheckInPage] = useState(1)
  const [approachingPage, setApproachingPage] = useState(1)
  const [overduePage, setOverduePage] = useState(1)
  const dashboardState = useAsync(async () => {
    if (!mentor?.id) {
      return {
        students: [],
        assignedStudentCount: 0,
        assignedOrganizationCount: 0,
        mergedPullRequestCount: 0,
        organizationGroups: [],
        openPullRequestCount: 0,
        organizationCount: 0,
        recentlyUpdatedStudents: [],
        reviewSummary: {
          openPullRequests: 0,
          reviewedPullRequests: 0,
          pendingPullRequests: 0,
          completionPercent: null,
        },
        pendingReviews: [],
        recentlyUpdatedRecords: [],
        approachingGoals: [],
        overdueGoals: [],
        studentsNeedingCheckIn: [],
      }
    }
    return loadMentorOrganizationDashboard(mentor.id)
  }, mentor?.id ?? "mentor-overview")
  const cohortState = useAsync(async () => {
    const students = await listStudents()
    const pullRequests = await countCohortPullRequestStates(students.map((student) => student.id))
    return {
      studentCount: students.length,
      openPullRequests: pullRequests.open,
      mergedPullRequests: pullRequests.merged,
    }
  }, "mentor-overview-cohort")

  const dashboard = dashboardState.status === "success" ? dashboardState.data : null
  const cohortSummary =
    cohortState.status === "success" && cohortState.data ? cohortState.data : null
  const pendingSafePage = clampPage(pendingPage, dashboard?.pendingReviews.length ?? 0, PENDING_PAGE_SIZE)
  const checkInSafePage = clampPage(checkInPage, dashboard?.studentsNeedingCheckIn.length ?? 0, LIST_PAGE_SIZE)
  const approachingSafePage = clampPage(approachingPage, dashboard?.approachingGoals.length ?? 0, LIST_PAGE_SIZE)
  const overdueSafePage = clampPage(overduePage, dashboard?.overdueGoals.length ?? 0, LIST_PAGE_SIZE)
  const pendingReviews = paginate(dashboard?.pendingReviews ?? [], pendingSafePage, PENDING_PAGE_SIZE)
  const studentsNeedingCheckIn = paginate(
    dashboard?.studentsNeedingCheckIn ?? [],
    checkInSafePage,
    LIST_PAGE_SIZE,
  )
  const approachingGoals = paginate(dashboard?.approachingGoals ?? [], approachingSafePage, LIST_PAGE_SIZE)
  const overdueGoals = paginate(dashboard?.overdueGoals ?? [], overdueSafePage, LIST_PAGE_SIZE)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Cohort totals, assigned-organization reviews, goals, and recent mentoring notes."
      />

      {cohortState.status === "loading" ? <LoadingBlock rows={2} /> : null}
      {cohortState.status === "error" ? (
        <ErrorState
          message={cohortState.error ?? "Unable to load cohort pull request totals."}
          onRetry={cohortState.reload}
        />
      ) : null}
      {cohortSummary ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Cohort students</TableHead>
              <TableHead>Open PRs</TableHead>
              <TableHead>Merged PRs</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>{cohortSummary.studentCount}</TableCell>
              <TableCell>{cohortSummary.openPullRequests}</TableCell>
              <TableCell>{cohortSummary.mergedPullRequests}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      ) : null}

      {dashboardState.status === "loading" ? <LoadingBlock rows={6} /> : null}
      {dashboardState.status === "error" ? (
        <ErrorState
          message={dashboardState.error ?? "Unable to load the mentor overview."}
          onRetry={dashboardState.reload}
        />
      ) : null}

      {dashboard ? (
        <>
          <MetricCards
            items={[
              { label: "Assigned organizations", value: String(dashboard.assignedOrganizationCount) },
              { label: "Students", value: String(dashboard.assignedStudentCount) },
              { label: "Open pull requests", value: String(dashboard.reviewSummary.openPullRequests) },
              { label: "Merged PRs", value: String(dashboard.mergedPullRequestCount) },
              { label: "Reviewed PRs", value: String(dashboard.reviewSummary.reviewedPullRequests) },
              { label: "Awaiting review", value: String(dashboard.reviewSummary.pendingPullRequests) },
              {
                label: "Review completion",
                value:
                  dashboard.reviewSummary.completionPercent === null
                    ? "—"
                    : `${dashboard.reviewSummary.completionPercent}%`,
                hint: "Share of open pull requests marked reviewed",
              },
              { label: "Organizations", value: String(dashboard.organizationCount) },
            ]}
          />

          <Card>
            <CardHeader>
              <CardTitle>Pending PR Reviews</CardTitle>
              <CardDescription>
                Open pull requests from assigned organizations that you have not marked reviewed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {dashboard.pendingReviews.length === 0 ? (
                <p className="text-sm text-muted-foreground">No open pull requests are awaiting review.</p>
              ) : (
                <>
                  {pendingReviews.map((item) => (
                    <Link
                      key={item.pullRequestId}
                      to={`/mentor/organizations/${item.organizationId ?? ""}/students/${item.studentId}#pull-requests`}
                      className="block rounded-lg border p-3 transition-colors hover:bg-muted/40"
                    >
                      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <p className="font-medium">{item.studentName}</p>
                          <p className="truncate text-sm">
                            #{item.number} {item.title}
                          </p>
                          <p className="text-sm text-muted-foreground">{item.repository}</p>
                        </div>
                        <p className="text-sm text-muted-foreground">{item.openFor}</p>
                      </div>
                    </Link>
                  ))}
                  {dashboard.pendingReviews.length > PENDING_PAGE_SIZE ? (
                    <PaginationBar
                      page={pendingSafePage}
                      pageSize={PENDING_PAGE_SIZE}
                      total={dashboard.pendingReviews.length}
                      onPageChange={setPendingPage}
                    />
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-3 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Recently updated student records</CardTitle>
                <CardDescription>Latest note or goal changes for assigned students.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {dashboard.recentlyUpdatedRecords.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No mentoring records have been updated yet.</p>
                ) : (
                  dashboard.recentlyUpdatedRecords.map((item) => (
                    <div key={item.studentId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <Link
                        to="/mentor/students"
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {item.studentName}
                      </Link>
                      <span className="text-muted-foreground">{formatUtcDate(item.updatedAt)}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Students to check in with</CardTitle>
                <CardDescription>
                  Assigned students whose latest mentoring note is older than 7 days, or who have no notes yet.
                  This is a reminder to check in, not a performance judgment.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {dashboard.studentsNeedingCheckIn.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Every assigned student has a mentoring note from the last 7 days.</p>
                ) : (
                  <>
                    {studentsNeedingCheckIn.map((item) => (
                      <div key={item.studentId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <Link
                          to="/mentor/students"
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {item.studentName}
                        </Link>
                        <span className="text-muted-foreground">
                          {item.lastNoteAt ? `Last note ${formatUtcDate(item.lastNoteAt)}` : "No notes yet"}
                        </span>
                      </div>
                    ))}
                    {dashboard.studentsNeedingCheckIn.length > LIST_PAGE_SIZE ? (
                      <PaginationBar
                        page={checkInSafePage}
                        pageSize={LIST_PAGE_SIZE}
                        total={dashboard.studentsNeedingCheckIn.length}
                        onPageChange={setCheckInPage}
                      />
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Goals approaching deadlines</CardTitle>
                <CardDescription>Open goals due within the next 7 days.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {dashboard.approachingGoals.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No open goals are due in the next 7 days.</p>
                ) : (
                  <>
                    {approachingGoals.map((item) => (
                      <Link
                        key={item.goalId}
                        to={
                          item.organizationId
                            ? `/mentor/organizations/${item.organizationId}/students/${item.studentId}#goals`
                            : "/mentor/students"
                        }
                        className="block rounded-lg border p-3 text-sm transition-colors hover:bg-muted/40"
                      >
                        <p className="font-medium">{item.title}</p>
                        <p className="text-muted-foreground">
                          {item.studentName} · Due {item.dueDate}
                        </p>
                      </Link>
                    ))}
                    {dashboard.approachingGoals.length > LIST_PAGE_SIZE ? (
                      <PaginationBar
                        page={approachingSafePage}
                        pageSize={LIST_PAGE_SIZE}
                        total={dashboard.approachingGoals.length}
                        onPageChange={setApproachingPage}
                      />
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Overdue goals</CardTitle>
                <CardDescription>Open goals whose due date has passed.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {dashboard.overdueGoals.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No open goals are overdue.</p>
                ) : (
                  <>
                    {overdueGoals.map((item) => (
                      <Link
                        key={item.goalId}
                        to={
                          item.organizationId
                            ? `/mentor/organizations/${item.organizationId}/students/${item.studentId}#goals`
                            : "/mentor/students"
                        }
                        className="block rounded-lg border p-3 text-sm transition-colors hover:bg-muted/40"
                      >
                        <p className="font-medium">{item.title}</p>
                        <p className="text-muted-foreground">
                          {item.studentName} · Due {item.dueDate}
                        </p>
                      </Link>
                    ))}
                    {dashboard.overdueGoals.length > LIST_PAGE_SIZE ? (
                      <PaginationBar
                        page={overdueSafePage}
                        pageSize={LIST_PAGE_SIZE}
                        total={dashboard.overdueGoals.length}
                        onPageChange={setOverduePage}
                      />
                    ) : null}
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          {dashboard.recentlyUpdatedStudents.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Recently updated students</CardTitle>
                <CardDescription>Ordered by the latest stored GitHub activity.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {dashboard.recentlyUpdatedStudents.map((student) => (
                  <div key={student.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <Link to="/mentor/students" className="font-medium underline-offset-4 hover:underline">
                      {mentorStudentDisplayName(student)}
                    </Link>
                    <span className="text-muted-foreground">
                      {formatUtcDate(student.stats.lastActivityAt)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {dashboard.assignedOrganizationCount === 0 ? (
            <EmptyState
              title="No organizations assigned"
              description="You don't have any organizations assigned yet. Contact an administrator for organization allocation."
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Open{" "}
              <Link to="/mentor/students" className="underline-offset-4 hover:underline">
                My Students
              </Link>{" "}
              to browse students grouped by assigned organization.
            </p>
          )}
        </>
      ) : null}
    </div>
  )
}
