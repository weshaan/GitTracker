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

  it("keeps GSoC organisations behind administrator policies", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261220220000_gsoc_organizations.sql"),
      "utf8",
    )
    expect(migration).toContain("ALTER TABLE public.gsoc_organizations ENABLE ROW LEVEL SECURITY")
    expect(migration).toContain("gsoc_organizations_admin_select")
    expect(migration).toContain("public.is_admin()")
    expect(migration).toContain("REVOKE ALL ON TABLE public.gsoc_organizations FROM anon, authenticated, PUBLIC")
  })

  it("keeps GSoC repositories behind administrator policies", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261220230000_gsoc_repositories.sql"),
      "utf8",
    )
    expect(migration).toContain("ALTER TABLE public.gsoc_repositories ENABLE ROW LEVEL SECURITY")
    expect(migration).toContain("gsoc_repositories_admin_select")
    expect(migration).toContain("DROP COLUMN IF EXISTS github_owners")
    expect(migration).toContain("REVOKE ALL ON TABLE public.gsoc_repositories FROM anon, authenticated, PUBLIC")
  })

  it("stores verified GSoC owners on organisations", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261221010000_gsoc_verified_owners.sql"),
      "utf8",
    )
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS verified_owners text[]")
  })

  it("keeps mentor records behind administrator and self-read policies", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261222180000_mentors.sql"),
      "utf8",
    )
    expect(migration).toContain("CREATE TABLE public.mentors")
    expect(migration).toContain("ALTER TABLE public.mentors ENABLE ROW LEVEL SECURITY")
    expect(migration).toContain("mentors_admin_select")
    expect(migration).toContain("mentors_select_own")
    expect(migration).toContain("public.is_admin()")
    expect(migration).toContain("REVOKE ALL ON TABLE public.mentors FROM anon, authenticated, PUBLIC")
    expect(migration).not.toContain("mentors_self_update")
  })

  it("stores administrator-entered student names separately from GitHub profile names", () => {
    const migration = readFileSync(
      path.join(repoRoot, "supabase/migrations/20261221100000_student_full_name.sql"),
      "utf8",
    )
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS full_name text")
    expect(migration).toContain("students_full_name_not_blank")
  })

  it("does not place a service-role key in frontend source", () => {
    const envSource = readFileSync(path.join(repoRoot, "frontend/src/lib/env.ts"), "utf8")
    const supabaseSource = readFileSync(path.join(repoRoot, "frontend/src/lib/supabase.ts"), "utf8")
    expect(envSource).toContain("VITE_SUPABASE_ANON_KEY")
    expect(envSource).not.toContain("VITE_SUPABASE_SERVICE_ROLE")
    expect(supabaseSource).not.toContain("SERVICE_ROLE")
  })

  it("keeps mentor provisioning on the server", () => {
    const functionSource = readFileSync(
      path.join(repoRoot, "supabase/functions/provision-mentor/index.ts"),
      "utf8",
    )
    const frontendMentors = readFileSync(
      path.join(repoRoot, "frontend/src/services/mentors.ts"),
      "utf8",
    )
    expect(functionSource).toContain("SUPABASE_SERVICE_ROLE_KEY")
    expect(functionSource).toContain("Only administrators can provision mentor accounts.")
    expect(frontendMentors).toContain('functions.invoke("provision-mentor"')
    expect(frontendMentors).not.toContain("SERVICE_ROLE")
  })
})
