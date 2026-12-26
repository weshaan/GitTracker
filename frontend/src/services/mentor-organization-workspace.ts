import { fetchAllRowsForIdChunks } from "@/lib/query"
import {
  formatDaysOpen,
  lastGithubActivityAt,
  lifetimeRange,
  recentMentorActivity,
  reviewedPullRequestCount,
  reviewSummaryForOpenPullRequests,
  sortPullRequestsForReview,
} from "@/lib/mentor-workspace"
import { requireSupabase } from "@/lib/supabase"
import { listAllCommits, listAllIssues, listAllPullRequests } from "@/services/contributions"
import { listMentorStudentGoals, listMentorStudentNotes } from "@/services/mentor-mentoring"
import { listMentorPrReviewEvents, listMentorPrReviews } from "@/services/mentor-pr-reviews"
import { mentorStudentDisplayName } from "@/services/mentors"
import {
  listMentorOrganizationAssignments,
  listMentorOrganizationStudents,
  listRepositoryOrganizationMap,
  listStudentsByIds,
} from "@/services/organizations"
import {
  isGoalApproachingDeadline,
  isGoalOpen,
  isGoalOverdue,
  latestNoteTimestamp,
  latestRecordTimestamp,
  mentoringSummary,
  needsMentoringCheckIn,
} from "@/lib/mentor-mentoring"
import type {
  MentorDashboardData,
  MentorReviewedPullRequest,
  MentorStudentWorkspace,
} from "@/services/mentor-workspace"
import type { MentorOrganizationStudentRow } from "@/types/organizations"
import type { MentorPrReview, MentorPrReviewEvent, PullRequest, Repository, Student } from "@/types/database"

export type MentorOrganizationGroup = {
  organizationId: string
  organizationName: string
  students: Array<
    Student & {
      openPullRequests: number
      reviewedPullRequests: number
      mergedPullRequests: number
      lastActivityAt: string | null
    }
  >
}

