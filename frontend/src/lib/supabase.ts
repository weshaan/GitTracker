import { createClient, type SupabaseClient } from "@supabase/supabase-js"

import { readSupabaseEnv } from "@/lib/env"

const envResult = readSupabaseEnv()

export const supabaseConfigError = envResult.ok ? null : envResult.message

export const supabase: SupabaseClient | null = envResult.ok
  ? createClient(envResult.env.url, envResult.env.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: window.localStorage,
      },
    })
  : null

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(supabaseConfigError ?? "Supabase client is not configured.")
  }

  return supabase
}
