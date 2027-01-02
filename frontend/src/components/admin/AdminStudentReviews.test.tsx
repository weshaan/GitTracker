import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { AdminStudentReviews } from "@/components/admin/AdminStudentReviews"
import type { AdminStudentReview } from "@/types/database"

vi.mock("@/services/admin-student-reviews", () => ({
  createAdminStudentReview: vi.fn(),
  updateAdminStudentReview: vi.fn(),
  deleteAdminStudentReview: vi.fn(),
}))

const review: AdminStudentReview = {
  id: "review-1",
  student_id: "student-1",
  note_type: "progress",
  title: "Strong week",
  content: "Shipped two PRs.",
  author_name: "Nalin Abrol",
  created_by: "admin-1",
  created_at: "2026-12-20T10:00:00.000Z",
  updated_at: "2026-12-20T10:00:00.000Z",
}

describe("AdminStudentReviews", () => {
  it("shows admin reviews with an add button for editors", () => {
    render(
      <AdminStudentReviews
        reviews={[review]}
        studentId="student-1"
        currentUserId="admin-1"
        canEdit
      />,
    )

    expect(screen.getByRole("heading", { name: "Admin reviews" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Add review" })).toBeInTheDocument()
    expect(screen.queryByText("Given by: Nalin Abrol")).not.toBeInTheDocument()
    expect(screen.queryByText("Admin review")).not.toBeInTheDocument()
  })

  it("shows review metadata in the info dialog", async () => {
    render(<AdminStudentReviews reviews={[review]} studentId="student-1" />)

    expect(screen.getByRole("button", { name: "View review details" })).toHaveClass("text-violet-600")
    await userEvent.click(screen.getByRole("button", { name: "View review details" }))
    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByText("Nalin Abrol")).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole("button", { name: "Details" }))
    expect(within(dialog).getByText("Admin review")).toBeInTheDocument()
    expect(within(dialog).getByText("Shipped two PRs.")).toBeInTheDocument()
  })
})