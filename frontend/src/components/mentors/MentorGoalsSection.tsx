import { useMemo, useState } from "react"

import { FilterSelect } from "@/components/filters/FilterSelect"
import { DeletedRecordOverlay } from "@/components/layout/DeletedRecordOverlay"
import { EmptyState } from "@/components/layout/EmptyState"
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import { MentorGoalFormDialog, type MentorGoalFormValues } from "@/components/mentors/MentorGoalFormDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { useDeletedRecordNotice } from "@/hooks/useDeletedRecordNotice"
import {
  GOAL_STATUS_OPTIONS,
  filterGoalsByStatus,
  type GoalStatusFilter,
} from "@/lib/mentor-mentoring"
import {
  createMentorStudentGoal,
  deleteMentorStudentGoal,
  updateMentorStudentGoal,
} from "@/services/mentor-mentoring"
import { MentoringRecordBoardCard } from "@/components/mentors/MentoringRecordBoardCard"
import { MentoringRecordCommentMark } from "@/components/mentors/MentoringRecordCommentMark"
import { MentoringRecordInfoButton } from "@/components/mentors/MentoringRecordInfoButton"
import { MentoringRecordLegendHint } from "@/components/mentors/MentoringRecordLegendHint"
import { MentoringRecordInfoDialog } from "@/components/mentors/MentoringRecordInfoDialog"
import { mentorDisplayName, mentoringRecordMentorLabel } from "@/lib/mentor-author-names"
import { goalRecordControlAccent, goalRecordHeaderClass } from "@/lib/mentoring-record-accent"
import { MENTORING_GOAL_LEGEND } from "@/lib/mentoring-record-icon-data"
import { GoalRecordTitleMark } from "@/lib/mentoring-record-icons"
import {
  applyMentorNoteAdminCommentPatches,
  flattenMentorNoteAdminComments,
  groupMentorNoteAdminCommentsByGoalId,
  mentoringRecordCommentHighlight,
} from "@/lib/mentor-note-admin-comments"
import type { MentorGoalStatus, MentorNoteAdminComment, MentorStudentGoal } from "@/types/database"

const STATUS_FILTERS: Array<{ value: GoalStatusFilter; label: string }> = [
  { value: "all", label: "All goals" },
  ...GOAL_STATUS_OPTIONS,
]
const BOARD_PREVIEW_COUNT = 3

