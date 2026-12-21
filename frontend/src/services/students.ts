import {
  normalizeStudentName,
  parseEnrolledAt,
  validateEnrollmentInput,
  type EnrollmentInput,
} from "@/lib/enrollment"
import { normalizeGithubUsername } from "@/lib/github-username"
import { fetchAllRows, firstRelation, throwIfError } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type { Cohort, Student, StudentSyncState, StudentWithRelations } from "@/types/database"

const STUDENT_SELECT =
  "id, cohort_id, github_username, github_user_id, full_name, github_name, avatar_url, profile_url, is_active, enrolled_at, created_at, updated_at, cohorts(id, name, is_active), student_sync_states(student_id, last_synced_at, last_successful_sync_at, status, error_message, retry_count)"

export type StudentUpdateInput = {
  fullName: string
  githubUsername: string
  cohortId: string
  enrolledAt: string
  isActive: boolean
}

function normalizeStudent(row: unknown): StudentWithRelations {
  const student = row as StudentWithRelations & {
    cohorts: StudentWithRelations["cohorts"] | Array<Pick<Cohort, "id" | "name" | "is_active">>
    student_sync_states: StudentSyncState | StudentSyncState[] | null
  }
  return {
    ...student,
    cohorts: firstRelation(student.cohorts),
    student_sync_states: firstRelation(student.student_sync_states),
  }
}

export async function listStudents(): Promise<StudentWithRelations[]> {
  const client = requireSupabase()
  const rows = await fetchAllRows<unknown>((from, to) =>
    client.from("students").select(STUDENT_SELECT).order("github_username").range(from, to),
  )
  return rows.map(normalizeStudent)
}

export async function getStudent(id: string): Promise<StudentWithRelations | null> {
  const client = requireSupabase()
  const { data, error } = await client.from("students").select(STUDENT_SELECT).eq("id", id).maybeSingle()
  throwIfError(error, "Unable to load the student.")
  return data ? normalizeStudent(data) : null
}

export async function listStudentUsernames(): Promise<string[]> {
  const students = await listStudents()
  return students.map((student) => student.github_username)
}

export async function findStudentByUsername(username: string): Promise<Student | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("students")
    .select(
      "id, cohort_id, github_username, github_user_id, full_name, github_name, avatar_url, profile_url, is_active, enrolled_at, created_at, updated_at",
    )
    .ilike("github_username", normalizeGithubUsername(username))
    .maybeSingle()
  throwIfError(error, "Unable to check for an existing student.")
  return (data as Student | null) ?? null
}

export async function enrollStudent(
  input: EnrollmentInput,
  existingUsernames: string[],
): Promise<StudentWithRelations> {
  const validationError = validateEnrollmentInput(input, existingUsernames)
  if (validationError) {
    throw new Error(validationError)
  }

  const username = normalizeGithubUsername(input.githubUsername)
  const enrolled = parseEnrolledAt(input.enrolledAt ?? "")
  const client = requireSupabase()
  const { data, error } = await client
    .from("students")
    .insert({
      full_name: normalizeStudentName(input.fullName),
      github_username: username,
      cohort_id: input.cohortId,
      enrolled_at: enrolled.iso ?? new Date().toISOString(),
      profile_url: `https://github.com/${username}`,
      is_active: true,
    })
    .select(STUDENT_SELECT)
    .single()

  if (error) {
    if (error.message.toLowerCase().includes("duplicate") || error.code === "23505") {
      throw new Error("That GitHub username is already enrolled.")
    }
    throw new Error(error.message)
  }

  return normalizeStudent(data)
}

export async function updateStudent(
  id: string,
  input: StudentUpdateInput,
  currentUsername: string,
  existingUsernames: string[],
): Promise<StudentWithRelations> {
  const validationError = validateEnrollmentInput(
    {
      fullName: input.fullName,
      githubUsername: input.githubUsername,
      cohortId: input.cohortId,
      enrolledAt: input.enrolledAt,
    },
    existingUsernames,
    { ignoreUsername: currentUsername },
  )
  if (validationError) {
    throw new Error(validationError)
  }

  const username = normalizeGithubUsername(input.githubUsername)
  const usernameChanged = username.toLowerCase() !== currentUsername.toLowerCase()
  const enrolled = parseEnrolledAt(input.enrolledAt)
  const client = requireSupabase()
  const { data, error } = await client
    .from("students")
    .update({
      full_name: normalizeStudentName(input.fullName),
      github_username: username,
      cohort_id: input.cohortId,
      enrolled_at: enrolled.iso ?? input.enrolledAt,
      is_active: input.isActive,
      ...(usernameChanged
        ? {
            github_user_id: null,
            github_name: null,
            avatar_url: null,
            profile_url: `https://github.com/${username}`,
          }
        : {}),
    })
    .eq("id", id)
    .select(STUDENT_SELECT)
    .single()

  if (error) {
    if (error.message.toLowerCase().includes("duplicate") || error.code === "23505") {
      throw new Error("That GitHub username is already enrolled.")
    }
    throw new Error(error.message)
  }

  return normalizeStudent(data)
}

export async function importStudents(
  rows: Array<{ fullName: string; githubUsername: string; cohortId: string; enrolledAt: string }>,
): Promise<{ succeeded: string[]; failed: Array<{ username: string; error: string }> }> {
  const succeeded: string[] = []
  const failed: Array<{ username: string; error: string }> = []
  const existing = await listStudentUsernames()

  for (const row of rows) {
    try {
      await enrollStudent(
        {
          fullName: row.fullName,
          githubUsername: row.githubUsername,
          cohortId: row.cohortId,
          enrolledAt: row.enrolledAt,
        },
        existing,
      )
      existing.push(row.githubUsername)
      succeeded.push(row.githubUsername)
    } catch (caught) {
      failed.push({
        username: row.githubUsername,
        error: caught instanceof Error ? caught.message : "Import failed.",
      })
    }
  }

  return { succeeded, failed }
}
