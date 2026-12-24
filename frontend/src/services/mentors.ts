import { validateGithubUsername } from "@/lib/github-username"
import { fetchAllRows, firstRelation, throwIfError } from "@/lib/query"
import { requireSupabase } from "@/lib/supabase"
import type { MentorRecord } from "@/types/auth"
import type {
  AssignedStudent,
  MentorAssignment,
  MentorFormValues,
  MentorProfile,
  UnassignedStudent,
} from "@/types/mentors"
import type { Cohort } from "@/types/database"

const MENTOR_SELECT =
  "id, user_id, full_name, github_username, email, is_active, created_at, updated_at"

export class MentorProvisionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "MentorProvisionError"
  }
}

function asMentor(row: unknown): MentorProfile {
  const mentor = row as MentorProfile
  return {
    ...mentor,
    assigned_student_count: mentor.assigned_student_count ?? 0,
    assigned_organization_count: mentor.assigned_organization_count ?? 0,
  }
}

function studentName(student: { full_name: string | null; github_name: string | null; github_username: string }): string {
  return student.full_name?.trim() || student.github_name?.trim() || student.github_username
}

export function mentorStudentDisplayName(student: {
  full_name: string | null
  github_name: string | null
  github_username: string
}): string {
  return studentName(student)
}

export function validateMentorForm(values: MentorFormValues, options?: { requireEmail?: boolean }): string | null {
  if (!values.fullName.trim()) {
    return "Mentor name is required."
  }
  if (values.fullName.trim().length > 200) {
    return "Mentor name must be 200 characters or fewer."
  }
  if (options?.requireEmail !== false) {
    const email = values.email.trim()
    if (!email) {
      return "Email is required."
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return "Enter a valid email address."
    }
  }
  const githubUsername = values.githubUsername.trim()
  if (githubUsername) {
    return validateGithubUsername(githubUsername)
  }
  return null
}

async function readFunctionError(error: unknown, data: unknown): Promise<string> {
  if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
    return data.error
  }

  if (error && typeof error === "object" && "context" in error) {
    const context = (error as { context?: Response }).context
    if (context) {
      try {
        const payload = (await context.json()) as { error?: string }
        if (payload.error) {
          return payload.error
        }
      } catch {
        // Fall through to the generic function error.
      }
    }
  }

  if (error instanceof Error && error.message) {
    return error.message
  }

  return "Unable to provision the mentor account."
}

export async function provisionMentor(input: MentorFormValues): Promise<MentorRecord> {
  const validationError = validateMentorForm(input)
  if (validationError) {
    throw new MentorProvisionError(validationError)
  }

  const client = requireSupabase()
  const redirectTo = `${window.location.origin}/setup-password`
  const { data, error } = await client.functions.invoke("provision-mentor", {
    body: {
      email: input.email.trim(),
      full_name: input.fullName.trim(),
      github_username: input.githubUsername.trim() || null,
      redirect_to: redirectTo,
    },
  })

  const mentor =
    data && typeof data === "object" && "mentor" in data
      ? (data as { mentor?: MentorRecord }).mentor
      : undefined

  if (error || !mentor) {
    throw new MentorProvisionError(await readFunctionError(error, data))
  }

  return mentor
}

export async function listMentors(): Promise<MentorProfile[]> {
  const client = requireSupabase()
  const mentors = await fetchAllRows<MentorProfile>((from, to) =>
    client.from("mentors").select(MENTOR_SELECT).order("full_name").range(from, to),
  )
  const [assignments, membership] = await Promise.all([
    fetchAllRows<{ mentor_id: string; organization_id: string }>((from, to) =>
      client
        .from("mentor_organizations")
        .select("mentor_id, organization_id")
        .eq("is_active", true)
        .range(from, to),
    ),
    fetchAllRows<{ mentor_id: string; student_id: string }>((from, to) =>
      client.from("mentor_organization_students").select("mentor_id, student_id").range(from, to),
    ),
  ])

  const organizationCounts = new Map<string, number>()
  for (const assignment of assignments) {
    organizationCounts.set(assignment.mentor_id, (organizationCounts.get(assignment.mentor_id) ?? 0) + 1)
  }
  const studentsByMentor = new Map<string, Set<string>>()
  for (const row of membership) {
    const current = studentsByMentor.get(row.mentor_id) ?? new Set<string>()
    current.add(row.student_id)
    studentsByMentor.set(row.mentor_id, current)
  }

  return mentors.map((mentor) =>
    asMentor({
      ...mentor,
      assigned_student_count: studentsByMentor.get(mentor.id)?.size ?? 0,
      assigned_organization_count: organizationCounts.get(mentor.id) ?? 0,
    }),
  )
}

