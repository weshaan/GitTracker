import type { ReactNode } from "react"

import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export function MentoringRecordBoardCard({
  title,
  titleIcon,
  headerClassName,
  borderClassName,
  bodyClassName,
  infoButton,
  footer,
  children,
}: {
  title: string
  titleIcon?: ReactNode
  headerClassName: string
  borderClassName?: string
  bodyClassName?: string
  infoButton: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <Card
      className={cn(
        "min-h-40 gap-0 py-0 [--card-spacing:--spacing(4)] has-data-[slot=card-footer]:pb-0",
        borderClassName,
      )}
    >
      <CardHeader
        className={cn(
          "grid-cols-1 gap-0 rounded-none border-b px-4 py-3 has-data-[slot=card-action]:grid-cols-1",
          headerClassName,
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-start gap-2">
            {titleIcon}
            <CardTitle className="line-clamp-2 flex-1">{title}</CardTitle>
          </div>
          {infoButton}
        </div>
      </CardHeader>
      <CardContent className={cn("min-h-0 flex-1 py-3", bodyClassName)}>{children}</CardContent>
      {footer ? (
        <CardFooter className="mt-auto flex-wrap gap-2 border-t bg-muted/30">{footer}</CardFooter>
      ) : null}
    </Card>
  )
}