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
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import { MentorFormDialog } from "@/components/mentors/MentorFormDialog"
import { MentorGoalsSection } from "@/components/mentors/MentorGoalsSection"
import { MentorMentoringHistory } from "@/components/mentors/MentorMentoringHistory"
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
import { loadAdminMentorOrganizationMonitoring } from "@/services/mentor-organization-workspace"
import { getMentor, setMentorActive, updateMentor } from "@/services/mentors"
import {
  assignOrganizationToMentor,
  listOrganizationDirectory,
  unassignOrganizationFromMentor,
} from "@/services/organizations"
import type { MentorFormValues } from "@/types/mentors"

export function MentorDetailPage() {
  const { mentorId } = useParams()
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
  const [expandedOrgId, setExpandedOrgId] = useState<string | null>(null)
  const [historyPage, setHistoryPage] = useState(1)

  const state = useAsync(async () => {
    if (!mentorId) {
      throw new Error("Mentor not found.")
    }
    const mentor = await getMentor(mentorId)
    if (!mentor) {
      throw new Error("Mentor not found.")
    }
    const [monitoring, directory] = await Promise.all([
      loadAdminMentorOrganizationMonitoring(mentor.id),
      listOrganizationDirectory(),
    ])
    return {
      mentor,
      monitoring,
      unassigned: directory.filter((row) => !row.mentor_id),
      directoryById: new Map(directory.map((row) => [row.organization_id, row])),
    }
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

  const { mentor, monitoring, unassigned, directoryById } = state.data
  const historyPageSize = 15
  const safeHistoryPage = Math.min(historyPage, pageCount(monitoring.assignmentHistory.length, historyPageSize))
  const pagedHistory = paginate(monitoring.assignmentHistory, safeHistoryPage, historyPageSize)
  const hasLegacyRecords =
    monitoring.legacyNotes.length > 0 || monitoring.legacyGoals.length > 0 || monitoring.legacyReviews.length > 0

  return (
    <div className="space-y-6">
      <PageHeader
        title={mentor.full_name}
        description="Monitor mentoring activity by assigned organization."
        actions={
          <>
            <Button variant="outline" onClick={() => setFormOpen(true)}>
              Edit
            </Button>
            <Button variant="outline" onClick={() => setStatusOpen(true)}>
              {mentor.is_active ? "Deactivate" : "Reactivate"}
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
          <TabsTrigger value="organizations">Organizations</TabsTrigger>
          <TabsTrigger value="history">Assignment history</TabsTrigger>
          <TabsTrigger value="legacy">Historical records</TabsTrigger>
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
              { label: "Assigned organizations", value: String(monitoring.assignedOrganizationCount) },
              { label: "Students", value: String(monitoring.uniqueStudentCount) },
              { label: "Open PRs", value: String(monitoring.openPullRequests) },
              { label: "Reviewed PRs", value: String(monitoring.reviewedPullRequests) },
              { label: "Pending PRs", value: String(monitoring.pendingPullRequests) },
              { label: "Merged PRs", value: String(monitoring.mergedPullRequests) },
              { label: "Notes", value: String(monitoring.noteCount) },
              { label: "Goals created", value: String(monitoring.goalCount) },
              { label: "Goals completed", value: String(monitoring.completedGoals) },
              { label: "Goals pending", value: String(monitoring.pendingGoals) },
              { label: "Goals overdue", value: String(monitoring.overdueGoals) },
            ]}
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
                          setExpandedOrgId((current) =>
                            current === organization.organizationId ? null : organization.organizationId,
                          )
                        }
                      >
                        {expandedOrgId === organization.organizationId ? "Hide students" : "Show students"}
                      </Button>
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
                  {expandedOrgId === organization.organizationId ? (
                    organization.students.length === 0 ? (
                      <EmptyState
                        title="No current activity"
                        description="No enrolled student currently has mapped contribution activity in this organization."
                      />
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Student</TableHead>
                            <TableHead>Open PRs</TableHead>
                            <TableHead>Reviewed</TableHead>
                            <TableHead>Pending</TableHead>
                            <TableHead>Merged PRs</TableHead>
                            <TableHead>Last activity</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {organization.students.map((student) => (
                            <TableRow key={student.studentId}>
                              <TableCell>
                                <Link
                                  className="underline-offset-4 hover:underline"
                                  to={`/students/${student.studentId}`}
                                >
                                  {student.studentName}
                                </Link>
                              </TableCell>
                              <TableCell>{student.openPullRequests}</TableCell>
                              <TableCell>{student.reviewedPullRequests}</TableCell>
                              <TableCell>{student.pendingPullRequests}</TableCell>
                              <TableCell>{student.mergedPullRequests}</TableCell>
                              <TableCell>{formatUtcDate(student.lastActivityAt)}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )
                  ) : null}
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

        <TabsContent value="legacy" className="space-y-4">
          <p className="text-sm text-muted-foreground">
            These records were stored before organization-specific mentoring and could not be mapped confidently.
            They remain visible for administrator review.
          </p>
          {!hasLegacyRecords ? (
            <EmptyState
              title="No historical records requiring review"
              description="Unscoped notes, goals, and pull request reviews will appear here when they exist."
            />
          ) : (
            <>
              {monitoring.legacyReviews.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Unscoped pull request reviews</CardTitle>
                    <CardDescription>
                      {monitoring.legacyReviews.length} review records have no organization context.
                    </CardDescription>
                  </CardHeader>
                </Card>
              ) : null}
              {monitoring.legacyGoals.length > 0 || monitoring.legacyNotes.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Unscoped notes and goals</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <MentorGoalsSection
                      goals={monitoring.legacyGoals}
                      mentorId={mentor.id}
                      studentId={monitoring.legacyGoals[0]?.student_id ?? monitoring.legacyNotes[0]?.student_id ?? ""}
                    />
                    <MentorMentoringHistory
                      notes={monitoring.legacyNotes}
                      mentorId={mentor.id}
                      studentId={monitoring.legacyNotes[0]?.student_id ?? monitoring.legacyGoals[0]?.student_id ?? ""}
                      authorName={mentor.full_name}
                    />
                  </CardContent>
                </Card>
              ) : null}
            </>
          )}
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