export async function getMentor(id: string): Promise<MentorProfile | null> {
  const client = requireSupabase()
  const { data, error } = await client.from("mentors").select(MENTOR_SELECT).eq("id", id).maybeSingle()
  throwIfError(error, "Unable to load the mentor.")
  if (!data) {
    return null
  }

  const [assignments, membership] = await Promise.all([
    fetchAllRows<{ organization_id: string }>((from, to) =>
      client
        .from("mentor_organizations")
        .select("organization_id")
        .eq("mentor_id", id)
        .eq("is_active", true)
        .range(from, to),
    ),
    fetchAllRows<{ student_id: string }>((from, to) =>
      client.from("mentor_organization_students").select("student_id").eq("mentor_id", id).range(from, to),
    ),
  ])

  return asMentor({
    ...(data as MentorProfile),
    assigned_student_count: new Set(membership.map((row) => row.student_id)).size,
    assigned_organization_count: assignments.length,
  })
}

export async function updateMentor(
  id: string,
  values: Pick<MentorFormValues, "fullName" | "githubUsername">,
): Promise<MentorProfile> {
  const validationError = validateMentorForm(
    { fullName: values.fullName, email: "mentor@example.com", githubUsername: values.githubUsername },
    { requireEmail: false },
  )
  if (validationError) {
    throw new Error(validationError)
  }

  const client = requireSupabase()
  const { data, error } = await client
    .from("mentors")
    .update({
      full_name: values.fullName.trim(),
      github_username: values.githubUsername.trim() || null,
    })
    .eq("id", id)
    .select(MENTOR_SELECT)
    .single()
  throwIfError(error, "Unable to update the mentor.")
  return asMentor(data)
}

export async function setMentorActive(id: string, isActive: boolean): Promise<MentorProfile> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("mentors")
    .update({ is_active: isActive })
    .eq("id", id)
    .select(MENTOR_SELECT)
    .single()
  throwIfError(error, isActive ? "Unable to reactivate the mentor." : "Unable to deactivate the mentor.")
  return asMentor(data)
}

type StudentJoin = {
  id: string
  full_name: string | null
  github_username: string
  github_name: string | null
  profile_url: string | null
  avatar_url: string | null
  is_active: boolean
  cohort_id: string
  cohorts: Pick<Cohort, "id" | "name"> | Array<Pick<Cohort, "id" | "name">> | null
}

export async function listAssignedStudents(mentorId: string): Promise<AssignedStudent[]> {
  const client = requireSupabase()
  const rows = await fetchAllRows<{
    id: string
    assigned_at: string
    students: StudentJoin | StudentJoin[] | null
  }>((from, to) =>
    client
      .from("mentor_students")
      .select(
        "id, assigned_at, students(id, full_name, github_username, github_name, profile_url, avatar_url, is_active, cohort_id, cohorts(id, name))",
      )
      .eq("mentor_id", mentorId)
      .is("unassigned_at", null)
      .order("assigned_at", { ascending: false })
      .range(from, to),
  )

  return rows.flatMap((row) => {
    const student = firstRelation(row.students)
    if (!student) {
      return []
    }
    return [
      {
        id: student.id,
        full_name: student.full_name,
        github_username: student.github_username,
        github_name: student.github_name,
        profile_url: student.profile_url,
        avatar_url: student.avatar_url,
        is_active: student.is_active,
        cohort_id: student.cohort_id,
        cohorts: firstRelation(student.cohorts),
        assigned_at: row.assigned_at,
        assignment_id: row.id,
      },
    ]
  })
}

export async function listCurrentMentorStudents(): Promise<AssignedStudent[]> {
  const client = requireSupabase()
  const { data, error } = await client.from("mentors").select("id").maybeSingle()
  throwIfError(error, "Unable to load the mentor profile.")
  if (!data?.id) {
    return []
  }
  return listAssignedStudents(data.id)
}

