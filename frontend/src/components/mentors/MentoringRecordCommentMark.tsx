import { MessageSquare } from "lucide-react"

import { cn } from "@/lib/utils"

export function MentoringRecordCommentMark({
  commentCount,
  className,
}: {
  commentCount: number
  className?: string
}) {
  if (commentCount === 0) {
    return null
  }

  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center",
        className ?? "text-amber-600 dark:text-amber-400",
      )}
      title="Has administrator comments"
      aria-label="Has administrator comments"
      role="img"
    >
      <MessageSquare className="size-4" aria-hidden />
    </span>
  )
}
