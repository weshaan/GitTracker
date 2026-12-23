import { useState } from "react"
import { Link } from "react-router-dom"

import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { PaginationBar } from "@/components/layout/PaginationBar"
import { MentorStudentAvatar } from "@/components/mentors/MentorStudentAvatar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useAuth } from "@/hooks/auth-context"
import { useAsync } from "@/hooks/useAsync"
import { formatUtcDate } from "@/lib/dates"
import { pageCount, paginate } from "@/lib/pagination"
import { loadMentorDashboard } from "@/services/mentor-workspace"
import { mentorStudentDisplayName } from "@/services/mentors"

const STUDENT_PAGE_SIZE = 12

function clampPage(page: number, total: number, pageSize: number): number {
  return Math.min(page, pageCount(total, pageSize))
}

export function MentorHomePage() {
  const { mentor } = useAuth()
  const [studentPage, setStudentPage] = useState(1)
  const state = useAsync(async () => {
    if (!mentor?.id) {
      return { students: [] }
    }
    return loadMentorDashboard(mentor.id)
  }, mentor?.id ?? "mentor-home")

  const students = state.status === "success" && state.data ? state.data.students : []
  const studentSafePage = clampPage(studentPage, students.length, STUDENT_PAGE_SIZE)
  const pagedStudents = paginate(students, studentSafePage, STUDENT_PAGE_SIZE)

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Students"
        description="Open an assigned student to review pull requests, add goals, and record notes."
      />

      {state.status === "loading" ? <LoadingBlock rows={6} /> : null}
      {state.status === "error" ? (
        <ErrorState message={state.error ?? "Unable to load assigned students."} onRetry={state.reload} />
      ) : null}

      {state.status === "success" && students.length === 0 ? (
        <EmptyState
          title="No students assigned"
          description="You don't have any students assigned yet. Contact an administrator for student allocation."
        />
      ) : null}

      {pagedStudents.length > 0 ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {pagedStudents.map((student) => {
              const displayName = mentorStudentDisplayName(student)
              return (
                <Link
                  key={student.id}
                  to={`/mentor/students/${student.id}`}
                  className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Card className="h-full transition-colors hover:bg-muted/40">
                    <CardHeader className="flex flex-row items-center gap-3">
                      <MentorStudentAvatar name={displayName} avatarUrl={student.avatar_url} />
                      <div className="min-w-0">
                        <CardTitle className="truncate">{displayName}</CardTitle>
                        <p className="truncate text-sm text-muted-foreground">{student.github_username}</p>
                      </div>
                    </CardHeader>
                    <CardContent className="grid grid-cols-2 gap-2 text-sm">
                      <p>
                        <span className="text-muted-foreground">Open PRs</span>
                        <span className="mt-0.5 block font-medium">{student.stats.openPullRequests}</span>
                      </p>
                      <p>
                        <span className="text-muted-foreground">Awaiting review</span>
                        <span className="mt-0.5 block font-medium">{student.pendingPullRequests}</span>
                      </p>
                      <p>
                        <span className="text-muted-foreground">Open goals</span>
                        <span className="mt-0.5 block font-medium">{student.openGoals}</span>
                      </p>
                      <p>
                        <span className="text-muted-foreground">Last activity</span>
                        <span className="mt-0.5 block font-medium">{formatUtcDate(student.stats.lastActivityAt)}</span>
                      </p>
                    </CardContent>
                  </Card>
                </Link>
              )
            })}
          </div>
          {students.length > STUDENT_PAGE_SIZE ? (
            <PaginationBar
              page={studentSafePage}
              pageSize={STUDENT_PAGE_SIZE}
              total={students.length}
              onPageChange={setStudentPage}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
