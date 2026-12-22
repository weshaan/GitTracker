import { fetchAllRowsForIdChunks, firstRelation, throwIfError } from "@/lib/query"
import {
  formatDaysOpen,
  groupOrganizationActivity,
  lastGithubActivityAt,
  lifetimeRange,
  recentMentorActivity,
  reviewSummaryForOpenPullRequests,
  sortPullRequestsForReview,
  studentContributionStats,
  type MentorActivityEvent,
  type MentorPrReviewSummary,
  type OrganizationActivity,
  type StudentContributionStats,
} from "@/lib/mentor-workspace"
import { requireSupabase } from "@/lib/supabase"
import {
  listAllCommits,
  listAllIssues,
  listAllPullRequests,
} from "@/services/contributions"
import { listGsocOrganizations, listGsocRepositories } from "@/services/gsoc-organizations"
import {
  isGoalApproachingDeadline,
  isGoalOverdue,
  latestNoteTimestamp,
  latestRecordTimestamp,
  mentoringSummary,
  needsMentoringCheckIn,
  type MentoringSummary,
} from "@/lib/mentor-mentoring"
import { listMentorStudentGoals, listMentorStudentNotes } from "@/services/mentor-mentoring"
import { listMentorPrReviewEvents, listMentorPrReviews } from "@/services/mentor-pr-reviews"
import { listAssignedStudents, mentorStudentDisplayName } from "@/services/mentors"
import type { AssignedStudent } from "@/types/mentors"
import type {
  Cohort,
  Commit,
  GsocOrganization,
  GsocRepository,
  Issue,
  MentorPrReview,
  MentorPrReviewEvent,
  MentorStudentGoal,
  MentorStudentNote,
  PullRequest,
  Repository,
  Student,
} from "@/types/database"

export type MentorReviewedPullRequest = PullRequest & {
  mentorReview: MentorPrReview | null
  reviewEvents: MentorPrReviewEvent[]
}

export type PendingPrReviewItem = {
  pullRequestId: string
  studentId: string
  studentName: string
  repository: string
  number: number
  title: string
  htmlUrl: string
  createdAt: string
  openFor: string
}

export type MentorStudentCard = AssignedStudent & {
  stats: StudentContributionStats
}

export type MentorDashboardGoalItem = {
  goalId: string
  studentId: string
  studentName: string
  title: string
  dueDate: string
  status: MentorStudentGoal["status"]
  priority: MentorStudentGoal["priority"]
}

export type MentorDashboardRecordItem = {
  studentId: string
  studentName: string
  updatedAt: string
}

export type MentorDashboardCheckInItem = {
  studentId: string
  studentName: string
  lastNoteAt: string | null
}

export type MentorDashboardData = {
  students: MentorStudentCard[]
  assignedStudentCount: number
  openPullRequestCount: number
  organizationCount: number
  recentlyUpdatedStudents: MentorStudentCard[]
  reviewSummary: MentorPrReviewSummary
  pendingReviews: PendingPrReviewItem[]
  recentlyUpdatedRecords: MentorDashboardRecordItem[]
  approachingGoals: MentorDashboardGoalItem[]
  overdueGoals: MentorDashboardGoalItem[]
  studentsNeedingCheckIn: MentorDashboardCheckInItem[]
}

export type MentorStudentDetail = Pick<
  Student,
  | "id"
  | "full_name"
  | "github_username"
  | "github_name"
  | "profile_url"
  | "avatar_url"
  | "is_active"
  | "cohort_id"
  | "enrolled_at"
> & {
  cohorts: Pick<Cohort, "id" | "name"> | null
  assigned_at: string
}

export type MentorStudentWorkspace = {
  student: MentorStudentDetail
  stats: StudentContributionStats
  organizations: OrganizationActivity[]
  pullRequests: MentorReviewedPullRequest[]
  issues: Issue[]
  commits: Commit[]
  recentActivity: MentorActivityEvent[]
  notes: MentorStudentNote[]
  goals: MentorStudentGoal[]
  mentoringSummary: MentoringSummary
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
  enrolled_at: string
  cohorts: Pick<Cohort, "id" | "name"> | Array<Pick<Cohort, "id" | "name">> | null
}

