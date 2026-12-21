import { gsocRepositories, verifiedGithubOwners } from "@/lib/gsoc-classify"
import { visibleRepositories } from "@/lib/gsoc-import"
import { listGsocOrganizations, listGsocRepositories } from "@/services/gsoc-organizations"
import { listRepositories } from "@/services/repositories"
import type { GsocOrganization, GsocRepository, Repository } from "@/types/database"

export type GsocClassification = {
  organizations: GsocOrganization[]
  registeredRepositories: GsocRepository[]
  repositories: Repository[]
  gsocRepositories: Repository[]
  gsocRepositoryIds: string[]
  registeredRepositoryCount: number
  verifiedOwnerCount: number
}

export async function loadGsocClassification(): Promise<GsocClassification> {
  const [organizations, registeredRepositories, repositories] = await Promise.all([
    listGsocOrganizations(),
    listGsocRepositories(),
    listRepositories(),
  ])
  const visible = visibleRepositories(registeredRepositories)
  const classified = gsocRepositories(repositories, visible, organizations)
  return {
    organizations,
    registeredRepositories: visible,
    repositories,
    gsocRepositories: classified,
    gsocRepositoryIds: classified.map((repository) => repository.id),
    registeredRepositoryCount: visible.length,
    verifiedOwnerCount: verifiedGithubOwners(organizations).size,
  }
}

export function scopedRepositoryIds(
  gsocMode: boolean,
  classification: GsocClassification | null,
  repositoryId: string,
): string[] | undefined {
  if (!gsocMode) {
    return undefined
  }
  const ids = classification?.gsocRepositoryIds ?? []
  if (repositoryId !== "all") {
    return ids.includes(repositoryId) ? [repositoryId] : []
  }
  return ids
}
