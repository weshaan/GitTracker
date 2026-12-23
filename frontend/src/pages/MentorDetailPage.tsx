import { useState } from "react"
import { Link, useParams } from "react-router-dom"

import { MetricCards } from "@/components/dashboard/MetricCards"
import { ActiveBadge } from "@/components/dashboard/StatusBadge"
import { FilterSelect } from "@/components/filters/FilterSelect"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { GithubLink } from "@/components/layout/GithubLink"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { PaginationBar } from "@/components/layout/PaginationBar"
import { AssignStudentsDialog } from "@/components/mentors/AssignStudentsDialog"
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import { MentorFormDialog } from "@/components/mentors/MentorFormDialog"
import { MentorGoalsSection } from "@/components/mentors/MentorGoalsSection"
import { MentorMentoringHistory } from "@/components/mentors/MentorMentoringHistory"
import { MentorMentoringSummary } from "@/components/mentors/MentorMentoringSummary"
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
import { useAsync } from "@/hooks/useAsync"
import { formatUtcDate, formatUtcDateTime } from "@/lib/dates"
import { pageCount, paginate } from "@/lib/pagination"
import {
  loadMentorMentoringRecords,
  loadMentorMonitoring,
  loadMentorReviewProgress,
} from "@/services/mentor-workspace"
import {
  assignStudentsToMentor,
  getMentor,
  listAssignedStudents,
  listUnassignedStudents,
  mentorStudentDisplayName,
  setMentorActive,
  unassignStudent,
  updateMentor,
} from "@/services/mentors"
import type { AssignedStudent, MentorFormValues } from "@/types/mentors"