export type MentorOrganizationDashboard = MentorDashboardData & {
  assignedOrganizationCount: number
  mergedPullRequestCount: number
  organizationGroups: MentorOrganizationGroup[]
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

function attachReviews(
  pullRequests: PullRequest[],
  reviews: MentorPrReview[],
  events: MentorPrReviewEvent[],
  organizationId?: string,
): MentorReviewedPullRequest[] {
  const scopedReviews = organizationId
    ? reviews.filter((review) => review.organization_id === organizationId)
    : reviews
  const reviewsByPr = new Map(scopedReviews.map((review) => [review.pull_request_id, review]))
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

export async function loadMentorOrganizationDashboard(
  mentorId: string,
): Promise<MentorOrganizationDashboard> {
  const [assignments, membership] = await Promise.all([
    listMentorOrganizationAssignments({ mentorId, activeOnly: true }),
    listMentorOrganizationStudents(mentorId),
  ])
  const studentIds = [...new Set(membership.map((row) => row.student_id))]
  const students = await listStudentsByIds(studentIds)
  const studentsById = new Map(students.map((student) => [student.id, student]))
  const range = lifetimeRange()
  const [pullRequests, notes, goals, repositoryMap] = await Promise.all([
    studentIds.length === 0 ? Promise.resolve([]) : listAllPullRequests({ studentIds, range }),
    listMentorStudentNotes({ mentorId }),
    listMentorStudentGoals({ mentorId }),
    listRepositoryOrganizationMap(),
  ])
  const assignedOrgIds = new Set(assignments.map((row) => row.organization_id))
  const mappedRepoIds = new Set(
    repositoryMap
      .filter((row) => row.organization_id && assignedOrgIds.has(row.organization_id))
      .map((row) => row.repository_id),
  )
  const scopedPullRequests = pullRequests.filter((row) => mappedRepoIds.has(row.repository_id))
  const reviews = (
    await listMentorPrReviews({ mentorId })
  ).filter((review) => assignedOrgIds.has(review.organization_id ?? ""))
  const reviewedPullRequests = attachReviews(scopedPullRequests, reviews, [])
  const reviewSummary = reviewSummaryForOpenPullRequests(reviewedPullRequests)

  const groups = new Map<string, MentorOrganizationGroup>()
  for (const assignment of assignments) {
    groups.set(assignment.organization_id, {
      organizationId: assignment.organization_id,
      organizationName:
        membership.find((row) => row.organization_id === assignment.organization_id)?.organization_name ??
        "Assigned organization",
      students: [],
    })
  }
  for (const row of membership) {
    const student = studentsById.get(row.student_id)
    const group = groups.get(row.organization_id)
    if (!student || !group) {
      continue
    }
    const orgRepoIds = new Set(
      repositoryMap.filter((item) => item.organization_id === row.organization_id).map((item) => item.repository_id),
    )
    const studentOrgPrs = reviewedPullRequests.filter(
      (pullRequest) => pullRequest.student_id === student.id && orgRepoIds.has(pullRequest.repository_id),
    )
    const orgReview = reviewSummaryForOpenPullRequests(studentOrgPrs)
    group.students.push({
      ...student,
      openPullRequests: row.open_pull_requests,
      reviewedPullRequests: orgReview.reviewedPullRequests,
      mergedPullRequests: row.merged_pull_requests,
      lastActivityAt: row.last_activity_at,
    })
  }

  const uniqueStudents = students.map((student) => {
    const studentRows = membership.filter((row) => row.student_id === student.id)
    return {
      ...student,
      assigned_at: studentRows[0]?.last_activity_at ?? student.enrolled_at,
      assignment_id: student.id,
      cohorts: null,
      stats: {
        totalPullRequests: studentRows.reduce(
          (total, row) => total + row.open_pull_requests + row.merged_pull_requests + row.closed_pull_requests,
          0,
        ),
        openPullRequests: studentRows.reduce((total, row) => total + row.open_pull_requests, 0),
        mergedPullRequests: studentRows.reduce((total, row) => total + row.merged_pull_requests, 0),
        closedPullRequests: studentRows.reduce((total, row) => total + row.closed_pull_requests, 0),
        totalIssues: 0,
        openIssues: 0,
        closedIssues: 0,
        totalCommits: 0,
        organizationCount: studentRows.length,
        lastActivityAt: studentRows.reduce<string | null>(
          (latest, row) => (!latest || (row.last_activity_at && row.last_activity_at > latest) ? row.last_activity_at : latest),
          null,
        ),
      },
      reviewedPullRequests: 0,
      pendingPullRequests: 0,
      openGoals: goals.filter((goal) => goal.student_id === student.id && isGoalOpen(goal)).length,
      overdueGoals: goals.filter((goal) => goal.student_id === student.id && isGoalOverdue(goal)).length,
      noteCount: notes.filter((note) => note.student_id === student.id).length,
      lastNoteAt: latestNoteTimestamp(notes.filter((note) => note.student_id === student.id)),
    }
  })

  return {
    students: uniqueStudents,
    assignedStudentCount: uniqueStudents.length,
    assignedOrganizationCount: assignments.length,
    openPullRequestCount: reviewSummary.openPullRequests,
    mergedPullRequestCount: scopedPullRequests.filter((row) => row.is_merged).length,
    organizationCount: assignments.length,
    organizationGroups: [...groups.values()],
    recentlyUpdatedStudents: [...uniqueStudents]
      .filter((student) => student.stats.lastActivityAt)
      .sort((left, right) => (right.stats.lastActivityAt ?? "").localeCompare(left.stats.lastActivityAt ?? ""))
      .slice(0, 5),
    reviewSummary,
    pendingReviews: sortPullRequestsForReview(reviewedPullRequests)
      .filter((pullRequest) => pullRequest.state === "open" && !pullRequest.is_merged && !pullRequest.mentorReview?.status)
      .flatMap((pullRequest) => {
        const student = pullRequest.student_id ? studentsById.get(pullRequest.student_id) : undefined
        const organizationId = repositoryMap.find((row) => row.repository_id === pullRequest.repository_id)?.organization_id
        if (!student || !organizationId) {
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
            organizationId,
          },
        ]
      }),
    recentlyUpdatedRecords: uniqueStudents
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
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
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
            organizationId: goal.organization_id,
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
            organizationId: goal.organization_id,
          },
        ]
      })
      .sort((left, right) => left.dueDate.localeCompare(right.dueDate)),
    studentsNeedingCheckIn: uniqueStudents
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
      .filter((item): item is NonNullable<typeof item> => Boolean(item)),
  }
}

