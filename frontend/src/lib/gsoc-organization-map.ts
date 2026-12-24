import {
  canonicalRepositoryIdentity,
  normalizeGithubOwner,
  repositoryIdentity,
} from "@/lib/gsoc-github"
import type { GsocOrganization, GsocRepository, Repository } from "@/types/database"

export type OrganizationMappingStatus = "mapped" | "ambiguous" | "unmapped"

export type OrganizationMapping = {
  organizationId: string | null
  status: OrganizationMappingStatus
}

export function mapRepositoryToOrganization(
  repository: Pick<Repository, "owner" | "name" | "full_name">,
  organizations: GsocOrganization[],
  registeredRepositories: GsocRepository[],
): OrganizationMapping {
  const identity = canonicalRepositoryIdentity(repository)
  const owner = repository.owner?.trim()
    ? normalizeGithubOwner(repository.owner)
    : identity?.split("/")[0] ?? ""
  const repoName = identity?.split("/")[1] ?? repository.name?.trim().toLowerCase() ?? ""

  if (!owner || !repoName) {
    return { organizationId: null, status: "unmapped" }
  }

  const registeredOrgIds = [
    ...new Set(
      registeredRepositories
        .filter((row) => !row.admin_removed)
        .filter((row) => repositoryIdentity(row.github_owner, row.github_repo) === `${owner}/${repoName}`)
        .map((row) => row.organization_id),
    ),
  ]

  if (registeredOrgIds.length === 1) {
    return { organizationId: registeredOrgIds[0] ?? null, status: "mapped" }
  }
  if (registeredOrgIds.length > 1) {
    return { organizationId: null, status: "ambiguous" }
  }

  const verifiedOrgIds = organizations
    .filter((organization) =>
      (organization.verified_owners ?? []).some((value) => normalizeGithubOwner(value) === owner),
    )
    .map((organization) => organization.id)

  if (verifiedOrgIds.length === 1) {
    return { organizationId: verifiedOrgIds[0] ?? null, status: "mapped" }
  }
  if (verifiedOrgIds.length > 1) {
    return { organizationId: null, status: "ambiguous" }
  }

  return { organizationId: null, status: "unmapped" }
}

export function organizationNameById(
  organizations: GsocOrganization[],
  organizationId: string | null | undefined,
): string {
  if (!organizationId) {
    return "Unmapped"
  }
  return organizations.find((organization) => organization.id === organizationId)?.name ?? "Unknown organization"
}
