import { useEffect } from "react"
import { Link, useLocation, useParams } from "react-router-dom"

import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { MentorContributions } from "@/components/mentors/MentorContributions"
import { MentorGoalsSection } from "@/components/mentors/MentorGoalsSection"
import { MentorMentoringHistory } from "@/components/mentors/MentorMentoringHistory"
import { MentorMentoringSummary } from "@/components/mentors/MentorMentoringSummary"
import { MentorOrganizationActivity } from "@/components/mentors/MentorOrganizationActivity"
import { MentorPullRequestList } from "@/components/mentors/MentorPullRequestList"
import { MentorStudentOverview } from "@/components/mentors/MentorStudentOverview"
import { Button } from "@/components/ui/button"
import { useAuth } from "@/hooks/auth-context"
import { useAsync } from "@/hooks/useAsync"
import { loadMentorStudentWorkspace } from "@/services/mentor-workspace"
import { mentorStudentDisplayName } from "@/services/mentors"

const SECTIONS = [
  { href: "#overview", label: "Overview" },
  { href: "#organizations", label: "Organizations" },
  { href: "#pull-requests", label: "Pull requests" },
  { href: "#goals", label: "Goals" },
  { href: "#mentoring-history", label: "Mentoring History" },
  { href: "#contributions", label: "Contributions" },
]

export function MentorStudentPage() {
  const { studentId } = useParams()
  const location = useLocation()
  const { mentor } = useAuth()
  const mentorName = mentor?.full_name?.trim() || "Mentor"
  const state = useAsync(async () => {
    if (!studentId || !mentor?.id) {
      return null
    }
    return loadMentorStudentWorkspace(studentId, mentor.id)
  }, `${studentId ?? "mentor-student"}:${mentor?.id ?? "none"}`)

  useEffect(() => {
    if (state.status !== "success" || !location.hash) {
      return
    }
    document.querySelector(location.hash)?.scrollIntoView({ block: "start" })
  }, [location.hash, state.status])

  if (state.status === "loading") {
    return <LoadingBlock rows={8} />
  }

  if (state.status === "error") {
    return (
      <ErrorState
        message={state.error ?? "Unable to load this student workspace."}
        onRetry={state.reload}
      />
    )
  }

  if (!state.data) {
    return (
      <div className="space-y-4">
        <Button variant="outline" asChild>
          <Link to="/mentor/students">Back to My Students</Link>
        </Button>
        <EmptyState
          title="Student not available"
          description="This student is not assigned to you, or the student record could not be found."
        />
      </div>
    )
  }

  const displayName = mentorStudentDisplayName(state.data.student)

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader
          title={displayName}
          description="Student profile with activity, pull request reviews, goals, and notes."
        />
        <Button variant="outline" asChild>
          <Link to="/mentor/students">Back to My Students</Link>
        </Button>
      </div>

      <nav className="flex flex-wrap gap-2">
        {SECTIONS.map((section) => (
          <Button key={section.href} variant="outline" size="sm" asChild>
            <a href={section.href}>{section.label}</a>
          </Button>
        ))}
      </nav>

      <MentorStudentOverview
        student={state.data.student}
        mentorName={mentorName}
        stats={state.data.stats}
      />
      <section className="space-y-3">
        <div>
          <h3 className="text-lg font-semibold">Mentoring summary</h3>
          <p className="text-sm text-muted-foreground">
            Counts from this mentor's notes and goals. These totals do not score student performance.
          </p>
        </div>
        <MentorMentoringSummary summary={state.data.mentoringSummary} />
      </section>
      <MentorOrganizationActivity organizations={state.data.organizations} />
      <MentorPullRequestList pullRequests={state.data.pullRequests} canReview />
      <MentorGoalsSection
        goals={state.data.goals}
        mentorId={mentor?.id ?? ""}
        studentId={state.data.student.id}
        canEdit
        onChanged={state.reload}
      />
      <MentorMentoringHistory
        notes={state.data.notes}
        mentorId={mentor?.id ?? ""}
        studentId={state.data.student.id}
        authorName={mentorName}
        canEdit
        onChanged={state.reload}
      />
      <MentorContributions
        stats={state.data.stats}
        issues={state.data.issues}
        commits={state.data.commits}
        recentActivity={state.data.recentActivity}
      />
    </div>
  )
}
