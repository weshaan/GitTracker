import { AdminReviewTitleMark } from "@/components/admin/AdminReviewTitleMark"
import { MentoringRecordInfoCard } from "@/components/mentors/MentoringRecordInfoCard"
import { MetaRow, MentoringRecordMetaPanel } from "@/components/mentors/MentoringRecordMetaPanel"
import {
  adminReviewBadgeClass,
  adminReviewCardBodyClass,
  adminReviewCardBorderClass,
  adminReviewHeaderClass,
  adminReviewMetaBorderClass,
} from "@/lib/mentoring-record-accent"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { formatUtcDateTime } from "@/lib/dates"
import { noteTypeLabel } from "@/lib/mentor-mentoring"
import type { AdminStudentReview } from "@/types/database"

export function AdminStudentReviewInfoDialog({
  open,
  onOpenChange,
  review,
  authorLabel,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  review: AdminStudentReview
  authorLabel: string
}) {
  const headline = review.title || noteTypeLabel(review.note_type)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[min(90vh,40rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
      >
        <DialogHeader className="border-b px-5 py-4 text-left">
          <DialogTitle>Administrator review</DialogTitle>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <MentoringRecordInfoCard
            headline={headline}
            titleIcon={<AdminReviewTitleMark />}
            headerClassName={adminReviewHeaderClass(review.note_type)}
            borderClassName={adminReviewCardBorderClass}
            bodyClassName={adminReviewCardBodyClass}
          >
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{review.content}</p>
            <MentoringRecordMetaPanel
              recordKey={review.id}
              givenBy={authorLabel}
              borderClassName={adminReviewMetaBorderClass}
            >
              <MetaRow label="Type:">
                <Badge variant="outline" className={adminReviewBadgeClass}>
                  Admin review
                </Badge>
              </MetaRow>
              <MetaRow label="Category:">{noteTypeLabel(review.note_type)}</MetaRow>
              <MetaRow label="Created:">{formatUtcDateTime(review.created_at)}</MetaRow>
            </MentoringRecordMetaPanel>
          </MentoringRecordInfoCard>
        </div>

        <div className="flex justify-end border-t px-5 py-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}