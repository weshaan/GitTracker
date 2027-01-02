export type Cohort = {
  id: string
  name: string
  start_date: string
  end_date: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type Student = {
  id: string
  cohort_id: string
  github_username: string
  github_user_id: number | null
  full_name: string | null
  github_name: string | null
  avatar_url: string | null
  profile_url: string | null
  is_active: boolean
  enrolled_at: string
  created_at: string
  updated_at: string
}

export type Repository = {
  id: string
  github_repo_id: number
  owner: string
  name: string
  full_name: string
  html_url: string
  description: string | null
}

export type PullRequest = {
  id: string
  github_pr_id: number
  student_id: string | null
  repository_id: string
  number: number
  title: string
  state: "open" | "closed"
  is_merged: boolean
  is_draft: boolean
  created_at_github: string
  updated_at_github: string
  closed_at: string | null
  merged_at: string | null
  html_url: string
  repositories?: Pick<Repository, "full_name" | "html_url"> | null
}

export type Issue = {
  id: string
  github_issue_id: number
  student_id: string
  repository_id: string
  number: number
  title: string
  state: "open" | "closed"
  created_at_github: string
  closed_at: string | null
  html_url: string
  repositories?: Pick<Repository, "full_name" | "html_url"> | null
}

export type Commit = {
  id: string
  github_sha: string
  student_id: string
  repository_id: string
  message: string
  authored_at: string
  html_url: string
  repositories?: Pick<Repository, "full_name" | "html_url"> | null
}

export type Review = {
  id: string
  github_review_id: number
  pull_request_id: string
  reviewer_student_id: string | null
  state: string
  submitted_at: string | null
  html_url: string | null
  pull_requests?: {
    title: string
    html_url: string
    student_id: string | null
    repository_id?: string
    repositories?: Pick<Repository, "full_name" | "html_url"> | null
  } | null
}

export type DailySnapshot = {
  id: string
  student_id: string
  date: string
  prs_created: number
  prs_merged: number
  prs_closed: number
  issues_created: number
  issues_closed: number
  commits: number
  reviews_given: number
  reviews_received: number
  total_activity: number
}

export type SyncRun = {
  id: string
  started_at: string
  completed_at: string | null
  status: string
  total_students: number
  successful_students: number
  failed_students: number
  error_summary: unknown
}

export type StudentSyncState = {
  student_id: string
  last_synced_at: string | null
  last_successful_sync_at: string | null
  status: "idle" | "syncing" | "success" | "failed"
  error_message: string | null
  retry_count: number
}

export type StudentWithRelations = Student & {
  cohorts: Pick<Cohort, "id" | "name" | "is_active"> | null
  student_sync_states: StudentSyncState | StudentSyncState[] | null
}

export type GsocRepository = {
  id: string
  organization_id: string
  github_owner: string
  github_repo: string
  source_year: number | null
  source_project: string | null
  source_url: string | null
  added_manually: boolean
  admin_removed: boolean
  created_at: string
}

export type MentorPrReview = {
  id: string
  mentor_id: string
  student_id: string
  pull_request_id: string
  organization_id: string | null
  status: boolean
  reviewed_at: string | null
  reviewed_by: string | null
  created_at: string
  updated_at: string
}

export type MentorPrReviewEvent = {
  id: string
  mentor_pr_review_id: string
  action: "marked_reviewed" | "marked_pending"
  performed_by: string | null
  performed_at: string
}

export type MentorNoteType = "general" | "meeting" | "progress" | "concern" | "achievement"
export type MentorGoalStatus = "pending" | "in_progress" | "completed" | "cancelled"
export type MentorGoalPriority = "low" | "medium" | "high"

export type MentorStudentNote = {
  id: string
  mentor_id: string
  student_id: string
  organization_id: string | null
  note_type: MentorNoteType
  title: string | null
  content: string
  created_by: string | null
  created_at: string
  updated_at: string
}

export type AdminStudentReview = {
  id: string
  student_id: string
  note_type: MentorNoteType
  title: string | null
  content: string
  author_name: string
  created_by: string
  created_at: string
  updated_at: string
}

export type MentorNoteAdminComment = {
  id: string
  note_id: string | null
  goal_id: string | null
  mentor_id: string
  student_id: string
  content: string
  author_name: string
  created_by: string
  created_at: string
  updated_at: string
  acknowledged_at: string | null
  acknowledged_by: string | null
}

export type MentorAdditionalStudent = {
  id: string
  mentor_id: string
  student_id: string
  added_at: string
  added_by: string | null
  is_active: boolean
  removed_at: string | null
  removed_by: string | null
  created_at: string
  updated_at: string
}

export type MentorStudentGoal = {
  id: string
  mentor_id: string
  student_id: string
  organization_id: string | null
  title: string
  description: string | null
  status: MentorGoalStatus
  priority: MentorGoalPriority
  due_date: string | null
  completed_at: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type GsocOrganization = {
  id: string
  name: string
  participation_years: number[]
  verified_owners: string[]
  created_at: string
  updated_at: string
  gsoc_repositories?: GsocRepository[]
}
