import { throwIfError } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type { SyncRun } from "@/types/database"

export async function getLatestSyncRun(): Promise<SyncRun | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("sync_runs")
    .select(
      "id, started_at, completed_at, status, total_students, successful_students, failed_students, error_summary",
    )
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  throwIfError(error, "Unable to load synchronization history.")
  return (data as SyncRun | null) ?? null
}
