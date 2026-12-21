import { describe, expect, it } from "vitest"

import {
  classifyRepository,
  gsocMatchRules,
  gsocRepositories,
} from "@/lib/gsoc-classify"
import {
  extractGithubRepositoryFromUrl,
  parseRepositoryIdentity,
} from "@/lib/gsoc-github"
import {
  buildGsocImportPreview,
  mergeGsocYearPayloads,
  mergeParticipationYears,
  organizationQualifies,
  repositoriesToInsert,
  repositoryFromProject,
} from "@/lib/gsoc-import"
import {
  buildStudentActivityRowsFromRecords,
  filterRecordsByRepositoryIds,
  studentsWithActivity,
} from "@/lib/gsoc-metrics"
import { readStoredGsocMode, writeStoredGsocMode } from "@/lib/gsoc-mode"
import { scopedRepositoryIds } from "@/services/gsoc-scope"
import type { GsocOrganization, GsocRepository, Repository, StudentWithRelations } from "@/types/database"

function organization(
  overrides: Partial<GsocOrganization> & Pick<GsocOrganization, "name" | "participation_years">,
): GsocOrganization {
  return {
    id: overrides.id ?? overrides.name,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    verified_owners: [],
    gsoc_repositories: [],
    ...overrides,
  }
}

function registered(
  owner: string,
  repo: string,
  overrides: Partial<GsocRepository> = {},
): GsocRepository {
  return {
    id: `${owner}/${repo}`,
    organization_id: "org-1",
    github_owner: owner,
    github_repo: repo,
    source_year: 2024,
    source_project: "Example",
    source_url: `https://github.com/${owner}/${repo}`,
    added_manually: false,
    admin_removed: false,
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  }
}

function repository(owner: string, name: string): Repository {
  return {
    id: `${owner}/${name}`,
    github_repo_id: 1,
    owner,
    name,
    full_name: `${owner}/${name}`,
    html_url: `https://github.com/${owner}/${name}`,
    description: null,
  }
}

function student(id: string): StudentWithRelations {
  return {
    id,
    cohort_id: "c1",
    github_username: id,
    github_user_id: 1,
    full_name: id,
    github_name: id,
    avatar_url: null,
    profile_url: null,
    is_active: true,
    enrolled_at: "2026-01-01T00:00:00.000Z",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    cohorts: { id: "c1", name: "Alpha", is_active: true },
    student_sync_states: {
      student_id: id,
      last_synced_at: "2026-12-20T00:00:00.000Z",
      last_successful_sync_at: "2026-12-20T00:00:00.000Z",
      status: "success",
      error_message: null,
      retry_count: 0,
    },
  }
}

