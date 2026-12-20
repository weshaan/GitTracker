import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const repoRoot = path.resolve(import.meta.dirname, "../../..")

describe("RLS-protected data access", () => {
  it("keeps application tables behind administrator policies", () => {
    const policies = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261219120100_rls_policies.sql"),
      "utf8",
    )
    for (const table of [
      "cohorts",
      "students",
      "repositories",
      "pull_requests",
      "issues",
      "commits",
      "reviews",
      "daily_snapshots",
      "sync_runs",
      "student_sync_states",
    ]) {
      expect(policies).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`)
      expect(policies).toContain(`${table}_admin_select`)
    }
    expect(policies).toContain("public.is_admin()")
    expect(policies).toContain("REVOKE ALL ON TABLE public.students FROM anon, authenticated, PUBLIC")
  })

  it("does not place a service-role key in frontend source", () => {
    const envSource = readFileSync(path.join(repoRoot, "frontend/src/lib/env.ts"), "utf8")
    const supabaseSource = readFileSync(path.join(repoRoot, "frontend/src/lib/supabase.ts"), "utf8")
    expect(envSource).toContain("VITE_SUPABASE_ANON_KEY")
    expect(envSource).not.toContain("VITE_SUPABASE_SERVICE_ROLE")
    expect(supabaseSource).not.toContain("SERVICE_ROLE")
  })
})
