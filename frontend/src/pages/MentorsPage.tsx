import { useState } from "react"
import { useNavigate } from "react-router-dom"

import { ActiveBadge } from "@/components/dashboard/StatusBadge"
import { EmptyState } from "@/components/layout/EmptyState"
import { ErrorState } from "@/components/layout/ErrorState"
import { GithubLink } from "@/components/layout/GithubLink"
import { LoadingBlock } from "@/components/layout/LoadingBlock"
import { PageHeader } from "@/components/layout/PageHeader"
import { PaginationBar } from "@/components/layout/PaginationBar"
import { AssignMentorDialog } from "@/components/mentors/AssignMentorDialog"
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import { MentorFormDialog } from "@/components/mentors/MentorFormDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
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
import {
  assignStudentsToMentor,
  listMentors,
  listUnassignedStudents,
  mentorStudentDisplayName,
  provisionMentor,
  setMentorActive,
  updateMentor,
} from "@/services/mentors"
import type { MentorFormValues, MentorProfile, UnassignedStudent } from "@/types/mentors"

export function MentorsPage() {
  const navigate = useNavigate()
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [formMode, setFormMode] = useState<"create" | "edit">("create")
  const [editing, setEditing] = useState<MentorProfile | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [statusTarget, setStatusTarget] = useState<MentorProfile | null>(null)
  const [statusSaving, setStatusSaving] = useState(false)
  const [assignStudent, setAssignStudent] = useState<UnassignedStudent | null>(null)
  const [assignError, setAssignError] = useState<string | null>(null)
  const [assigning, setAssigning] = useState(false)
  const [unassignedPage, setUnassignedPage] = useState(1)

  const state = useAsync(async () => {
    const [mentors, unassigned] = await Promise.all([listMentors(), listUnassignedStudents()])
    return { mentors, unassigned }
  }, "mentors-page")

  async function handleSave(values: MentorFormValues) {
    setSaving(true)
    setFormError(null)
    try {
      if (formMode === "create") {
        await provisionMentor(values)
        setNotice(`Invitation sent to ${values.email.trim()}. The mentor will set their own password.`)
      } else if (editing) {
        await updateMentor(editing.id, values)
        setNotice("Mentor details updated.")
      }
      setFormOpen(false)
      state.reload()
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Unable to save the mentor.")
    } finally {
      setSaving(false)
    }
  }

  async function handleStatusChange() {
    if (!statusTarget) {
      return
    }
    setStatusSaving(true)
    setActionError(null)
    try {
      await setMentorActive(statusTarget.id, !statusTarget.is_active)
      setNotice(
        statusTarget.is_active
          ? `${statusTarget.full_name} was deactivated.`
          : `${statusTarget.full_name} was reactivated.`,
      )
      setStatusTarget(null)
      state.reload()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to update mentor status.")
    } finally {
      setStatusSaving(false)
    }
  }

  async function handleAssign(mentorId: string) {
    if (!assignStudent) {
      return
    }
    setAssigning(true)
    setAssignError(null)
    try {
      await assignStudentsToMentor(mentorId, [assignStudent.id])
      setNotice(`${mentorStudentDisplayName(assignStudent)} was assigned.`)
      setAssignStudent(null)
      state.reload()
    } catch (caught) {
      setAssignError(caught instanceof Error ? caught.message : "Unable to assign the student.")
    } finally {
      setAssigning(false)
    }
  }

  if (state.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader title="Mentors" description="Loading mentor accounts and assignments." />
        <LoadingBlock />
      </div>
    )
  }

  if (state.status === "error" || !state.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Mentors" description="Manage mentors and student allocation." />
        <ErrorState message={state.error ?? "Unable to load mentors."} onRetry={state.reload} />
      </div>
    )
  }

  const unassignedPageSize = 20
  const safeUnassignedPage = Math.min(
    unassignedPage,
    pageCount(state.data.unassigned.length, unassignedPageSize),
  )
  const pagedUnassigned = paginate(state.data.unassigned, safeUnassignedPage, unassignedPageSize)

  return (
    <div className="space-y-8">
      <PageHeader
        title="Mentors"
        description="Invite mentors, manage account status, and assign students."
        actions={
          <Button
            onClick={() => {
              setFormMode("create")
              setEditing(null)
              setFormError(null)
              setFormOpen(true)
            }}
          >
            Add mentor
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
          <AlertTitle>Unable to update mentor</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      <section className="space-y-3">
        <h3 className="text-lg font-medium">Mentor directory</h3>
        {state.data.mentors.length === 0 ? (
          <EmptyState
            title="No mentors yet"
            description="Invite a mentor to create their account and start assigning students."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mentor</TableHead>
                <TableHead>GitHub username</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Students</TableHead>
                <TableHead>Created</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.data.mentors.map((mentor) => (
                <TableRow key={mentor.id}>
                  <TableCell>
                    <button
                      type="button"
                      className="text-left font-medium underline-offset-4 hover:underline"
                      onClick={() => navigate(`/mentors/${mentor.id}`)}
                    >
                      {mentor.full_name}
                    </button>
                  </TableCell>
                  <TableCell>
                    {mentor.github_username ? (
                      <GithubLink href={`https://github.com/${mentor.github_username}`}>
                        {mentor.github_username}
                      </GithubLink>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell>{mentor.email}</TableCell>
                  <TableCell>
                    <ActiveBadge active={mentor.is_active} />
                  </TableCell>
                  <TableCell>{mentor.assigned_student_count}</TableCell>
                  <TableCell>{formatUtcDate(mentor.created_at)}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/mentors/${mentor.id}`)}
                      >
                        View students
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setFormMode("edit")
                          setEditing(mentor)
                          setFormError(null)
                          setFormOpen(true)
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setActionError(null)
                          setStatusTarget(mentor)
                        }}
                      >
                        {mentor.is_active ? "Deactivate" : "Reactivate"}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-medium">Unassigned students</h3>
        {state.data.unassigned.length === 0 ? (
          <EmptyState
            title="No unassigned students"
            description="Every active student currently has a mentor."
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>GitHub username</TableHead>
                <TableHead>Cohort</TableHead>
                <TableHead>GitHub profile</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagedUnassigned.map((student) => (
                <TableRow key={student.id}>
                  <TableCell>{mentorStudentDisplayName(student)}</TableCell>
                  <TableCell>{student.github_username}</TableCell>
                  <TableCell>{student.cohorts?.name ?? "—"}</TableCell>
                  <TableCell>
                    <GithubLink href={student.profile_url ?? `https://github.com/${student.github_username}`}>
                      Profile
                    </GithubLink>
                  </TableCell>
                  <TableCell>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setAssignError(null)
                        setAssignStudent(student)
                      }}
                    >
                      Assign
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {state.data.unassigned.length > unassignedPageSize ? (
          <PaginationBar
            page={safeUnassignedPage}
            pageSize={unassignedPageSize}
            total={state.data.unassigned.length}
            onPageChange={setUnassignedPage}
          />
        ) : null}
      </section>

      <MentorFormDialog
        open={formOpen}
        mode={formMode}
        mentor={editing}
        submitting={saving}
        error={formError}
        onOpenChange={setFormOpen}
        onSubmit={handleSave}
      />
      <ConfirmDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.is_active ? "Deactivate mentor" : "Reactivate mentor"}
        description={
          statusTarget?.is_active
            ? `${statusTarget.full_name} will lose access to the mentor workspace until reactivated.`
            : `${statusTarget?.full_name ?? "This mentor"} will be able to sign in again.`
        }
        confirmLabel={statusTarget?.is_active ? "Deactivate" : "Reactivate"}
        confirmVariant={statusTarget?.is_active ? "destructive" : "default"}
        submitting={statusSaving}
        onOpenChange={(open) => {
          if (!open) {
            setStatusTarget(null)
          }
        }}
        onConfirm={handleStatusChange}
      />
      <AssignMentorDialog
        open={Boolean(assignStudent)}
        studentName={assignStudent ? mentorStudentDisplayName(assignStudent) : "this student"}
        mentors={state.data.mentors}
        submitting={assigning}
        error={assignError}
        onOpenChange={(open) => {
          if (!open) {
            setAssignStudent(null)
          }
        }}
        onSubmit={handleAssign}
      />
    </div>
  )
}
