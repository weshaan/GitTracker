export type MentorOrganizationAssignment = {
  id: string
  mentor_id: string
  organization_id: string
  assigned_at: string
  assigned_by: string | null
  unassigned_at: string | null
  unassigned_by: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type OrganizationDirectoryRow = {
  organization_id: string
  name: string
  student_count: number
  open_pull_requests: number
  merged_pull_requests: number
  closed_pull_requests: number
  last_activity_at: string | null
  mentor_id: string | null
  mentor_name: string | null
}

export type StudentOrganizationActivityRow = {
  student_id: string
  organization_id: string
  open_pull_requests: number
  merged_pull_requests: number
  closed_pull_requests: number
  repository_count: number
  last_activity_at: string | null
}

export type MentorOrganizationStudentRow = {
  mentor_id: string
  organization_id: string
  organization_name: string
  student_id: string
  open_pull_requests: number
  merged_pull_requests: number
  closed_pull_requests: number
  last_activity_at: string | null
}

export type UnmappedRepositoryActivityRow = {
  repository_id: string
  full_name: string
  owner: string
  name: string
  mapping_status: "ambiguous" | "unmapped"
  student_count: number
  open_pull_requests: number
  merged_pull_requests: number
  closed_pull_requests: number
  last_activity_at: string | null
}

export type RepositoryOrganizationRow = {
  repository_id: string
  owner: string
  name: string
  full_name: string
  organization_id: string | null
  mapping_status: "mapped" | "ambiguous" | "unmapped"
}
