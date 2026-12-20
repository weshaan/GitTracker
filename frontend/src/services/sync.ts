import { fetchAllRows, throwIfError } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type { SyncRun } from "@/types/database"

const SYNC_RUN_SELECT =
  "id, started_at, completed_at, status, total_students, successful_students, failed_students, error_summary"

export async function getLatestSyncRun(): Promise<SyncRun | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("sync_runs")
    .select(SYNC_RUN_SELECT)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  throwIfError(error, "Unable to load synchronization history.")
  return (data as SyncRun | null) ?? null
}

export async function getLastSuccessfulSyncRun(): Promise<SyncRun | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("sync_runs")
    .select(SYNC_RUN_SELECT)
    .in("status", ["success", "completed"])
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  throwIfError(error, "Unable to load the last successful synchronization.")
  return (data as SyncRun | null) ?? null
}

export async function listSyncRuns(): Promise<SyncRun[]> {
  const client = requireSupabase()
  return fetchAllRows<SyncRun>((from, to) =>
    client
      .from("sync_runs")
      .select(SYNC_RUN_SELECT)
      .order("started_at", { ascending: false })
      .range(from, to),
  )
}
