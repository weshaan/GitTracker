import { Link } from "react-router-dom"

import { MetricCards } from "@/components/dashboard/MetricCards"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { MentorStudentAvatar } from "@/components/mentors/MentorStudentAvatar"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { useAuth } from "@/hooks/auth-context"
import { useAsync } from "@/hooks/useAsync"
import { formatUtcDate } from "@/lib/dates"
import { loadMentorDashboard } from "@/services/mentor-workspace"
import { mentorStudentDisplayName } from "@/services/mentors"

export function MentorHomePage() {
  const { mentor } = useAuth()
  const mentorName = mentor?.full_name?.trim() || "Mentor"
  const state = useAsync(async () => {
    if (!mentor?.id) {
      return {
        students: [],
        assignedStudentCount: 0,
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
    return loadMentorDashboard(mentor.id)
  }, mentor?.id ?? "mentor-home")

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${mentorName}`}
        description="Assigned students and their stored GitHub contribution totals."
      />

      {state.status === "loading" ? <LoadingBlock rows={6} /> : null}
      {state.status === "error" ? (
        <ErrorState message={state.error ?? "Unable to load the mentor dashboard."} onRetry={state.reload} />
      ) : null}

      {state.status === "success" && state.data ? (
        <>
          <MetricCards
            items={[
              { label: "Assigned students", value: String(state.data.assignedStudentCount) },
              { label: "Open pull requests", value: String(state.data.reviewSummary.openPullRequests) },
              { label: "Reviewed PRs", value: String(state.data.reviewSummary.reviewedPullRequests) },
              { label: "Awaiting review", value: String(state.data.reviewSummary.pendingPullRequests) },
              {
                label: "Review completion",
                value:
                  state.data.reviewSummary.completionPercent === null
                    ? "—"
                    : `${state.data.reviewSummary.completionPercent}%`,
                hint: "Share of open pull requests marked reviewed",
              },
              { label: "Organizations", value: String(state.data.organizationCount) },
            ]}
          />

          <Card>
            <CardHeader>
              <CardTitle>Pending PR Reviews</CardTitle>
              <CardDescription>
                Open pull requests from assigned students that you have not marked reviewed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {state.data.pendingReviews.length === 0 ? (
                <p className="text-sm text-muted-foreground">No open pull requests are awaiting review.</p>
              ) : (
                state.data.pendingReviews.map((item) => (
                  <Link
                    key={item.pullRequestId}
                    to={`/mentor/students/${item.studentId}#pull-requests`}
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
                ))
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
                {state.data.recentlyUpdatedRecords.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No mentoring records have been updated yet.</p>
                ) : (
                  state.data.recentlyUpdatedRecords.map((item) => (
                    <div key={item.studentId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <Link
                        to={`/mentor/students/${item.studentId}#mentoring-history`}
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
                {state.data.studentsNeedingCheckIn.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Every assigned student has a mentoring note from the last 7 days.</p>
                ) : (
                  state.data.studentsNeedingCheckIn.map((item) => (
                    <div key={item.studentId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <Link
                        to={`/mentor/students/${item.studentId}#mentoring-history`}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {item.studentName}
                      </Link>
                      <span className="text-muted-foreground">
                        {item.lastNoteAt ? `Last note ${formatUtcDate(item.lastNoteAt)}` : "No notes yet"}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Goals approaching deadlines</CardTitle>
                <CardDescription>Open goals due within the next 7 days.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {state.data.approachingGoals.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No open goals are due in the next 7 days.</p>
                ) : (
                  state.data.approachingGoals.map((item) => (
                    <Link
                      key={item.goalId}
                      to={`/mentor/students/${item.studentId}#goals`}
                      className="block rounded-lg border p-3 text-sm transition-colors hover:bg-muted/40"
                    >
                      <p className="font-medium">{item.title}</p>
                      <p className="text-muted-foreground">
                        {item.studentName} · Due {item.dueDate}
                      </p>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Overdue goals</CardTitle>
                <CardDescription>Open goals whose due date has passed.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {state.data.overdueGoals.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No open goals are overdue.</p>
                ) : (
                  state.data.overdueGoals.map((item) => (
                    <Link
                      key={item.goalId}
                      to={`/mentor/students/${item.studentId}#goals`}
                      className="block rounded-lg border p-3 text-sm transition-colors hover:bg-muted/40"
                    >
                      <p className="font-medium">{item.title}</p>
                      <p className="text-muted-foreground">
                        {item.studentName} · Due {item.dueDate}
                      </p>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {state.data.recentlyUpdatedStudents.length > 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Recently updated students</CardTitle>
                <CardDescription>Ordered by the latest stored GitHub activity.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {state.data.recentlyUpdatedStudents.map((student) => (
                  <div key={student.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <Link to={`/mentor/students/${student.id}`} className="font-medium underline-offset-4 hover:underline">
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

          {state.data.students.length === 0 ? (
            <EmptyState
              title="No students assigned"
              description="You don't have any students assigned yet. Contact an administrator for student allocation."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {state.data.students.map((student) => {
                const displayName = mentorStudentDisplayName(student)
                return (
                  <Link key={student.id} to={`/mentor/students/${student.id}`} className="block">
                    <Card className="h-full transition-colors hover:bg-muted/40">
                      <CardHeader className="flex flex-row items-start gap-3">
                        <MentorStudentAvatar name={displayName} avatarUrl={student.avatar_url} />
                        <div className="min-w-0">
                          <CardTitle>{displayName}</CardTitle>
                          <CardDescription>@{student.github_username}</CardDescription>
                        </div>
                      </CardHeader>
                      <CardContent className="grid grid-cols-2 gap-2 text-sm">
                        <p className="col-span-2 text-muted-foreground">{student.cohorts?.name ?? "No cohort"}</p>
                        <p>Open PRs: {student.stats.openPullRequests}</p>
                        <p>Merged PRs: {student.stats.mergedPullRequests}</p>
                        <p>Organizations: {student.stats.organizationCount}</p>
                        <p>Last activity: {formatUtcDate(student.stats.lastActivityAt)}</p>
                      </CardContent>
                    </Card>
                  </Link>
                )
              })}
            </div>
          )}
        </>
      ) : null}
    </div>
  )
}
