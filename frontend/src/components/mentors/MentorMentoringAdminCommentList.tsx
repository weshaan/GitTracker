import { Check } from "lucide-react"

import { CommentAuthorAvatar } from "@/components/mentors/CommentAuthorAvatar"
import { Button } from "@/components/ui/button"
import { formatCommentTimestamp } from "@/lib/dates"
import type { MentorNoteAdminComment } from "@/types/database"

export function MentorMentoringAdminCommentList({
  comments,
  currentUserId,
  canAdminComment = false,
  canMentorAcknowledge = false,
  acknowledgingId,
  deletingId,
  onAcknowledge,
  onDelete,
}: {
  comments: MentorNoteAdminComment[]
  currentUserId?: string | null
  canAdminComment?: boolean
  canMentorAcknowledge?: boolean
  acknowledgingId?: string | null
  deletingId?: string | null
  onAcknowledge?: (commentId: string) => void
  onDelete?: (commentId: string) => void
}) {
  if (comments.length === 0) {
    return null
  }

  return (
    <ul className="space-y-4">
      {comments.map((comment) => {
        const acknowledged = comment.acknowledged_at !== null
        const canDelete =
          canAdminComment &&
          currentUserId &&
          comment.created_by === currentUserId &&
          !acknowledged
        const posted = formatCommentTimestamp(comment.created_at)

        return (
          <li key={comment.id} className="flex gap-3">
            <CommentAuthorAvatar name={comment.author_name} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-[13px] font-semibold leading-tight">{comment.author_name}</span>
                <time
                  className="text-xs text-muted-foreground"
                  dateTime={comment.created_at}
                  title={posted.full}
                >
                  {posted.display}
                </time>
                {!acknowledged && canMentorAcknowledge ? (
                  <span className="rounded-full bg-primary/15 px-2 py-px text-[10px] font-medium text-primary">
                    New
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed">{comment.content}</p>
              <div className="-ml-2 mt-0.5 flex flex-wrap items-center">
                {acknowledged ? (
                  <span className="inline-flex items-center gap-1.5 px-2 py-1.5 text-xs text-muted-foreground">
                    <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden />
                    Acknowledged
                  </span>
                ) : canMentorAcknowledge ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 rounded-full px-3 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                    disabled={acknowledgingId === comment.id}
                    onClick={() => onAcknowledge?.(comment.id)}
                  >
                    Acknowledge
                  </Button>
                ) : null}
                {canDelete ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 rounded-full px-3 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                    disabled={deletingId === comment.id}
                    onClick={() => onDelete?.(comment.id)}
                  >
                    Delete
                  </Button>
                ) : null}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}