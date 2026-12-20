import type { DateRange } from "@/lib/dates"
import type { ActivityType } from "@/lib/activity"

export type DashboardFilters = {
  dateRange: DateRange
  cohortId: string
  studentId: string
  contributionType: ActivityType | "all"
  repositoryId: string
}
