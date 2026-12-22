import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { MentorHomePage } from "@/pages/MentorHomePage"
import type { AuthContextValue } from "@/types/auth"

const useAuthMock = vi.fn<() => AuthContextValue>()

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => useAuthMock(),
}))

describe("MentorHomePage", () => {
  it("welcomes the signed-in mentor by name", () => {
    useAuthMock.mockReturnValue({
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
    })

    render(<MentorHomePage />)

    expect(screen.getByText("Welcome, Priya Shah")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Logout" })).toBeInTheDocument()
  })
})
