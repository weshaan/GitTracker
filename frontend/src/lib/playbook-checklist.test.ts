import { describe, expect, it } from "vitest"

import { PLAYBOOK_CHECKLIST_ITEMS } from "@/content/playbook"
import {
  countChecked,
  emptyChecklistState,
  readChecklistState,
  writeChecklistState,
} from "@/lib/playbook-checklist"

describe("playbook checklist storage", () => {
  it("starts with 22 unchecked items", () => {
    expect(PLAYBOOK_CHECKLIST_ITEMS).toHaveLength(22)
    expect(emptyChecklistState()).toEqual(Array.from({ length: 22 }, () => false))
    expect(countChecked(emptyChecklistState())).toBe(0)
  })

  it("restores a stored checklist and ignores invalid data", () => {
    const stored = Array.from({ length: 22 }, (_, index) => index < 3)
    const storage = {
      getItem: () => JSON.stringify(stored),
      setItem: () => undefined,
    }

    expect(readChecklistState(storage)).toEqual(stored)
    expect(countChecked(stored)).toBe(3)
    expect(readChecklistState({ getItem: () => "not-json" })).toEqual(
      emptyChecklistState(),
    )
  })

  it("writes checklist progress", () => {
    let written = ""
    writeChecklistState([true, ...Array.from({ length: 21 }, () => false)], {
      setItem: (_key, value) => {
        written = value
      },
    })
    expect(JSON.parse(written)[0]).toBe(true)
  })
})
