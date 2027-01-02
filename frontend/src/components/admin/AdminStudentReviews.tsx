import { useMemo, useState } from "react"

import { AdminReviewTitleMark } from "@/components/admin/AdminReviewTitleMark"
import { AdminStudentReviewInfoDialog } from "@/components/admin/AdminStudentReviewInfoDialog"
import { FilterSelect } from "@/components/filters/FilterSelect"
import { EmptyState } from "@/components/layout/EmptyState"
import { ConfirmDialog } from "@/components/mentors/ConfirmDialog"
import { MentoringRecordBoardCard } from "@/components/mentors/MentoringRecordBoardCard"
import { MentoringRecordInfoButton } from "@/components/mentors/MentoringRecordInfoButton"
import {
  MentorNoteFormDialog,
  type MentorNoteFormValues,
} from "@/components/mentors/MentorNoteFormDialog"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { adminStudentReviewAuthorLabel } from "@/lib/admin-author-names"
import {
  adminReviewCardBodyClass,
  adminReviewCardBorderClass,
  adminReviewControlAccent,
  adminReviewHeaderClass,
} from "@/lib/mentoring-record-accent"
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

export function AdminStudentReviews({
  reviews,
  studentId,
  currentUserId,
  authorNames,
  canEdit = false,
  onChanged,
  sectionId = "admin-reviews",
  title = "Admin reviews",
  emptyDescription,
  initialOpenReviewId,
  onDeepLinkConsumed,
}: {
  reviews: AdminStudentReview[]
  studentId: string
  currentUserId?: string | null
  authorNames?: Record<string, string>
  canEdit?: boolean
  onChanged?: () => void
  sectionId?: string
  title?: string
  emptyDescription?: string
  initialOpenReviewId?: string | null
  onDeepLinkConsumed?: () => void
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
  const [infoDialogReviewId, setInfoDialogReviewId] = useState<string | null>(null)
  const deepLinkedReviewId =
    initialOpenReviewId && reviews.some((review) => review.id === initialOpenReviewId)
      ? initialOpenReviewId
      : null
  const openReviewId = infoDialogReviewId ?? deepLinkedReviewId

  const filtered = useMemo(() => {
    const scoped =
      filter === "all" ? reviews : reviews.filter((review) => review.note_type === filter)
    return [...scoped].sort((left, right) => right.created_at.localeCompare(left.created_at))
  }, [filter, reviews])
  const shown = expanded || Boolean(deepLinkedReviewId) ? filtered : filtered.slice(0, BOARD_PREVIEW_COUNT)
  const infoDialogReview = openReviewId
    ? reviews.find((review) => review.id === openReviewId) ?? null
    : null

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
              <MentoringRecordBoardCard
                key={review.id}
                title={review.title || noteTypeLabel(review.note_type)}
                titleIcon={<AdminReviewTitleMark />}
                headerClassName={adminReviewHeaderClass(review.note_type)}
                borderClassName={adminReviewCardBorderClass}
                bodyClassName={adminReviewCardBodyClass}
                infoButton={
                  <MentoringRecordInfoButton
                    active={openReviewId === review.id}
                    accent={adminReviewControlAccent}
                    ariaLabel="View review details"
                    onClick={() => setInfoDialogReviewId(review.id)}
                  />
                }
                footer={
                  canEditReview(review) ? (
                    <>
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
                    </>
                  ) : undefined
                }
              >
                <p className="line-clamp-6 whitespace-pre-wrap text-sm">{review.content}</p>
              </MentoringRecordBoardCard>
            ))}
          </div>
          {filtered.length > BOARD_PREVIEW_COUNT ? (
            <Button type="button" variant="outline" onClick={() => setExpanded((value) => !value)}>
              {expanded ? "Show fewer reviews" : `Show all ${filtered.length} reviews`}
            </Button>
          ) : null}
        </div>
      )}

      {infoDialogReview ? (
        <AdminStudentReviewInfoDialog
          open={openReviewId === infoDialogReview.id}
          onOpenChange={(open) => {
            if (!open) {
              setInfoDialogReviewId(null)
              onDeepLinkConsumed?.()
            }
          }}
          review={infoDialogReview}
          authorLabel={adminStudentReviewAuthorLabel(infoDialogReview, authorNames)}
        />
      ) : null}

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