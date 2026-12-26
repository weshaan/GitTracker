import { useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"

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
import { useAsync } from "@/hooks/useAsync"
import {
  ALL_ORG_ACTIVITY,
  selectAdminMentorStudentWorkspace,
  sortAdminMentorStudentWorkspaces,
} from "@/lib/admin-mentor-student-activity"
import { loadAdminMentorStudentActivity } from "@/services/mentor-organization-workspace"
import { getMentor, mentorStudentDisplayName } from "@/services/mentors"

export function AdminMentorStudentPage() {
  const { mentorId, studentId } = useParams()
  const [scope, setScope] = useState(ALL_ORG_ACTIVITY)
  const state = useAsync(async () => {
    if (!mentorId || !studentId) {
      throw new Error("Student not found.")
    }
    const mentor = await getMentor(mentorId)
    if (!mentor) {
      throw new Error("Mentor not found.")
    }
    const workspaces = sortAdminMentorStudentWorkspaces(
      await loadAdminMentorStudentActivity(mentor.id, studentId),
    )
    return { mentor, workspaces }
  }, `${mentorId ?? "missing-mentor"}:${studentId ?? "missing-student"}`)

  const workspaces = useMemo(() => state.data?.workspaces ?? [], [state.data])
  const selectedScope =
    scope === ALL_ORG_ACTIVITY || workspaces.some((item) => item.organizationId === scope)
      ? scope
      : ALL_ORG_ACTIVITY
  const workspace = useMemo(
    () => (workspaces.length === 0 ? null : selectAdminMentorStudentWorkspace(workspaces, selectedScope)),
    [selectedScope, workspaces],
  )

  if (state.status === "loading") {
    return <LoadingBlock rows={8} />
  }

  if (state.status === "error" || !state.data) {
    return (
      <div className="space-y-4">
        <ErrorState
          title={state.error === "Mentor not found." ? "Mentor not found" : "Unable to load student"}
          message={state.error ?? "This mentor student page could not be loaded."}
          onRetry={state.reload}
        />
        <Button variant="outline" asChild>
          <Link to={mentorId ? `/mentors/${mentorId}?tab=students` : "/mentors"}>Back to mentor</Link>
        </Button>
      </div>
    )
  }

  const { mentor } = state.data
  const backPath = `/mentors/${mentor.id}?tab=students`

  if (!workspace) {
    return (
      <div className="space-y-4">
        <Button variant="outline" asChild>
          <Link to={backPath}>Back to mentor</Link>
        </Button>
        <EmptyState
          title="Student not available"
          description="This student does not currently have contribution activity in an organization assigned to this mentor."
        />
      </div>
    )
  }

  const displayName = mentorStudentDisplayName(workspace.student)
  const showOrgFilters = workspaces.length > 1

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader
          title={displayName}
          description={`${mentor.full_name}'s mentoring activity with this student.`}
        />
        <Button variant="outline" asChild>
          <Link to={backPath}>Back to mentor</Link>
        </Button>
      </div>

      {showOrgFilters ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={selectedScope === ALL_ORG_ACTIVITY ? "default" : "outline"}
            onClick={() => setScope(ALL_ORG_ACTIVITY)}
          >
            All org activity
          </Button>
          {workspaces.map((item) => (
            <Button
              key={item.organizationId}
              type="button"
              size="sm"
              variant={selectedScope === item.organizationId ? "default" : "outline"}
              onClick={() => setScope(item.organizationId)}
            >
              {item.organizationName || "Organization"}
            </Button>
          ))}
        </div>
      ) : null}

      <MentorStudentOverview
        student={workspace.student}
        stats={workspace.stats}
        organizationName={workspace.organizationName || "this organization"}
        mentorName={
          showOrgFilters && selectedScope === ALL_ORG_ACTIVITY
            ? mentor.full_name.trim() || "this mentor"
            : undefined
        }
      />
      <section className="space-y-3">
        <div>
          <h3 className="text-lg font-semibold">Mentoring summary</h3>
          <p className="text-sm text-muted-foreground">
            Counts from this mentor's notes, goals, and pull request reviews in{" "}
            {workspace.organizationName || "this organization"}.
          </p>
        </div>
        <MentorMentoringSummary
          summary={workspace.mentoringSummary}
          pullRequests={workspace.pullRequests}
        />
      </section>
      <MentorOrganizationActivity organizations={workspace.organizations} />
      <MentorPullRequestList
        pullRequests={workspace.pullRequests}
        canReview={false}
        organizationId={workspace.organizationId === ALL_ORG_ACTIVITY ? undefined : workspace.organizationId}
      />
      <MentorGoalsSection
        goals={workspace.goals}
        mentorId={mentor.id}
        studentId={workspace.student.id}
        organizationId={workspace.organizationId === ALL_ORG_ACTIVITY ? undefined : workspace.organizationId}
        canEdit={false}
      />
      <MentorMentoringHistory
        notes={workspace.notes}
        mentorId={mentor.id}
        studentId={workspace.student.id}
        organizationId={workspace.organizationId === ALL_ORG_ACTIVITY ? undefined : workspace.organizationId}
        authorName={mentor.full_name}
        canEdit={false}
      />
      <MentorContributions
        stats={workspace.stats}
        issues={workspace.issues}
        commits={workspace.commits}
        recentActivity={workspace.recentActivity}
      />
    </div>
  )
}
