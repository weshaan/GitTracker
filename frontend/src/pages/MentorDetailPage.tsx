import { useState } from "react"
import { Link, useParams } from "react-router-dom"

import { MetricCards } from "@/components/dashboard/MetricCards"
import { ActiveBadge } from "@/components/dashboard/StatusBadge"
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
import { MentorPullRequestList } from "@/components/mentors/MentorPullRequestList"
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
import { useAsync } from "@/hooks/useAsync"
import { formatUtcDate } from "@/lib/dates"
import { pageCount, paginate } from "@/lib/pagination"
import { loadMentorMentoringRecords, loadMentorReviewProgress } from "@/services/mentor-workspace"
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

  const state = useAsync(async () => {
    if (!mentorId) {
      throw new Error("Mentor not found.")
    }
    const mentor = await getMentor(mentorId)
    if (!mentor) {
      throw new Error("Mentor not found.")
    }
    const students = await listAssignedStudents(mentor.id)
    const [unassigned, reviewProgress, mentoringRecords] = await Promise.all([
      listUnassignedStudents(),
      loadMentorReviewProgress(mentor.id, students),
      loadMentorMentoringRecords(mentor.id, students),
    ])
    return { mentor, students, unassigned, reviewProgress, mentoringRecords }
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

  const { mentor, students, unassigned, reviewProgress, mentoringRecords } = state.data
  const studentPageSize = 20
  const reviewPageSize = 5
  const recordPageSize = 5
  const safeStudentPage = Math.min(studentPage, pageCount(students.length, studentPageSize))
  const safeReviewPage = Math.min(reviewPage, pageCount(reviewProgress.students.length, reviewPageSize))
  const safeRecordPage = Math.min(recordPage, pageCount(mentoringRecords.length, recordPageSize))
  const pagedStudents = paginate(students, safeStudentPage, studentPageSize)
  const pagedReviewStudents = paginate(reviewProgress.students, safeReviewPage, reviewPageSize)
  const pagedMentoringRecords = paginate(mentoringRecords, safeRecordPage, recordPageSize)

  return (
    <div className="space-y-6">
      <PageHeader
        title={mentor.full_name}
        description="Review mentor details and manage assigned students."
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
          { label: "Open pull requests", value: String(reviewProgress.reviewSummary.openPullRequests) },
          { label: "Reviewed PRs", value: String(reviewProgress.reviewSummary.reviewedPullRequests) },
          { label: "Pending PRs", value: String(reviewProgress.reviewSummary.pendingPullRequests) },
          {
            label: "Review completion",
            value:
              reviewProgress.reviewSummary.completionPercent === null
                ? "—"
                : `${reviewProgress.reviewSummary.completionPercent}%`,
            hint: "Share of open pull requests marked reviewed",
          },
        ]}
      />

      <section className="space-y-3">
        <h3 className="text-lg font-medium">Assigned students</h3>
        {students.length === 0 ? (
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
                <TableHead>Cohort</TableHead>
                <TableHead>Assigned</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedStudents.map((student) => (
                <TableRow key={student.assignment_id}>
                  <TableCell>
                    <Link to={`/students/${student.id}`} className="underline-offset-4 hover:underline">
                      {mentorStudentDisplayName(student)}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <GithubLink href={student.profile_url ?? `https://github.com/${student.github_username}`}>
                      {student.github_username}
                    </GithubLink>
                  </TableCell>
                  <TableCell>{student.cohorts?.name ?? "—"}</TableCell>
                  <TableCell>{formatUtcDate(student.assigned_at)}</TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => setRemoveTarget(student)}>
                      Remove
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {students.length > studentPageSize ? (
          <PaginationBar
            page={safeStudentPage}
            pageSize={studentPageSize}
            total={students.length}
            onPageChange={setStudentPage}
          />
        ) : null}
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-lg font-medium">Pull request reviews</h3>
          <p className="text-sm text-muted-foreground">
            Review status for pull requests belonging to students currently assigned to this mentor.
          </p>
        </div>
        {reviewProgress.students.length === 0 ? (
          <EmptyState
            title="No assigned students"
            description="Assign students to inspect their pull request review status."
          />
        ) : (
          pagedReviewStudents.map((entry) => (
            <Card key={entry.student.id}>
              <CardHeader>
                <CardTitle>{mentorStudentDisplayName(entry.student)}</CardTitle>
                <CardDescription>
                  {entry.reviewSummary.reviewedPullRequests} reviewed, {entry.reviewSummary.pendingPullRequests} pending
                  among {entry.reviewSummary.openPullRequests} open pull requests.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <MentorPullRequestList
                  pullRequests={entry.pullRequests}
                  sectionId={`student-prs-${entry.student.id}`}
                />
              </CardContent>
            </Card>
          ))
        )}
        {reviewProgress.students.length > reviewPageSize ? (
          <PaginationBar
            page={safeReviewPage}
            pageSize={reviewPageSize}
            total={reviewProgress.students.length}
            onPageChange={setReviewPage}
          />
        ) : null}
      </section>

      <section className="space-y-4">
        <div>
          <h3 className="text-lg font-medium">Mentoring records</h3>
          <p className="text-sm text-muted-foreground">
            Notes and goals written by this mentor. Records stay with the mentor who wrote them after a student is reassigned.
          </p>
        </div>
        {mentoringRecords.length === 0 ? (
          <EmptyState
            title="No assigned students"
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
      </section>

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
