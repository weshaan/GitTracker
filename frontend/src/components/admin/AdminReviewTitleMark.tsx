import { Star } from "lucide-react"

import { cn } from "@/lib/utils"

export function AdminReviewTitleMark({ className }: { className?: string }) {
  return (
    <Star
      className={cn(
        "mt-0.5 size-4 shrink-0 fill-violet-500/75 text-violet-600 dark:fill-violet-400/65 dark:text-violet-300",
        className,
      )}
      aria-hidden
    />
  )
}