import { requireSupabase } from "@/lib/supabase"
import { throwIfError } from "@/lib/query"
import type { Cohort } from "@/types/database"

export type CohortInput = {
  name: string
  startDate: string
  endDate: string | null
  isActive: boolean
}

export async function listCohorts(): Promise<Cohort[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("cohorts")
    .select("id, name, start_date, end_date, is_active, created_at, updated_at")
    .order("name")
  throwIfError(error, "Unable to load cohorts.")
  return (data ?? []) as Cohort[]
}

export async function getCohort(id: string): Promise<Cohort | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("cohorts")
    .select("id, name, start_date, end_date, is_active, created_at, updated_at")
    .eq("id", id)
    .maybeSingle()
  throwIfError(error, "Unable to load the cohort.")
  return (data as Cohort | null) ?? null
}

export async function createCohort(input: CohortInput): Promise<Cohort> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("cohorts")
    .insert({
      name: input.name.trim(),
      start_date: input.startDate,
      end_date: input.endDate,
      is_active: input.isActive,
    })
    .select("id, name, start_date, end_date, is_active, created_at, updated_at")
    .single()
  throwIfError(error, "Unable to create the cohort.")
  return data as Cohort
}

export async function updateCohort(id: string, input: CohortInput): Promise<Cohort> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("cohorts")
    .update({
      name: input.name.trim(),
      start_date: input.startDate,
      end_date: input.endDate,
      is_active: input.isActive,
    })
    .eq("id", id)
    .select("id, name, start_date, end_date, is_active, created_at, updated_at")
    .single()
  throwIfError(error, "Unable to update the cohort.")
  return data as Cohort
}
