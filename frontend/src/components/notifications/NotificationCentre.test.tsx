import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { MemoryRouter } from "react-router-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { NotificationCentre } from "@/components/notifications/NotificationCentre"
import { NotificationsContext } from "@/hooks/notifications-context"
import type { AuthContextValue } from "@/types/auth"
import type { UserNotificationWithEvent } from "@/types/notifications"

const useAuthMock = vi.fn<() => AuthContextValue>()

vi.mock("@/hooks/auth-context", () => ({
  useAuth: () => useAuthMock(),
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

function notification(
  id: string,
  overrides: Partial<UserNotificationWithEvent["event"]> = {},
): UserNotificationWithEvent {
  return {
    id,
    notification_event_id: `event-${id}`,
    recipient_user_id: "user-1",
    is_read: false,
    read_at: null,
    created_at: "2026-12-31T10:00:00.000Z",
    event: {
      id: `event-${id}`,
      actor_user_id: "admin-user",
      actor_display_name: "Nalin",
      event_type: "mentor_note_commented",
      student_id: "student-1",
      organization_id: "org-1",
      mentor_id: "mentor-1",
      source_type: "mentor_note_admin_comment",
      source_id: "comment-1",
      context_note_id: "note-1",
      context_goal_id: null,
      student_display_name: "Aarav Sharma",
      title: "GSoC preparation progress",
      summary: null,
      created_at: "2026-12-31T10:00:00.000Z",
      ...overrides,
    },
  }
}

function renderCentre(rows: UserNotificationWithEvent[] = []) {
  return render(
    <MemoryRouter>
      <NotificationsContext.Provider
        value={{
          rows,
          status: "ready",
          error: null,
          unreadCount: rows.filter((row) => !row.is_read).length,
          markRead: vi.fn(),
          markAllRead: vi.fn(),
          reload: vi.fn(),
        }}
      >
        <NotificationCentre />
      </NotificationsContext.Provider>
    </MemoryRouter>,
  )
}

describe("NotificationCentre", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue(mentorAuth())
  })

  it("opens the notifications panel from the bell", async () => {
    const user = userEvent.setup()
    renderCentre()

    await user.click(screen.getByRole("button", { name: "Notifications" }))

    const panel = screen.getByRole("dialog", { name: "Notifications" })
    expect(panel).toBeInTheDocument()
    expect(panel).toHaveStyle({ width: "320px", height: "520px" })
    expect(screen.getByText("No notifications")).toBeInTheDocument()
  })

  it("opens a person's activity inside the same box", async () => {
    const user = userEvent.setup()
    renderCentre([
      notification("n1"),
      notification("n2", {
        actor_user_id: "admin-user",
        event_type: "mentor_goal_commented",
        source_id: "comment-2",
        context_note_id: null,
        context_goal_id: "goal-1",
        student_display_name: "Riya",
        title: "Complete first five PRs",
      }),
    ])

    await user.click(screen.getByRole("button", { name: "Notifications, 2 unread" }))

    expect(screen.getByRole("button", { name: /Nalin shared something!/ })).toBeInTheDocument()
    expect(screen.queryByText("comment on Aarav Sharma : GSoC preparation progress")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Back to notifications" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /Nalin shared something!/ }))

    expect(screen.getByRole("dialog", { name: "Notifications" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Back to notifications" })).toBeInTheDocument()
    expect(screen.getByText("comment on Aarav Sharma : GSoC preparation progress")).toBeInTheDocument()
    expect(screen.getByText("comment on Riya : Complete first five PRs")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Back to notifications" }))
    expect(screen.getByRole("button", { name: /Nalin shared something!/ })).toBeInTheDocument()
    expect(screen.queryByText("comment on Riya : Complete first five PRs")).not.toBeInTheDocument()
  })
})
