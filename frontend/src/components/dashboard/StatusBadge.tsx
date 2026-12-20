import { Badge } from "@/components/ui/badge"
import { statusLabel, type ContributionStatus } from "@/lib/metrics"

export function StatusBadge({ status }: { status: ContributionStatus }) {
  const variant =
    status === "high"
      ? "default"
      : status === "sync_failed"
        ? "destructive"
        : status === "unsynced" || status === "none"
          ? "outline"
          : "secondary"

  return <Badge variant={variant}>{statusLabel(status)}</Badge>
}

export function ActiveBadge({ active }: { active: boolean }) {
  return <Badge variant={active ? "secondary" : "outline"}>{active ? "Active" : "Inactive"}</Badge>
}
