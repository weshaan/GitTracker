import { firstRelation, throwIfError } from "@/lib/query"
import {
  groupOrganizationActivity,
  lastGithubActivityAt,
  lifetimeRange,
  recentMentorActivity,
  sortPullRequestsByRecentActivity,
  studentContributionStats,
  type MentorActivityEvent,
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
import { listAssignedStudents, mentorStudentDisplayName } from "@/services/mentors"
import type { AssignedStudent } from "@/types/mentors"
import type { Cohort, Commit, GsocOrganization, GsocRepository, Issue, PullRequest, Repository, Student } from "@/types/database"

export type MentorStudentCard = AssignedStudent & {
  stats: StudentContributionStats
}

export type MentorDashboardData = {
  students: MentorStudentCard[]
  assignedStudentCount: number
  openPullRequestCount: number
  organizationCount: number
  recentlyUpdatedStudents: MentorStudentCard[]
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
  pullRequests: PullRequest[]
  issues: Issue[]
  commits: Commit[]
  recentActivity: MentorActivityEvent[]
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
  const { data, error } = await client
    .from("repositories")
    .select("id, github_repo_id, owner, name, full_name, html_url, description")
    .in("id", ids)
    .order("full_name")
  throwIfError(error, "Unable to load contributed repositories.")
  return (data ?? []) as Repository[]
}

function repositoryIdsFromRecords(
  pullRequests: PullRequest[],
  issues: Issue[],
  commits: Commit[],
): string[] {
  return [...new Set([...pullRequests, ...issues, ...commits].map((row) => row.repository_id))]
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
    }
  }

  const studentIds = students.map((student) => student.id)
  const range = lifetimeRange()
  const [pullRequests, issues, commits, mapping] = await Promise.all([
    listAllPullRequests({ studentIds, range }),
    listAllIssues({ studentIds, range }),
    listAllCommits({ studentIds, range }),
    loadGsocMapping(),
  ])
  const repositories = await listRepositoriesByIds(repositoryIdsFromRecords(pullRequests, issues, commits))
  const repositoriesById = new Map(repositories.map((repository) => [repository.id, repository]))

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
  }
}

export async function loadMentorStudentWorkspace(studentId: string): Promise<MentorStudentWorkspace | null> {
  const student = await getAssignedStudent(studentId)
  if (!student) {
    return null
  }

  const range = lifetimeRange()
  const [pullRequests, issues, commits, mapping] = await Promise.all([
    listAllPullRequests({ studentIds: [student.id], range }),
    listAllIssues({ studentIds: [student.id], range }),
    listAllCommits({ studentIds: [student.id], range }),
    loadGsocMapping(),
  ])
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
    pullRequests: sortPullRequestsByRecentActivity(pullRequests),
    issues: [...issues].sort((left, right) => right.created_at_github.localeCompare(left.created_at_github)),
    commits: [...commits].sort((left, right) => right.authored_at.localeCompare(left.authored_at)),
    recentActivity: recentMentorActivity({ pullRequests, issues, commits }),
  }
}

export { mentorStudentDisplayName }
