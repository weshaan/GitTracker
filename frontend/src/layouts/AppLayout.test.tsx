import { StrictMode } from "react"
import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AppLayout } from "@/layouts/AppLayout"
import type { AuthContextValue } from "@/types/auth"

const useAuthMock = vi.fn<() => AuthContextValue>()

const channelMock = vi.hoisted(() => {
  const channels = new Map<
    string,
    {
      subscribed: boolean
      on: () => unknown
      subscribe: () => unknown
    }
  >()

  return {
    channels,
    supabase: {
      channel(name: string) {
        const existing = channels.get(name)
        if (existing) {
          return existing
        }

        const channel = {
          subscribed: false,
          on() {
            if (channel.subscribed) {
              throw new Error(
                `cannot add \`postgres_changes\` callbacks for realtime:${name} after \`subscribe()\`.`,
              )
            }
            return channel
          },
          subscribe() {
            channel.subscribed = true
            return channel
          },
        }
        channels.set(name, channel)
        return channel
      },
      removeChannel(channel: { subscribed: boolean }) {
        channel.subscribed = false
        return Promise.resolve("ok")
      },
    },
  }
})

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => useAuthMock(),
}))

vi.mock("@/lib/supabase", () => ({
  supabase: channelMock.supabase,
}))

vi.mock("@/services/notifications", () => ({
  listUserNotifications: vi.fn(async () => []),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}))

function adminAuth(): AuthContextValue {
  return {
    status: "authenticated",
    session: null,
    user: { id: "admin-1", email: "admin@example.com" } as AuthContextValue["user"],
    role: "admin",
    isAdmin: true,
    isMentor: false,
    mentor: null,
    error: null,
    signIn: vi.fn(),
    signOut: vi.fn(),
  }
}

describe("AppLayout", () => {
  beforeEach(() => {
    channelMock.channels.clear()
    useAuthMock.mockReturnValue(adminAuth())
  })

  it("renders the administrator console when several notification bells share one provider", () => {
    render(
      <StrictMode>
        <MemoryRouter>
          <AppLayout />
        </MemoryRouter>
      </StrictMode>,
    )

    expect(screen.getByText("Administrator console")).toBeInTheDocument()
    expect(screen.getAllByRole("button", { name: "Notifications" }).length).toBeGreaterThan(1)
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument()
  })
})