export async function loadMentorOrganizationStudentWorkspace(
  studentId: string,
  mentorId: string,
  organizationId: string,
): Promise<(MentorStudentWorkspace & { organizationId: string; organizationName: string }) | null> {
  const membership = await listMentorOrganizationStudents(mentorId)
  const row = membership.find(
    (item) => item.student_id === studentId && item.organization_id === organizationId,
  )
  if (!row) {
    return null
  }
  const students = await listStudentsByIds([studentId])
  const student = students[0]
  if (!student) {
    return null
  }

  const range = lifetimeRange()
  const [pullRequests, issues, commits, notes, goals, repositoryMap] = await Promise.all([
    listAllPullRequests({ studentIds: [studentId], range }),
    listAllIssues({ studentIds: [studentId], range }),
    listAllCommits({ studentIds: [studentId], range }),
    listMentorStudentNotes({ mentorId, studentId }),
    listMentorStudentGoals({ mentorId, studentId }),
    listRepositoryOrganizationMap(),
  ])
  const orgRepoIds = new Set(
    repositoryMap.filter((item) => item.organization_id === organizationId).map((item) => item.repository_id),
  )
  const scopedPullRequests = pullRequests.filter((item) => orgRepoIds.has(item.repository_id))
  const scopedIssues = issues.filter((item) => orgRepoIds.has(item.repository_id))
  const scopedCommits = commits.filter((item) => orgRepoIds.has(item.repository_id))
  const scopedNotes = notes.filter((note) => note.organization_id === organizationId)
  const scopedGoals = goals.filter((goal) => goal.organization_id === organizationId)
  const reviews = await listMentorPrReviews({ mentorId, studentId })
  const events = await listMentorPrReviewEvents(reviews.map((review) => review.id))
  const reviewedPullRequests = sortPullRequestsForReview(
    attachReviews(scopedPullRequests, reviews, events, organizationId),
  )
  const repositories = await listRepositoriesByIds(
    [...new Set([...scopedPullRequests, ...scopedIssues, ...scopedCommits].map((item) => item.repository_id))],
  )

  return {
    student: {
      id: student.id,
      full_name: student.full_name,
      github_username: student.github_username,
      github_name: student.github_name,
      profile_url: student.profile_url,
      avatar_url: student.avatar_url,
      is_active: student.is_active,
      cohort_id: student.cohort_id,
      enrolled_at: student.enrolled_at,
      cohorts: null,
      assigned_at: row.last_activity_at ?? student.enrolled_at,
    },
    organizationId,
    organizationName: row.organization_name,
    stats: {
      totalPullRequests: scopedPullRequests.length,
      openPullRequests: row.open_pull_requests,
      mergedPullRequests: row.merged_pull_requests,
      closedPullRequests: row.closed_pull_requests,
      totalIssues: scopedIssues.length,
      openIssues: scopedIssues.filter((item) => item.state === "open").length,
      closedIssues: scopedIssues.filter((item) => item.state === "closed").length,
      totalCommits: scopedCommits.length,
      organizationCount: 1,
      lastActivityAt: lastGithubActivityAt(scopedPullRequests, scopedIssues, scopedCommits),
    },
    organizations: [
      {
        key: `gsoc:${organizationId}`,
        name: row.organization_name,
        kind: "gsoc",
        repositoryCount: repositories.length,
        pullRequestCount: scopedPullRequests.length,
        mergedPullRequestCount: row.merged_pull_requests,
        openPullRequestCount: row.open_pull_requests,
      },
    ],
    pullRequests: reviewedPullRequests,
    issues: [...scopedIssues].sort((left, right) => right.created_at_github.localeCompare(left.created_at_github)),
    commits: [...scopedCommits].sort((left, right) => right.authored_at.localeCompare(left.authored_at)),
    recentActivity: recentMentorActivity({
      pullRequests: scopedPullRequests,
      issues: scopedIssues,
      commits: scopedCommits,
    }),
    notes: scopedNotes,
    goals: scopedGoals,
    mentoringSummary: {
      ...mentoringSummary(scopedNotes, scopedGoals),
      reviewedPullRequests: reviewedPullRequestCount(reviewedPullRequests),
    },
    legacyNotes: notes.filter((note) => note.organization_id === null),
    legacyGoals: goals.filter((goal) => goal.organization_id === null),
  }
}

export function organizationStudentPath(organizationId: string, studentId: string): string {
  return `/mentor/organizations/${organizationId}/students/${studentId}`
}

export async function loadAdminMentorStudentActivity(
  mentorId: string,
  studentId: string,
): Promise<Array<MentorStudentWorkspace & { organizationId: string; organizationName: string }>> {
  const membership = await listMentorOrganizationStudents(mentorId)
  const organizationIds = [
    ...new Set(
      membership.filter((row) => row.student_id === studentId).map((row) => row.organization_id),
    ),
  ]
  const workspaces = await Promise.all(
    organizationIds.map((organizationId) =>
      loadMentorOrganizationStudentWorkspace(studentId, mentorId, organizationId),
    ),
  )
  return workspaces.filter(
    (workspace): workspace is MentorStudentWorkspace & { organizationId: string; organizationName: string } =>
      Boolean(workspace),
  )
}

