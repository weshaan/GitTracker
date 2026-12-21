import {
  extractGithubRepositoryFromUrl,
  repositoryIdentity,
} from "@/lib/gsoc-github"
import type { GsocOrganization, GsocRepository } from "@/types/database"

export const GSOC_IMPORT_YEARS = [2022, 2023, 2024, 2025, 2026] as const

export type GsocYear = (typeof GSOC_IMPORT_YEARS)[number]

export type GsocApiProject = {
  title?: string | null
  code_url?: string | null
  project_url?: string | null
}

export type GsocApiOrganization = {
  name?: string | null
  projects?: GsocApiProject[] | null
}

export type GsocYearPayload = {
  year?: number
  organizations?: GsocApiOrganization[] | null
}

export type ImportedGsocRepository = {
  github_owner: string
  github_repo: string
  source_year: number
  source_project: string | null
  source_url: string
}

export type ImportedGsocOrganization = {
  name: string
  participation_years: number[]
  repositories: ImportedGsocRepository[]
}

export type GsocImportPreviewRow = ImportedGsocOrganization & {
  existing: boolean
  preserved_manual_repositories: string[]
}

function organizationKey(name: string): string {
  return name.trim().toLowerCase()
}

function uniqueSortedYears(years: number[]): number[] {
  return [...new Set(years.filter((year) => GSOC_IMPORT_YEARS.includes(year as GsocYear)))].sort(
    (left, right) => left - right,
  )
}

export function repositoryFromProject(
  project: GsocApiProject,
  year: number,
): ImportedGsocRepository | null {
  const fromCode = extractGithubRepositoryFromUrl(project.code_url)
  if (fromCode && project.code_url) {
    return {
      github_owner: fromCode.owner,
      github_repo: fromCode.repo,
      source_year: year,
      source_project: project.title?.trim() || null,
      source_url: project.code_url.trim(),
    }
  }

  const fromProject = extractGithubRepositoryFromUrl(project.project_url)
  if (fromProject && project.project_url) {
    return {
      github_owner: fromProject.owner,
      github_repo: fromProject.repo,
      source_year: year,
      source_project: project.title?.trim() || null,
      source_url: project.project_url.trim(),
    }
  }

  return null
}

function uniqueRepositories(repositories: ImportedGsocRepository[]): ImportedGsocRepository[] {
  const byIdentity = new Map<string, ImportedGsocRepository>()
  for (const repository of repositories) {
    const key = repositoryIdentity(repository.github_owner, repository.github_repo)
    if (!byIdentity.has(key)) {
      byIdentity.set(key, repository)
    }
  }
  return [...byIdentity.values()].sort((left, right) =>
    repositoryIdentity(left.github_owner, left.github_repo).localeCompare(
      repositoryIdentity(right.github_owner, right.github_repo),
    ),
  )
}

export function mergeGsocYearPayloads(
  payloads: Array<{ year: number; payload: GsocYearPayload }>,
): ImportedGsocOrganization[] {
  const byName = new Map<string, ImportedGsocOrganization>()

  for (const { year, payload } of payloads) {
    if (!GSOC_IMPORT_YEARS.includes(year as GsocYear)) {
      continue
    }
    for (const organization of payload.organizations ?? []) {
      const name = organization.name?.trim()
      if (!name) {
        continue
      }
      const key = organizationKey(name)
      const current = byName.get(key) ?? {
        name,
        participation_years: [],
        repositories: [],
      }
      current.participation_years = uniqueSortedYears([...current.participation_years, year])
      const repositories = [...current.repositories]
      for (const project of organization.projects ?? []) {
        const extracted = repositoryFromProject(project ?? {}, year)
        if (extracted) {
          repositories.push(extracted)
        }
      }
      current.repositories = uniqueRepositories(repositories)
      byName.set(key, current)
    }
  }

  return [...byName.values()].sort((left, right) => left.name.localeCompare(right.name))
}

export function mergeParticipationYears(
  existing: number[] | null | undefined,
  incoming: number[],
): number[] {
  return uniqueSortedYears([...(existing ?? []), ...incoming])
}

export function visibleRepositories(repositories: GsocRepository[] | null | undefined): GsocRepository[] {
  return (repositories ?? []).filter((repository) => !repository.admin_removed)
}

export function repositoriesToInsert(
  existing: GsocRepository[] | null | undefined,
  incoming: ImportedGsocRepository[],
): ImportedGsocRepository[] {
  const seen = new Set(
    (existing ?? []).map((repository) =>
      repositoryIdentity(repository.github_owner, repository.github_repo),
    ),
  )
  return incoming.filter((repository) => {
    const key = repositoryIdentity(repository.github_owner, repository.github_repo)
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

export function buildGsocImportPreview(
  imported: ImportedGsocOrganization[],
  existing: GsocOrganization[],
): GsocImportPreviewRow[] {
  const existingByName = new Map(existing.map((row) => [organizationKey(row.name), row]))
  return imported.map((row) => {
    const current = existingByName.get(organizationKey(row.name)) ?? null
    return {
      ...row,
      existing: Boolean(current),
      preserved_manual_repositories: visibleRepositories(current?.gsoc_repositories)
        .filter((repository) => repository.added_manually)
        .map((repository) => repositoryIdentity(repository.github_owner, repository.github_repo)),
    }
  })
}

export function organizationQualifies(years: number[]): boolean {
  return uniqueSortedYears(years).length > 0
}
