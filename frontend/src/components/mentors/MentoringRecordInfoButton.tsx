import { Info } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { MentoringRecordControlAccent } from "@/lib/mentoring-record-accent"
import { cn } from "@/lib/utils"

export function MentoringRecordInfoButton({
  active = false,
  highlight = false,
  accent,
  onClick,
  ariaLabel = "View details and administrator comments",
}: {
  active?: boolean
  highlight?: boolean
  accent?: MentoringRecordControlAccent
  onClick: () => void
  ariaLabel?: string
}) {
  const label = ariaLabel

  return (
    <Button
      type="button"
      size="icon"
      variant={active ? "default" : "outline"}
      className={cn(
        "size-8 shrink-0 rounded-full",
        active ? accent?.buttonActiveClassName : accent?.buttonClassName,
        !active && highlight && (accent?.highlightClassName ?? "border-amber-500/60"),
      )}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Info className="size-4" />
    </Button>
  )
}
