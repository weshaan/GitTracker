import { useMemo, useState } from "react"

import { EmptyState } from "@/components/layout/EmptyState"
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import { MentorGoalFormDialog, type MentorGoalFormValues } from "@/components/mentors/MentorGoalFormDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatUtcDate, formatUtcDateTime } from "@/lib/dates"
import {
  GOAL_STATUS_OPTIONS,
  filterGoalsByStatus,
  goalPriorityLabel,
  goalStatusLabel,
  isGoalOverdue,
  type GoalStatusFilter,
} from "@/lib/mentor-mentoring"
import {
  createMentorStudentGoal,
  deleteMentorStudentGoal,
  updateMentorStudentGoal,
} from "@/services/mentor-mentoring"
import type { MentorGoalStatus, MentorStudentGoal } from "@/types/database"

function statusBadgeVariant(status: MentorGoalStatus): "default" | "secondary" | "outline" {
  if (status === "completed") {
    return "default"
  }
  if (status === "cancelled") {
    return "outline"
  }
  return "secondary"
}

export function MentorGoalsSection({
  goals,
  mentorId,
  studentId,
  organizationId,
  canEdit = false,
  onChanged,
  sectionId = "goals",
}: {
  goals: MentorStudentGoal[]
  mentorId: string
  studentId: string
  organizationId?: string | null
  canEdit?: boolean
  onChanged?: () => void
  sectionId?: string
}) {
  const [filter, setFilter] = useState<GoalStatusFilter>("all")
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<MentorStudentGoal | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<MentorStudentGoal | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const visible = useMemo(() => filterGoalsByStatus(goals, filter), [filter, goals])

  async function handleSave(values: MentorGoalFormValues) {
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await updateMentorStudentGoal(editing.id, values)
        setNotice("Goal updated.")
      } else {
        if (!organizationId) {
          throw new Error("Goals require an organization.")
        }
        await createMentorStudentGoal({
          mentorId,
          studentId,
          organizationId,
          ...values,
        })
        setNotice("Goal added.")
      }
      setFormOpen(false)
      setEditing(null)
      onChanged?.()
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Unable to save the goal.")
    } finally {
      setSaving(false)
    }
  }

  async function handleStatusChange(goal: MentorStudentGoal, status: MentorGoalStatus) {
    setActionError(null)
    try {
      await updateMentorStudentGoal(goal.id, {
        title: goal.title,
        description: goal.description ?? "",
        status,
        priority: goal.priority,
        dueDate: goal.due_date ?? "",
      })
      setNotice(status === "completed" ? "Goal marked completed." : "Goal status updated.")
      onChanged?.()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to update the goal.")
    }
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return
    }
    setDeleting(true)
    setActionError(null)
    try {
      await deleteMentorStudentGoal(deleteTarget.id)
      setNotice("Goal deleted.")
      setDeleteTarget(null)
      onChanged?.()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to delete the goal.")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section id={sectionId} className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold">Goals</h3>
          <p className="text-sm text-muted-foreground">Next steps for this student, with status, priority, and optional deadlines.</p>
        </div>
        {canEdit ? (
          <Button
            type="button"
            onClick={() => {
              setEditing(null)
              setFormError(null)
              setFormOpen(true)
            }}
          >
            Add goal
          </Button>
        ) : null}
      </div>
      {notice ? (
        <Alert>
          <AlertTitle>Saved</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      {actionError ? (
        <Alert variant="destructive">
          <AlertTitle>Unable to update goals</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant={filter === "all" ? "default" : "outline"}
          onClick={() => setFilter("all")}
        >
          All
        </Button>
        {GOAL_STATUS_OPTIONS.map((option) => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            variant={filter === option.value ? "default" : "outline"}
            onClick={() => setFilter(option.value)}
          >
            {option.label}
          </Button>
        ))}
      </div>
      {visible.length === 0 ? (
        <EmptyState
          title="No goals yet"
          description={
            goals.length === 0
              ? "Add a goal to track the next step for this student."
              : "No goals match the current status filter."
          }
        />
      ) : (
        <ul className="space-y-3">
          {visible.map((goal) => {
            const overdue = isGoalOverdue(goal)
            return (
              <li key={goal.id} className="rounded-lg border p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{goal.title}</p>
                      <Badge variant={statusBadgeVariant(goal.status)}>{goalStatusLabel(goal.status)}</Badge>
                      <Badge variant={goal.priority === "high" ? "destructive" : "outline"}>
                        {goalPriorityLabel(goal.priority)}
                      </Badge>
                      {overdue ? <Badge variant="destructive">Overdue</Badge> : null}
                    </div>
                    {goal.description ? <p className="text-sm text-muted-foreground">{goal.description}</p> : null}
                    <p className="text-xs text-muted-foreground">
                      Due {formatUtcDate(goal.due_date)}
                      {goal.completed_at ? ` · Completed ${formatUtcDateTime(goal.completed_at)}` : ""}
                    </p>
                  </div>
                  {canEdit ? (
                    <div className="flex flex-wrap gap-2">
                      {goal.status !== "completed" ? (
                        <Button type="button" size="sm" variant="outline" onClick={() => void handleStatusChange(goal, "completed")}>
                          Mark completed
                        </Button>
                      ) : (
                        <Button type="button" size="sm" variant="outline" onClick={() => void handleStatusChange(goal, "in_progress")}>
                          Reopen
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditing(goal)
                          setFormError(null)
                          setFormOpen(true)
                        }}
                      >
                        Edit
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => setDeleteTarget(goal)}>
                        Delete
                      </Button>
                    </div>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <MentorGoalFormDialog
        open={formOpen}
        goal={editing}
        submitting={saving}
        error={formError}
        onOpenChange={(open) => {
          setFormOpen(open)
          if (!open) {
            setEditing(null)
          }
        }}
        onSubmit={handleSave}
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete goal"
        description="This goal will be removed from the student record."
        confirmLabel="Delete goal"
        submitting={deleting}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
          }
        }}
        onConfirm={handleDelete}
      />
    </section>
  )
}
