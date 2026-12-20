import { fetchAllRows } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type { Repository } from "@/types/database"

export async function listRepositories(): Promise<Repository[]> {
  const client = requireSupabase()
  return fetchAllRows<Repository>((from, to) =>
    client
      .from("repositories")
      .select("id, github_repo_id, owner, name, full_name, html_url, description")
      .order("full_name")
      .range(from, to),
  )
}
