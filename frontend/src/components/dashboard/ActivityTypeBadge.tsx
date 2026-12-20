import { GitCommitHorizontal, GitPullRequest, MessageSquare, CircleDot } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { activityTypeLabel, type ActivityType } from "@/lib/activity"

export function ActivityTypeBadge({ type }: { type: ActivityType }) {
  const Icon =
    type === "pull_request"
      ? GitPullRequest
      : type === "issue"
        ? CircleDot
        : type === "commit"
          ? GitCommitHorizontal
          : MessageSquare

  return (
    <Badge variant="outline" className="gap-1">
      <Icon />
      {activityTypeLabel(type)}
    </Badge>
  )
}
