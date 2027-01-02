import { StrictMode } from "react"
import { render, screen } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { MentorLayout } from "@/layouts/MentorLayout"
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

vi.mock("@/services/mentor-note-admin-comments", () => ({
  countPendingMentorNoteAdminCommentsForMentor: vi.fn(async () => 0),
}))

function mentorAuth(): AuthContextValue {
  return {
    status: "authenticated",
    session: null,
    user: { id: "user-1", email: "priya@example.com" } as AuthContextValue["user"],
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
  }
}

describe("MentorLayout", () => {
  beforeEach(() => {
    channelMock.channels.clear()
    useAuthMock.mockReturnValue(mentorAuth())
  })

  it("renders the mentor workspace when several notification bells share one provider", () => {
    render(
      <StrictMode>
        <MemoryRouter>
          <MentorLayout />
        </MemoryRouter>
      </StrictMode>,
    )

    expect(screen.getByText("Mentor workspace")).toBeInTheDocument()
    expect(screen.getAllByRole("button", { name: "Notifications" }).length).toBeGreaterThan(1)
    expect(screen.queryByText("Something went wrong")).not.toBeInTheDocument()
  })
})
