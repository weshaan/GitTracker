import { cn } from "@/lib/utils"

function initialsFromName(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "?"
  )
}

export function CommentAuthorAvatar({
  name,
  className,
}: {
  name: string
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-muted to-muted/80 text-xs font-semibold text-foreground/70 ring-1 ring-border/60",
        className,
      )}
      aria-hidden
    >
      {initialsFromName(name)}
    </div>
  )
}