export function MentorDetailPage() {
  const { mentorId } = useParams()
  const [notice, setNotice] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)
  const [assignError, setAssignError] = useState<string | null>(null)
  const [assigning, setAssigning] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<AssignedStudent | null>(null)
  const [removing, setRemoving] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [statusSaving, setStatusSaving] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [studentPage, setStudentPage] = useState(1)
  const [reviewPage, setReviewPage] = useState(1)
  const [recordPage, setRecordPage] = useState(1)
  const [timelinePage, setTimelinePage] = useState(1)
  const [reviewFilter, setReviewFilter] = useState<"all" | "reviewed" | "pending" | "open" | "merged" | "closed">("all")

  const state = useAsync(async () => {
    if (!mentorId) {
      throw new Error("Mentor not found.")
    }
    const mentor = await getMentor(mentorId)
    if (!mentor) {
      throw new Error("Mentor not found.")
    }
    const students = await listAssignedStudents(mentor.id)
    const [unassigned, reviewProgress, mentoringRecords, monitoring] = await Promise.all([
      listUnassignedStudents(),
      loadMentorReviewProgress(mentor.id, students),
      loadMentorMentoringRecords(mentor.id, students),
      loadMentorMonitoring(mentor.id, students),
    ])
    return { mentor, unassigned, reviewProgress, mentoringRecords, monitoring }
  }, mentorId ?? "missing-mentor")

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

  async function handleAssign(studentIds: string[]) {
    if (!state.data) {
      return
    }
    setAssigning(true)
    setAssignError(null)
    try {
      await assignStudentsToMentor(state.data.mentor.id, studentIds)
      setNotice(
        studentIds.length === 1
          ? "Student assigned."
          : `${studentIds.length} students assigned.`,
      )
      setAssignOpen(false)
      state.reload()
    } catch (caught) {
      setAssignError(caught instanceof Error ? caught.message : "Unable to assign students.")
    } finally {
      setAssigning(false)
    }
  }

  async function handleRemove() {
    if (!removeTarget) {
      return
    }
    setRemoving(true)
    setActionError(null)
    try {
      await unassignStudent(removeTarget.id)
      setNotice(`${mentorStudentDisplayName(removeTarget)} was unassigned.`)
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

  const { mentor, unassigned, reviewProgress, mentoringRecords, monitoring } = state.data
  const studentPageSize = 20
  const reviewPageSize = 10
  const recordPageSize = 5
  const timelinePageSize = 15
  const filteredReviews = monitoring.reviews.filter((row) => {
    if (reviewFilter === "reviewed") return row.reviewed
    if (reviewFilter === "pending") return !row.reviewed
    if (reviewFilter === "open" || reviewFilter === "merged" || reviewFilter === "closed") {
      return row.state === reviewFilter
    }
    return true
  })
  const safeStudentPage = Math.min(studentPage, pageCount(monitoring.students.length, studentPageSize))
  const safeReviewPage = Math.min(reviewPage, pageCount(filteredReviews.length, reviewPageSize))
  const safeRecordPage = Math.min(recordPage, pageCount(mentoringRecords.length, recordPageSize))
  const safeTimelinePage = Math.min(timelinePage, pageCount(monitoring.timeline.length, timelinePageSize))
  const pagedStudents = paginate(monitoring.students, safeStudentPage, studentPageSize)
  const pagedReviews = paginate(filteredReviews, safeReviewPage, reviewPageSize)
  const pagedMentoringRecords = paginate(mentoringRecords, safeRecordPage, recordPageSize)
  const pagedTimeline = paginate(monitoring.timeline, safeTimelinePage, timelinePageSize)

  return (
    <div className="space-y-6">
      <PageHeader
        title={mentor.full_name}
        description="Monitor mentoring activity and manage assigned students."
        actions={
          <>
            <Button variant="outline" onClick={() => setFormOpen(true)}>
              Edit
            </Button>
            <Button variant="outline" onClick={() => setStatusOpen(true)}>
              {mentor.is_active ? "Deactivate" : "Reactivate"}
            </Button>
            <Button onClick={() => setAssignOpen(true)} disabled={!mentor.is_active}>
              Assign students
            </Button>
          </>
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

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="students">Assigned students</TabsTrigger>
          <TabsTrigger value="reviews">PR reviews</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
          <TabsTrigger value="health">Health</TabsTrigger>
          <TabsTrigger value="records">Records</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Mentor information</CardTitle>
              <CardDescription>Account details stored for this mentor.</CardDescription>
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
              { label: "Assigned students", value: String(reviewProgress.assignedStudentCount) },
              { label: "Assigned student PRs", value: String(monitoring.totalAssignedPullRequests) },
              { label: "Reviewed PRs", value: String(reviewProgress.reviewSummary.reviewedPullRequests) },
              { label: "Pending PRs", value: String(reviewProgress.reviewSummary.pendingPullRequests) },
              {
                label: "Review completion",
                value:
                  reviewProgress.reviewSummary.completionPercent === null
                    ? "—"
                    : `${reviewProgress.reviewSummary.completionPercent}%`,
                hint: "Share of open pull requests marked reviewed by this mentor",
              },
              { label: "Notes", value: String(monitoring.noteCount) },
              { label: "Goals created", value: String(monitoring.goalCount) },
              { label: "Goals completed", value: String(monitoring.completedGoals) },
              { label: "Goals pending", value: String(monitoring.pendingGoals) },
              { label: "Goals overdue", value: String(monitoring.overdueGoals) },
            ]}
          />
        </TabsContent>

        <TabsContent value="students" className="space-y-3">
          {monitoring.students.length === 0 ? (
            <EmptyState
              title="No students assigned"
              description="Assign unassigned students to this mentor."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>GitHub username</TableHead>
                  <TableHead>Open PRs</TableHead>
                  <TableHead>Reviewed PRs</TableHead>
                  <TableHead>Pending PRs</TableHead>
                  <TableHead>Recent activity</TableHead>
                  <TableHead>Last mentoring update</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedStudents.map((row) => (
                  <TableRow key={row.student.assignment_id}>
                    <TableCell>
                      <Link to={`/students/${row.student.id}`} className="underline-offset-4 hover:underline">
                        {mentorStudentDisplayName(row.student)}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <GithubLink href={row.student.profile_url ?? `https://github.com/${row.student.github_username}`}>
                        {row.student.github_username}
                      </GithubLink>
                    </TableCell>
                    <TableCell>{row.openPullRequests}</TableCell>
                    <TableCell>{row.reviewedPullRequests}</TableCell>
                    <TableCell>{row.pendingPullRequests}</TableCell>
                    <TableCell>{formatUtcDate(row.lastActivityAt)}</TableCell>
                    <TableCell>{row.lastMentoringUpdate ? formatUtcDate(row.lastMentoringUpdate) : "—"}</TableCell>
                    <TableCell>
                      <Button variant="outline" size="sm" onClick={() => setRemoveTarget(row.student)}>
                        Remove
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {monitoring.students.length > studentPageSize ? (
            <PaginationBar
              page={safeStudentPage}
              pageSize={studentPageSize}
              total={monitoring.students.length}
              onPageChange={setStudentPage}
            />
          ) : null}
        </TabsContent>

        <TabsContent value="reviews" className="space-y-3">
          <p className="text-sm text-muted-foreground">
            These are mentor-recorded review statuses, not verified GitHub reviews.
          </p>
          <FilterSelect
            label="Review filter"
            value={reviewFilter}
            onChange={(value) => {
              setReviewFilter(value as typeof reviewFilter)
              setReviewPage(1)
            }}
            options={[
              { value: "all", label: "All" },
              { value: "reviewed", label: "Reviewed" },
              { value: "pending", label: "Pending" },
              { value: "open", label: "Open" },
              { value: "merged", label: "Merged" },
              { value: "closed", label: "Closed" },
            ]}
          />
          {filteredReviews.length === 0 ? (
            <EmptyState
              title="No pull requests"
              description="No assigned-student pull requests match the current filter."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pull request</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Repository</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Mentor status</TableHead>
                  <TableHead>Status changed</TableHead>
                  <TableHead>GitHub</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedReviews.map((row) => (
                  <TableRow key={row.pullRequestId}>
                    <TableCell>
                      #{row.number} {row.title}
                    </TableCell>
                    <TableCell>
                      <Link to={`/students/${row.studentId}`} className="underline-offset-4 hover:underline">
                        {row.studentName}
                      </Link>
                    </TableCell>
                    <TableCell>{row.repository}</TableCell>
                    <TableCell>{row.state}</TableCell>
                    <TableCell>{row.reviewed ? "Reviewed" : "Pending"}</TableCell>
                    <TableCell>{row.statusChangedAt ? formatUtcDateTime(row.statusChangedAt) : "—"}</TableCell>
                    <TableCell>
                      <GithubLink href={row.htmlUrl}>Open</GithubLink>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {filteredReviews.length > reviewPageSize ? (
            <PaginationBar
              page={safeReviewPage}
              pageSize={reviewPageSize}
              total={filteredReviews.length}
              onPageChange={setReviewPage}
            />
          ) : null}
        </TabsContent>

        <TabsContent value="timeline" className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Chronological mentoring activity from stored notes, goals, review events, and assignment history.
          </p>
          {monitoring.timeline.length === 0 ? (
            <EmptyState
              title="No mentoring activity"
              description="Notes, goals, review changes, and assignment history will appear here when they are recorded."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Activity</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Time</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pagedTimeline.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell>{event.studentName}</TableCell>
                    <TableCell>{event.activityType}</TableCell>
                    <TableCell className="max-w-sm truncate">{event.description}</TableCell>
                    <TableCell>{formatUtcDateTime(event.occurredAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {monitoring.timeline.length > timelinePageSize ? (
            <PaginationBar
              page={safeTimelinePage}
              pageSize={timelinePageSize}
              total={monitoring.timeline.length}
              onPageChange={setTimelinePage}
            />
          ) : null}
        </TabsContent>

        <TabsContent value="health" className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Informational indicators only. These numbers are not a performance score or ranking.
          </p>
          <Card>
            <CardHeader>
              <CardTitle>Students with no mentoring update in 7 days</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {monitoring.health.studentsWithoutRecentUpdate.length === 0 ? (
                <p className="text-muted-foreground">Every assigned student has a recent mentoring update.</p>
              ) : (
                monitoring.health.studentsWithoutRecentUpdate.map((item) => (
                  <p key={item.studentId}>
                    {item.studentName}
                    {item.lastUpdateAt ? ` · last update ${formatUtcDate(item.lastUpdateAt)}` : " · no mentoring update yet"}
                  </p>
                ))
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Overdue goals</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {monitoring.health.overdueGoals.length === 0 ? (
                <p className="text-muted-foreground">No open goals are overdue.</p>
              ) : (
                monitoring.health.overdueGoals.map((item) => (
                  <p key={item.goalId}>
                    {item.studentName} · {item.title} · due {item.dueDate}
                  </p>
                ))
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Students with several pending PRs</CardTitle>
              <CardDescription>Assigned students with 3 or more open pull requests still pending mentor review.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {monitoring.health.studentsWithPendingPrs.length === 0 ? (
                <p className="text-muted-foreground">No assigned student currently has several pending pull requests.</p>
              ) : (
                monitoring.health.studentsWithPendingPrs.map((item) => (
                  <p key={item.studentId}>
                    {item.studentName} · {item.pendingPullRequests} pending
                  </p>
                ))
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Students without a recent note or meeting record</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {monitoring.health.studentsWithoutRecentNote.length === 0 ? (
                <p className="text-muted-foreground">Every assigned student has a note from the last 7 days.</p>
              ) : (
                monitoring.health.studentsWithoutRecentNote.map((item) => (
                  <p key={item.studentId}>
                    {item.studentName}
                    {item.lastNoteAt ? ` · last note ${formatUtcDate(item.lastNoteAt)}` : " · no notes yet"}
                  </p>
                ))
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Recent mentor activity</CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {monitoring.health.mentorHasRecentActivity
                ? "This mentor has recorded mentoring activity in the last 7 days."
                : "This mentor has no recorded mentoring activity in the last 7 days."}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="records" className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Notes and goals written by this mentor. Records stay with the mentor who wrote them after a student is reassigned.
          </p>
          {mentoringRecords.length === 0 ? (
            <EmptyState
              title="No mentoring records"
              description="Assign students to inspect their mentoring notes and goals."
            />
          ) : (
            pagedMentoringRecords.map((entry) => (
              <Card key={entry.student.id}>
                <CardHeader>
                  <CardTitle>{mentorStudentDisplayName(entry.student)}</CardTitle>
                  <CardDescription>
                    {entry.summary.totalNotes} notes, {entry.summary.totalGoals} goals, {entry.summary.overdueGoals} overdue.
                    {entry.currentlyAssigned ? "" : " Previously assigned."}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <MentorMentoringSummary summary={entry.summary} />
                  <MentorGoalsSection
                    goals={entry.goals}
                    mentorId={mentor.id}
                    studentId={entry.student.id}
                    sectionId={`student-goals-${entry.student.id}`}
                  />
                  <MentorMentoringHistory
                    notes={entry.notes}
                    mentorId={mentor.id}
                    studentId={entry.student.id}
                    authorName={mentor.full_name}
                    sectionId={`student-notes-${entry.student.id}`}
                  />
                </CardContent>
              </Card>
            ))
          )}
          {mentoringRecords.length > recordPageSize ? (
            <PaginationBar
              page={safeRecordPage}
              pageSize={recordPageSize}
              total={mentoringRecords.length}
              onPageChange={setRecordPage}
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
      />
      <AssignStudentsDialog
        open={assignOpen}
        mentorName={mentor.full_name}
        students={unassigned}
        submitting={assigning}
        error={assignError}
        onOpenChange={setAssignOpen}
        onSubmit={handleAssign}
      />
      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove assignment"
        description={
          removeTarget
            ? `${mentorStudentDisplayName(removeTarget)} will become unassigned. The previous assignment stays in history.`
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
