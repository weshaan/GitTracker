export type SupabaseEnv = {
  url: string
  anonKey: string
}

export type SupabaseEnvResult =
  | { ok: true; env: SupabaseEnv }
  | { ok: false; message: string }

export function readSupabaseEnv(
  source: ImportMetaEnv = import.meta.env,
): SupabaseEnvResult {
  const url = source.VITE_SUPABASE_URL?.trim() ?? ""
  const anonKey = source.VITE_SUPABASE_ANON_KEY?.trim() ?? ""

  if (!url || !anonKey) {
    return {
      ok: false,
      message:
        "Missing Supabase configuration. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the project root .env file.",
    }
  }

  if (anonKey.toLowerCase().includes("service_role")) {
    return {
      ok: false,
      message:
        "The Supabase service-role key must never be used in the frontend. Use the anon/publishable key instead.",
    }
  }

  return { ok: true, env: { url, anonKey } }
}
