import { useMemo, useState } from "react"

import { FilterSelect } from "@/components/filters/FilterSelect"
import { DeletedRecordOverlay } from "@/components/layout/DeletedRecordOverlay"
import { EmptyState } from "@/components/layout/EmptyState"
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import { MentorNoteFormDialog, type MentorNoteFormValues } from "@/components/mentors/MentorNoteFormDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { useDeletedRecordNotice } from "@/hooks/useDeletedRecordNotice"
import { Button } from "@/components/ui/button"
import {
  NOTE_TYPE_OPTIONS,
  filterNotesByType,
  noteTypeLabel,
  sortNotesNewestFirst,
  type NoteTypeFilter,
} from "@/lib/mentor-mentoring"
import {
  createMentorStudentNote,
  deleteMentorStudentNote,
  updateMentorStudentNote,
} from "@/services/mentor-mentoring"
import { MentoringRecordBoardCard } from "@/components/mentors/MentoringRecordBoardCard"
import { MentoringRecordCommentMark } from "@/components/mentors/MentoringRecordCommentMark"
import { MentoringRecordInfoButton } from "@/components/mentors/MentoringRecordInfoButton"
import { MentoringRecordLegendHint } from "@/components/mentors/MentoringRecordLegendHint"
import { MentoringRecordInfoDialog } from "@/components/mentors/MentoringRecordInfoDialog"
import { mentorDisplayName, mentoringRecordMentorLabel } from "@/lib/mentor-author-names"
import { noteRecordControlAccent, noteRecordHeaderClass } from "@/lib/mentoring-record-accent"
import { MENTORING_NOTE_LEGEND } from "@/lib/mentoring-record-icon-data"
import { NoteRecordTitleMark } from "@/lib/mentoring-record-icons"
import {
  applyMentorNoteAdminCommentPatches,
  flattenMentorNoteAdminComments,
  groupMentorNoteAdminCommentsByNoteId,
  mentoringRecordCommentHighlight,
} from "@/lib/mentor-note-admin-comments"
import type { MentorNoteAdminComment, MentorStudentNote } from "@/types/database"

const CATEGORY_FILTERS: Array<{ value: NoteTypeFilter; label: string }> = [
  { value: "all", label: "All notes" },
  ...NOTE_TYPE_OPTIONS,
]
const BOARD_PREVIEW_COUNT = 3

