import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { OrganizationsPage } from "@/pages/OrganizationsPage"
import { listMentors } from "@/services/mentors"
import { listOrganizationDirectory, listUnmappedRepositoryActivity } from "@/services/organizations"

vi.mock("@/services/mentors", () => ({
  listMentors: vi.fn(),
}))

vi.mock("@/services/organizations", () => ({
  listOrganizationDirectory: vi.fn(),
  listUnmappedRepositoryActivity: vi.fn(),
  assignOrganizationToMentor: vi.fn(),
}))

describe("OrganizationsPage", () => {
  beforeEach(() => {
    vi.mocked(listMentors).mockResolvedValue([])
    vi.mocked(listUnmappedRepositoryActivity).mockResolvedValue([
      {
        repository_id: "repo-unmapped",
        full_name: "apache/shiro",
        owner: "apache",
        name: "shiro",
        mapping_status: "ambiguous",
        student_count: 2,
        open_pull_requests: 1,
        merged_pull_requests: 0,
        closed_pull_requests: 0,
        last_activity_at: "2026-12-20T00:00:00.000Z",
      },
    ])
    vi.mocked(listOrganizationDirectory).mockResolvedValue([
      {
        organization_id: "org-small",
        name: "Small Org",
        student_count: 1,
        open_pull_requests: 1,
        merged_pull_requests: 2,
        closed_pull_requests: 0,
        last_activity_at: "2026-12-18T00:00:00.000Z",
        mentor_id: null,
        mentor_name: null,
      },
      {
        organization_id: "org-large",
        name: "Large Org",
        student_count: 4,
        open_pull_requests: 3,
        merged_pull_requests: 8,
        closed_pull_requests: 1,
        last_activity_at: "2026-12-21T00:00:00.000Z",
        mentor_id: "mentor-1",
        mentor_name: "Priya Shah",
      },
    ])
  })

  it("lists organizations with unique student counts and unmapped activity", async () => {
    render(
      <MemoryRouter>
        <OrganizationsPage />
      </MemoryRouter>,
    )

    expect(await screen.findByRole("link", { name: "Large Org" })).toHaveAttribute(
      "href",
      "/organizations/org-large",
    )
    const organizationLinks = screen.getAllByRole("link").filter((link) =>
      ["Large Org", "Small Org"].includes(link.textContent ?? ""),
    )
    expect(organizationLinks.map((link) => link.textContent)).toEqual(["Large Org", "Small Org"])
    expect(screen.getByRole("link", { name: "Small Org" })).toHaveAttribute("href", "/organizations/org-small")
    expect(screen.getByText("4")).toBeInTheDocument()
    expect(screen.getByText("Priya Shah")).toBeInTheDocument()
    expect(screen.getByText("apache/shiro")).toBeInTheDocument()
    expect(screen.getByText("ambiguous")).toBeInTheDocument()
  })
})
