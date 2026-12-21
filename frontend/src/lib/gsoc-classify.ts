import {
  canonicalRepositoryIdentity,
  normalizeGithubOwner,
  repositoryIdentity,
} from "@/lib/gsoc-github"
import type { GsocOrganization, GsocRepository, Repository } from "@/types/database"

export type RepositoryClassification = "gsoc" | "general"

export type GsocMatchRules = {
  identities: Set<string>
  verifiedOwners: Set<string>
}

export function registeredRepositoryIdentities(repositories: GsocRepository[]): Set<string> {
  const identities = new Set<string>()
  for (const repository of repositories) {
    if (repository.admin_removed) {
      continue
    }
    identities.add(repositoryIdentity(repository.github_owner, repository.github_repo))
  }
  return identities
}

export function verifiedGithubOwners(organizations: GsocOrganization[]): Set<string> {
  const owners = new Set<string>()
  for (const organization of organizations) {
    for (const owner of organization.verified_owners ?? []) {
      const normalized = normalizeGithubOwner(owner)
      if (normalized) {
        owners.add(normalized)
      }
    }
  }
  return owners
}

export function gsocMatchRules(
  registeredRepositories: GsocRepository[],
  organizations: GsocOrganization[],
): GsocMatchRules {
  return {
    identities: registeredRepositoryIdentities(registeredRepositories),
    verifiedOwners: verifiedGithubOwners(organizations),
  }
}

export function classifyRepositoryIdentity(
  identity: string | null | undefined,
  rules: GsocMatchRules,
): RepositoryClassification {
  if (!identity) {
    return "general"
  }
  const normalized = identity.toLowerCase()
  if (rules.identities.has(normalized)) {
    return "gsoc"
  }
  const owner = normalized.split("/")[0]
  return owner && rules.verifiedOwners.has(owner) ? "gsoc" : "general"
}

export function classifyRepository(
  repository: Pick<Repository, "owner" | "name" | "full_name">,
  rules: GsocMatchRules,
): RepositoryClassification {
  const identity = canonicalRepositoryIdentity(repository)
  if (classifyRepositoryIdentity(identity, rules) === "gsoc") {
    return "gsoc"
  }
  const owner = repository.owner?.trim() ? normalizeGithubOwner(repository.owner) : identity?.split("/")[0]
  return owner && rules.verifiedOwners.has(owner) ? "gsoc" : "general"
}

export function gsocRepositories(
  repositories: Repository[],
  registeredRepositories: GsocRepository[],
  organizations: GsocOrganization[] = [],
): Repository[] {
  const rules = gsocMatchRules(registeredRepositories, organizations)
  return repositories.filter((repository) => classifyRepository(repository, rules) === "gsoc")
}

export function gsocRepositoryIds(
  repositories: Repository[],
  registeredRepositories: GsocRepository[],
  organizations: GsocOrganization[] = [],
): string[] {
  return gsocRepositories(repositories, registeredRepositories, organizations).map((repository) => repository.id)
}

export function filterRepositoriesByIds<T extends { repository_id?: string | null }>(
  rows: T[],
  repositoryIds: Set<string>,
): T[] {
  return rows.filter((row) => row.repository_id && repositoryIds.has(row.repository_id))
}