export function MentorMentoringHistory({
  notes,
  mentorId,
  studentId,
  organizationId,
  authorName,
  authorNames,
  canEdit = false,
  onChanged,
  sectionId = "mentoring-history",
  title = "Mentoring History",
  emptyDescription,
  noteAdminCommentsByNoteId = {},
  currentUserId,
  canAdminCommentOnNotes = false,
  canMentorAcknowledgeComments = false,
  onNoteCommentsChanged,
  adminCommentAuthorName,
  initialOpenNoteId,
  onDeepLinkConsumed,
}: {
  notes: MentorStudentNote[]
  mentorId?: string
  studentId: string
  organizationId?: string | null
  authorName?: string
  authorNames?: Record<string, string>
  canEdit?: boolean
  onChanged?: () => void
  sectionId?: string
  title?: string
  emptyDescription?: string
  noteAdminCommentsByNoteId?: Record<string, MentorNoteAdminComment[]>
  currentUserId?: string | null
  canAdminCommentOnNotes?: boolean
  canMentorAcknowledgeComments?: boolean
  onNoteCommentsChanged?: () => void
  adminCommentAuthorName?: string
  initialOpenNoteId?: string | null
  onDeepLinkConsumed?: () => void
}) {
  const [filter, setFilter] = useState<NoteTypeFilter>("all")
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<MentorStudentNote | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<MentorStudentNote | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [infoDialogNoteId, setInfoDialogNoteId] = useState<string | null>(null)
  const [savedComments, setSavedComments] = useState<MentorNoteAdminComment[]>([])
  const [deletedCommentIds, setDeletedCommentIds] = useState<string[]>([])
  const mergedNoteAdminCommentsByNoteId = useMemo(
    () =>
      groupMentorNoteAdminCommentsByNoteId(
        applyMentorNoteAdminCommentPatches(
          flattenMentorNoteAdminComments(noteAdminCommentsByNoteId),
          savedComments,
          deletedCommentIds,
        ),
      ),
    [deletedCommentIds, noteAdminCommentsByNoteId, savedComments],
  )
  const deepLinkedNoteId =
    initialOpenNoteId && notes.some((note) => note.id === initialOpenNoteId)
      ? initialOpenNoteId
      : null
  const missingDeepLinkedNote = Boolean(
    initialOpenNoteId && !notes.some((note) => note.id === initialOpenNoteId),
  )
  useDeletedRecordNotice(missingDeepLinkedNote, onDeepLinkConsumed)
  const openNoteId = infoDialogNoteId ?? deepLinkedNoteId

  const visible = useMemo(
    () => sortNotesNewestFirst(filterNotesByType(notes, filter)),
    [filter, notes],
  )
  const shown = expanded || Boolean(deepLinkedNoteId) ? visible : visible.slice(0, BOARD_PREVIEW_COUNT)
  const infoDialogNote = openNoteId ? notes.find((note) => note.id === openNoteId) ?? null : null
  const infoDialogMentorLabel = infoDialogNote
    ? mentoringRecordMentorLabel(infoDialogNote.mentor_id, {
        authorNames,
        authorName,
        contextMentorId: mentorId,
      })
    : mentorDisplayName({})

  async function handleSave(values: MentorNoteFormValues) {
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await updateMentorStudentNote(editing.id, values)
        setNotice("Mentoring note updated.")
      } else {
        if (!mentorId) {
          throw new Error("Mentoring notes require a mentor.")
        }
        if (organizationId === undefined) {
          throw new Error("Mentoring notes require an organization.")
        }
        await createMentorStudentNote({
          mentorId,
          studentId,
          organizationId,
          ...values,
        })
        setNotice("Mentoring note added.")
      }
      setFormOpen(false)
      setEditing(null)
      onChanged?.()
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Unable to save the mentoring note.")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) {
      return
    }
    setDeleting(true)
    setActionError(null)
    try {
      await deleteMentorStudentNote(deleteTarget.id)
      setNotice("Mentoring note deleted.")
      setDeleteTarget(null)
      onChanged?.()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to delete the mentoring note.")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section id={sectionId} className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-center gap-1.5">
          <h3 className="text-lg font-semibold">{title}</h3>
          <MentoringRecordLegendHint entries={MENTORING_NOTE_LEGEND} heading="Note card icons" />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <FilterSelect
            label="Category"
            value={filter}
            options={CATEGORY_FILTERS}
            onChange={(value) => {
              setFilter(value as NoteTypeFilter)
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
              Add remark
            </Button>
          ) : null}
        </div>
      </div>
      <DeletedRecordOverlay message={missingDeepLinkedNote ? "Note has been deleted." : null} />
      {notice ? (
        <Alert>
          <AlertTitle>Saved</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      {actionError ? (
        <Alert variant="destructive">
          <AlertTitle>Unable to update notes</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}
      {visible.length === 0 ? (
        <EmptyState
          title="No mentoring notes yet"
          description={
            notes.length === 0
              ? (emptyDescription ??
                "No mentoring notes yet. Add your first observation to start tracking this student's progress.")
              : "No notes match the current category filter."
          }
        />
      ) : (
        <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((note) => {
            const accent = noteRecordControlAccent(note.note_type)
            return (
            <MentoringRecordBoardCard
              key={note.id}
              title={note.title || noteTypeLabel(note.note_type)}
              titleIcon={<NoteRecordTitleMark noteType={note.note_type} />}
              headerClassName={noteRecordHeaderClass(note.note_type)}
              infoButton={
                <div className="flex items-center gap-0.5">
                  <MentoringRecordCommentMark
                    commentCount={(mergedNoteAdminCommentsByNoteId[note.id] ?? []).length}
                    className={accent.iconClassName}
                  />
                  <MentoringRecordInfoButton
                    active={openNoteId === note.id}
                    highlight={mentoringRecordCommentHighlight(mergedNoteAdminCommentsByNoteId[note.id] ?? [], {
                      pendingOnly: canMentorAcknowledgeComments,
                    })}
                    accent={accent}
                    onClick={() => setInfoDialogNoteId(note.id)}
                  />
                </div>
              }
              footer={
                canEdit ? (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditing(note)
                        setFormError(null)
                        setFormOpen(true)
                      }}
                    >
                      Edit
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setDeleteTarget(note)}>
                      Delete
                    </Button>
                  </>
                ) : undefined
              }
            >
              <p className="line-clamp-6 whitespace-pre-wrap text-sm">{note.content}</p>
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
      {infoDialogNote ? (
        <MentoringRecordInfoDialog
          open={openNoteId === infoDialogNote.id}
          onOpenChange={(open) => {
            if (!open) {
              setInfoDialogNoteId(null)
              onDeepLinkConsumed?.()
            }
          }}
          note={infoDialogNote}
          mentorLabel={infoDialogMentorLabel}
          comments={mergedNoteAdminCommentsByNoteId[infoDialogNote.id] ?? []}
          currentUserId={currentUserId}
          canAdminComment={canAdminCommentOnNotes}
          canMentorAcknowledge={
            canMentorAcknowledgeComments &&
            (!mentorId || infoDialogNote.mentor_id === mentorId)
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
          onChanged={onNoteCommentsChanged}
        />
      ) : null}
      <MentorNoteFormDialog
        open={formOpen}
        note={editing}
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
        title="Delete mentoring note"
        description="This note will be removed from the mentoring history."
        confirmLabel="Delete note"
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
