import { CommentAuthorAvatar } from "@/components/mentors/CommentAuthorAvatar"
import { Button } from "@/components/ui/button"

export function MentorMentoringAdminCommentComposer({
  authorName,
  draft,
  saving,
  error,
  onDraftChange,
  onCancel,
  onSubmit,
}: {
  authorName: string
  draft: string
  saving?: boolean
  error?: string | null
  onDraftChange: (value: string) => void
  onCancel: () => void
  onSubmit: () => void
}) {
  const showActions = draft.trim().length > 0

  return (
    <div className="flex gap-3">
      <CommentAuthorAvatar name={authorName} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <label className="sr-only" htmlFor="mentoring-record-admin-comment">
          Write a comment
        </label>
        <textarea
          id="mentoring-record-admin-comment"
          value={draft}
          onChange={(event) => onDraftChange(event.target.value)}
          placeholder="Add a comment…"
          rows={showActions ? 3 : 1}
          maxLength={4000}
          className="w-full resize-none rounded-lg border-0 bg-muted/50 px-3 py-2 text-sm leading-relaxed outline-none ring-1 ring-transparent placeholder:text-muted-foreground focus:bg-background focus:ring-border"
        />
        {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
        {showActions ? (
          <div className="mt-2 flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="rounded-full"
              disabled={saving}
              onClick={onCancel}
            >
              Cancel
            </Button>
            <Button type="button" size="sm" className="rounded-full px-4" disabled={saving} onClick={onSubmit}>
              Comment
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  )
}