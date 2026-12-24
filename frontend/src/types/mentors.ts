import type { MentorRecord } from "@/types/auth"
import type { Cohort, Student } from "@/types/database"

export type MentorProfile = MentorRecord & {
  created_at: string
  updated_at: string
  assigned_student_count: number
  assigned_organization_count: number
}

export type MentorAssignment = {
  id: string
  mentor_id: string
  student_id: string
  assigned_at: string
  assigned_by: string | null
  unassigned_at: string | null
  unassigned_by: string | null
}

export type AssignedStudent = Pick<
  Student,
  "id" | "full_name" | "github_username" | "github_name" | "profile_url" | "avatar_url" | "is_active" | "cohort_id"
> & {
  cohorts: Pick<Cohort, "id" | "name"> | null
  assigned_at: string
  assignment_id: string
}

export type UnassignedStudent = Pick<
  Student,
  "id" | "full_name" | "github_username" | "github_name" | "profile_url" | "avatar_url" | "cohort_id" | "is_active"
> & {
  cohorts: Pick<Cohort, "id" | "name"> | null
}

export type MentorFormValues = {
  fullName: string
  email: string
  githubUsername: string
}