async function loadGsocMapping(): Promise<{
  organizations: GsocOrganization[]
  registeredRepositories: GsocRepository[]
}> {
  const [organizations, registeredRepositories] = await Promise.all([
    listGsocOrganizations(),
    listGsocRepositories(),
  ])
  return {
    organizations,
    registeredRepositories: registeredRepositories.filter((repository) => !repository.admin_removed),
  }
}

async function listRepositoriesByIds(ids: string[]): Promise<Repository[]> {
  if (ids.length === 0) {
    return []
  }
  const client = requireSupabase()
  const repositories = await fetchAllRowsForIdChunks<Repository>(ids, (chunk, from, to) =>
    client
      .from("repositories")
      .select("id, github_repo_id, owner, name, full_name, html_url, description")
      .in("id", chunk)
      .order("full_name")
      .range(from, to),
  )
  return repositories.sort((left, right) => left.full_name.localeCompare(right.full_name))
}

function repositoryIdsFromRecords(
  pullRequests: PullRequest[],
  issues: Issue[],
  commits: Commit[],
): string[] {
  return [...new Set([...pullRequests, ...issues, ...commits].map((row) => row.repository_id))]
}

function attachReviews(
  pullRequests: PullRequest[],
  reviews: MentorPrReview[],
  events: MentorPrReviewEvent[],
): MentorReviewedPullRequest[] {
  const reviewsByPr = new Map(reviews.map((review) => [review.pull_request_id, review]))
  const eventsByReview = new Map<string, MentorPrReviewEvent[]>()
  for (const event of events) {
    const current = eventsByReview.get(event.mentor_pr_review_id) ?? []
    current.push(event)
    eventsByReview.set(event.mentor_pr_review_id, current)
  }
  return pullRequests.map((pullRequest) => {
    const review = reviewsByPr.get(pullRequest.id) ?? null
    return {
      ...pullRequest,
      mentorReview: review,
      reviewEvents: review ? (eventsByReview.get(review.id) ?? []) : [],
    }
  })
}

async function loadReviewsForPullRequests(
  pullRequests: PullRequest[],
  options?: { mentorId?: string; studentId?: string; includeEvents?: boolean },
): Promise<{ reviews: MentorPrReview[]; events: MentorPrReviewEvent[] }> {
  if (pullRequests.length === 0) {
    return { reviews: [], events: [] }
  }

  const pullRequestIds = new Set(pullRequests.map((pullRequest) => pullRequest.id))
  const reviews = (
    await listMentorPrReviews({
      mentorId: options?.mentorId,
      studentId: options?.studentId,
    })
  ).filter((review) => pullRequestIds.has(review.pull_request_id))
  const events =
    options?.includeEvents === false
      ? []
      : await listMentorPrReviewEvents(reviews.map((review) => review.id))
  return { reviews, events }
}

export async function getAssignedStudent(studentId: string): Promise<MentorStudentDetail | null> {
  const client = requireSupabase()
  const { data, error } = await client
    .from("mentor_students")
    .select(
      "id, assigned_at, students(id, full_name, github_username, github_name, profile_url, avatar_url, is_active, cohort_id, enrolled_at, cohorts(id, name))",
    )
    .eq("student_id", studentId)
    .is("unassigned_at", null)
    .maybeSingle()
  throwIfError(error, "Unable to verify the student assignment.")
  if (!data) {
    return null
  }

  const student = firstRelation(
    (data as { students: StudentJoin | StudentJoin[] | null }).students,
  )
  if (!student) {
    return null
  }

  return {
    id: student.id,
    full_name: student.full_name,
    github_username: student.github_username,
    github_name: student.github_name,
    profile_url: student.profile_url,
    avatar_url: student.avatar_url,
    is_active: student.is_active,
    cohort_id: student.cohort_id,
    enrolled_at: student.enrolled_at,
    cohorts: firstRelation(student.cohorts),
    assigned_at: (data as { assigned_at: string }).assigned_at,
  }
}

