import { useEffect, useMemo, useState } from "react"
import { Link, useLocation, useParams } from "react-router-dom"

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
import { useNotificationDeepLink } from "@/hooks/useNotificationDeepLink"
import { useLiveMentorNoteAdminComments } from "@/hooks/useLiveMentorNoteAdminComments"
import { useReloadOnCommentNotifications } from "@/hooks/useReloadOnCommentNotifications"
import { useAsync } from "@/hooks/useAsync"
import {
  ADDITIONAL_STUDENT_SCOPE,
  ALL_ORG_ACTIVITY,
  mergeAdditionalMentoringRecords,
  selectAdminMentorStudentWorkspace,
  sortAdminMentorStudentWorkspaces,
  type AdminMentorStudentWorkspace,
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
import {
  loadAdminMentorStudentActivity,
  loadMentorOrganizationStudentWorkspace,
} from "@/services/mentor-organization-workspace"
import { mentorAuthorNames, mentorDisplayName } from "@/lib/mentor-author-names"
import { mentorStudentDisplayName } from "@/services/mentors"
import { NO_MEETING_ORG } from "@/types/meetings"

const SECTIONS = [
  { href: "#overview", label: "Overview" },
  { href: "#goals", label: "Goals" },
  { href: "#mentoring-history", label: "Mentoring History" },
  { href: "#organizations", label: "Organizations" },
  { href: "#pull-requests", label: "Pull requests" },
  { href: "#contributions", label: "Contributions" },
]

function asAdminWorkspace(
  workspace: Awaited<ReturnType<typeof loadMentorOrganizationStudentWorkspace>>,
): AdminMentorStudentWorkspace | null {
  if (!workspace?.organizationId) {
    return null
  }
  return {
    ...workspace,
    organizationId: workspace.organizationId,
    organizationName: workspace.organizationName ?? "this organization",
  }
}

export function MentorStudentPage() {
  const { studentId, organizationId } = useParams()
  const location = useLocation()
  const { mentor } = useAuth()
  const { openNoteId, openGoalId, openReviewId, clearDeepLink } = useNotificationDeepLink()
  const mentorName = mentor ? mentorDisplayName(mentor) : "Mentor"
  const mentorAuthorNameMap = mentor?.id ? mentorAuthorNames([mentor]) : undefined
  const [scope, setScope] = useState(organizationId ?? ALL_ORG_ACTIVITY)
  const state = useAsync(async () => {
    if (!studentId || !mentor?.id) {
      return null
    }
    if (organizationId) {
      const workspace = asAdminWorkspace(
        await loadMentorOrganizationStudentWorkspace(studentId, mentor.id, organizationId),
      )
      const [meetings, adminReviews, noteAdminComments] = await Promise.all([
        listMentorStudentMeetings(mentor.id, studentId),
        listAdminStudentReviews({ studentId }),
        listMentorNoteAdminComments({ studentId, mentorId: mentor.id }),
      ])
      return {
        workspaces: workspace ? [workspace] : [],
        additionalWorkspace: null,
        scoped: true,
        meetings,
        adminReviews,
        noteAdminComments,
      }
    }
    const workspaces = sortAdminMentorStudentWorkspaces(
      await loadAdminMentorStudentActivity(mentor.id, studentId),
    )
    const additionalWorkspace = await loadAdditionalMentorStudentWorkspace(mentor.id, studentId)
    const [meetings, adminReviews, noteAdminComments] = await Promise.all([
      listMentorStudentMeetings(mentor.id, studentId),
      listAdminStudentReviews({ studentId }),
      listMentorNoteAdminComments({ studentId, mentorId: mentor.id }),
    ])
    return {
      workspaces: workspaces.length > 0 ? workspaces : additionalWorkspace ? [additionalWorkspace] : [],
      additionalWorkspace,
      scoped: false,
      meetings,
      adminReviews,
      noteAdminComments,
    }
  }, `${studentId ?? "mentor-student"}:${organizationId ?? "all"}:${mentor?.id ?? "none"}`)
  useReloadOnCommentNotifications(state.reload, studentId)
  const liveNoteAdminComments = useLiveMentorNoteAdminComments(
    state.data?.noteAdminComments,
    studentId,
    mentor?.id,
  )

  const workspaces = useMemo(() => state.data?.workspaces ?? [], [state.data])
  const additionalWorkspace = state.data?.additionalWorkspace ?? null
  const scoped = Boolean(state.data?.scoped)
  const recordDeepLink = Boolean(openNoteId || openGoalId)
  const selectedScope =
    scoped && organizationId
      ? organizationId
      : recordDeepLink
        ? ALL_ORG_ACTIVITY
        : scope === ALL_ORG_ACTIVITY || workspaces.some((item) => item.organizationId === scope)
          ? scope
          : ALL_ORG_ACTIVITY
  const workspace = useMemo(() => {
    if (workspaces.length === 0) {
      return null
    }
    if (scoped) {
      return workspaces[0] ?? null
    }
    return mergeAdditionalMentoringRecords(
      selectAdminMentorStudentWorkspace(workspaces, selectedScope),
      additionalWorkspace,
    )
  }, [additionalWorkspace, scoped, selectedScope, workspaces])
  const noteAdminCommentsByNoteId = useMemo(
    () => groupMentorNoteAdminCommentsByNoteId(liveNoteAdminComments),
    [liveNoteAdminComments],
  )
  const goalAdminCommentsByGoalId = useMemo(
    () => groupMentorNoteAdminCommentsByGoalId(liveNoteAdminComments),
    [liveNoteAdminComments],
  )

  useEffect(() => {
    if (!organizationId || state.status !== "success" || !location.hash) {
      return
    }
    document.querySelector(location.hash)?.scrollIntoView({ block: "start" })
  }, [location.hash, organizationId, state.status])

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

  if (!workspace) {
    return (
      <div className="space-y-4">
        <Button variant="outline" asChild>
          <Link to="/mentor/students">Back to My Students</Link>
        </Button>
        <EmptyState
          title="Student not available"
          description="This student is not in your assigned organizations or additional mentoring list."
        />
      </div>
    )
  }

  const displayName = mentorStudentDisplayName(workspace.student)
  const lastMeeting = lastHeldMentorMeeting(state.data?.meetings ?? [])
  const lastMeetOn = lastMeeting
    ? formatZonedDateTime(lastMeeting.start_at, lastMeeting.timezone)
    : null
  const isAdditionalWorkspace = workspace.organizationId === ADDITIONAL_STUDENT_SCOPE
  const showOrgFilters = !scoped && workspaces.length > 1
  const canWrite = isAdditionalWorkspace || workspace.organizationId !== ALL_ORG_ACTIVITY
  const writeOrganizationId = isAdditionalWorkspace
    ? null
    : canWrite
      ? workspace.organizationId
      : undefined
  const canReview = Boolean(canWrite && !isAdditionalWorkspace && writeOrganizationId)
  const fromMyStudents = !scoped
  const schedulePath = isAdditionalWorkspace
    ? `/mentor/calendar?student=${workspace.student.id}&organization=${NO_MEETING_ORG}`
    : writeOrganizationId
      ? `/mentor/calendar?student=${workspace.student.id}&organization=${writeOrganizationId}`
      : null

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader
          title={displayName}
          description={
            fromMyStudents
              ? `${mentorName}'s mentoring activity with this student.`
              : `Student profile for ${workspace.organizationName || "this organization"}, with activity, pull request reviews, goals, and notes.`
          }
        />
        <div className="flex flex-wrap gap-2">
          {schedulePath ? (
            <Button variant="outline" asChild>
              <Link to={schedulePath}>Schedule meeting</Link>
            </Button>
          ) : null}
          <Button variant="outline" asChild>
            <Link to="/mentor/students">Back to My Students</Link>
          </Button>
        </div>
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

      {fromMyStudents ? null : (
        <nav className="flex flex-wrap gap-2">
          {SECTIONS.map((section) => (
            <Button key={section.href} variant="outline" size="sm" asChild>
              <a href={section.href}>{section.label}</a>
            </Button>
          ))}
        </nav>
      )}

      <MentorStudentOverview
        student={workspace.student}
        stats={workspace.stats}
        organizationName={workspace.organizationName || "this organization"}
        mentorName={
          showOrgFilters && selectedScope === ALL_ORG_ACTIVITY
            ? mentorName
            : undefined
        }
      />
      <section className="space-y-3">
        <div>
          <h3 className="text-lg font-semibold">Mentoring summary</h3>
          <p className="text-sm text-muted-foreground">
            Counts from this mentor's notes, goals, and pull request reviews in{" "}
            {workspace.organizationName || "this organization"}.
            {fromMyStudents ? null : " These totals do not score student performance."}
          </p>
        </div>
        <MentorMentoringSummary
          summary={workspace.mentoringSummary}
          pullRequests={workspace.pullRequests}
          lastMeetOn={lastMeetOn}
        />
      </section>
      <AdminStudentReviews
        reviews={state.data?.adminReviews ?? []}
        studentId={workspace.student.id}
        emptyDescription="No administrator reviews for this student yet."
        initialOpenReviewId={openReviewId}
        onDeepLinkConsumed={clearDeepLink}
      />
      <MentorGoalsSection
        goals={workspace.goals}
        mentorId={mentor?.id ?? ""}
        studentId={workspace.student.id}
        organizationId={writeOrganizationId}
        authorNames={mentorAuthorNameMap}
        authorName={mentorName}
        canEdit={canWrite}
        onChanged={state.reload}
        goalAdminCommentsByGoalId={goalAdminCommentsByGoalId}
        canMentorAcknowledgeComments
        initialOpenGoalId={openGoalId}
        onDeepLinkConsumed={clearDeepLink}
        onGoalCommentsChanged={state.reload}
      />
      <MentorMentoringHistory
        notes={workspace.notes}
        mentorId={mentor?.id ?? ""}
        studentId={workspace.student.id}
        organizationId={writeOrganizationId}
        authorNames={mentorAuthorNameMap}
        authorName={mentorName}
        canEdit={canWrite}
        onChanged={state.reload}
        noteAdminCommentsByNoteId={noteAdminCommentsByNoteId}
        canMentorAcknowledgeComments
        initialOpenNoteId={openNoteId}
        onDeepLinkConsumed={clearDeepLink}
        onNoteCommentsChanged={state.reload}
      />
      <MentorOrganizationActivity organizations={workspace.organizations} />
      <MentorPullRequestList
        pullRequests={workspace.pullRequests}
        canReview={canReview}
        organizationId={canReview ? writeOrganizationId : undefined}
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
