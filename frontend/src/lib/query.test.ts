import { describe, expect, it } from "vitest"

import { chunkIds, IN_FILTER_CHUNK_SIZE } from "@/lib/query"

describe("chunkIds", () => {
  it("returns no chunks for an empty list", () => {
    expect(chunkIds([])).toEqual([])
  })

  it("keeps a short unique list in one chunk", () => {
    expect(chunkIds(["a", "b", "a"])).toEqual([["a", "b"]])
  })

  it("splits long identifier lists so PostgREST filters stay bounded", () => {
    const ids = Array.from({ length: IN_FILTER_CHUNK_SIZE + 3 }, (_, index) => `id-${index}`)
    const chunks = chunkIds(ids)
    expect(chunks).toHaveLength(2)
    expect(chunks[0]).toHaveLength(IN_FILTER_CHUNK_SIZE)
    expect(chunks[1]).toEqual(["id-80", "id-81", "id-82"])
  })
})
