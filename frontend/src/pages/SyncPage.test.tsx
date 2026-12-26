import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SyncPage } from "@/pages/SyncPage"

vi.mock("@/services/sync", () => ({
  getLatestSyncRun: vi.fn(),
  getLastSuccessfulSyncRun: vi.fn(),
  listSyncRuns: vi.fn(),
}))
vi.mock("@/services/students", () => ({
  listStudents: vi.fn(),
}))

import { listStudents } from "@/services/students"
import { getLastSuccessfulSyncRun, getLatestSyncRun, listSyncRuns } from "@/services/sync"

const latestRun = {
  id: "run-latest",
  started_at: "2026-12-20T02:00:00.000Z",
  completed_at: "2026-12-20T02:05:00.000Z",
  status: "partial_failure",
  total_students: 2,
  successful_students: 1,
  failed_students: 1,
  error_summary: { errors: { ghost: "GitHub account not found" } },
}

describe("SyncPage", () => {
  beforeEach(() => {
    vi.mocked(getLatestSyncRun).mockResolvedValue(latestRun)
    vi.mocked(getLastSuccessfulSyncRun).mockResolvedValue({
      ...latestRun,
      id: "run-ok",
      status: "success",
      successful_students: 2,
      failed_students: 0,
      error_summary: null,
    })
    vi.mocked(listSyncRuns).mockResolvedValue([latestRun])
    vi.mocked(listStudents).mockResolvedValue([
      {
        id: "s1",
        cohort_id: "c1",
        github_username: "ghost",
        github_user_id: null,
        full_name: "Ghost Student",
        github_name: "Ghost",
        avatar_url: null,
        profile_url: null,
        is_active: true,
        enrolled_at: "2026-01-01T00:00:00.000Z",
        created_at: "2026-01-01T00:00:00.000Z",
        updated_at: "2026-01-01T00:00:00.000Z",
        cohorts: { id: "c1", name: "Cohort", is_active: true },
        student_sync_states: {
          student_id: "s1",
          last_synced_at: "2026-12-20T02:00:00.000Z",
          last_successful_sync_at: null,
          status: "failed",
          error_message: "GitHub account not found",
          retry_count: 2,
        },
      },
    ])
  })

  it("shows synchronization health, failed students, and history", async () => {
    render(
      <MemoryRouter>
        <SyncPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText("Synchronization")).toBeInTheDocument()
    expect(
      screen.queryByText("This page reads sync history from Supabase and never uses GitHub or service-role credentials in the browser."),
    ).not.toBeInTheDocument()
    expect(screen.getAllByText("partial_failure").length).toBeGreaterThan(0)
    expect(screen.getByText("GitHub account not found")).toBeInTheDocument()
    expect(screen.getByText("run-latest")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Retry failed students" })).toBeEnabled()
  })

  it("copies a failed-student retry command without exposing secrets", async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    })

    render(
      <MemoryRouter>
        <SyncPage />
      </MemoryRouter>,
    )

    await user.click(await screen.findByRole("button", { name: "Retry failed students" }))
    expect(writeText).toHaveBeenCalledWith(
      "gh workflow run daily-sync.yml -f mode=incremental -f failed_only=true",
    )
  })
})
