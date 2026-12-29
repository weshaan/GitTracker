import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { FilterProvider } from "@/hooks/FilterProvider"
import { GsocModeProvider } from "@/hooks/GsocModeProvider"
import { DashboardPage } from "@/pages/DashboardPage"
import { loadAdminDashboardMentorRows } from "@/services/admin-dashboard-mentors"
import { listRecentActivity } from "@/services/activity"
import { listCohorts } from "@/services/cohorts"
import { listRepositories } from "@/services/repositories"
import { listLifetimeActivitySnapshots, listSnapshots } from "@/services/snapshots"
import { listStudents } from "@/services/students"
import { getLastSuccessfulSyncRun, getLatestSyncRun } from "@/services/sync"
import type { AuthContextValue } from "@/types/auth"
import type { StudentWithRelations } from "@/types/database"

const useAuthMock = vi.fn<() => AuthContextValue>()

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => useAuthMock(),
}))

vi.mock("@/services/admin-dashboard-mentors", () => ({
  loadAdminDashboardMentorRows: vi.fn(),
}))

vi.mock("@/services/students", () => ({
  listStudents: vi.fn(),
}))

vi.mock("@/services/cohorts", () => ({
  listCohorts: vi.fn(),
}))

vi.mock("@/services/repositories", () => ({
  listRepositories: vi.fn(),
}))

vi.mock("@/services/snapshots", () => ({
  listSnapshots: vi.fn(),
  listLifetimeActivitySnapshots: vi.fn(),
}))

vi.mock("@/services/activity", () => ({
  listRecentActivity: vi.fn(),
}))

vi.mock("@/services/sync", () => ({
  getLatestSyncRun: vi.fn(),
  getLastSuccessfulSyncRun: vi.fn(),
}))

vi.mock("@/services/contributions", () => ({
  listContributionRecords: vi.fn(),
  listRepositoryScopedRecords: vi.fn(),
}))

vi.mock("@/services/gsoc-scope", () => ({
  loadGsocClassification: vi.fn(),
  scopedRepositoryIds: vi.fn(),
}))

function adminAuth(): AuthContextValue {
  return {
    status: "authenticated",
    session: null,
    user: null,
    role: "admin",
    isAdmin: true,
    isMentor: false,
    mentor: null,
    error: null,
    signIn: vi.fn(),
    signOut: vi.fn(),
  }
}

function student(id: string, name: string, username: string): StudentWithRelations {
  return {
    id,
    cohort_id: "cohort-1",
    github_username: username,
    github_user_id: 1,
    full_name: name,
    github_name: name,
    avatar_url: null,
    profile_url: `https://github.com/${username}`,
    is_active: true,
    enrolled_at: "2026-12-01T00:00:00.000Z",
    created_at: "2026-12-01T00:00:00.000Z",
    updated_at: "2026-12-01T00:00:00.000Z",
    cohorts: { id: "cohort-1", name: "Alpha", is_active: true },
    student_sync_states: {
      student_id: id,
      last_synced_at: "2026-12-20T02:00:00.000Z",
      last_successful_sync_at: "2026-12-20T02:00:00.000Z",
      status: "success",
      error_message: null,
      retry_count: 0,
    },
  }
}

function renderDashboard() {
  return render(
    <MemoryRouter>
      <FilterProvider>
        <GsocModeProvider>
          <DashboardPage />
        </GsocModeProvider>
      </FilterProvider>
    </MemoryRouter>,
  )
}

describe("DashboardPage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue(adminAuth())
    vi.mocked(listCohorts).mockResolvedValue([
      {
        id: "cohort-1",
        name: "Alpha",
        start_date: "2026-12-01",
        end_date: null,
        is_active: true,
        created_at: "2026-12-01T00:00:00.000Z",
        updated_at: "2026-12-01T00:00:00.000Z",
      },
    ])
    vi.mocked(listRepositories).mockResolvedValue([])
    vi.mocked(listSnapshots).mockResolvedValue([
      {
        id: "snap-1",
        student_id: "student-1",
        date: "2026-12-20",
        prs_created: 4,
        prs_merged: 1,
        prs_closed: 1,
        issues_created: 0,
        issues_closed: 0,
        commits: 3,
        reviews_given: 0,
        reviews_received: 0,
        total_activity: 7,
      },
    ])
    vi.mocked(listLifetimeActivitySnapshots).mockResolvedValue([])
    vi.mocked(listRecentActivity).mockResolvedValue([])
    vi.mocked(getLatestSyncRun).mockResolvedValue(null)
    vi.mocked(getLastSuccessfulSyncRun).mockResolvedValue(null)
    vi.mocked(listStudents).mockResolvedValue([student("student-1", "Ada Lovelace", "adalovelace")])
    vi.mocked(loadAdminDashboardMentorRows).mockResolvedValue([
      {
        mentor: {
          id: "mentor-1",
          user_id: "user-1",
          full_name: "Priya Shah",
          github_username: "priyashah",
          email: "priya@example.com",
          is_active: true,
          created_at: "2026-12-01T00:00:00.000Z",
          updated_at: "2026-12-01T00:00:00.000Z",
          assigned_student_count: 1,
          assigned_organization_count: 1,
        },
        assignedOrganizationCount: 1,
        studentCount: 1,
        meetsTaken: 2,
        totalPullRequests: 12,
        reviewedPullRequests: 8,
        pendingPullRequests: 4,
        noteCount: 3,
        goalCount: 5,
        lastMentoringActivity: "2026-12-21T12:00:00.000Z",
      },
    ])
  })

  it("shows mentor activity overview above student activity overview", async () => {
    renderDashboard()

    expect(await screen.findByText("Mentor activity overview")).toBeInTheDocument()
    expect(screen.getByText("Student activity overview")).toBeInTheDocument()
    expect(screen.getByText("Priya Shah")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Priya Shah" })).toHaveAttribute("href", "/mentors/mentor-1")
    expect(loadAdminDashboardMentorRows).toHaveBeenCalled()

    const bodyText = document.body.textContent ?? ""
    const mentorIndex = bodyText.indexOf("Mentor activity overview")
    const studentIndex = bodyText.indexOf("Student activity overview")
    expect(mentorIndex).toBeGreaterThan(-1)
    expect(studentIndex).toBeGreaterThan(mentorIndex)
  })
})