describe("GSoC organisation import", () => {
  it("imports organisations from every year in 2022-2026", () => {
    const imported = mergeGsocYearPayloads(
      [2022, 2023, 2024, 2025, 2026].map((year) => ({
        year,
        payload: { organizations: [{ name: `Org ${year}`, projects: [] }] },
      })),
    )
    expect(imported.map((row) => row.name)).toEqual(["Org 2022", "Org 2023", "Org 2024", "Org 2025", "Org 2026"])
    expect(imported.every((row) => organizationQualifies(row.participation_years))).toBe(true)
  })

  it("keeps a multi-year organisation only once and preserves every year", () => {
    const imported = mergeGsocYearPayloads([
      {
        year: 2022,
        payload: {
          organizations: [
            { name: "FOSSASIA", projects: [{ title: "Eventyay", code_url: "https://github.com/fossasia/eventyay/pull/1" }] },
          ],
        },
      },
      {
        year: 2024,
        payload: {
          organizations: [
            { name: "fossasia", projects: [{ title: "Badge", code_url: "https://github.com/fossasia/badgemagic/issues/2" }] },
          ],
        },
      },
    ])
    expect(imported).toHaveLength(1)
    expect(imported[0]?.participation_years).toEqual([2022, 2024])
    expect(imported[0]?.repositories.map((row) => `${row.github_owner}/${row.github_repo}`)).toEqual([
      "fossasia/badgemagic",
      "fossasia/eventyay",
    ])
  })

  it("imports organisations that have no GitHub repository", () => {
    const imported = mergeGsocYearPayloads([
      {
        year: 2026,
        payload: {
          organizations: [
            {
              name: "AboutCode",
              projects: [{ title: "Docs", code_url: null, project_url: "https://summerofcode.withgoogle.com/programs/2026/projects/abc" }],
            },
          ],
        },
      },
    ])
    expect(imported).toHaveLength(1)
    expect(imported[0]?.repositories).toEqual([])
    expect(organizationQualifies(imported[0]?.participation_years ?? [])).toBe(true)
  })

  it("extracts canonical repositories from valid GitHub code URLs", () => {
    expect(extractGithubRepositoryFromUrl("https://github.com/fossasia/susi_android/tree/master/app")).toEqual({
      owner: "fossasia",
      repo: "susi_android",
      fullName: "fossasia/susi_android",
    })
    expect(
      repositoryFromProject(
        { title: "SUSI", code_url: "https://github.com/fossasia/susi_android" },
        2024,
      )?.github_repo,
    ).toBe("susi_android")
  })

  it("normalises branch, blob, pull request, and .git GitHub URLs", () => {
    expect(extractGithubRepositoryFromUrl("https://github.com/apache/airflow/tree/main/")?.fullName).toBe("apache/airflow")
    expect(extractGithubRepositoryFromUrl("https://github.com/apache/airflow/blob/main/README.md")?.fullName).toBe(
      "apache/airflow",
    )
    expect(extractGithubRepositoryFromUrl("https://github.com/apache/airflow/pull/12")?.fullName).toBe("apache/airflow")
    expect(extractGithubRepositoryFromUrl("https://github.com/apache/airflow.git")?.fullName).toBe("apache/airflow")
    expect(extractGithubRepositoryFromUrl("https://github.com/apache/airflow/")?.fullName).toBe("apache/airflow")
  })

  it("uses project_url only when it identifies a GitHub repository", () => {
    expect(
      repositoryFromProject(
        {
          title: "Archive project",
          code_url: null,
          project_url: "https://summerofcode.withgoogle.com/programs/2025/projects/abc",
        },
        2025,
      ),
    ).toBeNull()
    expect(
      repositoryFromProject(
        {
          title: "Direct repo",
          code_url: "https://gist.github.com/student/abc",
          project_url: "https://github.com/fossasia/susi_server",
        },
        2025,
      )?.github_repo,
    ).toBe("susi_server")
    expect(extractGithubRepositoryFromUrl("https://example.github.io/project")).toBeNull()
  })

  it("does not create duplicate organisations or repositories when re-importing", () => {
    const existing = [
      organization({
        name: "FOSSASIA",
        participation_years: [2022],
        gsoc_repositories: [registered("fossasia", "eventyay", { added_manually: true })],
      }),
    ]
    const preview = buildGsocImportPreview(
      [
        {
          name: "FOSSASIA",
          participation_years: [2022, 2025],
          repositories: [
            {
              github_owner: "fossasia",
              github_repo: "eventyay",
              source_year: 2025,
              source_project: "Eventyay",
              source_url: "https://github.com/fossasia/eventyay",
            },
          ],
        },
      ],
      existing,
    )
    expect(preview).toHaveLength(1)
    expect(preview[0]?.existing).toBe(true)
    expect(mergeParticipationYears(existing[0]?.participation_years, [2022, 2025])).toEqual([2022, 2025])
    expect(repositoriesToInsert(existing[0]?.gsoc_repositories, preview[0]?.repositories ?? [])).toEqual([])
  })

  it("preserves manually added repositories during re-import", () => {
    const existing = [
      registered("fossasia", "manual-repo", { added_manually: true, source_year: null, source_url: "fossasia/manual-repo" }),
      registered("fossasia", "removed-repo", { admin_removed: true }),
    ]
    const incoming = [
      {
        github_owner: "fossasia",
        github_repo: "eventyay",
        source_year: 2024,
        source_project: "Eventyay",
        source_url: "https://github.com/fossasia/eventyay",
      },
      {
        github_owner: "fossasia",
        github_repo: "removed-repo",
        source_year: 2024,
        source_project: "Removed",
        source_url: "https://github.com/fossasia/removed-repo",
      },
    ]
    expect(repositoriesToInsert(existing, incoming).map((row) => row.github_repo)).toEqual(["eventyay"])
  })

  it("accepts a manually entered owner/repository identity", () => {
    expect(parseRepositoryIdentity("Apache/Airflow")).toEqual({
      owner: "apache",
      repo: "airflow",
      fullName: "apache/airflow",
    })
    expect(parseRepositoryIdentity("https://github.com/apache/airflow/issues/9")?.fullName).toBe("apache/airflow")
  })
})

