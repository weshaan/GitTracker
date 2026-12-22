import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LoginPage } from "@/pages/LoginPage"
import type { AuthContextValue } from "@/types/auth"

const signInMock = vi.fn()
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
    signIn: signInMock,
    signOut: vi.fn(),
    ...overrides,
  }
}

describe("LoginPage", () => {
  beforeEach(() => {
    signInMock.mockReset()
    useAuthMock.mockReturnValue(authValue())
  })

  it("does not render a public signup form", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )

    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument()
    expect(screen.queryByText(/create account/i)).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /sign up/i })).not.toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Open Source Contributor Playbook" }),
    ).toHaveAttribute("href", "/playbook")
  })

  it("shows invalid credential errors from the auth service", async () => {
    const user = userEvent.setup()
    signInMock.mockRejectedValue(new Error("Invalid login credentials"))

    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText("Email"), "admin@example.com")
    await user.type(screen.getByLabelText("Password"), "wrong-password")
    await user.click(screen.getByRole("button", { name: "Sign in" }))

    expect(await screen.findByText("Invalid email or password.")).toBeInTheDocument()
  })
})
