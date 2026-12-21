import {
  mergeParticipationYears,
  repositoriesToInsert,
  visibleRepositories,
  type ImportedGsocOrganization,
} from "@/lib/gsoc-import"
import {
  normalizeGithubOwner,
  parseGithubOwnerInput,
  parseRepositoryIdentity,
  repositoryIdentity,
} from "@/lib/gsoc-github"
import { fetchAllRows, throwIfError } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type { GsocOrganization, GsocRepository } from "@/types/database"

const ORGANIZATION_SELECT = "id, name, participation_years, verified_owners, created_at, updated_at"

function normalizeVerifiedOwners(owners: string[] | null | undefined): string[] {
  return [...new Set((owners ?? []).map(normalizeGithubOwner).filter(Boolean))].sort((left, right) =>
    left.localeCompare(right),
  )
}
const REPOSITORY_SELECT =
  "id, organization_id, github_owner, github_repo, source_year, source_project, source_url, added_manually, admin_removed, created_at"

function normalizeOrganization(
  row: GsocOrganization,
  repositories: GsocRepository[],
): GsocOrganization {
  return {
    ...row,
    participation_years: [...(row.participation_years ?? [])].sort((left, right) => left - right),
    verified_owners: normalizeVerifiedOwners(row.verified_owners),
    gsoc_repositories: repositories
      .filter((repository) => repository.organization_id === row.id)
      .sort((left, right) =>
        repositoryIdentity(left.github_owner, left.github_repo).localeCompare(
          repositoryIdentity(right.github_owner, right.github_repo),
        ),
      ),
  }
}

export async function listGsocRepositories(): Promise<GsocRepository[]> {
  const client = requireSupabase()
  return fetchAllRows<GsocRepository>((from, to) =>
    client.from("gsoc_repositories").select(REPOSITORY_SELECT).order("github_owner").range(from, to),
  )
}

export async function listGsocOrganizations(): Promise<GsocOrganization[]> {
  const client = requireSupabase()
  const [organizations, repositories] = await Promise.all([
    fetchAllRows<GsocOrganization>((from, to) =>
      client.from("gsoc_organizations").select(ORGANIZATION_SELECT).order("name").range(from, to),
    ),
    listGsocRepositories(),
  ])
  return organizations.map((row) => normalizeOrganization(row, repositories))
}

export async function saveImportedGsocOrganizations(
  imported: ImportedGsocOrganization[],
): Promise<{ insertedOrganizations: number; updatedOrganizations: number; insertedRepositories: number }> {
  const client = requireSupabase()
  const existing = await listGsocOrganizations()
  const existingByName = new Map(existing.map((row) => [row.name.trim().toLowerCase(), row]))
  let insertedOrganizations = 0
  let updatedOrganizations = 0
  let insertedRepositories = 0

  for (const incoming of imported) {
    const current = existingByName.get(incoming.name.trim().toLowerCase()) ?? null
    const years = mergeParticipationYears(current?.participation_years, incoming.participation_years)
    let organizationId = current?.id ?? null

    if (current) {
      const { error } = await client
        .from("gsoc_organizations")
        .update({ participation_years: years })
        .eq("id", current.id)
      throwIfError(error, `Unable to update ${incoming.name}.`)
      updatedOrganizations += 1
    } else {
      const { data, error } = await client
        .from("gsoc_organizations")
        .insert({
          name: incoming.name,
          participation_years: years,
        })
        .select("id")
        .single()
      throwIfError(error, `Unable to import ${incoming.name}.`)
      organizationId = data?.id ?? null
      insertedOrganizations += 1
    }

    if (!organizationId) {
      throw new Error(`Unable to save ${incoming.name}.`)
    }

    const toInsert = repositoriesToInsert(current?.gsoc_repositories, incoming.repositories)
    if (toInsert.length === 0) {
      continue
    }

    const { error } = await client.from("gsoc_repositories").insert(
      toInsert.map((repository) => ({
        organization_id: organizationId,
        github_owner: repository.github_owner,
        github_repo: repository.github_repo,
        source_year: repository.source_year,
        source_project: repository.source_project,
        source_url: repository.source_url,
        added_manually: false,
        admin_removed: false,
      })),
    )
    throwIfError(error, `Unable to register repositories for ${incoming.name}.`)
    insertedRepositories += toInsert.length
  }

  return { insertedOrganizations, updatedOrganizations, insertedRepositories }
}

export async function addGsocRepository(
  organizationId: string,
  identityInput: string,
): Promise<void> {
  const identity = parseRepositoryIdentity(identityInput)
  if (!identity) {
    throw new Error("Enter a GitHub repository as owner/name or a GitHub repository URL.")
  }

  const client = requireSupabase()
  const existing = (await listGsocRepositories()).find(
    (repository) =>
      repository.organization_id === organizationId &&
      repositoryIdentity(repository.github_owner, repository.github_repo) === identity.fullName,
  )

  if (existing && !existing.admin_removed) {
    throw new Error("That repository is already registered for this organisation.")
  }

  if (existing?.admin_removed) {
    const { error } = await client
      .from("gsoc_repositories")
      .update({
        admin_removed: false,
        added_manually: true,
        source_url: identityInput.trim(),
        source_project: null,
        source_year: null,
      })
      .eq("id", existing.id)
    throwIfError(error, "Unable to restore the repository.")
    return
  }

  const { error } = await client.from("gsoc_repositories").insert({
    organization_id: organizationId,
    github_owner: identity.owner,
    github_repo: identity.repo,
    source_year: null,
    source_project: null,
    source_url: identityInput.trim(),
    added_manually: true,
    admin_removed: false,
  })
  throwIfError(error, "Unable to add the repository.")
}

export async function addGsocVerifiedOwner(organizationId: string, ownerInput: string): Promise<void> {
  const owner = parseGithubOwnerInput(ownerInput)
  if (!owner) {
    throw new Error("Enter a GitHub owner login or a GitHub URL.")
  }

  const organizations = await listGsocOrganizations()
  const organization = organizations.find((row) => row.id === organizationId)
  if (!organization) {
    throw new Error("GSoC organisation was not found.")
  }
  if (organization.verified_owners.includes(owner)) {
    throw new Error("That GitHub owner is already verified for this organisation.")
  }

  const client = requireSupabase()
  const { error } = await client
    .from("gsoc_organizations")
    .update({ verified_owners: normalizeVerifiedOwners([...organization.verified_owners, owner]) })
    .eq("id", organizationId)
  throwIfError(error, "Unable to verify the GitHub owner.")
}

export async function removeGsocVerifiedOwner(organizationId: string, ownerInput: string): Promise<void> {
  const owner = normalizeGithubOwner(ownerInput)
  const organizations = await listGsocOrganizations()
  const organization = organizations.find((row) => row.id === organizationId)
  if (!organization) {
    throw new Error("GSoC organisation was not found.")
  }

  const client = requireSupabase()
  const { error } = await client
    .from("gsoc_organizations")
    .update({
      verified_owners: organization.verified_owners.filter((value) => value !== owner),
    })
    .eq("id", organizationId)
  throwIfError(error, "Unable to remove the verified GitHub owner.")
}

export async function removeGsocRepository(repositoryId: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client
    .from("gsoc_repositories")
    .update({ admin_removed: true })
    .eq("id", repositoryId)
  throwIfError(error, "Unable to remove the repository.")
}

export function organizationRepositoryCount(organization: GsocOrganization): number {
  return visibleRepositories(organization.gsoc_repositories).length
}
