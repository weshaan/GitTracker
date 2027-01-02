import { useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"

import { AdminStudentReviews } from "@/components/admin/AdminStudentReviews"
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
import { useAdminComposeName } from "@/hooks/useAdminComposeName"
import { useLiveMentorNoteAdminComments } from "@/hooks/useLiveMentorNoteAdminComments"
import { useNotificationDeepLink } from "@/hooks/useNotificationDeepLink"
import { useAsync } from "@/hooks/useAsync"
import {
  ADDITIONAL_STUDENT_SCOPE,
  ALL_ORG_ACTIVITY,
  mergeAdditionalMentoringRecords,
  selectAdminMentorStudentWorkspace,
  sortAdminMentorStudentWorkspaces,
} from "@/lib/admin-mentor-student-activity"
import { formatZonedDateTime, lastHeldMentorMeeting } from "@/lib/meeting-calendar"
import {
  groupMentorNoteAdminCommentsByGoalId,
  groupMentorNoteAdminCommentsByNoteId,
} from "@/lib/mentor-note-admin-comments"
import { listAdminStudentReviews } from "@/services/admin-student-reviews"
import { listMentorNoteAdminComments } from "@/services/mentor-note-admin-comments"
import { loadAdditionalMentorStudentWorkspace } from "@/services/mentor-additional-students"
import { listMentorStudentMeetings } from "@/services/mentor-meetings"
import { loadAdminMentorStudentActivity } from "@/services/mentor-organization-workspace"
import { mentorAuthorNames, mentorDisplayName } from "@/lib/mentor-author-names"
import { getMentor, mentorStudentDisplayName } from "@/services/mentors"

export function AdminMentorStudentPage() {
  const { mentorId, studentId } = useParams()
  const { user } = useAuth()
  const adminCommentAuthorName = useAdminComposeName()
  const { openNoteId, openGoalId, openReviewId, clearDeepLink } = useNotificationDeepLink()
  const [scope, setScope] = useState(ALL_ORG_ACTIVITY)
  const state = useAsync(async () => {
    if (!mentorId || !studentId) {
      throw new Error("Student not found.")
    }
    const mentor = await getMentor(mentorId)
    if (!mentor) {
      throw new Error("Mentor not found.")
    }
    const organizationWorkspaces = sortAdminMentorStudentWorkspaces(
      await loadAdminMentorStudentActivity(mentor.id, studentId),
    )
    const additionalWorkspace = await loadAdditionalMentorStudentWorkspace(mentor.id, studentId, {
      includeInactive: true,
    })
    const [meetings, adminReviews, noteAdminComments] = await Promise.all([
      listMentorStudentMeetings(mentor.id, studentId),
      listAdminStudentReviews({ studentId }),
      listMentorNoteAdminComments({ studentId, mentorId: mentor.id }),
    ])
    return {
      mentor,
      adminReviews,
      noteAdminComments,
      workspaces:
        organizationWorkspaces.length > 0
          ? organizationWorkspaces
          : additionalWorkspace
            ? [additionalWorkspace]
            : [],
      additionalWorkspace,
      meetings,
    }
  }, `${mentorId ?? "missing-mentor"}:${studentId ?? "missing-student"}`)
  const liveNoteAdminComments = useLiveMentorNoteAdminComments(
    state.data?.noteAdminComments,
    studentId,
    mentorId,
  )

  const workspaces = useMemo(() => state.data?.workspaces ?? [], [state.data])
  const additionalWorkspace = state.data?.additionalWorkspace ?? null
  const recordDeepLink = Boolean(openNoteId || openGoalId)
  const selectedScope =
    recordDeepLink
      ? ALL_ORG_ACTIVITY
      : scope === ALL_ORG_ACTIVITY || workspaces.some((item) => item.organizationId === scope)
        ? scope
        : ALL_ORG_ACTIVITY
  const workspace = useMemo(
    () =>
      workspaces.length === 0
        ? null
        : mergeAdditionalMentoringRecords(
            selectAdminMentorStudentWorkspace(workspaces, selectedScope),
            additionalWorkspace,
          ),
    [additionalWorkspace, selectedScope, workspaces],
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
          description="This student is not in this mentor's assigned organizations or additional mentoring list."
        />
      </div>
    )
  }

  const displayName = mentorStudentDisplayName(workspace.student)
  const showOrgFilters = workspaces.length > 1
  const lastMeeting = lastHeldMentorMeeting(state.data.meetings)
  const lastMeetOn = lastMeeting
    ? formatZonedDateTime(lastMeeting.start_at, lastMeeting.timezone)
    : null
  const noteAdminCommentsByNoteId = groupMentorNoteAdminCommentsByNoteId(liveNoteAdminComments)
  const goalAdminCommentsByGoalId = groupMentorNoteAdminCommentsByGoalId(liveNoteAdminComments)
  const mentorLabel = mentorDisplayName(mentor)
  const mentorNameById = mentorAuthorNames([mentor])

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
          lastMeetOn={lastMeetOn}
        />
      </section>
      <AdminStudentReviews
        reviews={state.data.adminReviews}
        studentId={workspace.student.id}
        currentUserId={user?.id}
        canEdit
        initialOpenReviewId={openReviewId}
        onDeepLinkConsumed={clearDeepLink}
        onChanged={state.reload}
      />
      <MentorGoalsSection
        goals={workspace.goals}
        mentorId={mentor.id}
        studentId={workspace.student.id}
        organizationId={
          workspace.organizationId === ALL_ORG_ACTIVITY ||
          workspace.organizationId === ADDITIONAL_STUDENT_SCOPE
            ? undefined
            : workspace.organizationId
        }
        authorNames={mentorNameById}
        authorName={mentorLabel}
        canEdit={false}
        goalAdminCommentsByGoalId={goalAdminCommentsByGoalId}
        currentUserId={user?.id}
        canAdminCommentOnGoals
        adminCommentAuthorName={adminCommentAuthorName}
        initialOpenGoalId={openGoalId}
        onDeepLinkConsumed={clearDeepLink}
        onGoalCommentsChanged={state.reload}
      />
      <MentorMentoringHistory
        notes={workspace.notes}
        mentorId={mentor.id}
        studentId={workspace.student.id}
        organizationId={
          workspace.organizationId === ALL_ORG_ACTIVITY ||
          workspace.organizationId === ADDITIONAL_STUDENT_SCOPE
            ? undefined
            : workspace.organizationId
        }
        authorNames={mentorNameById}
        authorName={mentorLabel}
        canEdit={false}
        noteAdminCommentsByNoteId={noteAdminCommentsByNoteId}
        currentUserId={user?.id}
        canAdminCommentOnNotes
        adminCommentAuthorName={adminCommentAuthorName}
        initialOpenNoteId={openNoteId}
        onDeepLinkConsumed={clearDeepLink}
        onNoteCommentsChanged={state.reload}
      />
      <MentorOrganizationActivity organizations={workspace.organizations} />
      <MentorPullRequestList
        pullRequests={workspace.pullRequests}
        canReview={false}
        reviewedFirst
        organizationId={
          workspace.organizationId === ALL_ORG_ACTIVITY ||
          workspace.organizationId === ADDITIONAL_STUDENT_SCOPE
            ? undefined
            : workspace.organizationId
        }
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
