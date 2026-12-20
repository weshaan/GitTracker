import { eachUtcDate, type DateRange } from "@/lib/dates"
import type { DailySnapshot } from "@/types/database"

export type TrendPoint = {
  date: string
  activity: number
  prsCreated: number
  prsMerged: number
  issuesCreated: number
  issuesClosed: number
  commits: number
  reviewsGiven: number
}

export function emptyTrendPoint(date: string): TrendPoint {
  return {
    date,
    activity: 0,
    prsCreated: 0,
    prsMerged: 0,
    issuesCreated: 0,
    issuesClosed: 0,
    commits: 0,
    reviewsGiven: 0,
  }
}

export function aggregateSnapshotsByDate(
  snapshots: DailySnapshot[],
  range: DateRange,
): TrendPoint[] {
  const byDate = new Map<string, TrendPoint>()
  for (const snapshot of snapshots) {
    const current = byDate.get(snapshot.date) ?? emptyTrendPoint(snapshot.date)
    current.activity += snapshot.total_activity
    current.prsCreated += snapshot.prs_created
    current.prsMerged += snapshot.prs_merged
    current.issuesCreated += snapshot.issues_created
    current.issuesClosed += snapshot.issues_closed
    current.commits += snapshot.commits
    current.reviewsGiven += snapshot.reviews_given
    byDate.set(snapshot.date, current)
  }

  if (range.start && range.end) {
    return eachUtcDate(range.start, range.end).map(
      (date) => byDate.get(date) ?? emptyTrendPoint(date),
    )
  }

  return [...byDate.values()].sort((left, right) => left.date.localeCompare(right.date))
}

export function aggregateEventsByDate(
  events: Array<{ date: string; field: keyof Omit<TrendPoint, "date"> }>,
  range: DateRange,
): TrendPoint[] {
  const byDate = new Map<string, TrendPoint>()
  for (const event of events) {
    const current = byDate.get(event.date) ?? emptyTrendPoint(event.date)
    current[event.field] += 1
    current.activity += 1
    byDate.set(event.date, current)
  }

  if (range.start && range.end) {
    return eachUtcDate(range.start, range.end).map(
      (date) => byDate.get(date) ?? emptyTrendPoint(date),
    )
  }

  return [...byDate.values()].sort((left, right) => left.date.localeCompare(right.date))
}
