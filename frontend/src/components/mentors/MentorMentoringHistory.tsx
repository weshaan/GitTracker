import { useMemo, useState } from "react"

import { EmptyState } from "@/components/layout/EmptyState"
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import { MentorNoteFormDialog, type MentorNoteFormValues } from "@/components/mentors/MentorNoteFormDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatUtcDateTime } from "@/lib/dates"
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
import type { MentorStudentNote } from "@/types/database"

export function MentorMentoringHistory({
  notes,
  mentorId,
  studentId,
  organizationId,
  authorName,
  canEdit = false,
  onChanged,
  sectionId = "mentoring-history",
}: {
  notes: MentorStudentNote[]
  mentorId: string
  studentId: string
  organizationId?: string | null
  authorName: string
  canEdit?: boolean
  onChanged?: () => void
  sectionId?: string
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

  const visible = useMemo(
    () => sortNotesNewestFirst(filterNotesByType(notes, filter)),
    [filter, notes],
  )

  async function handleSave(values: MentorNoteFormValues) {
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await updateMentorStudentNote(editing.id, values)
        setNotice("Mentoring note updated.")
      } else {
        if (!organizationId) {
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold">Mentoring History</h3>
          <p className="text-sm text-muted-foreground">
            Chronological remarks, meeting notes, and progress observations. Newest entries appear first.
          </p>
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
            Add remark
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
          <AlertTitle>Unable to update notes</AlertTitle>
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
        {NOTE_TYPE_OPTIONS.map((option) => (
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
          title="No mentoring notes yet"
          description={
            notes.length === 0
              ? "No mentoring notes yet. Add your first observation to start tracking this student's progress."
              : "No notes match the current category filter."
          }
        />
      ) : (
        <ol className="space-y-3">
          {visible.map((note) => (
            <li key={note.id} className="rounded-lg border p-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{note.title || noteTypeLabel(note.note_type)}</p>
                    <Badge variant="secondary">{noteTypeLabel(note.note_type)}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatUtcDateTime(note.created_at)} · {authorName}
                  </p>
                </div>
                {canEdit ? (
                  <div className="flex gap-2">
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
                  </div>
                ) : null}
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{note.content}</p>
            </li>
          ))}
        </ol>
      )}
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
