const USERNAME_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/
const REPO_PATTERN = /^[A-Za-z0-9._-]+$/

const RESERVED_OWNERS = new Set([
  "about",
  "apps",
  "collections",
  "enterprise",
  "events",
  "explore",
  "features",
  "gist",
  "github",
  "issues",
  "login",
  "marketplace",
  "notifications",
  "orgs",
  "organizations",
  "pricing",
  "pulls",
  "search",
  "security",
  "settings",
  "signup",
  "sponsors",
  "topics",
  "trending",
])

export type GithubRepositoryIdentity = {
  owner: string
  repo: string
  fullName: string
}

export function normalizeGithubOwner(value: string): string {
  return value.trim().replace(/^@/, "").toLowerCase()
}

export function normalizeGithubRepo(value: string): string {
  return value.trim().replace(/\.git$/i, "").toLowerCase()
}

export function repositoryIdentity(owner: string, repo: string): string {
  return `${normalizeGithubOwner(owner)}/${normalizeGithubRepo(repo)}`
}

export function parseGithubOwnerInput(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }
  const fromUrl = extractGithubRepositoryFromUrl(trimmed)
  if (fromUrl) {
    return fromUrl.owner
  }
  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.toLowerCase()
    if (host === "github.com" || host === "www.github.com") {
      const owner = parsed.pathname.split("/").filter(Boolean)[0]
      if (owner && !validateGithubOwner(owner)) {
        return normalizeGithubOwner(owner)
      }
    }
  } catch {
    // Treat the value as a login when it is not a URL.
  }
  return validateGithubOwner(trimmed) ? null : normalizeGithubOwner(trimmed)
}

export function validateGithubOwner(value: string): string | null {
  const owner = normalizeGithubOwner(value)
  if (!owner) {
    return "GitHub owner is required."
  }
  if (owner.length > 39) {
    return "GitHub owner must be 39 characters or fewer."
  }
  if (!USERNAME_PATTERN.test(owner) || RESERVED_OWNERS.has(owner)) {
    return "Enter a valid GitHub owner using letters, numbers, and single hyphens."
  }
  return null
}

export function validateGithubRepo(value: string): string | null {
  const repo = normalizeGithubRepo(value)
  if (!repo) {
    return "GitHub repository name is required."
  }
  if (repo.length > 100) {
    return "GitHub repository name must be 100 characters or fewer."
  }
  if (!REPO_PATTERN.test(repo) || repo === "." || repo === "..") {
    return "Enter a valid GitHub repository name."
  }
  return null
}

export function extractGithubRepositoryFromUrl(
  value: string | null | undefined,
): GithubRepositoryIdentity | null {
  if (!value || !value.trim()) {
    return null
  }

  let parsed: URL
  try {
    parsed = new URL(value.trim())
  } catch {
    return null
  }

  const host = parsed.hostname.toLowerCase()
  if (host === "gist.github.com" || host === "gist.githubusercontent.com") {
    return null
  }
  if (host === "github.io" || host.endsWith(".github.io")) {
    return null
  }
  if (host !== "github.com" && host !== "www.github.com") {
    return null
  }

  const parts = parsed.pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part))
  const owner = parts[0]
  const repo = parts[1]
  if (!owner || !repo) {
    return null
  }

  const normalizedOwner = normalizeGithubOwner(owner)
  const normalizedRepo = normalizeGithubRepo(repo)
  if (validateGithubOwner(normalizedOwner) || validateGithubRepo(normalizedRepo)) {
    return null
  }

  return {
    owner: normalizedOwner,
    repo: normalizedRepo,
    fullName: `${normalizedOwner}/${normalizedRepo}`,
  }
}

export function parseRepositoryIdentity(value: string): GithubRepositoryIdentity | null {
  const trimmed = value.trim()
  if (!trimmed) {
    return null
  }

  const fromUrl = extractGithubRepositoryFromUrl(trimmed)
  if (fromUrl) {
    return fromUrl
  }

  const withoutGit = trimmed.replace(/\.git$/i, "")
  const parts = withoutGit.split("/").map((part) => part.trim()).filter(Boolean)
  if (parts.length !== 2) {
    return null
  }

  const owner = normalizeGithubOwner(parts[0] ?? "")
  const repo = normalizeGithubRepo(parts[1] ?? "")
  if (validateGithubOwner(owner) || validateGithubRepo(repo)) {
    return null
  }

  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`,
  }
}

export function canonicalRepositoryIdentity(repository: {
  owner?: string | null
  name?: string | null
  full_name?: string | null
}): string | null {
  if (repository.owner?.trim() && repository.name?.trim()) {
    return repositoryIdentity(repository.owner, repository.name)
  }
  const fullName = repository.full_name?.trim()
  if (!fullName || !fullName.includes("/")) {
    return null
  }
  const [owner, repo] = fullName.split("/")
  if (!owner || !repo) {
    return null
  }
  return repositoryIdentity(owner, repo)
}
