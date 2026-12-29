import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { FilterProvider } from "@/hooks/FilterProvider"
import { GsocModeProvider } from "@/hooks/GsocModeProvider"
import { MentorOverviewPage } from "@/pages/MentorOverviewPage"
import { listRecentActivity } from "@/services/activity"
import { listCohorts } from "@/services/cohorts"
import { listMentorAdditionalStudents } from "@/services/mentor-additional-students"
import { listMentorOrganizationStudents } from "@/services/organizations"
import { listRepositories } from "@/services/repositories"
import { listLifetimeActivitySnapshots, listSnapshots } from "@/services/snapshots"
import { listStudents } from "@/services/students"
import type { AuthContextValue } from "@/types/auth"
import type { StudentWithRelations } from "@/types/database"

const useAuthMock = vi.fn<() => AuthContextValue>()

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => useAuthMock(),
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

vi.mock("@/services/organizations", () => ({
  listMentorOrganizationStudents: vi.fn(),
}))

vi.mock("@/services/mentor-additional-students", () => ({
  listMentorAdditionalStudents: vi.fn(),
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

function mentorAuth(): AuthContextValue {
  return {
    status: "authenticated",
    session: null,
    user: null,
    role: "mentor",
    isAdmin: false,
    isMentor: true,
    mentor: {
      id: "mentor-1",
      user_id: "user-1",
      full_name: "Priya Shah",
      github_username: "priyashah",
      email: "priya@example.com",
      is_active: true,
    },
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

function renderOverview() {
  return render(
    <MemoryRouter>
      <FilterProvider>
        <GsocModeProvider>
          <MentorOverviewPage />
        </GsocModeProvider>
      </FilterProvider>
    </MemoryRouter>,
  )
}

describe("MentorOverviewPage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue(mentorAuth())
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
    vi.mocked(listStudents).mockResolvedValue([
      student("student-1", "Ada Lovelace", "adalovelace"),
      student("student-2", "Grace Hopper", "ghopper"),
    ])
    vi.mocked(listMentorAdditionalStudents).mockResolvedValue([])
    vi.mocked(listMentorOrganizationStudents).mockResolvedValue([
      {
        mentor_id: "mentor-1",
        organization_id: "org-1",
        organization_name: "FOSSASIA",
        student_id: "student-1",
        open_pull_requests: 2,
        merged_pull_requests: 1,
        closed_pull_requests: 1,
        last_activity_at: "2026-12-20T00:00:00.000Z",
      },
    ])
  })

  it("uses the admin dashboard layout for the mentor's students only", async () => {
    renderOverview()

    expect(await screen.findByText("Total enrolled students")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Overview" })).toBeInTheDocument()
    expect(screen.getByText("Monitor publicly observable GitHub contributions for your students.")).toBeInTheDocument()
    expect(screen.queryByText("Mentor activity overview")).not.toBeInTheDocument()
    expect(screen.getByText("Student activity overview")).toBeInTheDocument()
    expect(screen.getByText("Recent activity")).toBeInTheDocument()
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument()
    expect(screen.queryByText("Grace Hopper")).not.toBeInTheDocument()
    expect(screen.queryByText("Quick activities")).not.toBeInTheDocument()
    expect(screen.queryByText("Student health")).not.toBeInTheDocument()
    expect(screen.queryByText("Synchronization health")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Export student summaries" })).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "adalovelace" })).toHaveAttribute("href", "/mentor/students/student-1")
    expect(listMentorOrganizationStudents).toHaveBeenCalledWith("mentor-1")
    expect(listSnapshots).toHaveBeenCalledWith(expect.objectContaining({ studentIds: ["student-1"] }))
  })
})