export async function listUnassignedStudents(): Promise<UnassignedStudent[]> {
  const client = requireSupabase()
  const [students, assignments] = await Promise.all([
    fetchAllRows<StudentJoin>((from, to) =>
      client
        .from("students")
        .select(
          "id, full_name, github_username, github_name, profile_url, avatar_url, is_active, cohort_id, cohorts(id, name)",
        )
        .eq("is_active", true)
        .order("github_username")
        .range(from, to),
    ),
    fetchAllRows<Pick<MentorAssignment, "student_id">>((from, to) =>
      client.from("mentor_students").select("student_id").is("unassigned_at", null).range(from, to),
    ),
  ])

  const assignedIds = new Set(assignments.map((assignment) => assignment.student_id))
  return students
    .filter((student) => !assignedIds.has(student.id))
    .map((student) => ({
      id: student.id,
      full_name: student.full_name,
      github_username: student.github_username,
      github_name: student.github_name,
      profile_url: student.profile_url,
      avatar_url: student.avatar_url,
      is_active: student.is_active,
      cohort_id: student.cohort_id,
      cohorts: firstRelation(student.cohorts),
    }))
}

export async function listActiveAssignments(): Promise<
  Array<MentorAssignment & { mentors: Pick<MentorProfile, "id" | "full_name" | "is_active"> | null }>
> {
  const client = requireSupabase()
  const rows = await fetchAllRows<
    MentorAssignment & {
      mentors:
        | Pick<MentorProfile, "id" | "full_name" | "is_active">
        | Array<Pick<MentorProfile, "id" | "full_name" | "is_active">>
        | null
    }
  >((from, to) =>
    client
      .from("mentor_students")
      .select("id, mentor_id, student_id, assigned_at, assigned_by, unassigned_at, unassigned_by, mentors(id, full_name, is_active)")
      .is("unassigned_at", null)
      .range(from, to),
  )

  return rows.map((row) => ({
    ...row,
    mentors: firstRelation(row.mentors),
  }))
}

export type MentorAssignmentHistoryRow = MentorAssignment & {
  students: Pick<AssignedStudent, "id" | "full_name" | "github_username" | "github_name"> | null
}

export async function listMentorAssignmentHistory(
  mentorId: string,
): Promise<MentorAssignmentHistoryRow[]> {
  const client = requireSupabase()
  const rows = await fetchAllRows<
    MentorAssignment & {
      students:
        | Pick<AssignedStudent, "id" | "full_name" | "github_username" | "github_name">
        | Array<Pick<AssignedStudent, "id" | "full_name" | "github_username" | "github_name">>
        | null
    }
  >((from, to) =>
    client
      .from("mentor_students")
      .select(
        "id, mentor_id, student_id, assigned_at, assigned_by, unassigned_at, unassigned_by, students(id, full_name, github_username, github_name)",
      )
      .eq("mentor_id", mentorId)
      .order("assigned_at", { ascending: false })
      .range(from, to),
  )

  return rows.map((row) => ({
    ...row,
    students: firstRelation(row.students),
  }))
}

export async function getActiveAssignmentForStudent(studentId: string): Promise<
  (MentorAssignment & { mentors: Pick<MentorProfile, "id" | "full_name" | "is_active"> | null }) | null
> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("mentor_students")
    .select("id, mentor_id, student_id, assigned_at, assigned_by, unassigned_at, unassigned_by, mentors(id, full_name, is_active)")
    .eq("student_id", studentId)
    .is("unassigned_at", null)
    .maybeSingle()
  throwIfError(error, "Unable to load the mentor assignment.")
  if (!data) {
    return null
  }
  return {
    ...(data as MentorAssignment),
    mentors: firstRelation(
      (data as { mentors: Pick<MentorProfile, "id" | "full_name" | "is_active"> | Array<Pick<MentorProfile, "id" | "full_name" | "is_active">> | null }).mentors,
    ),
  }
}

export async function assignStudentsToMentor(mentorId: string, studentIds: string[]): Promise<void> {
  const client = requireSupabase()
  for (const studentId of studentIds) {
    const { error } = await client.rpc("assign_student_to_mentor", {
      p_student_id: studentId,
      p_mentor_id: mentorId,
    })
    throwIfError(error, "Unable to assign the student.")
  }
}

export async function unassignStudent(studentId: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.rpc("unassign_student_from_mentor", {
    p_student_id: studentId,
  })
  throwIfError(error, "Unable to remove the mentor assignment.")
}