export async function loadMentorDashboard(mentorId: string): Promise<MentorDashboardData> {
  const students = await listAssignedStudents(mentorId)
  if (students.length === 0) {
    return {
      students: [],
      assignedStudentCount: 0,
      openPullRequestCount: 0,
      organizationCount: 0,
      recentlyUpdatedStudents: [],
      reviewSummary: {
        openPullRequests: 0,
        reviewedPullRequests: 0,
        pendingPullRequests: 0,
        completionPercent: null,
      },
      pendingReviews: [],
      recentlyUpdatedRecords: [],
      approachingGoals: [],
      overdueGoals: [],
      studentsNeedingCheckIn: [],
    }
  }

  const studentIds = students.map((student) => student.id)
  const range = lifetimeRange()
  const [pullRequests, issues, commits, mapping, notes, goals] = await Promise.all([
    listAllPullRequests({ studentIds, range }),
    listAllIssues({ studentIds, range }),
    listAllCommits({ studentIds, range }),
    loadGsocMapping(),
    listMentorStudentNotes({ mentorId, studentIds }),
    listMentorStudentGoals({ mentorId, studentIds }),
  ])
  const repositories = await listRepositoriesByIds(repositoryIdsFromRecords(pullRequests, issues, commits))
  const { reviews } = await loadReviewsForPullRequests(pullRequests, { mentorId, includeEvents: false })
  const reviewedPullRequests = attachReviews(pullRequests, reviews, [])
  const repositoriesById = new Map(repositories.map((repository) => [repository.id, repository]))
  const studentsById = new Map(students.map((student) => [student.id, student]))

  const cards = students.map((student) => {
    const studentPullRequests = pullRequests.filter((row) => row.student_id === student.id)
    const studentIssues = issues.filter((row) => row.student_id === student.id)
    const studentCommits = commits.filter((row) => row.student_id === student.id)
    const studentRepositories = repositoryIdsFromRecords(studentPullRequests, studentIssues, studentCommits)
      .map((id) => repositoriesById.get(id))
      .filter((repository): repository is Repository => Boolean(repository))

    return {
      ...student,
      stats: studentContributionStats({
        pullRequests: studentPullRequests,
        issues: studentIssues,
        commits: studentCommits,
        repositories: studentRepositories,
        organizations: mapping.organizations,
        registeredRepositories: mapping.registeredRepositories,
      }),
    }
  })

  const recentlyUpdatedStudents = [...cards]
    .filter((student) => student.stats.lastActivityAt)
    .sort((left, right) => (right.stats.lastActivityAt ?? "").localeCompare(left.stats.lastActivityAt ?? ""))
    .slice(0, 5)

  return {
    students: cards,
    assignedStudentCount: cards.length,
    openPullRequestCount: cards.reduce((total, student) => total + student.stats.openPullRequests, 0),
    organizationCount: groupOrganizationActivity({
      repositories,
      pullRequests,
      organizations: mapping.organizations,
      registeredRepositories: mapping.registeredRepositories,
    }).length,
    recentlyUpdatedStudents,
    reviewSummary: reviewSummaryForOpenPullRequests(reviewedPullRequests),
    pendingReviews: sortPullRequestsForReview(reviewedPullRequests)
      .filter((pullRequest) => pullRequest.state === "open" && !pullRequest.is_merged && !pullRequest.mentorReview?.status)
      .flatMap((pullRequest) => {
        const student = pullRequest.student_id ? studentsById.get(pullRequest.student_id) : undefined
        if (!student) {
          return []
        }
        return [
          {
            pullRequestId: pullRequest.id,
            studentId: student.id,
            studentName: mentorStudentDisplayName(student),
            repository: pullRequest.repositories?.full_name ?? "Unknown repository",
            number: pullRequest.number,
            title: pullRequest.title,
            htmlUrl: pullRequest.html_url,
            createdAt: pullRequest.created_at_github,
            openFor: formatDaysOpen(pullRequest.created_at_github),
          },
        ]
      }),
    recentlyUpdatedRecords: students
      .map((student) => {
        const updatedAt = latestRecordTimestamp(
          notes.filter((note) => note.student_id === student.id),
          goals.filter((goal) => goal.student_id === student.id),
        )
        if (!updatedAt) {
          return null
        }
        return {
          studentId: student.id,
          studentName: mentorStudentDisplayName(student),
          updatedAt,
        }
      })
      .filter((item): item is MentorDashboardRecordItem => Boolean(item))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .slice(0, 5),
    approachingGoals: goals
      .filter((goal) => isGoalApproachingDeadline(goal))
      .flatMap((goal) => {
        const student = studentsById.get(goal.student_id)
        if (!student || !goal.due_date) {
          return []
        }
        return [
          {
            goalId: goal.id,
            studentId: student.id,
            studentName: mentorStudentDisplayName(student),
            title: goal.title,
            dueDate: goal.due_date,
            status: goal.status,
            priority: goal.priority,
          },
        ]
      })
      .sort((left, right) => left.dueDate.localeCompare(right.dueDate)),
    overdueGoals: goals
      .filter((goal) => isGoalOverdue(goal))
      .flatMap((goal) => {
        const student = studentsById.get(goal.student_id)
        if (!student || !goal.due_date) {
          return []
        }
        return [
          {
            goalId: goal.id,
            studentId: student.id,
            studentName: mentorStudentDisplayName(student),
            title: goal.title,
            dueDate: goal.due_date,
            status: goal.status,
            priority: goal.priority,
          },
        ]
      })
      .sort((left, right) => left.dueDate.localeCompare(right.dueDate)),
    studentsNeedingCheckIn: students
      .map((student) => {
        const lastNoteAt = latestNoteTimestamp(notes.filter((note) => note.student_id === student.id))
        if (!needsMentoringCheckIn(lastNoteAt)) {
          return null
        }
        return {
          studentId: student.id,
          studentName: mentorStudentDisplayName(student),
          lastNoteAt,
        }
      })
      .filter((item): item is MentorDashboardCheckInItem => Boolean(item)),
  }
}

