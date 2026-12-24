import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { AppBrand } from "@/components/layout/AppBrand"

describe("AppBrand", () => {
  it("shows the GitTracker title and favicon", () => {
    const { container } = render(<AppBrand />)

    expect(screen.getByText("GitTracker v3.1")).toBeInTheDocument()
    expect(container.querySelector("img")).toHaveAttribute("src", "/favicon.svg")
  })
})
