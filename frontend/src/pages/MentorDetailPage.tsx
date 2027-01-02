import { useState } from "react"
import { Link, useParams, useSearchParams } from "react-router-dom"

import { MeetingDetailDialog } from "@/components/calendar/MeetingDetailDialog"
import { UpcomingMeetings } from "@/components/calendar/UpcomingMeetings"
import { WeeklyCalendar } from "@/components/calendar/WeeklyCalendar"
import { MetricCards } from "@/components/dashboard/MetricCards"
import { ActiveBadge } from "@/components/dashboard/StatusBadge"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { GithubLink } from "@/components/layout/GithubLink"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { PaginationBar } from "@/components/layout/PaginationBar"
import { AdditionalStudentsSection } from "@/components/mentors/AdditionalStudentsSection"
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import { MentorFormDialog } from "@/components/mentors/MentorFormDialog"
import { MentorRecentNotesGoals } from "@/components/mentors/MentorRecentNotesGoals"
import { MentorStudentAvatar } from "@/components/mentors/MentorStudentAvatar"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useLiveMentorNoteAdminComments } from "@/hooks/useLiveMentorNoteAdminComments"
import { useAsync } from "@/hooks/useAsync"
import { formatUtcDate, formatUtcDateTime } from "@/lib/dates"
import {
  DEFAULT_MEETING_TIMEZONE,
  addCalendarDays,
  meetsTakenCount,
  startOfWeekMonday,
  zonedParts,
} from "@/lib/meeting-calendar"
import {
  additionalStudentsOutsideOrganizations,
  mentorStudentCategoryCounts,
} from "@/lib/mentor-additional-students"
import {
  groupMentorNoteAdminCommentsByGoalId,
  groupMentorNoteAdminCommentsByNoteId,
} from "@/lib/mentor-note-admin-comments"
import { sortRecentStudents } from "@/lib/mentor-recent-activity"
import { pageCount, paginate } from "@/lib/pagination"
import { loadMentorAdditionalStudentRows } from "@/services/mentor-additional-students"
import { listMentorStudentGoals, listMentorStudentNotes } from "@/services/mentor-mentoring"
import { listMentorNoteAdminComments } from "@/services/mentor-note-admin-comments"
import {
  adminMentorStudentPath,
  loadAdminMentorOrganizationMonitoring,
  uniqueAdminMentorStudents,
} from "@/services/mentor-organization-workspace"
import { listMentorMeetings, upcomingMeetings } from "@/services/mentor-meetings"
import { getMentor, mentorStudentDisplayName, setMentorActive, updateMentor } from "@/services/mentors"
import type { MentorMeetingView } from "@/types/meetings"
import {
  assignOrganizationToMentor,
  listOrganizationDirectory,
  listStudentsByIds,
  unassignOrganizationFromMentor,
} from "@/services/organizations"
import type { MentorFormValues } from "@/types/mentors"

