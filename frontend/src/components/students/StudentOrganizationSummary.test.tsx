import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it } from "vitest"

import { StudentOrganizationSummary } from "@/components/students/StudentOrganizationSummary"

describe("StudentOrganizationSummary", () => {
  it("lists organizations by merged pull requests and links to the organization page", () => {
    render(
      <MemoryRouter>
        <StudentOrganizationSummary
          rows={[
            {
              student_id: "student-1",
              organization_id: "org-b",
              open_pull_requests: 1,
              merged_pull_requests: 4,
              closed_pull_requests: 2,
              repository_count: 1,
              last_activity_at: "2026-12-20T00:00:00.000Z",
            },
            {
              student_id: "student-1",
              organization_id: "org-a",
              open_pull_requests: 3,
              merged_pull_requests: 2,
              closed_pull_requests: 1,
              repository_count: 2,
              last_activity_at: "2026-12-21T00:00:00.000Z",
            },
          ]}
          organizations={[
            {
              id: "org-a",
              name: "Org A",
              participation_years: [2025],
              verified_owners: [],
              created_at: "2026-12-01T00:00:00.000Z",
              updated_at: "2026-12-01T00:00:00.000Z",
            },
            {
              id: "org-b",
              name: "Org B",
              participation_years: [2025],
              verified_owners: [],
              created_at: "2026-12-01T00:00:00.000Z",
              updated_at: "2026-12-01T00:00:00.000Z",
            },
          ]}
          organizationBasePath="/organizations"
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole("heading", { name: "GSoC Organizations" })).toBeInTheDocument()
    const links = screen.getAllByRole("link")
    expect(links[0]).toHaveAttribute("href", "/organizations/org-b")
    expect(links[1]).toHaveAttribute("href", "/organizations/org-a")
    expect(screen.getByText("3")).toBeInTheDocument()
    expect(screen.getByText("4")).toBeInTheDocument()
  })
})
