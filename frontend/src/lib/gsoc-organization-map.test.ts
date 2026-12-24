import { describe, expect, it } from "vitest"

import { mapRepositoryToOrganization } from "@/lib/gsoc-organization-map"
import type { GsocOrganization, GsocRepository } from "@/types/database"

const organizations: GsocOrganization[] = [
  {
    id: "org-a",
    name: "Org A",
    participation_years: [2025],
    verified_owners: ["example-org"],
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "org-b",
    name: "Org B",
    participation_years: [2025],
    verified_owners: ["shared-owner"],
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "org-c",
    name: "Org C",
    participation_years: [2025],
    verified_owners: ["shared-owner"],
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
  },
]

const registered: GsocRepository[] = [
  {
    id: "repo-1",
    organization_id: "org-a",
    github_owner: "example-org",
    github_repo: "tracker",
    source_year: 2025,
    source_project: null,
    source_url: null,
    added_manually: false,
    admin_removed: false,
    created_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "repo-2",
    organization_id: "org-b",
    github_owner: "dup-org",
    github_repo: "shared",
    source_year: 2025,
    source_project: null,
    source_url: null,
    added_manually: false,
    admin_removed: false,
    created_at: "2026-12-01T00:00:00.000Z",
  },
  {
    id: "repo-3",
    organization_id: "org-c",
    github_owner: "dup-org",
    github_repo: "shared",
    source_year: 2025,
    source_project: null,
    source_url: null,
    added_manually: false,
    admin_removed: false,
    created_at: "2026-12-01T00:00:00.000Z",
  },
]

describe("mapRepositoryToOrganization", () => {
  it("maps a uniquely registered repository", () => {
    expect(
      mapRepositoryToOrganization(
        { owner: "example-org", name: "tracker", full_name: "example-org/tracker" },
        organizations,
        registered,
      ),
    ).toEqual({ organizationId: "org-a", status: "mapped" })
  })

  it("maps a unique verified owner when the repository is not registered", () => {
    expect(
      mapRepositoryToOrganization(
        { owner: "example-org", name: "other", full_name: "example-org/other" },
        organizations,
        registered,
      ),
    ).toEqual({ organizationId: "org-a", status: "mapped" })
  })

  it("does not map a repository registered under two organizations", () => {
    expect(
      mapRepositoryToOrganization(
        { owner: "dup-org", name: "shared", full_name: "dup-org/shared" },
        organizations,
        registered,
      ),
    ).toEqual({ organizationId: null, status: "ambiguous" })
  })

  it("does not map a verified owner shared by two organizations", () => {
    expect(
      mapRepositoryToOrganization(
        { owner: "shared-owner", name: "tool", full_name: "shared-owner/tool" },
        organizations,
        registered,
      ),
    ).toEqual({ organizationId: null, status: "ambiguous" })
  })

  it("leaves unrelated repositories unmapped", () => {
    expect(
      mapRepositoryToOrganization(
        { owner: "personal", name: "notes", full_name: "personal/notes" },
        organizations,
        registered,
      ),
    ).toEqual({ organizationId: null, status: "unmapped" })
  })
})