export function MentorDetailPage() {
  const { mentorId } = useParams()
  const [searchParams] = useSearchParams()
  const [notice, setNotice] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [statusSaving, setStatusSaving] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [assigningId, setAssigningId] = useState<string | null>(null)
  const [removeTarget, setRemoveTarget] = useState<{ organizationId: string; name: string } | null>(null)
  const [removing, setRemoving] = useState(false)
  const [historyPage, setHistoryPage] = useState(1)
  const [weekStart, setWeekStart] = useState(() =>
    startOfWeekMonday(zonedParts(new Date(), DEFAULT_MEETING_TIMEZONE).isoDate),
  )
  const [selectedMeeting, setSelectedMeeting] = useState<MentorMeetingView | null>(null)

  const state = useAsync(async () => {
    if (!mentorId) {
      throw new Error("Mentor not found.")
    }
    const mentor = await getMentor(mentorId)
    if (!mentor) {
      throw new Error("Mentor not found.")
    }
    const [monitoring, directory, meetings, additionalStudents, notes, goals, adminComments] =
      await Promise.all([
        loadAdminMentorOrganizationMonitoring(mentor.id),
        listOrganizationDirectory(),
        listMentorMeetings(mentor.id),
        loadMentorAdditionalStudentRows(mentor.id),
        listMentorStudentNotes({ mentorId: mentor.id }),
        listMentorStudentGoals({ mentorId: mentor.id }),
        listMentorNoteAdminComments({ mentorId: mentor.id }),
      ])
    const knownStudentIds = new Set([
      ...uniqueAdminMentorStudents(monitoring.organizations).map((student) => student.studentId),
      ...additionalStudents.map((student) => student.student_id),
    ])
    const extraStudentIds = [
      ...new Set(
        [...notes, ...goals]
          .map((row) => row.student_id)
          .filter((studentId) => !knownStudentIds.has(studentId)),
      ),
    ]
    const extraStudents = extraStudentIds.length === 0 ? [] : await listStudentsByIds(extraStudentIds)
    return {
      mentor,
      monitoring,
      meetings,
      additionalStudents,
      notes,
      goals,
      adminComments,
      extraStudents,
      unassigned: directory.filter((row) => !row.mentor_id),
      directoryById: new Map(directory.map((row) => [row.organization_id, row])),
    }
  }, mentorId ?? "missing-mentor")
  const liveAdminComments = useLiveMentorNoteAdminComments(
    state.data?.adminComments,
    null,
    mentorId,
  )

  async function handleSave(values: MentorFormValues) {
    if (!state.data) {
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      await updateMentor(state.data.mentor.id, values)
      setNotice("Mentor details updated.")
      setFormOpen(false)
      state.reload()
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Unable to save the mentor.")
    } finally {
      setSaving(false)
    }
  }

  async function handleAssign(organizationId: string) {
    if (!state.data) {
      return
    }
    setAssigningId(organizationId)
    setActionError(null)
    try {
      await assignOrganizationToMentor(organizationId, state.data.mentor.id)
      setNotice("Organization assigned.")
      state.reload()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to assign the organization.")
    } finally {
      setAssigningId(null)
    }
  }

  async function handleRemove() {
    if (!removeTarget) {
      return
    }
    setRemoving(true)
    setActionError(null)
    try {
      await unassignOrganizationFromMentor(removeTarget.organizationId)
      setNotice(`${removeTarget.name} was unassigned.`)
      setRemoveTarget(null)
      state.reload()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to remove the assignment.")
    } finally {
      setRemoving(false)
    }
  }

  async function handleStatusChange() {
    if (!state.data) {
      return
    }
    setStatusSaving(true)
    setActionError(null)
    try {
      await setMentorActive(state.data.mentor.id, !state.data.mentor.is_active)
      setNotice(
        state.data.mentor.is_active
          ? `${state.data.mentor.full_name} was deactivated.`
          : `${state.data.mentor.full_name} was reactivated.`,
      )
      setStatusOpen(false)
      state.reload()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to update mentor status.")
    } finally {
      setStatusSaving(false)
    }
  }

  if (state.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Mentor" description="Loading mentor details." />
        <LoadingBlock />
      </div>
    )
  }

  if (state.status === "error" || !state.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Mentor" description="Mentor management." />
        <ErrorState
          title={state.error === "Mentor not found." ? "Mentor not found" : "Unable to load mentor"}
          message={state.error ?? "The mentor could not be loaded."}
          onRetry={state.reload}
        />
        <Button asChild variant="outline">
          <Link to="/mentors">Back to mentors</Link>
        </Button>
      </div>
    )
  }

  const { mentor, monitoring, meetings, additionalStudents, notes, goals, extraStudents, unassigned, directoryById } =
    state.data
  const historyPageSize = 15
  const safeHistoryPage = Math.min(historyPage, pageCount(monitoring.assignmentHistory.length, historyPageSize))
  const pagedHistory = paginate(monitoring.assignmentHistory, safeHistoryPage, historyPageSize)
  const organizationStudents = uniqueAdminMentorStudents(monitoring.organizations)
  const additionalOnlyStudents = additionalStudentsOutsideOrganizations(
    additionalStudents,
    organizationStudents.map((student) => student.studentId),
  )
  const counts = mentorStudentCategoryCounts(
    organizationStudents.map((student) => student.studentId),
    additionalStudents.map((student) => student.student_id),
  )
  const recentStudents = sortRecentStudents([
    ...organizationStudents.map((student) => ({
      studentId: student.studentId,
      studentName: student.studentName,
    })),
    ...additionalOnlyStudents.map((student) => ({
      studentId: student.student_id,
      studentName: student.studentName,
    })),
    ...extraStudents.map((student) => ({
      studentId: student.id,
      studentName: mentorStudentDisplayName(student),
    })),
  ])
  const requestedTab = searchParams.get("tab")
  const defaultTab = requestedTab === "students" || requestedTab === "notes" ? requestedTab : "overview"

  return (
    <div className="space-y-6">
      <PageHeader
        title={mentor.full_name}
        actions={
          <Button variant="outline" onClick={() => setFormOpen(true)}>
            Edit
          </Button>
        }
      />

      {notice ? (
        <Alert>
          <AlertTitle>Saved</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      {actionError ? (
        <Alert variant="destructive">
          <AlertTitle>Unable to update assignment</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      <Tabs defaultValue={defaultTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="students">Students</TabsTrigger>
          <TabsTrigger value="organizations">Organizations</TabsTrigger>
          <TabsTrigger value="calendar">Calendar</TabsTrigger>
          <TabsTrigger value="notes">Recent notes and goals</TabsTrigger>
          <TabsTrigger value="history">Assignment history</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Mentor information</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <p>
                <span className="text-muted-foreground">Email: </span>
                {mentor.email}
              </p>
              <p>
                <span className="text-muted-foreground">GitHub: </span>
                {mentor.github_username ? (
                  <GithubLink href={`https://github.com/${mentor.github_username}`}>
                    {mentor.github_username}
                  </GithubLink>
                ) : (
                  "—"
                )}
              </p>
              <p className="flex items-center gap-2">
                <span className="text-muted-foreground">Status: </span>
                <ActiveBadge active={mentor.is_active} />
              </p>
              <p>
                <span className="text-muted-foreground">Created: </span>
                {formatUtcDate(mentor.created_at)}
              </p>
            </CardContent>
          </Card>
          <MetricCards
            items={[
              { label: "Assigned organizations", value: String(monitoring.assignedOrganizationCount) },
              { label: "Students", value: String(counts.totalUniqueStudents) },
              { label: "Meets taken", value: String(meetsTakenCount(meetings)) },
              { label: "Total PRs", value: String(monitoring.totalPullRequests) },
              { label: "Reviewed PRs", value: String(monitoring.reviewedPullRequests) },
              { label: "Pending PRs", value: String(monitoring.pendingPullRequests) },
              { label: "Notes", value: String(monitoring.noteCount) },
              { label: "Goals created", value: String(monitoring.goalCount) },
            ]}
          />
          <UpcomingMeetings meetings={upcomingMeetings(meetings)} />
        </TabsContent>

        <TabsContent value="students" className="space-y-6">
          <section className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Students appear here when they have contribution activity in an organization assigned to this mentor.
            </p>
            {organizationStudents.length === 0 ? (
              <EmptyState
                title="No students yet"
                description="Students appear here when they have contribution activity in an organization assigned to this mentor."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {organizationStudents.map((student) => (
                  <Link
                    key={student.studentId}
                    to={adminMentorStudentPath(mentor.id, student.studentId)}
                    className="block rounded-xl outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Card className="h-full transition-colors hover:bg-muted/40">
                      <CardHeader className="flex flex-row items-start gap-3">
                        <MentorStudentAvatar name={student.studentName} avatarUrl={student.avatarUrl} />
                        <div className="min-w-0">
                          <CardTitle>{student.studentName}</CardTitle>
                          <CardDescription>@{student.githubUsername}</CardDescription>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-1 text-sm text-muted-foreground">
                        {student.organizationNames.length > 0 ? (
                          <p>{student.organizationNames.join(", ")}</p>
                        ) : null}
                        <p>
                          {student.openPullRequests} open PR{student.openPullRequests === 1 ? "" : "s"}
                          {` · ${student.mergedPullRequests} merged PR${student.mergedPullRequests === 1 ? "" : "s"}`}
                        </p>
                      </CardContent>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </section>
          <AdditionalStudentsSection
            students={additionalOnlyStudents}
            studentPath={(studentId) => adminMentorStudentPath(mentor.id, studentId)}
            description="Students this mentor mentors independently, outside assigned organizations."
            emptyDescription="This mentor has no additional students."
          />
        </TabsContent>

        <TabsContent value="organizations" className="space-y-4">
          {monitoring.organizations.length === 0 ? (
            <EmptyState
              title="No organizations assigned"
              description="Assign an unassigned organization to this mentor."
            />
          ) : (
            monitoring.organizations.map((organization) => (
              <Card key={organization.organizationId}>
                <CardHeader>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <CardTitle>
                        <Link
                          className="underline-offset-4 hover:underline"
                          to={`/organizations/${organization.organizationId}`}
                        >
                          {organization.organizationName}
                        </Link>
                      </CardTitle>
                      <CardDescription>
                        {organization.studentCount} students · {organization.openPullRequests} open PRs ·{" "}
                        {organization.reviewedPullRequests} reviewed · {organization.pendingPullRequests} pending ·{" "}
                        {organization.mergedPullRequests} merged
                      </CardDescription>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setRemoveTarget({
                            organizationId: organization.organizationId,
                            name: organization.organizationName,
                          })
                        }
                      >
                        Remove assignment
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    {organization.noteCount} notes, {organization.meetingCount} meeting records,{" "}
                    {organization.goalsCreated} goals created, {organization.goalsCompleted} completed,{" "}
                    {organization.goalsPending} pending, {organization.goalsOverdue} overdue.
                    {organization.lastMentoringActivity
                      ? ` Last mentoring activity ${formatUtcDateTime(organization.lastMentoringActivity)}.`
                      : " No mentoring activity recorded yet."}
                  </p>
                </CardContent>
              </Card>
            ))
          )}

          <section className="space-y-3">
            <h3 className="text-lg font-medium">Assign an organization</h3>
            {unassigned.length === 0 ? (
              <p className="text-sm text-muted-foreground">No unassigned organizations currently have mapped activity.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Organization</TableHead>
                    <TableHead>Students</TableHead>
                    <TableHead>Open PRs</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {unassigned.map((organization) => (
                    <TableRow key={organization.organization_id}>
                      <TableCell>
                        <Link
                          className="underline-offset-4 hover:underline"
                          to={`/organizations/${organization.organization_id}`}
                        >
                          {organization.name}
                        </Link>
                      </TableCell>
                      <TableCell>{organization.student_count}</TableCell>
                      <TableCell>{organization.open_pull_requests}</TableCell>
                      <TableCell>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={!mentor.is_active || assigningId === organization.organization_id}
                          onClick={() => void handleAssign(organization.organization_id)}
                        >
                          Assign
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </section>
        </TabsContent>

        <TabsContent value="calendar" className="space-y-4">
          <WeeklyCalendar
            weekStart={weekStart}
            timeZone={DEFAULT_MEETING_TIMEZONE}
            meetings={meetings.filter((meeting) => {
              const day = zonedParts(meeting.start_at, DEFAULT_MEETING_TIMEZONE).isoDate
              return day >= weekStart && day < addCalendarDays(weekStart, 7)
            })}
            readOnly
            onPreviousWeek={() => setWeekStart((current) => addCalendarDays(current, -7))}
            onNextWeek={() => setWeekStart((current) => addCalendarDays(current, 7))}
            onToday={() => setWeekStart(startOfWeekMonday(zonedParts(new Date(), DEFAULT_MEETING_TIMEZONE).isoDate))}
            onSelectDate={(isoDate) => setWeekStart(startOfWeekMonday(isoDate))}
            onSelectMeeting={setSelectedMeeting}
          />
          <MeetingDetailDialog
            meeting={selectedMeeting}
            readOnly
            studentPath={
              selectedMeeting ? `/mentors/${mentor.id}/students/${selectedMeeting.student_id}` : null
            }
            onOpenChange={(open) => {
              if (!open) {
                setSelectedMeeting(null)
              }
            }}
          />
        </TabsContent>

        <TabsContent value="notes" className="space-y-4">
          <MentorRecentNotesGoals
            students={recentStudents}
            notes={notes}
            goals={goals}
            mentorId={mentor.id}
            mentorName={mentor.full_name}
            studentPath={(studentId) => adminMentorStudentPath(mentor.id, studentId)}
            noteAdminCommentsByNoteId={groupMentorNoteAdminCommentsByNoteId(liveAdminComments)}
            goalAdminCommentsByGoalId={groupMentorNoteAdminCommentsByGoalId(liveAdminComments)}
          />
        </TabsContent>

        <TabsContent value="history" className="space-y-3">
          {monitoring.assignmentHistory.length === 0 ? (
            <EmptyState
              title="No assignment history"
              description="Organization assignments and reassignments will appear here."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Organization</TableHead>
                  <TableHead>Assigned</TableHead>
                  <TableHead>Unassigned</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedHistory.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell>
                      <Link
                        className="underline-offset-4 hover:underline"
                        to={`/organizations/${row.organization_id}`}
                      >
                        {directoryById.get(row.organization_id)?.name ?? "Organization"}
                      </Link>
                    </TableCell>
                    <TableCell>{formatUtcDateTime(row.assigned_at)}</TableCell>
                    <TableCell>{row.unassigned_at ? formatUtcDateTime(row.unassigned_at) : "—"}</TableCell>
                    <TableCell>{row.is_active ? "Active" : "Closed"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {monitoring.assignmentHistory.length > historyPageSize ? (
            <PaginationBar
              page={safeHistoryPage}
              pageSize={historyPageSize}
              total={monitoring.assignmentHistory.length}
              onPageChange={setHistoryPage}
            />
          ) : null}
        </TabsContent>

      </Tabs>

      <MentorFormDialog
        open={formOpen}
        mode="edit"
        mentor={mentor}
        submitting={saving}
        error={formError}
        onOpenChange={setFormOpen}
        onSubmit={handleSave}
        onStatusAction={() => {
          setFormOpen(false)
          setStatusOpen(true)
        }}
      />
      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove organization assignment"
        description={
          removeTarget
            ? `${removeTarget.name} will become unassigned. The previous assignment stays in history.`
            : "This assignment will be removed."
        }
        confirmLabel="Remove assignment"
        submitting={removing}
        onOpenChange={(open) => {
          if (!open) {
            setRemoveTarget(null)
          }
        }}
        onConfirm={handleRemove}
      />
      <ConfirmDialog
        open={statusOpen}
        title={mentor.is_active ? "Deactivate mentor" : "Reactivate mentor"}
        description={
          mentor.is_active
            ? `${mentor.full_name} will lose access to the mentor workspace until reactivated.`
            : `${mentor.full_name} will be able to sign in again.`
        }
        confirmLabel={mentor.is_active ? "Deactivate" : "Reactivate"}
        confirmVariant={mentor.is_active ? "destructive" : "default"}
        submitting={statusSaving}
        onOpenChange={setStatusOpen}
        onConfirm={handleStatusChange}
      />
    </div>
  )
}
