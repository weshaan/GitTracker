const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password."
const GENERIC_AUTH_MESSAGE = "Unable to sign in. Please try again."
const NOT_ADMIN_MESSAGE =
  "This account is not authorized to access the admin application."

export function mapAuthError(error: unknown): string {
  if (!error) {
    return GENERIC_AUTH_MESSAGE
  }

  const message =
    typeof error === "string"
      ? error
      : error instanceof Error
        ? error.message
        : typeof error === "object" &&
            "message" in error &&
            typeof error.message === "string"
          ? error.message
          : ""

  const normalized = message.toLowerCase()

  if (
    normalized.includes("invalid login credentials") ||
    normalized.includes("invalid credentials") ||
    normalized.includes("email not confirmed")
  ) {
    return INVALID_CREDENTIALS_MESSAGE
  }

  if (normalized.includes("not authorized") || normalized.includes("not an admin")) {
    return NOT_ADMIN_MESSAGE
  }

  if (normalized.includes("network") || normalized.includes("fetch")) {
    return "Unable to reach the authentication service. Check your connection and try again."
  }

  if (message.trim().length > 0) {
    return message
  }

  return GENERIC_AUTH_MESSAGE
}

export function getNotAdminMessage(): string {
  return NOT_ADMIN_MESSAGE
}

export function validateLoginInput(email: string, password: string): string | null {
  const trimmedEmail = email.trim()

  if (!trimmedEmail) {
    return "Email is required."
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    return "Enter a valid email address."
  }

  if (!password) {
    return "Password is required."
  }

  return null
}
