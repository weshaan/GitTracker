import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { formatUtcDateTime } from "@/lib/dates"
import type { MentoringSummary } from "@/lib/mentor-mentoring"

export function MentorMentoringSummary({ summary }: { summary: MentoringSummary }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {[
        ["Total goals", String(summary.totalGoals)],
        ["Completed goals", String(summary.completedGoals)],
        ["Pending goals", String(summary.pendingGoals)],
        ["Overdue goals", String(summary.overdueGoals)],
        ["Mentoring notes", String(summary.totalNotes)],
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
