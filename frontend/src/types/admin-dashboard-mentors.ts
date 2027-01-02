import type { MentorProfile } from "@/types/mentors"

export type AdminDashboardMentorRow = {
  mentor: MentorProfile
  assignedOrganizationCount: number
  studentCount: number
  meetsTaken: number
  totalPullRequests: number
  reviewedPullRequests: number
  pendingPullRequests: number
  noteCount: number
  goalCount: number
  lastMentoringActivity: string | null
}