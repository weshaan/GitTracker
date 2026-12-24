import { render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { FilterProvider } from "@/hooks/FilterProvider"
import { GsocModeProvider } from "@/hooks/GsocModeProvider"
import { StudentProfilePage } from "@/pages/StudentProfilePage"

vi.mock("@/services/students", () => ({
  getStudent: vi.fn(),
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
}))
vi.mock("@/services/contributions", () => ({
  listPullRequests: vi.fn(),
  listIssues: vi.fn(),
  listCommits: vi.fn(),
  listReviewsGiven: vi.fn(),
  listReviewsReceived: vi.fn(),
  countStudentPullRequestStates: vi.fn(),
  listContributedRepositories: vi.fn(),
  listAllPullRequests: vi.fn(),
  listAllIssues: vi.fn(),
  listContributionRecords: vi.fn(),
}))
vi.mock("@/services/gsoc-scope", () => ({
  loadGsocClassification: vi.fn(),
  scopedRepositoryIds: vi.fn(),
}))
vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => ({
    mentor: null,
    isAdmin: true,
    isMentor: false,
  }),
}))
vi.mock("@/services/organizations", () => ({
  listStudentOrganizationActivity: vi.fn(),
  listMentorOrganizationStudents: vi.fn(),
}))
vi.mock("@/services/gsoc-organizations", () => ({
  listGsocOrganizations: vi.fn(),
}))

import { listCohorts } from "@/services/cohorts"
import {
  listCommits,
  listContributedRepositories,
  listIssues,
  listPullRequests,
  listReviewsGiven,
  listReviewsReceived,
  countStudentPullRequestStates,
  listContributionRecords,
} from "@/services/contributions"
import { listRepositories } from "@/services/repositories"
import { listSnapshots } from "@/services/snapshots"
import { listGsocOrganizations } from "@/services/gsoc-organizations"
import { listMentorOrganizationStudents, listStudentOrganizationActivity } from "@/services/organizations"
import { getStudent, listStudents } from "@/services/students"

describe("student profile data loading", () => {
  beforeEach(() => {
    vi.mocked(listCohorts).mockResolvedValue([])
    vi.mocked(listStudents).mockResolvedValue([])
    vi.mocked(listRepositories).mockResolvedValue([])
    vi.mocked(listSnapshots).mockResolvedValue([])
    vi.mocked(listPullRequests).mockResolvedValue({ rows: [], total: 0 })
    vi.mocked(listIssues).mockResolvedValue({ rows: [], total: 0 })
    vi.mocked(listCommits).mockResolvedValue({ rows: [], total: 0 })
    vi.mocked(listReviewsGiven).mockResolvedValue({ rows: [], total: 0 })
    vi.mocked(listReviewsReceived).mockResolvedValue([])
    vi.mocked(countStudentPullRequestStates).mockResolvedValue({ open: 0, merged: 0, closed: 0 })
    vi.mocked(listContributedRepositories).mockResolvedValue([])
    vi.mocked(listContributionRecords).mockResolvedValue({
      pullRequests: [],
      issues: [],
      commits: [],
      reviews: [],
    })
    vi.mocked(listMentorOrganizationStudents).mockResolvedValue([])
    vi.mocked(listStudentOrganizationActivity).mockResolvedValue([])
    vi.mocked(listGsocOrganizations).mockResolvedValue([])
  })

  it("shows a not-found state when the student does not exist", async () => {
    vi.mocked(getStudent).mockResolvedValue(null)
    render(
      <MemoryRouter initialEntries={["/students/missing"]}>
        <FilterProvider>
          <GsocModeProvider>
            <Routes>
              <Route path="/students/:studentId" element={<StudentProfilePage />} />
            </Routes>
          </GsocModeProvider>
        </FilterProvider>
      </MemoryRouter>,
    )
    expect(await screen.findByText("Student not found")).toBeInTheDocument()
  })

  it("renders profile details from loaded student data", async () => {
    vi.mocked(getStudent).mockResolvedValue({
      id: "s1",
      cohort_id: "c1",
      github_username: "octocat",
      github_user_id: 1,
      full_name: "Ada Lovelace",
      github_name: "The Octocat",
      avatar_url: null,
      profile_url: "https://github.com/octocat",
      is_active: true,
      enrolled_at: "2026-01-01T00:00:00.000Z",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
      cohorts: { id: "c1", name: "Alpha", is_active: true },
      student_sync_states: {
        student_id: "s1",
        last_synced_at: "2026-12-20T00:00:00.000Z",
        last_successful_sync_at: "2026-12-20T00:00:00.000Z",
        status: "success",
        error_message: null,
        retry_count: 0,
      },
    })

    render(
      <MemoryRouter initialEntries={["/students/s1"]}>
        <FilterProvider>
          <GsocModeProvider>
            <Routes>
              <Route path="/students/:studentId" element={<StudentProfilePage />} />
            </Routes>
          </GsocModeProvider>
        </FilterProvider>
      </MemoryRouter>,
    )

    expect(await screen.findByRole("heading", { name: "Ada Lovelace", level: 2 })).toBeInTheDocument()
    expect(screen.getByText(/@octocat/)).toBeInTheDocument()
    expect(screen.getByText("GitHub profile")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "GSoC Organizations" })).toBeInTheDocument()
  })
})
