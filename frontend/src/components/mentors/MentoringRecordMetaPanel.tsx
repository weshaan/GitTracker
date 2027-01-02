import { ChevronDown } from "lucide-react"
import { useId, useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function MetaRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-x-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground">{children}</span>
    </div>
  )
}

export function MentoringRecordMetaPanel({
  children,
  recordKey,
  givenBy,
  borderClassName,
  detailsLabel = "Details",
}: {
  children: ReactNode
  recordKey: string
  givenBy: string
  borderClassName?: string
  detailsLabel?: string
}) {
  const panelId = useId()
  const [open, setOpen] = useState(false)
  const [openRecordKey, setOpenRecordKey] = useState(recordKey)

  if (openRecordKey !== recordKey) {
    setOpenRecordKey(recordKey)
    setOpen(false)
  }

  return (
    <div className={cn("mt-4 border-t pt-3", borderClassName)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-xs">
          <span className="text-muted-foreground">Given by:</span>
          <span className="font-medium text-foreground">{givenBy}</span>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 shrink-0 gap-1 px-2 text-xs"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
        >
          {detailsLabel}
          <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
        </Button>
      </div>
      {open ? (
        <div id={panelId} className="mt-2 space-y-1.5">
          {children}
        </div>
      ) : null}
    </div>
  )
}