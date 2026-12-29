import { fetchAllRows } from "@/lib/query"
import { meetsTakenCount } from "@/lib/meeting-calendar"
import { mentorStudentCategoryCounts } from "@/lib/mentor-additional-students"
import { requireSupabase } from "@/lib/supabase"
import { listMentorStudentGoals, listMentorStudentNotes } from "@/services/mentor-mentoring"
import { listMentorPrReviews } from "@/services/mentor-pr-reviews"
import { listMentors } from "@/services/mentors"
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

type MentorMembershipRow = {
  mentor_id: string
  student_id: string
  open_pull_requests: number
  merged_pull_requests: number
  closed_pull_requests: number
}

type MentorMeetingSummary = {
  mentor_id: string
  end_at: string
  status: string
}

function bumpTimestamp(latest: string | null, value: string | null | undefined): string | null {
  if (!value) {
    return latest
  }
  return !latest || value > latest ? value : latest
}

function buildRowsByMentor<T>(items: T[], readMentorId: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const item of items) {
    const mentorId = readMentorId(item)
    const current = map.get(mentorId) ?? []
    current.push(item)
    map.set(mentorId, current)
  }
  return map
}

export async function loadAdminDashboardMentorRows(): Promise<AdminDashboardMentorRow[]> {
  const mentors = await listMentors()
  if (mentors.length === 0) {
    return []
  }

  const client = requireSupabase()
  const [membership, additionalStudents, notes, goals, reviews, meetings] = await Promise.all([
    fetchAllRows<MentorMembershipRow>((from, to) =>
      client
        .from("mentor_organization_students")
        .select(
          "mentor_id, student_id, open_pull_requests, merged_pull_requests, closed_pull_requests",
        )
        .range(from, to),
    ),
    fetchAllRows<{ mentor_id: string; student_id: string }>((from, to) =>
      client.from("mentor_additional_students").select("mentor_id, student_id").range(from, to),
    ),
    listMentorStudentNotes(),
    listMentorStudentGoals(),
    listMentorPrReviews(),
    fetchAllRows<MentorMeetingSummary>((from, to) =>
      client.from("mentor_meetings").select("mentor_id, end_at, status").range(from, to),
    ),
  ])

  const membershipByMentor = buildRowsByMentor(membership, (row) => row.mentor_id)
  const additionalByMentor = buildRowsByMentor(additionalStudents, (row) => row.mentor_id)
  const notesByMentor = buildRowsByMentor(notes, (row) => row.mentor_id)
  const goalsByMentor = buildRowsByMentor(goals, (row) => row.mentor_id)
  const reviewsByMentor = buildRowsByMentor(reviews, (row) => row.mentor_id)
  const meetingsByMentor = buildRowsByMentor(meetings, (row) => row.mentor_id)

  return mentors.map((mentor) => {
    const mentorMembership = membershipByMentor.get(mentor.id) ?? []
    const organizationStudentIds = [...new Set(mentorMembership.map((row) => row.student_id))]
    const additionalStudentIds = (additionalByMentor.get(mentor.id) ?? []).map((row) => row.student_id)
    const studentCount = mentorStudentCategoryCounts(organizationStudentIds, additionalStudentIds)
      .totalUniqueStudents

    const totalPullRequests = mentorMembership.reduce(
      (total, row) =>
        total + row.open_pull_requests + row.merged_pull_requests + row.closed_pull_requests,
      0,
    )
    const mentorReviews = reviewsByMentor.get(mentor.id) ?? []
    const reviewedPullRequests = mentorReviews.filter((review) => review.status).length
    const scopedNotes = (notesByMentor.get(mentor.id) ?? []).filter((note) => note.organization_id)
    const scopedGoals = (goalsByMentor.get(mentor.id) ?? []).filter((goal) => goal.organization_id)

    let lastMentoringActivity: string | null = null
    for (const note of scopedNotes) {
      lastMentoringActivity = bumpTimestamp(lastMentoringActivity, note.updated_at || note.created_at)
    }
    for (const goal of scopedGoals) {
      lastMentoringActivity = bumpTimestamp(lastMentoringActivity, goal.updated_at || goal.created_at)
    }
    for (const review of mentorReviews.filter((row) => row.organization_id)) {
      lastMentoringActivity = bumpTimestamp(
        lastMentoringActivity,
        review.updated_at || review.reviewed_at,
      )
    }

    return {
      mentor,
      assignedOrganizationCount: mentor.assigned_organization_count,
      studentCount,
      meetsTaken: meetsTakenCount(meetingsByMentor.get(mentor.id) ?? []),
      totalPullRequests,
      reviewedPullRequests,
      pendingPullRequests: Math.max(totalPullRequests - reviewedPullRequests, 0),
      noteCount: scopedNotes.length,
      goalCount: scopedGoals.length,
      lastMentoringActivity,
    }
  })
}