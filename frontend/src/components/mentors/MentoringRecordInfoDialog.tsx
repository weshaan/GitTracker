import { useMemo, useState } from "react"

import { MentorMentoringAdminCommentComposer } from "@/components/mentors/MentorMentoringAdminCommentComposer"
import { MentorMentoringAdminCommentList } from "@/components/mentors/MentorMentoringAdminCommentList"
import { MentoringRecordInfoCard } from "@/components/mentors/MentoringRecordInfoCard"
import { MentoringRecordMetaPanel, MetaRow } from "@/components/mentors/MentoringRecordMetaPanel"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatUtcDate, formatUtcDateTime } from "@/lib/dates"
import { goalRecordHeaderClass, noteRecordHeaderClass } from "@/lib/mentoring-record-accent"
import {
  goalPriorityLabel,
  goalStatusLabel,
  isGoalOverdue,
  noteTypeLabel,
} from "@/lib/mentor-mentoring"
import { applyMentorNoteAdminCommentPatches } from "@/lib/mentor-note-admin-comments"
import {
  acknowledgeMentorNoteAdminComment,
  createMentorNoteAdminComment,
  deleteMentorNoteAdminComment,
} from "@/services/mentor-note-admin-comments"
import type { MentorNoteAdminComment, MentorStudentGoal, MentorStudentNote } from "@/types/database"

