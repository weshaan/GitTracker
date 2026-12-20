import type { DateRange } from "@/lib/dates"
import { fetchAllRows } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type { DailySnapshot } from "@/types/database"

const SNAPSHOT_SELECT =
  "id, student_id, date, prs_created, prs_merged, prs_closed, issues_created, issues_closed, commits, reviews_given, reviews_received, total_activity"

export async function listSnapshots(options: {
  range: DateRange
  studentIds?: string[]
}): Promise<DailySnapshot[]> {
  if (options.studentIds && options.studentIds.length === 0) {
    return []
  }

  const client = requireSupabase()
  return fetchAllRows<DailySnapshot>((from, to) => {
    let query = client.from("daily_snapshots").select(SNAPSHOT_SELECT).order("date").range(from, to)
    if (options.range.start) {
      query = query.gte("date", options.range.start)
    }
    if (options.range.end) {
      query = query.lte("date", options.range.end)
    }
    if (options.studentIds) {
      query = query.in("student_id", options.studentIds)
    }
    return query
  })
}

export async function listLifetimeActivitySnapshots(studentIds?: string[]): Promise<DailySnapshot[]> {
  if (studentIds && studentIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  return fetchAllRows<DailySnapshot>((from, to) => {
    let query = client
      .from("daily_snapshots")
      .select(SNAPSHOT_SELECT)
      .gt("total_activity", 0)
      .order("date", { ascending: false })
      .range(from, to)
    if (studentIds) {
      query = query.in("student_id", studentIds)
    }
    return query
  })
}