export function MentorGoalsSection({
  goals,
  mentorId,
  studentId,
  organizationId,
  canEdit = false,
  onChanged,
  sectionId = "goals",
  authorNames,
  authorName,
  emptyDescription,
  goalAdminCommentsByGoalId = {},
  currentUserId,
  canAdminCommentOnGoals = false,
  canMentorAcknowledgeComments = false,
  onGoalCommentsChanged,
  adminCommentAuthorName,
  initialOpenGoalId,
  onDeepLinkConsumed,
}: {
  goals: MentorStudentGoal[]
  mentorId?: string
  studentId: string
  organizationId?: string | null
  canEdit?: boolean
  onChanged?: () => void
  sectionId?: string
  authorNames?: Record<string, string>
  authorName?: string
  emptyDescription?: string
  goalAdminCommentsByGoalId?: Record<string, MentorNoteAdminComment[]>
  currentUserId?: string | null
  canAdminCommentOnGoals?: boolean
  canMentorAcknowledgeComments?: boolean
  onGoalCommentsChanged?: () => void
  adminCommentAuthorName?: string
  initialOpenGoalId?: string | null
  onDeepLinkConsumed?: () => void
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
  const [expanded, setExpanded] = useState(false)
  const [infoDialogGoalId, setInfoDialogGoalId] = useState<string | null>(null)
  const [savedComments, setSavedComments] = useState<MentorNoteAdminComment[]>([])
  const [deletedCommentIds, setDeletedCommentIds] = useState<string[]>([])
  const mergedGoalAdminCommentsByGoalId = useMemo(
    () =>
      groupMentorNoteAdminCommentsByGoalId(
        applyMentorNoteAdminCommentPatches(
          flattenMentorNoteAdminComments(goalAdminCommentsByGoalId),
          savedComments,
          deletedCommentIds,
        ),
      ),
    [deletedCommentIds, goalAdminCommentsByGoalId, savedComments],
  )
  const deepLinkedGoalId =
    initialOpenGoalId && goals.some((goal) => goal.id === initialOpenGoalId)
      ? initialOpenGoalId
      : null
  const missingDeepLinkedGoal = Boolean(
    initialOpenGoalId && !goals.some((goal) => goal.id === initialOpenGoalId),
  )
  useDeletedRecordNotice(missingDeepLinkedGoal, onDeepLinkConsumed)
  const openGoalId = infoDialogGoalId ?? deepLinkedGoalId

  const visible = useMemo(() => filterGoalsByStatus(goals, filter), [filter, goals])
  const shown = expanded || Boolean(deepLinkedGoalId) ? visible : visible.slice(0, BOARD_PREVIEW_COUNT)
  const infoDialogGoal = openGoalId ? goals.find((goal) => goal.id === openGoalId) ?? null : null
  const infoDialogMentorLabel = infoDialogGoal
    ? mentoringRecordMentorLabel(infoDialogGoal.mentor_id, {
        authorNames,
        authorName,
        contextMentorId: mentorId,
      })
    : mentorDisplayName({})

  async function handleSave(values: MentorGoalFormValues) {
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await updateMentorStudentGoal(editing.id, values)
        setNotice("Goal updated.")
      } else {
        if (!mentorId) {
          throw new Error("Goals require a mentor.")
        }
        if (organizationId === undefined) {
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-1.5">
          <h3 className="text-lg font-semibold">Goals</h3>
          <MentoringRecordLegendHint entries={MENTORING_GOAL_LEGEND} heading="Goal card icons" />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <FilterSelect
            label="Status"
            value={filter}
            options={STATUS_FILTERS}
            onChange={(value) => {
              setFilter(value as GoalStatusFilter)
              setExpanded(false)
            }}
          />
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
      </div>
      <DeletedRecordOverlay message={missingDeepLinkedGoal ? "Goal has been deleted." : null} />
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
      {visible.length === 0 ? (
        <EmptyState
          title="No goals yet"
          description={
            goals.length === 0
              ? (emptyDescription ?? "Add a goal to track the next step for this student.")
              : "No goals match the current status filter."
          }
        />
      ) : (
        <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((goal) => {
            const accent = goalRecordControlAccent(goal)
            return (
            <MentoringRecordBoardCard
              key={goal.id}
              title={goal.title}
              titleIcon={<GoalRecordTitleMark goal={goal} />}
              headerClassName={goalRecordHeaderClass(goal)}
              infoButton={
                <div className="flex items-center gap-0.5">
                  <MentoringRecordCommentMark
                    commentCount={(mergedGoalAdminCommentsByGoalId[goal.id] ?? []).length}
                    className={accent.iconClassName}
                  />
                  <MentoringRecordInfoButton
                    active={openGoalId === goal.id}
                    highlight={mentoringRecordCommentHighlight(mergedGoalAdminCommentsByGoalId[goal.id] ?? [], {
                      pendingOnly: canMentorAcknowledgeComments,
                    })}
                    accent={accent}
                    onClick={() => setInfoDialogGoalId(goal.id)}
                  />
                </div>
              }
              footer={
                canEdit ? (
                  <>
                    {goal.status !== "completed" ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleStatusChange(goal, "completed")}
                      >
                        Mark completed
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleStatusChange(goal, "in_progress")}
                      >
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
                  </>
                ) : undefined
              }
            >
              {goal.description ? (
                <p className="line-clamp-6 text-sm text-muted-foreground">{goal.description}</p>
              ) : (
                <p className="text-sm text-muted-foreground">No description.</p>
              )}
            </MentoringRecordBoardCard>
            )
          })}
        </div>
        {visible.length > BOARD_PREVIEW_COUNT ? (
          <Button type="button" variant="outline" onClick={() => setExpanded((current) => !current)}>
            {expanded ? "Show less" : "Expand"}
          </Button>
        ) : null}
        </div>
      )}
      {infoDialogGoal ? (
        <MentoringRecordInfoDialog
          open={openGoalId === infoDialogGoal.id}
          onOpenChange={(open) => {
            if (!open) {
              setInfoDialogGoalId(null)
              onDeepLinkConsumed?.()
            }
          }}
          goal={infoDialogGoal}
          mentorLabel={infoDialogMentorLabel}
          comments={mergedGoalAdminCommentsByGoalId[infoDialogGoal.id] ?? []}
          currentUserId={currentUserId}
          canAdminComment={canAdminCommentOnGoals}
          canMentorAcknowledge={
            canMentorAcknowledgeComments && (!mentorId || infoDialogGoal.mentor_id === mentorId)
          }
          composeAuthorName={adminCommentAuthorName}
          onCommentSaved={(comment) => {
            setSavedComments((current) => [...current.filter((item) => item.id !== comment.id), comment])
            setDeletedCommentIds((current) => current.filter((id) => id !== comment.id))
          }}
          onCommentDeleted={(commentId) => {
            setDeletedCommentIds((current) => (current.includes(commentId) ? current : [...current, commentId]))
            setSavedComments((current) => current.filter((comment) => comment.id !== commentId))
          }}
          onChanged={onGoalCommentsChanged}
        />
      ) : null}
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
