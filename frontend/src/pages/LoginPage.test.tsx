import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter, Route, Routes } from "react-router-dom"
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
    role: null,
    isAdmin: false,
    isMentor: false,
    mentor: null,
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

    expect(screen.getByText("GitTracker v3.1")).toBeInTheDocument()
    expect(document.querySelector('img[src="/favicon.svg"]')).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument()
    expect(screen.queryByText(/create account/i)).not.toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /sign up/i })).not.toBeInTheDocument()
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

  it("sends mentors to the mentor workspace after sign-in", async () => {
    const user = userEvent.setup()
    signInMock.mockResolvedValue("mentor")

    render(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/mentor" element={<div>Mentor workspace</div>} />
          <Route path="/" element={<div>Dashboard screen</div>} />
        </Routes>
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText("Email"), "mentor@example.com")
    await user.type(screen.getByLabelText("Password"), "secret-password")
    await user.click(screen.getByRole("button", { name: "Sign in" }))

    expect(await screen.findByText("Mentor workspace")).toBeInTheDocument()
  })
})
