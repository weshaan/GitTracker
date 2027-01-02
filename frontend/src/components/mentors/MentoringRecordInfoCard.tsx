import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

export function MentoringRecordInfoCard({
  headline,
  titleIcon,
  headerClassName,
  borderClassName,
  bodyClassName,
  children,
}: {
  headline: string
  titleIcon?: ReactNode
  headerClassName: string
  borderClassName?: string
  bodyClassName?: string
  children: ReactNode
}) {
  return (
    <section className={cn("overflow-hidden rounded-lg border", borderClassName)}>
      <div className={cn("border-b px-4 py-3", headerClassName)}>
        <h4 className="flex items-start gap-2 text-base font-semibold leading-snug">
          {titleIcon}
          <span className="min-w-0 flex-1">{headline}</span>
        </h4>
      </div>
      <div className={cn("px-4 py-3", bodyClassName ?? "bg-muted/25 dark:bg-muted/10")}>{children}</div>
    </section>
  )
}