export type AdminMentorOrganizationStudent = {
  studentId: string
  studentName: string
  githubUsername: string
  avatarUrl: string | null
  openPullRequests: number
  reviewedPullRequests: number
  pendingPullRequests: number
  mergedPullRequests: number
  lastActivityAt: string | null
}

export type AdminMentorStudentCard = {
  studentId: string
  studentName: string
  githubUsername: string
  avatarUrl: string | null
  organizationNames: string[]
  openPullRequests: number
  mergedPullRequests: number
  lastActivityAt: string | null
}

export function uniqueAdminMentorStudents(
  organizations: AdminMentorOrganizationMonitor[],
): AdminMentorStudentCard[] {
  const students = new Map<string, AdminMentorStudentCard>()
  for (const organization of organizations) {
    for (const student of organization.students) {
      const current = students.get(student.studentId)
      if (!current) {
        students.set(student.studentId, {
          studentId: student.studentId,
          studentName: student.studentName,
          githubUsername: student.githubUsername,
          avatarUrl: student.avatarUrl,
          organizationNames: [organization.organizationName],
          openPullRequests: student.openPullRequests,
          mergedPullRequests: student.mergedPullRequests,
          lastActivityAt: student.lastActivityAt,
        })
        continue
      }
      if (!current.organizationNames.includes(organization.organizationName)) {
        current.organizationNames.push(organization.organizationName)
      }
      current.openPullRequests += student.openPullRequests
      current.mergedPullRequests += student.mergedPullRequests
      if (
        student.lastActivityAt &&
        (!current.lastActivityAt || student.lastActivityAt > current.lastActivityAt)
      ) {
        current.lastActivityAt = student.lastActivityAt
      }
    }
  }
  return [...students.values()].sort((left, right) => left.studentName.localeCompare(right.studentName))
}

export function adminMentorStudentPath(mentorId: string, studentId: string): string {
  return `/mentors/${mentorId}/students/${studentId}`
}

export type AdminMentorOrganizationMonitor = {
  organizationId: string
  organizationName: string
  studentCount: number
  openPullRequests: number
  reviewedPullRequests: number
  pendingPullRequests: number
  mergedPullRequests: number
  noteCount: number
  meetingCount: number
  goalsCreated: number
  goalsCompleted: number
  goalsPending: number
  goalsOverdue: number
  lastMentoringActivity: string | null
  students: AdminMentorOrganizationStudent[]
}

export type AdminMentorMonitoring = {
  assignedOrganizationCount: number
  uniqueStudentCount: number
  openPullRequests: number
  mergedPullRequests: number
  reviewedPullRequests: number
  pendingPullRequests: number
  noteCount: number
  goalCount: number
  completedGoals: number
  pendingGoals: number
  overdueGoals: number
  organizations: AdminMentorOrganizationMonitor[]
  assignmentHistory: Awaited<ReturnType<typeof listMentorOrganizationAssignments>>
  legacyNotes: Awaited<ReturnType<typeof listMentorStudentNotes>>
  legacyGoals: Awaited<ReturnType<typeof listMentorStudentGoals>>
  legacyReviews: MentorPrReview[]
}

function latestTimestamp(values: Array<string | null | undefined>): string | null {
  return values.reduce<string | null>((latest, value) => {
    if (!value) {
      return latest
    }
    return !latest || value > latest ? value : latest
  }, null)
}

