import { describe, expect, it } from "vitest"

import { APP_NAME, APP_TITLE, APP_VERSION } from "@/lib/app-version"

describe("app version", () => {
  it("exposes the current product title", () => {
    expect(APP_NAME).toBe("GitTracker")
    expect(APP_VERSION).toBe("3.1")
    expect(APP_TITLE).toBe("GitTracker v3.1")
  })
})
