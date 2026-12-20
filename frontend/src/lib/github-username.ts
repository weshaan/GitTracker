const USERNAME_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/

export function normalizeGithubUsername(value: string): string {
  return value.trim()
}

export function validateGithubUsername(value: string): string | null {
  const username = normalizeGithubUsername(value)
  if (!username) {
    return "GitHub username is required."
  }
  if (username.length > 39) {
    return "GitHub username must be 39 characters or fewer."
  }
  if (!USERNAME_PATTERN.test(username)) {
    return "Enter a valid GitHub username using letters, numbers, and single hyphens."
  }
  return null
}
