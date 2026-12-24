import { fetchAllRows, throwIfError } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type {
  MentorOrganizationAssignment,
  MentorOrganizationStudentRow,
  OrganizationDirectoryRow,
  RepositoryOrganizationRow,
  StudentOrganizationActivityRow,
  UnmappedRepositoryActivityRow,
} from "@/types/organizations"
import type { MentorProfile } from "@/types/mentors"
import type { Student } from "@/types/database"

const DIRECTORY_SELECT =
  "organization_id, name, student_count, open_pull_requests, merged_pull_requests, closed_pull_requests, last_activity_at, mentor_id, mentor_name"
const ACTIVITY_SELECT =
  "student_id, organization_id, open_pull_requests, merged_pull_requests, closed_pull_requests, repository_count, last_activity_at"
const MEMBERSHIP_SELECT =
  "mentor_id, organization_id, organization_name, student_id, open_pull_requests, merged_pull_requests, closed_pull_requests, last_activity_at"
const ASSIGNMENT_SELECT =
  "id, mentor_id, organization_id, assigned_at, assigned_by, unassigned_at, unassigned_by, is_active, created_at, updated_at"
const UNMAPPED_SELECT =
  "repository_id, full_name, owner, name, mapping_status, student_count, open_pull_requests, merged_pull_requests, closed_pull_requests, last_activity_at"
const REPOSITORY_MAP_SELECT = "repository_id, owner, name, full_name, organization_id, mapping_status"

function asNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value ?? 0)
}

function normalizeDirectoryRow(row: OrganizationDirectoryRow): OrganizationDirectoryRow {
  return {
    ...row,
    student_count: asNumber(row.student_count),
    open_pull_requests: asNumber(row.open_pull_requests),
    merged_pull_requests: asNumber(row.merged_pull_requests),
    closed_pull_requests: asNumber(row.closed_pull_requests),
  }
}

export async function listOrganizationDirectory(): Promise<OrganizationDirectoryRow[]> {
  const client = requireSupabase()
  const rows = await fetchAllRows<OrganizationDirectoryRow>((from, to) =>
    client
      .from("gsoc_organization_directory")
      .select(DIRECTORY_SELECT)
      .order("student_count", { ascending: false })
      .order("name", { ascending: true })
      .range(from, to),
  )
  return rows.map(normalizeDirectoryRow)
}

export async function getOrganizationDirectoryRow(
  organizationId: string,
): Promise<OrganizationDirectoryRow | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("gsoc_organization_directory")
    .select(DIRECTORY_SELECT)
    .eq("organization_id", organizationId)
    .maybeSingle()
  throwIfError(error, "Unable to load the organization.")
  return data ? normalizeDirectoryRow(data as OrganizationDirectoryRow) : null
}

export async function listStudentOrganizationActivity(
  studentId?: string,
  organizationId?: string,
): Promise<StudentOrganizationActivityRow[]> {
  const client = requireSupabase()
  return fetchAllRows<StudentOrganizationActivityRow>((from, to) => {
    let request = client
      .from("student_gsoc_organization_activity")
      .select(ACTIVITY_SELECT)
      .order("open_pull_requests", { ascending: false })
      .range(from, to)
    if (studentId) {
      request = request.eq("student_id", studentId)
    }
    if (organizationId) {
      request = request.eq("organization_id", organizationId)
    }
    return request
  })
}

export async function listMentorOrganizationStudents(
  mentorId?: string,
): Promise<MentorOrganizationStudentRow[]> {
  const client = requireSupabase()
  return fetchAllRows<MentorOrganizationStudentRow>((from, to) => {
    let request = client
      .from("mentor_organization_students")
      .select(MEMBERSHIP_SELECT)
      .order("organization_name", { ascending: true })
      .range(from, to)
    if (mentorId) {
      request = request.eq("mentor_id", mentorId)
    }
    return request
  })
}

export async function listMentorOrganizationAssignments(options?: {
  mentorId?: string
  activeOnly?: boolean
}): Promise<MentorOrganizationAssignment[]> {
  const client = requireSupabase()
  return fetchAllRows<MentorOrganizationAssignment>((from, to) => {
    let request = client
      .from("mentor_organizations")
      .select(ASSIGNMENT_SELECT)
      .order("assigned_at", { ascending: false })
      .range(from, to)
    if (options?.mentorId) {
      request = request.eq("mentor_id", options.mentorId)
    }
    if (options?.activeOnly) {
      request = request.eq("is_active", true)
    }
    return request
  })
}

export async function listUnmappedRepositoryActivity(): Promise<UnmappedRepositoryActivityRow[]> {
  const client = requireSupabase()
  return fetchAllRows<UnmappedRepositoryActivityRow>((from, to) =>
    client
      .from("unmapped_repository_activity")
      .select(UNMAPPED_SELECT)
      .order("student_count", { ascending: false })
      .range(from, to),
  )
}

export async function listRepositoryOrganizationMap(): Promise<RepositoryOrganizationRow[]> {
  const client = requireSupabase()
  return fetchAllRows<RepositoryOrganizationRow>((from, to) =>
    client.from("gsoc_repository_organizations").select(REPOSITORY_MAP_SELECT).range(from, to),
  )
}

export async function assignOrganizationToMentor(
  organizationId: string,
  mentorId: string,
): Promise<MentorOrganizationAssignment> {
  const client = requireSupabase()
  const { data, error } = await client.rpc("assign_organization_to_mentor", {
    p_organization_id: organizationId,
    p_mentor_id: mentorId,
  })
  throwIfError(error, "Unable to assign the organization.")
  const saved = (Array.isArray(data) ? data[0] : data) as MentorOrganizationAssignment | undefined
  if (!saved) {
    throw new Error("The organization assignment could not be saved.")
  }
  return saved
}

export async function unassignOrganizationFromMentor(
  organizationId: string,
): Promise<MentorOrganizationAssignment> {
  const client = requireSupabase()
  const { data, error } = await client.rpc("unassign_organization_from_mentor", {
    p_organization_id: organizationId,
  })
  throwIfError(error, "Unable to remove the organization assignment.")
  const saved = (Array.isArray(data) ? data[0] : data) as MentorOrganizationAssignment | undefined
  if (!saved) {
    throw new Error("The organization assignment could not be removed.")
  }
  return saved
}

export async function listStudentsByIds(studentIds: string[]): Promise<Student[]> {
  if (studentIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  const { data, error } = await client
    .from("students")
    .select(
      "id, cohort_id, github_username, github_user_id, full_name, github_name, avatar_url, profile_url, is_active, enrolled_at, created_at, updated_at",
    )
    .in("id", studentIds)
  throwIfError(error, "Unable to load students.")
  return (data ?? []) as Student[]
}

export async function listActiveMentorsForAssignment(): Promise<MentorProfile[]> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("mentors")
    .select("id, user_id, full_name, github_username, email, is_active, created_at, updated_at")
    .eq("is_active", true)
    .order("full_name", { ascending: true })
  throwIfError(error, "Unable to load mentors.")
  return (data ?? []) as MentorProfile[]
}
