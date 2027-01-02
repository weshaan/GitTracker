import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { DeletedRecordOverlay } from "@/components/layout/DeletedRecordOverlay"

describe("DeletedRecordOverlay", () => {
  it("renders a bottom-left overlay when a message is present", () => {
    render(<DeletedRecordOverlay message="Note has been deleted." />)

    const overlay = screen.getByRole("alert")
    expect(overlay).toHaveTextContent("Note has been deleted.")
    expect(overlay).toHaveClass("fixed", "bottom-4", "left-4", "border-red-500")
  })

  it("renders nothing when there is no message", () => {
    render(<DeletedRecordOverlay message={null} />)

    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})