export function MentoringRecordInfoDialog({
  open,
  onOpenChange,
  note,
  goal,
  mentorLabel,
  comments,
  currentUserId,
  canAdminComment = false,
  canMentorAcknowledge = false,
  composeAuthorName = "Administrator",
  onChanged,
  onCommentSaved,
  onCommentDeleted,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  note?: MentorStudentNote | null
  goal?: MentorStudentGoal | null
  mentorLabel: string
  comments: MentorNoteAdminComment[]
  currentUserId?: string | null
  canAdminComment?: boolean
  canMentorAcknowledge?: boolean
  composeAuthorName?: string
  onChanged?: () => void
  onCommentSaved?: (comment: MentorNoteAdminComment) => void
  onCommentDeleted?: (commentId: string) => void
}) {
  const [draft, setDraft] = useState("")
  const [saving, setSaving] = useState(false)
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [savedComments, setSavedComments] = useState<MentorNoteAdminComment[]>([])
  const [deletedCommentIds, setDeletedCommentIds] = useState<string[]>([])
  const [dialogOpen, setDialogOpen] = useState(open)

  if (dialogOpen !== open) {
    setDialogOpen(open)
    if (!open) {
      setDraft("")
      setError(null)
      setSavedComments([])
      setDeletedCommentIds([])
    }
  }

  const visibleComments = useMemo(
    () => applyMentorNoteAdminCommentPatches(comments, savedComments, deletedCommentIds),
    [comments, deletedCommentIds, savedComments],
  )

  const headline = note
    ? note.title || noteTypeLabel(note.note_type)
    : goal?.title ?? "Mentoring goal"
  const dialogTitle = note ? "Mentoring note" : "Mentoring goal"
  const goalOverdue = goal ? isGoalOverdue(goal) : false
  const recordKey = note?.id ?? goal?.id ?? "record"
  const headerClassName = note
    ? noteRecordHeaderClass(note.note_type)
    : goal
      ? goalRecordHeaderClass(goal)
      : "bg-muted/70"

  async function handleSave() {
    const content = draft.trim()
    if (!content) {
      setError("Enter a comment before saving.")
      return
    }
    if (!note?.id && !goal?.id) {
      setError("Unable to save the comment for this record.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const saved = await createMentorNoteAdminComment({
        noteId: note?.id,
        goalId: goal?.id,
        content,
      })
      const nextComment = {
        ...saved,
        note_id: saved.note_id ?? note?.id ?? null,
        goal_id: saved.goal_id ?? goal?.id ?? null,
      }
      setSavedComments((current) => [...current, nextComment])
      setDraft("")
      onCommentSaved?.(nextComment)
      onChanged?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save the comment.")
    } finally {
      setSaving(false)
    }
  }

  async function handleAcknowledge(commentId: string) {
    setAcknowledgingId(commentId)
    setError(null)
    try {
      const acknowledged = await acknowledgeMentorNoteAdminComment(commentId)
      const nextComment = {
        ...acknowledged,
        note_id: acknowledged.note_id ?? note?.id ?? null,
        goal_id: acknowledged.goal_id ?? goal?.id ?? null,
      }
      setSavedComments((current) => {
        const without = current.filter((comment) => comment.id !== commentId)
        return [...without, nextComment]
      })
      onCommentSaved?.(nextComment)
      onChanged?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to acknowledge the comment.")
    } finally {
      setAcknowledgingId(null)
    }
  }

  async function handleDelete(commentId: string) {
    setDeletingId(commentId)
    setError(null)
    try {
      await deleteMentorNoteAdminComment(commentId)
      setDeletedCommentIds((current) => [...current, commentId])
      setSavedComments((current) => current.filter((comment) => comment.id !== commentId))
      onCommentDeleted?.(commentId)
      onChanged?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to delete the comment.")
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[min(90vh,40rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
      >
        <DialogHeader className="border-b px-5 py-4 text-left">
          <DialogTitle>{dialogTitle}</DialogTitle>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <MentoringRecordInfoCard headline={headline} headerClassName={headerClassName}>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">
              {note?.content ?? goal?.description ?? "No description."}
            </p>
            <MentoringRecordMetaPanel recordKey={recordKey} givenBy={mentorLabel}>
              {note ? (
                <>
                  <MetaRow label="Category:">{noteTypeLabel(note.note_type)}</MetaRow>
                  <MetaRow label="Created:">{formatUtcDateTime(note.created_at)}</MetaRow>
                </>
              ) : null}
              {goal ? (
                <>
                  <MetaRow label="Status:">
                    <span className="inline-flex flex-wrap items-center gap-2">
                      {goalStatusLabel(goal.status)}
                      {goalOverdue ? <Badge variant="destructive">Overdue</Badge> : null}
                    </span>
                  </MetaRow>
                  <MetaRow label="Priority:">{goalPriorityLabel(goal.priority)}</MetaRow>
                  <MetaRow label="Due:">{formatUtcDate(goal.due_date)}</MetaRow>
                  <MetaRow label="Created:">{formatUtcDateTime(goal.created_at)}</MetaRow>
                  {goal.completed_at ? (
                    <MetaRow label="Completed:">{formatUtcDateTime(goal.completed_at)}</MetaRow>
                  ) : null}
                </>
              ) : null}
            </MentoringRecordMetaPanel>
          </MentoringRecordInfoCard>

          {visibleComments.length > 0 ? (
            <section className="border-t pt-4">
              <p className="mb-3 text-base font-semibold tracking-tight">
                Administrator comments
              </p>
              <MentorMentoringAdminCommentList
                comments={visibleComments}
                currentUserId={currentUserId}
                canAdminComment={canAdminComment}
                canMentorAcknowledge={canMentorAcknowledge}
                acknowledgingId={acknowledgingId}
                deletingId={deletingId}
                onAcknowledge={(commentId) => void handleAcknowledge(commentId)}
                onDelete={(commentId) => void handleDelete(commentId)}
              />
            </section>
          ) : null}
        </div>

        <div className="space-y-3 border-t bg-muted/20 px-5 py-4">
          {canAdminComment ? (
            <MentorMentoringAdminCommentComposer
              authorName={composeAuthorName}
              draft={draft}
              saving={saving}
              error={error}
              onDraftChange={setDraft}
              onCancel={() => {
                setDraft("")
                setError(null)
              }}
              onSubmit={() => void handleSave()}
            />
          ) : null}
          {error && !canAdminComment ? <p className="text-xs text-destructive">{error}</p> : null}
          <div className={canAdminComment ? "flex justify-end pt-1" : "flex justify-end"}>
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}