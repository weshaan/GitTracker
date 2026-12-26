import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { formatUtcDateTime } from "@/lib/dates"
import type { MentoringSummary } from "@/lib/mentor-mentoring"
import { reviewedPullRequestCount } from "@/lib/mentor-workspace"

function metricCount(value: number | null | undefined): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : "0"
}

export function MentorMentoringSummary({
  summary,
  pullRequests,
}: {
  summary: MentoringSummary
  pullRequests: Array<{ mentorReview?: { status: boolean } | null }>
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {[
        ["Total goals", metricCount(summary.totalGoals)],
        ["Completed goals", metricCount(summary.completedGoals)],
        ["Meets taken", "0"],
        ["PRs reviewed", metricCount(reviewedPullRequestCount(pullRequests))],
        ["Mentoring notes", metricCount(summary.totalNotes)],
        ["Last mentoring update", formatUtcDateTime(summary.lastMentoringUpdate)],
      ].map(([label, value]) => (
        <Card key={label} size="sm">
          <CardHeader>
            <CardDescription>{label}</CardDescription>
            <CardTitle className="text-xl">{value}</CardTitle>
          </CardHeader>
        </Card>
      ))}
    </div>
  )
}
