function readErrorMessage(error: unknown): string {
  if (typeof error === "string") {
    return error
  }
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message
  }
  if (error instanceof Error) {
    return error.message
  }
  return ""
}

export function queryErrorMessage(error: unknown, fallback = "The database query failed."): string {
  const message = readErrorMessage(error)
  const normalized = message.toLowerCase()

  if (
    normalized.includes("jwt expired") ||
    normalized.includes("invalid jwt") ||
    normalized.includes("session expired") ||
    normalized.includes("refresh token")
  ) {
    return "Your session expired. Sign in again to continue."
  }

  if (
    normalized.includes("statement timeout") ||
    normalized.includes("canceling statement") ||
    normalized.includes("query timeout")
  ) {
    return "The database query took too long. Try again."
  }

  if (
    normalized.includes("failed to fetch") ||
    normalized.includes("network") ||
    normalized.includes("fetch") ||
    normalized.includes("timeout") ||
    normalized.includes("offline")
  ) {
    return "Unable to reach the database. Check the connection and try again."
  }

  if (message.trim().length > 0) {
    return message
  }

  return fallback
}