export async function loadMentorStudentWorkspace(
  studentId: string,
  mentorId: string,
): Promise<MentorStudentWorkspace | null> {
  const student = await getAssignedStudent(studentId)
  if (!student) {
    return null
  }

  const range = lifetimeRange()
  const [pullRequests, issues, commits, mapping, notes, goals] = await Promise.all([
    listAllPullRequests({ studentIds: [student.id], range }),
    listAllIssues({ studentIds: [student.id], range }),
    listAllCommits({ studentIds: [student.id], range }),
    loadGsocMapping(),
    listMentorStudentNotes({ mentorId, studentId: student.id }),
    listMentorStudentGoals({ mentorId, studentId: student.id }),
  ])
  const { reviews, events } = await loadReviewsForPullRequests(pullRequests, {
    mentorId,
    studentId: student.id,
  })
  const reviewedPullRequests = sortPullRequestsForReview(attachReviews(pullRequests, reviews, events))
  const repositories = await listRepositoriesByIds(repositoryIdsFromRecords(pullRequests, issues, commits))
  const stats = studentContributionStats({
    pullRequests,
    issues,
    commits,
    repositories,
    organizations: mapping.organizations,
    registeredRepositories: mapping.registeredRepositories,
  })

  return {
    student,
    stats: {
      ...stats,
      lastActivityAt: lastGithubActivityAt(pullRequests, issues, commits),
    },
    organizations: groupOrganizationActivity({
      repositories,
      pullRequests,
      organizations: mapping.organizations,
      registeredRepositories: mapping.registeredRepositories,
    }),
    pullRequests: reviewedPullRequests,
    issues: [...issues].sort((left, right) => right.created_at_github.localeCompare(left.created_at_github)),
    commits: [...commits].sort((left, right) => right.authored_at.localeCompare(left.authored_at)),
    recentActivity: recentMentorActivity({ pullRequests, issues, commits }),
    notes,
    goals,
    mentoringSummary: mentoringSummary(notes, goals),
  }
}

