import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { ErrorBoundary } from "@/components/layout/ErrorBoundary"

function Broken(): never {
  throw new Error("render failed")
}

describe("ErrorBoundary", () => {
  it("shows a recovery screen when a child render fails", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined)
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    )
    expect(screen.getByText("Something went wrong")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Reload application" })).toBeInTheDocument()
    spy.mockRestore()
  })
})