export async function loadAdminMentorOrganizationMonitoring(
  mentorId: string,
): Promise<AdminMentorMonitoring> {
  const [assignments, membership, notes, goals, reviews, repositoryMap] = await Promise.all([
    listMentorOrganizationAssignments({ mentorId }),
    listMentorOrganizationStudents(mentorId),
    listMentorStudentNotes({ mentorId }),
    listMentorStudentGoals({ mentorId }),
    listMentorPrReviews({ mentorId }),
    listRepositoryOrganizationMap(),
  ])
  const activeAssignments = assignments.filter((row) => row.is_active)
  const studentIds = [...new Set(membership.map((row) => row.student_id))]
  const students = await listStudentsByIds(studentIds)
  const studentsById = new Map(students.map((student) => [student.id, student]))
  const range = lifetimeRange()
  const pullRequests =
    studentIds.length === 0 ? [] : await listAllPullRequests({ studentIds, range })

  const organizations = activeAssignments.map((assignment) => {
    const orgMembership = membership.filter((row) => row.organization_id === assignment.organization_id)
    const orgRepoIds = new Set(
      repositoryMap
        .filter((row) => row.organization_id === assignment.organization_id)
        .map((row) => row.repository_id),
    )
    const orgNotes = notes.filter((note) => note.organization_id === assignment.organization_id)
    const orgGoals = goals.filter((goal) => goal.organization_id === assignment.organization_id)
    const orgReviews = reviews.filter((review) => review.organization_id === assignment.organization_id)
    const reviewedIds = new Set(
      orgReviews.filter((review) => review.status).map((review) => review.pull_request_id),
    )
    const orgStudents = orgMembership.flatMap((row) => {
      const student = studentsById.get(row.student_id)
      if (!student) {
        return []
      }
      const studentOpenPrs = pullRequests.filter(
        (pullRequest) =>
          pullRequest.student_id === student.id &&
          orgRepoIds.has(pullRequest.repository_id) &&
          pullRequest.state === "open" &&
          !pullRequest.is_merged,
      )
      const reviewedPullRequests = studentOpenPrs.filter((pullRequest) => reviewedIds.has(pullRequest.id)).length
      return [
        {
          studentId: student.id,
          studentName: mentorStudentDisplayName(student),
          githubUsername: student.github_username,
          avatarUrl: student.avatar_url,
          openPullRequests: row.open_pull_requests,
          reviewedPullRequests,
          pendingPullRequests: Math.max(studentOpenPrs.length - reviewedPullRequests, 0),
          mergedPullRequests: row.merged_pull_requests,
          lastActivityAt: row.last_activity_at,
        },
      ]
    })
    const openPullRequests = orgMembership.reduce((total, row) => total + row.open_pull_requests, 0)
    const reviewedPullRequests = orgStudents.reduce((total, student) => total + student.reviewedPullRequests, 0)
    return {
      organizationId: assignment.organization_id,
      organizationName: orgMembership[0]?.organization_name ?? "Assigned organization",
      studentCount: new Set(orgMembership.map((row) => row.student_id)).size,
      openPullRequests,
      reviewedPullRequests,
      pendingPullRequests: Math.max(openPullRequests - reviewedPullRequests, 0),
      mergedPullRequests: orgMembership.reduce((total, row) => total + row.merged_pull_requests, 0),
      noteCount: orgNotes.length,
      meetingCount: orgNotes.filter((note) => note.note_type === "meeting").length,
      goalsCreated: orgGoals.length,
      goalsCompleted: orgGoals.filter((goal) => goal.status === "completed").length,
      goalsPending: orgGoals.filter((goal) => isGoalOpen(goal)).length,
      goalsOverdue: orgGoals.filter((goal) => isGoalOverdue(goal)).length,
      lastMentoringActivity: latestTimestamp([
        ...orgNotes.map((note) => note.updated_at || note.created_at),
        ...orgGoals.map((goal) => goal.updated_at || goal.created_at),
        ...orgReviews.map((review) => review.updated_at || review.reviewed_at),
      ]),
      students: orgStudents,
    }
  })

  const scopedNotes = notes.filter((note) => note.organization_id)
  const scopedGoals = goals.filter((goal) => goal.organization_id)
  const openPullRequests = organizations.reduce((total, organization) => total + organization.openPullRequests, 0)
  const reviewedPullRequests = organizations.reduce(
    (total, organization) => total + organization.reviewedPullRequests,
    0,
  )

  return {
    assignedOrganizationCount: organizations.length,
    uniqueStudentCount: studentIds.length,
    openPullRequests,
    mergedPullRequests: organizations.reduce((total, organization) => total + organization.mergedPullRequests, 0),
    reviewedPullRequests,
    pendingPullRequests: Math.max(openPullRequests - reviewedPullRequests, 0),
    noteCount: scopedNotes.length,
    goalCount: scopedGoals.length,
    completedGoals: scopedGoals.filter((goal) => goal.status === "completed").length,
    pendingGoals: scopedGoals.filter((goal) => isGoalOpen(goal)).length,
    overdueGoals: scopedGoals.filter((goal) => isGoalOverdue(goal)).length,
    organizations,
    assignmentHistory: assignments,
    legacyNotes: notes.filter((note) => note.organization_id === null),
    legacyGoals: goals.filter((goal) => goal.organization_id === null),
    legacyReviews: reviews.filter((review) => review.organization_id === null),
  }
}

export type { MentorOrganizationStudentRow }