export type MentorStudentMentoringRecord = {
  student: AssignedStudent
  currentlyAssigned: boolean
  notes: MentorStudentNote[]
  goals: MentorStudentGoal[]
  summary: MentoringSummary
}

async function listStudentsForMentoringRecords(studentIds: string[]): Promise<AssignedStudent[]> {
  if (studentIds.length === 0) {
    return []
  }
  const client = requireSupabase()
  const data = await fetchAllRowsForIdChunks<StudentJoin>(studentIds, (chunk, from, to) =>
    client
      .from("students")
      .select(
        "id, full_name, github_username, github_name, profile_url, avatar_url, is_active, cohort_id, cohorts(id, name)",
      )
      .in("id", chunk)
      .order("github_username")
      .range(from, to),
  )
  return data.map((student) => ({
    id: student.id,
    full_name: student.full_name,
    github_username: student.github_username,
    github_name: student.github_name,
    profile_url: student.profile_url,
    avatar_url: student.avatar_url,
    is_active: student.is_active,
    cohort_id: student.cohort_id,
    cohorts: firstRelation(student.cohorts),
    assigned_at: "",
    assignment_id: "",
  }))
}

export async function loadMentorMentoringRecords(
  mentorId: string,
  assignedStudents?: AssignedStudent[],
): Promise<MentorStudentMentoringRecord[]> {
  const [assigned, notes, goals] = await Promise.all([
    assignedStudents ? Promise.resolve(assignedStudents) : listAssignedStudents(mentorId),
    listMentorStudentNotes({ mentorId }),
    listMentorStudentGoals({ mentorId }),
  ])
  const assignedIds = new Set(assigned.map((student) => student.id))
  const historicalIds = [
    ...new Set([...notes, ...goals].map((row) => row.student_id).filter((studentId) => !assignedIds.has(studentId))),
  ]
  const historicalStudents = await listStudentsForMentoringRecords(historicalIds)
  const students = [...assigned, ...historicalStudents]
  if (students.length === 0) {
    return []
  }
  return students.map((student) => {
    const studentNotes = notes.filter((note) => note.student_id === student.id)
    const studentGoals = goals.filter((goal) => goal.student_id === student.id)
    return {
      student,
      currentlyAssigned: assignedIds.has(student.id),
      notes: studentNotes,
      goals: studentGoals,
      summary: mentoringSummary(studentNotes, studentGoals),
    }
  })
}

export type MentorStudentReviewProgress = {
  student: AssignedStudent
  pullRequests: MentorReviewedPullRequest[]
  reviewSummary: MentorPrReviewSummary
}

export type MentorReviewProgress = {
  assignedStudentCount: number
  reviewSummary: MentorPrReviewSummary
  students: MentorStudentReviewProgress[]
}

export async function loadMentorReviewProgress(
  mentorId: string,
  assignedStudents?: AssignedStudent[],
): Promise<MentorReviewProgress> {
  const students = assignedStudents ?? (await listAssignedStudents(mentorId))
  if (students.length === 0) {
    return {
      assignedStudentCount: 0,
      reviewSummary: {
        openPullRequests: 0,
        reviewedPullRequests: 0,
        pendingPullRequests: 0,
        completionPercent: null,
      },
      students: [],
    }
  }

  const pullRequests = await listAllPullRequests({
    studentIds: students.map((student) => student.id),
    range: lifetimeRange(),
  })
  const { reviews, events } = await loadReviewsForPullRequests(pullRequests, { mentorId })
  const reviewedPullRequests = sortPullRequestsForReview(attachReviews(pullRequests, reviews, events))

  return {
    assignedStudentCount: students.length,
    reviewSummary: reviewSummaryForOpenPullRequests(reviewedPullRequests),
    students: students.map((student) => {
      const studentPullRequests = reviewedPullRequests.filter((row) => row.student_id === student.id)
      return {
        student,
        pullRequests: studentPullRequests,
        reviewSummary: reviewSummaryForOpenPullRequests(studentPullRequests),
      }
    }),
  }
}

export { mentorStudentDisplayName }
