import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { GsocOrganizationsPage } from "@/pages/GsocOrganizationsPage"
import { listGsocOrganizations } from "@/services/gsoc-organizations"

vi.mock("@/services/gsoc-organizations", async () => {
  const actual = await vi.importActual<typeof import("@/services/gsoc-organizations")>(
    "@/services/gsoc-organizations",
  )
  return {
    ...actual,
    listGsocOrganizations: vi.fn(),
  }
})

vi.mock("@/services/gsoc-api", () => ({
  fetchGsocOrganizationsForImport: vi.fn(),
}))

const organization = {
  id: "org-1",
  name: "NumFOCUS",
  participation_years: [2024, 2025],
  verified_owners: ["numpy"],
  created_at: "2026-12-01T00:00:00.000Z",
  updated_at: "2026-12-01T00:00:00.000Z",
  gsoc_repositories: [
    {
      id: "repo-1",
      organization_id: "org-1",
      github_owner: "numpy",
      github_repo: "numpy",
      source_year: 2025,
      source_project: "NumPy",
      source_url: "https://github.com/numpy/numpy",
      added_manually: false,
      admin_removed: false,
      created_at: "2026-12-01T00:00:00.000Z",
    },
  ],
}

describe("GsocOrganizationsPage", () => {
  beforeEach(() => {
    vi.mocked(listGsocOrganizations).mockResolvedValue([organization])
  })

  it("keeps administrator import and manage actions", async () => {
    render(
      <MemoryRouter>
        <GsocOrganizationsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByRole("button", { name: "Import from GSoC API" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Manage" })).toBeInTheDocument()
    expect(
      screen.getByText("Import organisations that participated in GSoC, register exact repositories or verify GitHub owners."),
    ).toBeInTheDocument()
    expect(screen.queryByText(/from 2022 to 2026, then/)).not.toBeInTheDocument()
    expect(
      screen.queryByText("Exact registered repositories count as GSoC, and every stored repository of a verified owner also counts."),
    ).not.toBeInTheDocument()
  })

  it("shows a read-only organisation list for mentors", async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <GsocOrganizationsPage readOnly />
      </MemoryRouter>,
    )

    expect(await screen.findByText("NumFOCUS")).toBeInTheDocument()
    expect(
      screen.queryByText("Exact registered repositories count as GSoC, and every stored repository of a verified owner also counts."),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Import from GSoC API" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Manage" })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "View" }))
    expect((await screen.findAllByText("numpy/numpy")).length).toBeGreaterThan(1)
    expect(screen.queryByRole("button", { name: "Add repository" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Verify owner" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Remove" })).not.toBeInTheDocument()
  })
})
