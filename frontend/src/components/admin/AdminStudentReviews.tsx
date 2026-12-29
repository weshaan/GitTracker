import { useMemo, useState } from "react"

import { FilterSelect } from "@/components/filters/FilterSelect"
import { EmptyState } from "@/components/layout/EmptyState"
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import {
  MentorNoteFormDialog,
  type MentorNoteFormValues,
} from "@/components/mentors/MentorNoteFormDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { formatUtcDateTime } from "@/lib/dates"
import { NOTE_TYPE_OPTIONS, noteTypeLabel, type NoteTypeFilter } from "@/lib/mentor-mentoring"
import {
  createAdminStudentReview,
  deleteAdminStudentReview,
  updateAdminStudentReview,
} from "@/services/admin-student-reviews"
import type { AdminStudentReview } from "@/types/database"

const CATEGORY_FILTERS: Array<{ value: NoteTypeFilter; label: string }> = [
  { value: "all", label: "All reviews" },
  ...NOTE_TYPE_OPTIONS,
]
const BOARD_PREVIEW_COUNT = 3
const ADMIN_REVIEW_CARD_CLASS =
  "flex min-h-56 flex-col border-amber-200 bg-amber-50/60 sm:aspect-square dark:border-amber-800 dark:bg-amber-950/35"

export function AdminStudentReviews({
  reviews,
  studentId,
  currentUserId,
  canEdit = false,
  onChanged,
  sectionId = "admin-reviews",
  title = "Admin reviews",
  emptyDescription,
}: {
  reviews: AdminStudentReview[]
  studentId: string
  currentUserId?: string | null
  canEdit?: boolean
  onChanged?: () => void
  sectionId?: string
  title?: string
  emptyDescription?: string
}) {
  const [filter, setFilter] = useState<NoteTypeFilter>("all")
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AdminStudentReview | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminStudentReview | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)

  const filtered = useMemo(() => {
    const scoped =
      filter === "all" ? reviews : reviews.filter((review) => review.note_type === filter)
    return [...scoped].sort((left, right) => right.created_at.localeCompare(left.created_at))
  }, [filter, reviews])
  const shown = expanded ? filtered : filtered.slice(0, BOARD_PREVIEW_COUNT)

  function canEditReview(review: AdminStudentReview): boolean {
    return Boolean(canEdit && currentUserId && review.created_by === currentUserId)
  }

  async function handleSave(values: MentorNoteFormValues) {
    setSaving(true)
    setFormError(null)
    try {
      if (editing) {
        await updateAdminStudentReview(editing.id, values)
        setNotice("Admin review updated.")
      } else {
        await createAdminStudentReview({
          studentId,
          noteType: values.noteType,
          title: values.title,
          content: values.content,
        })
        setNotice("Admin review added.")
      }
      setFormOpen(false)
      setEditing(null)
      onChanged?.()
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Unable to save the admin review.")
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
      await deleteAdminStudentReview(deleteTarget.id)
      setNotice("Admin review deleted.")
      setDeleteTarget(null)
      onChanged?.()
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "Unable to delete the admin review.")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section id={sectionId} className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h3 className="text-lg font-semibold">{title}</h3>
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
              Add review
            </Button>
          ) : null}
        </div>
      </div>
      {notice ? (
        <Alert>
          <AlertTitle>Saved</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      {actionError ? (
        <Alert variant="destructive">
          <AlertTitle>Unable to update reviews</AlertTitle>
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}
      {filtered.length === 0 ? (
        <EmptyState
          title="No admin reviews yet"
          description={
            reviews.length === 0
              ? (emptyDescription ??
                "No administrator reviews yet. Add a review to record observations about this student.")
              : "No reviews match the current category filter."
          }
        />
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map((review) => (
              <Card key={review.id} className={ADMIN_REVIEW_CARD_CLASS}>
                <CardHeader className="gap-2">
                  <CardTitle className="line-clamp-2">
                    {review.title || noteTypeLabel(review.note_type)}
                  </CardTitle>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="border-amber-700/40 bg-amber-100/80 text-amber-950 dark:border-amber-500/40 dark:bg-amber-900/60 dark:text-amber-50">
                      Admin review
                    </Badge>
                    <Badge variant="secondary">{noteTypeLabel(review.note_type)}</Badge>
                    <p className="text-xs text-muted-foreground">{formatUtcDateTime(review.created_at)}</p>
                  </div>
                </CardHeader>
                <CardContent className="min-h-0 flex-1 overflow-y-auto">
                  <p className="whitespace-pre-wrap text-sm">{review.content}</p>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Given by: {review.author_name}
                  </p>
                </CardContent>
                {canEditReview(review) ? (
                  <CardFooter className="mt-auto flex gap-2 bg-transparent">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditing(review)
                        setFormError(null)
                        setFormOpen(true)
                      }}
                    >
                      Edit
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setDeleteTarget(review)}>
                      Delete
                    </Button>
                  </CardFooter>
                ) : null}
              </Card>
            ))}
          </div>
          {filtered.length > BOARD_PREVIEW_COUNT ? (
            <Button type="button" variant="outline" onClick={() => setExpanded((value) => !value)}>
              {expanded ? "Show fewer reviews" : `Show all ${filtered.length} reviews`}
            </Button>
          ) : null}
        </div>
      )}

      <MentorNoteFormDialog
        open={formOpen}
        note={editing}
        submitting={saving}
        error={formError}
        onOpenChange={setFormOpen}
        onSubmit={handleSave}
        addTitle="Add review"
        editTitle="Edit review"
        saveLabel="Save review"
      />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete admin review?"
        description="This review will be removed permanently."
        confirmLabel="Delete"
        submitting={deleting}
        onConfirm={() => void handleDelete()}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
          }
        }}
      />
    </section>
  )
}