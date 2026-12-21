import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { GithubLink } from "@/components/layout/GithubLink"

describe("GithubLink", () => {
  it("opens the stored GitHub URL in a new tab", () => {
    render(<GithubLink href="https://github.com/example/repo/pull/12">Fix login redirect</GithubLink>)

    const link = screen.getByRole("link", { name: "Fix login redirect" })
    expect(link).toHaveAttribute("href", "https://github.com/example/repo/pull/12")
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noreferrer")
  })

  it("renders plain text when no GitHub URL is stored", () => {
    render(<GithubLink href={null}>Untitled review</GithubLink>)

    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    expect(screen.getByText("Untitled review")).toBeInTheDocument()
  })
})
