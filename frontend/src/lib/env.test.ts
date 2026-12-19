import { describe, expect, it } from "vitest"

import { readSupabaseEnv } from "@/lib/env"

describe("readSupabaseEnv", () => {
  it("returns a configuration error when values are missing", () => {
    const result = readSupabaseEnv({
      VITE_SUPABASE_URL: "",
      VITE_SUPABASE_ANON_KEY: "",
    })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain("Missing Supabase configuration")
    }
  })

  it("rejects a service-role key in frontend configuration", () => {
    const result = readSupabaseEnv({
      VITE_SUPABASE_URL: "https://example.supabase.co",
      VITE_SUPABASE_ANON_KEY: "service_role_secret",
    })

    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.message).toContain("service-role key")
    }
  })

  it("returns trimmed public credentials", () => {
    const result = readSupabaseEnv({
      VITE_SUPABASE_URL: " https://example.supabase.co ",
      VITE_SUPABASE_ANON_KEY: " anon-key ",
    })

    expect(result).toEqual({
      ok: true,
      env: {
        url: "https://example.supabase.co",
        anonKey: "anon-key",
      },
    })
  })
})
