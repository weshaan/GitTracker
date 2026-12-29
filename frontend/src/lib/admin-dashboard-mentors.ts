import type { AdminDashboardMentorRow } from "@/services/admin-dashboard-mentors"

export type MentorDashboardSortKey =
  | "name"
  | "organizations"
  | "students"
  | "meets"
  | "totalPrs"
  | "reviewedPrs"
  | "pendingPrs"
  | "notes"
  | "goals"
  | "lastMentoring"

export function filterAdminDashboardMentorRows(
  rows: AdminDashboardMentorRow[],
  filters: { search: string; active: "all" | "active" | "inactive" },
): AdminDashboardMentorRow[] {
  const query = filters.search.trim().toLowerCase()
  return rows.filter((row) => {
    if (filters.active === "active" && !row.mentor.is_active) {
      return false
    }
    if (filters.active === "inactive" && row.mentor.is_active) {
      return false
    }
    if (!query) {
      return true
    }
    return (
      row.mentor.full_name.toLowerCase().includes(query) ||
      row.mentor.email.toLowerCase().includes(query) ||
      (row.mentor.github_username?.toLowerCase().includes(query) ?? false)
    )
  })
}

export function sortAdminDashboardMentorRows(
  rows: AdminDashboardMentorRow[],
  sortKey: MentorDashboardSortKey,
  direction: "asc" | "desc",
): AdminDashboardMentorRow[] {
  const sorted = [...rows]
  const factor = direction === "asc" ? 1 : -1
  sorted.sort((left, right) => {
    const compareStrings = (a: string, b: string) => a.localeCompare(b) * factor
    const compareNumbers = (a: number, b: number) => (a === b ? 0 : a < b ? -factor : factor)
    const compareNullableDates = (a: string | null, b: string | null) => {
      if (!a && !b) {
        return 0
      }
      if (!a) {
        return factor
      }
      if (!b) {
        return -factor
      }
      return (Date.parse(a) - Date.parse(b)) * factor
    }

    switch (sortKey) {
      case "name":
        return compareStrings(left.mentor.full_name, right.mentor.full_name)
      case "organizations":
        return compareNumbers(left.assignedOrganizationCount, right.assignedOrganizationCount)
      case "students":
        return compareNumbers(left.studentCount, right.studentCount)
      case "meets":
        return compareNumbers(left.meetsTaken, right.meetsTaken)
      case "totalPrs":
        return compareNumbers(left.totalPullRequests, right.totalPullRequests)
      case "reviewedPrs":
        return compareNumbers(left.reviewedPullRequests, right.reviewedPullRequests)
      case "pendingPrs":
        return compareNumbers(left.pendingPullRequests, right.pendingPullRequests)
      case "notes":
        return compareNumbers(left.noteCount, right.noteCount)
      case "goals":
        return compareNumbers(left.goalCount, right.goalCount)
      case "lastMentoring":
        return compareNullableDates(left.lastMentoringActivity, right.lastMentoringActivity)
      default:
        return 0
    }
  })
  return sorted
}