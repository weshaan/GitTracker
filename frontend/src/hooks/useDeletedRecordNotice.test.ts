import { renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DELETED_RECORD_NOTICE_MS, useDeletedRecordNotice } from "@/hooks/useDeletedRecordNotice"

describe("useDeletedRecordNotice", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("clears the missing deep link after the notice delay", () => {
    vi.useFakeTimers()
    const onConsumed = vi.fn()

    renderHook(() => useDeletedRecordNotice(true, onConsumed))

    expect(onConsumed).not.toHaveBeenCalled()
    vi.advanceTimersByTime(DELETED_RECORD_NOTICE_MS)
    expect(onConsumed).toHaveBeenCalledTimes(1)
  })

  it("does not clear the deep link when the record is still present", () => {
    vi.useFakeTimers()
    const onConsumed = vi.fn()

    renderHook(() => useDeletedRecordNotice(false, onConsumed))

    vi.advanceTimersByTime(DELETED_RECORD_NOTICE_MS)
    expect(onConsumed).not.toHaveBeenCalled()
  })
})
