import { render, screen } from "@testing-library/react"
import { MemoryRouter, Route, Routes } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { GuestRoute } from "@/components/auth/GuestRoute"
import { MentorRoute } from "@/components/auth/MentorRoute"
import { ProtectedRoute } from "@/components/auth/ProtectedRoute"
import type { AuthContextValue } from "@/types/auth"

const useAuthMock = vi.fn<() => AuthContextValue>()

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => useAuthMock(),
}))

function renderRoutes(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<div>Login screen</div>} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<div>Dashboard screen</div>} />
          <Route path="/students" element={<div>Students screen</div>} />
          <Route path="/mentors" element={<div>Mentors screen</div>} />
          <Route path="/admins" element={<div>Admins screen</div>} />
        </Route>
        <Route element={<MentorRoute />}>
          <Route path="/mentor" element={<div>Mentor workspace</div>} />
          <Route path="/mentor/activity" element={<div>Mentor student activity</div>} />
          <Route
            path="/mentor/organizations/:organizationId/students/:studentId"
            element={<div>Mentor student workspace</div>}
          />
          <Route path="/mentor/gsoc-organizations" element={<div>Mentor GSoC organisations</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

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
    signIn: vi.fn(),
    signOut: vi.fn(),
    ...overrides,
  }
}

describe("route protection", () => {
  beforeEach(() => {
    useAuthMock.mockReset()
  })

  it("redirects unauthenticated users away from the dashboard", () => {
    useAuthMock.mockReturnValue(authValue())
    renderRoutes("/")
    expect(screen.getByText("Login screen")).toBeInTheDocument()
  })

  it("allows authenticated administrators to open the dashboard", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "admin",
        isAdmin: true,
      }),
    )
    renderRoutes("/")
    expect(screen.getByText("Dashboard screen")).toBeInTheDocument()
  })

  it("redirects authenticated administrators away from the login page", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "admin",
        isAdmin: true,
      }),
    )
    renderRoutes("/login")
    expect(screen.getByText("Dashboard screen")).toBeInTheDocument()
  })

  it("shows a loading state while the session is being restored", () => {
    useAuthMock.mockReturnValue(authValue({ status: "loading" }))
    renderRoutes("/")
    expect(screen.getByText("Checking session")).toBeInTheDocument()
  })

  it("sends authenticated mentors to the mentor workspace", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "mentor",
        isMentor: true,
      }),
    )
    renderRoutes("/login")
    expect(screen.getByText("Mentor workspace")).toBeInTheDocument()
  })

  it("lets mentors open the mentor workspace", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "mentor",
        isMentor: true,
      }),
    )
    renderRoutes("/mentor")
    expect(screen.getByText("Mentor workspace")).toBeInTheDocument()
  })

  it("keeps mentors out of administrator pages", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "mentor",
        isMentor: true,
      }),
    )
    renderRoutes("/students")
    expect(screen.getByText("Mentor workspace")).toBeInTheDocument()
  })

  it("keeps mentors out of mentor management", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "mentor",
        isMentor: true,
      }),
    )
    renderRoutes("/mentors")
    expect(screen.getByText("Mentor workspace")).toBeInTheDocument()
  })

  it("keeps mentors out of administrator management", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "mentor",
        isMentor: true,
      }),
    )
    renderRoutes("/admins")
    expect(screen.getByText("Mentor workspace")).toBeInTheDocument()
  })

  it("lets mentors open the read-only GSoC organisations page", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "mentor",
        isMentor: true,
      }),
    )
    renderRoutes("/mentor/gsoc-organizations")
    expect(screen.getByText("Mentor GSoC organisations")).toBeInTheDocument()
  })

  it("lets mentors open cohort student activity", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "mentor",
        isMentor: true,
      }),
    )
    renderRoutes("/mentor/activity")
    expect(screen.getByText("Mentor student activity")).toBeInTheDocument()
  })

  it("keeps administrators out of the mentor workspace", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "admin",
        isAdmin: true,
      }),
    )
    renderRoutes("/mentor")
    expect(screen.getByText("Dashboard screen")).toBeInTheDocument()
  })

  it("redirects unauthenticated users away from the mentor workspace", () => {
    useAuthMock.mockReturnValue(authValue())
    renderRoutes("/mentor")
    expect(screen.getByText("Login screen")).toBeInTheDocument()
  })

  it("lets mentors open an assigned student workspace route", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "mentor",
        isMentor: true,
      }),
    )
    renderRoutes("/mentor/organizations/org-1/students/student-1")
    expect(screen.getByText("Mentor student workspace")).toBeInTheDocument()
  })

  it("keeps administrators out of mentor student pages", () => {
    useAuthMock.mockReturnValue(
      authValue({
        status: "authenticated",
        role: "admin",
        isAdmin: true,
      }),
    )
    renderRoutes("/mentor/organizations/org-1/students/student-1")
    expect(screen.getByText("Dashboard screen")).toBeInTheDocument()
  })
})
