import { Info } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { MentoringRecordLegendEntry } from "@/lib/mentoring-record-icon-data"

export function MentoringRecordLegendHint({
  entries,
  heading = "Card title icons",
}: {
  entries: MentoringRecordLegendEntry[]
  heading?: string
}) {
  return (
    <div className="group/legend relative inline-flex align-middle">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7 text-muted-foreground hover:text-foreground"
        aria-label={`${heading}. Hover for meanings.`}
      >
        <Info className="size-4" />
      </Button>
      <div
        role="tooltip"
        className="pointer-events-none absolute top-full left-0 z-50 mt-2 w-64 rounded-lg border bg-popover p-3 text-sm text-popover-foreground opacity-0 shadow-md transition-opacity group-hover/legend:opacity-100 group-focus-within/legend:opacity-100"
      >
        <p className="mb-2 font-medium">{heading}</p>
        <ul className="space-y-2">
          {entries.map((entry) => (
            <li key={entry.label} className="flex items-center gap-2 text-xs">
              <entry.Icon className={`size-4 shrink-0 ${entry.iconClassName}`} aria-hidden />
              <span>{entry.label}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}