describe("GSoC repository classification", () => {
  const registeredRows = [
    registered("fossasia", "susi_android"),
    registered("apache", "airflow"),
  ]
  const rules = gsocMatchRules(registeredRows, [])

  it("classifies only exact registered repositories as GSoC", () => {
    expect(classifyRepository(repository("fossasia", "susi_android"), rules)).toBe("gsoc")
    expect(classifyRepository(repository("FOSSASIA", "SUSI_ANDROID"), rules)).toBe("gsoc")
    expect(classifyRepository(repository("apache", "airflow"), rules)).toBe("gsoc")
  })

  it("leaves other repositories under the same GitHub owner as general open source", () => {
    expect(classifyRepository(repository("fossasia", "susi_web"), rules)).toBe("general")
    expect(classifyRepository(repository("apache", "spark"), rules)).toBe("general")
    expect(classifyRepository(repository("apache", "kafka"), rules)).toBe("general")
    expect(
      gsocRepositories(
        [
          repository("fossasia", "susi_android"),
          repository("fossasia", "susi_web"),
          repository("another-org", "susi_android"),
        ],
        registeredRows,
      ).map((row) => row.full_name),
    ).toEqual(["fossasia/susi_android"])
  })

  it("classifies every stored repository of a verified owner as GSoC", () => {
    const verifiedRules = gsocMatchRules(registeredRows, [
      organization({
        name: "Apache Software Foundation",
        participation_years: [2022],
        verified_owners: ["apache"],
      }),
    ])
    expect(classifyRepository(repository("apache", "airflow"), verifiedRules)).toBe("gsoc")
    expect(classifyRepository(repository("apache", "spark"), verifiedRules)).toBe("gsoc")
    expect(classifyRepository(repository("apache", "kafka"), verifiedRules)).toBe("gsoc")
    expect(classifyRepository(repository("fossasia", "susi_web"), verifiedRules)).toBe("general")
    expect(
      gsocRepositories(
        [repository("apache", "airflow"), repository("apache", "spark"), repository("fossasia", "susi_web")],
        registeredRows,
        [
          organization({
            name: "Apache Software Foundation",
            participation_years: [2022],
            verified_owners: ["Apache"],
          }),
        ],
      ).map((row) => row.full_name),
    ).toEqual(["apache/airflow", "apache/spark"])
  })

  it("classifies forks and pull requests by the canonical upstream repository", () => {
    expect(classifyRepository({ owner: "fossasia", name: "susi_android", full_name: "fossasia/susi_android" }, rules)).toBe(
      "gsoc",
    )
    expect(classifyRepository({ owner: "student-fork", name: "susi_android", full_name: "student-fork/susi_android" }, rules)).toBe(
      "general",
    )
  })
})

describe("GSoC mode filtering", () => {
  const records = {
    pullRequests: [
      {
        id: "pr-gsoc",
        github_pr_id: 1,
        student_id: "s1",
        repository_id: "fossasia/susi_android",
        number: 1,
        title: "GSoC PR",
        state: "open" as const,
        is_merged: false,
        is_draft: false,
        created_at_github: "2026-12-18T00:00:00.000Z",
        updated_at_github: "2026-12-18T00:00:00.000Z",
        closed_at: null,
        merged_at: null,
        html_url: "https://github.com/fossasia/susi_android/pull/1",
      },
      {
        id: "pr-general",
        github_pr_id: 2,
        student_id: "s1",
        repository_id: "fossasia/susi_web",
        number: 2,
        title: "General PR",
        state: "open" as const,
        is_merged: false,
        is_draft: false,
        created_at_github: "2026-12-18T00:00:00.000Z",
        updated_at_github: "2026-12-18T00:00:00.000Z",
        closed_at: null,
        merged_at: null,
        html_url: "https://github.com/fossasia/susi_web/pull/2",
      },
    ],
    issues: [],
    commits: [],
    reviews: [],
  }

  it("uses only registered repositories for GSoC statistics", () => {
    const filtered = filterRecordsByRepositoryIds(records, new Set(["fossasia/susi_android"]))
    expect(filtered.pullRequests.map((row) => row.id)).toEqual(["pr-gsoc"])
    const rows = buildStudentActivityRowsFromRecords([student("s1")], filtered)
    expect(studentsWithActivity(rows)).toBe(1)
    expect(rows[0]?.totals.prsCreated).toBe(1)
    expect(rows[0]?.totals.prsMerged).toBe(0)
  })

  it("restores the original unfiltered activity when GSoC mode is off", () => {
    writeStoredGsocMode(false)
    expect(readStoredGsocMode()).toBe(false)
    expect(scopedRepositoryIds(false, null, "all")).toBeUndefined()
    expect(records.pullRequests).toHaveLength(2)
  })
})
