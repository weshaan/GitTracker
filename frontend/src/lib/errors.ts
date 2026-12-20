export function queryErrorMessage(error: unknown, fallback = "The database query failed."): string {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return error.message
  }
  if (error instanceof Error) {
    return error.message
  }
  return fallback
}
