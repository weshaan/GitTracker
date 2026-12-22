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
              { label: "Open pull requests", value: String(state.data.openPullRequestCount) },
              { label: "Organizations", value: String(state.data.organizationCount) },
              {
                label: "Recently updated",
                value: String(state.data.recentlyUpdatedStudents.length),
                hint: "Students with stored GitHub activity",
              },
            ]}
          />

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
