import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
  PLAYBOOK_CHECKLIST_ITEMS,
  PLAYBOOK_SECTIONS,
  PLAYBOOK_TITLE,
} from "@/content/playbook"
import { PLAYBOOK_CHECKLIST_STORAGE_KEY } from "@/lib/playbook-checklist"
import { PlaybookPage } from "@/pages/PlaybookPage"
import type { AuthContextValue } from "@/types/auth"

const useAuthMock = vi.fn<() => AuthContextValue>()

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => useAuthMock(),
}))

function authValue(
  overrides: Partial<AuthContextValue> = {},
): AuthContextValue {
  return {
    status: "unauthenticated",
    session: null,
    user: null,
    isAdmin: false,
    error: null,
    signIn: vi.fn(),
    signOut: vi.fn(),
    ...overrides,
  }
}

describe("PlaybookPage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue(authValue())
    window.localStorage.removeItem(PLAYBOOK_CHECKLIST_STORAGE_KEY)
  })

  it("renders the playbook as HTML without a PDF download", () => {
    render(
      <MemoryRouter>
        <PlaybookPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole("heading", { name: PLAYBOOK_TITLE })).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "1. The fundamental problem" }),
    ).toBeInTheDocument()
    expect(
      screen.getByText("Be someone the community can rely on."),
    ).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /pdf/i })).not.toBeInTheDocument()
    expect(document.querySelector('a[href$=".pdf"]')).toBeNull()
    expect(PLAYBOOK_SECTIONS).toHaveLength(16)
    expect(PLAYBOOK_CHECKLIST_ITEMS).toHaveLength(22)
  })

  it("lets a reader tick contribution checklist items", async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <PlaybookPage />
      </MemoryRouter>,
    )

    expect(screen.getByText("0/22")).toBeInTheDocument()
    await user.click(screen.getByLabelText("Read README and CONTRIBUTING.md"))
    expect(screen.getByText("1/22")).toBeInTheDocument()
  })

  it("links signed-out readers to administrator login", () => {
    render(
      <MemoryRouter>
        <PlaybookPage />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole("link", { name: "Administrator login" }),
    ).toHaveAttribute("href", "/login")
  })
})
