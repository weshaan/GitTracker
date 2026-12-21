import { parseCsv } from "@/lib/csv"
import { normalizeGithubUsername, validateGithubUsername } from "@/lib/github-username"

export const CSV_ENROLLMENT_HEADERS = [
  "student_name",
  "github_username",
  "cohort_name",
  "enrolled_at",
] as const

export type EnrollmentInput = {
  fullName: string
  githubUsername: string
  cohortId: string
  enrolledAt?: string
}

export type CsvPreviewRow = {
  line: number
  fullName: string
  githubUsername: string
  cohortName: string
  enrolledAt: string
  errors: string[]
  valid: boolean
}

export function normalizeStudentName(value: string): string {
  return value.trim().replace(/\s+/g, " ")
}

export function validateStudentName(value: string): string | null {
  const name = normalizeStudentName(value)
  if (!name) {
    return "Student name is required."
  }
  if (name.length > 200) {
    return "Student name must be 200 characters or fewer."
  }
  return null
}

export function parseEnrolledAt(value: string): { iso: string | null; error: string | null } {
  const trimmed = value.trim()
  if (!trimmed) {
    return { iso: null, error: null }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = Date.parse(`${trimmed}T00:00:00.000Z`)
    if (Number.isNaN(parsed)) {
      return { iso: null, error: "Enrollment date must be a valid UTC date." }
    }
    return { iso: `${trimmed}T00:00:00.000Z`, error: null }
  }
  const parsed = Date.parse(trimmed)
  if (Number.isNaN(parsed)) {
    return { iso: null, error: "Enrollment date must be YYYY-MM-DD or an ISO timestamp." }
  }
  return { iso: new Date(parsed).toISOString(), error: null }
}

export function validateEnrollmentInput(
  input: EnrollmentInput,
  existingUsernames: string[],
  options?: { ignoreUsername?: string },
): string | null {
  const nameError = validateStudentName(input.fullName)
  if (nameError) {
    return nameError
  }
  const usernameError = validateGithubUsername(input.githubUsername)
  if (usernameError) {
    return usernameError
  }
  if (!input.cohortId) {
    return "Select a cohort."
  }
  const username = normalizeGithubUsername(input.githubUsername).toLowerCase()
  const ignore = options?.ignoreUsername?.toLowerCase()
  const duplicate = existingUsernames.some(
    (existing) => existing.toLowerCase() === username && existing.toLowerCase() !== ignore,
  )
  if (duplicate) {
    return "That GitHub username is already enrolled."
  }
  if (input.enrolledAt) {
    const enrolled = parseEnrolledAt(input.enrolledAt)
    if (enrolled.error) {
      return enrolled.error
    }
  }
  return null
}

export function previewCsvEnrollment(
  text: string,
  existingUsernames: string[],
  cohortNames: string[],
): { rows: CsvPreviewRow[]; fileError: string | null } {
  const parsed = parseCsv(text)
  if (parsed.error) {
    return { rows: [], fileError: parsed.error }
  }

  const headers = parsed.headers.map((header) => header.toLowerCase())
  const missing = CSV_ENROLLMENT_HEADERS.filter((header) => !headers.includes(header))
  if (missing.length > 0) {
    return {
      rows: [],
      fileError: `CSV is missing required columns: ${missing.join(", ")}.`,
    }
  }

  const existing = new Set(existingUsernames.map((username) => username.toLowerCase()))
  const cohorts = new Set(cohortNames.map((name) => name.toLowerCase()))
  const seen = new Map<string, number>()

  const rows = parsed.rows.map((row, index) => {
    const normalized = Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key.toLowerCase(), value]),
    )
    const fullName = normalizeStudentName(normalized.student_name ?? "")
    const githubUsername = (normalized.github_username ?? "").trim()
    const cohortName = (normalized.cohort_name ?? "").trim()
    const enrolledAt = (normalized.enrolled_at ?? "").trim()
    const errors: string[] = []
    const nameError = validateStudentName(fullName)
    if (nameError) {
      errors.push(nameError)
    }
    const usernameError = validateGithubUsername(githubUsername)
    if (usernameError) {
      errors.push(usernameError)
    }
    if (!cohortName) {
      errors.push("cohort_name is required.")
    } else if (!cohorts.has(cohortName.toLowerCase())) {
      errors.push(`Cohort "${cohortName}" does not exist.`)
    }
    const enrolled = parseEnrolledAt(enrolledAt)
    if (enrolled.error) {
      errors.push(enrolled.error)
    }

    const key = githubUsername.toLowerCase()
    if (key) {
      if (existing.has(key)) {
        errors.push("Username is already enrolled.")
      }
      const firstLine = seen.get(key)
      if (firstLine) {
        errors.push(`Duplicate username in this file (first seen on row ${firstLine}).`)
      } else {
        seen.set(key, index + 2)
      }
    }

    return {
      line: index + 2,
      fullName,
      githubUsername,
      cohortName,
      enrolledAt,
      errors,
      valid: errors.length === 0,
    }
  })

  return { rows, fileError: null }
}
